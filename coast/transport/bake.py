"""Bake the open coast, after building its portable world. No network I/O."""
from pathlib import Path
from subprocess import run
from PIL import Image, ImageDraw, ImageFilter
from base64 import b64encode
import hashlib, json, numpy as np, zlib

root = Path(__file__).resolve().parents[2]
src = root / 'coast/transport'
tmp = root / '.local/coast'
world = tmp / 'portable/world'
def read(f):
    return json.loads(f.read_text())
w = read(world/'yali.json')
s = read(world/'surfaces.json')
layout = read(root/'coast/promenade.json')
assert len(w['buildings']) == 2824 and (tmp/'portable').is_dir()
nx,nz,step = 816,576,6
ox,oz = -2532,-1860
size = nx*step,nz*step
field = Image.new('RGBA',size,(62,87,41,0))
paint = ImageDraw.Draw(field)
def pts(p):
    return [(round(x-ox),round(z-oz)) for x,z in p]
def layer(mesh,rgb):
    xy,ix=mesh
    v=pts(zip(xy[::2],xy[1::2]))
    for i in range(0,len(ix),3):
        paint.polygon([v[ix[j]] for j in (i,i+1,i+2)], (*rgb,0))
# Linear diffuse reflectances. Fine normals and highlights remain view-dependent.
for k,tint in [('sand',(169,132,83)),('road',(43,43,44)),('parking',(39,39,38)),
               ('walk',(102,91,74)),('plaza',(146,134,117)),('median',(56,84,27)),
               ('channel',(13,33,41))]:
    layer(s[k],tint)
for k,c in [('sand',(169,132,83)),('walk',(102,91,74)),('lawns',(56,84,27)),('apron',(65,63,61))]:
    layer(layout[k],c)
colors=[(158,138,112),(144,151,150),(176,162,134),(112,94,77),(165,145,132)]
for b in w['buildings']:
    h=b['height']
    if b.get('zone')=='park':
        h=6 if b['id']==-36141 else 3
    paint.polygon(pts(b['points']), (*colors[abs(b['id'])%len(colors)],max(1,round(h*2))))
for x,z,a in layout['facilities']:
    from math import sin,cos
    paint.polygon(pts([(x+i*cos(a)-j*sin(a),z+i*sin(a)+j*cos(a)) for i,j in
                        [(-1,-1),(5,-1),(5,2),(-1,2)]]),(172,162,152,6))
mask=Image.new('L',(nx,nz))
ImageDraw.Draw(mask).polygon([(x//step,z//step) for x,z in pts(w['boundary'])],255)
mask=mask.filter(ImageFilter.MaxFilter(11))
data=np.array(field)
data.tofile(tmp/'surface.bin')
(tmp/'mask.bin').write_bytes(mask.tobytes())
moods=read(root/'coast/light.json')
run(['clang++','-O3','-ffast-math','-std=c++17','-pthread',str(src/'trace.cpp'),'-o',str(tmp/'tracer')],check=True)
run(['./tracer',str(nx),str(nz),str(step),*[str(m['sunElevationDeg']) for m in moods[:3]]],cwd=tmp,check=True)
maps=np.fromfile(tmp/'indirect.bin',dtype=np.uint8).reshape(3,2,nz,nx,4)
# Conservative occluders for the headlamp pass. Sample a wall if present,
# otherwise use the central road / sand / paving sample in each 3 m cell.
blocks=data.reshape(nz*2,3,nx*2,3,4).transpose(0,2,1,3,4).reshape(nz*2,nx*2,9,4)
index=np.argmax(blocks[:,:,:,3],axis=2)
index[blocks[:,:,:,3].max(axis=2)==0]=4
near=blocks[np.arange(nz*2)[:,None],np.arange(nx*2),index]
def pack(arr):
    return b64encode(zlib.compress(arr.tobytes(),9)).decode('ascii')
digest=hashlib.sha256((tmp/'surface.bin').read_bytes()).hexdigest()
result=dict(ox=ox,oz=oz,nx=nx,nz=nz,step=step,scene=digest,spp=768,bounces=5,
            maps=pack(maps),near=pack(near))
(src/'probes.json').write_text(json.dumps(result,separators=(',',':'))+'\n')
print('Irradiance',maps.shape,'bytes',len(result['maps']),len(result['near']))
