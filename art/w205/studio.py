"""Author an F12-ready studio or render named views in a background copy."""

from mathutils import Vector
import bpy, sys, pathlib, os, math

out = pathlib.Path(__file__).resolve().parents[2] / "test-results/W205"
out.mkdir(parents=True, exist_ok=True)
scene = bpy.context.scene
if not scene.get("w205"):
    raise RuntimeError("Open the W205 master first")
setup = __name__ != "__main__"
if setup:
    rig = bpy.data.collections.get("Stüdyo") or bpy.data.collections.new("Stüdyo")
    if rig.name not in scene.collection.children:
        scene.collection.children.link(rig)


def studio_object():
    ob = bpy.context.object
    for coll in list(ob.users_collection):
        coll.objects.unlink(ob)
    rig.objects.link(ob)
    ob["studio"] = True
    return ob


scene.render.engine = "CYCLES"
p = bpy.context.preferences.addons["cycles"].preferences
if sys.platform == "darwin" and os.getenv("METAL"):
    p.compute_device_type = "METAL"
    p.refresh_devices()
    for dev in p.devices:
        dev.use = dev.type == "METAL"
    if any(d.use for d in p.devices):
        scene.cycles.device = "GPU"
scene.cycles.samples = int(os.getenv("SPP", "48" if setup else "7"))
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 5
scene.cycles.transparent_max_bounces = 9
scene.render.resolution_x = int(os.getenv("WIDTH", "2400" if setup else "900"))
scene.render.resolution_y = round(scene.render.resolution_x * 0.57)
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"


def aim(ob, point=(0, 0, 0.7)):
    ob.rotation_euler = (Vector(point) - ob.location).to_track_quat("-Z", "Y").to_euler()


if setup:
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (0.13, 0.157, 0.20, 1)
    scene.view_settings.look = "AgX - Medium High Contrast"
    # A seamless curved sweep avoids the artificial studio horizon.
    rings = (
        [(8, 0)]
        + [(8 + 4 * math.sin(j * math.pi / 32), 4 - 4 * math.cos(j * math.pi / 32)) for j in range(1, 17)]
        + [(12, 14)]
    )
    sweep = bpy.data.meshes.new("Fon")
    vertices = [
        (r * math.cos(i * math.pi / 64), r * math.sin(i * math.pi / 64), h - 0.0006)
        for r, h in rings
        for i in range(128)
    ]
    polygons = [tuple(range(128))]
    for j in range(len(rings) - 1):
        for i in range(128):
            a, b = j * 128 + i, j * 128 + (i + 1) % 128
            polygons.append((a, a + 128, b + 128, b))
    sweep.from_pydata(vertices, [], polygons)
    sweep.update()
    for face in sweep.polygons:
        face.use_smooth = True
    ob = bpy.data.objects.new("Fon", sweep)
    rig.objects.link(ob)
    ob["studio"] = True
    floor = bpy.data.materials.new("studio")
    floor.use_nodes = True
    bs = floor.node_tree.nodes.get("Principled BSDF")
    bs.inputs[0].default_value = (0.032, 0.04, 0.052, 1)
    bs.inputs["Roughness"].default_value = 0.31
    sweep.materials.append(floor)

    def softbox(at, w, h, power, tint=(1, 1, 1)):
        bpy.ops.object.light_add(type="AREA", location=at)
        ob = studio_object()
        ob.data.shape = "RECTANGLE"
        ob.data.size = w
        ob.data.size_y = h
        ob.data.energy = power
        ob.data.color = tint
        aim(ob)

    softbox((-3, 1, 4.2), 6.6, 0.78, 410, (1, 0.936, 0.835))
    softbox((3, -1, 3.2), 7, 0.65, 550, (0.76, 0.858, 1))
    softbox((1.7, 0, 5.6), 1.55, 5.4, 280)
    softbox((0, 5, 2), 4, 0.85, 260)
    softbox((-1, -5, 2.3), 5, 0.65, 320)
    softbox((4, -5, 4), 2, 3, 260)
    bpy.ops.object.camera_add()
    cam = studio_object()
    scene.camera = cam
    for ob in rig.objects:
        ob.hide_set(True)
cam = scene.camera
for view in ["nose"] if setup else sys.argv[sys.argv.index("--") + 1 :]:
    cam.data.type = "PERSP"
    cam.data.lens = 58
    cam.location = {
        "side": (-6.8, -0.133, 0.74),
        "front": (0, 7, 0.74),
        "back": (0, -7, 0.74),
        "nose": (-5.55, 6.85, 2.18),
        "rear": (-5.23, -7.25, 2.12),
        "above": (-5.80, 7.52, 7.45),
        "chase": (0.1, -7.76, 2.33),
        "lamp": (-2.2, -4.06, 1.14),
        "light": (-2.09, 3.99, 1.06),
    }[view]
    aim(cam, {"lamp": (-0.62, -2.34, 0.77), "light": (-0.6, 2.1, 0.66)}.get(view, (0, -0.133, 0.74)))
    if view in ("front", "back", "side"):
        cam.data.type = "ORTHO"
        cam.data.ortho_scale = 5.23 if view == "side" else 3.12
    if setup:
        break
    scene.render.filepath = str(out / (view + ".png"))
    bpy.ops.render.render(write_still=True)
