#include <numeric>
#include "scene.h"

namespace {
struct Box {
  Vec lo = 1e30f, hi = -1e30f;
  void grow(Vec p) { lo = min(lo, p); hi = max(hi, p); }
  void grow(const Box& b) { lo = min(lo, b.lo); hi = max(hi, b.hi); }
  float area() const { Vec d = hi - lo; return d.x < 0 ? 0 : d.x * d.y + d.y * d.z + d.z * d.x; }
};

/** Binned surface-area splits; the same builder serves triangles and instances. */
void buildTree(const std::vector<Box>& boxes, std::vector<Mesh::Node>& nodes, std::vector<uint32_t>& order, uint32_t leafSize) {
  constexpr int kBins = 16;
  order.resize(boxes.size());
  std::iota(order.begin(), order.end(), 0u);
  nodes.clear();
  nodes.reserve(boxes.size());
  struct Job { uint32_t node, first, count; };
  std::vector<Job> jobs{{0, 0, uint32_t(boxes.size())}};
  nodes.push_back({});
  while (!jobs.empty()) {
    Job job = jobs.back();
    jobs.pop_back();
    Box all, centres;
    for (uint32_t i = 0; i < job.count; i++) {
      const Box& b = boxes[order[job.first + i]];
      all.grow(b);
      centres.grow((b.lo + b.hi) * 0.5f);
    }
    float best = all.area() * job.count;
    int axis = -1, split = 0;
    Vec extent = centres.hi - centres.lo;
    for (int a = 0; a < 3 && job.count > 1; a++) {
      if (extent[a] < 1e-9f) { continue; }
      Box bins[kBins];
      uint32_t counts[kBins] = {};
      for (uint32_t i = 0; i < job.count; i++) {
        const Box& b = boxes[order[job.first + i]];
        int bin = std::min(kBins - 1, int(((b.lo[a] + b.hi[a]) * 0.5f - centres.lo[a]) / extent[a] * kBins));
        bins[bin].grow(b);
        counts[bin]++;
      }
      float right[kBins];
      Box sweep;
      uint32_t n = 0;
      for (int i = kBins - 1; i > 0; i--) { sweep.grow(bins[i]); n += counts[i]; right[i] = sweep.area() * n; }
      sweep = {};
      n = 0;
      for (int i = 0; i < kBins - 1; i++) {
        sweep.grow(bins[i]);
        n += counts[i];
        float cost = sweep.area() * n + right[i + 1] + all.area() * 0.7f;
        if (n && n < job.count && (cost < best || (axis < 0 && job.count > leafSize))) { best = cost; axis = a; split = i; }
      }
    }
    if (axis < 0 || job.count <= 2) { nodes[job.node] = {all.lo, job.first, all.hi, job.count}; continue; }
    auto begin = order.begin() + job.first;
    auto middle = std::partition(begin, begin + job.count, [&](uint32_t id) {
      float c = (boxes[id].lo[axis] + boxes[id].hi[axis]) * 0.5f;
      return std::min(kBins - 1, int((c - centres.lo[axis]) / extent[axis] * kBins)) <= split;
    });
    uint32_t left = uint32_t(middle - begin), child = uint32_t(nodes.size());
    nodes[job.node] = {all.lo, child, all.hi, 0};
    nodes.push_back({});
    nodes.push_back({});
    jobs.push_back({child, job.first, left});
    jobs.push_back({child + 1, job.first + left, job.count - left});
  }
}

float enter(const Mesh::Node& n, Vec o, Vec inv, float far) {
  float x1 = (n.lo.x - o.x) * inv.x, x2 = (n.hi.x - o.x) * inv.x;
  float y1 = (n.lo.y - o.y) * inv.y, y2 = (n.hi.y - o.y) * inv.y;
  float z1 = (n.lo.z - o.z) * inv.z, z2 = (n.hi.z - o.z) * inv.z;
  float in = std::max(std::max(std::min(x1, x2), std::min(y1, y2)), std::max(std::min(z1, z2), 0.f));
  float out = std::min(std::min(std::max(x1, x2), std::max(y1, y2)), std::min(std::max(z1, z2), far));
  return in <= out ? in : 1e30f;
}

template <class Leaf>
void walk(const std::vector<Mesh::Node>& nodes, const Ray& ray, const float& far, Leaf leaf) {
  auto safe = [](float d) { return 1 / (std::abs(d) < 1e-12f ? std::copysign(1e-12f, d) : d); };
  Vec inv{safe(ray.d.x), safe(ray.d.y), safe(ray.d.z)};
  struct { uint32_t node; float t; } stack[96];
  int top = 0;
  uint32_t at = 0;
  if (enter(nodes[0], ray.o, inv, far) >= 1e30f) { return; }
  while (true) {
    const Mesh::Node& n = nodes[at];
    if (n.count) {
      for (uint32_t i = 0; i < n.count; i++) { leaf(n.first + i); }
    } else {
      uint32_t a = n.first, b = n.first + 1;
      float ta = enter(nodes[a], ray.o, inv, far), tb = enter(nodes[b], ray.o, inv, far);
      if (tb < ta) { std::swap(a, b); std::swap(ta, tb); }
      if (ta < 1e30f) {
        if (tb < 1e30f) { stack[top++] = {b, tb}; }
        at = a;
        continue;
      }
    }
    do {
      if (!top) { return; }
      top--;
    } while (stack[top].t >= far);
    at = stack[top].node;
  }
}
}  // namespace

void Mesh::build() {
  std::vector<Box> boxes(triangles());
  for (size_t t = 0; t < boxes.size(); t++) {
    for (int k = 0; k < 3; k++) { boxes[t].grow(verts[index[t * 3 + k]].p); }
  }
  buildTree(boxes, nodes, order, 4);
}

void Mesh::intersect(const Ray& ray, Hit& hit, uint32_t instance) const {
  walk(nodes, ray, hit.t, [&](uint32_t slot) {
    uint32_t t = order[slot];
    Vec a = verts[index[t * 3]].p, e1 = verts[index[t * 3 + 1]].p - a, e2 = verts[index[t * 3 + 2]].p - a;
    Vec p = cross(ray.d, e2);
    float det = dot(e1, p);
    if (std::abs(det) < 1e-14f) { return; }
    float inv = 1 / det;
    Vec s = ray.o - a;
    float u = dot(s, p) * inv;
    if (u < 0 || u > 1) { return; }
    Vec q = cross(s, e1);
    float v = dot(ray.d, q) * inv;
    if (v < 0 || u + v > 1) { return; }
    float d = dot(e2, q) * inv;
    if (d <= 1e-4f || d >= hit.t) { return; }
    hit = {d, u, v, t, instance};
  });
}

void Scene::build() {
  std::vector<Box> boxes;
  for (const Instance& i : instances) { boxes.push_back({i.lo, i.hi}); }
  buildTree(boxes, nodes, order, 1);
}

bool Scene::intersect(const Ray& ray, Hit& hit) const {
  walk(nodes, ray, hit.t, [&](uint32_t slot) {
    const Instance& i = instances[order[slot]];
    // The direction keeps its length, so distances mean the same in both spaces.
    i.mesh->intersect({i.toLocal(ray.o - i.origin), i.toLocal(ray.d)}, hit, order[slot]);
  });
  return hit.instance != ~0u;
}
