"""Check the actual Catmull-Clark and Boolean result, not the control points.

Half breadths are approximate readings (mm) of the front/rear elevations on
page 3 of the March 2014 W205 dimensional drawing. Exclude mirrors, tires,
handles and lamp covers. This checks the outline, not a 3D metrology scan.
"""

from pathlib import Path
import json
import bpy
import numpy as np

# height above ground, half breadth. The dimension between the fenders is
# 1810 mm. At mirror height follow the A-pillar, not the mirror housing.
reference = [
    (400, 882),
    (450, 886),
    (500, 892),
    (550, 895),
    (600, 900),
    (650, 903),
    (680, 905),
    (700, 905),
    (725, 901),
    (750, 894),
    (775, 890),
    (800, 883),
    (825, 875),
    (850, 871),
    (875, 869),
    (900, 865),
    (925, 853),
    (950, 842),
    (975, 819),
    (1000, 791),
    (1050, 754),
    (1100, 734),
    (1150, 712),
    (1200, 688),
    (1250, 664),
    (1300, 637),
    (1360, 598),
    (1400, 566),
    (1420, 485),
]


def measure():
    dg = bpy.context.evaluated_depsgraph_get()
    edges = []
    for obj in bpy.context.scene.objects:
        if not obj.name.startswith(("Karoser • ana yüzey", "Tavan • camlar", "Çamurluk kıvrımı")):
            continue
        ob = obj.evaluated_get(dg)
        vs = np.array([ob.matrix_world @ v.co for v in ob.data.vertices]) * 1000
        edges.append(vs[np.array([e.vertices[:] for e in ob.data.edges])])
    if len(edges) != 6:
        raise ValueError("Missing W205 shell, roof or arch surfaces")
    a, b = np.concatenate(edges).transpose(1, 0, 2)
    rows = []
    for height, radius in reference:
        keep = (a[:, 2] < height) != (b[:, 2] < height)
        av, bv = a[keep], b[keep]
        cuts = av + (bv - av) * ((height - av[:, 2]) / (bv[:, 2] - av[:, 2]))[:, None]
        x = cuts[:, 0]
        if abs(x.min() + x.max()) > 1:
            raise ValueError(f"Asymmetric shell at {height} mm")
        width = float(np.ptp(x))
        rows.append(dict(height=height, target=2 * radius, actual=round(width, 1)))
    return rows


def verify():
    rows = measure()
    peak = max(rows, key=lambda row: row["actual"])
    mean = np.mean([abs(row["actual"] - row["target"]) for row in rows])
    print(f"Max envelope {peak['actual']} mm at {peak['height']} mm, sampled width MAE {mean:.1f} mm")
    if not (640 <= peak["height"] <= 730 and abs(peak["actual"] - 1810) < 6):
        raise ValueError("W205 wheel arch width or peak height out of range")
    for row in rows:
        if abs(row["actual"] - row["target"]) > 24:
            raise ValueError(f"W205 elevation outside tolerance {row}")
    return rows


if __name__ == "__main__":
    out = Path(__file__).resolve().parents[2] / "test-results/W205"
    out.mkdir(exist_ok=True, parents=True)
    (out / "sections.json").write_text(json.dumps(verify(), indent=2))
