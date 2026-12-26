"""Build the Juniper in a fresh Blender session. See README.md for asset provenance."""

import json
import math
import struct
from math import cos, pi, sin
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[2]
source = root / ".local/juniper/source-raw.glb"
with source.open("rb") as f:
    f.seek(12)
    nodes = json.loads(f.read(struct.unpack("<II", f.read(8))[0]))["nodes"]
assert len(nodes) == 90 and nodes[43]["name"].startswith("Interior")
scene = bpy.context.scene
if (
    bpy.data.is_dirty
    or bpy.data.filepath
    and Path(bpy.data.filepath) != root / "art/juniper/Juniper.blend"
):
    raise RuntimeError("Yeni bir sahne açın")
for obj in list(scene.objects):
    bpy.data.objects.remove(obj, do_unlink=True)
bpy.data.orphans_purge(do_recursive=True)
bpy.ops.import_scene.gltf(filepath=str(source), merge_vertices=False)
scene.unit_settings.system = "METRIC"
scene.unit_settings.length_unit = "MILLIMETERS"
scene["credit"] = (
    "BloxBloger • 2025 Tesla Model Y • CC BY-NC 4.0 • Tesla Studio / aditano • Karasu kabin ve oyun uyarlaması • public/NOTICE.txt"
)
scene["source"] = (
    "https://github.com/aditano/tesla-studio/tree/main/public/models/juniper"
)


def put(name, data=None, parent=None):
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    o.parent = parent
    o.empty_display_size = 0.04
    return o


