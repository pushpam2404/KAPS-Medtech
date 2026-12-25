#include "kit.h"
#include "shots.h"

// A full strip of tablets, and two loose ones on the table. One unit is 1 cm.
namespace {
enum { kFoil, kFilm, kChalk };
constexpr float kLong = 4.9f, kWide = 2.15f, kPitchX = 1.86f, kPitchY = 1.88f, kRadius = .62f, kThick = .40f;
constexpr float kDome = .86f, kHigh = .60f;

Vec tabletAt(int i) { return {(i % 5 - 2) * kPitchX, (i / 5 - .5f) * kPitchY, 0}; }

/** The curl a strip keeps from being carried in a pocket. */
float curl(float x, float y) { return .016f * x * x + .010f * y * x; }

/** Height of the clear film over the foil: ten domes with rounded shoulders. */
float film(float x, float y) {
  float z = .025f;
  for (int i = 0; i < 10; i++) {
    Vec c = tabletAt(i);
    float r = std::hypot(x - c.x, y - c.y);
    if (r < kDome) {
      float k = r / kDome;
      z = std::max(z, .025f + kHigh * std::pow(1 - k * k * k, .62f));
    }
  }
  return z;
}

/** A sheet with rounded corners, following the curl. */
template <class Height>
void addStrip(Mesh& mesh, int across, int along, int material, Height height) {
  addSheet(mesh, across, along, material, [&](float u, float v) {
    constexpr float round = .38f;
    float y = (v * 2 - 1) * kWide, over = std::max(0.f, std::abs(y) - (kWide - round));
    float x = (u * 2 - 1) * (kLong - round + std::sqrt(std::max(0.f, round * round - over * over)));
    return Vec{x, y, curl(x, y) + height(x, y)};
  });
}

/** Pressed chalk: flat faces, a bevel, and a groove to break it along. */
void addTablet(Mesh& mesh, Vec at, float turn, float tilt) {
  const std::vector<Point> side = filleted({{0, 0, 0}, {.53f, 0, .03f}, {kRadius, .07f, .03f}, {kRadius, kThick - .07f, .03f}, {.53f, kThick, .03f}, {0, kThick + .015f, 0}});
  std::vector<Point> fine;
  for (size_t i = 0; i + 1 < side.size(); i++) {
    int steps = std::max(1, int(std::hypot(side[i + 1].x - side[i].x, side[i + 1].y - side[i].y) / .012f));
    for (int k = 0; k < steps; k++) { float t = float(k) / steps; fine.push_back({mix(side[i].x, side[i + 1].x, t), mix(side[i].y, side[i + 1].y, t)}); }
  }
  fine.push_back(side.back());
  int last = int(fine.size()) - 1;
  addSheet(mesh, 220, last, kChalk, [&](float u, float v) {
    Point p = fine[std::lround(v * last)];
    float a = u * 2 * kPi, x = p.x * std::cos(a), y = p.x * std::sin(a), z = p.y;
    if (z > kThick * .6f) { z -= .055f * std::max(0.f, 1 - std::abs(y) / .05f); }
    float c = std::cos(turn), s = std::sin(turn), ct = std::cos(tilt), st = std::sin(tilt);
    Vec q{x * c - y * s, x * s + y * c, z};
    return at + Vec{q.x * ct + q.z * st, q.y, q.z * ct - q.x * st};
  });
}

Material foil() {
  Material m = paint::plain({.70f, .70f, .715f}, .42f);
  m.base.metal = true;
  m.shade = [](const Vertex& at, Surface& s) {
    // The sealing roller leaves a fine diamond pattern; handling adds shallow dents.
    float a = std::sin((at.p.x + at.p.y) * 46), b = std::sin((at.p.x - at.p.y) * 46);
    float dx = fbm(at.p.x * 2.1f + .05f, at.p.y * 2.1f, 3, 5) - fbm(at.p.x * 2.1f - .05f, at.p.y * 2.1f, 3, 5);
    float dy = fbm(at.p.x * 2.1f, at.p.y * 2.1f + .05f, 3, 5) - fbm(at.p.x * 2.1f, at.p.y * 2.1f - .05f, 3, 5);
    s.normal = normalize(s.normal + Vec{(a + b) * .055f - dx * .9f, (a - b) * .055f - dy * .9f, 0});
  };
  return m;
}

Material chalk() {
  Material m = paint::plain({.86f, .85f, .83f}, .62f);
  m.shade = [](const Vertex& at, Surface& s) {
    float grain = fbm(at.p.x * 26 + at.p.z * 19, at.p.y * 26 + at.p.z * 7, 3, 3) - .5f;
    s.albedo = s.albedo * (1 + grain * .05f);
    s.normal = normalize(s.normal + Vec{grain * .10f, noise2(at.p.y * 40, at.p.x * 40, 8) * .06f - .03f, 0});
  };
  return m;
}
}  // namespace

Shot tablets() {
  Material clear = paint::plain(.5f, .05f);
  clear.base.glass = true;
  clear.base.specular = .10f;
  clear.base.tint = {.95f, .957f, .96f};

  auto strip = std::make_shared<Mesh>();
  strip->materials = {foil(), clear, chalk()};
  addStrip(*strip, 160, 80, kFoil, [](float, float) { return 0.f; });
  addStrip(*strip, 980, 430, kFilm, film);
  Rng rng(3);
  for (int i = 0; i < 10; i++) {
    Vec c = tabletAt(i);
    addTablet(*strip, c + Vec{(rng() - .5f) * .12f, (rng() - .5f) * .12f, curl(c.x, c.y) + .02f}, rng() * 6, -(.032f * c.x + .01f * c.y));
  }
  auto loose = std::make_shared<Mesh>();
  loose->materials = {foil(), clear, chalk()};
  addTablet(*loose, {}, .4f, 0);
  for (auto& mesh : {strip, loose}) { mesh->smoothNormals(); mesh->build(); }

  Shot shot;
  shot.scene.add(place(strip, {0, .5f, .02f}, .30f));
  shot.scene.add(place(loose, {3.1f, -2.35f, 0}, .5f));
  shot.scene.add(place(loose, {4.45f, -2.0f, 0}, 2.1f));
  shot.scene.build();
  shot.view.eye = {-7, -48, 46};
  shot.view.target = {.15f, 0, 0};
  shot.view.fov = 12.4f;
  shot.view.width = 1200;
  shot.view.height = 700;
  shot.view.ground = {.80f, .58f, .54f};
  shot.studio = "studio_small_09";
  shot.turn = 200;
  shot.peak = 40;
  shot.exposure = .9f;
  return shot;
}
