"""Non-interactive scenery beyond the playable area from the same pinned inputs."""

import gzip
import json
from collections import defaultdict
from shapely import LineString, Polygon, get_parts, prepare, union_all
from heights import assign_heights
from context import metres


def surrounding(data, tile, widths, project, coords, district, land, promenade, beach, walls):
    # Keep the skyline behind the district edge. Keep roads clear even
    # where detections extend over the OSM centre line.
    edge = district.buffer(265).difference(district).intersection(land)
    prepare(edge)
    streets = []
    traces = []
    for e in data["elements"]:
        t = e["tags"]
        if e["type"] != "way" or not ("building" in t or t.get("highway") in widths):
            continue
        path = [project(n["lon"], n["lat"]) for n in e["geometry"]]
        if t.get("building") and t["building"] != "roof" and len(path) >= 4:
            traces.append((e["id"], path, t))
        elif t.get("highway") in widths:
            line = LineString(path)
            if not edge.intersects(line):
                continue
            width = metres(t.get("width")) or widths[t["highway"]]
            if t.get("oneway") in ("1", "-1", "yes"):
                width = min(width, 7.2)
            streets.append(line.buffer(max(3.8, min(12, width)) / 2, quad_segs=3))
    for number, path, _ in json.loads(gzip.decompress(tile.read_bytes())):
        traces.append((-number, [project(*pt) for pt in path], {}))
    roads = union_all(streets).intersection(edge).difference(
        union_all([walls.buffer(0.2), promenade, beach])
    ).simplify(0.12)
    forbidden = union_all([roads.buffer(0.7), promenade.buffer(0.8), walls, beach])
    prepare(forbidden)
    used = defaultdict(list)
    skyline = []
    for identifier, ring, tags in traces:
        poly = Polygon(coords(ring)).simplify(0.3 if identifier < 0 else 0.04)
        if not poly.is_valid or poly.area < (35 if identifier < 0 else 12):
            continue
        if not edge.contains(poly) or district.distance(poly) < 3 or forbidden.intersects(poly):
            continue
        x, z, u, v = poly.bounds
        cells = [
            (i, j)
            for i in range(int((x - 1) // 32), int((u + 1) // 32) + 1)
            for j in range(int((z - 1) // 32), int((v + 1) // 32) + 1)
        ]
        if any(poly.distance(other) < 0.65 for key in cells for other in used[key]):
            continue
        for key in cells:
            used[key].append(poly)
        height = metres(tags.get("height")) or 0
        house = dict(
            id=identifier,
            points=coords(poly.exterior.coords[:-1]),
            source="OSM" if identifier > 0 else "Microsoft",
            height=max(0, height),
        )
        if tags.get("building", "yes") != "yes":
            house["kind"] = tags["building"]
        levels = metres(tags.get("building:levels"))
        if not height and levels and levels > 0:
            house.update(height=round(levels * 3.1, 2), estimated=True, heightSource="OSM:levels")
        skyline.append(house)
    assign_heights(skyline, project, None, False)
    print("Outside the driving area:", len(skyline), "background footprints")
    return skyline, union_all([p for p in get_parts(roads) if p.geom_type == "Polygon"])
