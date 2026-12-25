CXX = clang++
CXXFLAGS = -std=c++20 -O3 -march=native -ffast-math -Wall -Wextra -Isrc -isystem lib -isystem lib/oidn/include
LDFLAGS = -Llib/oidn/lib -lOpenImageDenoise -Wl,-rpath,$(CURDIR)/lib/oidn/lib
OBJ = $(patsubst src/%.cpp,build/%.o,$(wildcard src/*.cpp))

build/scenery: $(OBJ)
	$(CXX) -o $@ $^ $(LDFLAGS)

build/%.o: src/%.cpp $(wildcard src/*.h) | build
	$(CXX) $(CXXFLAGS) -c -o $@ $<

build:
	mkdir -p build out

all:
	python3 fetch.py
	$(MAKE) build/scenery
	./render-all.sh
	python3 encode.py

.PHONY: all
