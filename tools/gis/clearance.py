"""Fit estimated rights of way around immutable surveyed and ML-derived footprints."""

import math

import numpy as np
from shapely import LineString, Point, Polygon, STRtree, points
from shapely.ops import nearest_points


def junctions(lines):
    index = STRtree(lines)
    return {
        (a, b)
        for a, line in enumerate(lines)
        for b in index.query(line, predicate="intersects")
        if a < b
    }


def fit_road_widths(roads, buildings):
    polys = [Polygon(b["points"]) for b in buildings]
    index = STRtree(polys)
    # Shared points and parallel carriageways must move together. Use samples
    # at most seven metres apart, then a smooth displacement field with a
    # ten-metre standard deviation around each close approach.
    before = junctions([LineString(r["points"]) for r in roads])
    radius = 10
    vertices = []
    groups = []
    # Keep the original vertices (including every junction) regardless of shift.
    anchors = []
    for r in roads:
        group = []
        original = []
        for a, b in zip(r["points"], r["points"][1:]):
            original.append(len(group))
            n = math.ceil(math.dist(a, b) / 7)
            group.extend(np.linspace(a, b, n, endpoint=False))
        original.append(len(group))
        anchors.append(original)
        group.append(r["points"][-1])
        groups.append(np.arange(len(group)) + len(vertices))
        vertices.extend(group)
    xy = np.array(vertices)
    grid = STRtree(points(xy))
    delta = np.zeros_like(xy)
    # Each probe gives a local half-plane constraint in the direction
    # away from the wall. Segment endpoints cover turns in the displaced road.
    segments = []
    for r, ids in zip(roads, groups):
        for j in ids[:-1]:
            line = LineString(xy[j : j + 2])
            for i in index.query(line, predicate="dwithin", distance=r["width"] / 2 + 4.6):
                for probe in (line, Point(xy[j]), Point(xy[j + 1])):
                    a, b = nearest_points(probe, polys[i])
                    unit = np.array(a.coords[0]) - np.array(b.coords[0])
                    value = np.linalg.norm(unit)
                    assert value > 0, f"Check centreline of {r['id']} crossing a footprint"
                    unit /= value
                    t = line.project(a, normalized=True)
                    nearby = grid.query(a, predicate="dwithin", distance=radius * 3)
                    distances = xy[nearby] - np.array(a.coords[0])
                    influence = np.exp(-np.sum(distances**2, axis=1) / (2 * radius**2))
                    segments.append(
                        (j, t, unit, value, nearby, influence[:, None] * unit, r["width"] / 2)
                    )
    segments.sort(key=lambda s: -s[3])
    # Try the nominal carriageway first. Relax the target in bottlenecks
    # between opposing facades, then limit each way by the exact final
    # minimum separation. Even after mesh simplification gutters stay clear.
    for rep in range(9):
        for j, t, u, v, nearby, influence, h in segments:
            target = min(h, 3.4) if rep < 5 else min(h, 2.55)
            shift = (target + 0.60 - v) - ((1 - t) * delta[j] + t * delta[j + 1]) @ u
            if shift > 0:
                delta[nearby] += influence * shift
        maximum = np.linalg.norm(delta, axis=1)
        delta /= np.maximum(1, maximum / 3.75)[:, None]
    moved = xy + delta
    for r, ids, original in zip(roads, groups, anchors):
        keep = np.linalg.norm(delta[ids], axis=1) > 0.035
        keep[original] = True
        r["points"] = np.round(moved[ids[keep]], 2).tolist()
        line = LineString(r["points"])
        d = polys[index.nearest(line)].distance(line)
        r["width"] = min(r["width"], math.floor((d - 0.55) * 20) / 10)
        assert r["width"] >= 3.5, f"Too narrow for a car: {r['id']}"
    after = junctions([LineString(r["points"]) for r in roads])
    assert before == after, f"Changed junctions: {before ^ after}"
