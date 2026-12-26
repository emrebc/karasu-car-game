"""Fictional curb, lot and beach details. Coordinates in metres in the Yalı frame."""
import math
import json
from pathlib import Path
import numpy as np
import shapely as sh
from shapely.geometry import Point, Polygon, LineString

world, surf, beach = [json.loads(Path(p).read_text()) for p in
    ('public/world/yali.json', 'public/world/surfaces.json', 'src/promenade.json')]

def layer(pair):
    xy,idx=pair
    return sh.union_all(sh.polygons(np.array(xy).reshape(-1,2)[np.array(idx).reshape(-1,3)]))

walk=layer(surf['walk']).union(layer(surf['curb'])).union(layer(beach['walk'])).union(layer(beach['border']))
road=layer(surf['road'])
boundary=Polygon(world['boundary']).buffer(-6)
sand=layer(surf['sand']).union(layer(beach['sand']))
ramps=[]
for surface in (walk,road,sand,boundary):
    sh.prepare(surface)
for x,z,a,w in surf['crossings']:
    c,d=math.cos(a),math.sin(a)
    for side in (-1,1):
        def at(i,j):
            return Point(x+i*c-j*d*side,z+i*d+j*c*side)
        for n in range(-10,22):
            h=w+n*.1
            if not all(all(walk.contains(at(i,h+o)) for o in (.15,.32,.57,.80,1.05)) and
                       road.contains(at(i,h-.25)) for i in (-.88,0,.88)):
                continue
            p=at(0,h)
            ramps.append([p.x,p.y,a if side==1 else a+math.pi])
            break

obstacles=[Polygon(b['points']).buffer(.45) for b in world['buildings']]
obstacles += [layer(surf[k]) for k in ('parking','paths','pitch','pool','plaza','median','channel','gravel')]
obstacles += [Polygon(f['points']).buffer(1) for f in world['features'] if f['kind'] in ('park','cemetery','school','harbour') and len(f['points'])>=3]
obstacles.extend([sand,road,walk])
tree=sh.STRtree(obstacles)
lots,bins=[],[]
for r in world['roads']:
    if r['kind'] not in ('residential','secondary','primary','tertiary','unclassified'):continue
    line=LineString(r['points'])
    for t in range(15,int(line.length)-5,41):
        p,q=line.interpolate(t),line.interpolate(t+2)
        a=math.atan2(q.y-p.y,q.x-p.x)
        for side in (1,-1):
            angle=a if side==1 else a+math.pi
            c,d=math.cos(angle),math.sin(angle)
            def site(offset):return Point(p.x-d*offset,p.y+c*offset)
            w=r['width']/2
            b=site(w+.98)
            if boundary.contains(b) and walk.contains(b.buffer(.82)) and b.distance(road)>.58 and all(b.distance(Point(item[:2]))>89 for item in bins) and all(b.distance(Point(item[:2]))>4 for item in ramps):
                bins.append([b.x,b.y,angle])
            if r['oneway']:continue
            b=site(w+10.2)
            if not boundary.contains(b) or len(tree.query(b.buffer(7),predicate='intersects')):continue
            if all(b.distance(Point(item[:2]))>135 for item in lots):
                lots.append([b.x,b.y,angle])
candidates=[]
for i,(x,z,u,v) in enumerate(beach['paths']):
    a=math.atan2(x-u,v-z)
    c,d=math.cos(a),math.sin(a)
    for off in (4,-4):
        p=Point(u+c*off,v+d*off)
        if not sand.contains(p.buffer(3)) or any(p.distance(Point(k[:2]))<r for group,r in
                 [(beach['shades'],4.8),(beach['courts'],14),(beach['playgrounds'],12)] for k in group):continue
        candidates.append([p.x,p.y,a])
        break
# Preserve wider gaps at the river and park, thin only the closest pairs.
guards=candidates
while len(guards)>24:
    k=min(range(1,len(guards)-1),key=lambda i: math.dist(guards[i-1][:2],guards[i+1][:2]))
    guards.pop(k)
assert len(guards)==24, len(guards)
data=dict(ramps=ramps,bins=bins,lots=lots,guards=guards)
print({k:len(v) for k,v in data.items()})
Path('src/street-details.json').write_text(json.dumps({k:[[round(n,5) for n in p] for p in v] for k,v in data.items()},separators=(',',':'))+'\n')