def mat(name, color, rough=0.48, metal=0, alpha=1, emit=0):
    m = bpy.data.materials.new(name)
    c = [(int(color[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)] + [alpha]
    m.diffuse_color = c
    m.use_nodes = True
    node = m.node_tree.nodes.get("Principled BSDF")
    for k, v in [
        ("Base Color", c),
        ("Alpha", alpha),
        ("Roughness", rough),
        ("Metallic", metal),
        ("Emission Color", c),
        ("Emission Strength", emit),
    ]:
        node.inputs[k].default_value = v
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    return m


paint = mat("bodyPaint", "9fb6c7", 0.24, 0.4)
glass = mat("windows", "27343e", 0.12, 0.14, 0.42)
trim = mat("blackTrim", "15181d", 0.25, 0.32)
cladding = mat("plasticTrim", "202327", 0.54)
alloy = mat("alloy", "656b70", 0.32, 0.78)
dark = mat("dark", "26292f", 0.35, 0.5)
tire = mat("rubber", "17191b", 0.75)
metal = mat("metal", "c2d0d9", 0.09, 0.98)
caliper = mat("calipers", "b3231a", 0.35, 0.47)
rotor = mat("rotor", "727276", 0.38, 0.66)
chrome = mat("satin", "aeb5bd", 0.31, 0.68)
smoke = mat("smoke", "14181f", 0.14, 0.21)
tail = mat("tailLens", "520612", 0.2, 0.28)
drl = mat("daylight", "98b0bd", 0.19, 0.26, 1, 0.16)
beam = mat("projector", "a9bac7", 0.16, 0.55)
lens = mat("lampGlass", "324459", 0.09, 0.08, 0.21)
rear = mat("lightBar", "b3121b", 0.18, 0.28, 1, 0.45)
back = mat("backup", "9ca6ab", 0.32, 0.34)
body = put("Body")
groups = {i: put("Wheel" + i) for i in ("FL", "FR", "RL", "RR")}
brakes = {i: put("Caliper" + i) for i in groups}
rim = put("Rim")
# Coordinates on the measured shell. The original origin is 33 mm aft of mid-wheelbase.
wheelsets = {
    "FL": (46, 47, 48, 49),
    "FR": (58, 59, 60, 57),
    "RL": (50, 51, 52, 53),
    "RR": (61, 62, 63, 64),
}
calipers = {
    "FL": (70, 71, 72, 73),
    "FR": (75, 76, 77, 79),
    "RL": (86, 87, 88, 89),
    "RR": (81, 82, 83, 84),
}
paints = {
    3: paint,
    4: trim,
    5: trim,
    6: trim,
    7: trim,
    8: trim,
    9: trim,
    10: glass,
    11: trim,
    12: trim,
    13: cladding,
    14: cladding,
    15: trim,
    16: cladding,
    17: back,
    18: tail,
    19: drl,
    20: trim,
    21: smoke,
    22: smoke,
    23: rear,
    24: trim,
    25: chrome,
    26: trim,
    27: smoke,
    28: rear,
    29: tail,
    30: rear,
    32: chrome,
    33: paint,
    34: trim,
    35: trim,
    36: trim,
    37: metal,
    38: lens,
    39: beam,
    40: beam,
    41: trim,
    42: trim,
    44: trim,
    45: trim,
    54: chrome,
    55: trim,
    65: trim,
    66: trim,
    67: trim,
    68: glass,
    69: trim,
}
for i, n in enumerate(nodes[1:], 1):
    obj = bpy.data.objects[n["name"]]
    m = paints.get(i)
    target = body
    ratio = 1
    for corner, indices in wheelsets.items():
        if i in indices:
            target = groups[corner]
            m = [tire, chrome, dark, alloy][indices.index(i)]
            if m == tire:
                ratio = 0.26
        if i in calipers[corner]:
            target = brakes[corner]
            m = caliper
            ratio = 0.21
    if m is None:
        # Replace the cockpit, wipers, plates, rotors and dense lattice of rear diodes.
        bpy.data.objects.remove(obj, do_unlink=True)
        continue
    if i == 67:
        # The source had a fork of black frit around the old camera pod.
        # Keep the perimeter seal, remove the tips that protrude beside the new pod.
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        cut = [v for v in bm.verts if abs(v.co.x) < 0.12 and 1.4 < v.co.z < 1.5]
        bmesh.ops.delete(bm, geom=cut, context="VERTS")
        bm.to_mesh(obj.data)
        bm.free()
    obj.parent = target
    obj.location.y -= 0.033
    obj.data.materials.clear()
    obj.data.materials.append(m)
    obj.name = f"{i:02d} • {m.name}"
    if ratio < 1:
        mod = obj.modifiers.new("Oyun • sadeleştirme", "DECIMATE")
        mod.ratio = ratio
bpy.data.objects.remove(bpy.data.objects["juniper"], do_unlink=True)


# Cabin dimensions below in mm. +Y is forward, +Z up.
def vec(p):
    return Vector(p) * 0.001


def mesh(name, m, verts, faces, parent=body, smooth=False, bevel=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata([vec(v) for v in verts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(data)
    bm.free()
    data.materials.append(m)
    o = put(name, data, parent)
    for p in data.polygons:
        p.use_smooth = smooth
    if bevel:
        b = o.modifiers.new("Kenar", "BEVEL")
        b.width = bevel * 0.001
        b.segments = 3
        b.harden_normals = True
        o.modifiers.new("Yüzey", "WEIGHTED_NORMAL")
    return o


def loft(name, m, loops, parent=body, smooth=True, bevel=0, closed=False):
    n = len(loops[0])
    faces = []
    for j in range(len(loops) - int(not closed)):
        a = j * n
        b = ((j + 1) % len(loops)) * n
        for i in range(n):
            k = (i + 1) % n
            faces.append((a + i, a + k, b + k, b + i))
    if not closed:
        faces += [
            list(reversed(range(n))),
            list(range((len(loops) - 1) * n, len(loops) * n)),
        ]
    return mesh(
        name, m, [p for loop in loops for p in loop], faces, parent, smooth, bevel
    )


def box(name, m, pos, dims, r=0, rx=0, parent=body, rz=0):
    x, y, z = [v / 2 for v in dims]
    o = loft(
        name,
        m,
        [[(-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h)] for h in (-z, z)],
        parent,
        False,
        r,
    )
    o.location = vec(pos)
    o.rotation_euler = (rx, 0, rz)
    return o


def tube(name, m, points, r, parent=body, n=8, closed=False):
    loops = []
    pts = list(map(Vector, points))
    ref = Vector((0, 1, 0)) if closed else None
    for i, p in enumerate(pts):
        tangent = (
            pts[(i + 1) % len(pts) if closed else min(i + 1, len(pts) - 1)]
            - pts[i - 1 if closed else max(i - 1, 0)]
        ).normalized()
        if ref is None:
            ref = tangent.orthogonal().normalized()
        b = tangent.cross(ref).normalized()
        ref = b.cross(tangent).normalized()
        loops.append(
            [
                p + r * (cos(j * 2 * pi / n) * ref + sin(j * 2 * pi / n) * b)
                for j in range(n)
            ]
        )
    return loft(name, m, loops, parent, True, closed=closed)


def ring(name, m, pos, r, t, parent=body, horizontal=False):
    x, y, z = pos
    return tube(
        name,
        m,
        [
            (
                x + r * cos(a),
                y + (r * sin(a) if horizontal else 0),
                z + (0 if horizontal else r * sin(a)),
            )
            for a in [i * pi / 24 for i in range(48)]
        ],
        t,
        parent,
        6,
        True,
    )


for corner, parent in groups.items():
    side = 1 if corner[1] == "R" else -1
    y = 1452 if corner[0] == "F" else -1452
    tube("Disk", rotor, [(side * x, y, 369) for x in [818, 847]], 178, parent, 48)
# Continuous rear light guide follows the hatch curve.
path = [
    (0, 2252, 997),
    (200, 2249, 996),
    (403, 2233, 995),
    (540, 2219, 994),
    (626, 2209, 993),
    (708, 2187, 992),
    (750, 2160, 991),
    (783, 2105, 992),
    (805, 2020, 1005),
]
for side in [-1, 1]:
    points = [(side * x, -y - 33, z) for x, y, z in path]
    loft(
        "Arka ışık yayı",
        rear,
        [
            [(x, y + dy, z + dz) for dy, dz in [(-4, -10), (-3, 9), (9, 11), (9, -10)]]
            for x, y, z in points
        ],
    )
    tube(
        "Sinyal • arka", rear, [(side * x, -y - 33, z + 18) for x, y, z in path[5:]], 4
    )
# Interior finishes and structural liners.
ink = mat("Obsidyen", "1b2027", 0.62, 0, 1, 0.13)
hide = mat("Grafit", "333942", 0.58, 0, 1, 0.14)
weave = mat("Dokuma", "c8c8c4", 0.81, 0, 1, 0.09)
ivory = mat("Porselen", "dedbd1", 0.54, 0, 1, 0.07)
pearl = mat("Deri gölge", "a5a39e", 0.62)
pad = mat("Piyano", "0b0e13", 0.21, 0.18)
led = mat("Buz mavisi", "4aa6ce", 0.32, 0, 1, 0.57)
thread = mat("Dikiş", "85817c", 0.63)
gripmat = mat("Napa", "232327", 0.54, 0, 1, 0.12)
switch = mat("Antrasit", "424449", 0.35, 0.34, 1, 0.1)
box("Taban", ink, (0, -190, 349), (1540, 2460, 90), 28)
box("Bagaj", ink, (0, -1580, 740), (1300, 740, 440), 55)
box("Arka raf", hide, (0, -1560, 997), (1290, 712, 94), 36)
box("Güvenlik duvarı", ink, (0, 880, 705), (1430, 200, 680), 55)
for s in (-1, 1):
    tube(
        "Arka sütun iç kaplaması",
        ink,
        [(s * 632, -1190, 1440), (s * 622, -1510, 1295), (s * 566, -1920, 1168)],
        67,
        n=16,
    )
    box("Arka çamurluk içi", ink, (s * 633, -1442, 858), (162, 579, 534), 62)
    tube("Arka raf fitili", ink, [(s * 629, -1190, 1125), (s * 573, -1910, 1142)], 36)
    tube(
        "A sütunu",
        hide,
        [
            (s * x, d, h)
            for x, d, h in [
                (713, 985, 1066),
                (703, 838, 1161),
                (668, 610, 1300),
                (631, 384, 1430),
                (597, 159, 1545),
                (602, -70, 1564),
            ]
        ],
        34,
        n=12,
    )
    tube(
        "Cam tavan pervazı",
        ink,
        [
            (s * 609, 190, 1541),
            (s * 611, -275, 1571),
            (s * 598, -932, 1546),
            (s * 560, -1334, 1488),
            (s * 548, -1720, 1360),
        ],
        35,
    )
    tube(
        "B sütunu",
        ink,
        [(s * 741, -355, 974), (s * 680, -355, 1355), (s * 620, -355, 1550)],
        52,
    )
    box("Ayak bölmesi • köşe", ink, (s * 730, 787, 695), (141, 218, 657), 36)
    for d, length in [(195, 1060), (-762, 837)]:
        # Sweep a curved door card from lock edge towards mirror, returning the
        # white insert under the speaker fabric near the forward end.
        def door_surface(name, m, section, s=s, d=d, length=length):
            rows = []
            for i in range(17):
                u = i / 16
                front = max(0, (u - 0.48) * 2) ** 1.6
                rows.append(
                    [
                        (
                            s * (x + 33 * (u - 0.5) ** 2),
                            d + (u - 0.5) * length,
                            h + rise * front,
                        )
                        for x, h, rise in section
                    ]
                )
            loft(name, m, rows)

        door_surface(
            "Kapı • alt",
            ink,
            [
                (789, 412, 0),
                (736, 401, 0),
                (691, 454, 0),
                (670, 603, 20),
                (690, 752, 18),
                (709, 1033, 30),
                (775, 1042, 30),
            ],
        )
        door_surface(
            "Kapı • porselen",
            ivory,
            [
                (698, 785, 0),
                (666, 821, -25),
                (656, 932, -42),
                (665, 1022, -54),
                (697, 1039, -42),
                (710, 935, 0),
                (711, 840, 0),
            ],
        )
        door_surface(
            "Kapı • dokuma",
            weave,
            [(681, 1017, -73), (659, 1023, -73), (659, 1056, 2), (701, 1064, 2)],
        )
        door_surface(
            "Omuz",
            ink,
            [
                (664, 1059, 1),
                (666, 1075, 2),
                (700, 1087, 4),
                (775, 1077, 6),
                (770, 1030, 0),
                (688, 1040, 0),
            ],
        )
        door_surface(
            "Kapı • ışık kılavuzu",
            led,
            [(658, 1053, 1), (658, 1056, 1), (669, 1057, 1), (669, 1053, 1)],
        )
        # Upholstered pull blends into a sweeping armrest.
        p = [
            (-0.48, 799, 40),
            (-0.31, 805, 41),
            (-0.08, 811, 43),
            (0.042, 814, 45),
            (0.093, 824, 42),
            (0.135, 847, 33),
            (0.19, 906, 29),
            (0.229, 945, 27),
            (0.24, 947, 24),
        ]
        loops = []
        for j, (t, z, r) in enumerate(p):
            a, b = p[max(0, j - 1)], p[min(len(p) - 1, j + 1)]
            ang = math.atan2(b[1] - a[1], length * (b[0] - a[0]))
            w = 38 + max(0, 1 - j / 6) * 22
            loops.append(
                [
                    (
                        s * (636 + w * math.copysign(abs(cos(v)) ** 0.48, cos(v))),
                        d
                        + length * t
                        - sin(ang) * r * math.copysign(abs(sin(v)) ** 0.5, sin(v)),
                        z + cos(ang) * r * math.copysign(abs(sin(v)) ** 0.5, sin(v)),
                    )
                    for v in [2 * pi * i / 16 for i in range(16)]
                ]
            )
        loft("Kapı • tutamak", gripmat, loops)
        tube("Kolçak • fitil", thread, [row[7] for row in loops], 0.9, n=5)
        box(
            "Kilit açma",
            switch,
            (s * 625, d + length * 0.225, 964),
            (41, 40, 12),
            5,
            -0.4,
        )
        box("Cam çerçevesi", switch, (s * 632, d - 14, 853), (66, 110, 11), 5)
        for k in (-1, 1):
            box("Cam düğmesi", pad, (s * 632, d - 14 + k * 22, 860), (30, 32, 9), 4)
            box("Düğme izi", chrome, (s * 632, d - 8 + k * 22, 865), (14, 2, 1))
        box("Alt kapı cebi", ink, (s * 679, d - 11, 607), (86, length * 0.71, 213), 42)


# Dash cross section: the white fabric sits ABOVE the air slot, behind the
# lip of a dark stitched crash pad. LED guide recedes under the windshield.
def rail(name, m, section, span=689, bow=106, end=0):
    loops = []
    for i in range(-24, 25):
        u = i / 24
        taper = 1 - end * max(0, (abs(u) - 0.91) / 0.09) ** 2
        mid = sum(z for y, z in section) / len(section)
        loops.append(
            [
                (span * u, y - bow * u * u, mid + (z - mid) * taper + 6 * u * u)
                for y, z in section
            ]
        )
    return loft(name, m, loops)


rail(
    "Ön göğüs",
    ink,
    [
        (678, 971),
        (703, 1063),
        (782, 1081),
        (995, 1072),
        (1173, 1061),
        (1140, 903),
        (840, 898),
    ],
    707,
    142,
)
rail("Buğu kanalı", pad, [(881, 1071), (900, 1078), (943, 1077), (954, 1072)], 575, 117)
rail(
    "Ambiyans • ön", led, [(774, 1078), (771, 1081), (779, 1082), (781, 1080)], 651, 110
)
rail(
    "Kumaş şerit",
    weave,
    [
        (674, 1007),
        (658, 1011),
        (655, 1021),
        (667, 1045),
        (704, 1057),
        (758, 1053),
        (743, 1008),
    ],
    650,
    98,
    0.88,
)
rail("Hava çıkışı", pad, [(642, 959), (681, 1009), (743, 1009), (698, 940)], 665, 103)
rail(
    "Saten hava kanadı",
    chrome,
    [(610, 971), (617, 976), (659, 986), (681, 987), (671, 978), (620, 967)],
    650,
    95,
    0.7,
)
rail(
    "Kavisli deri tabla",
    hide,
    [
        (554, 925),
        (550, 946),
        (558, 961),
        (574, 966),
        (614, 974),
        (658, 969),
        (679, 946),
        (629, 879),
        (568, 887),
    ],
    692,
    86,
)
rail(
    "Alt gövde",
    ink,
    [(603, 668), (582, 713), (567, 898), (751, 915), (867, 733), (789, 650)],
    702,
    91,
)
for h in (938, 945):
    tube(
        "Ön göğüs dikişi",
        thread,
        [
            (i * 14, 551 - 86 * (i * 14 / 692) ** 2, h + 6 * (i * 14 / 692) ** 2)
            for i in range(-48, 49)
        ],
        0.73,
        n=6,
    )
for s in [-1, 1]:
    # Rounded return where the dash meets each door.
    box("Köşe paneli", ink, (s * 663, 589, 996), (58, 192, 136), 25)
    tube(
        "Dönüş • ambiyans",
        led,
        [
            (s * 642, 667, 1086),
            (s * 649, 661, 1085),
            (s * 658, 633, 1074),
            (s * 665, 578, 1056),
        ],
        1.5,
    )
    tube(
        "A sütunu • iç kaplama",
        pearl,
        [
            (s * 687, 949, 1092),
            (s * 647, 652, 1287),
            (s * 602, 354, 1447),
            (s * 572, 172, 1538),
        ],
        26,
        n=14,
    )
    tube(
        "Sütun fitili",
        ink,
        [
            (s * 704, 921, 1079),
            (s * 674, 632, 1273),
            (s * 625, 341, 1447),
            (s * 589, 155, 1540),
        ],
        8,
    )
box("Torpido kapağı", ink, (361, 565, 813), (540, 64, 143), 25, -0.16, rz=-0.115)

box("Pedal freni", cladding, (-420, 742, 523), (106, 42, 65), 8, -0.29)
box("Gaz", cladding, (-275, 754, 489), (53, 39, 136), 8, -0.29)
# Raised 16:10 display, front normal toward driver. Game draws on the inset glass.
box("Ekran ayağı", ink, (0, 625, 1013), (94, 127, 72), 27)
box("Merkez • saten kasa", chrome, (0, 562, 1061), (366, 25, 231), 12, -0.14)
box("Merkez • çerçeve", pad, (0, 551, 1063), (363, 13, 228), 6, -0.14)
box("Merkez • panel", smoke, (0, 544, 1064), (345, 2, 214), 0.9, -0.14)
# Static studio preview only. The game supplies its own live display.
screen = mat("Navigasyon • park", "ffffff")
tree = screen.node_tree
tex = tree.nodes.new("ShaderNodeTexImage")
tex.image = bpy.data.images.load(str(root / "art/juniper/parked.png"))
tex.image.pack()
emitter = tree.nodes.new("ShaderNodeEmission")
emitter.inputs[1].default_value = 1.4
tree.links.new(tex.outputs[0], emitter.inputs[0])
tree.links.new(emitter.outputs[0], tree.nodes.get("Material Output").inputs["Surface"])
display = mesh(
    "Stüdyo • navigasyon",
    screen,
    [(-172, 0, -107), (172, 0, -107), (172, 0, 107), (-172, 0, 107)],
    [(0, 1, 2, 3)],
    None,
)
display.location = vec((0, 541, 1064.5))
display.rotation_euler.x = -0.14
uv = display.data.uv_layers.new()
for loop in display.data.loops:
    uv.data[loop.index].uv = [(0, 0), (1, 0), (1, 1), (0, 1)][loop.vertex_index]
# Overhead pod and three rear-view lenses (the side mirrors are original).
box("Tavan köprüsü", ink, (0, 162, 1531), (1215, 91, 51), 22)
box("Tavan konsolu", hide, (0, 266, 1501), (208, 244, 53), 25, -0.16)
tube("Ayna kolu", ink, [(0, 334, 1490), (0, 398, 1390), (0, 333, 1390)], 13)
box("Dikiz aynası", ink, (0, 343, 1392), (265, 39, 84), 18)
box("İç ayna camı", metal, (0, 322, 1392), (249, 5, 69), 2)
# Steering assembly. Local origin on the shaft, all controls follow it.
rim.location = vec((-385, 395, 1065))
rim.rotation_euler.x = -0.31
tube("Direksiyon mili", ink, [(-385, 439, 1051), (-385, 671, 977)], 54, n=20)
tube("Sinyal kolu", hide, [(-420, 489, 1041), (-544, 508, 1081), (-592, 502, 1094)], 10)
box("Sinyal ucu", ink, (-586, 502, 1094), (52, 35, 28), 12)


# Local profiles in the plane of the wheel. Rounded panels taper towards
# the bottom of the airbag and follow the arc of the grip at both ends.
def outline(poly, steps=5):
    points = [Vector(v) for v in poly]
    result = []
    for j, p in enumerate(points):
        a = (points[j - 1] + p) * 0.5
        b = (points[(j + 1) % len(points)] + p) * 0.5
        for i in range(steps):
            t = i / steps
            result.append((1 - t) ** 2 * a + 2 * t * (1 - t) * p + t * t * b)
    return result


def shield(name, m, poly, layers):
    pts = outline(poly)
    center = sum(pts, Vector((0, 0))) / len(pts)
    return loft(
        name,
        m,
        [
            [(x, y, z) for x, z in [center + scale * (p - center) for p in pts]]
            for y, scale in layers
        ],
        rim,
    )


def hoop(r):
    return [
        (r * cos(a), 0, r * sin(a) + 11 * max(0, -sin(a)) ** 18)
        for a in (i * pi / 80 for i in range(160))
    ]


edge = mat("Titanyum", "acaeb1", 0.33, 0.66, 1, 0.08)
tube("Deri çember", gripmat, hoop(171), 18.9, rim, 18, True)
ring("Deri birleşim", ink, (0, 0, -160), 19, 0.68, rim).rotation_euler.z = pi / 2
tube("Çember dikişi", ink, [(x, -10, z) for x, y, z in hoop(155)], 0.86, rim, 6, True)
# Folded lower spoke: satin lip, deep graphite return, open centre.
u = [
    (-62, -44),
    (-41, -52),
    (-21, -138),
    (21, -138),
    (41, -52),
    (62, -44),
    (29, -164),
    (-29, -164),
]
shield("Alt kol", ink, u, [(21, 0.95), (16, 1.03), (-8, 1.02), (-11, 1)])
shield("Alt kol • saten", edge, u, [(-10, 1), (-12, 1), (-14, 0.98)])
shield(
    "Alt kol • iç",
    switch,
    [
        (-53, -51),
        (-43, -53),
        (-20, -136),
        (20, -136),
        (43, -53),
        (53, -51),
        (24, -155),
        (-24, -155),
    ],
    [(-12, 1), (-15, 1)],
)
# The airbag and horn are distinct mouldings with an undercut seam.
hub = [
    (-81, 53),
    (0, 60),
    (81, 53),
    (76, 14),
    (53, -68),
    (32, -78),
    (-32, -78),
    (-53, -68),
    (-76, 14),
]
horn = [(-57, 40), (0, 46), (57, 40), (53, 12), (34, -40), (-34, -40), (-53, 12)]
shield(
    "Göbek • deri",
    gripmat,
    hub,
    [
        (41, 0.72),
        (19, 0.98),
        (4, 1.02),
        (-28, 1),
        (-38, 0.96),
        (-43, 0.84),
        (-44, 0.58),
    ],
)
shield("Korna • fitil", pad, horn, [(-40, 1.04), (-45, 1.04), (-46, 1.01)])
shield(
    "Korna • deri",
    hide,
    horn,
    [(-45, 1), (-47, 0.98), (-49, 0.92), (-50, 0.75), (-50.4, 0.5)],
)
for s in [-1, 1]:
    poly = [
        (s * x, z)
        for x, z in [
            (44, 50),
            (99, 46),
            (132, 40),
            (156, 16),
            (164, 1),
            (146, -8),
            (52, -32),
        ]
    ]
    shield(
        "Kumanda taşıyıcı", ink, poly, [(32, 0.93), (20, 1.05), (-14, 1.02), (-18, 1)]
    )
    shield("Kumanda çevresi", edge, poly, [(-16, 1.02), (-19, 1.02), (-20, 1)])
    shield("Kumanda yüzeyi", switch, poly, [(-19, 0.965), (-21, 0.957), (-22, 0.92)])
    x = s * 109
    tube("Tekerlek • yuva", pad, [(x, -21, 12), (x, -24, 12)], 11, rim, 28)
    tube("Kaydırma", edge, [(x - 6, -23, 12), (x + 6, -23, 12)], 8.6, rim, 20)
    for k in range(-5, 6, 2):
        tube("Tırtıl", ink, [(x + k, -23, 12), (x + k + 0.8, -23, 12)], 8.8, rim, 12)
    for q in [-1, 1]:
        tube(
            "Ok",
            ivory,
            [
                (x + q * (17 + dx), -22.7, 12 + z)
                for dx, z in [(0, 1.6), (1.6, 0), (0, -1.6)]
            ],
            0.52,
            rim,
            5,
        )

    def icon(points, s=s):
        tube(
            "Kumanda simgesi",
            ivory,
            [(s * (132 + dx), -22.6, 22 + dz) for dx, dz in points],
            0.53,
            rim,
            5,
        )

    if s < 0:
        icon([(-1, 2), (-3, 2), (-5, 0), (-3, -2), (-1, -2), (-1, 2)])
        for k in [-2, 0, 2]:
            icon([(1, k), (4, k)])
        icon(
            [
                (-5, -17),
                (-3, -14),
                (0, -13),
                (3, -14),
                (5, -17),
                (3, -20),
                (0, -18),
                (-3, -20),
                (-5, -17),
            ]
        )
    else:
        icon([(-3, 0), (-2, -3), (0, -4), (2, -3), (3, 0)])
        icon([(-1, 0), (-1, 3), (1, 3), (1, 0), (0, -1), (-1, 0)])
        icon([(0, -4), (0, -6)])
        icon([(-3, -15), (2, -15), (2, -19), (-3, -19), (-3, -15)])
        icon([(2, -17), (5, -15), (5, -19), (2, -17)])
    tube(
        "Baskı çizgisi", ink, [(s * 128, -22.6, 13), (s * 145, -22.6, 11)], 0.84, rim, 6
    )
    tube(
        "Tutma desteği",
        gripmat,
        [(s * 154, 4, 26), (s * 156, 2, 48), (s * 149, 1, 74)],
        17,
        rim,
        12,
    )

# Five engraved letterforms on the horn pad, drawn without an external font.
for i, glyph in enumerate(
    [
        [[(-5, 5), (5, 5)], [(0, 5), (0, -5)]],
        [[(-5, 5), (5, 5)], [(-5, 0), (4, 0)], [(-5, -5), (5, -5)]],
        [[(5, 5), (-5, 5), (-5, 0), (5, 0), (5, -5), (-5, -5)]],
        [[(-5, 5), (-5, -5), (5, -5)]],
        [[(-5, -5), (-5, 1), (5, 1), (5, -5)], [(-5, 5), (5, 5)]],
    ]
):
    for path in glyph:
        tube(
            "TESLA",
            edge,
            [(x * 0.99 + 16 * (i - 2), -51.4, z + 19) for x, z in path],
            1.06,
            rim,
            6,
        )
# Seat trim panels share an edge grid so the centre insert follows the
# bolsters even at the shoulder and at the rolled front of the seat base.
perforated = mat("Perfore", "ece9df", 0.58, 0, 1, 0.035)
piping = mat("Biyeli dikiş", "ada99e", 0.67)


def cushion(name, rows, back):
    obj = loft(name, ivory, rows)
    # Material IDs remain stable after normal recalculation.
    obj.data.materials.append(perforated)
    obj.data.materials.append(ink)
    n = len(rows[0])
    for face in obj.data.polygons:
        indices = [v % n for v in face.vertices]
        section = min(v // n for v in face.vertices)
        if len(indices) > 4:
            continue
        if min(indices) >= 5 and max(indices) <= 13 and 1 <= section < len(rows) - 2:
            face.material_index = 1
        if back and min(indices) >= 20 and section < len(rows) - 3:
            face.material_index = 2
    for j in (5, 13):
        tube("İç dikiş", piping, [row[j] for row in rows[1:-1]], 1.12, n=5)
    for j in (2, 16):
        tube("Dış fitil", pearl, [row[j] for row in rows[1:-1]], 0.92, n=5)


def seat(x, d, z, width, scale, rear=False):
    # Each row describes height, half width, inner width, lumbar depth, wing projection.
    profile = [
        (0, 209, 142, 48, 35),
        (32, 235, 150, 45, 63),
        (101, 243, 147, 42, 82),
        (186, 238, 134, 48, 83),
        (281, 219, 128, 50, 59),
        (321, 216, 132, 47, 48),
        (325, 216, 132, 42, 46),
        (330, 216, 132, 46, 45),
        (414, 217, 149, 52, 31),
        (480, 217, 157, 54, 25),
        (515, 210, 147, 52, 21),
        (553, 189, 113, 48, 16),
        (587, 151, 75, 40, 10),
        (605, 111, 60, 27, 6),
        (609, 82, 49, 14, 2),
    ]
    middle = rear and not x
    rows = []
    for h, w, b, f, lift in profile:
        if rear:
            lift *= 0.41
            w = 233 if h < 520 else (229 if h < 580 else 220 if h < 604 else 200)
            b = w * 0.69
            if middle:
                # The folding armrest is flush with the narrower, flatter centre.
                w = 235 if h < 587 else 228 if h < 605 else 214
                f, lift, b = 36, 9, 171
        a = d - h * 0.237 * scale
        side = [
            (w, -25),
            (w - 2, f + lift * 0.43),
            (w - 24, f + lift * 0.91),
            (w - 46, f + lift),
            (b + 6, f + 12),
            (b, f - 4),
            (b - 7, f + 2),
            (0.69 * b, f + 5),
            (0.37 * b, f + 8),
        ]
        shape = (
            [(-u, v) for u, v in side]
            + [(0, f + 9)]
            + side[::-1]
            + [
                (w - 9, -63),
                (w - 34, -89),
                (w * 0.66, -108),
                (0, -124),
                (-w * 0.66, -108),
                (34 - w, -89),
                (9 - w, -63),
            ]
        )
        rows.append([(x + u * width, a + v * scale, z + h * scale) for u, v in shape])
    cushion("Sırtlık • omuz ve bel", rows, True)
    tube("Yatay panel • sırt", piping, rows[6][5:14], 1.22, n=5)
    # Multi-radius headrest, narrow at the top with an inset front pad.
    hh = 122 if middle else 168 if rear else 238
    for k in [-1, 1]:
        tube(
            "Başlık bağlantısı",
            chrome,
            [
                (x + k * 55 * width, d - 146 * scale, z + 568 * scale),
                (x + k * 55 * width, d - 146 * scale, z + 654 * scale),
            ],
            6,
            n=10,
        )
    head = []
    for h, w, depth, y in [
        (0, 63, 42, 3),
        (0.06, 92, 67, 3),
        (0.19, 105, 78, 2),
        (0.53, 103, 76, -4),
        (0.82, 91, 62, -9),
        (0.96, 71, 49, -17),
        (1, 38, 27, -22),
    ]:
        head.append(
            [
                (
                    x
                    + w
                    * (0.855 if middle else width)
                    * math.copysign(abs(cos(a)) ** 0.66, cos(a)),
                    d
                    + (-136 + y + depth * math.copysign(abs(sin(a)) ** 0.65, sin(a)))
                    * scale,
                    z + scale * (592 + h * hh),
                )
                for a in [i * pi / 16 for i in range(32)]
            ]
        )
    loft("Başlık • oval", ivory, head)
    for i in [3, 13]:
        tube("Başlık • dikiş", pearl, [row[i] for row in head], 1, n=5)
    rows = []
    for y, w, h, lift in [
        (-32, 182, -38, 17),
        (-4, 217, 8, 21),
        (66, 237, 18, 46),
        (119, 244, 20, 57),
        (218, 249, 18, 61),
        (234, 249, 17, 60),
        (239, 249, 14, 60),
        (244, 249, 17, 59),
        (359, 249, 27, 48),
        (414, 248, 34, 41),
        (454, 239, 36, 35),
        (479, 226, 30, 28),
        (500, 204, 6, 16),
        (510, 175, -31, 8),
    ]:
        if rear:
            lift *= 0.42
            w = min(w, 234)
            if middle:
                lift, h = 13, h + 8
        b = 0.618 * w
        side = [
            (w, -45),
            (w - 3, h + lift - 28),
            (w - 16, h + lift - 4),
            (w - 41, h + lift),
            (b + 8, h + 11),
            (b, h - 3),
            (b - 9, h + 1),
            (b * 0.7, h + 4),
            (b * 0.3, h + 3),
        ]
        shape = (
            [(-u, v) for u, v in side]
            + [(0, h + 3)]
            + side[::-1]
            + [
                (w - 6, -71),
                (w - 29, -92),
                (w * 0.67, -96),
                (0, -99),
                (-w * 0.67, -96),
                (-w + 29, -92),
                (-w + 6, -71),
            ]
        )
        rows.append([(x + u * width, d + y * scale, z + v) for u, v in shape])
    cushion("Minder • yan destekler", rows, False)
    tube("Yatay panel • minder", piping, rows[6][5:14], 1, n=5)


for s in [-1, 1]:
    x = 385 * s
    box("Kızak", ink, (x, -45, 459), (443, 471, 144), 45)
    seat(x, -220, 601, 0.975, 1)
    box("Kemer", pad, (x - s * 231, -93, 641), (32, 69, 94), 11, -0.21)
    box("Kilit", caliper, (x - s * 231, -85, 687), (21, 47, 11), 4, -0.21)
    box("Koltuk cebi", ink, (x, -403, 808), (323, 29, 211), 14, -0.24)
    box("Kol ayarı", chrome, (x + s * 222, -47, 466), (15, 81, 24), 7)
    # Straight outer belt between upper guide and floor mount.
    box("Ön kemer", ink, (s * 653, -312, 904), (7, 44, 861), 3, 0.04)
    box("Kemer • üst kılavuz", switch, (s * 651, -318, 1293), (29, 72, 49), 13)
    box("Kemer tokası", chrome, (s * 655, -323, 926), (11, 57, 44), 5)
box("Arka kapak • ışık yalıtımı", ink, (0, -2067, 1019), (1210, 89, 237), 41)
box("Arka bank • birleşik sırtlık", ivory, (0, -1175, 844), (1290, 131, 487), 46, 0.233)
box("Bagaj kapağı içi", ink, (0, -1794, 1050), (1280, 210, 254), 44)
box("Arka raf • üst", hide, (0, -1642, 1141), (1210, 658, 54), 24)
box("Arka bank • birleşik minder", ivory, (0, -840, 578), (1352, 418, 96), 31)
box("Arka bank • taban", ink, (0, -830, 461), (1353, 521, 164), 48)
# Centre armrest, hinge seam and pull tab.
for x in (-418, 0, 418):
    seat(x, -1058, 600, 1.055 if x else 0.722, 0.847, True)
box("Katlanır kol dayama", ivory, (0, -1070, 834), (268, 71, 373), 32, 0.233)
box("Açma halkası", pearl, (0, -1070, 1005), (73, 15, 13), 6, 0.233)


def belt(points):
    loft(
        "Arka kemer",
        ink,
        [
            [(x + u, y + v, z) for u, v in [(-21, -2), (21, -2), (21, 2), (-21, 2)]]
            for x, y, z in points
        ],
        smooth=False,
        bevel=1,
    )
    x, y, z = points[-1]
    box("Kemer • üst yuva", hide, (x, y, z), (57, 27, 21), 8, 0.24)


for side in [-1, 1]:
    belt(
        [
            (side * x, y, z)
            for x, y, z in [
                (524, -955, 607),
                (526, -967, 668),
                (535, -998, 793),
                (548, -1060, 1012),
                (553, -1081, 1083),
                (555, -1111, 1132),
                (555, -1187, 1149),
            ]
        ]
    )
belt(
    [
        (118, -976, 612),
        (120, -990, 682),
        (130, -1067, 965),
        (139, -1106, 1095),
        (142, -1128, 1118),
        (142, -1171, 1127),
    ]
)
for x in [-211, -144, 207]:
    box("Arka kilit", pad, (x, -949, 653), (48, 76, 39), 12)
    box("Arka kilit dili", caliper, (x, -941, 673), (34, 13, 5), 2)
box("Tünel", ink, (0, -42, 546), (279, 838, 274), 49)
box("Tünel • alüminyum", switch, (0, 44, 711), (270, 766, 56), 21)
box("Merkez kol dayama", gripmat, (0, -236, 767), (286, 369, 99), 46)
box("Arka ekran", pad, (0, -481, 649), (243, 21, 151), 10, -0.13)
box("Arka ekran • cam", smoke, (0, -493, 648), (225, 5, 128), 2, -0.13)
box("Arka üfleç", ink, (0, -479, 535), (198, 39, 47), 13)
for z in (526, 536, 546):
    box("Arka kanat", switch, (0, -500, z), (171, 15, 3), 1)
# Forward-tilted velour charging pad. Keep the silver reveal visible.
for name, finish, y, z, w, h in [
    ("Şarj ünitesi", hide, 423, 793, 284, 49),
    ("Alüminyum hat", chrome, 407, 814, 268, 13),
    ("Şarj pedi", gripmat, 401, 818, 259, 13),
]:
    box(
        name,
        finish,
        (0, y, z),
        (w, 220 - (284 - w) * 0.62, h),
        min(10, h * 0.46),
        0.589,
    )
box("Ayraç", ink, (0, 395, 826), (9, 194, 9), 4, 0.589)
box("Alt eşik", switch, (0, 305, 772), (275, 22, 33), 9, 0.589)
for s in (-1, 1):
    box("Konsol yan rayı", gripmat, (s * 132, 95, 723), (27, 454, 74), 13)
    tube(
        "Kolçağın çift dikişi",
        thread,
        [
            (s * 137, -386, 781),
            (s * 141, -342, 780),
            (s * 141, -114, 780),
            (s * 136, -88, 780),
        ],
        0.9,
    )
    tube("Bardak oyuğu", pad, [(s * 53, 41, 739), (s * 53, 41, 746)], 46, n=40)
    ring("Bardak çerçevesi", chrome, (s * 53, 41, 746), 47, 2.3, horizontal=True)
    ring("Bardak iç duvarı", ink, (s * 53, 41, 747), 41, 4, horizontal=True)
box("Sürgü • fırçalı metal", switch, (0, 204, 743), (235, 195, 11), 4)
box("Sürgü kulpu", chrome, (0, 120, 750), (231, 13, 7), 3)


# Render-only bump and dye layers. The exported car gets a filtered equivalent
# in the cockpit shader, so no external texture paths need to ship.
def grain(m, scale, contrast, strength, perforate=False):
    tree = m.node_tree

    def add(kind, x, y):
        node = tree.nodes.new("ShaderNode" + kind)
        node.location = (x, y)
        return node

    coords = add("TexCoord", -1200, 20)
    noise = add("TexNoise", -975, 0)
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = 2
    tree.links.new(coords.outputs["Object"], noise.inputs["Vector"])
    pat = noise.outputs["Fac"]
    if perforate:
        # A regular grid, mapped in the long direction of each panel.
        sep = add("SeparateXYZ", -940, 510)
        tree.links.new(coords.outputs["Object"], sep.inputs[0])

        def op(code, a, b=0):
            n = add("Math", -740, 420)
            n.operation = code
            tree.links.new(a, n.inputs[0])
            if isinstance(b, (int, float)):
                n.inputs[1].default_value = b
            else:
                tree.links.new(b, n.inputs[1])
            return n.outputs[0]

        u, v, w = sep.outputs
        pat = op(
            "ADD",
            op("COSINE", op("MULTIPLY", u, 1800)),
            op("COSINE", op("MULTIPLY", op("ADD", v, w), 1800)),
        )
    ramp = add("ValToRGB", -448, 260)
    lo, hi = ramp.color_ramp.elements
    lo.position = 0.095 if perforate else 0.27
    hi.position = 0.39 if perforate else 0.72
    base = m.diffuse_color[:3]
    lo.color = [v * (1 - contrast) for v in base] + [1]
    hi.color = [v * (1 + contrast * 0.27) for v in base] + [1]
    if perforate:
        # Only the centres of the stamped holes darken the material.
        pat = op("ADD", pat, 2.0)
    tree.links.new(pat, ramp.inputs[0])
    bump = add("Bump", -255, -110)
    bump.inputs["Distance"].default_value = 0.00031
    bump.inputs["Strength"].default_value = strength
    tree.links.new(ramp.outputs[0], bump.inputs["Height"])
    shader = tree.nodes.get("Principled BSDF")
    tree.links.new(ramp.outputs[0], shader.inputs["Base Color"])
    tree.links.new(bump.outputs[0], shader.inputs["Normal"])


for m in (hide, gripmat, ink, ivory):
    grain(m, 760, 0.15, 0.14)
grain(weave, 1420, 0.37, 0.22)
grain(perforated, 480, 0.82, 0.26, True)


# Studio cameras and lights are kept in the editable file only.
def camera(name, where, aim, lens):
    o = put(name, bpy.data.cameras.new(name))
    o.location = where
    o.rotation_euler = (Vector(aim) - o.location).to_track_quat("-Z", "Y").to_euler()
    o.data.lens = lens
    o.data.clip_start = 0.026
    return o


camera("Dış • ön", (-4.7, 6.1, 2.4), (0, 0, 0.76), 52)
camera("Sürücü", (-0.385, -0.125, 1.305), (-0.385, 0.875, 1.154), 16)
camera("Ön koltuklar", (0.005, 0.456, 1.244), (0.365, -0.26, 1.039), 17)
camera("Arka sıra", (0, -0.498, 1.206), (0, -1.08, 0.941), 13)
scene.camera = camera("Kabin", (-0.008, -0.399, 1.414), (-0.018, 0.556, 0.96), 18)
for pos, power, size in [
    ((-4, 3, 5), 650, 4),
    ((3, -1, 5), 550, 3),
    ((0, -0.05, 1.48), 3, 0.5),
]:
    lamp = put("Yumuşak ışık", bpy.data.lights.new("Panel", "AREA"))
    lamp.location = pos
    lamp.data.energy = power
    lamp.data.size = size
    lamp.rotation_euler = (
        (Vector((0, 0.4, 0.96)) - lamp.location).to_track_quat("-Z", "Y").to_euler()
    )
scene.render.engine = "CYCLES"
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.resolution_x = 1600
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.world.color = (0.52, 0.61, 0.72)
scene.world.use_nodes = True
scene.world.node_tree.nodes.get("Background").inputs["Color"].default_value = (
    0.7,
    0.79,
    0.92,
    1,
)
for material in [glass, lens]:
    nt = material.node_tree
    clear = nt.nodes.new("ShaderNodeBsdfTransparent")
    clear.inputs[0].default_value = (0.84, 0.91, 0.98, 1)
    nt.links.new(clear.outputs[0], nt.nodes.get("Material Output").inputs["Surface"])

scene.view_settings.view_transform = "AgX"
bpy.ops.object.select_all(action="DESELECT")
for area in bpy.context.screen.areas if bpy.context.screen else []:
    if area.type == "VIEW_3D":
        space = area.spaces.active
        space.overlay.show_overlays = False
        space.shading.color_type = "TEXTURE"
        space.shading.show_object_outline = False
        space.shading.show_cavity = True
        space.region_3d.view_perspective = "CAMERA"
        space.region_3d.view_camera_zoom = 5
bpy.data.orphans_purge(do_recursive=True)

bpy.ops.wm.save_as_mainfile(
    filepath=str(root / "art/juniper/Juniper.blend"), compress=True
)
print("Juniper", len(scene.objects))
