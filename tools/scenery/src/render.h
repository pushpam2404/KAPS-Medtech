#pragma once
#include <string>
#include "scene.h"

/** A long lens on a product table. The see-through table top is z = 0. */
struct View {
  Vec eye, target;
  float fov;                 // degrees across the whole frame
  int width, height;
  int samples = 64;
  float aperture = 0;        // radius of the lens opening; blurs what is away from `target`
  bool table = true;         // off for things that hang in the air
  Vec ground = 0.6f;         // light bounced off the table onto the sides of things
  float left = 0, top = 0, right = 1, bottom = 1;  // the part of the frame to render, 0..1
};

struct Film {
  int w, h;
  int left, top, frameWidth, frameHeight;  // where this part sits in the whole frame
  Image light;
  Image albedo, normal;      // what the eye meets first, to guide the denoiser
  std::vector<float> cover;  // how much of the pixel the subject fills
  std::vector<float> seen;   // how much light still reaches the table, 1 = no shadow
};

/** A photographed studio that lights the scene from all around. */
class Studio {
 public:
  /** `turn` in degrees about the vertical; lights brighter than `peak` times the average are capped. */
  Studio(const std::string& path, float turn, float peak);
  Vec radiance(Vec direction) const;
  /** Picks a direction, bright ones more often; `pdf` is per solid angle. */
  Vec pick(Rng& rng, float& pdf) const;
  float pdf(Vec direction) const;

 private:
  Image map;
  float turn;
  std::vector<float> rows, columns;  // running sums of brightness
};

Film render(const Scene& scene, const Studio& studio, const View& view);
/** Takes the grain out, so a few hundred samples are enough. */
void denoise(Film& film);
