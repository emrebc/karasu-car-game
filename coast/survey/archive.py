"""Package the tested offline viewer and the exchangeable 3DGS model."""

from pathlib import Path
from shutil import copyfile
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".local/coast/survey"
OUT = ROOT / "play/Yali-Saha"

files = ["index.html", "Yali-bati.ply", "saha.json", "KAYNAKLAR.txt", "LISANSLAR.txt"]
for source, target in [("junction.png", "Kavsak.png"), ("panel.png", "Kopru-ayagi.png")]:
    if (CACHE / source).stat().st_mtime < (OUT / "index.html").stat().st_mtime:
        raise RuntimeError("Run node coast/survey/check.mjs first")
    copyfile(CACHE / source, OUT / target)
    files.append(target)

with ZipFile(OUT / "Yali-Saha.zip", "w", ZIP_DEFLATED) as archive:
    for name in files:
        archive.write(OUT / name, "Yali-Saha/" + name)

with ZipFile(OUT / "Yali-Saha.zip") as archive:
    assert archive.testzip() is None
    print("Verified", len(archive.namelist()), "entries")
