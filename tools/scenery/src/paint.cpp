#include "kit.h"

namespace {
const Vec kSteel{0.69f, 0.67f, 0.645f};

/** Noise in space, from three flat layers. */
float cloud(Vec p, float scale, int seed) {
  return (noise2(p.x * scale, p.y * scale + p.z * scale * 0.7f, seed) + noise2(p.y * scale, p.z * scale, seed + 1) + noise2(p.z * scale, p.x * scale, seed + 2)) / 3;
}

/** Slopes of `cloud`, for bending normals. */
Vec waves(Vec p, float scale, int seed) {
  constexpr float d = 0.02f;
  float here = cloud(p, scale, seed);
  return {(cloud(p + Vec{d, 0, 0}, scale, seed) - here) / d, (cloud(p + Vec{0, d, 0}, scale, seed) - here) / d, (cloud(p + Vec{0, 0, d}, scale, seed) - here) / d};
}

/** Fine lines left by the polishing belt: `along` changes slowly, `across` fast. */
void brush(Surface& s, Vec p, Vec grain, float across, float along, int seed) {
  float line = noise2(across * 160, along * 1.5f, seed) - 0.5f, fine = noise2(across * 420, along * 4, seed + 3) - 0.5f;
  Vec side = cross(s.normal, grain);
  s.normal = normalize(s.normal + side * (line * 0.035f + fine * 0.03f) - waves(p, 1.3f, seed + 5) * 0.022f);
  float smudge = cloud(p, 2.6f, seed + 9);
  s.roughness *= 0.85f + 0.5f * smoothstep(0.45f, 0.75f, smudge) + 0.25f * (line + fine);
  s.grain = grain;
}
}  // namespace

namespace paint {
Material plain(Vec colour, float roughness) {
  Material m;
  m.base.albedo = colour;
  m.base.roughness = roughness;
  return m;
}

Material turnedSteel(float roughness, int seed) {
  Material m = plain(kSteel, roughness);
  m.base.metal = true;
  m.base.brushed = 0.3f;
  m.shade = [seed](const Vertex& at, Surface& s) {
    float r = std::hypot(at.p.x, at.p.y);
    Vec around = r > 1e-4f ? Vec{-at.p.y / r, at.p.x / r, 0} : Vec{1, 0, 0};
    brush(s, at.p, around, at.p.z + r, std::atan2(at.p.y, at.p.x) * 3, seed);
  };
  return m;
}
}  // namespace paint
