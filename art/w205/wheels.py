"""C-Class W205 five twin spoke alloy and 225/50 R17.

Build one left wheel in Blender. The axle is X, outward is -X and Z is up.
The centre conventions are identical for the independent brake caliper.
Dimensions below are in mm, converted exactly once at the mesh boundary.

References
https://www.autocar.co.th/2016-mercedes-benz-c200-w205-2-0-sedan/
https://xr793.com/wp-content/uploads/2023/10/2014-Mercedes-Benz-C-Class-accessories-AUS.pdf#page=19
"""

import itertools
from math import cos, pi, radians, sin, tau

import bpy


def _point(radius, depth, angle, tangent=0):
    return (
        -depth,
        -radius * sin(angle) - tangent * cos(angle),
        radius * cos(angle) - tangent * sin(angle),
    )


def _finish(label, color, metallic, roughness):
    m = bpy.data.materials.new("W205_" + label)
    m.use_nodes = True
    m.diffuse_color = (*color, 1)
    m.metallic = metallic
    m.roughness = roughness
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = m.diffuse_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return m


class _Part:
    def __init__(self):
        self.vertices, self.faces, self.finishes = [], [], []

    def add(self, p):
        idx = len(self.vertices)
        self.vertices.append(tuple(x / 1000 for x in p))
        return idx

    def face(self, material, *points, smooth=True):
        self.faces.append(points)
        self.finishes.append((material, smooth))

    def lathe(self, material, section, count=72, offset=(0, 0, 0), smooth=True):
        """Section from inner face radially out, then around the back."""
        first = last = None
        for j, (r, d) in enumerate(section):
            if j and section[0] == (r, d):
                row = first
            elif r == 0:
                row = [self.add((-d, offset[1], offset[2]))] * count
            else:
                row = [
                    self.add((-d, offset[1] - r * sin(tau * i / count), offset[2] + r * cos(tau * i / count)))
                    for i in range(count)
                ]
            if last is not None:
                for i in range(count):
                    f = tuple(dict.fromkeys([last[i - 1], last[i], row[i], row[i - 1]]))
                    self.face(material, *f, smooth=smooth)
            else:
                first = row
            last = row

    def emit(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mats = list(dict.fromkeys(m for m, _ in self.finishes))
        for m in mats:
            mesh.materials.append(m)
        for f, (m, smooth) in zip(mesh.polygons, self.finishes):
            f.material_index = mats.index(m)
            f.use_smooth = smooth
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)


