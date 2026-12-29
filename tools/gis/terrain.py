"""Offline Yalı terrain. Run with .venv/bin/python tools/gis/terrain.py."""
from __future__ import annotations

import argparse
import hashlib
import io
import json
from pathlib import Path

import numpy as np
import shapely
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path(__file__).with_name("terrain-N41E030.npz")
DISTRICT = ROOT / "district"
PREFIX = "Copernicus_DSM_COG_10_N41_00_E030_00_"
BASE = f"https://copernicus-dem-30m.s3.amazonaws.com/{PREFIX}DEM/"
CHECKSUMS = {
    "DEM": "5a703118a551df14e3ce506baf130f5243874dce5f3d4032802b23c9b9f394c7",
    "HEM": "2d48492ee83e51df0c1b74b034b04cbd290873fc9e5b257569de43885eb2ab38",
    "WBM": "c2d04c70dc17fed139c1aa442b82d0c01288389f87002965a00195d8f61c5ad7",
    "EDM": "86e4d8742c7a8b448d08f4485e9d036c3b0006fde49e57a45a4a860857f03319",
}
# WGS 84 point raster. Pixel (0,0) is exactly 30°E, 42°N. Crop with a
# guard band around both the displayed district and its padded terrain.
CROP = (2325, 3100, 2635, 3310)
X0, Z0, STEP, NX, NZ = -3200, -2640, 20, 311, 265
CREDIT = ("produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and "
          "© Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS "
          "by the European Union and ESA; all rights reserved.")
NOTICE = ("Yasa veya yetki devri uyarınca Copernicus programından sorumlu kuruluşlar, "
          "Copernicus WorldDEM-30 verilerinin herhangi bir kullanımından dolayı sorumluluk kabul etmez.")
LICENSE = ("https://dataspace.copernicus.eu/sites/default/files/media/files/2025-06/"
           "copernicus_contributing_mission_data_access_v2_cop_dem_licenses.pdf")
REGISTRY = "https://registry.opendata.aws/copernicus-dem/"


def source_url(key):
    folder = "" if key == "DEM" else "AUXFILES/"
    return f"{BASE}{folder}{PREFIX}{key}.tif"


def download():
    """Download only on request. Verify the full GeoTIFF before decoding."""
    import requests

    crops = {}
    for key, expected in CHECKSUMS.items():
        response = requests.get(source_url(key), timeout=45)
        response.raise_for_status()
        raw = response.content
        if hashlib.sha256(raw).hexdigest() != expected:
            raise ValueError(f"{key} has changed since the pinned release")
        with Image.open(io.BytesIO(raw)) as image:
            geo = image.tag_v2
            assert image.size == (3600, 3600)
            assert geo[33922] == (0, 0, 0, 30, 42, 0)
            assert geo[33550] == (1 / 3600, 1 / 3600, 0)
            keys = np.array(geo[34735][4:]).reshape(-1, 4)
            assert any(tuple(row) == (1025, 0, 1, 2) for row in keys)  # PixelIsPoint
            crops[key] = np.array(image.crop(CROP))
        print(key, len(raw), "bytes, SHA256 OK")
    np.savez_compressed(CACHE, **crops, crop=CROP, credit=CREDIT, notice=NOTICE,
                        license=LICENSE, sources=[source_url(k) for k in crops])


def read(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))


def coordinates():
    left, top, right, bottom = CROP
    x = (np.arange(left, right) - 2484) * (83995 / 3600)
    z = (np.arange(top, bottom) - 3204) * (111063 / 3600)
    return np.meshgrid(x, z)


def geometry(data):
    coast = data["coast"]
    shore = shapely.LineString(coast)
    land = shapely.Polygon(coast + [[coast[-1][0], 4500], [coast[0][0], 4500]])
    border = shapely.Polygon(data["boundary"])
    assert land.is_valid and border.is_valid and shore.is_simple
    return shore, land, border


