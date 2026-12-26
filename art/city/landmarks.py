"""Yalı's two photographed frontages. Run from the repo root, see visual-references.md."""

import math
from collections import defaultdict
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / ".local" / "landmarks"
OUT.mkdir(parents=True, exist_ok=True)
rng = Random(101)
pi = math.pi
white, plaster, stone, bronze, dark = 0xF4F0E6, 0xE8DFD2, 0xADA29A, 0x7C7066, 0x292A2E
aluminium, oak, charcoal, navy = 0xBABBB8, 0x825742, 0x393638, 0x253847
# Batches keep dissimilar surface responses separate, with per-corner linear colour.
finishes = {
    "Stucco": (0.84, 0),
    "Metal": (0.32, 0.65),
    "Window": (0.14, 0.33),
    "Shopfront": (0.1, 0.21),
    "RailGlass": (0.14, 0.28),
    "Warm": (0.38, 0.05),
    "Neon": (0.27, 0.18),
    "Foliage": (0.88, 0),
    "Stone": (0.52, 0.06),
}


def linear(color):
    return Vector(
        [
            ((v / 255 + 0.055) / 1.055) ** 2.4
            for v in (color >> 16, color >> 8 & 255, color & 255)
        ]
    )


# Local x runs to the right of a viewer on the street. d increases towards the viewer.
def point(x, d, z):
    return (x * co + d * si, x * si - d * co, z)


def face(coords, color, mat):
    verts, faces, colors = batches[mat]
    n = len(verts)
    verts.extend(coords)
    faces.append(tuple(range(n, n + len(coords))))
    colors.append(linear(color))


def box(x, d, z, w, t, h, color, mat="Stucco"):
    pts = [
        point(x + u * w / 2, d + v * t / 2, z + q * h / 2)
        for q in (-1, 1)
        for u, v in ((-1, 1), (1, 1), (1, -1), (-1, -1))
    ]
    for indices in (
        (3, 2, 1, 0),
        (4, 5, 6, 7),
        (0, 1, 5, 4),
        (1, 2, 6, 5),
        (2, 3, 7, 6),
        (3, 0, 4, 7),
    ):
        face([pts[i] for i in indices], color, mat)


def leaves(x, d, z, r, h, red=False):
    # Staggered branch tips and shaded interiors break up straight hedge edges.
    if not red:
        crowns.extend((*point(x, d, z), r, h))
    for j in range(19 if not red else 9):
        a = j * 2.39996
        radius = r * (0.22 if j < 4 else 0.51)
        cx, cd = x + radius * math.cos(a), d + radius * math.sin(a)
        cz = z + h * rng.uniform(-0.29, 0.29)
        k = r * rng.uniform(0.38, 0.56)
        col = rng.choice(
            [0x94102E, 0xCD1734, 0xB7122A, 0xE42D4B]
            if red
            else [0x3B5225, 0x657532, 0x556C2B, 0x314E25, 0x536832]
        )
        ring = [
            point(
                cx + k * math.cos(a + i * pi / 2), cd + k * math.sin(a + i * pi / 2), cz
            )
            for i in range(4)
        ]
        for i in range(4):
            face([ring[i], ring[i - 1], point(cx, cd, cz + 0.231 * h)], col, "Foliage")
            # Varied sprays along the perimeter catch small glints in the highlights.
            for step in range(2):
                t = a + i * pi / 2 + step * 0.65
                u, v = math.cos(t) * k, math.sin(t) * k
                height = h * rng.uniform(-0.1, 0.1)
                face(
                    [
                        point(
                            cx + 0.76 * u - 0.28 * v,
                            cd + 0.76 * v + 0.28 * u,
                            cz + height,
                        ),
                        point(
                            cx + 0.76 * u + 0.28 * v,
                            cd + 0.76 * v - 0.28 * u,
                            cz + height,
                        ),
                        point(cx + u * 1.34, cd + v * 1.34, cz + height + 0.123 * h),
                    ],
                    col,
                    "Foliage",
                )
            face([ring[i - 1], ring[i], point(cx, cd, cz - 0.241 * h)], col, "Foliage")


def tree(x, d, z, r=0.42, h=1.5):
    box(x, d, z + 0.58, 0.085, 0.085, 1.16, oak)
    leaves(x, d, z + 0.76 + h * 0.43, r, h)


