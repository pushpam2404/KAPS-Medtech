#pragma once
#include "render.h"

/** The subject with its shadow under it, straight alpha. The shadow fades out before the frame ends. */
Picture develop(const Film& film, float exposure);
