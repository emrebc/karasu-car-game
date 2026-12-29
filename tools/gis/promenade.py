"""Bake the fictional promenade separately from the unmodified survey.
Run after extract.py from the project root. Coordinates are metres, south +Z.
"""
import json
import math
import random
from pathlib import Path

import numpy as np
import shapely as sh
from shapely.geometry import Point, LineString, Polygon

import sys
open_beach = '--coast' in sys.argv
atlas = open_beach or '--atlas' in sys.argv
root = Path('.local/atlas/world' if atlas else 'public/world')
data, surfaces = (json.loads((root / f'{key}.json').read_text())
                  for key in ('yali', 'surfaces'))
park = Polygon(next(f['points'] for f in data['features'] if f['id'] == 391941024))
# Ordered westbound lanes including the short unnamed connector.
ids = [1568785092, 1568693011, 996813701, 1568692993, 1568692994]
roads = [next(r for r in data['roads'] if r['id'] == n) for n in ids]
axis = LineString([p for r in roads for p in r['points']])
strip = Polygon([*axis.coords, [-1775, -3500], [2255, -3500]]).buffer(0)
harbour = next(Polygon(f['points']).buffer(0) for f in data['features'] if f['kind']=='harbour')
# Retain the entire footprint at the protected boundaries, including untagged
# buildings and the industrial port site. Do not modify the survey or Atlas.
reserve = park
if open_beach:
    terminal = Polygon(next(f['points'] for f in data['features'] if f['id'] == 1240292931))
    reserve = sh.union_all([park, harbour, terminal])
    # Recover the original footprint IDs used by parkPavilion in city.ts.
    # The eight models, plaza cutouts and planting must share a single survey.
    earlier = json.loads(Path('public/world/yali.json').read_text())
    assert next(f['points'] for f in earlier['features'] if f['id'] == 391941024) == list(map(list, park.exterior.coords[:-1]))
    previous = [b for b in earlier['buildings'] if park.intersects(Polygon(b['points']))]
    replaced = [b['id'] for b in data['buildings'] if park.intersects(Polygon(b['points']))]
    data['buildings'] = [b for b in data['buildings'] if b['id'] not in replaced] + previous
removed = []
for h in data['buildings']:
    shape = Polygon(h['points'])
    if open_beach and h.get('zone') == 'harbour':
        continue
    if strip.contains(shape.centroid) and not reserve.intersects(shape):
        removed.append(h['id'])


def layer(name):
    xy, idx = surfaces[name]
    polys = sh.polygons(np.array(xy).reshape(-1, 2)[np.array(idx).reshape(-1, 3)])
    return sh.union_all(polys[sh.intersects(polys, axis.buffer(185))]).buffer(0)


def triangles(shape):
    tri = sh.constrained_delaunay_triangles(shape)
    points = sh.get_coordinates(tri).reshape(-1, 4, 2)[:, :3].reshape(-1, 2)
    xy, indices = np.unique(np.round(points, 3), axis=0, return_inverse=True)
    return [xy.flatten().tolist(), indices.flatten().tolist()]


road = layer('road')
water = layer('channel')
# Existing walk remains the inner band. Cut out all other raised surfaces
# to prevent overlapping triangles and retain junctions and park entrances.
base = axis.buffer(13.2, single_sided=True).union(
    LineString(roads[-1]['points']).buffer(14.5, single_sided=True))
base = base.difference(park.union(water)).difference(road)
if atlas:
    vacant = set(removed) if open_beach else set()
    walls = sh.union_all([Polygon(h['points']) for h in data['buildings']
                          if h['id'] not in vacant]).buffer(.15)
    base = base.difference(walls)
extra = base.difference(layer('walk')).difference(layer('median'))
rim = base.difference(base.buffer(-.28)).difference(road.buffer(4)).intersection(extra)
extra = extra.difference(rim)
beach = layer('sand').difference(park.buffer(3)).difference(layer('paths').buffer(2))
beach = beach.difference(water.buffer(5)).difference(road.buffer(17)).buffer(-2.4)
sea = Polygon([*data['coast'], [4500, -4000], [-4500, -4000]]).buffer(0)
district = Polygon(data['boundary']).buffer(0)
beach = beach.difference(sea.buffer(9)).intersection(district.buffer(-2))
sh.prepare(beach)
sh.prepare(base)
rng = random.Random(1559)
poles = [(631, 141.3), (665, 157.84), (699, 174.37), (735, 191.88)]


