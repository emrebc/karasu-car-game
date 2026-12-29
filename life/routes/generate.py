"""Bake footpaths on the same local XZ triangles used by the Atlas driver."""

import json
import math
from collections import Counter
from pathlib import Path

import numpy as np
import shapely as sh
from shapely import LineString, Point, Polygon

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
WORLD = ROOT / ".local/atlas/world"


def read(path):
    return json.loads(path.read_text())


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n")


def mesh(pair):
    xy, idx = pair
    vertices = np.asarray(xy).reshape(-1, 2)
    triangles = sh.polygons(vertices[np.asarray(idx, dtype=int).reshape(-1, 3)])
    return sh.union_all(triangles[sh.area(triangles) > 1e-9])


def triangles(shape):
    # Preserve the original coordinates and use the same convention as extract.py.
    t = sh.constrained_delaunay_triangles(shape)
    xy = sh.get_coordinates(t).reshape(-1, 4, 2)[:, :3, :].reshape(-1, 2)
    vertices, indices = np.unique(xy.round(5), axis=0, return_inverse=True)
    return [vertices.ravel().tolist(), indices.ravel().tolist()]


def prepare(geometry):
    sh.prepare(geometry)
    return geometry


def near(g, x, z):
    # Clip before overlay so distant roads cannot change a local result.
    return sh.clip_by_rect(g, x - 15, z - 15, x + 15, z + 15).buffer(0)


def static_obstacles(base, beach, details, surf):
    solids = [Polygon(b["points"]) for b in base["buildings"] if b["id"] not in beach["removed"]]
    solids.extend(mesh(surf[k]) for k in ("pool", "channel", "pitch"))
    for rows, radius in [
        (details["bins"], 0.42),
        (beach["benches"], 1.12),
        (beach["stops"], 1.95),
        (beach["facilities"], 2.3),
        (beach["shades"], 1.08),
        (read(ROOT / "atlas/trees.json"), 0.4),
    ]:
        solids.extend(Point(x, z).buffer(radius) for x, z, *_ in rows)
    for f in base["features"]:
        kind = f["kind"]
        if kind in ("shelter", "tree", "bus_stop", "drinking_water", "bicycle_parking"):
            radius = {"shelter": 1.9, "tree": 0.45}.get(kind, 0.35)
            solids.append(Point(f["points"][0]).buffer(radius))
        if kind == "fence" and len(f["points"]) >= 2:
            solids.append(LineString(f["points"]).buffer(0.10))
    # Be conservative even about candidates which may later be culled live.
    for k, x, z, u, v, _road in read(ROOT / "atlas/street/sites.json"):
        solids.append(LineString([(x, z), (u, v)]).buffer([0.57, 0.42, 0.39, 0.31][k]))
    return sh.STRtree(solids)


