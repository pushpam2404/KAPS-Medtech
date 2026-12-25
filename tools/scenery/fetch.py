#!/usr/bin/env python3
"""Downloads the CC0 photo studio (polyhaven.com), two single-header libraries and the Open Image Denoise build the renderer needs. Nothing here is committed."""
import io
import json
import pathlib
import tarfile
import urllib.request

HERE = pathlib.Path(__file__).parent
API = "https://api.polyhaven.com/files/"
STUDIO = "studio_small_09"
LIBS = {
    "stb_image.h": "https://raw.githubusercontent.com/nothings/stb/master/stb_image.h",
    "stb_image_write.h": "https://raw.githubusercontent.com/nothings/stb/master/stb_image_write.h",
}

OIDN = "https://github.com/RenderKit/oidn/releases/download/v2.5.1/oidn-2.5.1.arm64.macos.tar.gz"


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "scenery-fetch/1.0"}), timeout=120).read()


def save(url, path):
    if path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_suffix(".part")
    part.write_bytes(get(url))
    part.rename(path)
    print(path.relative_to(HERE), path.stat().st_size // 1024, "KB", flush=True)


def files(name):
    return json.loads(get(API + name))


for lib, url in LIBS.items():
    save(url, HERE / "lib" / lib)
if not (HERE / "lib" / "oidn").exists():
    with tarfile.open(fileobj=io.BytesIO(get(OIDN))) as tar:
        tar.extractall(HERE / "lib", filter="data")
    (HERE / "lib" / "oidn-2.5.1.arm64.macos").rename(HERE / "lib" / "oidn")
save(files(STUDIO)["hdri"]["2k"]["hdr"]["url"], HERE / "assets" / f"{STUDIO}.hdr")
