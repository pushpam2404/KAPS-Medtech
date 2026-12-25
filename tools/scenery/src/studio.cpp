#include "render.h"

Studio::Studio(const std::string& path, float degrees, float peak) : map(*loadImage(path, false)), turn(degrees / 360) {
  auto solid = [&](int y) { return std::sin((y + 0.5f) / map.h * kPi); };
  double sum = 0, weight = 0;
  for (int y = 0; y < map.h; y++) {
    for (int x = 0; x < map.w; x++) { sum += luminance(map.at(x, y)) * solid(y); weight += solid(y); }
  }
  float mean = float(sum / weight);
  rows.assign(map.h + 1, 0);
  columns.assign(size_t(map.h) * (map.w + 1), 0);
  for (int y = 0; y < map.h; y++) {
    float* row = &columns[size_t(y) * (map.w + 1)];
    for (int x = 0; x < map.w; x++) {
      Vec& c = map.at(x, y);
      c = c / mean;
      if (maxComponent(c) > peak) { c = c * (peak / maxComponent(c)); }
      row[x + 1] = row[x] + (luminance(c) + 0.01f) * solid(y);
    }
    rows[y + 1] = rows[y] + row[map.w];
  }
}

Vec Studio::radiance(Vec d) const {
  float up = std::asin(std::clamp(d.z, -1.f, 1.f)) / kPi;
  float v = std::clamp((0.5f - up) * map.h, 0.5f, map.h - 0.5f) / map.h;
  return map.sample(std::atan2(d.y, d.x) / (2 * kPi) + 0.5f + turn, v);
}

Vec Studio::pick(Rng& rng, float& density) const {
  auto find = [](const float* sums, int n, float r) { return std::clamp(int(std::upper_bound(sums, sums + n + 1, r * sums[n]) - sums) - 1, 0, n - 1); };
  int y = find(rows.data(), map.h, rng());
  int x = find(&columns[size_t(y) * (map.w + 1)], map.w, rng());
  float a = ((x + rng()) / map.w - 0.5f - turn) * 2 * kPi, b = (0.5f - (y + rng()) / map.h) * kPi;
  Vec d{std::cos(b) * std::cos(a), std::cos(b) * std::sin(a), std::sin(b)};
  density = pdf(d);
  return d;
}

float Studio::pdf(Vec d) const {
  float up = std::asin(std::clamp(d.z, -1.f, 1.f)) / kPi, u = std::atan2(d.y, d.x) / (2 * kPi) + 0.5f + turn;
  int x = std::clamp(int((u - std::floor(u)) * map.w), 0, map.w - 1), y = std::clamp(int((0.5f - up) * map.h), 0, map.h - 1);
  const float* row = &columns[size_t(y) * (map.w + 1)];
  float cell = 2 * kPi / map.w * kPi / map.h * std::max(std::cos(up * kPi), 1e-4f);
  return (row[x + 1] - row[x]) / rows[map.h] / cell;
}
