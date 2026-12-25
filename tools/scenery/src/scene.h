#pragma once
#include <functional>
#include <memory>
#include <vector>
#include "image.h"
#include "vec.h"

struct Ray { Vec o, d; };

/** What a point on a surface is made of. */
struct Surface {
  Vec albedo = 0.5f;
  float roughness = 0.6f;
  float specular = 0.04f;    // reflectance looking straight at it
  bool metal = false;        // albedo tints the reflection, nothing is scattered
  float coat = 0;            // strength of a clear lacquer on top
  float leaf = 0;            // share of the scattered light that comes out of the other side
  bool glass = false;        // a thin film: reflects a little, the rest goes straight through
  Vec tint = 1;              // what the film lets through
  float brushed = 1;         // roughness along the grain, as a share of the roughness across it
  Vec grain;                 // direction of the brushing
  Vec normal;                // may be bent by the material
};

struct Hit {
  float t = 1e30f;
  float u = 0, v = 0;
  uint32_t tri = 0, instance = ~0u;
};

struct Vertex { Vec p, n; float u = 0, v = 0; };

/** Looks up the surface at an object-space point. */
using Shader = std::function<void(const Vertex& at, Surface& out)>;

struct Material {
  Surface base;
  Shader shade;              // procedural detail, runs last
};

struct Mesh {
  std::vector<Vertex> verts;
  std::vector<uint32_t> index;
  std::vector<uint16_t> triMaterial;
  std::vector<Material> materials;

  struct Node { Vec lo; uint32_t first; Vec hi; uint32_t count; };
  std::vector<Node> nodes;
  std::vector<uint32_t> order;

  size_t triangles() const { return index.size() / 3; }
  void tri(uint32_t a, uint32_t b, uint32_t c, int material);
  /** Averages face normals into the vertices that have none yet. */
  void smoothNormals();
  void build();
  Vertex interpolate(const Hit& hit) const;
  void intersect(const Ray& ray, Hit& hit, uint32_t instance) const;
};
using MeshPtr = std::shared_ptr<const Mesh>;

/** A mesh placed in the world: turned about the vertical, tilted, scaled, moved. */
struct Instance {
  MeshPtr mesh;
  Vec x{1, 0, 0}, y{0, 1, 0}, z{0, 0, 1}, origin;   // columns of the transform
  Vec ix, iy, iz;                                   // rows of its inverse
  Vec lo, hi;
  Vec tone = 1;                                     // multiplies the albedo, so copies differ
  Vec point(Vec p) const { return x * p.x + y * p.y + z * p.z + origin; }
  Vec toLocal(Vec v) const { return {dot(ix, v), dot(iy, v), dot(iz, v)}; }
  Vec direction(Vec v) const { return normalize(x * v.x + y * v.y + z * v.z); }
  Vec normal(Vec n) const { return normalize(ix * n.x + iy * n.y + iz * n.z); }
};
Instance place(MeshPtr mesh, Vec at, float turn = 0, float scale = 1, float tilt = 0, float tiltTowards = 0);

struct Scene {
  std::vector<Instance> instances;
  std::vector<Mesh::Node> nodes;
  std::vector<uint32_t> order;
  void add(Instance i) { instances.push_back(std::move(i)); }
  void build();
  /** Nearest hit closer than `hit.t`. */
  bool intersect(const Ray& ray, Hit& hit) const;
  /** Surface at a hit, with the normal turned towards the viewer. */
  Vec surfaceAt(const Ray& ray, const Hit& hit, Surface& out, Vec& geometric) const;
};