def lettering(text, x, d, z, w, h, color, mat):
    curve = bpy.data.curves.new("Harfler", "FONT")
    curve.font = font
    curve.body = text
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.space_character = 1.05
    curve.resolution_u = 4
    curve.extrude = 0.026
    obj = bpy.data.objects.new(text, curve)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.update()
    mesh = obj.to_mesh()
    sx, sz = w / obj.dimensions.x, h / obj.dimensions.y
    coords = [
        point(x + v.co.x * sx, d + v.co.z, z + v.co.y * sz) for v in mesh.vertices
    ]
    for f in mesh.polygons:
        face([coords[i] for i in f.vertices], color, mat)
    obj.to_mesh_clear()
    bpy.data.objects.remove(obj, do_unlink=True)


def window(x, d, z, w, h, columns=2, frame=white):
    box(x, d + 0.034, z, w + 0.15, 0.08, h + 0.15, bronze)
    box(
        x,
        d + 0.08,
        z,
        w,
        0.045,
        h,
        rng.choice([0x415566, 0x2A3C4A, 0x435059, 0x52636B]),
        "Window",
    )
    for i in range(columns + 1):
        box(
            x + w * (i / columns - 0.5),
            d + 0.137,
            z,
            0.062,
            0.096,
            h + 0.07,
            frame,
            "Stone",
        )
    for sign in (-1, 1):
        box(x, d + 0.143, z + sign * h / 2, w + 0.14, 0.114, 0.068, frame, "Stone")
    box(x, d + 0.14, z - h / 2 - 0.08, w + 0.27, 0.32, 0.084, stone, "Stone")
    if h > 1.9:
        box(x, d + 0.131, z + h * 0.235, w, 0.068, 0.047, frame, "Stone")
    if rng.random() < 0.72:
        for i in range(rng.randint(2, 9)):
            box(
                x,
                d + 0.106,
                z + h * 0.5 - 0.067 - i * 0.105,
                w,
                0.006,
                0.074,
                0x777984,
                "Window",
            )
    else:
        for side in (-1, 1):
            for k in range(3):
                box(
                    x + side * (w * 0.5 - 0.068 - k * 0.065),
                    d + 0.109,
                    z,
                    0.061,
                    0.009,
                    h,
                    0x7B7774 if k % 2 else 0x9D9894,
                    "Window",
                )


def balcony(x, d, z, w, hotel):
    box(x, d - 0.46, z, w, 1.25, 0.195, plaster, "Stone")
    box(x, d + 0.116, z - 0.094, w, 0.088, 0.04, stone)
    for s in (-1, 1):
        box(
            x + s * (w / 2 - 0.065),
            d - 0.43,
            z + 0.564,
            0.05,
            1.08,
            1.03,
            0x455366,
            "RailGlass",
        )
        box(
            x + s * (w / 2 - 0.065),
            d - 0.43,
            z + 1.08,
            0.05,
            1.08,
            0.05,
            aluminium,
            "Metal",
        )
    if hotel:
        box(x, d + 0.091, z + 0.38, w, 0.156, 0.68, plaster)
        box(x, d + 0.156, z + 0.69, w, 0.092, 0.054, white)
        box(x, d + 0.113, z + 0.895, w - 0.04, 0.03, 0.354, 0x2A3745, "RailGlass")
    else:
        for i in range(1, 5):
            box(x, d + 0.125, z + 0.205 * i, w, 0.022, 0.026, aluminium, "Metal")
    box(x, d + 0.135, z + 1.08, w, 0.062, 0.055, aluminium, "Metal")
    for i in range(4):
        box(
            x + (w - 0.1) * (i / 3 - 0.5),
            d + 0.115,
            z + 0.565,
            0.035,
            0.046,
            1.03,
            bronze,
            "Metal",
        )


