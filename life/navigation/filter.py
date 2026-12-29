"""Validate every Detour path against unquantised game pavement and fixtures."""
import json, sys
from pathlib import Path
from shapely.geometry import LineString
sys.path.insert(0,'atlas/street')
from paving import paving
sites=json.loads(Path('atlas/street/sites.json').read_text())
paths={}
for idx,ends in json.loads(Path('.local/life/candidates.json').read_text()).items():
    _,x,z,u,v,_=sites[int(idx)]
    available=[]
    for origin,choices in zip([(x,z),(u,v)], ends):
        def legal(choice):
            route=LineString([origin,*choice])
            return route.length < 22 and paving.contains(route.buffer(.57))
        available.append(next((p for p in choices if legal(p)),[]))
    if any(available):
        paths[idx]=available
Path('life/navigation/paths.json').write_text(json.dumps(paths,separators=(',',':'))+'\n')
print(len(paths),'valid extensions')

# Wholly separate strips let friends walk side by side. Check all prefixes
# of both extensions so trimming a route at runtime remains safe.
companions={}
for index,(kind,x,z,u,v,_) in enumerate(sites):
    if kind: continue
    left,right=paths.get(str(index),[[],[]])
    points=[*reversed(left),(x,z),(u,v),*right]
    distance=((x-u)**2+(z-v)**2)**.5
    for sign in (-1,1):
        a,b=(z-v)*sign*1.36/distance,(u-x)*sign*1.36/distance
        next_to=LineString([(px+a,pz+b) for px,pz in points])
        if next_to.distance(LineString(points))<1.21: continue
        if paving.contains(next_to.buffer(.58)):
            companions[index]=[round(a,4),round(b,4)]
            break
Path('life/navigation/companions.json').write_text(json.dumps(companions,separators=(',',':'))+'\n')
print(len(companions),'paired paths')
