"""Filter the actual OpenCities tree stream for geometry in the driving scene."""

import json, math, struct
from pathlib import Path
from shapely import Polygon, Point, LineString, STRtree

root = Path(".local/atlas/world")
data = json.loads((root / "yali.json").read_text())
w = STRtree([Polygon(b["points"]) for b in data["buildings"]])
r = STRtree(
    [LineString(b["points"]).buffer(b["width"] / 2 + 1.4) for b in data["roads"]]
)
trees = []
for u, v, tall in struct.iter_unpack(
    "<hhh", Path("play/Yali-Atlas/trees.bin").read_bytes()
):
    x = round(u / 2 * 83995 / (111320 * math.cos(math.radians(41.11))), 2)
    z = round(-v / 2 * 111063 / 111320, 2)
    h = round(tall % 1000 / 10, 1)
    p = Point(x, z)
    if w.geometries[w.nearest(p)].distance(p) < max(1.75, min(3.3, h * 0.22)) or len(
        r.query(p, predicate="intersects")
    ):
        continue
    if any((a - x) ** 2 + (b - z) ** 2 < 11 for a, b, _ in trees):
        continue
    trees.append([x, z, h])
# Store only what's needed on the graphics path.
Path("atlas/trees.json").write_text(json.dumps(trees, separators=(",", ":")) + "\n")
Path("atlas/map-index.json").write_text(
    json.dumps(
        dict(
            buildings=[
                [b["id"], b["openCities"]["layer"], b["openCities"]["index"]]
                for b in data["buildings"]
            ],
            roads=[r["id"] for r in data["roads"]],
        ),
        separators=(",", ":"),
    )
    + "\n"
)
print(
    "Trees", len(trees), "Roof tones", sum("roofColor" in b for b in data["buildings"])
)