def _tyre(part, rubber, dark, raised):
    # Crown and shoulders, continuous bead. Recessed rain channels with
    # real walls give occlusion at grazing angles, including in silhouette.
    flank = [
        (217, 90),
        (225, 100),
        (231, 105),
        (242, 109),
        (255, 110.9),
        (270, 111.3),
        (287, 110.4),
        (302, 109),
        (314, 105),
        (322, 99),
        (326, 92),
    ]
    furrows = [
        (328, 82),
        (329, 63),
        (325, 62),
        (324, 56),
        (328.55, 55),
        (329.3, 23),
        (325, 22),
        (325, 16),
        (330, 15),
    ]
    section = flank + furrows
    section += [(r, -d) for r, d in section[::-1]]
    section.append(section[0])
    part.lathe(rubber, section, 84)
    # Very fine shoulder mould grooves lie on the tread surface. Keep them
    # short so the grazing-angle view stays stable on a distant car.
    for side in (-1, 1):
        for i in range(59):
            phase = tau * (i + 0.027 * sin(i * 4.5)) / 59 + 0.041 * side
            row = None
            for radius, x, drift in [
                (329.7, 64, 0),
                (329.1, 76, 0.016),
                (328.1, 88, 0.024),
                (325, 97, 0.029),
                (321, 101, 0.033),
            ]:
                pair = [part.add(_point(radius, side * x, phase + drift + q * 0.004)) for q in (-1, 1)]
                if row is not None:
                    f = row + pair[::-1]
                    part.face(dark, *(f if side < 0 else f[::-1]))
                row = pair
            # Sipes bridge the middle tread at a shallower angle.
            face = [
                part.add(_point(r, side * x, phase + a))
                for r, x, a in [
                    (329.25, 54, 0.008),
                    (329.25, 54, 0.016),
                    (330, 28, 0.042),
                    (330, 28, 0.037),
                ]
            ]
            part.face(dark, *(face if side > 0 else face[::-1]))
    # Circumferential ridges at bead and shoulder.
    for r, d in [(239, 108.2), (242, 109), (290, 110.6), (306, 107.7)]:
        part.lathe(raised, [(r - 1, d - 0.5), (r, d + 0.55), (r + 1, d - 0.6)])
    # Compact moulded sidewall marks, a hand-drawn stroke font. No
    # manufacturer is claimed. The two strings match the casing size.
    letters = {
        "0": "10 40 51 57 48 18 07 01 10",
        "1": "07 28 20 40",
        "2": "06 18 48 57 55 00 50",
        "5": "58 08 04 44 53 51 40 10 01",
        "7": "08 58 10",
        "R": "00 08 48 57 55 44 04/24 50",
        "T": "08 58/28 20",
        "A": "00 28 38 50/13 43",
        "D": "00 08 38 56 52 30 00",
        "I": "28 20",
        "L": "08 00 50",
        "E": "58 08 00 50/04 44",
        "B": "00 08 48 57 55 44 04/44 53 51 40 00",
        "U": "08 01 10 40 51 58",
        "S": "57 48 18 07 05 14 44 53 51 40 10 01",
        "/": "00 58",
    }
    for center, word in [(pi / 2, "225/50 R17"), (-pi / 2, "RADIAL  TUBELESS")]:
        for k, c in enumerate(word):
            if c == " ":
                continue
            a = center + (k - (len(word) - 1) / 2) * 0.068
            for path in letters[c].split("/"):
                pts = [(int(v[0]) * 2.1 - 5, int(v[1]) * 2.6 + 257) for v in path.split()]
                for (x, r), (u, h) in itertools.pairwise(pts):
                    dx, dy = u - x, h - r
                    factor = 1.13 / (dx * dx + dy * dy) ** 0.5
                    nx, ny = -dy * factor, dx * factor

                    def corner(t, z, a=a):
                        return part.add(_point(z, 112 - 0.00065 * (z - 269) ** 2, a + t / 268))

                    part.face(
                        raised,
                        corner(x - nx, r - ny),
                        corner(u - nx, h - ny),
                        corner(u + nx, h + ny),
                        corner(x + nx, r + ny),
                        smooth=False,
                    )
    for center in (0, pi):
        for j in range(-13, 14):
            a = center + j * 0.025
            part.face(
                raised,
                *(
                    part.add(_point(r, 111.98, t))
                    for r, t in [(259, a), (259, a + 0.006), (277, a + 0.024), (277, a + 0.018)]
                ),
            )


