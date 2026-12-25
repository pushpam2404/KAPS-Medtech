#include "render.h"
#include <atomic>
#include <thread>

namespace {
constexpr int kThreads = 8;
constexpr int kBounces = 10;
constexpr float kFireflyLimit = 12;
constexpr float kStep = 2e-4f;  // moves a new ray off the surface it starts on

struct Light { Vec light, albedo, normal; };

Vec reflect(Vec d, Vec n) { return d - n * (2 * dot(d, n)); }
float schlick(float f0, float c) { return f0 + (1 - f0) * std::pow(1 - saturate(c), 5.f); }

/** GGX microfacets, stretched along the grain of brushed metal. Works in a frame where z is the normal. */
struct Facets {
  float ax, ay;
  Facets(float roughness, float brushed) : ax(std::max(roughness * roughness * brushed, 2e-3f)), ay(std::max(roughness * roughness, 2e-3f)) {}
  float density(Vec h) const {
    float a = h.x / ax, b = h.y / ay, c = a * a + b * b + h.z * h.z;
    return 1 / (kPi * ax * ay * c * c);
  }
  float lambda(Vec v) const { return (std::sqrt(1 + (ax * ax * v.x * v.x + ay * ay * v.y * v.y) / std::max(v.z * v.z, 1e-8f)) - 1) / 2; }
  /** Brightness of the reflection from `l` to `v` times the cosine, before the metal's colour. */
  float value(Vec v, Vec l, Vec h) const { return density(h) / (1 + lambda(v) + lambda(l)) / (4 * v.z); }
  float pdf(Vec v, Vec h) const { return density(h) / (1 + lambda(v)) / (4 * v.z); }
  /** A facet the viewer can see (Heitz 2018). */
  Vec pick(Vec v, Rng& rng) const {
    Vec s = normalize({ax * v.x, ay * v.y, v.z});
    float flat = s.x * s.x + s.y * s.y;
    Vec t1 = flat > 0 ? Vec{-s.y, s.x, 0} / std::sqrt(flat) : Vec{1, 0, 0}, t2 = cross(s, t1);
    float r = std::sqrt(rng()), phi = 2 * kPi * rng(), p1 = r * std::cos(phi), p2 = r * std::sin(phi), k = 0.5f * (1 + s.z);
    p2 = (1 - k) * std::sqrt(std::max(0.f, 1 - p1 * p1)) + k * p2;
    Vec n = t1 * p1 + t2 * p2 + s * std::sqrt(std::max(0.f, 1 - p1 * p1 - p2 * p2));
    return normalize({ax * n.x, ay * n.y, std::max(0.f, n.z)});
  }
};

/** Everything a solid surface does with light: scatter, shine, and a lacquer on top. */
class Skin {
 public:
  Skin(const Surface& s, Vec geometric, Vec view) : s(s), geometric(geometric), frame(s.normal), facets(s.roughness, s.brushed), lacquer(0.12f, 1) {
    if (dot(s.grain, s.grain) > 0) {
      Vec t = s.grain - s.normal * dot(s.grain, s.normal);
      if (dot(t, t) > 1e-6f) { frame.t = normalize(t); frame.b = cross(s.normal, frame.t); }
    }
    v = local(view);
    v.z = std::max(v.z, 0.02f);
    coat = s.coat > 0 ? s.coat * schlick(0.04f, v.z) : 0;
    gloss = s.metal ? 1 : schlick(s.specular, v.z) * (1 - 0.5f * s.roughness);
    shine = s.metal ? 1 : std::clamp(gloss, 0.15f, 0.9f);
    top = s.coat > 0 ? std::clamp(coat, 0.15f, 0.9f) : 0;
  }

