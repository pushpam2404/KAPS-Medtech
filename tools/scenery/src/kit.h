#pragma once
#include <string>
#include "scene.h"
#include "shapes.h"

namespace paint {
/** Stainless steel brushed around the vertical through the origin, with the faint waves of pressed sheet. */
Material turnedSteel(float roughness, int seed);
Material plain(Vec colour, float roughness);
}  // namespace paint
