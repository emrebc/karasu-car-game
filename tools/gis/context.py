"""OSM street context, compact extraction, and estimate provenance."""

from collections import defaultdict
import math
from statistics import median
from shapely import Polygon, LineString, Point, union_all, STRtree, get_parts
import numpy as np

FIELDS = {
    "highway",
    "building",
    "building:levels",
    "building:material",
    "building:colour",
    "roof:material",
    "roof:shape",
    "roof:colour",
    "natural",
    "landuse",
    "leisure",
    "width",
    "oneway",
    "name",
    "height",
    "access",
    "junction",
    "footway",
    "waterway",
    "amenity",
    "man_made",
    "surface",
    "service",
    "bridge",
    "tunnel",
    "traffic_signals:direction",
    "crossing",
    "direction",
    "barrier",
    "lanes",
    "maxspeed",
    "sidewalk",
    "width:carriageway",
    "sport",
    "sidewalk:width",
    "shelter_type",
    "traffic_signals",
    "parking",
}


def compact(payload):
    """Do not retain phone, address, operator, person, or account fields."""
    assert "remark" not in payload and len(payload["elements"]) > 1000
    result = []
    for e in payload["elements"]:
        if e["type"] == "relation":
            continue
        item = {k: e[k] for k in ("type", "id", "geometry", "lat", "lon") if k in e}
        item["tags"] = {k: v for k, v in e["tags"].items() if k in FIELDS}
        if e["type"] == "node":
            item["tags"].pop("name", None)
        result.append(item)
    return dict(osm3s=payload["osm3s"], elements=result)


def metres(value):
    try:
        return float(str(value).lower().removesuffix("m").strip().replace(",", "."))
    except ValueError:
        return None


def context(data, project, area, coords):
    features = []
    zones = []
    geometry = defaultdict(list)
    for e in data["elements"]:
        t = e["tags"]
        kind = None
        if e["type"] == "node":
            p = Point(*project(e["lon"], e["lat"]))
            if not area.covers(p):
                continue
            kind = t.get("natural") or t.get("highway") or t.get("amenity") or t.get("man_made")
            if kind not in {
                "tree",
                "traffic_signals",
                "give_way",
                "speed_display",
                "crossing",
                "bus_stop",
                "shelter",
                "drinking_water",
                "bicycle_parking",
                "charging_station",
                "beacon",
                "tower",
            }:
                continue
            pts = coords(p.coords)
        else:
            if t.get("building", "roof") != "roof":
                continue
            points = [project(n["lon"], n["lat"]) for n in e["geometry"]]
            line = LineString(points)
            if not area.intersects(line):
                continue
            if t.get("waterway") == "drain":
                kind = "culvert" if t.get("tunnel") else "channel"
            elif t.get("highway") in ("footway", "steps", "cycleway", "path", "track", "raceway"):
                kind = t["highway"]
                if t.get("bridge"):
                    kind = "footbridge"
                if t.get("footway") == "crossing":
                    kind = "crossing_path"
            elif t.get("building") == "roof":
                kind = "roof"
            elif t.get("amenity") in ("parking", "school"):
                kind = t["amenity"]
            elif t.get("landuse"):
                kind = t["landuse"]
            elif t.get("leisure"):
                kind = t["leisure"]
            elif t.get("barrier") == "fence":
                kind = "fence"
            if not kind:
                continue
            if line.is_closed and kind not in ("raceway", "fence", "footway", "cycleway"):
                p = Polygon(points).buffer(0)
                if kind == "residential" and p.area > 500000:
                    # The entire town is covered by one very coarse residential area.
                    continue
                if kind in {
                    "school",
                    "residential",
                    "industrial",
                    "commercial",
                    "harbour",
                    "park",
                    "pitch",
                    "military",
                }:
                    zones.append((p, kind, e["id"]))
                pts = coords(points[:-1])
            else:
                p = line
                if kind == "cycleway":
                    p = max(
                        (
                            g
                            for g in get_parts(line.intersection(area))
                            if g.geom_type == "LineString"
                        ),
                        key=lambda a: a.length,
                    )
                pts = coords(p.coords)
            geometry[kind].append(p)
            if e["id"] == 391941024 and kind == "park":
                geometry["seafrontPark"].append(p)
        item = dict(id=e["id"], kind=kind, points=pts)
        for k in ("name", "surface", "sport", "crossing", "direction"):
            if t.get(k):
                item[k] = t[k]
        if t.get("traffic_signals:direction"):
            item["direction"] = t["traffic_signals:direction"]
        if metres(t.get("width")):
            item["width"] = metres(t["width"])
        features.append(item)
    return features, geometry, sorted(zones, key=lambda z: z[0].area)


