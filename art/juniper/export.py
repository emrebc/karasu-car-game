"""Bake the evaluated scene in a disposable background session only."""

from pathlib import Path

import bpy

assert bpy.app.background and Path(bpy.data.filepath).name == "Juniper.blend"
root = Path(__file__).resolve().parents[2]
out = root / ".local/juniper"
out.mkdir(parents=True, exist_ok=True)
for name in ("windows", "lampGlass"):
    nt = bpy.data.materials[name].node_tree
    nt.links.new(
        nt.nodes.get("Principled BSDF").outputs[0],
        nt.nodes.get("Material Output").inputs["Surface"],
    )
for name in ("Napa", "Obsidyen", "Grafit", "Porselen", "Dokuma", "Perfore"):
    mat = bpy.data.materials.get(name)
    if not mat:
        continue
    nt = mat.node_tree
    for label in ("Base Color", "Normal"):
        for link in list(nt.nodes.get("Principled BSDF").inputs[label].links):
            nt.links.remove(link)
deps = bpy.context.evaluated_depsgraph_get()
scene = bpy.context.scene
parts = []
for group in [o for o in scene.objects if o.type == "EMPTY" and o.parent is None]:
    bpy.ops.object.select_all(action="DESELECT")
    for o in group.children:
        if o.type != "MESH":
            continue
        data = bpy.data.meshes.new_from_object(o.evaluated_get(deps))
        data.transform(o.matrix_world)
        mesh = bpy.data.objects.new("Export", data)
        scene.collection.objects.link(mesh)
        mesh.select_set(True)
        bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.join()
    mesh = bpy.context.object
    name = group.name
    group.name = "Source " + name
    mesh.name = name
    parts.append(mesh)
bpy.ops.object.select_all(action="DESELECT")
for part in parts:
    part.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=str(out / "baked.glb"),
    use_selection=True,
    export_format="GLB",
    export_animations=False,
    export_texcoords=False,
    export_copyright=scene["credit"],
)
