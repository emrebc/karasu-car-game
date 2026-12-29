"""Trace estimated routes along the modelled promenade, in local X/east Z/south metres."""

import json
import math
from pathlib import Path

import numpy as np
import shapely as sh
from shapely import LineString, Point, Polygon
from shapely.ops import substring

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CACHE = ROOT / ".local/life/coastal"
CACHE.mkdir(exist_ok=True, parents=True)


def read(file):
    return json.loads((ROOT / file).read_text())


def mesh(layer):
    xy, ix = layer
    triangles = sh.polygons(np.array(xy).reshape(-1, 2)[np.array(ix).reshape(-1, 3)])
    return sh.union_all(triangles[sh.area(triangles) > 1e-9])


def area():
    base = read(".local/atlas/world/yali.json")
    surf = read(".local/atlas/world/surfaces.json")
    park = read(".local/atlas/world/promenade.json")
    runtime = read(".local/life/obstacles.json")
    roads = {r["id"]: r for r in base["roads"]}
    # Match tools/gis/promenade.py, following the seaward carriageway west.
    ids = [1568785092, 1568693011, 996813701, 1568692993, 1568692994]
    axis = LineString([p for i in ids for p in roads[i]["points"]])
    band = axis.buffer(14.55, single_sided=True)
    surface = sh.union_all([mesh(park["walk"]), mesh(park["border"]), mesh(surf["walk"])])
    walk = surface.intersection(band).intersection(Polygon(base["boundary"]))
    sh.prepare(band)
    blocked = []

    def add(shapes, radius):
        if not shapes:
            return
        near = sh.intersects(band.buffer(radius + 0.15), shapes)
        blocked.extend(sh.buffer(np.asarray(shapes)[near], radius, quad_segs=10))

    add([Polygon(b["points"]) for b in base["buildings"]], 0.26)
    add([Polygon(p) for k, p in runtime["objects"] if len(p) > 2 and k == "prop"], 0.10)
    add([Polygon(p) for k, p in runtime["objects"] if len(p) > 2 and k != "prop"], 0.26)
    add([Point(p) for p in runtime["trees"]], 0.43)
    add([Point(p[:2]) for p in read("atlas/trees.json")], 0.43)
    add([mesh(surf["road"])], 0.17)
    add([mesh(surf["channel"]), mesh(surf["median"])], 0.14)
    for width in sorted({r["width"] for r in roads.values()}):
        add(
            [LineString(r["points"]) for r in roads.values() if r["width"] == width],
            width / 2 + 0.17,
        )
    details = read("src/street-details.json")
    for data, r in [
        (park["benches"], 1.2),
        (park["stops"], 2.1),
        (details["ramps"], 1.35),
        (details["bins"], 0.55),
    ]:
        add([Point(p[:2]) for p in data], r)
    add([LineString(r["points"]) for r in read("life/routes/routes.json")], 0.75)
    paint = []
    for x, z, a, w in surf["crossings"]:
        paint.append(
            LineString([(x - math.sin(a) * t, z + math.cos(a) * t) for t in (-w - 0.9, w + 0.9)])
        )
    add(paint, 1.5)
    sites = read("atlas/street/sites.json")
    for kind, r in [(1, 0.42), (2, 0.39), (3, 0.31)]:
        add([LineString([(x, z), (u, v)]) for k, x, z, u, v, _ in sites if k == kind], r + 0.16)
    free = walk.difference(sh.union_all(blocked))
    return axis, free


def grid(axis):
    s = np.arange(3, axis.length - 2, 2.25)

    def coord(t):
        return sh.get_coordinates(sh.line_interpolate_point(axis, t))

    tangent = coord(s + 6) - coord(s - 6)
    tangent /= np.linalg.norm(tangent, axis=1)[:, None]
    normal = np.column_stack([-tangent[:, 1], tangent[:, 0]])
    offsets = np.arange(4.875, 13.9, 0.25)
    return coord(s)[:, None, :] + offsets[None, :, None] * normal[:, None, :], offsets