def lobby(w, d, hotel):
    n = 6 if hotel else 5
    bay = w / n
    door = 1
    base = 0.21 if hotel else 0.57
    box(0, d - 1.97, 1.82, w, 0.18, 3.64, 0xDECDB7, "Stone")
    box(0, d - 0.95, base - 0.09, w, 2.28, 0.18, 0x77716D, "Stone")
    box(0, d - 1.06, 3.38, w, 2.34, 0.15, 0xCBC8BE)
    for i in range(n):
        x = bay * (i + 0.5) - w / 2
        dx = 0.57 if i == door else 0
        for s in (-1, 1):
            box(
                x + s * (bay / 2 - 0.07),
                d - 0.94,
                1.76,
                0.132,
                2.1,
                3.48,
                plaster if hotel else dark,
                "Stone",
            )
        box(x, d - dx, 1.92, bay - 0.15, 0.029, 2.86, 0x97A9B1, "Shopfront")
        box(x, d + 0.02, base * 0.5, bay, 0.15, base, 0x433C3C, "Stone")
        box(x, d - 0.97, 3.29, bay * 0.68, 0.14, 0.04, 0xFFF2CD, "Warm")
        box(x, d - 1.741, 2.735, bay * 0.779, 0.31, 0.166, 0xD7C6A7, "Stone")
        for a in (-1, 1):
            box(
                x + a * bay * 0.39,
                d - 1.77,
                1.77,
                0.114,
                0.196,
                2.791,
                0x493D39,
                "Stone",
            )
        box(x, d - 0.94, 1.93, bay, 0.039, 0.055, aluminium, "Metal")
        box(x, d + 0.02, 3.183, bay, 0.083, 0.075, dark, "Metal")
        if i != door:
            box(x + bay * 0.21, d + 0.027, 1.815, 0.048, 0.075, 2.736, dark, "Metal")
        for j in range(2):
            box(
                x,
                d - 0.98 - j * 0.52,
                3.249,
                bay * 0.76,
                0.045,
                0.035,
                0xFFF1DD,
                "Warm",
            )
        if i == door:
            for s in (-1, 1):
                box(x + s * 0.91, d - dx + 0.04, 1.94, 0.096, 0.13, 2.91, dark, "Metal")
                box(
                    x + s * 0.095,
                    d - dx + 0.125,
                    1.64,
                    0.033,
                    0.048,
                    0.74,
                    aluminium,
                    "Metal",
                )
                box(
                    x + s * 1.05,
                    d + 0.01,
                    base + 0.202,
                    0.39,
                    0.39,
                    0.42,
                    white,
                    "Stone",
                )
                tree(x + s * 1.05, d + 0.01, base + 0.395, 0.268, 0.68)
            box(x, d - dx + 0.046, 2.92, bay, 0.092, 0.1, dark, "Metal")
            box(x, d - dx + 0.039, 1.64, 0.052, 0.087, 2.54, dark, "Metal")
            for j in range(1 if hotel else 3):
                box(
                    x,
                    d + 0.25 + 0.26 * j,
                    base - 0.11 - 0.14 * j,
                    bay - 0.04,
                    0.38,
                    0.18,
                    0x544E4E,
                    "Stone",
                )
            if hotel:
                box(x, d + 0.76, 0.19, 2.05, 1.36, 0.036, 0x7A1C26)
                box(x, d + 0.44, 2.99, 2.46, 1.47, 0.16, dark, "Metal")
                for sign in (-1, 1):
                    box(
                        x + sign * 1.142,
                        d + 1.09,
                        1.6,
                        0.06,
                        0.06,
                        2.8,
                        bronze,
                        "Metal",
                    )
                    for j in range(11):
                        leaves(
                            x + sign * 1.142,
                            d + 1.09,
                            0.4 + j * 0.244,
                            0.16,
                            0.38,
                            True,
                        )
                for j in range(13):
                    leaves(
                        x + 1.15 * math.cos(j * pi / 12),
                        d + 1.09,
                        2.82 + 0.398 * math.sin(j * pi / 12),
                        0.178,
                        0.38,
                        True,
                    )
        else:
            box(x, d - 1.56, 2.02, bay * 0.78, 0.06, 1.64, 0xB2A99A)
            for k in range(18):
                box(
                    x + (k - 8.5) * 0.152,
                    d - 1.496,
                    2.06,
                    0.064,
                    0.052,
                    1.52,
                    0x76513C,
                    "Stone",
                )
            box(x + 0.54, d - 1.42, 2.19, 1.08, 0.094, 0.721, dark, "Metal")
            box(x + 0.54, d - 1.36, 2.19, 0.99, 0.039, 0.62, 0x495D67, "Window")
            box(x, d - 0.96, 3.015, bay * 0.72, 0.066, 0.07, 0xFFF2CD, "Warm")
            for k in range(6):
                box(
                    x - 0.85 + k * 0.063,
                    d - 1.15,
                    1.632,
                    0.047,
                    0.23,
                    0.31,
                    0x726356 if k % 2 else 0x9A998F,
                )
            box(x - 0.71, d - 1.41, 1.832, 0.51, 0.02, 0.037, 0xCCB875, "Metal")
            box(x, d - 1.21, 1.03, bay * 0.79, 0.65, 0.81, oak, "Stone")
            box(x, d - 1.21, 1.46, bay * 0.83, 0.68, 0.06, stone)
            box(x - 0.33, d - 1.35, 1.68, 0.59, 0.09, 0.36, dark)
            tree(x + 0.76, d - 0.68, base, 0.32, 0.94)
            box(x, d + 0.03, 0.86, bay - 0.15, 0.04, 0.72, 0x8A979E, "Window")
        if hotel:
            box(x - bay / 2 + 0.095, d + 0.06, 1.79, 0.36, 0.39, 3.42, plaster)
            box(x - bay / 2 + 0.095, d + 0.084, 0.31, 0.48, 0.52, 0.28, stone)
    if hotel:
        for x in [0, 1, 2, 3, 4, 5, 10, 11]:
            box(x, d + 0.72, 0.215, 0.991, 0.68, 0.178, 0x795F4E, "Stone")
            tree(x, d + 0.72, 0.31, 0.485, 1.57)
        box(5.51, d + 0.191, 3.01, 2.16, 0.133, 0.514, dark)
        lettering("KOÇ OTEL", 5.51, d + 0.28, 3.01, 1.98, 0.356, 0xF62B1D, "Neon")
    else:
        box(0, d + 0.123, 3.781, w, 0.394, 0.99, 0xB9293B, "Stone")
        for y in (3.264, 4.30):
            box(0, d + 0.171, y, w + 0.11, 0.45, 0.095, aluminium, "Metal")
        lettering(
            "FİLİZFİDANOĞLU İNŞAAT", 0, d + 0.39, 3.798, 14.39, 0.768, white, "Warm"
        )


