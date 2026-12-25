#include "image.h"
#include <cstdio>
#include <cstdlib>
#define STB_IMAGE_IMPLEMENTATION
#include "stb_image.h"
#define STB_IMAGE_WRITE_IMPLEMENTATION
#include "stb_image_write.h"

Vec Image::sample(float u, float v) const {
  float x = (u - std::floor(u)) * w - 0.5f, y = (v - std::floor(v)) * h - 0.5f;
  int ix = int(std::floor(x)), iy = int(std::floor(y));
  float fx = x - ix, fy = y - iy;
  auto get = [&](int a, int b) { return at((a + w) % w, (b + h) % h); };
  return mix(mix(get(ix, iy), get(ix + 1, iy), fx), mix(get(ix, iy + 1), get(ix + 1, iy + 1), fx), fy);
}

ImagePtr loadImage(const std::string& path, bool srgb) {
  stbi_ldr_to_hdr_gamma(srgb ? 2.2f : 1.f);
  int w, h, channels;
  float* data = stbi_loadf(path.c_str(), &w, &h, &channels, 3);
  if (!data) { std::fprintf(stderr, "cannot read %s (run fetch.py first)\n", path.c_str()); std::exit(1); }
  auto image = std::make_shared<Image>(w, h);
  for (size_t i = 0; i < image->px.size(); i++) { image->px[i] = {data[i * 3], data[i * 3 + 1], data[i * 3 + 2]}; }
  stbi_image_free(data);
  return image;
}

void Picture::save(const std::string& path) const {
  if (!stbi_write_png(path.c_str(), w, h, 4, px.data(), w * 4)) { std::fprintf(stderr, "cannot write %s\n", path.c_str()); std::exit(1); }
}
