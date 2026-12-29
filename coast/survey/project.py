"""Depth map and colour samples from spherical reprojection, with a shared wall."""

import json
import math

import cv2
import numpy as np
from solve import CACHE, OUT, records, solve

W, H = 1536, 640
DEG_PER_PIXEL = 1 / 11
# Pan from left to right. Each strip has 140° coverage and cuts off the rig.
FIRST_PITCH = 38
CENTERS = {1: 63, 3: 32, 5: 30}


def project(rec, x, y, z):
    a = np.arctan2(x, -z) - math.radians(rec["yaw"])
    b = np.arctan2(y, np.hypot(x, z))
    t, r = math.radians(rec["tilt"]), math.radians(rec["roll"])
    dp = t * np.cos(a) + r * np.sin(a)
    dy = np.tan(b) * (t * np.sin(a) - r * np.cos(a))
    return ((a + dy) * (3840 / np.pi) + 3840).astype("f"), (
        1920 - (b - dp) * (3840 / np.pi)
    ).astype("f")


def rays(rec):
    y, x = np.mgrid[:H, :W].astype("f")
    a = np.radians((x + 0.5 - W / 2) * DEG_PER_PIXEL + CENTERS[rec["n"]])
    b = np.radians(FIRST_PITCH - (y + 0.5) * DEG_PER_PIXEL)
    return np.sin(a), np.tan(b), -np.cos(a)


def projection(rec, xyz, source):
    u, v = project(rec, *xyz)
    return cv2.remap(source, u, v, cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)


