"""Original W205 cabin for the outside views. +Y forward, +Z up.

Design reference, Mercedes-Benz C-Class 2014 international brochure,
pp. 14–15 and 39–45. Positions are approximations in mm, not OEM CAD.
https://autocatalogarchive.com/wp-content/uploads/2017/08/Mercedes-Clase-C-2014-INT.pdf
"""

from math import copysign, cos, sin, tau
import bpy
from mathutils import Vector

X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


def _finish(label, rgb, rough=0.53, metal=0):
    name = "W205_Cabin_" + label if label != "brake" else label
    if bpy.data.materials.get(name):
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = (*rgb, 1)
    m.metallic, m.roughness = metal, rough
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = m.diffuse_color
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    return m


def _power(x, e):
    return copysign(abs(x) ** e, x)


class _Cabin:
    """Batch by material so the complete cabin uses a handful of draws."""

    def __init__(self):
        self.parts = {}
        self.leather = _finish("Anthracite", (0.028, 0.029, 0.032), 0.45)
        self.pads = _finish("Graphite", (0.041, 0.042, 0.044), 0.57)
        self.dark = _finish("Charcoal", (0.009, 0.010, 0.012), 0.63)
        self.lacquer = _finish("Piano", (0.007, 0.009, 0.014), 0.18, 0.22)
        self.trim = _finish("Satin", (0.39, 0.397, 0.41), 0.28, 0.70)
        self.thread = _finish("Piping", (0.114, 0.117, 0.123), 0.67)

    def join(self, mat, rings, loop=False, smooth=True):
        verts, faces, shading = self.parts.setdefault(mat, ([], [], []))
        n = len(rings[0])
        first = len(verts)
        for ring in rings:
            verts.extend(tuple(v * 0.001) for v in ring)
        last = len(verts) - n
        for a in range(first, last + (n if loop else 0), n):
            b = first if a == last else a + n
            for i in range(n):
                j = (i + 1) % n
                faces.append((a + i, a + j, b + j, b + i))
                shading.append(smooth)
        if not loop:
            faces.extend([tuple(reversed(range(first, first + n))), tuple(range(last, last + n))])
            shading.extend([False, False])

    def loft(self, mat, sections, n=12, e=0.45, v=Y, smooth=True):
        """Superelliptic ring sections, ordered along X cross v."""
        xy = [(_power(cos(i * tau / n), e), _power(sin(i * tau / n), e)) for i in range(n)]
        self.join(
            mat,
            [[Vector(c) + X * (x * w) + v * (y * h) for x, y in xy] for c, w, h in sections],
            smooth=smooth,
        )

    def pad(self, mat, c, w, h, d, e=0.4, n=12, v=Y, bevel=0.12):
        """Rounded cushion with half-dimensions w, h, d."""
        axis = X.cross(v)
        self.loft(
            mat,
            [
                (Vector(c) + axis * (d * z), w * s, h * s)
                for z, s in ((-1, 1 - bevel), (-0.60, 1), (0.60, 1), (1, 1 - bevel))
            ],
            n,
            e,
            v,
        )

    def bar(self, mat, a, b, r, n=6):
        axis = (Vector(b) - Vector(a)).normalized()
        u = axis.cross(Z if abs(axis.z) < 0.9 else X).normalized()
        v = axis.cross(u)
        self.join(
            mat,
            [
                [Vector(p) + (u * cos(i * tau / n) + v * sin(i * tau / n)) * r for i in range(n)]
                for p in (a, b)
            ],
        )

    def ring(self, mat, c, r, t, v, n=20, sides=5):
        normal = X.cross(v)
        rings = []
        for i in range(n):
            radial = X * cos(i * tau / n) + v * sin(i * tau / n)
            rings.append(
                [
                    Vector(c) + radial * (r + t * cos(j * tau / sides)) + normal * (t * sin(j * tau / sides))
                    for j in range(sides)
                ]
            )
        self.join(mat, rings, loop=True)

    def finish(self):
        result = []
        for mat, (verts, faces, shading) in self.parts.items():
            name = "W205 Interior " + mat.name.removeprefix("W205_Cabin_")
            mesh = bpy.data.meshes.new(name)
            mesh.from_pydata(verts, [], faces)
            mesh.materials.append(mat)
            mesh.polygons.foreach_set("use_smooth", shading)
            mesh.update()
            obj = bpy.data.objects.new(name, mesh)
            bpy.context.collection.objects.link(obj)
            result.append(obj)
        return result


def _headrest(b, x, y, z, w, h):
    for s in (-1, 1):
        b.bar(b.trim, (x + s * 46, y + 17, z - h - 62), (x + s * 46, y, z - h + 23), 6)
    b.loft(
        b.leather,
        [
            ((x, y + dy, z + h * dz), w * scale, depth)
            for dy, dz, scale, depth in (
                (8, -1, 0.77, 39),
                (7, -0.87, 0.97, 57),
                (0, -0.49, 1, 64),
                (-6, 0.56, 0.99, 61),
                (-5, 0.88, 0.90, 50),
                (-6, 1, 0.71, 33),
            )
        ],
        n=16,
        e=0.56,
    )
    # Soft piping follows both sides of the upholstered face.
    for s in (-1, 1):
        path = [
            (x + s * w * f, y + dy, z + h * dz)
            for f, dy, dz in ((0.69, 56, -0.83), (0.75, 61, -0.47), (0.75, 46, 0.56), (0.69, 35, 0.87))
        ]
        for a, c in zip(path, path[1:]):
            b.bar(b.thread, a, c, 1.5, 4)


