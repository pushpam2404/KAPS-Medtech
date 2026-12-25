#include "shapes.h"

void addEllipsoid(Mesh& mesh, Vec c, Vec r, int material, float power, int detail) {
  auto bent = [power](float v) { return std::copysign(std::pow(std::abs(v), power), v); };
  addSheet(mesh, detail * 2, detail, material, [&](float u, float v) {
    float a = u * 2 * kPi, b = (v - 0.5f) * kPi;
    return c + r * Vec{bent(std::cos(b)) * bent(std::cos(a)), bent(std::cos(b)) * bent(std::sin(a)), bent(std::sin(b))};
  });
}

void addTube(Mesh& mesh, const std::vector<Vec>& path, const std::vector<float>& radius, int material, int sides) {
  int last = int(path.size()) - 1;
  // One extra ring at each end closes the bar.
  addSheet(mesh, sides, last + 2, material, [&](float u, float v) {
    int ring = int(std::lround(v * (last + 2))) - 1, i = std::clamp(ring, 0, last);
    Vec d = normalize(path[std::min(i + 1, last)] - path[std::max(i - 1, 0)]);
    Vec side = normalize(cross(d, std::abs(d.z) > 0.9f ? Vec{1, 0, 0} : Vec{0, 0, 1})), up = cross(side, d);
    float r = ring == i ? radius[i] : 0, a = u * 2 * kPi;
    return path[i] + (side * std::cos(a) + up * std::sin(a)) * r;
  });
}

std::vector<Vec> bend(const std::vector<Vec>& p, int steps) {
  std::vector<Vec> out;
  int n = int(p.size());
  for (int i = 0; i + 1 < n; i++) {
    Vec a = p[std::max(i - 1, 0)], b = p[i], c = p[i + 1], d = p[std::min(i + 2, n - 1)];
    for (int s = 0; s < steps; s++) {
      float t = float(s) / steps;
      out.push_back((b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * (t * t) + (b * 3 - a - c * 3 + d) * (t * t * t)) * 0.5f);
    }
  }
  out.push_back(p.back());
  return out;
}

std::vector<Point> filleted(const std::vector<Vec>& corners) {
  std::vector<Point> out;
  for (size_t i = 0; i < corners.size(); i++) {
    Vec c = corners[i];
    if (c.z <= 0 || i == 0 || i + 1 == corners.size()) { out.push_back({c.x, c.y}); continue; }
    Vec here{c.x, c.y, 0}, in = Vec{corners[i - 1].x, corners[i - 1].y, 0} - here, on = Vec{corners[i + 1].x, corners[i + 1].y, 0} - here;
    float cut = std::min({c.z, length(in) * 0.49f, length(on) * 0.49f});
    Vec from = here + normalize(in) * cut, to = here + normalize(on) * cut;
    for (int k = 0; k <= 8; k++) {
      float t = k / 8.f;
      Vec p = from * ((1 - t) * (1 - t)) + here * (2 * t * (1 - t)) + to * (t * t);
      out.push_back({p.x, p.y});
    }
  }
  return out;
}

void addTurned(Mesh& mesh, Vec c, const std::vector<Point>& outline, int material, int sides) {
  int last = int(outline.size()) - 1;
  size_t base = mesh.verts.size();
  addSheet(mesh, sides, last, material, [&](float u, float v) {
    Point p = outline[std::lround(v * last)];
    float a = (std::lround(u * sides) % sides) * 2 * kPi / sides;
    return c + Vec{p.x * std::cos(a), p.x * std::sin(a), p.y};
  });
  for (int j = 0; j <= last; j++) {
    // The longer neighbour decides, so flat parts stay flat right up to their rounded corners.
    Vec d;
    for (int k = std::max(j - 1, 0); k < std::min(j + 1, last); k++) {
      Vec part{outline[k + 1].x - outline[k].x, outline[k + 1].y - outline[k].y, 0};
      if (dot(part, part) > 0) { d += part; }
    }
    d = normalize(d);
    for (int i = 0; i <= sides; i++) {
      float a = (i % sides) * 2 * kPi / sides;
      mesh.verts[base + size_t(j) * (sides + 1) + i].n = normalize({d.y * std::cos(a), d.y * std::sin(a), -d.x});
    }
  }
}
