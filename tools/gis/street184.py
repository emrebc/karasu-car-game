"""Rebuild the 184th Street supplement from the pinned Microsoft tile.

Only the lots reviewed along this street. Preserve the original snapshot,
remove overlap with the game road envelope and leave an extra pavement strip.
"""
from pathlib import Path
import gzip
import json
from shapely.geometry import Polygon, LineString

ROOT = Path(__file__).resolve().parents[2]
world = json.loads((ROOT / "public/world/yali.json").read_text())
view = []
for road in world["roads"]:
    path = LineString(road["points"])
    if path.distance(LineString([(690,310),(858,386),(910,283)])) < 88:
        view.append((path, road["width"]*0.5))
buildings = {b["id"]: Polygon(b["points"]) for b in world["buildings"]}
heights = {71907: 9.46, 10055: 8.83, 36525: 12.6, 60822: 10.2, 43044: 2.85}
extra = []
with gzip.open(ROOT / "tools/gis/snapshot/footprints.json.gz") as tile:
    for record,ring,_ in json.load(tile):
        if record not in heights:
            continue
        p = Polygon([((lon-30.69)*83995,(41.11-lat)*111063) for lon,lat in ring])
        before=p.area
        for path, radius in view:
            if p.distance(path) < radius+1.48:
                p=p.difference(path.buffer(radius+1.48))
        p=p.simplify(0.1)
        assert p.geom_type=="Polygon" and p.is_valid and p.area>before*0.50
        assert all(p.distance(line) >= r+1.35 for line,r in view)
        assert -record not in buildings and all(not p.intersects(q) for q in buildings.values())
        buildings[-record]=p
        extra.append(dict(id=-record, source="Microsoft", estimated=True, height=heights[record],
                    heightSource="184:estimate", kind="shed" if record==43044 else "apartments",
                    points=[[round(a,3),round(b,3)] for a,b in p.exterior.coords[:-1]]))
assert len(extra)==len(heights)
(ROOT/'src/map/street184.json').write_text(json.dumps(extra,indent=2)+'\n')
