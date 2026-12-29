"""Fit a simple vertical bridge abutment to three overlapping 360° views."""

import hashlib
import json
import subprocess
from pathlib import Path

import numpy as np
from shapely.geometry import Point, Polygon

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".local/coast/survey"
OUT = ROOT / "play/Yali-Saha"
CACHE.mkdir(exist_ok=True, parents=True)
OUT.mkdir(exist_ok=True, parents=True)
COLLECTION = "b84e10b4-5612-41c9-ab5a-a87953dd1437"
EXPECTED = {
    1: "14d8e21bb834f670b7770fc04b883ebc2418da5ffe41f9ecfb5e75bb495889da",
    3: "be138126956531abc3172d4b27f4d3c3ea49365c307e54dbd9484abd65205fe7",
    5: "360de1594a2a3ab393f5b541a9dc8d31cf79f21906592c2267017b1ef28529b3",
}
API = "https://api.panoramax.xyz/api/collections/" + COLLECTION + "/items/"
# The abutment is visible from all three stations. Coordinates of manually
# identified homologous points in the public anonymised 7680x3840 originals.
# First three pairs = outer ends at different heights, following two pairs =
# outer corners of the small panel, last pair = the centre shuttering joint.
TIES = [
    (
        1,
        "b56b7fed-0e14-48a4-8e0b-332f07e7e34b",
        2304,
        1336,
        [
            [50, 653],
            [1806, 739],
            [48, 318],
            [1815, 217],
            [48, 535],
            [1807, 530],
            [870, 437],
            [984, 437],
            [870, 516],
            [984, 516],
            [659, 327],
            [659, 516],
        ],
    ),
    (
        3,
        "e0117ce9-3806-41dc-8680-9482703d5355",
        1843,
        1475,
        [
            [51, 479],
            [906, 519],
            [47, 268],
            [905, 159],
            [50, 406],
            [905, 377],
            [432, 348],
            [479, 346],
            [433, 390],
            [480, 388],
            [342, 290],
            [344, 393],
        ],
    ),
    (
        5,
        "2f2ce291-abae-42c6-b098-9395fc0eddd4",
        1536,
        1613,
        [
            [83, 326],
            [616, 322],
            [77, 176],
            [608, 115],
            [80, 274],
            [612, 244],
            [347, 230],
            [375, 229],
            [348, 255],
            [376, 253],
            [305, 191],
            [309, 259],
        ],
    ),
]


def fetch(url, path):
    if not path.is_file():
        assert url.startswith(("https://panoramax.burakonder.net/permanent/", API))
        subprocess.run(
            [
                "curl",
                "-4",
                "-fsSL",
                "--retry",
                "2",
                "--proto-redir",
                "=https",
                url,
                "-o",
                str(path),
            ],
            check=True,
        )
    return path


def records():
    data = []
    world = json.loads((ROOT / "atlas/gis/world.json").read_text())
    boundary = Polygon(world["boundary"])
    for n, pid, l, t, pairs in TIES:
        path = CACHE / f"{pid}.json"
        if not path.is_file() and (CACHE / "catalog.json").is_file():
            items = json.loads((CACHE / "catalog.json").read_text())["features"]
            path.write_text(json.dumps(next(r for r in items if r["id"] == pid)))
        item = json.loads(fetch(API + pid, path).read_text())
        meta = item["properties"]
        assert (
            item["id"] == pid
            and item["collection"] == COLLECTION
            and meta["license"] == "CC-BY-SA-4.0"
        )
        assert meta["geovisio:producer"] == "burakonder"
        url = item["assets"]["hd"]["href"]
        src = fetch(url, CACHE / f"{n}.jpg")
        if hashlib.sha256(src.read_bytes()).hexdigest() != EXPECTED[n]:
            raise RuntimeError(
                "Source panorama has changed. Recheck visual tie points before rebuilding."
            )
        lon, lat = item["geometry"]["coordinates"][:2]
        x, z = (lon - 30.69) * 83995, (41.11 - lat) * 111063
        assert boundary.contains(Point(x, z))
        data.append(
            dict(
                n=n,
                id=pid,
                utc=meta["datetime"],
                lat=lat,
                lon=lon,
                x=round(x, 3),
                z=round(z, 3),
                azimuth=meta["view:azimuth"],
                accuracy=meta["quality:horizontal_accuracy"],
                catalog=API + pid,
                source=url,
                sha256=EXPECTED[n],
            )
        )
    return data