def make():
    base, surf, beach = [read(WORLD / (k + ".json")) for k in ("yali", "surfaces", "promenade")]
    details = read(ROOT / "src/street-details.json")
    road = mesh(surf["road"])
    median = mesh(surf["median"])
    paving = sh.union_all(
        [mesh(surf["walk"]), mesh(surf["curb"]), mesh(beach["walk"]), mesh(beach["border"])]
    )
    border = Polygon(base["boundary"])
    obstacles = static_obstacles(base, beach, details, surf)
    runtime = read(ROOT / ".local/life/obstacles.json")
    live = [Point(x, z).buffer(.4) for x, z in runtime["trees"]]
    for kind, points in runtime["objects"]:
        if len(points)>1:
            shape = Polygon(points) if len(points)>2 else LineString(points)
            live.append(shape.buffer(.08 if kind == "prop" else .24))
    props = sh.STRtree(live)
    axes = sh.STRtree([LineString(r["points"]) for r in base["roads"]])
    observed = {tuple(f["points"][0]): f for f in base["features"] if f["kind"] == "crossing"}
    rejected = {}
    drawn = []
    pads = []
    routes = []

    for index, (x, z, a, w) in enumerate(surf["crossings"]):
        c, d = math.cos(a), math.sin(a)
        center = Point(x, z)
        rec = observed.get((x, z))
        ridx = axes.nearest(center)
        way = base["roads"][ridx]
        if axes.geometries[ridx].distance(center) > 0.06 or abs(way["width"] / 2 - w) > 0.08:
            rejected[index] = "axis"
            continue

        # Keep both waiting points normal to the painted axis, then search
        # each sidewalk in both tangent directions for an obstacle-free approach.
        def pt(along, across, x=x, z=z, c=c, d=d):
            return (round(x + c * along - d * across, 4), round(z + d * along + c * across, 4))

        local = near(road, x, z)
        # Provenance for each actual ramp, independent of street width estimates.
        def ramp(sign, e, x=x, z=z, c=c, d=d, a=a):
            return any(
                abs((rx - x) * c + (rz - z) * d) < 0.16
                and abs(sign * ((rz - z) * c - (rx - x) * d) - e) < 0.40
                and sign * math.cos(angle - a) > 0.995
                for rx, rz, angle in details["ramps"]
            )

        grass = near(median, x, z)
        stone = near(paving, x, z)
        hard = prepare(
            stone.union(grass).buffer(0.002).buffer(-0.002).difference(local).intersection(border)
        )
        nearby = obstacles.query(center.buffer(14))
        blocks = prepare(sh.union_all([obstacles.geometries[i] for i in nearby] + drawn))

        fixtures = prepare(sh.union_all([live[i] for i in props.query(center.buffer(14))]))
        def clear(line, blocks=blocks, fixtures=fixtures):
            return not blocks.intersects(line.buffer(0.67)) and not fixtures.intersects(line.buffer(.54))

        # The painted stripes are 2.90 m long. Stay on this same crossing,
        # but move away from lampposts added by the running game.
        for shift in (0, -.45, .45, -.75, .75, -.88, .88):
            guide = LineString([pt(shift, -12), pt(shift, 12)])
            spans = [p for p in sh.get_parts(local.intersection(guide)) if p.distance(Point(pt(shift,0))) < 0.001]
            if len(spans) != 1:
                rejected[index] = "ambiguous"
                continue
            endpoints = sorted((pz - z) * c - (px - x) * d for px, pz in spans[0].coords)
            edge = [-endpoints[0], endpoints[-1]]
            if any(abs(e - w) > 0.44 for e in edge):
                rejected[index] = "junction"
                continue

            choices = []
            for si, sign in enumerate((-1, 1)):
                found = []
                for inset in (1.04, 0.91, 0.78, 0.71, 0.65, 0.61):
                    u = sign * (edge[si] + inset)
                    wait = pt(shift, u)
                    if not hard.covers(Point(wait).buffer(0.60)):
                        continue
                    for length in (4.4, 3.4, 2.8, 2.1, 1.55, 1.18):
                        for direction in (-sign, sign):
                            end = pt(shift + length * direction, u)
                            side = LineString([wait, end])
                            capsule = side.buffer(0.60)
                            if not hard.covers(capsule) or not clear(side):
                                continue
                            pocket = grass.intersects(capsule)
                            # Prefer existing pavement to creating a refuge patch.
                            score = length + min(inset, 0.9) * 1.5 - (8 if pocket else 0)
                            found.append((score, wait, end, pocket))
                if found:
                    choices.append(max(found, key=lambda v: v[0]))
            if len(choices) != 2:
                rejected[index] = "landing"
                continue
            (_, wait0, start, r0), (_, wait1, end, r1) = choices
            link = LineString([wait0, wait1])
            if not clear(link) or not border.covers(link.buffer(0.67)):
                rejected[index] = "blocked"
                continue
            if r0 and r1:
                rejected[index] = "median"
                continue
            break
        else:
            continue
        rejected.pop(index, None)
        ramps = [ramp(-1, edge[0]), ramp(1, edge[1])]
        path = LineString([start, wait0, wait1, end])
        if r0 or r1:
            side = -1 if r0 else 1
            # Extend the island paving all the way to the kerb and keep the
            # 2.9 m zebra approach free of ornamental median grass.
            pad = LineString([pt(0, side * (w - 0.4)), pt(0, side * (w + 2))]).buffer(
                1.46, cap_style="flat"
            )
            pad = pad.union(LineString([start, wait0] if r0 else [wait1, end]).buffer(0.79))
            pads.append(pad)
        drawn.append(path.buffer(0.66))
        routes.append(
            dict(
                id=index,
                roadId=way["id"],
                name=way["name"],
                center=[x, z],
                angle=a,
                offset=shift,
                halfWidth=w,
                edges=[round(e, 4) for e in edge],
                points=[start, wait0, wait1, end],
                estimated=True,
                ramps=ramps,
                refuge=r0 or r1,
                refugeSide=-1 if r0 else 1 if r1 else 0,
                **({"osmId": rec["id"]} if rec else {}),
            )
        )

    mask = sh.union_all(pads)
    data = {
        "paving": triangles(median.intersection(mask)),
        "median": triangles(median.difference(mask)),
    }
    # Reread tessellated layers, not just the polygons requested above.
    pads_final = mesh(data["paving"])
    grass_final = mesh(data["median"])
    delta = pads_final.union(grass_final).symmetric_difference(median).area
    assert delta < 0.01 and pads_final.intersection(grass_final).area < 0.0001
    for item in routes:
        x, z = item["center"]
        island = near(pads_final, x, z)
        platform = near(paving, x, z).union(island).buffer(0.002).buffer(-0.002)
        asphalt = near(road, x, z)
        points = item["points"]
        for pair in (points[:2], points[2:]):
            side = LineString(pair)
            assert platform.covers(side.buffer(0.59)), item["id"]
            assert side.distance(asphalt) >= 0.59
        crossing = LineString(points[1:3])
        assert platform.union(asphalt).buffer(0.002).covers(crossing.buffer(0.46))
        assert len(sh.get_parts(crossing.intersection(asphalt))) == 1
        if "osmId" in item:
            assert observed[tuple(item["center"])]["roadId"] == item["roadId"]
    write(HERE / "routes.json", routes)
    write(HERE / "refuges.json", data)
    report = ROOT / ".local/life/routes"
    report.mkdir(parents=True, exist_ok=True)
    write(
        report / "bake-report.json",
        {
            "snapshot": base["snapshot"],
            "rejected": rejected,
            "medianDelta": delta,
            "pavedArea": pads_final.area,
            "refuges": len(pads),
            "accepted": len(routes),
        },
    )
    print("accepted", len(routes), "islands", len(pads), "OSM", sum("osmId" in r for r in routes))
    print("rejected", Counter(rejected.values()))
    print("accepted per street", Counter(r["name"] for r in routes))
    print(
        "median area paved (m²)", round(pads_final.area, 3), "symmetric difference", round(delta, 5)
    )


if __name__ == "__main__":
    make()