def widths(roads, tags, context, buildings):
    """Prefer a tagged carriageway, otherwise infer local cross sections.

    Widths are estimates even where a crossing length or a lane count constrains them.
    A side street's 25th-percentile corridor is conservative and ignores a single
    projecting corner. Exact wall constraints run independently after this pass.
    """
    walls = [Polygon(b["points"]) for b in buildings]
    obstacles = STRtree(walls)
    lines = [LineString(r["points"]) for r in roads]
    for r, line in zip(roads, lines):
        t = tags[r["id"]]
        k = r["kind"]
        r["widthSource"] = "class"
        r["widthEstimated"] = True
        r["sidewalkWidth"] = 2.4 if k in ("primary", "secondary") else 1.35
        if k == "service":
            r["sidewalkWidth"] = 0.65
        if t.get("surface") == "gravel":
            r["sidewalkWidth"] = 0.52
        for field in ("surface", "sidewalk"):
            if field in t:
                r[field] = t[field]
        for source, attr in [("lanes", "lanes"), ("maxspeed", "speedLimit")]:
            if t.get(source, "").isdigit():
                r[attr] = int(t[source])
        tagged = metres(t.get("width:carriageway", t.get("width")))
        if tagged and 3.5 <= tagged <= 16:
            r.update(width=tagged, widthSource="OSM:width", widthEstimated=False)
        elif r.get("lanes"):
            r.update(width=round(r["lanes"] * 3.2, 1), widthSource="OSM:lanes")
        elif k == "trunk":
            spans = []
            for path in context["crossing_path"]:
                if line.crosses(path):
                    span = sum(line.distance(Point(p)) for p in (path.coords[0], path.coords[-1]))
                    if 5 < span < 13 and span / path.length > 0.9:
                        spans.append(span)
            if len(spans) >= 2:
                r.update(width=round(median(spans), 1), widthSource="OSM:crossings")
        elif t.get("service") == "driveway":
            r.update(width=4.4, widthSource="OSM:driveway")
        elif k in ("residential", "service", "unclassified"):
            samples = []
            for pos in np.arange(6, line.length - 4, 7):
                a, b, c = (
                    line.interpolate(pos - 1),
                    line.interpolate(pos),
                    line.interpolate(pos + 1),
                )
                x, z = c.x - a.x, c.y - a.y
                tangent = math.hypot(x, z)
                if tangent < 0.2:
                    continue
                span = 0
                for sign in (-1, 1):
                    ray = LineString(
                        [b, (b.x - sign * 15 * z / tangent, b.y + sign * 15 * x / tangent)]
                    )
                    hits = obstacles.query(ray, predicate="intersects")
                    if not len(hits):
                        break
                    span += min(b.distance(ray.intersection(walls[j])) for j in hits)
                else:
                    samples.append(span)
            if len(samples) >= 4:
                # Keep at least 1.35 m of walking space and 1.2 m of setback
                # on each side where existing frontages leave enough space.
                width = max(4.8, round(float(np.percentile(samples, 25)) - 5.1, 1))
                if width < r["width"]:
                    r.update(width=width, widthSource="frontages")
        r["nominalWidth"] = r["width"]