def _seats(b):
    b.pad(b.dark, (0, -1100, 418), 701, 254, 70)
    b.pad(b.leather, (0, -1024, 489), 685, 219, 59)
    b.loft(
        b.leather,
        [
            ((0, y, z), w, d)
            for y, z, w, d in (
                (-1200, 462, 665, 85),
                (-1220, 602, 704, 101),
                (-1348, 938, 657, 91),
                (-1388, 1000, 604, 75),
                (-1400, 1017, 548, 45),
            )
        ],
    )
    b.loft(
        b.pads, [((0, y, z), 138, 35) for y, z in ((-1100, 558), (-1108, 593), (-1248, 944), (-1268, 968))]
    )
    _headrest(b, 0, -1422, 1060, 96, 54)
    for s in (-1, 1):
        x = s * 365
        b.pad(b.dark, (x, -72, 362), 215, 234, 95)
        b.pad(b.leather, (x, -60, 462), 246, 267, 69, n=16)
        b.pad(b.pads, (x, -47, 506), 144, 237, 31)
        for t in (-1, 1):
            b.pad(b.leather, (x + t * 183, -56, 501), 57, 242, 67, e=0.77)
        # The shell rolls in at the waist, widens at the shoulders, then tapers.
        b.loft(
            b.leather,
            [
                ((x, y, z), w, d)
                for y, z, w, d in (
                    (-268, 444, 229, 96),
                    (-276, 595, 248, 93),
                    (-327, 762, 217, 67),
                    (-402, 963, 228, 70),
                    (-429, 1021, 208, 68),
                    (-454, 1067, 152, 59),
                    (-462, 1083, 101, 43),
                )
            ],
            n=20,
            e=0.48,
        )
        _headrest(b, x, -465, 1180, 116, 84)
        for t in (-1, 1):
            b.loft(
                b.leather,
                [
                    ((x + t * dx, y, z), w, d)
                    for dx, y, z, w, d in (
                        (172, -194, 503, 53, 72),
                        (183, -187, 603, 64, 98),
                        (170, -234, 744, 53, 93),
                        (166, -314, 919, 54, 72),
                        (163, -363, 999, 49, 46),
                        (131, -403, 1058, 32, 26),
                    )
                ],
                e=0.79,
            )
        for front in (True, False):
            # Pleated panels on the faces of the front and rear backrests.
            def face(z):
                return -165 - (z - 551) * 0.413 if front else -1129 - (z - 551) * 0.394

            width = 138 if front else 166
            for j in range(5):
                z0 = 541 + j * 83
                b.loft(
                    b.pads,
                    [
                        ((x, face(z0 + dz) + d, z0 + dz), width * f, 31)
                        for dz, d, f in ((0, 0, 0.91), (10, 7, 1), (73, 7, 1), (83, 0, 0.91))
                    ],
                    e=0.38,
                )
        _headrest(b, x, -1418, 1081, 110, 75)
        b.pad(b.pads, (x, -1008, 532), 154, 208, 30)
        # Rear outer shoulder belts, dark webbing inset into the bolsters.
        b.loft(
            b.dark,
            [
                ((s * a, y, z), 21, 5)
                for a, y, z in (
                    (578, -1116, 548),
                    (569, -1207, 795),
                    (556, -1297, 979),
                    (554, -1325, 1009),
                    (553, -1390, 1018),
                )
            ],
            n=8,
            e=0.25,
            smooth=False,
        )


