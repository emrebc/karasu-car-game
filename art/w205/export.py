"""Bake the authoring file to a compact static shell and instanced running gear.
Only run in a disposable background process. Never save this flattened scene.
"""

import bpy, pathlib, math, runpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

if not bpy.app.background or not bpy.context.scene.get("w205"):
    raise RuntimeError("Use Blender --background with the W205 master")
root = pathlib.Path(__file__).resolve().parents[2]
runpy.run_path(str(root / "art/w205/sections.py"))["verify"]()
scene = bpy.context.scene
body = scene.objects["Body"]
parts = list(body.children)
for ob in parts:
    if ob.type == "CURVE" and ob.data.bevel_depth < 0.0035:
        ob.data.bevel_resolution = 0
bpy.context.view_layer.update()
deps = bpy.context.evaluated_depsgraph_get()
staged = []
for ob in parts:
    if ob.get("studio"):
        continue
    ev = ob.evaluated_get(deps)
    data = bpy.data.meshes.new_from_object(ev, depsgraph=deps)
    data.transform(ev.matrix_world)
    staged.append(data)
for ob in parts:
    bpy.data.objects.remove(ob, do_unlink=True)
bpy.ops.object.select_all(action="DESELECT")
for data in staged:
    ob = bpy.data.objects.new("Baked", data)
    scene.collection.objects.link(ob)
    ob.parent = body
    ob.select_set(data.materials[0].name != "plate")
bpy.context.view_layer.objects.active = max(
    bpy.context.selected_objects, key=lambda part: len(part.data.polygons)
)
bpy.ops.object.join()
ob = bpy.context.object
ob.name = "Coachwork"
# The plate remains a separate mesh. Do not add empty UVs to every panel.
# Occlusion bake in local space. Use only static opaque surfaces as occluders
# and limit the effect to short-range contact shadows on exterior paint.
data = ob.data
for layer in list(data.uv_layers):
    data.uv_layers.remove(layer)
tree = BVHTree.FromPolygons(
    [v.co for v in data.vertices],
    [
        p.vertices[:]
        for p in data.polygons
        if data.materials[p.material_index].name not in ("glass", "headGlass", "tailGlass")
    ],
)
painted = set(
    i for p in data.polygons if data.materials[p.material_index].name == "bodyPaint" for i in p.vertices
)
rays = []
for j in range(24):
    u = (j + 0.5) / 24
    a = j * 2.39996323
    rays.append(Vector((math.sqrt(u) * math.cos(a), math.sqrt(u) * math.sin(a), math.sqrt(1 - u))))
shade = [1.0] * len(data.vertices)
for i in painted:
    vert = data.vertices[i]
    nor = vert.normal
    if nor.length < 0.5:
        continue
    orient = nor.to_track_quat("Z", "Y")
    origin = vert.co + nor * 0.002
    total = 0
    for d in rays:
        hit = tree.ray_cast(origin, orient @ d, 0.105)[3]
        if hit is not None:
            total += (1 - hit / 0.105) ** 2
    shade[i] = 1 - 0.65 * total / len(rays)
adj = [[] for _ in data.vertices]
for edge in data.edges:
    i, j = edge.vertices
    adj[i].append(j)
    adj[j].append(i)
smooth = shade.copy()
for i in painted:
    if adj[i]:
        smooth[i] = 0.4 * shade[i] + 0.6 * sum(shade[j] for j in adj[i]) / len(adj[i])
col = data.color_attributes.new(name="Contact", type="BYTE_COLOR", domain="POINT")
col.data.foreach_set("color", [v for c in smooth for v in (c, c, c, 1)])
data.color_attributes.active_color = col
data.update()
bpy.ops.object.select_all(action="DESELECT")
for ob in scene.objects:
    if not ob.hide_render and not ob.get("studio"):
        ob.select_set(True)
bpy.context.view_layer.update()
vs = [
    ob.matrix_world @ v.co
    for ob in scene.objects
    if ob.select_get() and ob.type == "MESH"
    for v in ob.data.vertices
]
print("W205 BOUNDS", [(min(p[i] for p in vs), max(p[i] for p in vs)) for i in range(3)])
bpy.ops.export_scene.gltf(
    filepath=str(root / "public/w205.glb"),
    export_format="GLB",
    use_selection=True,
    export_yup=True,
    export_animations=False,
    export_cameras=False,
    export_lights=False,
    export_apply=False,
    export_vertex_color="ACTIVE",
    export_attributes=False,
    export_tangents=False,
)