def blur(values, sigma):
    """Separable Gaussian, with physical distances on the native point grid."""
    for axis, step in [(0, 111063 / 3600), (1, 83995 / 3600)]:
        radius = int(np.ceil(3 * sigma / step))
        offsets = np.arange(-radius, radius + 1) * step
        kernel = np.exp(-0.5 * (offsets / sigma) ** 2)
        values = np.apply_along_axis(lambda v: np.convolve(v, kernel / kernel.sum(), "same"), axis, values)
    return values


def sample(grid, i, j):
    """Bilinear sampling by fractional grid column and row, clamped at the edges."""
    v, u = grid.shape
    i, j = np.clip(i, 0, u - 1), np.clip(j, 0, v - 1)
    a, b = np.minimum(i.astype(int), u - 2), np.minimum(j.astype(int), v - 2)
    fx, fz = i - a, j - b
    return ((grid[b, a] * (1 - fx) + grid[b, a + 1] * fx) * (1 - fz) +
            (grid[b + 1, a] * (1 - fx) + grid[b + 1, a + 1] * fx) * fz)


def footprint_cover(data, x, z):
    raw = data["buildings"] + read("src/map/street184.json")
    structures = shapely.union_all([shapely.Polygon(f["points"]) for f in raw])
    shapely.prepare(structures)
    # A 5×5 lattice over one native DSM cell estimates the occupied fraction.
    return sum(shapely.contains_xy(structures, x + i * 83995 / 18000, z + j * 111063 / 18000)
               for i in range(-2, 3) for j in range(-2, 3)) / 25


def terrain(data, source):
    x, z = coordinates()
    shore, land, border = geometry(data)
    d = source["DEM"].astype(float)
    e = source["HEM"].astype(float)
    assert np.array_equal(source["crop"], CROP) and d.shape == x.shape
    # Unedited, non-water source points with a valid error indicator.
    # Exclude probable roofs. Give lightly occupied cells less weight.
    cover = footprint_cover(data, x, z)
    dry = shapely.contains_xy(land, x, z)
    clean = dry & (source["WBM"] == 0) & (source["EDM"] == 1) & (e > 0) & np.isfinite(d)
    usable = clean & (cover < 0.2)
    quality = usable * np.exp(-10 * cover) / (1 + (e / 0.6)**2)
    # Robust normalized Gaussian regression. Asymmetric residual weights
    # favor the lower surface in the presence of roofs, tree canopy and masts.
    weight = quality
    for sigma in (105, 90, 85, 80):
        support = blur(weight, sigma)
        model = blur(weight * d, sigma) / np.maximum(1e-12, support)
        delta = d - model
        threshold = np.where(delta > 0, 1.05, 3.0)
        weight = quality / (1 + (delta / threshold)**2)
    # Where only an offshore mask or a narrow quay survives, support can be
    # sparse. Broaden the fit there only. No terrain values come from sea zeros.
    far = blur(quality, 180)
    fallback = blur(quality * d, 180) / np.maximum(1e-12, far)
    blend = np.clip(support / 0.003, 0, 1)
    base = model * blend + fallback * (1 - blend)
    gx, gz = np.meshgrid(X0 + np.arange(NX) * STEP, Z0 + np.arange(NZ) * STEP)
    land_nodes = shapely.contains_xy(land, gx, gz)
    distance = shapely.distance(shapely.points(gx, gz), shore)
    i, j = (gx - x.min()) * 3600 / 83995, (gz - z.min()) * 3600 / 111063
    assert i.min() > 0 and j.min() > 0 and i.max() < x.shape[1]-1 and j.max() < x.shape[0]-1
    resolved = sample(base, i, j)
    # Smooth modeled transition at the current shoreline. The first metres
    # are kept very low to control interpolation spill onto the water.
    r = np.clip((distance - 9) / 105, 0, 1)
    ramp = r * r * (3 - 2 * r)
    result = np.where(land_nodes, np.maximum(0, resolved) * ramp, 0).round(3)
    inside = shapely.contains_xy(border, gx, gz) & land_nodes
    observed = shapely.contains_xy(border, x, z) & clean
    indicators = {
        "sourceDryPoints": int(observed.sum()),
        "afterFootprintMask": int((observed & usable).sum()),
        "sourceHemP50m": round(float(np.median(e[observed])), 2),
        "sourceHemP95m": round(float(np.percentile(e[observed], 95)), 2),
        "sourceDsmMinMaxM": [round(float(op(d[observed])), 2) for op in [np.min, np.max]],
        "modeledLandMinMaxM": [round(float(op(result[inside])), 2) for op in [np.min, np.max]],
        "gridMinMaxM": [round(float(op(result)), 2) for op in [np.min, np.max]],
    }
    assert np.all(np.isfinite(result)) and (result[~land_nodes] == 0).all()
    assert result.shape == (NZ, NX)
    return result, indicators


