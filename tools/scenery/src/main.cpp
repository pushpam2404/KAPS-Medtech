#include <cstdio>
#include <cstdlib>
#include <map>
#include <string>
#include "grade.h"
#include "shots.h"

// Run `scenery <shot> <width> <samples> [left top right bottom]`. The width is of the whole frame, in pixels; the four numbers (0..1) cut out a part of it.
int main(int argc, char** argv) {
  const std::map<std::string, Shot (*)()> shots = {{"stethoscope", stethoscope}, {"tablets", tablets}};
  auto found = argc > 3 ? shots.find(argv[1]) : shots.end();
  if (found == shots.end()) {
    std::fprintf(stderr, "scenery stethoscope|tablets width samples [left top right bottom]\n");
    return 1;
  }
  Shot shot = found->second();
  View& view = shot.view;
  view.height = int(std::lround(std::atof(argv[2]) * view.height / view.width));
  view.width = std::atoi(argv[2]);
  view.samples = std::atoi(argv[3]);
  if (argc > 7) {
    view.left = std::strtof(argv[4], nullptr); view.top = std::strtof(argv[5], nullptr);
    view.right = std::strtof(argv[6], nullptr); view.bottom = std::strtof(argv[7], nullptr);
  }
  Film film = render(shot.scene, Studio(std::string("assets/") + shot.studio + ".hdr", shot.turn, shot.peak), view);
  denoise(film);
  develop(film, shot.exposure).save(std::string("out/") + argv[1] + ".png");
}