def hotel_front():
    lobby(22.52, 7.63, True)
    for j in range(4):
        z = 3.61 + j * 3.05
        for i, (x, w) in enumerate(
            [
                (-9.48, 3.25),
                (-6.04, 3.25),
                (-2.24, 3.94),
                (1.46, 3.16),
                (4.64, 2.89),
                (8.7, 4.97),
            ]
        ):
            if i == 2:
                for k in (1.02, 2.01):
                    box(x, 7.49, z + k, 2.21, 0.14, 0.39, 0x292F32, "Window")
                    box(x, 7.56, z + k - 0.22, 2.27, 0.16, 0.053, white)
            elif not j and i < 2:
                box(x, 7.94, z + 1.484, w, 1.05, 2.98, plaster)
                window(x, 8.458, z + 1.51, w - 0.62, 2.02, 3)
                continue
            else:
                window(x if i != 5 else x - 1.05, 7.416, z + 1.36, 1.61, 2.21)
            balcony(x, 8.36, z, w, True)
            if i == 5:
                box(x + 1.02, 7.69, z + 2.37, 0.89, 0.42, 0.546, stone, "Stone")
                for k in range(6):
                    box(x + 1.02, 7.91, z + 2.2 + k * 0.06, 0.77, 0.029, 0.026, dark)
        for x in (-11.06, -7.77, -4.33, -0.235, 3.12, 6.15):
            box(x, 7.95, z + 1.44, 0.378, 1.253, 3.05, plaster)
            box(x, 8.586, z + 1.44, 0.094, 0.043, 3.051, 0xFFD898, "Warm")
            for top, width in ((2.7, 0.456), (2.8, 0.52), (2.91, 0.627)):
                box(x, 8.001, z + top, width, 1.359, 0.097, white)
    box(-2.24, 6.47, 16.93, 4.31, 2.26, 2.15, plaster)
    box(-2.24, 6.47, 18.071, 4.63, 2.51, 0.164, 0x754537)
    lettering("KOÇ OTEL", -2.24, 7.68, 16.94, 3.65, 0.933, 0xEE3021, "Neon")
    box(0, 8.76, 15.754, 22.98, 0.062, 0.088, 0xFFD599, "Warm")