def wall(model):
    # A common metric grid parallel to the shuttering, seen by all three cameras.
    a, b = map(np.array, [model["left"], model["right"]])
    span = np.linalg.norm(b - a)
    h = model["height"]
    mid = (a + b) / 2
    w, hp = 960, round(960 * h / span)
    v, u = np.mgrid[:hp, :w].astype("f")
    u = (u + 0.5) / w
    v = 1 - (v + 0.5) / hp
    # Trim narrow background slivers along the uncertain right silhouette.
    sample_u = u * 0.992
    x = a[0] + sample_u * (b - a)[0]
    z = a[1] + sample_u * (b - a)[1]
    y = v * h
    samples = []
    for rec in model["views"]:
        xx, zz = rec["station"]
        im = cv2.imread(str(CACHE / f"{rec['n']}.jpg"))
        assert im.shape == (3840, 7680, 3)
        samples.append(projection(rec, (x - xx, y - rec["eye"], z - zz), im).astype("f"))
    # Reject occluding road signs, parallax and exposure outliers against the
    # closest, unobstructed view. Avoid copying high-frequency misregistration.
    anchor = samples[0]
    numerator = anchor.copy()
    denom = np.ones_like(u)
    weights = []
    for i, alt in enumerate(samples[1:]):
        error = np.mean((alt - anchor) ** 2, axis=2)
        blend = (0.55, 0.35)[i] * np.exp(-error / (2 * 13**2))
        numerator += alt * blend[:, :, None]
        denom += blend
        weights.append(blend)
    mixed = np.clip(np.round(numerator / denom[:, :, None]), 0, 255).astype("uint8")
    frac = (np.stack(weights) / denom).mean(axis=(1, 2))
    # Reproject additional visible planes. Thickness and ledge positions are
    # approximate, inferred from silhouette alignment in the other stations.
    unit = (b - a) / span
    side = np.array([unit[1], -unit[0]])
    layers = []
    pieces = []

    def add(start, direction, width, bottom, top, texture):
        hp, w = texture.shape[:2]
        name = "layer" + str(len(layers)) + ".png"
        cv2.imwrite(str(CACHE / name), texture)
        phi = math.atan2(-direction[1], direction[0])
        base = start - mid
        v, u = np.mgrid[:hp, :w].astype("f")
        u = (u + 0.5) / w * width
        v = top - (v + 0.5) / hp * (top - bottom)
        layers.append(
            dict(
                name=name,
                w=w,
                h=hp,
                phi=phi,
                base=base.tolist(),
                span=float(width),
                bottom=bottom,
                top=top,
            )
        )
        # Standard 3DGS binary PLY with DC spherical harmonics and wxyz quaternions.
        rows = np.zeros((w * hp, 17), dtype="<f4")
        rows[:, 0] = (base[0] + direction[0] * u).ravel()
        rows[:, 1] = v.ravel()
        rows[:, 2] = (base[1] + direction[1] * u).ravel()
        rows[:, 6:9] = (texture[:, :, ::-1].reshape(-1, 3) / 255.0 - 0.5) / 0.28209479177387814
        rows[:, 9] = 5.3
        rows[:, 10:13] = np.log([0.77 * width / w, 0.77 * (top - bottom) / hp, 0.003])
        rows[:, 13] = math.cos(phi / 2)
        rows[:, 15] = math.sin(phi / 2)
        pieces.append(rows)

    add(a, unit, span, 0, h, mixed)
    # The far side can only be seen from the two oblique stations. Their road
    # signs occlude different parts of the face, so use the clear one per band.
    cameras = [cv2.imread(str(CACHE / f"{rec['n']}.jpg")) for rec in model["views"]]

    def layer(start, direction, width, bottom, top, source=0):
        w = max(4, round(34 * width))
        hp = max(4, round(34 * (top - bottom)))
        vv, uu = np.mgrid[:hp, :w].astype("f")
        uu = (uu + 0.5) / w * width
        vv = top - (vv + 0.5) / hp * (top - bottom)

        def sample(idx):
            rec = model["views"][idx]
            x0, z0 = rec["station"]
            return projection(
                rec,
                (
                    start[0] - x0 + direction[0] * uu,
                    vv - rec["eye"],
                    start[1] - z0 + direction[1] * uu,
                ),
                cameras[idx],
            )

        tex = sample(source)
        if source == 2:
            alt = sample(1)
            valid = (vv < 3.13) | ((uu < 0.94) & (bottom == 0))
            tex[valid] = alt[valid]
        add(start, direction, width, bottom, top, tex)

    layer(b, side, 6.25, 0, h, 2)
    layer(b + side * 1.15, side, 5.1, h, 8.36, 2)
    layer(a + 1.15 * side + 0.19 * unit, unit, span - 0.19, h, 8.36)
    # Fourteen raised supports visible above the front plane. No texture is
    # inferred for unseen horizontal tops or the back of the structure.
    for column in [14, 115, 208, 301, 395, 488, 530, 583, 630, 710, 808, 908, 1009, 1111]:
        start = a + column / 40 * unit
        width = 0.41 if column < 1100 else 0.32
        layer(start, unit, width, h, h + 0.36)
        if column < 990:
            layer(start + width * unit, side, 1.15, h, h + 0.36)
        else:
            layer(start + side * 1.15, -side, 1.15, h, h + 0.36)
    fields = "x y z nx ny nz f_dc_0 f_dc_1 f_dc_2 opacity scale_0 scale_1 scale_2 rot_0 rot_1 rot_2 rot_3".split()
    count = sum(len(part) for part in pieces)
    head = (
        [
            "ply",
            "format binary_little_endian 1.0",
            "comment Derived from Panoramax by burakonder, 2026-05-29, CC BY-SA 4.0",
            "comment https://creativecommons.org/licenses/by-sa/4.0/",
        ]
        + ["comment " + r["catalog"] for r in model["views"]]
        + [
            "comment Estimated visible surfaces. Metres east up south. See saha.json for origin.",
            f"element vertex {count}",
        ]
        + ["property float " + f for f in fields]
        + ["end_header", ""]
    )
    with (OUT / "Yali-bati.ply").open("wb") as out:
        out.write("\n".join(head).encode("ascii"))
        for part in pieces:
            part.tofile(out)
    model.update(
        panel=dict(
            w=960,
            h=round(960 * h / span),
            n=count,
            span=round(span, 3),
            phi=layers[0]["phi"],
            origin=mid.tolist(),
            frontWeights=[round(float(f), 4) for f in [1 - frac.sum(), *frac]],
            layers=layers,
        )
    )


