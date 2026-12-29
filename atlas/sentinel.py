"""Re-sample the source RGB pixels for the new footprints, only retain classifications."""

import sys, gzip, json
from pathlib import Path

sys.path.insert(0, "tools/gis")
import roof, numpy as np

work = Path(".local/atlas")
work.mkdir(parents=True, exist_ok=True)
rgb = work / "TCI.npz"
if not rgb.exists():
    np.savez_compressed(rgb, data=np.stack(roof.download()))
houses = json.loads(Path("atlas/gis/world.json").read_text())["buildings"]
roof.CACHE = Path("atlas/roofs.json.gz")


def save(path, obj):
    path.write_bytes(
        gzip.compress(json.dumps(obj, separators=(",", ":")).encode(), mtime=0)
    )


roof.stats(houses, save, np.load(rgb)["data"])
for b in houses:
    b.pop("roofColor", None)
roof.apply(houses)
print("Sentinel", sum("roofColor" in b for b in houses))
