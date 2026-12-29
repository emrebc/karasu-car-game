"""Compile a local, metrically scaled Yalı district for the browser, without a runtime map API."""

import argparse
from backdrop import surrounding
import context
import roof
import gzip
import hashlib
import json
import math
import pathlib
from clearance import fit_road_widths
from heights import assign_heights
import subprocess
from places import enrich
from shapely import constrained_delaunay_triangles, get_coordinates
from shapely.ops import substring
import numpy as np
from shapely.geometry import Polygon, LineString, shape
from shapely import union_all, get_parts, line_merge, MultiLineString, Point, STRtree

OUT = pathlib.Path(__file__).resolve().parents[2] / "public/world"
OUT.mkdir(exist_ok=True, parents=True)
CACHE = pathlib.Path(__file__).parent / "snapshot"
args = argparse.ArgumentParser()
args.add_argument(
    "--refresh", action="store_true", help="Fetch fresh map inputs and replace the local extract"
)
args.add_argument("--atlas", action="store_true", help="Bake the separate OpenCities driving scene")
args = args.parse_args()
if args.atlas:
    import atlas_import
    if args.refresh:
        raise SystemExit("Use the OpenCities fetcher before --atlas")
    OUT = atlas_import.OUT
    OUT.mkdir(parents=True, exist_ok=True)
CACHE.mkdir(exist_ok=True, parents=True)
LON, LAT = 30.69, 41.11


def snapshot(path, obj):
    compressed = gzip.compress(
        json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf8"), mtime=0
    )
    path.write_bytes(compressed)


def request(name, url, data=None):
    if args.atlas:
        raw = atlas_import.read(name.split(".")[0])
        return context.compact(raw) if name == "ways.json.gz" else raw
    path = CACHE / name
    if args.refresh:
        cmd = [
            "curl",
            "--fail",
            "-LsS",
            "--max-time",
            "120",
            "-A",
            "KarasuGameMapResearch/1.0",
            url,
        ]
        if data:
            cmd += ["--data-urlencode", "data=" + data]
        result = subprocess.check_output(cmd)
        source = json.loads(result)
        if data:
            source = context.compact(source)
        snapshot(path, source)
    return json.loads(gzip.decompress(path.read_bytes()))


def point(x, y):
    return ((x - LON) * 83995, (LAT - y) * 111063)


def coords(pts):
    return [[round(x, 2), round(z, 2)] for x, z in pts]


def write(file, obj):
    (OUT / file).write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n")


def polygons(g):
    for p in get_parts(g):
        if p.geom_type == "Polygon" and p.area > 0.08:
            yield p


def paths(g):
    return [
        segment
        for segment in get_parts(g)
        if segment.geom_type == "LineString" and segment.length > 0.5
    ]


def linecoords(g):
    return [coords(segment.coords) for segment in paths(g)]


boundary = request(
    "boundary.json.gz",
    "https://nominatim.openstreetmap.org/lookup?osm_ids=R11174169&format=geojson&polygon_geojson=1",
)
region = Polygon(
    [point(x, y) for x, y in shape(boundary["features"][0]["geometry"]).exterior.coords]
)
query = (CACHE.parent / "yali.ql").read_text()
data = request("ways.json.gz", "https://overpass-api.de/api/interpreter", query)
assert "remark" not in data and len(data["elements"]) > 1000, "Interrupted Overpass extract"
features, context_geo, zones = context.context(data, point, region, coords)
way_tags = {e["id"]: e["tags"] for e in data["elements"] if e["type"] == "way"}
coast = []
roads = []
buildings = []
beach = []
parks = []
widths = {
    "trunk": 10.6,
    "primary": 10.2,
    "secondary": 9.6,
    "tertiary": 8.5,
    "unclassified": 6.8,
    "residential": 6.6,
    "service": 5.2,
    "trunk_link": 5.8,
    "primary_link": 6,
    "secondary_link": 5.8,
    "tertiary_link": 5.5,
}
for way in data["elements"]:
    if way["type"] != "way":
        continue
    t = way.get("tags", {})
    pts = [point(n["lon"], n["lat"]) for n in way["geometry"]]
    line = LineString(pts)
    if t.get("natural") == "coastline":
        coast.append(line)
    elif t.get("natural") == "beach":
        beach.append(Polygon(pts).buffer(0))
    if not region.intersects(line):
        continue
    if t.get("building") and t.get("building") != "roof":
        poly = Polygon(pts).buffer(0)
        for p in polygons(poly):
            if p.area < 12 or not region.covers(p.centroid):
                continue
            b = {"points": coords(p.exterior.coords[:-1]), "height": 0, "id": way["id"]}
            if t.get("building") != "yes":
                b["kind"] = t["building"]
            if t.get("name"):
                b["name"] = t["name"]
            try:
                if "height" in t:
                    b["height"] = float(t["height"].split(" ")[0])
                elif "building:levels" in t:
                    b["height"] = round(float(t["building:levels"]) * 3.1, 2)
                    b["heightSource"] = "OSM:levels"
                    b["estimated"] = True
            except ValueError:
                pass
            buildings.append(b)
    elif t.get("leisure") in ("park", "playground", "pitch") or t.get("landuse") in (
        "grass",
        "forest",
    ):
        if len(pts) >= 3:
            parks.append(Polygon(pts).buffer(0))
    elif t.get("highway") in widths and t.get("access") != "private":
        highway = t["highway"]
        one = t.get("oneway") in ("yes", "1", "-1") or t.get("junction") == "roundabout"
        w = min(widths[highway], 7.6 if highway == "primary" else 7.2) if one else widths[highway]
        if highway == "trunk" and one:
            w = 9.2
        try:
            w = max(3.8, min(16, float(t.get("width", w))))
        except ValueError:
            pass
        # Include a small apron at the district edge so intersections remain drivable.
        for segment in paths(line.intersection(region.buffer(12))):
            if segment.length < 1:
                continue
            roads.append(
                {
                    "points": coords(segment.coords),
                    "name": t.get("name", ""),
                    "width": w,
                    "oneway": one,
                    "kind": highway,
                    "id": way["id"],
                }
            )

