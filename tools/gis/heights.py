"""Refresh only. Crop a fixed 10 m Sentinel-derived GBHM raster to the district.

CC BY 4.0. Source: Chen et al., https://doi.org/10.5281/zenodo.13285155
The archive is indexed by longitude. Extract only the tile containing Karasu.
"""

from io import BytesIO
import json
import gzip
import hashlib
from pathlib import Path
import struct
import subprocess
from statistics import median
import math
from shapely import Point, Polygon, box

HEIGHTS = Path(__file__).parent / "snapshot" / "gbhm.json.gz"
URL = "https://zenodo.org/api/records/13285155/files/GBH_lonA030.rar/content"


def fetch():
    def read(span):
        return subprocess.check_output(
            ["curl", "--fail", "-LsS", "--range", span, "--max-time", "180", URL]
        )

    # Byte positions of the RAR5 main header, latitude A040 member and end record.
    rar = read("0-28") + read("237059483-278935888") + read("720757681-720757688")
    return subprocess.check_output(["bsdtar", "-xOf", "-", "GBH_lonA030_latA040.tif"], input=rar)


def crop(data, snapshot):
    # Keep the 44k x 44k source raster compressed; only decode intersecting tiles.
    from PIL import Image
    import numpy as np

    assert (
        hashlib.sha256(data).hexdigest()
        == "1571c9e04c14246133c54019d211f706ff84fb1c1e239bfba791eb44cb99348e"
    )
    old = Image.MAX_IMAGE_PIXELS
    Image.MAX_IMAGE_PIXELS = None
    try:
        im = Image.open(BytesIO(data))
    finally:
        Image.MAX_IMAGE_PIXELS = old
    tags = im.tag_v2
    assert tags[259] == 5 and tags[322] == tags[323] == 256
    x0, y0 = tags[33922][3:5]
    step = tags[33550][0]
    left, top = math.floor((30.659 - x0) / step), math.floor((y0 - 41.127) / step)
    right, bottom = math.ceil((30.719 - x0) / step), math.ceil((y0 - 41.095) / step)
    rows = bottom - top
    cols = right - left
    roi = np.zeros((rows, cols), np.uint16)
    for j in range(top // 256, (bottom - 1) // 256 + 1):
        for i in range(left // 256, (right - 1) // 256 + 1):
            n = j * math.ceil(im.width / 256) + i
            start = tags[324][n]
            end = start + tags[325][n]
            # Wrap one LZW-compressed tile in a minimal single-strip TIFF.
            off = 8 + 2 + 9 * 12 + 4
            fields = [
                (256, 256),
                (257, 256),
                (258, 16),
                (259, 5),
                (262, 1),
                (273, off),
                (277, 1),
                (278, 256),
                (279, end - start),
            ]
            header = (
                b"II*\0"
                + struct.pack("<IH", 8, 9)
                + b"".join(
                    struct.pack("<HHII", tag, 3 if tag in (258, 259, 262, 277) else 4, 1, value)
                    for tag, value in fields
                )
                + bytes(4)
            )
            tile = np.asarray(Image.open(BytesIO(header + data[start:end])))
            x, y = i * 256 - left, j * 256 - top
            xa, ya = max(0, x), max(0, y)
            xb, yb = min(cols, x + 256), min(rows, y + 256)
            roi[ya:yb, xa:xb] = tile[ya - y : yb - y, xa - x : xb - x]
    snapshot(
        HEIGHTS,
        {"west": x0 + left * step, "north": y0 - top * step, "step": step, "cells": roi.tolist()},
    )
    print(roi.shape, np.percentile(roi[roi > 0], [0, 5, 10, 25, 50, 75, 90, 98, 100]))


def assign_heights(buildings, project, snapshot, refresh):
    if refresh:
        crop(fetch(), snapshot)
    grid = json.loads(gzip.decompress(HEIGHTS.read_bytes()))
    x0, z0 = project(grid["west"], grid["north"])
    dx = project(grid["west"] + grid["step"], grid["north"])[0] - x0
    dz = project(grid["west"], grid["north"] - grid["step"])[1] - z0
    cells = grid["cells"]
    for b in buildings:
        if b["height"] > 0:
            b.setdefault("heightSource", b.get("source", "OSM"))
            continue
        p = Polygon(b["points"])
        left, top, right, bottom = p.bounds
        values = []
        for j in range(
            max(0, math.floor((top - z0) / dz)), min(math.ceil((bottom - z0) / dz), len(cells))
        ):
            for i in range(
                max(0, math.floor((left - x0) / dx)),
                min(math.ceil((right - x0) / dx), len(cells[j])),
            ):
                v = cells[j][i]
                if 250 <= v <= 4500 and p.covers(Point(x0 + dx * (i + 0.5), z0 + dz * (j + 0.5))):
                    cell = box(x0 + dx * i, z0 + dz * j, x0 + dx * (i + 1), z0 + dz * (j + 1))
                    # Reject cells dominated by other roofs, paved areas or vegetation.
                    if p.intersection(cell).area >= 0.5 * dx * dz:
                        values.append(v / 100)
        b["estimated"] = True
        if values:
            b["heightSource"] = "GBHM"
            b["heightSamples"] = len(values)
            b["height"] = round(median(values), 2)
        else:
            levels = (
                1
                if p.area < 55 or b.get("kind") in ("garage", "shed")
                else 2
                if p.area < 125 or b.get("kind") in ("house", "industrial", "warehouse")
                else 3
                if p.area < 250
                else 4
            )
            b["heightSource"] = "footprint"
            b["height"] = round(levels * 3.1, 2)