  /** Share of light from `world` sent on to the viewer, times the cosine; `pdf` is how often pick() goes there. */
  Vec value(Vec world, float& pdf) const {
    Vec l = local(world);
    pdf = 0;
    bool front = dot(world, geometric) > 0;
    if (l.z <= 0 || !front) {
      if (s.leaf <= 0 || front || l.z >= 0) { return 0; }
      pdf = (1 - top) * (1 - shine) * s.leaf * -l.z / kPi;
      return s.albedo * (s.leaf * (1 - gloss) * -l.z / kPi);
    }
    Vec h = normalize(v + l);
    float c = saturate(dot(h, v));
    Vec f = s.metal ? s.albedo + (Vec(1) - s.albedo) * std::pow(1 - c, 5.f) : Vec(schlick(s.specular, c));
    Vec out = f * facets.value(v, l, h);
    pdf = shine * facets.pdf(v, h);
    if (!s.metal) {
      out += s.albedo * ((1 - s.leaf) * (1 - gloss) * l.z / kPi);
      pdf += (1 - shine) * (1 - s.leaf) * l.z / kPi;
    }
    if (top > 0) {
      out = out * (1 - coat) + Vec(s.coat * schlick(0.04f, c) * lacquer.value(v, l, h));
      pdf = pdf * (1 - top) + top * lacquer.pdf(v, h);
    }
    return out;
  }

  Vec pick(Rng& rng) const {
    if (rng() < top) { return world(reflect(-v, lacquer.pick(v, rng))); }
    if (rng() < shine) { return world(reflect(-v, facets.pick(v, rng))); }
    Vec d = cosineSample({0, 0, 1}, rng);
    if (rng() < s.leaf) { d.z = -d.z; }
    return world(d);
  }

 private:
  const Surface& s;
  Vec geometric;
  Frame frame;
  Facets facets, lacquer;
  Vec v;
  float coat, gloss, shine, top;
  Vec local(Vec d) const { return {dot(d, frame.t), dot(d, frame.b), dot(d, frame.n)}; }
  Vec world(Vec d) const { return frame.toWorld(d); }
};

class Tracer {
 public:
  Tracer(const Scene& scene, const Studio& studio, const View& view) : scene(scene), studio(studio), view(view) {}

  /** Follows one path; returns false when it falls straight through to the see-through table. */
  bool trace(Ray ray, Rng& rng, Light& out, Vec& tablePoint) const {
    Vec carry = 1;
    bool subject = false;
    float picked = 0;  // pdf of the direction the ray came by, 0 for a mirror or the eye
    for (int bounce = 0; bounce < kBounces; bounce++) {
      Hit hit;
      bool found = scene.intersect(ray, hit);
      Surface s;
      Vec geometric, p;
      float drop = view.table && ray.d.z < 0 ? -ray.o.z / ray.d.z : -1;
      if (drop > 0 && drop < hit.t) {
        p = ray.o + ray.d * drop;
        if (!subject) { tablePoint = p; return false; }
        s.albedo = view.ground;
        s.specular = 0;
        s.normal = geometric = {0, 0, 1};
      } else if (!found) {
        if (!subject) { tablePoint = {0, 0, -1}; return false; }
        float share = picked > 0 ? picked / (picked + studio.pdf(ray.d)) : 1;
        add(out.light, carry * studio.radiance(ray.d) * share, bounce);
        return true;
      } else {
        p = scene.surfaceAt(ray, hit, s, geometric);
      }
      if (s.glass) {
        float mirror = schlick(s.specular, -dot(s.normal, ray.d));
        if (rng() < mirror) { ray = off(p, reflect(ray.d, s.normal)); subject = true; picked = 0; } else { carry *= s.tint; ray = off(p, ray.d); }
        continue;
      }
      if (!subject) { out.albedo += s.albedo; out.normal += s.normal; }
      subject = true;

      Skin skin(s, geometric, -ray.d);
      float there, back;
      Vec l = studio.pick(rng, there);
      Vec value = skin.value(l, back);
      if (maxComponent(value) > 1e-6f) { add(out.light, carry * value * studio.radiance(l) * clear(p, l) / (there + back), bounce); }

      Vec d = skin.pick(rng);
      value = skin.value(d, picked);
      if (picked <= 0 || maxComponent(value) <= 0) { return true; }
      carry *= value / picked;
      if (bounce > 3) {
        float keep = std::min(0.95f, maxComponent(carry));
        if (rng() > keep) { return true; }
        carry *= 1 / keep;
      }
      ray = off(p, d);
    }
    return true;
  }