coast = coords(line_merge(MultiLineString(coast)).coords)
if coast[0][0] > coast[-1][0]:
    coast.reverse()
sea = Polygon(coast + [[coast[-1][0], -4000], [coast[0][0], -4000]]).buffer(0)
beach = union_all(beach).difference(sea)
# The blind end of 996692200 runs through the corner of 996692197.
# Move just the final dead-end vertex parallel to Ankara Cd., preserving its junction.
for road in roads:
    if road["id"] == 996692200 and road["points"][0] == [562.37, 688.37]:
        road["points"][0] = [568.1, 691.55]
lines = [LineString(r["points"]) for r in roads]
surfaces = [segment.buffer(r["width"] / 2, quad_segs=5) for segment, r in zip(lines, roads)]
paved = union_all(surfaces).simplify(0.045)
# Use footprint detections only in gaps. Reject road incursions, overlaps with
# surveyed OSM footprints and tiny / degenerate detections. Negative IDs
# refer to stable row numbers within this pinned Microsoft tile.
tile = CACHE / "footprints.json.gz"
if args.refresh:
    source = "https://minedbuildings.z5.web.core.windows.net/global-buildings/2026-02-03/global-buildings.geojsonl/RegionName=Turkey/quadkey=120323233/part-00089-4feead82-d499-422b-94cb-c036c212127a.c000.csv.gz"
    raw = subprocess.check_output(["curl", "--fail", "-LsS", "--max-time", "120", source])
    assert (
        hashlib.sha256(raw).hexdigest()
        == "d54a219fb6f283e3a999c6bb5b10c8c72c141a30d83c3953e6d2cb62ae3f5021"
    )
    subset = []
    for record, row in enumerate(gzip.decompress(raw).splitlines(), 1):
        data_row = json.loads(row)
        ring = data_row["geometry"]["coordinates"][0]
        lon, lat = ring[0]
        if 30.655 < lon < 30.724 and 41.092 < lat < 41.132:
            subset.append([record, ring, data_row["properties"].get("height", -1)])
    snapshot(tile, subset)
if args.atlas:
    buildings = atlas_import.footprints(roads, sea, region, way_tags, coords)