def office_front():
    lobby(17.82, 8.91, False)
    for j in range(3):
        z = 4.39 + j * 3.29
        box(0, 7.84, z + 1.622, 17.82, 0.44, 3.29, 0xB69779)
        for i in range(5):
            x = (i - 2) * 3.56
            if i in (0, 4):
                window(x, 8.061, z + 1.43, 2.291, 2.376)
                balcony(x, 8.93, z, 3.54, False)
                for a in (-1, 0, 1):
                    box(
                        x + a * 1.142,
                        8.966,
                        z + 1.56,
                        1.122,
                        0.035,
                        3.094,
                        0x5D7A82,
                        "Shopfront",
                    )
                    box(
                        x + a * 1.142 - 0.568,
                        8.967,
                        z + 1.56,
                        0.036,
                        0.057,
                        3.13,
                        bronze,
                        "Metal",
                    )
            else:
                box(
                    x,
                    8.47,
                    z + 1.574,
                    3.57,
                    0.9,
                    3.29,
                    0x9C5949 if i != 2 else charcoal,
                )
                for offset in (-1.39, 1.39):
                    box(x + offset, 8.955, z + 1.58, 0.16, 0.218, 3.31, plaster)
                window(x, 8.923, z + 1.404, 1.994, 2.36, 2, white)
                for k in range(4):
                    box(
                        x,
                        9.153,
                        z + 0.37 + k * 0.184,
                        2.36,
                        0.035,
                        0.035,
                        aluminium,
                        "Metal",
                    )
                for edge in (-1.16, 1.16):
                    box(
                        x + edge,
                        9.133,
                        z + 0.614,
                        0.046,
                        0.086,
                        0.87,
                        aluminium,
                        "Metal",
                    )
        box(0, 8.853, z + 3.195, 18.17, 0.58, 0.194, white)
    box(0, 8.81, 4.56, 17.97, 0.63, 0.436, charcoal)