  /** One look at the light reaching the table at `p`, with and without the subject standing there. */
  void tableShadow(Vec p, Rng& rng, float& with, float& without) const {
    float there;
    Vec l = studio.pick(rng, there);
    if (l.z <= 0) { return; }
    float light = luminance(studio.radiance(l)) * l.z / there;
    without += light;
    with += light * luminance(clear(p, l));
  }

 private:
  const Scene& scene;
  const Studio& studio;
  const View& view;

  static Ray off(Vec p, Vec d) { return {p + d * kStep, d}; }

  static void add(Vec& to, Vec light, int bounce) {
    float peak = maxComponent(light);
    to += bounce && peak > kFireflyLimit ? light * (kFireflyLimit / peak) : light;
  }

  /** What is left of the studio's light from `d` after clear film, or nothing if something solid is in the way. */
  Vec clear(Vec p, Vec d) const {
    if (view.table && d.z < 0) { return 0; }
    Vec left = 1;
    for (int i = 0; i < 8; i++) {
      Hit hit;
      Ray ray = off(p, d);
      if (!scene.intersect(ray, hit)) { return left; }
      Surface s;
      Vec g;
      p = scene.surfaceAt(ray, hit, s, g);
      if (!s.glass) { return 0; }
      left *= s.tint * (1 - schlick(s.specular, -dot(s.normal, d)));
    }
    return 0;
  }
};
}  // namespace

Film render(const Scene& scene, const Studio& studio, const View& view) {
  int x0 = int(view.left * view.width), y0 = int(view.top * view.height);
  int w = int(view.right * view.width) - x0, h = int(view.bottom * view.height) - y0;
  size_t n = size_t(w) * h;
  Film film{w, h, x0, y0, view.width, view.height, {w, h}, {w, h}, {w, h}, std::vector<float>(n), std::vector<float>(n, 1)};
  Tracer tracer(scene, studio, view);
  Vec ahead = normalize(view.target - view.eye), side = normalize(cross(ahead, {0, 0, 1})), up = cross(side, ahead);
  float step = 2 * std::tan(view.fov * kPi / 360) / view.width, focus = length(view.target - view.eye);
  std::atomic<int> next = 0;
  auto work = [&] {
    for (int y; (y = next++) < h;) {
      for (int x = 0; x < w; x++) {
        Rng rng(uint32_t(y + y0) * 100003u + uint32_t(x + x0));
        Light sum;
        float cover = 0, with = 0, without = 0;
        for (int s = 0; s < view.samples; s++) {
          float px = x + x0 + 0.5f + (rng() + rng() - 1) * 0.8f - view.width * 0.5f;
          float py = y + y0 + 0.5f + (rng() + rng() - 1) * 0.8f - view.height * 0.5f;
          float r = view.aperture * std::sqrt(rng()), phi = 2 * kPi * rng();
          Vec lens = side * (r * std::cos(phi)) + up * (r * std::sin(phi));
          Ray ray{view.eye + lens, normalize((ahead + side * (px * step) - up * (py * step)) * focus - lens)};
          Vec table;
          if (tracer.trace(ray, rng, sum, table)) { cover++; continue; }
          if (table.z >= 0) { tracer.tableShadow(table, rng, with, without); }
        }
        size_t i = size_t(y) * w + x;
        // Light is averaged over the covered part only, which is what straight alpha needs.
        if (cover > 0) { film.light.px[i] = sum.light / cover; film.albedo.px[i] = sum.albedo / cover; film.normal.px[i] = sum.normal / cover; }
        if (without > 0) { film.seen[i] = with / without; }
        film.cover[i] = cover / view.samples;
      }
    }
  };
  std::vector<std::thread> threads;
  for (int i = 0; i < kThreads; i++) { threads.emplace_back(work); }
  for (std::thread& t : threads) { t.join(); }
  return film;
}
