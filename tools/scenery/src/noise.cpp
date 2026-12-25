#include "vec.h"

float hash2(int x, int y, int seed) {
  uint32_t h = uint32_t(x) * 374761393u + uint32_t(y) * 668265263u + uint32_t(seed) * 2147483647u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float((h ^ (h >> 16)) >> 8) * 0x1p-24f;
}

float noise2(float x, float y, int seed, int period) {
  int ix = int(std::floor(x)), iy = int(std::floor(y));
  float fx = x - ix, fy = y - iy;
  auto at = [&](int a, int b) {
    if (period) { a = ((a % period) + period) % period; b = ((b % period) + period) % period; }
    return hash2(a, b, seed);
  };
  float u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return mix(mix(at(ix, iy), at(ix + 1, iy), u), mix(at(ix, iy + 1), at(ix + 1, iy + 1), u), v);
}

float fbm(float x, float y, int octaves, int seed, int period) {
  float sum = 0, weight = 0, amp = 1;
  for (int i = 0; i < octaves; i++, amp *= 0.5f, x *= 2, y *= 2, period *= 2) {
    sum += amp * noise2(x, y, seed + i, period);
    weight += amp;
  }
  return sum / weight;
}