def shell(hotel):
    global co, si
    co, si = 1, 0
    w, l, top = (22.52, 16.95, 15.81) if hotel else (17.82, 18.06, 14.3)
    front = 7.41 if hotel else 7.664
    base = 3.53 if hotel else 4.28
    box(
        0,
        (front - l / 2) / 2,
        (top + base) / 2,
        w,
        front + l / 2,
        top - base,
        plaster if hotel else 0xBF9D83,
    )
    depth = 5.55 if hotel else 6.85
    box(0, (depth - l / 2) / 2, base / 2, w, l / 2 + depth, base, 0xA4998A)
    for sign in (-1, 1):
        box(sign * (w / 2 - 0.096), depth + 1.12, base / 2, 0.19, 2.414, base, 0xA4998A)
    if not hotel:
        for i in range(19):
            for j in range(6):
                box(
                    (i - 9) * 0.945,
                    9.41 + 0.63 * j,
                    0.071,
                    0.938,
                    0.622,
                    0.112,
                    rng.choice([0x9E9790, 0xAAA29A, 0xA0988F, 0xABA49F]),
                    "Stone",
                )
    box(0, 0, 0.056, w + 0.28, l + 0.42, 0.16, stone, "Stone")
    if hotel:
        box(0, l / 2 + 0.19, 0.091, w + 0.21, 1.26, 0.124, 0xB3AFA6, "Stone")
        box(w / 2 + 0.52, 0, 0.099, 1.441, l + 0.54, 0.129, 0xABA49C, "Stone")
    if hotel:
        hotel_front()
    else:
        office_front()
    # Tiled hipped roof, gutters and projecting soffits.
    box(0, 0, top - 0.025, w + 0.49, l + 0.48, 0.188, plaster)
    box(0, 0, top + 0.112, w + 0.57, l + 0.56, 0.119, 0x674538, "Metal")
    a, b = w / 2 + 0.25, l / 2 + 0.25
    ridge = top + (1.81 if hotel else 0.88)
    p, q, r, s = [
        point(x, y, top + 0.17) for x, y in ((-a, b), (a, b), (a, -b), (-a, -b))
    ]
    u, v = point(-a * 0.43, 0, ridge), point(a * 0.43, 0, ridge)
    for f in ((p, q, v, u), (q, r, v), (r, s, u, v), (s, p, u)):
        face(f, 0x994F39, "Stone")
    for side in (1, 2, 3):
        co, si = round(math.cos(side * pi / 2)), round(math.sin(side * pi / 2))
        width, d = (w, l / 2) if side == 2 else (l, w / 2)
        if hotel and side == 3:
            # West-looking pool image shows an almost blank end wall.
            box(0, d + 0.02, 9.62, width - 1.22, 0.07, 11.94, 0xBDCED7)
            continue
        n = 4 if side != 2 else 6
        for j in range(5 if hotel else 4):
            y = (
                0
                if j == 0
                else (3.61 + (j - 1) * 3.05 if hotel else 4.39 + (j - 1) * 3.29)
            )
            for k in range(n):
                x = (k - (n - 1) * 0.5) * (width - 2.19) / n
                tall = (k in (1, 2)) or j == 0
                window(x, d, y + 1.75, 1.95 if tall else 1.56, 2.05 if tall else 1.38)
                if tall:
                    box(x, d + 0.084, y + 2.922, 2.361, 0.233, 0.12, white)
                if hotel and side == 1 and j and k in (0, 3):
                    balcony(x, d + 0.932, y, 2.74, True)
            box(0.42, d + 0.025, y + 0.13, width - 1.43, 0.097, 0.156, stone)
        if side == 1 and hotel:
            for j in range(1, 32):
                box(0.53, d + 0.013, 0.1 + 0.482 * j, width - 1.18, 0.028, 0.021, stone)
            for i in range(5):
                x = (i - 2) * 3.713
                box(x, d + 0.11, 8.01, 0.371, 0.252, 15.46, plaster)
                box(x, d + 0.219, 8.01, 0.186, 0.072, 15.49, white)
            for x in [-6, -5, -4, -3, -2, -1, 0, 1, 4, 5, 6, 7]:
                tree(x, d + 0.754, 0.145, 0.47, 1.61)
            for i in range(12):
                leaves(
                    2.46 + 1.094 * math.cos(pi * i / 11),
                    d + 1.05,
                    2.38 + 0.66 * math.sin(pi * i / 11),
                    0.23,
                    0.52,
                    True,
                )
            for x in (1.4, 3.53):
                box(x, d + 1.05, 1.26, 0.084, 0.09, 2.45, dark, "Metal")
                for k in range(8):
                    leaves(x, d + 1.05, 0.33 + k * 0.283, 0.2, 0.49, True)
            box(2.46, d + 0.18, 1.49, 1.93, 0.105, 2.78, navy, "Window")
            for sign in (-1, 1):
                box(
                    2.46 + sign * 0.068,
                    d + 0.251,
                    1.44,
                    0.03,
                    0.06,
                    0.62,
                    aluminium,
                    "Metal",
                )
            box(2.46, d + 0.672, 0.19, 1.822, 1.12, 0.026, dark)
            for x, width in [(-2.49, 6.98), (5.56, 3.91)]:
                box(x, d + 0.754, 0.241, width, 0.56, 0.17, 0x685543, "Stone")
        for x in (-width / 2 + 1.28, width / 2 - 0.36):
            box(x, d + 0.143, top / 2, 0.092, 0.113, top, bronze, "Metal")
            for j in range(1, 7):
                box(x, d + 0.161, 2.16 * j, 0.125, 0.14, 0.052, dark, "Metal")


