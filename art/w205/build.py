"""W205 Avantgarde • Blender master. Run in a dedicated, empty Blender session."""

import bpy, bmesh, math, pathlib, runpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import pi, sin, cos, exp

HERE = pathlib.Path(__file__).resolve().parent
scene = bpy.context.scene
if scene.get("w205") != 1 and (
    bpy.data.filepath or set(bpy.data.objects.keys()) - {"Camera", "Cube", "Light"}
):
    raise RuntimeError("Run in a fresh Blender session")
scene["w205"] = 1
for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)
bpy.data.orphans_purge(do_recursive=True)
scene.unit_settings.system = "METRIC"

M = {}


def linear(c):
    return tuple(((int(c[i : i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4))


def mat(name, col, metal=0, rough=0.4, coat=0, alpha=1, lit=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bs = m.node_tree.nodes.get("Principled BSDF")
    v = (*linear(col), 1)
    m.diffuse_color = v
    for key, val in [
        ("Base Color", v),
        ("Metallic", metal),
        ("Roughness", rough),
        ("Coat Weight", coat),
        ("Coat Roughness", 0.094),
        ("Alpha", alpha),
        ("Emission Color", v),
        ("Emission Strength", lit),
    ]:
        bs.inputs[key].default_value = val
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    M[name] = m
    return m


paint = mat("bodyPaint", "858a91", 0.63, 0.245, 1)
dark = mat("seals", "0d0f14", 0.22, 0.34)
well = mat("archLiner", "131419", 0, 0.85)
black = mat("piano", "101217", 0.46, 0.18, 0.63)
glass = mat("glass", "18222c", 0.215, 0.135, 0.32, 0.735)
bright = mat("chrome", "d1d4d7", 0.94, 0.147, 0.22)
satin = mat("satin", "959aa0", 0.86, 0.23, 0.21)
meshmat = mat("lattice", "22252b", 0.59, 0.34)
tail = mat("tail", "ff1513", 0.14, 0.21, 0.32, 1, 1.4)
ruby = mat("garnet", "60040b", 0.55, 0.195, 0.67)
red = mat("redPrism", "9f0811", 0.44, 0.24, 0.62)
clear = mat("headGlass", "7a868c", 0.31, 0.09, 0.9, 0.146)
redlens = mat("tailGlass", "af0510", 0.25, 0.105, 0.85, 0.16)
drl = mat("drl", "e2f5ff", 0.06, 0.29, 0, 1, 2)
reverse = mat("reverse", "74777a", 0.6, 0.255)


def group(name):
    g = bpy.data.objects.new(name, None)
    scene.collection.objects.link(g)
    g.empty_display_type = "PLAIN_AXES"
    g.empty_display_size = 0.15
    return g


body = group("Body")


def lerp(a, b, t):
    return a + (b - a) * t


def cl(t):
    return min(1, max(0, t))


def sm(t):
    return cl(t) ** 2 * (3 - 2 * cl(t))


def bell(d, w):
    return exp(-((d / w) ** 2))


def interp(table, t):
    for (a, v), (b, w) in zip(table, table[1:]):
        if t <= b:
            return lerp(v, w, cl((t - a) / (b - a)))
    return table[-1][1]


def xyz(v):
    return Vector((v[0], -v[2], v[1]))


def pos(v):
    return (v[0], v[2], -v[1])


def mesh(name, material, verts, faces, level=0, flip=False, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata([xyz(v) for v in verts], [], [f[::-1] for f in faces] if flip else faces)
    data.update()
    data.materials.append(material)
    if smooth:
        data.polygons.foreach_set("use_smooth", [True] * len(data.polygons))
    ob = bpy.data.objects.new(name, data)
    scene.collection.objects.link(ob)
    ob.parent = body
    if level:
        mod = ob.modifiers.new("Catmull-Clark • yüzey", "SUBSURF")
        mod.levels = level
        mod.render_levels = level
        mod.show_only_control_edges = True
    return ob


def grid(name, m, rows, level=0, flip=False, wrap=False):
    n = len(rows[0])
    fs = [
        (j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n)
        for j in range(len(rows) - 1)
        for i in range(n if wrap else n - 1)
    ]
    return mesh(name, m, [v for row in rows for v in row], fs, level, flip)


def patch(name, m, nu, nv, f, level=0, flip=False):
    return grid(name, m, [[f(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)], level, flip)


def line(name, m, points, r=0.0025, loop=False, quality=1):
    d = bpy.data.curves.new(name, "CURVE")
    d.dimensions = "3D"
    d.bevel_depth = r
    d.bevel_resolution = quality
    d.resolution_u = 1
    s = d.splines.new("POLY")
    s.points.add(len(points) - 1)
    for p, v in zip(s.points, points):
        p.co = (*xyz(v), 1)
    s.use_cyclic_u = loop
    d.materials.append(m)
    ob = bpy.data.objects.new(name, d)
    scene.collection.objects.link(ob)
    ob.parent = body
    return ob


def samples(n, f):
    return [f(i / n) for i in range(n + 1)]


def cube(name, m, center, size, r=0.006, seg=3):
    x, h, z = [a * 0.5 for a in size]
    verts = [
        (a * x, b * h, c * z)
        for a, b, c in [
            (-1, -1, -1),
            (1, -1, -1),
            (1, 1, -1),
            (-1, 1, -1),
            (-1, -1, 1),
            (1, -1, 1),
            (1, 1, 1),
            (-1, 1, 1),
        ]
    ]
    ob = mesh(
        name, m, verts, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (3, 7, 6, 2), (2, 6, 5, 1), (0, 4, 7, 3)]
    )
    ob.location = xyz(center)
    if r:
        b = ob.modifiers.new("Kenar radyüsü", "BEVEL")
        b.width = r
        b.segments = seg
        b.harden_normals = True
    return ob


def oval(name, m, center, radii, n=16, k=8):
    x, h, z = center
    w, b, f = radii
    return grid(
        name,
        m,
        [
            [
                (x + w * cos(a) * sin(t), h + b * cos(t), z + f * sin(a) * sin(t))
                for a in [i * 2 * pi / n for i in range(n)]
            ]
            for t in [0.001 + (pi - 0.002) * j / k for j in range(k + 1)]
        ],
        wrap=True,
        flip=True,
    )


# The plan is the widest envelope. Each skin section rolls in from that
# envelope, rather than projecting the roof of the fender down to the sill.
# Each station: distance from axle midpoint, half breadth, deck crown.
stations = [
    (-1.84, 0.863, 0.879),
    (-1.74, 0.893, 0.896),
    (-1.57, 0.904, 0.930),
    (-1.42, 0.905, 0.950),
    (-1.26, 0.904, 0.971),
    (-1.06, 0.894, 0.997),
    (-0.89, 0.892, 1.004),
    (-0.79, 0.893, 0.978),
    (-0.58, 0.897, 0.978),
    (-0.22, 0.900, 0.985),
    (0.22, 0.898, 0.997),
    (0.55, 0.892, 1.007),
    (0.84, 0.890, 1.021),
    (1.06, 0.891, 1.037),
    (1.25, 0.897, 1.052),
    (1.42, 0.901, 1.07),
    (1.59, 0.897, 1.091),
    (1.78, 0.879, 1.094),
    (1.93, 0.864, 1.094),
    (2.08, 0.844, 1.071),
    (2.20, 0.815, 1.056),
]
# Half breadth traced at several heights from the W205 end elevations, in m.
# 0.705 is the arch crown. Below it the full wheel cut interrupts the skin.
breadth = [
    (0.145, 0.735),
    (0.155, 0.811),
    (0.174, 0.836),
    (0.203, 0.865),
    (0.24, 0.873),
    (0.295, 0.878),
    (0.35, 0.878),
    (0.40, 0.884),
    (0.45, 0.887),
    (0.5, 0.889),
    (0.55, 0.893),
    (0.6, 0.899),
    (0.65, 0.902),
    (0.69, 0.9057),
    (0.708, 0.9057),
    (0.727, 0.904),
    (0.75, 0.896),
    (0.775, 0.887),
    (0.8, 0.881),
    (0.825, 0.875),
    (0.85, 0.869),
    (0.875, 0.867),
    (0.9, 0.866),
    (0.925, 0.859),
    (0.95, 0.845),
    (0.975, 0.827),
    (1, 0.801),
    (1.025, 0.776),
    (1.06, 0.733),
]


def section(w, h, z):
    # Widen the arch cheeks and the lower bumper corners independently.
    taper = sm((w - 0.494) / 0.36)
    axle = bell(abs(z) - 1.42, 0.67)
    cheek = bell(abs(abs(z) - 1.42) - 0.358, 0.14)
    extra = (0.008 * cheek + 0.004 * axle) * sm((0.70 - h) / 0.17)
    return w + (interp(breadth, h) - 0.905 + extra) * taper


# The outline is measured on the plan at the bumper, not at bonnet level.
front = [
    (0, -2.17, 0.763),
    (0.155, -2.165, 0.760),
    (0.278, -2.158, 0.754),
    (0.36, -2.151, 0.75),
    (0.413, -2.144, 0.744),
    (0.457, -2.136, 0.738),
    (0.487, -2.130, 0.732),
    (0.534, -2.119, 0.736),
    (0.607, -2.08, 0.75),
    (0.685, -2.037, 0.771),
    (0.77, -1.969, 0.789),
    (0.81, -1.918, 0.793),
    (0.848, -1.869, 0.796),
]
rear = [
    (0, 2.397, 0.996),
    (0.155, 2.396, 0.995),
    (0.262, 2.394, 0.992),
    (0.303, 2.392, 0.990),
    (0.335, 2.39, 0.989),
    (0.393, 2.386, 0.986),
    (0.463, 2.383, 0.983),
    (0.548, 2.368, 0.978),
    (0.61, 2.349, 0.968),
    (0.69, 2.318, 0.954),
    (0.745, 2.287, 0.945),
    (0.779, 2.26, 0.94),
    (0.80, 2.227, 0.937),
]


# Front/rear transverse crowns, including the paired bonnet creases, the
# valley along each fender, a raised shoulder and a radiused outer return.
def station(z, w, h):
    hood = 1 - sm((z + 0.85) / 0.53)
    trunk = sm((z - 0.81) / 1.11)
    flare = bell(z + 1.40, 0.44)
    xs = [0, 0.233, 0.374, 0.45, 0.47, 0.502, 0.562, 0.665, 0.761, 0.838, 0.906, 0.971, 1]
    drops_front = [0, 0.002, 0.003, 0.002, 0.008, 0.014, 0.020, 0.026, 0.033, 0.028, 0.026, 0.039, 0.067]
    drops_rear = [0, 0.003, 0.009, 0.013, 0.016, 0.019, 0.024, 0.034, 0.043, 0.052, 0.063, 0.084, 0.12]
    result = []
    for j, (u, f, r) in enumerate(zip(xs, drops_front, drops_rear)):
        y = h - lerp(f, r, trunk) + flare * 0.009 * bell(u - 0.86, 0.12)
        if j == 12:
            y -= 0.017 * hood * bell(z + 0.9, 0.41)
        x = lerp(w, section(w, y, z), sm((u - 0.54) / 0.44)) * u
        result.append((x, y, z))
    return result


def cap_row(data):
    return [(section(w, h, z), h, z) for w, z, h in data]


def apron_row(data, base, t, rise):
    row = []
    for (x, h, z), (x1, h1, z1) in zip(cap_row(data), base):
        row.append((lerp(x, x1, t), lerp(h, h1, t) + rise * (1 - sm((x - 0.33) / 0.515)), lerp(z, z1, t)))
    return row


rows = [station(*s) for s in stations]
rows = (
    [apron_row(front, rows[0], t, b) for t, b in [(0, 0), (0.055, 0.011), (0.235, 0.018), (0.58, 0.015)]]
    + rows
    + [apron_row(rear, rows[-1], t, b) for t, b in [(0.54, 0.010), (0.245, 0.016), (0.085, 0.013), (0, 0)]]
)


def mirror(row):
    return [(-x, y, z) for x, y, z in row[:0:-1]] + row


rows = [mirror(row) for row in rows]
# Open passenger cell.
n = len(rows[0])
verts = [v for r in rows for v in r]
faces = []
for j in range(len(rows) - 1):
    for i in range(n - 1):
        if 11 <= j < 21 and 5 <= i < 19:
            continue
        k = j * n + i
        faces.append((k, k + n, k + n + 1, k + 1))


# Build the side structure in matching loops. Upper panel roll, door swage
# and rocker tuck have separate controls. Both fascias are longitudinally
# sculpted, independently of the horizontal width at the same height.
def plan_coord(j, i):
    if j == 0:
        return front[abs(i - 12)][0]
    if j == len(rows) - 1:
        return rear[abs(i - 12)][0]
    if j < 4:
        return lerp(front[-1][0], stations[0][1], [0, 0.055, 0.235, 0.58][j])
    if j > 24:
        return lerp(rear[-1][0], stations[-1][1], [0.54, 0.245, 0.085][j - 25])
    return stations[j - 4][1]


belt = (
    list(range(12, n))
    + [j * n + n - 1 for j in range(1, len(rows))]
    + list(range(len(verts) - 2, len(verts) - n - 1, -1))
    + [j * n for j in range(len(rows) - 2, 0, -1)]
    + list(range(12))
)
rings = [belt]
for idx in belt:
    x, h, z = verts[idx]
    sign = 1 if x > 0 else -1
    w = plan_coord(*divmod(idx, n))
    nose = sm((-z - 1.83) / 0.294)
    tailend = sm((z - 2.16) / 0.225)
    base = sm((z - 1.72) / 0.70)
    roll = min(h - 0.064, 0.841 + 0.032 * z - 0.028 * bell(z + 1.5, 0.39))

    def row(i, y, sculpt=0, nose_depth=0, tail_depth=0):
        if len(rings) == i:
            rings.append([])
        rings[i].append(len(verts))
        recess = sm((0.455 - 0.58 * max(0, 0.851 - y) - w) / 0.112)
        pocket = sm((y - 0.65) / 0.068) * sm((0.916 - y) / 0.032)
        zz = z + nose * nose_depth + tailend * (tail_depth - 0.061 * recess * pocket)
        if tailend > 0:
            # Width of the bumper increases progressively below the boot shut.
            zz += 0.019 * tailend * sm((0.71 - y) / 0.104) * (1 - sm((w - 0.23) / 0.29))
            zz += 0.006 * tailend * bell(y - 0.656, 0.024) * (1 - sm((w - 0.16) / 0.34))
        radius = section(w, y, z) + sculpt * sm((w - 0.45) / 0.34)
        y += 0.052 * nose * (1 - sm((w - 0.32) / 0.28)) * (1 - sm((y - 0.17) / 0.094))
        y += 0.013 * tailend * (1 - sm((y - 0.239) / 0.09))
        verts.append((sign * radius, y, zz))

    # Support loops for rolled sheet metal. No straight downward extrusion.
    row(1, h - 0.012, 0.001, -0.002, 0.002)
    row(2, h - 0.028, 0.002, -0.003, 0.003)
    row(3, lerp(h, roll, 0.69), 0, 0.002, 0.002)
    row(4, roll + 0.009, 0.001, 0.004, 0)
    row(5, roll, 0.003, 0.009, -0.002)
    row(6, roll - 0.014, -0.002, 0.016, -0.004)
    row(7, lerp(0.618, roll, 0.61), -0.002, 0.017, -0.004)
    row(8, lerp(0.618, roll, 0.36), -0.001, 0.015, -0.003)
    row(9, lerp(0.618, roll, 0.14), 0, 0.014, 0.002)
    row(10, 0.618, 0, 0.013, 0.014)
    row(11, 0.590, 0, 0.009, 0.038)
    row(12, 0.552, 0, -0.003, 0.056)
    row(13, 0.500, 0, -0.008, 0.060)
    row(14, 0.456, 0, -0.007, 0.058)
    row(15, 0.403, -0.002, 0.003, 0.054)
    swage = 0.266 + 0.07 * sm((z + 0.94) / 2.18)
    row(16, swage + 0.058, -0.004, 0.005, 0.046)
    row(17, swage + 0.009, -0.006, 0.016, 0.038)
    row(18, swage, 0.001, 0.017, 0.034)
    row(19, swage - 0.016, 0.002, 0.015, 0.032)
    row(20, 0.218 + 0.065 * base, 0, 0.022, 0.016)
    row(21, 0.19 + 0.055 * base, 0.002, 0.03, -0.003)
    row(22, 0.17 + 0.056 * base, 0, 0.049, -0.038)
    row(23, 0.155 + 0.064 * base, 0, 0.066, -0.077)
    row(24, 0.15 + 0.06 * base, -0.065, 0.132, -0.132)
for u, v in zip(rings, rings[1:]):
    for i in range(len(u)):
        j = (i + 1) % len(u)
        faces.append((u[i], u[j], v[j], v[i]))
skin = mesh("Karoser • ana yüzey", paint, verts, faces, 2)
# Cut both wheel houses through the evaluated skin, leaving simple artist-editable tools.
for end in [-1, 1]:
    c = end * 1.42
    loop = (
        [(c + 0.392, -0.15), (c + 0.381, 0.18)]
        + [(c + 0.365 * cos(t * pi / 48), 0.33 + 0.365 * sin(t * pi / 48)) for t in range(49)]
        + [(c - 0.381, 0.18), (c - 0.392, -0.15)]
    )
    l = len(loop)
    cut = mesh(
        "Kalıp • çamurluk",
        dark,
        [(x, h, z) for x in [-1.4, 1.4] for z, h in loop],
        [(i, (i + 1) % l, (i + 1) % l + l, i + l) for i in range(l)]
        + [tuple(range(l)), tuple(range(l, l * 2))],
    )
    bm = bmesh.new()
    bm.from_mesh(cut.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(cut.data)
    bm.free()
    cut.hide_render = True
    cut.hide_set(True)
    cut.display_type = "WIRE"
    cut.parent = None
    mod = skin.modifiers.new("Davlumbaz", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.solver = "FLOAT"
    mod.object = cut
bpy.context.view_layer.update()


def tree(ob):
    return BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())


shell = tree(skin)


def cast(bvh, orig, vec, offset=0):
    v, n, idx, dist = bvh.ray_cast(xyz(orig), xyz(vec))
    if v is None:
        raise ValueError(("ray missed", orig, vec))
    if n.dot(xyz(vec)) > 0:
        n = -n
    return pos(v + n * offset)


def side(s, h, z, d=0):
    return cast(shell, (1.55 * s, h, z), (-s, 0, 0), d)


def top(x, z, d=0):
    return cast(shell, (x, 2, z), (0, -1, 0), d)


def endface(e, x, h, d=0):
    a = x * (1.42 if e == 1 else 1.35)
    origin = (2.4 * sin(a), h, e * (1.5 + 2.4 * cos(a)))
    return cast(shell, origin, (-sin(a), 0, -e * cos(a)), d)


# Greenhouse. A continuous cage around the roof and pillars keeps the normals
# tangent across the edges of the glazing. Coordinates in metres.
# station, crown, drip rail, crown skew, window header, window sill
profile = [
    (-0.804, 0.96, 0.758, -0.066, 0.936, 0.931),
    (-0.753, 1.001, 0.751, -0.087, 0.965, 0.955),
    (-0.675, 1.047, 0.74, -0.091, 0.984, 0.961),
    (-0.639, 1.072, 0.727, -0.096, 1.003, 0.964),
    (-0.532, 1.132, 0.707, -0.098, 1.069, 0.97),
    (-0.383, 1.214, 0.675, -0.092, 1.157, 0.978),
    (-0.239, 1.292, 0.643, -0.074, 1.237, 0.986),
    (-0.125, 1.346, 0.616, -0.046, 1.287, 0.992),
    (-0.082, 1.364, 0.604, -0.034, 1.303, 0.994),
    (-0.031, 1.382, 0.59, -0.026, 1.317, 0.996),
    (0.084, 1.411, 0.573, -0.014, 1.341, 1),
    (0.275, 1.435, 0.562, 0, 1.362, 1.008),
    (0.37, 1.441, 0.559, 0, 1.368, 1.013),
    (0.441, 1.443, 0.558, 0, 1.369, 1.015),
    (0.604, 1.442, 0.559, 0, 1.367, 1.019),
    (0.816, 1.437, 0.565, 0.004, 1.352, 1.026),
    (1.025, 1.411, 0.573, 0.015, 1.315, 1.031),
    (1.125, 1.389, 0.584, 0.031, 1.274, 1.034),
    (1.179, 1.372, 0.594, 0.045, 1.244, 1.036),
    (1.265, 1.34, 0.610, 0.067, 1.187, 1.038),
    (1.349, 1.302, 0.626, 0.089, 1.129, 1.04),
    (1.403, 1.273, 0.642, 0.094, 1.081, 1.044),
    (1.417, 1.265, 0.648, 0.096, 1.065, 1.052),
    (1.515, 1.211, 0.671, 0.11, 1.059, 1.051),
    (1.655, 1.149, 0.68, 0.12, 1.05, 1.045),
    (1.752, 1.112, 0.697, 0.105, 1.041, 1.037),
    (1.906, 1.039, 0.713, 0.093, 0.996, 0.989),
]
cage = []
for j, (z, h, w, k, head, sill) in enumerate(profile):
    h += interp(
        [
            (-0.82, -0.021),
            (-0.59, -0.025),
            (-0.27, -0.008),
            (-0.09, 0.012),
            (0.16, 0.003),
            (0.49, -0.0048),
            (0.8, 0.007),
            (1.12, 0.022),
            (1.455, 0.044),
            (1.57, 0.042),
            (1.73, 0.016),
            (1.86, -0.02),
        ],
        z,
    )
    head += interp(
        [
            (-0.685, 0),
            (-0.39, -0.016),
            (-0.04, 0.003),
            (0.72, 0.003),
            (1.16, 0.025),
            (1.302, 0.020),
            (1.407, 0),
        ],
        z,
    )
    if j == 26:
        head -= 0.058
        sill -= 0.058
    w -= 0.009 * sm((h - 1.05) / 0.32)
    a = []
    # Widen the C-pillar without changing the outer roof silhouette.
    # The last glass column follows the quarter window, then returns to
    # the boot shut line at about 610 mm from centre.
    glass_edge = 0.953 - 0.088 * sm((z - 0.83) / 0.77)
    for u in [0, 0.245, 0.49, 0.705, 0.858, 0.948, 1]:
        q = u * glass_edge
        a.append((w * q, h - (0.022 + 0.0078 * bell(z - 0.5, 0.9)) * q * q, z + k * (1 - q * q)))
    a.append((w, h - (0.022 + 0.0078 * bell(z - 0.5, 0.9)) - 0.018 * sm((z - 1.315) / 0.39), z))
    # Glass leans inboard at the top. Curve the cross-section slightly.
    x = 0.769 + 0.012 * bell(z, 0.58) - 0.015 * sm((z - 0.6) / 0.9) - 0.021 * sm((z - 1.47) / 0.46)

    xh = w + min(0.044, (h - 0.026 - head) * 0.6 + 0.013)
    a.append((w + 0.012, lerp(a[-1][1], head, 0.35), z))
    a.append((xh, head, z))
    for u in [0.076, 0.31, 0.64, 0.92, 1]:
        a.append(
            (lerp(xh, x, u) + 0.005 * sin(pi * u), lerp(head, sill, u), z + u * 0.034 * bell(z - 0.4, 0.29))
        )
    a.append((x + 0.013, sill - 0.011, z))
    a.append((x + 0.038, sill - 0.048, z))
    a.append((x + 0.053, min(sill - 0.112, 0.902 + 0.031 * z), z))
    if j >= 23:
        # Ease the C-pillar into the rear shoulder. Spread the fall over
        # the full pillar width instead of keeping the glazing's tight return.
        x1, y1, _ = a[7]
        distance = y1 - top(x1, z)[1]
        for i in range(8, 16):
            x0, y0, z0 = a[i]
            t = cl((x0 - x1) / (0.798 - x1))
            dy = max(0, distance) * (1 - t) ** 1.68
            weight = sm((z - 1.409) / 0.14)
            a[i] = (x0, lerp(y0, top(x0, z0)[1] + dy - 0.002 * t, weight), z0)
    cage.append(mirror(a))
roof = grid("Tavan • camlar ve sütunlar", paint, cage, 2)
roof.data.materials.append(glass)
for poly in roof.data.polygons:
    j, i = divmod(poly.index, 34)
    b = abs(i - 16.5)
    if (b < 6 and (1 <= j < 8 or 17 <= j < 25)) or (9 < b < 14 and 2 <= j < 22):
        poly.material_index = 1
bpy.context.view_layer.update()


# Use the actual subdivided surface boundaries for gaskets and chrome.
def smoothrow(vals, t):
    i = int(t)
    a = t - i
    return sum(
        (
            vals[max(0, min(len(vals) - 1, i + k - 1))] * v / 6
            for k, v in enumerate(
                [(1 - a) ** 3, 4 - 6 * a * a + 3 * a**3, 1 + 3 * a + 3 * a * a - 3 * a**3, a**3]
            )
        ),
        vals[0] * 0,
    )


def cp(i, j, d=0):
    row = [smoothrow([Vector(v) for v in r], 17 + i) for r in cage]
    p = smoothrow(row, j)
    return tuple(
        p + Vector((d * (1 if i > 0 else -1) * sm((abs(i) - 6) / 4), d * (1 - sm((abs(i) - 6) / 4)), 0))
    )


def rim(f, n=30, k=8):
    return (
        samples(n, lambda u: f(u, 0))[:-1]
        + samples(k, lambda v: f(1, v))[:-1]
        + samples(n, lambda u: f(1 - u, 1))[:-1]
        + samples(k, lambda v: f(0, 1 - v))[:-1]
    )


for a, b in [(1, 8), (17, 25)]:
    path = rim(lambda u, v: cp(12 * u - 6, lerp(a, b, v), -0.009), 32, 20)
    line("Cam • serigrafi", dark, path, 0.012, True)
    line("Cam • fitil", black, rim(lambda u, v: cp(12 * u - 6, lerp(a, b, v)), 32, 20), 0.003, True)
for s in [-1, 1]:

    def opening(u, v, d=0):
        return cp((9 + v * 5) * s, 2 + 20 * u, d)

    line("Pencere • kauçuk", dark, rim(lambda u, v: opening(u, v, -0.003), 64, 12), 0.012, True)
    line("Pencere • krom", bright, rim(lambda u, v: opening(u, v, 0.008), 64, 12), 0.006, True)
    line("Yağmur oluğu", dark, samples(40, lambda u: cp(s * 7, 5 + 15 * u, 0.001)), 0.0022)
    for j, k, m in [(11.73, 13.38, black), (12.48, 12.57, dark), (18.16, 18.52, black)]:
        patch(
            "Kapı • dikme",
            m,
            5,
            12,
            lambda u, v: cp(s * (9 + v * 5), lerp(j, k, u) + v * 0.26, 0.005 if m == black else 0.008),
            flip=s > 0,
        )
    # Painted rocker and lower bright strip
    line("Marşpiyel", satin, samples(38, lambda u: side(s, 0.197 + 0.036 * u, -1 + 2 * u, 0.003)), 0.007)
    cube("Marşpiyel • alt kapak", well, (s * 0.731, 0.174, 0), (0.192, 0.048, 2.085), 0.017)
    # Outer flare blends back into the sampled skin.
    for c in [-1.42, 1.42]:
        cube(
            "Marşpiyel • davlumbaz",
            well,
            (s * 0.74, 0.216, c - 0.443 * (1 if c > 0 else -1)),
            (0.162, 0.122, 0.116),
            0.009,
        )

        def arc(t, r):
            a = cl(t) * pi
            return (0.33 + r * sin(a) - abs(t - cl(t)) * 1.12, c + (r + abs(t - cl(t)) * 0.11) * cos(a))

        def flare(t, r, d):
            h, z = arc(t, r)
            return (side(s, *arc(t, max(r, 0.37)))[0] + s * d, h, z)

        ts = [-0.121, -0.075, -0.04] + [i / 48 for i in range(49)] + [1.04, 1.075, 1.122]
        grid(
            "Çamurluk kıvrımı",
            paint,
            [
                [flare(t, r, d) for t in ts]
                for r, d in [
                    (0.403, -0.003),
                    (0.387, 0.001),
                    (0.373, 0.003),
                    (0.362, 0.003),
                    (0.36, 0.002),
                    (0.36, -0.014),
                ]
            ],
            1,
            s > 0,
        )
        grid(
            "Davlumbaz içi",
            well,
            [[flare(t, 0.362, -0.009) for t in ts], [(0.53 * s, *arc(t, 0.377)) for t in ts]],
            flip=s < 0,
        )
        mesh(
            "Davlumbaz perdesi",
            well,
            [(0.53 * s, *arc(t, 0.4)) for t in ts],
            [tuple(range(len(ts)))],
            flip=s > 0,
        )
cube("Taban", well, (0, 0.202, 0.11), (1.23, 0.089, 3.91), 0.035)
for ob in runpy.run_path(str(HERE / "interior.py"))["build_interior"]():
    ob.parent = body
runpy.run_path(str(HERE / "wheels.py"))["build_wheel"]()
for name, prefix in [("Wheel", "wheel_"), ("Caliper", "caliper_")]:
    part = next(ob for ob in scene.objects if ob.name.startswith(prefix))
    for k, (s, z, label) in enumerate(
        [(-1, -1.42, "FL"), (1, -1.42, "FR"), (-1, 1.42, "RL"), (1, 1.42, "RR")]
    ):
        g = group(name + label)
        g.location = xyz((s * (0.794 if z < 0 else 0.785), 0.33, z))
        ob = part if not k else part.copy()
        if k:
            scene.collection.objects.link(ob)
        ob.parent = g
        ob.rotation_euler.z = pi if s > 0 else 0
# Closure lines sampled onto the outer envelope
canopy = tree(roof)


def upon(s, z, h, d=0.001):
    candidates = []
    for surf in (shell, canopy):
        try:
            candidates.append(cast(surf, (s * 1.52, h, z), (-s, 0, 0), d))
        except ValueError:
            pass
    return max(candidates, key=lambda p: p[0] * s)


def spline(points, n=5):
    seq = [Vector(p) for p in points]
    seq = [seq[0]] * 2 + seq + [seq[-1]] * 2
    return samples(n * (len(points) - 1), lambda u: smoothrow(seq, 1 + u * (len(seq) - 3)))


def pathline(s, points):
    path = [upon(s, z, h, 0.0015) for z, h in spline(points, 12)]
    if points[-1][0] == 1.382:
        path.append(cp(14 * s, 21.1))
    if points[0][0] == 0.441:
        path.insert(0, cp(14 * s, 12.78))
    line("Kapı aralığı", dark, path, 0.00255, quality=1)


def rounded(t, k=0.3):
    return math.copysign(abs(t) ** k, t)


for s in [-1, 1]:
    pathline(
        s,
        [
            (-0.68, 0.956),
            (-0.774, 0.939),
            (-0.852, 0.89),
            (-0.89, 0.78),
            (-0.908, 0.52),
            (-0.895, 0.268),
            (-0.867, 0.218),
            (-0.84, 0.215),
            (0.04, 0.235),
            (0.48, 0.243),
            (0.86, 0.25),
            (0.955, 0.261),
            (1.012, 0.365),
            (1.075, 0.565),
            (1.18, 0.737),
            (1.315, 0.925),
            (1.382, 1.045),
        ],
    )
    pathline(s, [(0.441, 1.014), (0.419, 0.954), (0.375, 0.823), (0.345, 0.423), (0.366, 0.246)])
    for z in [0.23, 1.112]:
        h = 0.832 + 0.049 * z
        x = side(1, h, z)[0]
        oval("Kulp • yuva", satin, (s * (x - 0.009), h, z), (0.012, 0.038, 0.09))
        oval("Kulp • kilit", paint, (s * (x + 0.009), h, z + 0.068), (0.019, 0.019, 0.031))
        oval("Kulp • uç", paint, (s * (x + 0.009), h, z - 0.058), (0.019, 0.017, 0.039))
        oval("Kulp • gövde", paint, (s * (x + 0.021), h, z - 0.004), (0.016, 0.016, 0.092), 24)
        line(
            "Kulp • krom",
            bright,
            samples(
                16, lambda t: (s * (x + 0.035 - 0.014 * (2 * t - 1) ** 4), h + 0.005, z + 0.173 * (t - 0.5))
            ),
            0.0043,
        )
    # Wing mirrors with a painted cap, a separate mirror and repeater strip
    oval("Ayna • ayak", black, (s * 0.799, 1.019, -0.532), (0.074, 0.029, 0.047))
    oval("Ayna • köşe", black, (s * 0.77, 1.032, -0.537), (0.018, 0.063, 0.077))

    def cap(u, v, expand=0):
        a = pi * 2 * u
        w = sin(v * pi * 0.53)
        x = 0.8905 + (0.111 + expand) * rounded(cos(a), 0.79) * w
        h = 1.044 + (0.070 + expand) * rounded(sin(a), 0.85) * w + 0.047 * (x - 0.899)
        z = -0.602 + 0.124 * (1 - cos(v * pi * 0.53)) + 0.26 * (x - 0.9)
        return s * x, h, z

    grid(
        "Ayna • üst",
        paint,
        [[cap(i / 32, v) for i in range(32)] for v in [0.003, 0.18, 0.35, 0.55, 0.73, 0.85, 0.94]],
        flip=s > 0,
        wrap=True,
    )
    grid(
        "Ayna • kasa",
        black,
        [[cap(i / 32, v, 0.002) for i in range(32)] for v in [0.919, 0.96, 1]],
        flip=s > 0,
        wrap=True,
    )
    line("Ayna • fitil", dark, [cap(i / 36, 1) for i in range(36)], 0.0065, True)
    edge = [cap(i / 36, 1) for i in range(36)]
    mesh("Ayna • cam", bright, edge, [tuple(range(36))], flip=s < 0)
    strip = samples(32, lambda t: cap(0.56 + 0.425 * t, 0.88 - 0.55 * sin(pi * t), 0.003))
    line("Ayna • sinyal kanalı", black, strip, 0.007)
    line("Ayna • sinyal", satin, [(x + s * 0.001, h + 0.002, z - 0.004) for x, h, z in strip], 0.0042)
    hood = samples(52, lambda u: top(s * (0.486 + 0.234 * (1 - (1 - u) ** 1.13)), -2.122 + 1.34 * u, 0.001))
    edge = samples(
        12,
        lambda u: cast(shell, (s * lerp(0.498, 0.486, u), lerp(0.692, hood[0][1], u), -3), (0, 0, 1), 0.0016),
    )
    line("Kaput", dark, edge + hood, 0.0024)
    line(
        "Kaput • far dönüşü",
        dark,
        samples(
            18,
            lambda u: cast(
                shell, (s * lerp(0.438, 0.540, u), 0.691 - 0.002 * sin(pi * u), -3), (0, 0, 1), 0.0016
            ),
        ),
        0.00225,
    )
    line(
        "Kaput • arka", dark, samples(30, lambda u: top(s * 0.72 * u, -0.894 + 0.112 * u * u, 0.001)), 0.0023
    )
    corner = cp(s * 6, 25)

    def boot_shut(u):
        x = lerp(corner[0], s * 0.622, u) + s * 0.038 * sin(pi * u) ** 2
        z = lerp(corner[2], 2.307, u)
        point = top(x, z, 0.0014)
        # Follow whichever sheet is uppermost across the pillar/deck return.
        v = canopy.ray_cast(xyz((x, 2, z)), xyz((0, -1, 0)))[0]
        if v is not None and v.z > point[1]:
            return (x, v.z + 0.001, z)
        return point

    deck = samples(48, boot_shut)
    bend = samples(
        9,
        lambda u: cast(
            shell, (s * lerp(0.622, 0.604, u), lerp(deck[-1][1], 0.958, u), 3), (0, 0, -1), 0.0022
        ),
    )
    line("Bagaj", dark, [cp(s * 6, 25)] + deck[:-1] + bend, 0.00255)
    # Continue the bumper joins all the way to the wheel openings.
    pathline(s, [(-1.931, 0.655), (-1.881, 0.635), (-1.804, 0.607), (-1.72, 0.585), (-1.683, 0.586)])
    pathline(s, [(1.729, 0.528), (1.92, 0.56), (2.121, 0.605), (2.242, 0.64), (2.284, 0.742)])
line(
    "Depo kapağı",
    dark,
    [
        side(
            1,
            0.805 + 0.069 * rounded(sin(t * pi / 20), 0.41),
            1.655 + 0.081 * rounded(cos(t * pi / 20), 0.41),
            0.001,
        )
        for t in range(40)
    ],
    0.0019,
    True,
)


# The two faces use curved mounting surfaces. Patches are modelled in
# coordinates on these surfaces so the guides, bezels and lenses wrap alike.
def face(e, t, h, d):
    x, y, z = endface(e, t, h)
    a = t * (1.42 if e == 1 else 1.35)
    return (x + sin(a) * d, y, z + e * cos(a) * d)


def badge(e, r, y, z):
    def pt(x, h, d):
        if e > 0:
            return cast(shell, (r * x, y + r * h, 3), (0, 0, -1), 0.004 + r * d)
        return (r * x, y + r * h, z + e * d * r)

    for k, m, rad in [(1, bright, 0.063), (0.91, satin, 0.019)]:
        line(
            "Yıldız • halka",
            m,
            [pt(k * sin(i * pi / 40), k * cos(i * pi / 40), 0) for i in range(80)],
            r * rad,
            True,
            3,
        )
    for j in range(3):
        a = j * 2 * pi / 3

        def arm(x, h, d):
            return pt(x * cos(a) + h * sin(a), h * cos(a) - x * sin(a), d)

        mesh(
            "Yıldız • prizma",
            bright,
            [arm(-0.106, -0.061, 0), arm(0, 0.997, 0), arm(0.106, -0.061, 0), arm(0, 0, 0.115)],
            [(0, 1, 3), (3, 1, 2), (0, 3, 2)],
            flip=e < 0,
            smooth=False,
        )
    if e < 0:
        oval("Radar", black, (0, y, z + 0.009), (r, 0.999 * r, 0.008), 48, 16)


def radial(name, m, fn, n=48, steps=8, flip=False):
    return grid(
        name,
        m,
        [[fn(i * 2 * pi / n, (j + 0.001) / (steps + 0.001)) for i in range(n)] for j in range(steps + 1)],
        wrap=True,
        flip=flip,
    )


# Twin louvre radiator grille
def grille(u, v, d=0):
    x = (0.435 + 0.056 * v) * u
    return (x, 0.601 + 0.106 * v + 0.006 * u * u, -2.179 - 0.001 * v + 0.144 * x * x - d)


def shield(t, r):
    return grille(rounded(cos(t), 0.43) * r, rounded(sin(t), 0.56) * r)


radial("Izgara", dark, shield, 80, 9, True)
outline = [shield(t * pi / 48, 1) for t in range(96)]
line("Izgara • yatak", black, outline, 0.017, True)
line("Izgara • krom", bright, [(x, h, z - 0.007) for x, h, z in outline], 0.012, True, 3)
for i in range(-17, 18):
    t = i / 18
    l = (1 - abs(t) ** (2 / 0.43)) ** 0.28 * 0.946
    line("Izgara • dikme", meshmat, samples(6, lambda v: grille(t, (2 * v - 1) * l, 0.002)), 0.003, quality=1)
for i in range(-6, 7):
    v = i / 7
    w = (1 - abs(v) ** (2 / 0.56)) ** 0.215 * 0.956
    line("Izgara • tel", meshmat, samples(24, lambda u: grille((u * 2 - 1) * w, v, 0.002)), 0.0018, quality=1)
for v in [-0.42, 0.37]:
    for s in [-1, 1]:
        for m, o, h, d in [(black, -0.045, 0.148, 0.008), (bright, 0, 0.083, 0.013)]:
            patch(
                "Izgara • çift kanat",
                m,
                16,
                5,
                lambda u, k: grille(
                    s * (0.232 + u * 0.739), v + o + (k * 2 - 1) * h * (1 - 0.34 * u), d + 0.003 * sin(k * pi)
                ),
                1,
                s < 0,
            )
badge(-1, 0.103, 0.602, -2.198)


# Hood roundel
def coin(t, r, d):
    return top(r * sin(t), -2.088 + r * cos(t), d)


radial("Kaput • rozet", black, lambda t, r: coin(t, 0.031 * r, 0.002), 32, 5)
line("Rozet", bright, [coin(i * pi / 18, 0.031, 0.003) for i in range(36)], 0.0025, True)
for i in range(3):
    a = 2 * pi * i / 3
    line("Rozet", bright, [coin(0, 0, 0.004), coin(a, 0.029, 0.004)], 0.0016)
# Lower air openings
for s in [-1, 0, 1]:

    def duct(u, v, d=0.005):
        t = s * (0.673 + 0.164 * u + 0.014 * v - 0.029 * u * v) if s else 0.403 * u * (1 + 0.158 * v)
        h = (
            0.343 + 0.060 * v - 0.006 * u + 0.008 * v * (1 - u * u) + 0.007 * u * v
            if s
            else 0.363 + 0.049 * v + 0.003 * u * u
        )
        return face(-1, t, h, d)

    def ductshape(t, r):
        return duct(r * rounded(cos(t), 0.69), r * rounded(sin(t), 0.66))

    radial("Hava girişi", dark, ductshape, 52, 9, s >= 0)
    border = [ductshape(i * pi / 32, 1) for i in range(64)]
    line("Hava girişi • çevre", black, border, 0.006, True)
    line("Tampon • dudak", paint, [(x, h, z + 0.009) for x, h, z in border], 0.014, True)
    for i in range(-4, 5):
        v = i * 0.20
        w = 0.904 * (1 - abs(v) ** (2 / 0.66)) ** 0.345
        line(
            "Giriş • kanal",
            meshmat,
            samples(20, lambda u: duct((2 * u - 1) * w, v, 0.008)),
            0.0023,
            quality=1,
        )
    for i in range(-13, 14):
        u = i / 14
        l = 0.915 * (1 - abs(u) ** (2 / 0.69)) ** 0.33
        line(
            "Giriş • ızgara",
            meshmat,
            samples(5, lambda v: duct(u, (2 * v - 1) * l, 0.008)),
            0.0018,
            quality=0,
        )
    if not s:
        line(
            "Tampon • alt krom",
            bright,
            samples(
                38,
                lambda t: face(
                    -1, 1.50 * t - 0.75, 0.22 + 0.054 * (1 - sm((abs(t - 0.5) - 0.195) / 0.119)), 0.005
                ),
            ),
            0.008,
        )


# Tail valance and oval outlet surrounds
def apron(u, v, d):
    return face(1, 0.547 * u, 0.337 + 0.079 * v - 0.026 * u * u, d)


radial(
    "Difüzör", black, lambda t, r: apron(rounded(cos(t), 0.54) * r, rounded(sin(t), 0.4) * r, 0.006), 72, 10
)
line("Difüzör • çıta", satin, samples(40, lambda t: apron(1.16 * t - 0.58, 0.32, 0.012)), 0.005)
for s in [-1, 1]:

    def tip(t, r, d):
        return apron(
            s * (0.693 + 0.166 * rounded(cos(t), 0.67) * r), -0.03 + 0.492 * rounded(sin(t), 0.62) * r, d
        )

    radial("Egzoz • iç", dark, lambda t, r: tip(t, r, 0.014), 44, 6, s < 0)
    grid(
        "Egzoz • cidar",
        satin,
        [
            [tip(i * pi / 24, r, d) for i in range(48)]
            for r, d in [(0.79, 0.013), (0.94, 0.034), (0.98, 0.035), (1, 0.005)]
        ],
        flip=s > 0,
        wrap=True,
    )
    line("Egzoz • kenar", bright, [tip(i * pi / 24, 0.96, 0.034) for i in range(48)], 0.004, True)
    for e in [1, -1]:
        for p in [0.194, 0.441, 0.551] if e == 1 else [0.312, 0.645]:
            line(
                "Park sensörü",
                dark,
                [
                    face(
                        e,
                        s * (p + 0.009 * cos(a * pi / 10)),
                        (0.488 if e > 0 else 0.462) + 0.013 * sin(a * pi / 10),
                        0.001,
                    )
                    for a in range(20)
                ],
                0.0014,
                True,
                1,
            )
# Recessed deck lid and badges
for s in [-1, 1]:
    edge = [
        face(1, s * t, h, 0.001)
        for t, h in spline(
            [
                (0.436, 0.958),
                (0.426, 0.937),
                (0.409, 0.897),
                (0.360, 0.799),
                (0.310, 0.709),
                (0.272, 0.674),
                (0.184, 0.65),
                (0, 0.649),
            ],
            8,
        )
    ]
    line("Bagaj • boşluk", dark, edge, 0.0025)
line(
    "Bagaj • çıta gölgesi",
    dark,
    samples(60, lambda u: face(1, u * 0.822 - 0.411, 0.907 - 0.014 * (2 * u - 1) ** 2, 0.004)),
    0.012,
)
line(
    "Bagaj • çıta",
    bright,
    samples(60, lambda u: face(1, u * 0.822 - 0.411, 0.911 - 0.014 * (2 * u - 1) ** 2, 0.012)),
    0.009,
)
badge(1, 0.039, 0.961, cast(shell, (0, 0.961, 3), (0, 0, -1))[2] + 0.005)


def letters(name, txt, center, size, m):
    data = bpy.data.curves.new(name, "FONT")
    data.body = txt
    data.size = size
    data.align_x = "CENTER"
    data.align_y = "CENTER"
    data.extrude = 0.0016
    data.bevel_depth = 0.00065
    data.bevel_resolution = 2
    data.resolution_u = 5
    ob = bpy.data.objects.new(name, data)
    scene.collection.objects.link(ob)
    ob.parent = body
    ob.location = xyz(center)
    ob.rotation_euler.x = pi / 2
    data.materials.append(m)
    return ob


for j, ch in enumerate("C200"):
    x = -0.501 + j * 0.041 + (0.014 if j else 0)
    v = cast(shell, (x, 0.944, 3), (0, 0, -1), 0.004)
    b = letters("Bagaj • C 200", ch, v, 0.055, bright)
    # Project every vertex of the raised lettering onto the curved deck lid.
    b.scale.x = 1.10
    bpy.context.view_layer.update()
    bm = bpy.data.meshes.new_from_object(b.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    for vertex in bm.vertices:
        q = b.matrix_world @ vertex.co
        vertex.co = xyz(cast(shell, (q.x, q.z, 3), (0, 0, -1), 0.003 + v[2] + q.y))
    bpy.data.objects.remove(b, do_unlink=True)
    inscription = bpy.data.objects.new("C 200", bm)
    scene.collection.objects.link(inscription)
    inscription.parent = body
# Registration UVs are bottom-up in Blender, top-down after glTF export.
plate = mat("plate", "dedfdb", 0.1, 0.31)
for e, h, z in [(-1, 0.421, -2.194), (1, 0.812, 2.37)]:
    cube(
        "Plaka • çerçeve",
        dark,
        (0, h, z - e * (0.019 if e < 0 else 0.014)),
        (0.544, 0.131, 0.037 if e < 0 else 0.028),
        0.009,
    )
    ob = patch(
        "Plaka",
        plate,
        1,
        1,
        lambda u, v: (e * 0.52 * (u - 0.5), h + 0.11 * (v - 0.5), z + e * 0.001),
        flip=True,
    )
    layer = ob.data.uv_layers.new()
    for loop in ob.data.loops:
        layer.data[loop.index].uv = (loop.vertex_index % 2, loop.vertex_index // 2)


# Sculpted lenses. Each section runs from the bottom to the crown of the lens.
# The unequal heights deliberately follow the rising shoulder, including the
# return onto the fender. A second clear shell covers the reflector pockets.
def curvefit(controls, u):
    t = cl(u) * (len(controls) - 1)
    i = min(len(controls) - 2, int(t))
    t -= i
    a, b, c, d = [Vector(controls[min(len(controls) - 1, max(0, i + j))]) for j in [-1, 0, 1, 2]]
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)


rearSections = [
    (0.373, 0.737, 0.45, 0.89),
    (0.381, 0.723, 0.47, 0.91),
    (0.415, 0.714, 0.507, 0.935),
    (0.464, 0.717, 0.548, 0.951),
    (0.518, 0.729, 0.598, 0.954),
    (0.558, 0.753, 0.649, 0.942),
    (0.603, 0.793, 0.676, 0.921),
    (0.662, 0.857, 0.689, 0.89),
]
frontSections = [
    (0.493, 0.563, 0.524, 0.691),
    (0.511, 0.551, 0.569, 0.701),
    (0.570, 0.556, 0.634, 0.723),
    (0.651, 0.57, 0.705, 0.747),
    (0.720, 0.585, 0.751, 0.762),
    (0.773, 0.606, 0.787, 0.768),
    (0.802, 0.631, 0.816, 0.763),
    (0.820, 0.669, 0.830, 0.729),
]
for s in [-1, 1]:
    for e, sections in [(1, rearSections), (-1, frontSections)]:
        back = e > 0

        def optic(u, v, d=0):
            a, b, c, k = curvefit(sections, u)
            # Round the inner edge.
            t = lerp(a, c, v) - 0.013 * (sin(pi * v) ** 0.65) * (1 - u) ** 10 + 0.01 * sin(pi * v) * u**8
            h = lerp(b, k, v)
            t *= s
            x, y, z = face(e, t, h, 0.004)
            # smooth out the crease under the reflector
            mid = face(e, t, (lerp(0.813, 0.91, u) if back else lerp(0.615, 0.735, u)), 0.004)
            w = sin(pi * u) ** 0.58 * sin(pi * v) ** 0.48
            return (
                lerp(x, mid[0], 0.26 * w) + s * (d + 0.006 * w) * sin(abs(t) * 1.4),
                y,
                lerp(z, mid[2], 0.26 * w) + e * (d + 0.006 * w) * cos(t * 1.4),
            )

        def guide(points, m, r, d):
            line("Lamba • optik", m, [optic(u, v, d) for u, v in spline(points, 5)], r)

        patch("Lamba • hazne", ruby if back else black, 42, 14, optic, flip=s == e)
        line("Lamba • sızdırmazlık", dark, rim(optic, 36, 14), 0.006, True)
        line(
            "Lamba • ocak",
            red if back else meshmat,
            rim(lambda u, v: optic(0.016 + 0.963 * u, 0.026 + 0.949 * v, 0.005), 36, 14),
            0.005,
            True,
        )
        patch(
            "Lamba • lens",
            redlens if back else clear,
            30,
            10,
            lambda u, v: optic(u, v, 0.006 + 0.019 * (sin(pi * u) * sin(pi * v)) ** 0.44),
            1,
            s == e,
        )
        if back:
            for start, fin, lo, hi in [(0.083, 0.779, 0.29, 0.514), (0.155, 0.85, 0.61, 0.847)]:
                # Faceted ruby reflectors behind two continuous light pipes.
                patch(
                    "Stop • prizma",
                    red,
                    18,
                    4,
                    lambda u, v: optic(lerp(start, fin, u), lerp(lo, hi, v), 0.006),
                    flip=s > 0,
                )
                for j in range(12):
                    a = lerp(start + 0.065, fin - 0.042, j / 11)
                    guide([(a - 0.032, lo + 0.02), (a + 0.022, hi - 0.024)], ruby, 0.003, 0.01)
                route = [
                    (fin - 0.032, hi),
                    (fin - 0.136, hi + 0.012),
                    (0.47, hi + 0.008),
                    (0.28, hi),
                    (start + 0.04, hi - 0.043),
                    (start, (lo + hi) * 0.5),
                    (start - 0.01, lo + 0.016),
                    (start + 0.032, lo),
                    (0.414, lo),
                    (0.62, lo - 0.01),
                    (fin - 0.017, lo + 0.013),
                    (fin + 0.02, lo + 0.08),
                ]
                guide(route, red, 0.012, 0.012)
                guide(route, tail, 0.006, 0.019)
            guide([(0.1, 0.176), (0.33, 0.167), (0.543, 0.172), (0.71, 0.234)], reverse, 0.010, 0.009)
            for j in range(15):
                u = 0.155 + j * 0.033
                guide([(u - 0.013, 0.133), (u + 0.01, 0.209)], satin, 0.0018, 0.014)
        else:
            # low beam projector, ribbed high beam reflector, internal masks
            for a, b, w, h in [
                (0.529, 0.434, 0.104, 0.252),
            ]:

                def bulb(t, r, d):
                    return optic(a + w * cos(t) * r, b + h * sin(t) * r - 0.117 * r * cos(t), d)

                radial("Projektör • ayna", satin, lambda t, r: bulb(t, r, 0.006), 32, 5, s < 0)
                for r, m, d, th in [
                    (1, bright, 0.008, 0.005),
                    (0.854, meshmat, 0.012, 0.008),
                    (0.656, bright, 0.014, 0.003),
                ]:
                    line("Projektör • halka", m, [bulb(i * pi / 16, r, d) for i in range(32)], th, True)
                radial(
                    "Projektör • mercek",
                    glass,
                    lambda t, r: bulb(t, r * 0.71, 0.016 + 0.005 * (1 - r * r)),
                    28,
                    5,
                    s < 0,
                )
                radial("Projektör • kısa", drl, lambda t, r: bulb(t, r * 0.5, 0.022), 28, 5, s < 0)

            # Chrome wedge and fluted reflector, inside the running light.
            def wedge(u, v, d):
                return optic(
                    0.16 + 0.23 * u + 0.072 * v * (1 - u), 0.185 + 0.026 * u + (0.147 + 0.217 * u) * v, d
                )

            patch("Projektör • reflektör", meshmat, 11, 5, lambda u, v: wedge(u, v, 0.009), flip=s < 0)
            line("Projektör • çerçeve", bright, rim(lambda u, v: wedge(u, v, 0.014), 14, 7), 0.004, True)
            for j in range(8):
                line(
                    "Projektör • yiv",
                    satin,
                    samples(4, lambda v: wedge((j + 0.5) / 8, v, 0.012)),
                    0.0023,
                    quality=1,
                )
            guide([(0.616, 0.224), (0.661, 0.312), (0.689, 0.477), (0.712, 0.72)], bright, 0.009, 0.016)
            guide(
                [
                    (0.085, 0.152),
                    (0.26, 0.132),
                    (0.46, 0.114),
                    (0.63, 0.152),
                    (0.748, 0.32),
                    (0.81, 0.535),
                    (0.846, 0.78),
                ],
                bright,
                0.006,
                0.012,
            )
            pts = [
                (0.063, 0.174),
                (0.11, 0.35),
                (0.185, 0.551),
                (0.307, 0.647),
                (0.484, 0.695),
                (0.646, 0.744),
                (0.774, 0.779),
                (0.851, 0.775),
            ]
            guide(pts, satin, 0.012, 0.013)
            guide(pts, drl, 0.006, 0.021)
            for j in range(9):
                u = 0.145 + 0.061 * j
                guide([(u, 0.771 + 0.04 * u), (u + 0.024, 0.884)], satin, 0.003, 0.011)
            guide([(0.79, 0.16), (0.845, 0.35), (0.91, 0.717)], satin, 0.008, 0.008)
# Offline-only plate typography, replaced in the browser by the local canvas.
for e, h, z in [(-1, 0.421, -2.194), (1, 0.812, 2.37)]:
    for text, x, y, size, ink in [
        ("54 FB 054", 0.018, 0.002, 0.103, dark),
        ("TR", -0.235, -0.025, 0.026, plate),
    ]:
        ob = letters("Stüdyo • plaka", text, (x * e, h + y, z + e * 0.003), size, ink)
        ob.rotation_euler.z = 0 if e > 0 else pi
        ob["studio"] = True
    band = cube(
        "Stüdyo • şerit",
        M.get("blueBand") or mat("blueBand", "143481"),
        (-0.235 * e, h, z + e * 0.002),
        (0.043, 0.104, 0.002),
        0.0008,
    )
    band["studio"] = True
# Ceramic borders on both windscreens and twin blades in their parked position.
for a, b in [(1, 8), (17, 25)]:
    for s in [-1, 1]:
        patch(
            "Cam • yan baskı",
            dark,
            3,
            19,
            lambda u, v: cp(s * (5.62 + 0.38 * u), lerp(a, b, v), 0.002),
            flip=s > 0,
        )
    for j, step in [(a, 0.29), (b, -0.29)]:
        patch(
            "Cam • üst alt baskı",
            dark,
            34,
            3,
            lambda u, v: cp(12 * u - 6, j + v * step, 0.002),
            flip=step > 0,
        )
for i in [-1, 1]:

    def wiper(u, v=0):
        k = lerp(-4.42, -0.18, u) if i < 0 else lerp(-0.16, 3.64, u)
        return cp(k, 1.65 + 0.14 * sin(pi * u) + v, 0.011)

    line("Silecek • kauçuk", dark, samples(24, wiper), 0.006)
    line(
        "Silecek • kol",
        meshmat,
        [wiper(0.5), wiper(0.68, -0.085), wiper(0.94, -0.45), wiper(0.985, -0.6)],
        0.005,
    )
    oval("Silecek tabanı", dark, wiper(0.985, -0.6), (0.017, 0.012, 0.023))
runpy.run_path(str(HERE / "studio.py"))
# Leave a clean, framed view and the editable modifier stack selected.
bpy.context.view_layer.update()
for obj in bpy.context.selected_objects:
    obj.select_set(False)
skin.select_set(True)
bpy.context.view_layer.objects.active = skin
for area in bpy.context.screen.areas if bpy.context.screen else []:
    if area.type != "VIEW_3D":
        continue
    space = area.spaces.active
    space.overlay.show_overlays = False
    space.shading.type = "SOLID"
    space.shading.color_type = "MATERIAL"
    space.shading.show_cavity = True
    space.shading.cavity_type = "WORLD"
    space.region_3d.view_rotation = Vector((5.55, -6.85, -1.5)).to_track_quat("-Z", "Y")
    space.region_3d.view_distance = 6.2
    space.region_3d.view_location = (0, -0.133, 0.74)
    space.region_3d.view_perspective = "PERSP"
scene.render.engine = "CYCLES"
scene.cycles.samples = 48
scene.cycles.use_denoising = True
if bpy.app.background:
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "W205.blend"), compress=True)
