"""Choose visible nearby facades on named streets for the twelve scan groups."""

from pathlib import Path
import json, math
from shapely import STRtree, Polygon, LineString, Point
from shapely.ops import nearest_points

world = json.loads(Path(".local/atlas/world/yali.json").read_text())
looks = json.loads(Path("atlas/looks.json").read_text())
trees = json.loads(Path("atlas/trees.json").read_text())
roads = world["roads"]
lines = [LineString(r["points"]) for r in roads]
graph = STRtree(lines)
houses = world["buildings"]
polys = [Polygon(b["points"]) for b in houses]
walls = STRtree(polys)
branches = STRtree([Point(x, z) for x, z, _ in trees])
names = [
    "Boyalı sıva",
    "İnce sıva",
    "Kil sıva",
    "Mineral sıva",
    "Harman tuğla",
    "Boyalı tuğla",
    "Kumtaşı",
    "Yığma taş",
    "Dış cephe paneli",
    "Ahşap kaplama",
    "Dökme beton",
    "Yivli beton",
]
options = [[] for _ in names]
for i, (b, p) in enumerate(zip(houses, polys)):
    look = looks.get(str(b["id"]))
    if not look or not 6.4 < b["height"] < 15.7 or not 100 < p.area < 480:
        continue
    kind = (look[2] - 1) % 12
    for j in graph.query(p, predicate="dwithin", distance=17):
        r = roads[j]
        if not r["name"]:
            continue
        for a, d in zip(p.exterior.coords, list(p.exterior.coords)[1:]):
            w = math.dist(a, d)
            if not 8.5 < w < 29:
                continue
            x, z = (d[0] + a[0]) / 2, (d[1] + a[1]) / 2
            tx, tz = (d[0] - a[0]) / w, (d[1] - a[1]) / w
            near = nearest_points(lines[j], Point(x, z))[0]
            dx, dz = near.x - x, near.y - z
            L = math.hypot(dx, dz)
            if not 5.4 < L < 19 or -tz * dx + tx * dz < 0.95 * L:
                continue
            for sign in [-1, 1]:
                eye = [near.x + sign * tx * L * 0.53, near.y + sign * tz * L * 0.53]
                if lines[j].distance(Point(eye)) > 1.5:
                    continue
                view = Polygon([eye, a, d]).buffer(0.65)
                if any(
                    t != i for t in walls.query(view, predicate="intersects")
                ) or len(branches.query(view, predicate="intersects")):
                    continue
                rank = (
                    abs(L - 13)
                    + abs(w - 15) * 0.42
                    + abs(b["height"] - 9.7)
                    + max(0, -tz) * 2
                    - min(0, tx) * 1.5
                )
                pose = [eye[0], 2.45, eye[1], x, 4.65, z, 47]
                options[kind].append(
                    (rank, r["name"], b["id"], [round(q, 3) for q in pose])
                )
shots = []
for k, rows in enumerate(options):
    used = set()
    for score, road, bid, pose in sorted(rows):
        if bid in used:
            continue
        used.add(bid)
        shots.append(
            [
                "cephe-%02d-%d" % (k + 1, len(used)),
                names[k] + " · " + road,
                1,
                pose,
                [
                    pose[0],
                    pose[2],
                    round(math.atan2(pose[0] - pose[3], pose[2] - pose[5]), 3),
                ],
                False,
                bid,
            ]
        )
        if len(used) == 2:
            break
    print(names[k], len(rows), len(used))
Path("atlas/shots.json").write_text(
    json.dumps(shots, ensure_ascii=False, indent=2) + "\n"
)
