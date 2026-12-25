"""Broad roof colour classes from three Sentinel-2 acquisitions, never facade paint.

The browser receives a muted display swatch and source. Only per-footprint
statistics are cached. A refresh requires pyproj and rasterio.
"""

import gzip
import hashlib
import json
from pathlib import Path
from statistics import median

import numpy as np
from shapely import Polygon, box
from shapely.ops import transform

CACHE = Path(__file__).parent / "snapshot" / "roofs.json.gz"
SCENES = ("S2C_36TUL_20260712_0_L2A", "S2B_36TUL_20260727_0_L2A", "S2C_36TUL_20260821_0_L2A")
BASE = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/36/T/UL/2026"


def download():
    import rasterio

    result = []
    with rasterio.Env(
        GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
        CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
        GDAL_HTTP_MAX_RETRY="2",
    ):
        for scene in SCENES:
            month = int(scene.split("_")[2][4:6])
            with rasterio.open(f"{BASE}/{month}/{scene}/TCI.tif") as src:
                w = rasterio.windows.Window(332, 4468, 544, 360)
                assert src.crs.to_epsg() == 32636
                assert tuple(src.window_transform(w))[:6] == (10, 0, 303320, 0, -10, 4555340)
                result.append(src.read(window=w))
    return result


def geometry_key(b):
    return hashlib.sha256(json.dumps(b["points"]).encode()).hexdigest()[:16]


def stats(buildings, snapshot, images=None):
    from pyproj import Transformer

    if images is None:
        images = download()
    rgb = np.stack(images).astype(float)
    assert rgb.shape == (3, 3, 360, 544)
    projector = Transformer.from_crs(4326, 32636, always_xy=True)
    per_building = {}
    for b in buildings:
        geographic = Polygon([(30.69 + x / 83995, 41.11 - z / 111063) for x, z in b["points"]])
        roof = transform(projector.transform, geographic)
        x1, y1, x2, y2 = roof.bounds
        votes = []
        for row in range(max(0, int((4555340 - y2) / 10)), min(360, int((4555340 - y1) / 10) + 1)):
            for col in range(
                max(0, int((x1 - 303320) / 10)), min(544, int((x2 - 303320) / 10) + 1)
            ):
                x, y = 303320 + col * 10, 4555340 - row * 10
                inside = roof.intersection(box(x, y - 10, x + 10, y)).area
                if inside >= 70:
                    votes.append((inside, rgb[:, :, row, col]))
        if not votes or max(i for i, _ in votes) < 84:
            continue
        samples = np.median([c for _, c in votes], axis=0)
        per_building[str(b["id"])] = [
            geometry_key(b),
            len(votes),
            samples.round().astype(int).tolist(),
        ]
    snapshot(CACHE, {"scenes": SCENES, "samples": per_building})


def classify(rgb):
    """Three seasonal votes distinguish warm tile from grey and cool metal."""
    r, g, b = rgb
    if min(rgb) < 42 or max(rgb) > 247 or g > r + 5:
        return None
    if r > g * 1.155 and r > b * 1.22:
        return "tile"
    if r > g * 1.09 and r > b * 1.11:
        return "warm"
    if max(rgb) - min(rgb) < 17:
        return "neutral"
    if b > r * 1.17 and b > g * 1.07:
        return "cool"
    return None


def regions(tile, buildings, point, coords, region):
    result = list(buildings)
    known = {b["id"] for b in buildings}
    from shapely import STRtree

    occupied = STRtree([Polygon(b["points"]).buffer(0.6, quad_segs=3) for b in buildings])
    for i, ring, _ in json.loads(gzip.decompress(tile.read_bytes())):
        if -i in known:
            continue
        p = Polygon([point(x, y) for x, y in ring]).simplify(0.3)
        if not p.is_valid or not 200 <= p.area <= 2000 or not region.covers(p):
            continue
        if len(occupied.query(p, predicate="intersects")):
            continue
        result.append(dict(id=-i, points=coords(p.exterior.coords[:-1])))
    return result


def apply(buildings):
    payload = json.loads(gzip.decompress(CACHE.read_bytes()))
    assert payload["scenes"] == list(SCENES)
    colors = {
        "tile": ("#8d4535", "#ad5540", "#bb6752"),
        "warm": ("#87594a", "#9d6955", "#ae7969"),
        "neutral": ("#626566", "#888887", "#aeaeac"),
        "cool": ("#536776", "#697c90", "#8a9aaf"),
    }
    for b in buildings:
        entry = payload["samples"].get(str(b["id"]))
        if not entry or b.get("roofColor") or entry[0] != geometry_key(b):
            continue
        _, count, samples = entry
        votes = [classify(c) for c in samples]
        choice = next((v for v in votes if v and votes.count(v) >= 2), None)
        # A single footprint pixel is accepted only with three matching votes.
        if not choice or (count == 1 and votes.count(choice) < 3):
            continue
        if choice == "neutral" and any(v in ("tile", "cool") for v in votes):
            continue
        intensity = median([sum(c) / 3 for c in samples])
        b.update(
            roofColor=colors[choice][int(intensity > 108) + int(intensity > 161)],
            roofColorSource="Sentinel-2:estimate",
            roofSamples=count,
        )
