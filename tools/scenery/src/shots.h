#pragma once
#include "render.h"

/** One picture: what stands in it, the lens, and the studio around it. */
struct Shot {
  Scene scene;
  View view;
  const char* studio;
  float turn, peak, exposure;
};
Shot stethoscope();
Shot tablets();
