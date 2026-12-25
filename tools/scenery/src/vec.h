#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>

constexpr float kPi = 3.14159265f;

struct Vec {
  float x = 0, y = 0, z = 0;
  Vec() = default;
  constexpr Vec(float a) : x(a), y(a), z(a) {}
  constexpr Vec(float a, float b, float c) : x(a), y(b), z(c) {}
  float operator[](int i) const { return i == 0 ? x : i == 1 ? y : z; }
};
inline Vec operator+(Vec a, Vec b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline Vec operator-(Vec a, Vec b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline Vec operator*(Vec a, Vec b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
inline Vec operator/(Vec a, float s) { return {a.x / s, a.y / s, a.z / s}; }
inline Vec operator-(Vec a) { return {-a.x, -a.y, -a.z}; }
inline Vec& operator+=(Vec& a, Vec b) { return a = a + b; }
inline Vec& operator*=(Vec& a, Vec b) { return a = a * b; }
inline float dot(Vec a, Vec b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline Vec cross(Vec a, Vec b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline float length(Vec a) { return std::sqrt(dot(a, a)); }
inline Vec normalize(Vec a) { return a / std::max(length(a), 1e-20f); }
inline Vec min(Vec a, Vec b) { return {std::min(a.x, b.x), std::min(a.y, b.y), std::min(a.z, b.z)}; }
inline Vec max(Vec a, Vec b) { return {std::max(a.x, b.x), std::max(a.y, b.y), std::max(a.z, b.z)}; }
inline float maxComponent(Vec a) { return std::max({a.x, a.y, a.z}); }
inline float luminance(Vec c) { return 0.2126f * c.x + 0.7152f * c.y + 0.0722f * c.z; }

inline float mix(float a, float b, float t) { return a + (b - a) * t; }
inline Vec mix(Vec a, Vec b, float t) { return a + (b - a) * t; }
inline float saturate(float x) { return std::clamp(x, 0.f, 1.f); }
inline float smoothstep(float a, float b, float x) {
  float t = saturate((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Small fast random generator, one per pixel. */
struct Rng {
  uint32_t state;
  explicit Rng(uint32_t seed) : state(seed * 747796405u + 2891336453u) { (*this)(); }
  float operator()() {
    state = state * 747796405u + 2891336453u;
    uint32_t w = ((state >> ((state >> 28) + 4)) ^ state) * 277803737u;
    return float(((w >> 22) ^ w) >> 8) * 0x1p-24f;
  }
};

struct Frame {
  Vec t, b, n;
  explicit Frame(Vec normal) : n(normal) {
    float s = std::copysign(1.f, n.z), a = -1 / (s + n.z), c = n.x * n.y * a;
    t = {1 + s * n.x * n.x * a, s * c, -s * n.x};
    b = {c, s + n.y * n.y * a, -n.y};
  }
  Vec toWorld(Vec v) const { return t * v.x + b * v.y + n * v.z; }
};
inline Vec cosineSample(Vec n, Rng& rng) {
  float u = rng(), phi = 2 * kPi * rng(), r = std::sqrt(u);
  return Frame(n).toWorld({r * std::cos(phi), r * std::sin(phi), std::sqrt(1 - u)});
}

float hash2(int x, int y, int seed);
/** Smooth value noise in 0..1; `period` wraps it so tiles join (0 = no wrapping). */
float noise2(float x, float y, int seed = 0, int period = 0);
/** Several octaves of noise2, still 0..1. */
float fbm(float x, float y, int octaves, int seed = 0, int period = 0);