def attach(features, roads, lines):
    """Associate tagged signs with a directed centreline. Keep raw OSM positions."""
    index = STRtree(lines)
    observed = []
    for f in features:
        if len(f["points"]) != 1 or f["kind"] not in {
            "traffic_signals",
            "give_way",
            "crossing",
            "bus_stop",
            "speed_display",
        }:
            continue
        p = Point(f["points"][0])
        j = index.nearest(p)
        line = lines[j]
        if p.distance(line) > 8:
            continue
        r = roads[j]
        pos = line.project(p)
        a, b = line.interpolate(max(0, pos - 1)), line.interpolate(pos + 1)
        angle = math.atan2(b.y - a.y, b.x - a.x)
        f.update(roadId=r["id"], bearing=round(angle, 6))
        if f["kind"] == "crossing":
            c = line.interpolate(pos)
            observed.append([round(c.x, 2), round(c.y, 2), round(angle, 6), r["width"] / 2])
    return observed


def terrain(geometry, walls, paved, promenade, south, region, roads, lines):
    """Partition open spaces. Keep bridges over channels and paths out of buildings."""
    clear = south.intersection(region.buffer(3)).difference(union_all([walls, promenade]))
    result = {}

    def add(key, g):
        nonlocal clear
        result[key] = g.intersection(clear)
        clear = clear.difference(result[key])

    def joined(kind):
        return union_all(geometry[kind])

    add("pool", joined("swimming_pool"))
    # The district boundary follows the near bank, with offsets of up to
    # 15 m. Keep the visible opposite bank, excluding paved crossings.
    banks = joined("channel").buffer(2, cap_style=2).intersection(region.buffer(20))
    result["channel"] = banks.intersection(south).difference(
        union_all([walls, promenade, result["pool"]])
    )
    clear = clear.difference(result["channel"])
    add("parking", joined("parking"))
    add("pitch", joined("pitch"))
    add(
        "paths",
        union_all(
            [
                joined(k).buffer(w, cap_style=2)
                for k, w in (
                    ("footway", 0.88),
                    ("path", 0.74),
                    ("cycleway", 1.15),
                    ("track", 1.56),
                    ("raceway", 2.15),
                )
            ]
        ),
    )
    # Courtyards are estimated from tagged compounds. Preserve a small planting
    # strip around their perimeter and reserve the central lawn for residential sites.
    yards = [p.buffer(-0.6) for p in geometry["school"] + geometry["commercial"]]
    perimeter = walls.buffer(1.42, quad_segs=2)
    for p in geometry["residential"]:
        yards.append(perimeter.intersection(p.buffer(-0.65)))
    add("yard", union_all(yards))
    # Sahil Parkı extends only to the inland edge of the sandy beach.
    add("plaza", joined("seafrontPark").intersection(south.buffer(-0.3)))
    gravel = union_all(
        [
            l.buffer(r["width"] / 2, quad_segs=5)
            for l, r in zip(lines, roads)
            if r.get("surface") == "gravel"
        ]
    )
    other = union_all(
        [
            l.buffer(r["width"] / 2, quad_segs=5)
            for l, r in zip(lines, roads)
            if r.get("surface") != "gravel"
        ]
    )
    result["gravel"] = gravel.intersection(paved).difference(other)
    return result


# Palette samples interpreted from the dated oblique views documented in
# src/city-profiles.ts and src/city.ts. Keyed to these footprints only.
FACADES = {
    -15330: ("#bf7963", 1, 6.23),
    -31889: ("#efece6", 1, 4.5),
    -21020: ("#e4c7a8", 5, 15.5),
    -5630: ("#b4c494", None, None),
    992697887: ("#e0d2b6", None, None),
    -12716: ("#efd6c4", 3, 9.3),
    -33078: ("#efd6c4", 3, 9.3),
    -39954: ("#f2eee6", 5, 15.5),
    -16815: ("#f2eee6", None, None),
    -69998: ("#e3c2a7", None, None),
    1308588666: ("#cfb7a3", None, None),
    942466046: ("#e3ceb4", None, None),
    279611645: ("#e9eadc", None, None),
}


