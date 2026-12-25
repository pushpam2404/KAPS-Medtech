#pragma once
#include <memory>
#include <string>
#include <vector>
#include "vec.h"

/** A picture in linear light. */
struct Image {
  int w = 0, h = 0;
  std::vector<Vec> px;
  Image() = default;
  Image(int width, int height) : w(width), h(height), px(size_t(width) * height) {}
  Vec& at(int x, int y) { return px[size_t(y) * w + x]; }
  Vec at(int x, int y) const { return px[size_t(y) * w + x]; }
  /** Bilinear and repeating; u to the right, v down. */
  Vec sample(float u, float v) const;
};
using ImagePtr = std::shared_ptr<const Image>;

/** `srgb` turns 8-bit colour into linear light; leave it off for masks and heights. */
ImagePtr loadImage(const std::string& path, bool srgb = true);

/** Straight (not premultiplied) 8-bit RGBA. */
struct Picture {
  int w = 0, h = 0;
  std::vector<uint8_t> px;
  Picture(int width, int height) : w(width), h(height), px(size_t(width) * height * 4) {}
  uint8_t* at(int x, int y) { return &px[(size_t(y) * w + x) * 4]; }
  void save(const std::string& path) const;
};