def offset(s, d):
    a, b = axis.interpolate(s - 2), axis.interpolate(s + 2)
    ang = math.atan2(b.y - a.y, b.x - a.x)
    p = axis.interpolate(s)
    return [round(p.x - d * math.sin(ang), 2), round(p.y + d * math.cos(ang), 2), round(ang, 5)]


def on_walk(item, margin):
    x, z = item[:2]
    return (district.contains(Point(x,z).buffer(margin)) and base.contains(Point(x, z).buffer(margin)) and
            all(math.hypot(x-a, z-b) > margin+1 for a, b in poles))


stops, seats, play, shades = [], [], [], []
for s in range(109, int(axis.length), 298):
    for shift in [0, 10, -10, 20, -20, 36, -36]:
        stop = offset(s + shift, 7.7 if s > 3220 else 6.5)
        if on_walk(stop, 2.45):
            stops.append(stop)
            break
for s in range(10, int(axis.length), 24):
    seat = offset(s, 12 if s > 3220 else 10.9)
    if on_walk(seat, 1.2) and all(math.dist(seat[:2], p[:2]) > 5 for p in stops):
        seats.append(seat)
play_stations = (216, 839, 1440, 1768, 2696, 3220)
for s in play_stations:
    for d in range(32, 110):
        item = offset(s, d)
        if beach.contains(Point(item[:2]).buffer(9)):
            play.append(item)
            break

# The public beach ends at the port. Fill the old grass setback right
# up to the pavement, keeping the protected plaza and harbour independent.
sand = layer('sand')
land = strip.intersection(axis.buffer(169)).difference(park).intersection(district)
land = land.difference(layer('parking')).difference(layer('paths'))
infill = land.difference(sand).difference(sea).difference(road).difference(water)
# Only fill the landward side of the strand, never a water inlet.
strand = max(sh.get_parts(sand), key=lambda a:a.area)
# Exposed ground by the docks gets compacted aggregate instead of grass.
fill = infill.difference(harbour).intersection(strand.buffer(96))
apron = infill.difference(fill)
infill = fill.difference(base)
infill = sh.union_all([g for g in sh.get_parts(infill) if g.area>1])
courts = []
for s in (102, 508, 977, 1360, 1590, 1900, 2420, 2820, 3055, 3310):
    for depth in range(51, 121):
        item = offset(s, depth)
        centre = Point(item[:2])
        if (beach.contains(centre.buffer(12)) and centre.distance(sea) > 20
                and all(math.dist(item[:2], p[:2]) > 25 for p in play)):
            courts.append(item)
            break

# Start at the water's edge, preserving the tidal line, then work inland.
# Side aisles and staggered rows keep long views open to the sea.
sh.prepare(sea)
for s in range(15, 3480, 6):
    if s % 96 < 14:
        continue
    for depth in range(167, 53, -2):
        origin = Point(offset(s, depth)[:2])
        if beach.contains(origin) and origin.distance(sea) >= 15:
            break
    else:
        continue
    bay = s // 96
    # Irregular beach clubs, with wider aisles between the groups.
    offset_inland = (0, 7, 3, 12, 5, 0, 9)[bay % 7]
    rows = (5, 3, 4, 4, 3, 5, 4)[bay % 7]
    for row in range(rows):
        if rng.random() < .095:
            continue
        item = offset(s + (row % 2)*1.7 + rng.uniform(-.55, .55),
                      depth - offset_inland - row*7.5 + rng.uniform(-.8, .8))
        x, z, _ = item
        if (beach.contains(Point(x, z)) and axis.distance(Point(x,z)) > 44 and
                all(math.hypot(x-a, z-b) > 12 for a, b, _ in play) and
                all(math.hypot(x-a, z-b) > 15 for a, b, _ in courts) and
                all(math.hypot(x-a, z-b) > 4.55 for a, b, _ in shades[-60:])):
            shades.append(item)

# Every play pad has an entrance on the landward side, clear of swings.
play_paths = []
for s, (x, z, angle) in zip(play_stations, play, strict=True):
    c, d = math.cos(angle), math.sin(angle)
    b = [round(x+1.17*c+4.83*d, 2), round(z+1.17*d-4.83*c, 2)]
    for shift in [1, 3, -2, 6, -5, 9, -8, 12, -11]:
        a = offset(s+shift, 12.6 if s < 3215 else 13.5)[:2]
        path = LineString([a, b])
        if not base.contains(Point(a)) or path.intersects(park.union(water)):
            continue
        if any(path.distance(Point(i,j)) < r for items,r in
               [(courts,12),(shades,3.2),(seats,2.5),(poles,2.5),(stops,4)] for i,j,*_ in items):
            continue
        play_paths.append(a+b)
        break
    else:
        raise ValueError(f'No clear access at {s}')