def height(grid, xy):
    x, z = np.asarray(xy).T
    assert X0 <= x.min() and x.max() <= X0 + STEP * (NX - 1)
    assert Z0 <= z.min() and z.max() <= Z0 + STEP * (NZ - 1)
    return sample(grid, (x - X0) / STEP, (z - Z0) / STEP)


def profile(data, grid):
    # Equal-distance samples along each existing road, incl. both ends.
    # Grades are displayed model diagnostics only. No surveyed grades available.
    roads, pilot = [], []
    for road in data["roads"]:
        line = shapely.LineString(road["points"])
        stations = np.linspace(0, line.length, max(2, int(np.ceil(line.length / 10)) + 1))
        xy = shapely.get_coordinates(shapely.line_interpolate_point(line, stations))
        h = height(grid, xy)
        grade = np.abs(np.diff(h) / np.diff(stations)) * 100
        roads.append((h, grade))
        if road["id"] in (214782187, 1568785083):
            pilot.append((h, grade))

    def summary(paths):
        y, slopes = [np.concatenate(group) for group in zip(*paths)]
        return {"segments": len(paths), "samples": len(y),
                "minMaxM": [round(float(y.min()), 2), round(float(y.max()), 2)],
                "absGradeP95Pct": round(float(np.percentile(slopes, 95)), 2),
                "absGradeMaxPct": round(float(np.max(slopes)), 2)}
    assert len(roads) == 495 and len(pilot) == 2
    shore = shapely.LineString(data["coast"])
    points = shapely.get_coordinates(shapely.line_interpolate_point(shore, np.arange(0, shore.length, 2)))
    shore_points = points[(points[:, 0] >= X0) & (points[:, 0] <= X0 + STEP * (NX - 1))]
    coast = height(grid, shore_points)
    return {"shoreMaxM": round(float(coast.max()), 3), "modeledRoads": summary(roads),
            "modeled184": summary(pilot)}