def decode(a):
    # Two ground endpoints, shared heights, fractions along wall width and camera pose.
    p, q = a[:2], a[2:4]
    high, joint, top, low, upper, pl, pr, cut, eye = a[4:13]
    pos = a[13:19].reshape(3, 2)
    angles = a[19:22]
    tilt = a[22:25]
    roll = a[25:28]
    u = np.array([0, 1, 0, 1, 0, 1, pl, pr, pl, pr, cut, cut])
    v = np.array([0, 0, high, high, joint, joint, top, top, low, low, upper, joint])
    markers = p + u[:, None] * (q - p)
    offsets = markers[None, :, :] - pos[:, None, :]
    yaw = np.arctan2(offsets[:, :, 0], -offsets[:, :, 1]) - np.radians(angles[:, None])
    pitch = np.arctan((v[None, :] - eye) / np.linalg.norm(offsets, axis=2))
    # Small-angle rigid camera orientation corrections.
    dp = np.radians(tilt)[:, None] * np.cos(yaw) + np.radians(roll)[:, None] * np.sin(yaw)
    dy = np.tan(pitch) * (
        np.radians(tilt)[:, None] * np.sin(yaw) - np.radians(roll)[:, None] * np.cos(yaw)
    )
    pix = 3840 / np.pi * np.stack([np.pi + yaw + dy, np.pi * 0.5 - pitch + dp], axis=-1)
    return pix, pos, angles, tilt, roll


def solve(info):
    obs = np.array([np.array(t) + [l, h] for _, _, l, h, t in TIES])
    gps = np.array([[r["x"], r["z"]] for r in info])
    yaw0 = np.array([r["azimuth"] for r in info])
    a = np.r_[
        -2450,
        -171,
        -2446,
        -146,
        7.3,
        3,
        4,
        3,
        5.1,
        0.52,
        0.58,
        0.42,
        2.2,
        gps.ravel(),
        yaw0,
        np.zeros(6),
    ]
    sigma = np.array([12, 13, 4, 5, 5, 6, 2, 2, 2, 2, 4, 4])

    def err(v):
        pixels, coords, yaw, tilt, roll = decode(v)
        return np.r_[
            ((pixels - obs) / sigma[None, :, None]).ravel(),
            ((coords - gps) / 3).ravel(),
            (yaw - yaw0) / 6,
            tilt / 1,
            roll / 1,
            (v[12] - 2.2) / 0.45,
        ]

    # Damped least squares using numerical derivatives. GPS and camera height are soft priors.
    damp = 0.015
    for _ in range(100):
        e = err(a)
        jac = np.column_stack([(err(a + step) - e) / 0.00001 for step in np.eye(len(a)) * 0.00001])
        h = jac.T @ jac
        delta = np.linalg.solve(h + np.diag(np.diag(h)) * damp, -jac.T @ e)
        if np.linalg.norm(err(a + delta)) < np.linalg.norm(e):
            a += delta
            damp /= 2
            if np.linalg.norm(delta) < 1e-6:
                break
        else:
            damp *= 3
    pred, pos, angles, tilt, roll = decode(a)
    dif = pred - obs
    print("abutting plane and fitted pose parameters", a.round(3))
    print("residual px", np.round(dif, 1))
    for i, r in enumerate(info):
        r.update(
            eye=round(a[12], 3),
            station=pos[i].round(3).tolist(),
            yaw=round(angles[i], 4),
            roll=round(roll[i], 4),
            tilt=round(tilt[i], 4),
        )
    return dict(
        views=info,
        left=a[:2].round(3).tolist(),
        right=a[2:4].round(3).tolist(),
        height=round(a[4], 3),
        ties=len(TIES[0][-1]),
        rmsPx=round(np.sqrt(np.mean(np.sum(dif * dif, axis=2))), 2),
    )


if __name__ == "__main__":
    model = solve(records())
    (CACHE / "pose.json").write_text(json.dumps(model, indent=2))