# Timber access paths run through reserved gaps between beach clubs.
# Use land contours rather than a fixed length to avoid reaching the tide.
paths = []
for s in range(103, 3400, 96):
    if 2000 < s < 2580:
        continue
    start = 13 if s < 3215 else 14.3
    a = offset(s, start)[:2]
    for stop in range(140, 42, -3):
        b = offset(s, stop)[:2]
        if sea.distance(Point(b)) < 18:
            continue
        path = LineString([a,b])
        if path.intersects(park) or path.intersects(harbour):
            break
        if path.distance(water)<2 or path.distance(road)<6:
            break
        if any(path.distance(Point(x,z))<r for items,r in
               [(play,10),(courts,11.8),(shades,3.2),(seats,2.5),(poles,2.5)] for x,z,*_ in items):
            continue
        if any(path.distance(LineString([p[:2], p[2:]])) < 3 for p in play_paths):
            break
        paths.append(a+b)
        break

# Group the services beside existing boardwalks, leaving the path itself clear.
facilities = []
for station in [120,510,900,1290,1680,1950,2600,3000,3380]:
    target = offset(station, 13)
    for a,b,u,v in sorted(paths,key=lambda p: math.dist(p[:2],target[:2])):
        if math.dist([a,b],target[:2])>200:
            break
        angle = math.atan2(a-u,v-b)
        c,d = math.cos(angle),math.sin(angle)
        x,z = round(a+5.88*c-8*d,2),round(b+5.88*d+8*c,2)
        footprint = Polygon([(x+i*c-j*d,z+i*d+j*c) for i,j in
                             [(-5,-2.5),(5,-2.5),(5,2.5),(-5,2.5)]])
        if not district.contains(footprint) or footprint.intersects(park.union(water).union(harbour)):
            continue
        if footprint.distance(base)<2 or footprint.distance(road)<9:
            continue
        if any(footprint.distance(Point(i,j))<r for items,r in
               [(courts,12),(shades,4),(play,12),(facilities,175),(poles,3)]
               for i,j,*_ in items):
            continue
        if any(footprint.distance(LineString([p[:2],p[2:]]))<3 for p in play_paths):
            continue
        facilities.append([x,z,round(angle,5)])
        break
    else:
        raise ValueError(f'No clear services site at {station}')
assert len(facilities)==9

# Keep green islands inside the plaza only. Leave aisles between islands
# and an open apron at every original pavilion.
x,z = park.exterior.coords[5]
u,v = park.exterior.coords[4]
length = math.hypot(u-x, v-z)
tx,tz = (u-x)/length,(v-z)/length
def local(a, b):
    return (x+a*tx-b*tz, z+a*tz+b*tx)

protected = sh.union_all([Polygon(h['points']) for h in data['buildings']
                          if h.get('zone')=='park']).buffer(4)
islands = []
for a in range(10, 510, 29):
    if abs(a-156)<21 or abs(a-91)<17:
        continue
    for b in (-7, -50):
        island = LineString([local(a,b),local(a+16,b)]).buffer(2.1,quad_segs=6)
        if park.contains(island) and not protected.intersects(island):
            islands.append(island)
layout = dict(lawns=triangles(sh.union_all(islands)),paths=paths,playPaths=play_paths,removed=removed, walk=triangles(extra), border=triangles(rim),
              benches=seats, stops=stops, playgrounds=play, shades=shades,
              facilities=facilities, courts=courts, sand=triangles(infill), apron=triangles(apron))
if atlas:
    import atlas_import
    atlas_import.coast_layout(layout, walls)
    if open_beach:
        layout['removed'] = removed
        assert len(set(removed)) == len(removed) > 0
        assert len(layout['playgrounds']) == len(layout['playPaths']) == 6
        assert len(layout['facilities']) == 9 and len(layout['courts']) == 10
print({k: len(v) for k, v in layout.items()}, round(infill.area), 'm2 of new sand')
dest = root / 'promenade.json' if atlas else Path('src/promenade.json')
if open_beach:
    dest = Path('coast/promenade.json')
    layout['lawns'] = json.loads(Path('src/promenade.json').read_text())['lawns']
    layout['park'] = dict(buildings=previous, replaced=replaced,
                          plaza=json.loads(Path('public/world/surfaces.json').read_text())['plaza'])
dest.write_text(json.dumps(layout, separators=(',', ':'))+'\n')
