#include "kit.h"
#include "shots.h"

// A stethoscope laid down on the desk between two patients. One unit is 10 cm.
namespace {
enum { kTurned, kBar, kRubber, kBlack };
constexpr float kTube = .056f;

/** Two-sided chestpiece standing on its wide side: rim, waist, and the small bell on top. */
void addChestpiece(Mesh& mesh, Vec at) {
  addTurned(mesh, at, filleted({{0, .004f, 0}, {.236f, .004f, .01f}, {.246f, .02f, .012f}, {.246f, .046f, .012f}, {.232f, .056f, 0}}), kBlack);
  addTurned(mesh, at, filleted({{.236f, .050f, 0}, {.238f, .072f, .008f}, {.215f, .092f, .02f}, {.115f, .118f, .06f}, {.082f, .165f, .05f}, {.092f, .225f, .05f}, {.158f, .285f, .03f}, {.166f, .312f, .008f}, {.158f, .316f, 0}}), kTurned);
  addTurned(mesh, at, filleted({{.170f, .300f, 0}, {.174f, .312f, .008f}, {.168f, .326f, .010f}, {.152f, .324f, .010f}, {.146f, .306f, 0}}), kBlack);
  addTurned(mesh, at, filleted({{.150f, .312f, 0}, {.120f, .272f, .03f}, {.055f, .236f, .03f}, {.020f, .230f, .004f}, {.018f, .150f, 0}}), kTurned);
}

/** A soft ear tip at the end of a steel tube, pointing along `d`. */
void addTip(Mesh& mesh, Vec at, Vec d) {
  std::vector<Vec> path;
  std::vector<float> radius;
  for (int i = 0; i <= 30; i++) {
    float t = i / 30.f, swell = std::sin(std::pow(t, .8f) * kPi);
    path.push_back(at + d * (t * .185f - .03f));
    radius.push_back(std::max(.036f * (1 - smoothstep(.75f, 1, t)), .072f * std::pow(std::max(swell, 0.f), .55f)));
  }
  addTube(mesh, path, radius, kBlack, 40);
}
}  // namespace

Shot stethoscope() {
  auto mesh = std::make_shared<Mesh>();
  Material rubber = paint::plain({.22f, .014f, .030f}, .36f);
  rubber.base.coat = .12f;
  rubber.shade = [](const Vertex& at, Surface& s) {
    s.roughness *= .85f + .4f * fbm(at.p.x * 3, at.p.y * 3 + at.p.z * 2, 3, 4);
    s.albedo = s.albedo * (.92f + .16f * fbm(at.p.x * 1.7f, at.p.y * 1.7f, 2, 9));
  };
  mesh->materials = {paint::turnedSteel(.26f, 5), paint::plain({.69f, .67f, .645f}, .16f), rubber, paint::plain({.035f, .034f, .036f}, .5f)};
  mesh->materials[kBar].base.metal = true;

  // The chestpiece is modelled around the origin, because its brushing runs around it.
  addChestpiece(*mesh, {});
  addTube(*mesh, bend({{.07f, 0, .165f}, {.20f, .005f, .163f}, {.36f, .02f, .150f}}, 6), .032f, kBar, 28);
  addTube(*mesh, {{.215f, .006f, .163f}, {.235f, .008f, .162f}}, .040f, kBar, 28);

  std::vector<Vec> tube = bend({{.27f, .011f, .158f}, {.42f, .03f, .140f}, {.72f, .05f, .085f}, {1.15f, -.06f, kTube}, {1.75f, -.12f, kTube}, {2.35f, .12f, kTube}, {2.68f, .68f, kTube}, {2.55f, 1.28f, kTube}, {2.02f, 1.62f, kTube}, {1.35f, 1.62f, kTube}, {.72f, 1.38f, kTube}, {.18f, 1.20f, kTube + .004f}}, 24);
  std::vector<float> thick;
  for (size_t i = 0; i < tube.size(); i++) {
    float t = float(i) / (tube.size() - 1);
    thick.push_back(kTube + .006f * (1 - smoothstep(.0f, .02f, t)) + .006f * smoothstep(.93f, 1, t));
  }
  addTube(*mesh, tube, thick, kRubber, 48);
  // The tube forks into two short arms that hold the steel ear tubes.
  Vec fork = tube.back();
  addEllipsoid(*mesh, fork, {.095f, .070f, .064f}, kRubber);
  std::vector<Vec> upper = bend({fork, fork + Vec{-.16f, .025f, 0}, {-.22f, 1.36f, .062f}, {-.52f, 1.62f, .075f}, {-1.00f, 1.98f, .095f}, {-1.52f, 2.10f, .095f}, {-1.90f, 1.94f, .085f}, {-2.06f, 1.70f, .080f}}, 24);
  std::vector<Vec> lower = bend({fork, fork + Vec{-.16f, -.035f, 0}, {-.24f, .98f, .062f}, {-.56f, .80f, .075f}, {-1.08f, .62f, .095f}, {-1.60f, .66f, .095f}, {-1.92f, .90f, .085f}, {-2.04f, 1.16f, .080f}}, 24);
  for (const std::vector<Vec>& arm : {upper, lower}) {
    size_t split = arm.size() * 2 / 7 + 8;
    std::vector<Vec> soft(arm.begin(), arm.begin() + split + 1), steel(arm.begin() + split - 4, arm.end());
    std::vector<float> radius;
    for (size_t i = 0; i < soft.size(); i++) { radius.push_back(mix(.056f, .044f, float(i) / (soft.size() - 1))); }
    addTube(*mesh, soft, radius, kRubber, 40);
    addTube(*mesh, steel, .029f, kBar, 28);
    addTip(*mesh, arm.back(), normalize(arm.back() - arm[arm.size() - 4]));
  }
  mesh->smoothNormals();
  mesh->build();

  Shot shot;
  shot.scene.add(place(mesh, {-.35f, -.85f, 0}, .06f));
  shot.scene.build();
  shot.view.eye = {-1.5f, -13, 13.5f};
  shot.view.target = {-.05f, .06f, 0};
  shot.view.fov = 17.6f;
  shot.view.width = 1200;
  shot.view.height = 640;
  shot.view.ground = {.48f, .40f, .39f};
  shot.studio = "studio_small_09";
  shot.turn = 60;
  shot.peak = 40;
  shot.exposure = .9f;
  return shot;
}
