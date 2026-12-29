"""Find paired routes where a straight sidewalk has room for two walkers."""

import json
import math

import shapely as sh
from generate import HERE, mesh, read
from shapely import LineString, Point, Polygon


def make():
    base = read(".local/atlas/world/yali.json")
    surf = read(".local/atlas/world/surfaces.json")
    park = read(".local/atlas/world/promenade.json")
    runtime = read(".local/life/obstacles.json")
    stone = sh.union_all(
        [mesh(park["walk"]), mesh(park["border"]), mesh(surf["walk"])]
    ).intersection(Polygon(base["boundary"]))
    sh.prepare(stone)
    painted = []
    for x, z, a, w in surf["crossings"]:
        painted.append(
            LineString(
                [(x - math.sin(a) * t, z + math.cos(a) * t) for t in (-w - 1, w + 1)]
            ).buffer(1.5)
        )
    blocks = [*painted]

    def add(arr, radius):
        blocks.extend(sh.buffer(arr, radius, quad_segs=8))

    add([Polygon(b["points"]) for b in base["buildings"]], 0.25)
    add([Polygon(p) for k, p in runtime["objects"] if k == "prop"], 0.10)
    add([Polygon(p) for k, p in runtime["objects"] if k != "prop"], 0.25)
    add([Point(p) for p in runtime["trees"]], 0.42)
    add([Point(p[:2]) for p in read("atlas/trees.json")], 0.42)
    add([LineString(r["points"]) for r in read("life/routes/routes.json")], 0.74)
    blocks.extend(LineString(r["points"]).buffer(r["width"] / 2 + 0.13) for r in base["roads"])
    blocks.extend(
        LineString(r["points"]).buffer(r["width"] / 2 + 0.14)
        for r in read("life/coastal/corridors.json")
    )
    blocks.extend(
        LineString([(x, z), (u, v)]).buffer([0, 0.42, 0.39, 0.31][k] + 0.15)
        for k, x, z, u, v, _ in read("atlas/street/sites.json")
        if k
    )
    for data, r in [
        (park["benches"], 1.2),
        (park["stops"], 2.1),
        (read("src/street-details.json")["bins"], 0.6),
    ]:
        add([Point(p[:2]) for p in data], r)
    index = sh.STRtree(blocks)
    offers = []
    for r in base["roads"]:
        if r.get("sidewalkWidth", 0) < 2:
            continue
        for (x, z), (u, v) in zip(r["points"], r["points"][1:]):
            total = math.hypot(u - x, v - z)
            if total < 13:
                continue
            c, d = (u - x) / total, (v - z) / total
            for sign in [-1, 1]:
                for shift in [0.722, 1.13, 2.44]:
                    k = sign * (r["width"] / 2 + shift)
                    gap = 1.151 if shift < 1 else 1.27
                    dx, dz = round(-d * sign * gap, 5), round(c * sign * gap, 5)

                    def pos(t, x=x, z=z, c=c, d=d, k=k):
                        return (round(x - d * k + c * t, 4), round(z + c * k + d * t, 4))

                    for start in range(0, int(total) - 12, 2):
                        for length in [31, 22, 17, 13.35]:
                            if start + length > total:
                                continue
                            p, q = pos(start), pos(start + length)
                            l = LineString([p, q])
                            side = LineString([(a + dx, b + dz) for a, b in [p, q]])
                            strip = l.union(side).convex_hull
                            if len(index.query(strip, predicate="dwithin", distance=0.58)):
                                continue
                            if not stone.covers(strip.buffer(0.512)):
                                continue
                            offers.append((length, p, q, [dx, dz], strip))
                            break
    print("candidates", len(offers))
    chosen = []
    spawn = Point(729.15, 196.75)
    for length, p, q, delta, strip in sorted(
        offers, key=lambda r: (round(r[4].distance(spawn) / 250), -r[0])
    ):
        if any(strip.distance(other) < 6 for _, other in chosen):
            continue
        n = math.ceil(length / 8)
        points = [
            (round(p[0] + (q[0] - p[0]) * i / n, 4), round(p[1] + (q[1] - p[1]) * i / n, 4))
            for i in range(n + 1)
        ]
        chosen.append(({"id": len(chosen), "points": points, "beside": delta}, strip))
    print(
        "total",
        len(chosen),
        "near spawn",
        [
            (round(g.distance(spawn)), round(LineString(r["points"]).length))
            for r, g in sorted(chosen, key=lambda pair: pair[1].distance(spawn))[:10]
        ],
    )
    # Preserve near-spawn activity, then distribute the remaining pairs.
    focus = [spawn, Point(240, -14), Point(905, 286), Point(740, 307)]
    selected = []

    def keep(item):
        chosen.remove(item)
        item[0]["id"] = len(selected)
        selected.append(item)

    for _ in range(3):
        for p in focus:
            if chosen:
                keep(min(chosen, key=lambda item: item[1].distance(p)))
    while chosen and len(selected) < 40:
        keep(
            max(
                chosen,
                key=lambda item: (
                    min(item[1].distance(t) for _, t in selected)
                    + 1.7 * LineString(item[0]["points"]).length
                ),
            )
        )

    (HERE / "doubles.json").write_text(
        json.dumps([r for r, _ in selected], separators=(",", ":")) + "\n"
    )


if __name__ == "__main__":
    make()
