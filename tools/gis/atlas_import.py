"""Turn the OpenCities inventory into the driving world's footprint layer."""

import gzip
import json
from pathlib import Path
from shapely import Polygon, Point, STRtree, get_parts
from shapely.ops import orient

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / ".local/atlas/world"


def read(name):
    return json.loads(
        gzip.decompress((ROOT / "atlas/gis/source" / (name + ".json.gz")).read_bytes())
    )


def footprints(roads, sea, region, tags, coords):
    from shapely import LineString

    atlas = json.loads((ROOT / "atlas/gis/world.json").read_bytes())
    import roof

    graph = atlas["buildings"]
    assert atlas["snapshot"] == read("ways")["osm3s"]["timestamp_osm_base"]
    roof.CACHE = ROOT / "atlas/roofs.json.gz"
    for row in graph:
        for field in ("roofColor", "roofSamples", "roofColorSource"):
            row.pop(field, None)
    roof.apply(graph)
    # Keep the full-precision OSM centre lines for car navigation and intersections.
    for r in roads:
        candidates = [s for s in atlas["roads"] if s["id"] == r["id"]]
        if candidates:
            path = LineString(r["points"])
            near = min(
                candidates,
                key=lambda s: path.hausdorff_distance(LineString(s["points"])),
            )
            r["openCities"] = near["openCities"]
    segments = [LineString(r["points"]) for r in roads]
    lines = STRtree(segments)
    rows = []
    geometries = []
    cells = {}
    skipped = {}

    def bucket(p):
        x, z, u, v = p.bounds
        return [
            (a, b)
            for a in range(int(x // 40), int(u // 40) + 1)
            for b in range(int(z // 40), int(v // 40) + 1)
        ]

    # Keep surveyed OSM footprints first. Quantization of the half-metre
    # rings can create thin overlaps, so trim slivers from the lower priority one.
    for src in sorted(atlas["buildings"], key=lambda r: r["id"] < 0):
        b = dict(src)
        identifier = b["id"]
        poly = Polygon(b["points"])
        if not poly.is_valid:
            poly = poly.buffer(0)
        poly = poly.difference(sea)
        peers = (
            {k for cell in bucket(poly) for k in cells.get(cell, [])}
            if not poly.is_empty
            else set()
        )
        for k in sorted(peers):
            other = geometries[k]
            if poly.intersection(other).area > 1e-5:
                poly = poly.difference(other.buffer(0.025))
        pieces = [
            p for p in get_parts(poly) if p.geom_type == "Polygon" and not p.interiors
        ]
        if not pieces or max(p.area for p in pieces) < 9:
            skipped[identifier] = "overlap-or-invalid"
            continue
        p = max(pieces, key=lambda p: p.area)
        # Winding must be the same for the placement and facade code.
        p = Polygon(coords(orient(p, sign=-1).exterior.coords[:-1]))
        if (
            not p.is_valid
            or p.intersects(sea)
            or not region.buffer(1).covers(p.centroid)
        ):
            skipped[identifier] = "shore-or-boundary"
            continue
        closest = lines.nearest(p)
        gap = segments[closest].distance(p)
        if gap < (
            max(2.6, roads[closest]["width"] / 2 + 0.12) if identifier < 0 else 0.05
        ):
            skipped[identifier] = "road-overlap"
            continue
        if any(p.intersection(geometries[k]).area > 0.0001 for k in peers):
            skipped[identifier] = "rounding-overlap"
            continue
        b["points"] = coords(p.exterior.coords[:-1])
        t = tags.get(identifier, {})
        if t.get("building") not in (None, "yes"):
            b["kind"] = t["building"]
        if t.get("name"):
            b["name"] = t["name"]
        if not 1 <= b["height"] <= 100:
            b["height"] = 0
        for cell in bucket(p):
            cells.setdefault(cell, []).append(len(rows))
        rows.append(b)
        geometries.append(p)
    from collections import Counter

    print("OpenCities to road network", len(rows), Counter(skipped.values()))
    (OUT / "excluded.json").write_text(json.dumps(skipped))
    return rows


def coast_layout(layout, walls):
    from shapely import LineString

    # Keep the real waterfront footprints. Suppress conflicting speculative props.
    layout["removed"] = []
    for key, margin in dict(
        benches=1.4, stops=3, playgrounds=12, shades=3.8, facilities=7, courts=13
    ).items():
        layout[key] = [p for p in layout[key] if walls.distance(Point(*p[:2])) > margin]
    for key in ["paths", "playPaths"]:
        layout[key] = [
            p for p in layout[key] if walls.distance(LineString([p[:2], p[2:]])) > 1.6
        ]


def clear_estimates(roads, buildings, coords):
    from shapely import LineString, union_all

    envelope = union_all(
        [LineString(r["points"]).buffer(r["width"] / 2 + 0.6) for r in roads]
    )
    out = []
    path = OUT / "excluded.json"
    skipped = json.loads(path.read_text())
    for b in buildings:
        p = Polygon(b["points"])
        if b["id"] < 0 and envelope.intersects(p):
            parts = [
                q
                for q in get_parts(p.difference(envelope))
                if q.geom_type == "Polygon" and q.area > max(13, p.area * 0.78)
            ]
            if not parts:
                skipped[str(b["id"])] = "carriageway"
                continue
            a = coords(orient(parts[0].simplify(0.04), sign=-1).exterior.coords[:-1])
            if not Polygon(a).is_valid or not p.buffer(0.02).covers(Polygon(a)):
                skipped[str(b["id"])] = "clip"
                continue
            b["points"] = a
            b["adjusted"] = "street"
        out.append(b)
    path.write_text(json.dumps(skipped))
    return out
