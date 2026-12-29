"""Rebuild pedestrian/fixture candidates from the game's actual paving triangles.
Run from repo root with .venv/bin/python atlas/street/walks.py.
All locations are illustrative. New OpenCities footprints are applied at runtime.
"""
import json
from pathlib import Path
from math import atan2, sin, cos
import numpy as np
from shapely.geometry import LineString

from paving import base, paving

# Each route is straight with room to turn in place. A capsule around its
# full length contains the body and the largest rainy-day umbrella.
items = []
for road in base['roads']:
    wide = road.get('sidewalkWidth',0)>2
    if road.get('sidewalkWidth',0)<1.3:continue
    axis=LineString(road['points'])
    sea=road['id'] in (1568785092,1568693011,996813701,1568692993,1568692994)
    for side in [-1,1]:
        n=max(1,round(axis.length/(26 if wide else 35)))
        for j in range(n):
            s=(j+.5)*axis.length/n
            u=axis.interpolate(s)
            x,z=u.x,u.y
            l=axis.interpolate(max(0,s-4))
            q=axis.interpolate(s+4)
            a=atan2(q.y-l.y,q.x-l.x)
            c,d=cos(a),sin(a)
            h=road['width']/2
            def line(shift,delta,length):
                return LineString([(x-d*shift*side+c*(delta+t),z+c*shift*side+d*(delta+t)) for t in [-length/2,length/2]])
            def add(kind,shift,delta,length,radius):
                path=line(shift,delta,length)
                if not paving.contains(path.buffer(radius+.02)):return False
                items.append([kind,*[round(p,3) for xy in path.coords for p in xy],road['id']])
                return True
            coastal=sea and side==1
            for shift in ([8.18,9.16,6.15] if coastal else [h+1.64,h+.92] if wide else [h+.73]):
                if any(add(0,shift,delta,span,.57) for span,delta in [(23,0),(16,0),(11,-4),(11,4),(7,0),(7,-7),(7,7)]):break
            if not wide and not coastal:continue
            for k,length,radius in [(1,1.55,.42),(2,1.36,.39),(3,.12,.31)]:
                for shift in ([6.3,9.8,11.95] if coastal else [h+.71,h+1.82]):
                    if any(add(k,shift,delta,length,radius) for delta in [-7,8,3]):break
# The only surveyed bicycle parking is kept as such when space permits.
for f in base['features']:
    if f['kind']=='bicycle_parking':
        x,z=f['points'][0]
        for a in np.arange(0,np.pi,.16):
            a,b=.78*cos(a),.78*sin(a)
            if paving.contains(LineString([(x-a,z-b),(x+a,z+b)]).buffer(.46)):
                items.insert(0,[1,x-a,z-b,x+a,z+b,f['id']])
                break
Path('atlas/street/sites.json').write_text(json.dumps(items,separators=(',',':'))+'\n')
print('walks, racks, seats, baskets:',[sum(1 for r in items if r[0]==k) for k in range(4)])