# Surroundings are only a depth approximation. Polygon coordinates refer to
# the cylindrical strips after orientation correction, not the panoramas.
SHAPES = {
    1: [
        (35, [(19, 438), (39, 426), (73, 428), (89, 443), (72, 449), (18, 446)]),
        (32, [(192, 439), (212, 425), (260, 426), (269, 444), (193, 446)]),
        (31, [(1392, 429), (1429, 423), (1458, 430), (1463, 455), (1391, 451)]),
    ],
    3: [
        (25, [(1119, 246), (1176, 248), (1173, 452), (1120, 460)]),
        (12, [(1134, 244), (1219, 256), (1219, 371), (1135, 369)]),
        (12, [(1170, 368), (1177, 369), (1176, 504), (1170, 504)]),
        (14, [(985, 406), (997, 396), (1055, 397), (1058, 452), (990, 452)]),
        (14, [(1008, 450), (1012, 450), (1013, 492), (1009, 492)]),
        (14, [(1043, 450), (1047, 450), (1048, 492), (1044, 492)]),
        (11, [(1231, 418), (1278, 418), (1284, 431), (1278, 439), (1234, 439)]),
        (11, [(1251, 438), (1256, 438), (1256, 482), (1252, 482)]),
        (10, [(1232, 472), (1257, 472), (1259, 516), (1230, 516)]),
        (17, [(0, 218), (20, 217), (77, 258), (110, 262), (239, 335), (240, 364), (0, 318)]),
        (17, [(0, 312), (49, 314), (53, 486), (0, 489)]),
        (21, [(96, 330), (148, 334), (151, 455), (101, 457)]),
        (26, [(158, 340), (192, 346), (195, 450), (161, 450)]),
        (31, [(201, 346), (227, 353), (228, 439), (208, 440)]),
    ],
    5: [
        (42, [(1044, 313), (1084, 320), (1093, 442), (1049, 446)]),
        (28, [(1005, 342), (1046, 343), (1050, 395), (1009, 397)]),
        (28, [(1027, 395), (1031, 395), (1034, 454), (1030, 454)]),
        (30, [(957, 409), (985, 408), (987, 432), (959, 433)]),
        (22, [(783, 423), (795, 422), (800, 469), (787, 470)]),
        (26, [(438, 365), (486, 291), (531, 291), (538, 327), (532, 347), (441, 381)]),
        (22, [(482, 351), (518, 351), (527, 462), (491, 468)]),
        (29, [(461, 365), (480, 358), (488, 443), (470, 442)]),
        (34, [(445, 379), (460, 371), (464, 435), (449, 435)]),
        (
            11,
            [
                (1158, 464),
                (1166, 462),
                (1183, 444),
                (1247, 445),
                (1264, 464),
                (1273, 486),
                (1272, 532),
                (1164, 535),
            ],
        ),
    ],
}


def depth(rec, model, im):
    tx, ty, tz = rays(rec)
    x, z = rec["station"]
    left, right = map(np.array, [model["left"], model["right"]])
    dx, dz = right - left
    nx, nz = -dz, dx
    den = tx * nx + tz * nz
    d = ((left[0] - x) * nx + (left[1] - z) * nz) / np.where(abs(den) < 1e-5, 1e-5, den)
    along = ((tx * d + x - left[0]) * dx + (tz * d + z - left[1]) * dz) / (dx * dx + dz * dz)
    high = rec["eye"] + ty * d
    # The ground and distant surroundings are regularizers, not recovered surfaces.
    radial = np.minimum(96, rec["eye"] / np.maximum(-ty, 0.001))
    label = np.zeros_like(tx, dtype="uint8")
    label[radial < 96] = 1
    b, _g, r = im.astype("f").transpose(2, 0, 1)
    near = (
        (d > 0)
        & (along > -0.014)
        & (along < 1.014)
        & (high > -0.25)
        & (high < model["height"] + 1.5)
    )
    near &= ~((high > model["height"] - 0.25) & (b > r + 27))
    radial[near] = d[near]
    label[near] = 2
    for radius, poly in SHAPES[rec["n"]]:
        cv2.fillPoly(radial, [np.array(poly, dtype="int32")], float(radius))
        cv2.fillPoly(label, [np.array(poly, dtype="int32")], 3)
    assert np.min(radial) > 0 and np.max(radial) < 100
    mm = np.rint(radial * 100).astype("uint16")
    # Lossless depth and class packed in PNG, which also works over file://.
    return np.stack([label, mm % 256, mm // 256], axis=2).astype("uint8")


def main():
    model = solve(records())
    model.update(
        version=1,
        width=W,
        heightPx=H,
        dpp=DEG_PER_PIXEL,
        top=FIRST_PITCH,
        origin=[41.11, 30.69],
        xPerDegree=83995,
        zPerDegree=-111063,
        author="burakonder",
        license="https://creativecommons.org/licenses/by-sa/4.0/",
        methods="Üç panoramada 12 ortak detay. Tek dikey düzlem ve kamera konumlarının ortak kestirimi. Kamera yüksekliği, zemin, çevre ve perde boyutları yaklaşık. RMS görüntü uzayındadır. Fiziksel ölçüm için uygun değildir.",
    )
    wall(model)
    for rec in model["views"]:
        n = rec["n"]
        rec["heading"] = CENTERS[n]
        source = cv2.imread(str(CACHE / f"{n}.jpg"))
        image = projection(rec, rays(rec), source)
        cv2.imwrite(str(CACHE / f"{n}rect.jpg"), image, [cv2.IMWRITE_JPEG_QUALITY, 96])
        cv2.imwrite(
            str(CACHE / f"{n}depth.png"), depth(rec, model, image), [cv2.IMWRITE_PNG_COMPRESSION, 8]
        )
    path = OUT / "saha.json"
    print("mesh", model["panel"]["n"], "rms", model["rmsPx"])
    path.write_text(json.dumps(model, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