else:
    osm_count = len(buildings)
    existing = STRtree([Polygon(b["points"]).buffer(1.5) for b in buildings])
    occupied = {}
    for record, ring, height in json.loads(gzip.decompress(tile.read_bytes())):
        p = Polygon([point(x, y) for x, y in ring]).simplify(0.3)
        if not p.is_valid or not (35 < p.area < 4000) or not region.covers(p.centroid):
            continue
        if len(existing.query(p, predicate="intersects")) or paved.intersects(p) or beach.intersects(p):
            continue
        x1, z1, x2, z2 = p.bounds
        cells = [
            (i, j)
            for i in range(int(x1 // 40), int(x2 // 40) + 1)
            for j in range(int(z1 // 40), int(z2 // 40) + 1)
        ]
        if any(p.intersects(other) for cell in cells for other in occupied.get(cell, [])):
            continue
        for cell in cells:
            occupied.setdefault(cell, []).append(p)
        buildings.append(
            {
                "id": -record,
                "height": height if 2.5 <= height <= 45 else 0,
                "points": coords(p.exterior.coords[:-1]),
                "source": "Microsoft",
            }
        )
    print("Microsoft additions:", len(buildings) - osm_count)
# Keep the initial nominal road envelope above for rejecting dubious ML hits.
# Once all accepted footprints are fixed, fit and rebake the whole street graph.
context.widths(roads, way_tags, context_geo, buildings)
if args.atlas:
    fit_road_widths(roads, [b for b in buildings if b["id"] > 0])
    buildings = atlas_import.clear_estimates(roads, buildings, coords)
else:
    fit_road_widths(roads, buildings)
for road in roads:
    if road["nominalWidth"] != road["width"]:
        road["widthEstimated"] = True
        road["widthSource"] += "+clearance"
    else:
        road.pop("nominalWidth")
lines = [LineString(r["points"]) for r in roads]
surfaces = [segment.buffer(r["width"] / 2, quad_segs=5) for segment, r in zip(lines, roads)]
paved = union_all(surfaces).simplify(0.045)
# A continuous central strip wide enough for a car, including all bends
# and the common points between adjacent ways.
usable = paved.buffer(-1.55)
assert usable.geom_type == "Polygon" and all(usable.covers(line) for line in lines), (
    "Broken road or pinch point in the drivable network"
)
assign_heights(buildings, point, snapshot, args.refresh)
if args.refresh:
    roof.stats(roof.regions(tile, buildings, point, coords, region), snapshot)
verified = [] if args.atlas else context.confirmed_candidates(
    buildings, tile, coords, point, region, beach, paved, context_geo
)
print("Additional corroborated footprints:", [b["id"] for b in verified])
buildings.extend(verified)
# Check the final centimetre-rounded polygons, including re-admitted candidates.
polys = [Polygon(b["points"]) for b in buildings]
assert len({b["id"] for b in buildings}) == len(polys)
spatial = STRtree(polys)
for i, poly in enumerate(polys):
    assert poly.is_valid and not poly.intersects(sea), buildings[i]["id"]
    for j in spatial.query(poly, predicate="intersects"):
        if i > j:
            assert poly.intersection(polys[j]).area < 0.001, (
                buildings[i]["id"],
                buildings[j]["id"],
            )
promenade = union_all(
    [
        segment.buffer(r["width"] / 2 + r["sidewalkWidth"], quad_segs=5)
        for segment, r in zip(lines, roads)
    ]
).simplify(0.055)
walls = union_all([Polygon(b["points"]).buffer(0.035, quad_segs=3) for b in buildings])
promenade = promenade.difference(walls)
spawn_road = next(segment for segment, r in zip(lines, roads) if r["id"] == 1568693011)
s = spawn_road.project(Point(730, 195))
a = spawn_road.interpolate(s)
b = spawn_road.interpolate(s + 3)
yaw = math.atan2(a.x - b.x, a.y - b.y)
a_spawn = a
spawn = {
    "x": round(a.x - 1.9 * math.cos(yaw), 2),
    "z": round(a.y + 1.9 * math.sin(yaw), 2),
    "yaw": round(yaw, 6),
}
print(
    len(roads),
    "roads",
    round(sum(segment.length for segment in lines) / 1000, 2),
    "km",
    len(buildings),
    "buildings",
    spawn,
    flush=True,
)
places = enrich(buildings, roads, region, point, snapshot, args.refresh)
context.annotate(buildings, way_tags, zones)
roof.apply(buildings)
observed = context.attach(features, roads, lines)
write(
    "yali.json",
    {
        "source": "OpenCities, Overture Maps Foundation, Microsoft, © OpenStreetMap contributors, ODbL 1.0" if args.atlas else "© OpenStreetMap contributors, ODbL 1.0; Microsoft Global ML Building Footprints, CDLA-Permissive-2.0",
        "snapshot": data["osm3s"]["timestamp_osm_base"],
        "boundary": coords(region.exterior.coords[:-1]),
        "roads": roads,
        "features": features,
        "buildings": buildings,
        "coast": coast,
        "spawn": spawn,
        "places": places,
    },
)


# Bake non-overlapping street surfaces, including every junction, on the CPU.
# All coordinates stay local to avoid loss of precision in WebGL.
def triangles(g):
    mesh = constrained_delaunay_triangles(g)
    tri = get_coordinates(mesh).reshape((-1, 4, 2))[:, :3, :].reshape((-1, 2))
    xy, ii = np.unique(tri.round(3), axis=0, return_inverse=True)
    return [xy.flatten().tolist(), ii.flatten().tolist()]


# Walkable perimeter. No per-road rectangular caps, no coplanar asphalt patches.
walk = promenade.difference(paved)
kerb = walk.intersection(paved.buffer(0.225, quad_segs=3))


# Estimate planting only between opposing coastal carriageways. Exclude junction
# asphalt, the full stone kerb and narrow remnants at median noses.
def coast_side(east):
    return union_all(
        [
            line.buffer(road["width"] / 2 + 5.5, cap_style=2)
            for road, line in zip(roads, lines)
            if "Karadeniz Caddesi" in road["name"]
            and road.get("oneway")
            and (line.coords[-1][0] > line.coords[0][0]) == east
        ]
    )


strip = coast_side(True).intersection(coast_side(False))
median = (
    walk.difference(kerb).intersection(strip).buffer(-0.2, quad_segs=2).buffer(0.18, quad_segs=2)
)
print(f"Planted coastal median estimate: {median.area:.1f} m²")
# A small inset prevents long skinny markings at acute junctions.
inset = paved.buffer(-0.33, quad_segs=4).boundary
edge = []
dash = []
track = []
crossings = list(observed)
drains = []
arrows = []
index = STRtree(lines)
for i, (r, line) in enumerate(zip(roads, lines)):
    if r["kind"] in ("residential", "service", "unclassified"):
        continue
    if line.length < 8:
        continue
    w = r["width"] / 2
    joints = []
    for j in index.query(line, predicate="intersects"):
        if i == j:
            continue
        for hit in get_parts(line.intersection(lines[j])):
            if hit.geom_type != "Point":
                continue
            if (line.project(hit) < 0.1 or line.length - line.project(hit) < 0.1) and roads[j][
                "name"
            ] == r["name"]:
                continue
            joint = hit.buffer(roads[j]["width"] / 2 + 1.4)
            joints.append(joint)
    clear = line.difference(union_all(joints))
    for path in paths(clear):
        if path.length < 10:
            continue
        active = substring(path, 1, path.length - 1)
        track.append([coords(active.coords), w])
        if w > 3.15:
            has_crossing = r["kind"] in ("primary", "secondary") and path.length > 45
            # Don't run the lane separator through pedestrian crossing paint.
            dashes = substring(active, 6 if has_crossing else 0, active.length)
            for x, z, *_ in observed:
                if dashes.distance(Point(x, z)) < 2:
                    dashes = dashes.difference(Point(x, z).buffer(2.8))
            dash.extend(linecoords(dashes))
        if r["kind"] in ("primary", "trunk", "secondary") and path.length > 45:
            if (
                r["kind"] != "trunk"
                and path.interpolate(5).distance(a_spawn) > 10
                and not any(path.interpolate(5).distance(Point(x, z)) < 14 for x, z, *_ in observed)
            ):
                a, b = path.interpolate(5), path.interpolate(6)
                crossings.append(
                    [round(a.x, 2), round(a.y, 2), round(math.atan2(b.y - a.y, b.x - a.x), 6), w]
                )
            if r["kind"] == "primary" and r["oneway"] and w >= 3.5:
                for d in range(28, int(path.length) - 8, 130):
                    a, b = path.interpolate(d), path.interpolate(d + 1)
                    arrows.append(
                        [
                            round(a.x, 2),
                            round(a.y, 2),
                            round(math.atan2(b.y - a.y, b.x - a.x), 6),
                            w,
                        ]
                    )
            for d in range(18, int(path.length) - 5, 32):
                a, b = path.interpolate(d), path.interpolate(d + 1)
                drains.append(
                    [round(a.x, 2), round(a.y, 2), round(math.atan2(b.y - a.y, b.x - a.x), 6), w]
                )
    e = inset.intersection(line.buffer(w + 0.1, quad_segs=2))
    edge.extend(linecoords(e))
# Broad silhouettes under the roads. Beach geometry clipped to the actual OSM shoreline.
south = Polygon(coast + [[coast[-1][0], 4500], [coast[0][0], 4500]]).buffer(0)
shore = union_all([beach, LineString(coast).buffer(8)]).intersection(south)
extras = context.terrain(context_geo, walls, paved, promenade, south, region, roads, lines)
green = (
    union_all(parks).intersection(south).difference(union_all([walls, promenade, *extras.values()]))
)
footprints = union_all([Polygon(b["points"]) for b in buildings])
for key, g in extras.items():
    print(key, round(g.area, 1), "m²")
    assert g.area > 0 and not g.intersects(footprints), key

skyline, outside = surrounding(
    data, tile, widths, point, coords, region, south, promenade, beach, walls
)
write(
    "surfaces.json",
    dict(
        skyline=skyline,
        outside=triangles(outside),
        ground=triangles(south),
        **{name: triangles(g) for name, g in extras.items()},
        grass=triangles(green),
        sand=triangles(shore),
        road=triangles(paved),
        walk=triangles(walk.difference(median)),
        median=triangles(median),
        curb=triangles(kerb),
        rims=linecoords(paved.boundary),
        edge=edge,
        dash=dash,
        track=track,
        crossings=crossings,
        drains=drains,
        arrows=arrows,
    ),
)