def _alloy(part, alloy, polished, graphite, dark):
    # Rolled barrel and a machined lip.
    part.lathe(graphite, [(202, -96), (202, 71), (206, 87), (214, 89), (215, 72), (215, -96), (202, -96)], 60)
    part.lathe(
        alloy,
        [
            (204, 72),
            (205, 89),
            (211, 98),
            (218, 102),
            (225, 103),
            (228, 102),
            (228, 95),
            (217, 87),
            (212, 72),
            (204, 72),
        ],
    )
    part.lathe(polished, [(222, 103), (226, 103.4), (228, 102), (228.4, 99.5)])
    part.lathe(
        alloy,
        [(32, 81), (36, 84), (47, 83.5), (59, 82), (69, 79), (70, 70), (54, 58), (31, 59), (32, 81)],
        60,
    )
    # Profile estimated from photographs. The slim root joins a flared, swept tip.
    # Radius, separation from the spoke pair bisector (degrees), finished half-width,
    # outer depth and torsion of the polished face.
    rails = [
        (41, 5.4, 4.6, 84, 0),
        (46, 6, 6.7, 86, 0.2),
        (53, 9.1, 8.1, 87, 0.4),
        (66, 13, 8.2, 89, 1.1),
        (87, 16.2, 9.1, 96, 1.8),
        (113, 18.7, 10.8, 101.7, 2.1),
        (141, 20.1, 13.4, 105, 2.5),
        (158, 20.3, 14.3, 106, 2.7),
        (171, 19.9, 15, 106, 2.8),
        (182, 19, 15, 105.4, 2.6),
        (194, 17.6, 15.6, 104, 2.2),
        (205, 16.4, 17.2, 103, 1.8),
        (212, 16, 18.5, 101.6, 1.2),
        (217, 15.8, 21, 101, 0.5),
        (222, 15.6, 26, 100, 0.4),
    ]
    for i in range(5):
        axis = tau * i / 5 + radians(-10)
        for side in (-1, 1):
            last = None
            for r, a, w, d, twist in rails:
                ring = []
                for f, z in [
                    (-1.06, -21),
                    (-1.10, -8),
                    (-1, -2.9),
                    (-0.9, -0.55),
                    (-0.7, 0.08),
                    (0.1, 0.63),
                    (0.76, -0.05),
                    (0.92, -0.85),
                    (1, -3),
                    (1.13, -10),
                    (1.26, -24),
                    (0.85, -30),
                    (-0.86, -30),
                ]:
                    ring.append(
                        part.add(_point(r, d + z + twist * f * side, axis + side * radians(a), w * f * 1.025))
                    )
                if last is not None:
                    for k in range(len(ring)):
                        mat = graphite if k in (0, 1, 10, 11, 12) else polished if k in (3, 8) else alloy
                        part.face(mat, last[k - 1], last[k], ring[k], ring[k - 1])
                else:
                    part.face(graphite, *ring[::-1], smooth=False)
                last = ring
            part.face(graphite, *last, smooth=False)
        # Dark lug sockets alternate with small recesses in the spoke roots.
        center = _point(56.5, 0, axis + pi / 5)
        cap = _point(62, 0, axis)
        part.lathe(alloy, [(0, 88), (9.7, 87.7), (10.5, 85), (10, 81)], 12, cap)
        part.lathe(dark, [(0, 88.7), (5.3, 88.3), (5.8, 86)], 10, cap)
        # Scalloped shoulders on the rim between adjacent spoke pairs.
        low = None
        for j in range(11):
            f = j / 5 - 1
            a = axis + pi / 5 + f * 0.31
            bend = f**4
            row = [
                part.add(_point(r, d, a))
                for r, d in [
                    (172 + 22 * bend, 21),
                    (172 + 21 * bend, 48),
                    (185 + 13 * bend, 68),
                    (201 + 8 * bend, 88),
                    (212 + 5 * bend, 99.5),
                    (220, 101.5),
                ]
            ]
            if low:
                for k in range(1, len(row)):
                    part.face(alloy, low[k - 1], row[k - 1], row[k], low[k])
            low = row
        part.lathe(polished, [(12.4, 84), (13.6, 85.5), (15, 85), (16.5, 80)], 16, center)
        part.lathe(dark, [(0, 85.5), (12.4, 85.5), (13.5, 84.9), (14.3, 82)], 16, center)
        part.lathe(graphite, [(0, 86.5), (7.7, 86.5), (9.3, 86.1), (9.3, 85.2)], 6, center, smooth=False)
    # Three-pointed centre cap, segmented triangular planes on a dark enamel field.
    part.lathe(graphite, [(0, 91), (20, 91), (34, 90), (36, 89), (36, 81)], 48)
    part.lathe(polished, [(31, 90), (31.7, 91.6), (33, 91.9), (34.8, 91.2), (35.6, 89)], 48)
    part.lathe(polished, [(28, 90.2), (28.5, 90.9), (29, 90.2)], 48)
    for i in range(3):
        a = i * tau / 3
        q = part.add(_point(0, 96, 0))
        tip = part.add(_point(32.6, 91.5, a))
        for sign in (-1, 1):
            p = part.add(_point(5.7, 91.6, a + sign * pi / 3))
            f = [q, p, tip]
            part.face(polished, *(f if sign > 0 else f[::-1]), smooth=False)
    # Recessed valve seat and short rubber stem.
    center = _point(191, 0, pi + radians(-10))
    part.lathe(
        dark,
        [(0, 106), (4.1, 106), (4.5, 105), (5, 88), (7, 86), (7, 84), (9, 83.3), (9, 61)],
        12,
        center,
    )


