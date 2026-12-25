#include "grade.h"

namespace {
float curve(float x) {
  // Lifts the middle and rolls off softly near white, as a camera's own curve does.
  float y = std::min(2.2f * x / (1 + 1.28f * x), 1.f);
  return y <= 0.0031308f ? 12.92f * y : 1.055f * std::pow(y, 1 / 2.4f) - 0.055f;
}

uint8_t byte(float v) { return uint8_t(std::lround(saturate(v) * 255)); }

/** How dark a black layer must be on screen to scale linear light by what is left. */
float shadowAt(const Film& f, size_t i) {
  float x = float(f.left + i % f.w), y = float(f.top + i / f.w);
  float edge = std::min({x, f.frameWidth - x, y, f.frameHeight - y}) / f.frameWidth;
  return (1 - std::pow(saturate(f.seen[i] / 0.985f), 1 / 2.2f)) * smoothstep(0, 0.12f, edge);
}
}  // namespace

Picture develop(const Film& f, float exposure) {
  Picture out(f.w, f.h);
  for (size_t i = 0; i < f.cover.size(); i++) {
    Vec c = f.light.px[i] * exposure;
    float cover = f.cover[i], alpha = cover + (1 - cover) * shadowAt(f, i);
    if (alpha < 0.004f) { continue; }
    float k = cover / alpha;
    uint8_t* p = &out.px[i * 4];
    p[0] = byte(curve(c.x) * k); p[1] = byte(curve(c.y) * k); p[2] = byte(curve(c.z) * k); p[3] = byte(alpha);
  }
  return out;
}