def file_hash(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def output():
    district = read("public/world/yali.json")
    with np.load(CACHE, allow_pickle=False) as source:
        grid, stats = terrain(district, source)
    stats.update(profile(district, grid))
    assert stats["shoreMaxM"] < 0.03
    assert stats["modeledRoads"]["minMaxM"][0] > 0
    assert stats["modeledRoads"]["absGradeMaxPct"] < 5
    assert stats["modeledLandMinMaxM"][1] > 1
    files = [CACHE, ROOT / "public/world/yali.json", ROOT / "src/map/street184.json"]
    metadata = {
        "x0": X0, "z0": Z0, "step": STEP, "nx": NX, "nz": NZ,
        "heights": grid.ravel().tolist(),
        "units": "m", "order": "heights[j * nx + i] at x=x0+i*step east, z=z0+j*step south",
        "center": [41.11, 30.69], "datum": "EGM2008 source heights, local sea surface at 0 m",
        "source": "Copernicus DEM GLO-30 Public, 2021 release, N41E030",
        "nativeArcsec": 1, "nativeStepM": [round(83995/3600, 3), round(111063/3600, 3)],
        "urls": {k: source_url(k) for k in CHECKSUMS},
        "inputsSha256": {str(f.relative_to(ROOT)): file_hash(f) for f in files},
        "snapshot": district["snapshot"], "license": LICENSE,
        "credit": CREDIT, "notice": NOTICE,
        "coastCredit": "© OpenStreetMap contributors, ODbL 1.0 · Microsoft Global ML Building Footprints, CDLA Permissive 2.0",
        "estimated": True,
        "method": "DSM + HEM, WBM, EDM. Building coverage mask, asymmetric robust Gaussian smoothing and bilinear resampling. Modeled shoreline ramp 9–114 m inland.",
        "uncertainty": "All terrain, road profiles and slopes are estimates. HEM describes source interferometry only. No surveyed ground controls or verified local accuracy.",
        "stats": stats
    }
    notes = f"""Karasu · Yalı Mahallesi / Arazi modeli
Copernicus DEM GLO-30 Public, 2021 sürümü, N41E030
{CREDIT}

{NOTICE}
Bu çalışma bağımsızdır. Copernicus, ESA, sağlayıcı ve lisans veren kuruluşlar tarafından onaylanmış değildir.
Yeniden dağıtımda kaynak, sorumluluk ve kullanım koşullarını sonraki kullanıcılara aktarın.
Copernicus WorldDEM-30 kullanım lisansı, madde 6
{LICENSE}

Copernicus Digital Elevation Model (DEM) was accessed on 2026-12-27 from {REGISTRY}
GeoTIFF metadata and file layout https://copernicus-dem-30m.s3.amazonaws.com/readme.html
{chr(10).join(source_url(k) for k in CHECKSUMS)}

© OpenStreetMap contributors, ODbL 1.0
https://www.openstreetmap.org/copyright
https://www.openstreetmap.org/relation/11174169
https://opendatacommons.org/licenses/odbl/1-0/
Microsoft Global ML Building Footprints, Türkiye 120323233, CDLA Permissive 2.0
https://github.com/microsoft/GlobalMLBuildingFootprints
https://cdla.dev/permissive-2-0/
Kaynak mahalle verisi {district["snapshot"]} tarihli yerel OSM kesiti ve Microsoft izleriyle birleştirildi.

Yüzey modeli çatı ve ağaçları da içerir. Su, düzenlenmiş pikseller ve yoğun yapı alanları filtrelendi.
Seyrek yapı alanları ve yüksek HEM değerleri daha düşük ağırlık aldı. Çok ölçekli yumuşatma uygulandı.
EGM2008 kaynak kotları 20 m aralıklı oyun ızgarasına aktarıldı. Kaynak örnek aralığı yaklaşık 23 × 31 m.
Deniz kotu 0 m sabitlendi. Kıyıdan karaya 9–114 m arasındaki geçiş modellendi.
Tüm arazi kotları ve yol eğimleri tahminidir. Bağımsız jeodezik saha ölçümü yoktur.
Kaynak HEM göstergesi yüzey modelinin radar belirsizliğiyle ilgilidir. Zemin doğruluğunu kanıtlamaz.
Arazi ölçümü, mühendislik, can güvenliği ve taşkın analizi için kullanılamaz.
"""
    return {DISTRICT / "terrain.json": json.dumps(metadata, ensure_ascii=False, allow_nan=False,
                                                 separators=(",", ":")) + "\n",
            DISTRICT / "terrain-attribution.txt": notes}, stats


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    mode = cli.add_mutually_exclusive_group()
    mode.add_argument("--refresh", action="store_true", help="fetch pinned AWS rasters and replace local crop")
    mode.add_argument("--check", action="store_true", help="rebuild in memory and verify current outputs")
    args = cli.parse_args()
    if args.refresh:
        download()
    files, stats = output()
    print(json.dumps(stats, indent=2))
    for path, value in files.items():
        if path.exists() and path.read_bytes() == value.encode("utf-8"):
            print(path.name, "verified")
        elif args.check:
            raise ValueError(f"Regenerate {path.name}")
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(value, encoding="utf-8")
            print(path.name, "written")


if __name__ == "__main__":
    main()