def _brakes(part, caliper, rotor, graphite, dark, cast):
    part.lathe(graphite, [(0, 54), (68, 54), (75, 43), (76, 34), (100, 33), (100, 22), (68, 19), (0, 18)], 48)
    part.lathe(
        rotor,
        [(80, 26), (84, 34), (96, 35), (150, 35), (152, 34), (153, 32), (153, 27), (92, 27), (80, 26)],
        64,
    )
    part.lathe(graphite, [(151, 26), (152, 25), (152, 13), (151, 12)], 48)
    part.lathe(rotor, [(80, 12), (153, 12), (153, 6), (150, 4), (80, 4), (80, 12)], 40)
    for r in (94, 112, 134, 149):
        part.lathe(graphite, [(r, 35.25), (r + 0.52, 35.25)], 48)
    # Cast sliding caliper straddles the disc. It steers but does not spin.
    axis = -pi * 0.47
    prev = None
    for j in range(13):
        t = j / 6 - 1
        a = axis + t * 0.50
        trim = t**6
        ring = [
            caliper.add(_point(r, d, a))
            for r, d in [
                (110 + 18 * trim, 39),
                (115 + 15 * trim, 46),
                (123 + 12 * trim, 52),
                (147 - 3 * trim, 51),
                (160 - 4 * trim, 48),
                (166 - 5 * trim, 43),
                (166 - 5 * trim, -7),
                (155, -13),
                (117 + 18 * trim, -14),
                (117 + 15 * trim, 2),
                (155, 3),
                (156, 37),
            ]
        ]
        if prev is None:
            caliper.face(cast, *ring, smooth=False)
        else:
            for k in range(len(ring)):
                caliper.face(cast, prev[k - 1], ring[k - 1], ring[k], prev[k])
        prev = ring
    caliper.face(cast, *prev[::-1], smooth=False)
    for a in (axis - 0.32, axis + 0.32):
        caliper.lathe(graphite, [(0, 54), (6, 54), (7, 52), (7, 49)], 8, _point(141, 0, a), smooth=False)


def build_wheel():
    """Link two meshes centred on the axle, ready to steer and spin."""
    rubber = _finish("Rubber", (0.013, 0.013, 0.014), 0, 0.72)
    raised = _finish("RubberMould", (0.037, 0.036, 0.035), 0, 0.56)
    dark = _finish("Recess", (0.003, 0.003, 0.004), 0, 0.8)
    alloy = _finish("Alloy", (0.74, 0.76, 0.79), 0.61, 0.213)
    polished = _finish("CutMetal", (0.79, 0.81, 0.83), 0.94, 0.15)
    graphite = _finish("Graphite", (0.027, 0.028, 0.032), 0.59, 0.38)
    rotor = _finish("Rotor", (0.35, 0.32, 0.29), 0.69, 0.38)
    cast = _finish("Caliper", (0.205, 0.184, 0.162), 0.48, 0.57)
    wheel, caliper = _Part(), _Part()
    _tyre(wheel, rubber, dark, raised)
    _alloy(wheel, alloy, polished, graphite, dark)
    _brakes(wheel, caliper, rotor, graphite, dark, cast)
    wheel.emit("wheel_17")
    caliper.emit("caliper_17")
