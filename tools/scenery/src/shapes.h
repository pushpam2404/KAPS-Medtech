#pragma once
#include <vector>
#include "scene.h"

struct Point { float x, y; };

// Solids are added to `mesh` with the given material number.
void addEllipsoid(Mesh& mesh, Vec centre, Vec radius, int material, float power = 1, int detail = 32);
/** A round bar through points, with a radius at each. */
void addTube(Mesh& mesh, const std::vector<Vec>& path, const std::vector<float>& radius, int material, int sides = 14);
inline void addTube(Mesh& mesh, const std::vector<Vec>& path, float radius, int material, int sides = 14) { addTube(mesh, path, std::vector<float>(path.size(), radius), material, sides); }
/** A smooth path through a few points. */
std::vector<Vec> bend(const std::vector<Vec>& points, int steps = 10);
/** Corners (radius, height, rounding) turned into a line whose corners are arcs. */
std::vector<Point> filleted(const std::vector<Vec>& corners);
/** Spins an outline (x = radius, y = height) about the vertical. */
void addTurned(Mesh& mesh, Vec centre, const std::vector<Point>& outline, int material, int sides = 160);
/** A grid of points joined into a surface. */
template <class F>
void addSheet(Mesh& mesh, int across, int along, int material, F at) {
  uint32_t base = uint32_t(mesh.verts.size());
  for (int j = 0; j <= along; j++) {
    for (int i = 0; i <= across; i++) {
      float u = float(i) / across, v = float(j) / along;
      mesh.verts.push_back({at(u, v), {}, u, v});
    }
  }
  for (int j = 0; j < along; j++) {
    for (int i = 0; i < across; i++) {
      uint32_t a = base + j * (across + 1) + i, b = a + across + 1;
      mesh.tri(a, a + 1, b + 1, material);
      mesh.tri(a, b + 1, b, material);
    }
  }
}
