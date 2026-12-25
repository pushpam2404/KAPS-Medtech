#!/bin/sh
# The two pictures the site shows, at twice their size on screen.
set -e
cd "$(dirname "$0")"
./build/scenery stethoscope 1300 320
./build/scenery tablets 1300 320
