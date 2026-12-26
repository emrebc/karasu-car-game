"""Offline review of every road piece. Proximity is not an address match."""
import json
from html import escape
from pathlib import Path

from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

root = Path(__file__).resolve().parents[2]
w = json.loads((root / "public/world/yali.json").read_text())
places = w["places"]
points = [Point(p["x"], p["z"]) for p in places]
index = STRtree(points)
rows = []
used = set()
covered = 0
for road in sorted(w["roads"], key=lambda r: (r["name"] or "～", r["id"])):
    line = LineString(road["points"])
    mid = line.interpolate(.5, normalized=True)
    lat, lon = f"{41.11-mid.y/111063:.6f}", f"{30.69+mid.x/83995:.6f}"
    links = {
        "OSM": f"https://www.openstreetmap.org/way/{road['id']}",
        "Google": f"https://www.google.com/maps/search/?api=1&query={lat},{lon}",
        "Street View": f"https://www.google.com/maps/@?api=1&map_action=pano&viewpoint={lat},{lon}",
        "Yandex": f"https://yandex.com.tr/maps/?ll={lon},{lat}&z=18",
    }
    links = " · ".join(f'<a href="{escape(v)}" target="_blank" rel="noopener">{k}</a>' for k,v in links.items())
    hits = sorted((line.distance(points[i]),i) for i in index.query(line, predicate="dwithin",distance=50))
    covered += bool(hits)
    names = []
    for d,i in hits:
        used.add(i)
        p = places[i]
        src = "Overture · yaklaşık" if p.get("approximate") else "OSM"
        names.append(f'{escape(p["name"])} <small>{d:.0f} m · {src}</small>')
    title = escape(road["name"] or "Adsız yol")
    rows.append(f'<tr><td><b>{title}</b> <small>#{road["id"]} · {line.length:.0f} m</small><br>{links}</td><td>{"<br>".join(names) or "—"}</td></tr>')
out = root / "play/SokakTaramasi.html"
out.parent.mkdir(exist_ok=True)
out.write_text("""<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Karasu · Sokak taraması</title><style>
body{background:#101920;color:#edf3f4;font:16px/1.7 system-ui;max-width:1100px;margin:auto;padding:4%}
a{color:#79ddcd;font-size:14px}small,p{color:#aabec8}td{border-top:1px solid #31444d;vertical-align:top;padding:1em 0}
td:first-child{width:45%;padding-right:1em}input{box-sizing:border-box;width:100%;padding:1em;font:inherit;position:sticky;top:0}table{width:100%}
</style><h1>Karasu · Yalı Mahallesi</h1>""" +
f"""<b>{len(rows)} yol parçası · {covered} parçanın yakınında toplam {len(used)} farklı kayıt</b>
<p>Yol eksenine en fazla 50 m mesafedeki noktalar. Yakınlık adres veya açık işletme teyidi değildir.
Bağlantılar yol parçasını incelemek içindir. Her noktada panorama olmayabilir.
© OpenStreetMap katkıcıları (ODbL) · Overture Maps Places 2026-12-16.0 (Meta, Microsoft, Uberall, AllThePlaces, Overture, Foursquare).</p>
<input type="search" placeholder="Yol veya işletme ara" aria-label="Yol veya işletme ara"><table>""" +
"".join(rows) + """</table><script>
const clean=s=>s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i')
const rows=[...document.querySelectorAll('tr')].map(el=>[el,clean(el.textContent)])
document.querySelector('input').oninput=e=>{const q=clean(e.target.value.trim());for(const [el,s] of rows)el.hidden=!s.includes(q)}
</script></html>""")
print(len(rows),covered,len(used))