def annotate(buildings, tags, zones):
    from PIL import ImageColor

    for b in buildings:
        poly = Polygon(b["points"])
        for zone, kind, idx in zones:
            if zone.contains(poly.centroid) and poly.intersection(zone).area >= 0.65 * poly.area:
                b["zone"] = kind
                b["zoneId"] = idx
                break
        t = tags.get(b["id"], {})
        for k, out in [
            ("roof:shape", "roofShape"),
            ("roof:material", "roofMaterial"),
            ("building:material", "wallMaterial"),
        ]:
            if k in t:
                b[out] = t[k]
        if b.get("levels"):
            b["levelsSource"] = "OSM"
        for k, out, src in [
            ("roof:colour", "roofColor", "roofColorSource"),
            ("building:colour", "wallColor", "colorSource"),
        ]:
            if k in t:
                try:
                    b[out] = "#%02x%02x%02x" % ImageColor.getrgb(t[k].lower())[:3]
                    b[src] = "OSM"
                except ValueError:
                    pass
        if b["id"] in FACADES:
            tint, levels, height = FACADES[b["id"]]
            if not b.get("wallColor"):
                b["wallColor"] = tint
                b["colorSource"] = (
                    "photo:visual"
                    if b["id"] in (1308588666, 942466046, 279611645)
                    else "Mapillary:visual"
                )
            if levels and not b.get("levels"):
                b.update(levels=levels, levelsSource="Mapillary:visual")
                if b.get("estimated"):
                    b.update(height=height, heightSource="Mapillary:visual")
                    b.pop("heightSamples", None)
            if b["id"] in (-15330, -31889):
                b.setdefault("roofShape", "gabled")
                if not b.get("roofColor"):
                    b.update(
                        roofColor="#af5540" if b["id"] == -15330 else "#a84942",
                        roofColorSource="Mapillary:visual",
                    )


def confirmed_candidates(buildings, tile, coords, point, region, beach, paved, geometry):
    """Reconsider near-misses only after the actual drive envelope is fixed.

    These are still ML detections. Only candidates corroborated by another
    date and source are eligible for a smaller separation than the 1.5 m
    nominal rejection pass. Do not use the Overture mirror as a second vote.
    """
    import gzip, json
    from heights import assign_heights
    import roof

    samples = json.loads(gzip.decompress(roof.CACHE.read_bytes()))["samples"]
    existing = {b["id"] for b in buildings}
    occupied = STRtree([Polygon(b["points"]).buffer(0.6, quad_segs=3) for b in buildings])
    excluded = union_all(
        [
            beach,
            paved.buffer(0.75),
            *(
                p
                for k in (
                    "swimming_pool",
                    "parking",
                    "pitch",
                    "park",
                    "roof",
                    "playground",
                    "cemetery",
                )
                for p in geometry[k]
            ),
        ]
    )
    candidates = []
    for i, ring, _ in json.loads(gzip.decompress(tile.read_bytes())):
        if -i in existing or str(-i) not in samples:
            continue
        p = Polygon([point(x, y) for x, y in ring]).simplify(0.3)
        if not p.is_valid or not 200 <= p.area <= 2000 or not region.covers(p):
            continue
        if len(occupied.query(p, predicate="intersects")) or excluded.intersects(p):
            continue
        b = dict(
            id=-i,
            height=0,
            points=coords(p.exterior.coords[:-1]),
            source="Microsoft",
            confirmation="Sentinel-2+GBHM",
        )
        digest, n, votes = samples[str(-i)]
        if digest != roof.geometry_key(b) or any(roof.classify(v) != "tile" for v in votes):
            continue
        if any(Polygon(other["points"]).distance(p) < 0.61 for other in candidates):
            continue
        candidates.append(b)
    assign_heights(candidates, point, None, False)
    return [
        b
        for b in candidates
        if b.get("heightSamples", 0) >= 1 and b["heightSamples"] + samples[str(b["id"])][1] >= 3
    ]
