"""Shared safe walkable surface for street sites and longer pedestrian routes."""
import json
from pathlib import Path
from math import sin, cos
import numpy as np
import shapely as sh
from shapely.geometry import Point, LineString, Polygon

base, surf, park, detail = [json.loads(Path(p).read_text()) for p in
    ['.local/atlas/world/yali.json', '.local/atlas/world/surfaces.json', '.local/atlas/world/promenade.json','src/street-details.json']]

def layer(d):
    xy, idx = d
    v = np.array(xy).reshape(-1,2)
    return sh.union_all(sh.polygons(v[np.array(idx).reshape(-1,3)])).buffer(0)

walk = sh.union_all([layer(d) for d in (surf['walk'],park['walk'],park['border'])])
blocked = [layer(surf['road']).buffer(.12),layer(surf['channel'])]
for data,r in [(detail['ramps'],2),(detail['bins'],1.1),(park['benches'],1.2),(park['stops'],2.1)]:
    blocked.extend(Point(x,z).buffer(r) for x,z,*_ in data)
for x,z,a,h in surf['crossings']:
    blocked.append(LineString([(x-sin(a)*k,z+cos(a)*k) for k in [-h-3,h+3]]).buffer(2.4))
for f in base['features']:
    if f['kind']=='crossing_path':blocked.append(LineString(f['points']).buffer(2.4))
    if f['kind'] in ['crossing','bus_stop','tree','shelter','traffic_signals']:
        blocked.append(Point(f['points'][0]).buffer(1.7))
paving=walk.intersection(Polygon(base['boundary']).buffer(-1.3)).difference(sh.union_all(blocked))
sh.prepare(paving)