def _dashboard(b):
    b.loft(
        b.leather,
        [
            ((0, y, z), w, d)
            for y, z, w, d in (
                (614, 621, 656, 157),
                (589, 717, 723, 208),
                (583, 848, 746, 229),
                (595, 929, 739, 229),
                (618, 957, 714, 211),
                (623, 969, 623, 170),
            )
        ],
        n=24,
        e=0.29,
    )
    for x, span in ((-569, 31), (-146, 46), (350, 249)):
        b.pad(b.trim, (x, 351, 861), span, 25, 23, e=0.29, n=16, v=Z, bevel=0.035)
    # The centre tunnel sweeps continuously up into the stack.
    stack = [
        (278, -28, 437, 114),
        (533, -33, 432, 113),
        (604, -36, 413, 111),
        (650, 115, 247, 122),
        (691, 223, 140, 129),
        (775, 318, 50, 144),
        (815, 338, 65, 145),
        (871, 369, 56, 142),
        (906, 393, 44, 123),
    ]
    b.loft(b.lacquer, [((0, y, z), w, d) for z, y, d, w in stack], n=16, e=0.26)
    b.pad(b.leather, (0, -272, 628), 111, 189, 52)
    b.pad(b.trim, (0, -7, 656), 44, 69, 9)
    b.pad(b.lacquer, (0, -9, 673), 38, 61, 14)
    for s in (-1, 1):
        rail = [(s * (w - 7), y - 0.91 * d, z) for z, y, d, w in stack[2:]]
        for a, c in zip(rail, rail[1:]):
            b.bar(b.trim, a, c, 3, 5)
    stack_up = Vector((0, 0.91, 0.404)).normalized()
    for z, y in ((719, 130), (751, 200)):
        b.pad(b.dark, (0, y, z), 108, 18, 13, n=12, v=stack_up)
        for x in (-75, -25, 25, 75):
            b.pad(b.trim, (x, y - 5, z + 13), 23, 6, 4, n=8, v=stack_up)
    for s in (-1, 1):
        for j in range(3):
            b.pad(b.dark, (s * 253, 696 + j * 12, 968), 196, 4, 2, n=8)
        b.pad(b.dark, (s * 550, 575, 967), 64, 44, 3, n=12, e=0.93)
    for x in (-640, -92, 0, 92, 640):
        centre = abs(x) < 150
        y, z = (257, 831) if centre else (327, 844)
        b.bar(b.dark, (x, y, z), (x, y + 77, z), 44, 20)
        b.ring(b.trim, (x, y, z), 39, 4, Z)
        for dz in (-13, 0, 13):
            b.bar(b.trim if dz == 0 else b.leather, (x - 35, y - 2, z + dz), (x + 35, y - 2, z + dz), 2, 4)
        b.bar(b.trim, (x, y, z), (x, y - 7, z), 7, 8)
    # Tablet raised above dashboard and rear view mirror.
    up = Vector((0, 0.12, 1)).normalized()
    b.pad(b.dark, (0, 355, 971), 112, 70, 14, e=0.26, n=16, v=up)
    b.pad(b.lacquer, (0, 339, 973), 102, 60, 3, e=0.23, n=16, v=up)
    b.bar(b.dark, (0, 264, 1241), (0, 262, 1308), 16, 8)
    b.pad(b.dark, (0, 246, 1241), 123, 36, 23, e=0.49, n=16, v=Z)
    b.pad(b.lacquer, (0, 223, 1241), 113, 30, 3, e=0.46, n=16, v=Z)


def _steering(b):
    x = -365
    b.loft(
        b.dark,
        [
            ((x, y, z), w, d)
            for y, z, w, d in (
                (467, 905, 181, 148),
                (471, 956, 197, 156),
                (469, 984, 159, 139),
                (455, 1002, 97, 108),
                (435, 1009, 46, 58),
            )
        ],
        n=20,
        e=0.79,
    )
    up = Vector((0, 0.29, 1)).normalized()
    for dx in (-79, 79):
        pos = Vector((x + dx, 303, 908))
        b.bar(b.lacquer, pos, pos + Y * 96, 69, 24)
        b.ring(b.trim, pos, 65, 2.4, Z)
        b.bar(b.thread, pos - Y * 2, pos - Y * 2 - X * 40 - Z * 28, 2, 4)
        for j in range(11):
            tick = X * sin((j - 5) * 0.48) + Z * cos((j - 5) * 0.48)
            b.bar(b.thread, pos - Y + tick * 54, pos - Y + tick * 61, 1.5, 4)
    centre = Vector((x, 157, 846))
    toward = X.cross(up)
    b.bar(b.dark, centre, (x, 419, 766), 45, 12)
    b.ring(b.leather, centre, 167, 18, up, 40, 8)
    for radial in (X, -X, -up):
        p = centre + radial * 146
        b.bar(b.leather, centre, p, 25, 9)
        b.bar(b.trim, centre + toward * 24, p + toward * 24, 10, 7)
        if radial != -up:
            b.pad(b.dark, centre + radial * 111 + toward * 32, 26, 15, 5, v=up)
    b.pad(b.leather, centre + toward * 16, 82, 72, 37, e=0.89, n=20, v=up)
    logo = centre + toward * 54
    b.ring(b.trim, logo, 27, 2, up, 20, 4)
    for j in range(3):
        b.bar(b.trim, logo, logo + (X * sin(j * tau / 3) + up * cos(j * tau / 3)) * 27, 2.4, 4)


def build_interior():
    b = _Cabin()
    _seats(b)
    _dashboard(b)
    _steering(b)
    b.pad(b.dark, (0, -1628, 1018), 663, 259, 31, n=20)
    b.loft(
        b.dark,
        [
            ((0, y, z), w, d)
            for y, z, w, d in ((-1729, 1082, 227, 122), (-1735, 1115, 215, 108), (-1720, 1126, 185, 94))
        ],
    )
    lamp = _finish("brake", (0.29, 0.003, 0.001), 0.27)
    b.pad(lamp, (0, -1846, 1110), 170, 8, 6, n=16, e=0.25, v=Z)
    return b.finish()