def trace(grid, offsets, safe, preferred):
    """For each connected run keep the longest feasible path with least lateral movement."""
    sh.prepare(safe)
    mask = sh.contains_xy(safe, grid[:, :, 0], grid[:, :, 1])
    n, m = mask.shape
    choices = [0, -1, 1, -2, 2]
    links = np.zeros((len(choices), n, m), dtype=bool)
    for k, shift in enumerate(choices):
        start = np.roll(mask[:-1], shift, axis=1)
        if shift > 0:
            start[:, :shift] = False
        if shift < 0:
            start[:, shift:] = False
        row, col = np.nonzero(start & mask[1:])
        edges = sh.linestrings(np.stack([grid[row, col - shift], grid[row + 1, col]], axis=1))
        links[k, row + 1, col] = sh.covers(safe, edges)
    score = np.zeros((n, m))
    direction = np.zeros((n, m), dtype="int8")
    benefit = 1 - (offsets - preferred) ** 2 * 0.0008
    for row in range(n):
        steps = np.stack([np.roll(score[row - 1], shift) - shift**2 * 0.018 for shift in choices])
        steps[~links[:, row]] = 0
        best = np.argmax(steps, axis=0)
        direction[row] = np.array(choices)[best]
        score[row] = np.where(mask[row], benefit + np.max(steps, axis=0), 0)
    # Backtrack long paths. Parallel paths are planned separately after clearance checks.
    open_ranges = [(0, n)]
    while open_ranges:
        start, end = open_ranges.pop()
        if end - start < 16:
            continue
        section = np.minimum(score[start:end], np.arange(1, end - start + 1)[:, None])
        r, j = np.unravel_index(np.argmax(section), section.shape)
        if section[r, j] < 15:
            continue
        r += start
        open_ranges.append((r + 3, end))
        path = []
        while r >= start and score[r, j] > 0:
            path.append(grid[r, j])
            if score[r, j] < 1.01:
                r -= 1
                break
            j -= direction[r, j]
            r -= 1
        open_ranges.append((start, r - 1))
        if len(path) > 2:
            yield LineString(path[::-1])


def plan(axis, space):
    points, offsets = grid(axis)
    available = space
    routes = []
    for radius, preferred, target in [(0.89, 8.8, 92), (0.64, 6.6, 72), (0.625, 11.5, 64)]:
        safe = available.buffer(-radius, quad_segs=10)
        for path in trace(points, offsets, safe, preferred):
            if path.length < 35.6:
                continue
            pieces = max(1, round(path.length / target))
            span = path.length / pieces
            for i in range(pieces):
                raw = substring(
                    path, span * i + (2 if i else 0), span * (i + 1) - (2 if i + 1 < pieces else 0)
                )
                for tolerance in [0.25, 0.12, 0.055, 0.012, 0]:
                    trial = sh.segmentize(raw.simplify(tolerance), 10)
                    route = LineString(np.round(sh.get_coordinates(trial), 3))
                    if route.length < 35:
                        continue
                    if not safe.covers(route):
                        continue
                    routes.append((route, radius))
                    break
        occupied = sh.union_all([line.buffer(r + 0.22) for line, r in routes])
        available = space.difference(occupied)
        print("pass", radius, len(routes), sum(round(l.length) for l, _ in routes), flush=True)
    return routes


def finish(routes, space):
    # Split any spare room fairly between parallel tracks. A path's width
    # applies to its full length, including the semicircles at the endpoints.
    sh.prepare(space)
    data = []
    for i, (line, r) in enumerate(routes):
        surplus = min(line.distance(o) - r - s for j, (o, s) in enumerate(routes) if j != i)
        hi = min(1.90, r + (surplus - 0.15) * 0.5)
        lo = 0.0
        for _ in range(13):
            mid = (lo + hi) * 0.5
            if space.covers(line.buffer(mid, quad_segs=24)):
                lo = mid
            else:
                hi = mid
        width = math.floor((lo - 0.012) * 200) / 100
        assert width >= (1.70 if r > 0.85 else 1.16)
        assert line.is_simple and space.covers(line.buffer(width / 2))
        data.append(
            {
                "id": i,
                "points": list(line.coords),
                "y": 0.115,
                "length": round(line.length, 4),
                "width": width,
            }
        )
    return data


if __name__ == "__main__":
    axis, space = area()
    routes = plan(axis, space)
    data = finish(routes, space)
    print(
        "near spawn",
        sorted(
            (round(l.distance(Point(729.15, 196.75)), 1), i, data[i]["length"], data[i]["width"])
            for i, (l, r) in enumerate(routes)
        )[:8],
    )
    print(
        "total",
        len(data),
        round(sum(d["length"] for d in data), 1),
        "bike",
        sum(d["width"] >= 1.70 for d in data),
    )
    (HERE / "corridors.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