def assemble():
    # Hemisphere samples give glTF vertex colours soft contact shading under overhangs.
    verts, faces = [], []
    for mat, (vs, fs, _) in batches.items():
        if mat not in ("Shopfront", "RailGlass", "Foliage", "Neon", "Warm"):
            offset = len(verts)
            faces.extend(tuple(i + offset for i in f) for f in fs)
            verts.extend(vs)
    tree = BVHTree.FromPolygons(verts, faces)
    rays = [
        Vector((math.cos(i * 2.4), math.sin(i * 2.4), (i + 0.42) / 6 - 1)).normalized()
        for i in range(12)
    ]
    for mat, (vs, fs, colors) in batches.items():
        mesh = bpy.data.meshes.new(mat)
        mesh.from_pydata(vs, [], fs)
        mesh.update()
        obj = bpy.data.objects.new(mat, mesh)
        bpy.context.collection.objects.link(obj)
        if mat == "Foliage":
            obj["crowns"] = crowns
        surface = bpy.data.materials.new(mat)
        surface.use_nodes = True
        surface.use_backface_culling = True
        nodes = surface.node_tree.nodes
        bsdf = nodes.get("Principled BSDF")
        src = nodes.new("ShaderNodeVertexColor")
        src.layer_name = "Tint"
        src.location = (-500, 250)
        surface.node_tree.links.new(src.outputs[0], bsdf.inputs["Base Color"])
        (
            bsdf.inputs["Roughness"].default_value,
            bsdf.inputs["Metallic"].default_value,
        ) = finishes[mat]
        if mat in ("Shopfront", "RailGlass"):
            bsdf.inputs["Alpha"].default_value = 0.24 if mat == "Shopfront" else 0.61
            surface.surface_render_method = "BLENDED"
        if mat in ("Warm", "Neon"):
            bsdf.inputs["Emission Color"].default_value = (
                (1, 0.74, 0.4, 1) if mat == "Warm" else (1, 0.024, 0.008, 1)
            )
            bsdf.inputs["Emission Strength"].default_value = 0.31
        obj.data.materials.append(surface)
        attr = mesh.color_attributes.new(
            name="Tint", type="BYTE_COLOR", domain="CORNER"
        )
        for poly, c in zip(mesh.polygons, colors):
            normal = poly.normal
            horizon = [ray for ray in rays if ray.dot(normal) > 0.08]
            for i in poly.loop_indices:
                p = mesh.vertices[mesh.loops[i].vertex_index].co
                shade = 1
                if mat in ("Stucco", "Stone", "Window", "Metal"):
                    start = p.lerp(poly.center, 0.037) + normal * 0.022
                    occlusion = 0
                    for ray in horizon:
                        dist = tree.ray_cast(start, ray, 1.6)[3]
                        if dist is not None:
                            occlusion += 1 - dist / 1.6
                    shade = 1 - 0.68 * occlusion / max(1, len(horizon))
                    shade *= min(1, 0.72 + p.z * 0.29)
                if mat == "Foliage":
                    shade = rng.uniform(0.54, 1.15)
                attr.data[i].color = (*[min(1, max(0, v * shade)) for v in c], 1)
        mesh.color_attributes.active_color = attr


def studio(hotel):
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Karasu")
    scene.world.use_nodes = True
    world = scene.world.node_tree
    sky = world.nodes.new("ShaderNodeTexEnvironment")
    sky.image = bpy.data.images.load(str(ROOT / "public/sky.hdr"))
    sky.location = (-530, 240)
    world.links.new(sky.outputs["Color"], world.nodes["Background"].inputs["Color"])
    world.nodes["Background"].inputs["Strength"].default_value = 0.54
    bpy.ops.object.camera_add(location=(19, -33, 8.5) if hotel else (-15, -30, 7))
    camera = scene.camera = bpy.context.object
    camera.rotation_euler = (
        (Vector((0, 0, 8 if hotel else 7)) - camera.location)
        .to_track_quat("-Z", "Y")
        .to_euler()
    )
    camera.data.lens = 34
    bpy.ops.object.light_add(type="SUN", location=(6, -9, 12))
    sun = bpy.context.object
    sun.rotation_euler = (-sun.location).to_track_quat("-Z", "Y").to_euler()
    sun.data.energy = 2.4
    sun.data.angle = 0.075
    scene.render.resolution_x = 1152
    scene.render.resolution_y = 768
    scene.render.resolution_percentage = 100
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.filepath = "//preview.png"
    sky.image.filepath = "//../../public/sky.hdr"


for name in ("koc", "ofis"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    font_path = Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf")
    if not font_path.is_file():
        raise FileNotFoundError("Set font_path to a Turkish-capable bold typeface")
    font = bpy.data.fonts.load(str(font_path))
    crowns = []
    batches = defaultdict(lambda: ([], [], []))
    shell(name == "koc")
    assemble()
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / (name + ".glb")),
        export_format="GLB",
        export_extras=True,
        export_vertex_color="ACTIVE",
        export_yup=True,
    )
    studio(name == "koc")
    bpy.ops.wm.save_as_mainfile(
        filepath=str(ROOT / "art/city" / (name + ".blend")),
        compress=True,
        relative_remap=False,
    )
