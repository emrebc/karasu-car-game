"""Blender 5.x • Build a small coastal sloop at metre scale."""
import bpy, math
from pathlib import Path
root=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name,color):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1.)
    m.roughness=.6
    return m
ivory=material('Canvas',(.92,.89,.78))
navy=material('Marine',(.015,.055,.11))
red=material('Pennant',(.76,.08,.012))
def mesh(name,v,f,m):
    g=bpy.data.meshes.new(name)
    g.from_pydata(v,[],f)
    g.materials.append(m)
    o=bpy.data.objects.new(name,g)
    bpy.context.scene.collection.objects.link(o)
def deck(z1,z2,sa,sb,m):
    v=[]
    for z,s in [(z1,sa),(z2,sb)]:
        for i in range(32):
            a=i*math.pi/16
            v.append((1.52*s*math.cos(a)*(1-.33*math.sin(a)),5*s*math.sin(a),z+.24*math.sin(a)**4))
    mesh('Hull',v,[(i,(i+1)%32,32+(i+1)%32,32+i) for i in range(32)]+[tuple(range(32,64))],m)
deck(-.5,.45,.74,1,navy)
deck(.45,.81,1,1.01,ivory)
deck(.81,1.42,.7,.5,navy)
bpy.ops.mesh.primitive_cylinder_add(vertices=8,radius=.082,depth=13,location=(0,0,7))
bpy.context.object.data.materials.append(navy)
for d in [-1,1]:
    for i in range(12):
        def p(j,t):
            r=j/12
            return (.52*math.sin(t*math.pi)*(1-r),d*(.12+4.65*t*(1-r)),1.9+r*(11.35 if d<0 else 10)-d*.35*t)
        v=[p(j,t/10) for j in [i,i+1] for t in range(11)]
        mesh('Sail',v,[(a,a+1,a+12,a+11) for a in range(10)],red if i==8 else ivory)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'art'/'sail.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'public'/'sail.glb'),export_format='GLB')
