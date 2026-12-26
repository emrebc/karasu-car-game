"""Audit Yalı's point, site and footprint identities without moving any source geometry."""

import gzip
import json
import re
import unicodedata
from argparse import ArgumentParser
from collections import Counter, defaultdict
from pathlib import Path

from shapely import LineString, Point, Polygon

ROOT = Path(__file__).resolve().parents[2]
SNAP = ROOT / "tools/gis/snapshot"
ATLAS = ROOT / "src/map"
DOC = ROOT / "docs/footprint-audit.json"


def read(path):
    return json.loads(gzip.decompress(path.read_bytes()) if path.suffix == ".gz" else path.read_bytes())


def fold(s):
    text = unicodedata.normalize("NFKD", s.casefold().replace("ı", "i"))
    return " ".join(re.findall(r"[a-z0-9]+", text.encode("ascii", "ignore").decode()))


def address_parts(s):
    """Conservative road and house labels. Never strip trailing letters for a unit match."""
    text = re.sub(r"(?<=\d)/(?=\d)", "q", s.casefold().replace("ı", "i"))
    text = re.sub(
        r"^(yali mahallesi|yali mah|yali,|yeni hayat guzellik,)", "", text.replace("i\u0307", "i")
    )
    text = text.replace(" nolu sok", " sok")
    m = re.search(r"^\W*(.{1,35}?)\s*\.?\s*\b(caddesi|cad|cd|sk|sokak|sok)\b(.*)", text)
    if not m:
        return "", ""
    street = fold(m[1].replace("q", "/")) + (" sokak" if m[2].startswith("s") else " caddesi")
    tail = re.split(r"\bno\b", m[3])[-1]
    n = re.match(r"^[\s.:,-]*(\d+(?:q\d+)*(?:\s*[-/]?\s*[a-z]{1,2}\b)?)(?![a-z0-9])", tail)
    return street, re.sub(r"[/\s]", "", n[1]).replace("q", "/") if n else ""


def school(key):
    return f"https://{key}.meb.k12.tr/tema/iletisim.php"


def satso(number):
    return next(a["source"] for a in registry if f"/firma/{number}/" in a["source"])


def reviewed():
    # Exact source identity is resolved once, then assertions check the reviewed geometry.
    # Maximum offset is a regression check for each decision, never an acceptance heuristic.
    return {
        "osm:node/7594497693": (
            -33482,
            0.5,
            "https://com.com.tr/sakarya/karasu/tutuncu",
            "OSM işareti cepheden 27 cm uzakta. Adres dizini ve Foursquare Doğu Karadeniz 92 veriyor. 96 ve 98'in hemen batısındaki ilk cephe. Yol üzerindeki tekrar bağlanmadı.",
        ),
        "overture:f983618a-9349-4981-88f2-f08ba9c3f59c": (  # Hilal Can Veteriner Kliniği
            -25094,
            1,
            "https://veterinex.com/en/clinic/hilal-can-veteriner-klinigi-veteriner-hekim-gencer-gulden",
            "Barbaros 23/A adresi ve veteriner dizini noktası aynı yapıyı gösteriyor. Dizin işareti iz içinde, Overture noktası kenardan 0,6 m uzakta.",
        ),
        "overture:a0a40a8c-1584-4ce8-9aa5-6703d2031c25": (  # Lassa
            997646809,
            0,
            "https://www.otopratik.com.tr/otopratik-eyupoglu-ticaret-oto-servis",
            "İstanbul 62 Sanayi Yolu üzerinde Eyüpoğlu bayisi. Overture noktası tek yapı içinde ve diğer izler 35 m ötede. Tabelanın güncel markası teyitsiz.",
        ),
        "osm:way/263649278": (  # Karasu Atatürk Anadolu Lisesi
            -15336,
            0,
            school("kaal54"),
            "Ankara 52 adresi ve MEB işaretiyle eşleşen 1.443 m² ana yapı. OSM okul alanı 263649278 içindeki diğer iz 36 m².",
        ),
        "osm:way/279627952": (  # Yalı İlkokulu
            -46365,
            0,
            school("yaliilkokulu"),
            "180. Sokak 4 adresi MEB ile aynı. OSM 279627952 okul alanında tek yapı, alan merkezi de iz içinde.",
        ),
        "osm:way/992697909": (  # Şehit Ferhat Sözer İlkokulu
            997240217,
            6,
            school("sehitferhatsozerilkokulu"),
            "Sahil 25 adresli 992697909 yerleşkesinde okul türü taşıyan tek yapı. Ortak ana bina eşleşmesi, giriş belirsiz.",
        ),
        "overture:3a62ecc3-b34d-4682-9517-1fa7850fb140": (  # Şehit Ferhat Sözer Ortaokulu
            997240217,
            9,
            school("sfsortaokulu"),
            "MEB işareti OSM okul izinin içinde. Sahil 25 aynı yerleşkedeki ilkokulla ortak adres.",
        ),
        "meb:karasugazi": (  # Gazi İlkokulu
            -42291,
            24,
            school("karasugazi"),
            "İki okul Işık Sitesi'ndeki aynı yerleşkeyi kullanıyor. Ortaokulun MEB noktası ana izin kenarında. İlkokulun işareti 24 m batıda, kapı teyitsiz.",
        ),
        "overture:30b95e6f-cbb6-47e7-bc44-5b97724bfbb8": (  # Gazi Ortaokulu
            -42291,
            2,
            school("karasugaziortaokulu"),
            "Işık Sitesi yanındaki 612 m² yapı. MEB ve Overture işaretleri aynı izin kenarına 0,5 ve 1,4 m uzaklıkta. İkinci aday 57 m uzakta.",
        ),
        "meb:karasuzubeydehanim": (  # Karasu Zübeyde Hanım Anaokulu
            -46723,
            0,
            school("karasuzubeydehanim"),
            "MEB iletişim sayfasındaki 153. Sokak 5 işareti tek yapının 9,5 m içinde. Diğer tabanlar en az 13 m uzakta.",
        ),
        "overture:5ca2e238-1916-4fc7-8616-d8d9c6aedbaf": (  # Mevlana Cami
            992697888,
            21,
            "https://www.nerede360.com/firma-mevlana-cami-245803",
            "OSM cami türü ile örtüşen tek yerel iz. İstanbul 112 dizin işareti bu izden 6 m, Overture işareti 20 m uzakta. Sokak adresleri farklı.",
        ),
        "overture:cb301da6-8526-49f2-a5d0-8d96c4b8c32d": (  # Hamide Baş Cami
            991629370,
            40,
            "https://www.nerede360.com/firma-hamide-bas-cami-245749",
            "234. Sokak 96 işareti OSM cami izinin kenarından 0,7 m uzakta. Overture noktasına daha yakın konut elendi.",
        ),
        "overture:72e97e07-085a-4e7d-926d-3160fc097441": (  # KarPet Veteriner Kliniği
            997960305,
            0,
            "https://rksworld.com/firma/sakarya/karasu/karpet-veteriner-klinigi",
            "Plaj 65/A Demirali Ekşioğlu Sitesi işareti yapı içinde. Aynı adresin 65B bölümünde ikinci işletme kaydı var. Diğer izler 51 m ötede.",
        ),
        "overture:3a3b752a-5a30-4d2b-b5c4-946c22026130": (  # Diamond Yapı
            997960305,
            2,
            satso(32497),
            "SATSO Demirali Ekşioğlu Sitesi Plaj 65B. 65/A ile aynı bina önünde, Overture işareti izden 1,6 m uzakta. Ayrı dükkân.",
        ),
        "overture:c03d2cfb-a0f1-4e3d-8357-82f46fbeb3cf": (  # İsmail Sivişoğlu İnşaat
            1308588668,
            0,
            "https://www.ismailsivisoglu.com/iletisim",
            "Şirket adresi 96/A. Overture işareti 98/A ile kayıtlı yapının hemen batısındaki Doğu Karadeniz cepheli iz içinde. Ma2e ile ortak yapı, dükkân sırası bilinmiyor.",
        ),
        "overture:9a5f6748-79f4-4428-a104-2d7530fe50c2": (  # A101 Yalı Mahallesi
            997240216,
            0,
            satso(36678),
            "SATSO ve şube kaydında Sahil 44AC. AllThePlaces işareti sahil cephesindeki tek izin içinde. Şube dizininde mahalle farklı, giriş bilinmiyor.",
        ),
        "overture:ad8db369-18f2-48d2-8ca8-351d7378f872": (  # A101 Pazar Yeri
            997651840,
            0,
            "https://enyakinsubesi.com/a101/sakarya/pazar-yeri",
            "Fevzi Paşa 61 şube işareti tek izin 4 m içinde. Aynı numara banka şube listesinde de var. Oyun yolunun adı kayıtsız.",
        ),
        "overture:88f10a0c-1e5c-4fe9-b0ed-8a354cf08d2e": (  # Osman Usta Akçaabat Köfte Salonu
            991632030,
            0,
            "https://yandex.com.tr/maps/104757/karasu/house/Z0kYcA5iTUYEQFprfX1xd3tlYQ%3D%3D/",
            "Plaj 103B adres dizini işletmeyi aynı numarada gösteriyor. İşaret yapı içinde, 101 numaralı komşu yapı güneyde.",
        ),
        "overture:3b4fe28b-e530-4742-92b4-8e85dcecd65d": (  # Kanatçım
            991632029,
            0,
            "https://yandex.com.tr/maps/org/kanatcim/233000747780/",
            "Foursquare işareti Plaj 103B'nin hemen güneyindeki iz içinde. Adresler Plaj 101 üzerinde uyuşuyor. B ve D farkı nedeniyle bölüm bilinmiyor.",
        ),
        "overture:a459b46d-6bd9-4917-8b27-4512bbd2cec9": (  # Köfteci Serdar
            998097085,
            0,
            "https://tr.restaurantguru.com/Kofteci-Serdar-Karasu",
            "Plaj 75 restoran kaydı. Overture noktası 6,4 m içeride, restoran dizininin noktası aynı yapının 6,3 m batısında. Bina Plaj cephesinde.",
        ),
    }


# Exact pairs under multiple names. These are review flags, not merges.
pairs = [
    ("osm:node/7594497714", "overture:554d64e9-f0bf-4108-90cc-1eb4f6d78355"),
    ("osm:node/9056442782", "overture:5360d2e3-0f62-4d00-bc53-34460cb75d33"),
    ("osm:node/7594497693", "overture:b2b5770e-36af-4c25-9559-ef2d648d0976"),
    ("osm:node/5455056633", "overture:75acce7b-ed74-4573-8bab-c593c25b2af0"),
    ("osm:node/14246272029", "overture:b94ddf22-186a-452e-9b54-da634b9b28be"),
]


def exceptions():
    return {
        "İlkay Eczanesi": (
            "173. Sokak yerine Sahil 30B yayımlanıyor. Eski konum.",
            "https://www.eczaneler.gen.tr/eczane/sakarya-karasu-ilkay-eczanesi",
        ),
        "Eminoğulları Erzurum Cağ Kebabı": (
            "Dizinde kapanma uyarısı var. Eski konum.",
            "https://restaurantguru.com/Erzurum-Cag-Kebabi-Karasu",
        ),
        "Özpaş": (
            "Mağaza sayfasında farklı adres var. İkinci şube ve mahalle bilgisi ayrıca incelenmeli.",
            "https://www.ozpasmarket.com/ozpas-supermarket-karasu",
        ),
        "Burger King": (
            "Marka işareti iki yerel kayıttan yaklaşık 90 m batıda başka iz içinde.",
            "https://www.burgerking.com.tr/restoranlar-subeler/sakarya/karasu/sakarya-karasu",
        ),
        "Tavuk Dünyası": (
            "OSM ile Overture konumları farklı blokları gösteriyor.",
            "https://yandex.com.tr/maps/org/tavuk_dunyasi/144529811795/",
        ),
        "Karasu Mesleki Eğitim Merkezi": (
            "MEB işareti ve Overture noktası ayrı yapılarda. Sanayi Camii noktasına da çok yakın.",
            school("karasumesem"),
        ),
        "Karasu Sanayi Camii": (
            "Aynı yapı için MEB konum kaydı var. İbadethane türü doğrulanmadı.",
            school("karasumesem"),
        ),
        "Ceylan Group": (
            "Lozan Caddesi adıyla kayıtlı yol yaklaşık 103 m uzakta.",
            "https://firmarehberim.com/ceylan-group-karasu",
        ),
        "Karasu Riva otel": (
            "Plaj 50/1 doğrulandı. Harita işareti birden fazla bina arasında.",
            "https://www.karasurivaotel.com/iletisim",
        ),
        "McDonald's": ("Aynı adlı iki kaynak noktası yaklaşık 152 m aralıklı.", satso(38276)),
        "Şok": (
            "Yalnızca Doğu Karadeniz 112 şubesi için kapanma bildirimi var.",
            "https://yandex.com.tr/maps/org/sok/1275629456/",
        ),
    }


def resolve_points(by_id):
    links = {}
    for source, (bid, limit, url, reason) in reviewed().items():
        p = by_id[source]
        assert "buildingId" not in p and bid in footprints, source
        assert footprints[bid].distance(point(p)) <= limit, source
        if p["kind"] == "mosque":
            assert buildings[bid].get("kind") == "mosque", source
        if source.startswith("osm:way/"):
            assert buildings[bid]["zoneId"] == int(source.split("/")[1]), source
        links[p["source"]] = {"buildingId": bid, "reason": reason, "url": url}
    return links


def point(p):
    return Point(p["x"], p["z"])


def source_url(p):
    origin, key = p["source"].split(":", 1)
    if origin == "osm":
        return "https://www.openstreetmap.org/" + key
    if origin == "meb":
        return school(key)
    if origin == "turcev":
        return "https://www.mavibayrak.org.tr/turkiye/plaj.aspx?plaj_refno=" + key
    return "https://docs.overturemaps.org/guides/places/"


# Extra rows do not appear in the original archive. These dataset fields were
# checked against Places 2026-12-16.0 and can be verified again with --parquet.
RESEARCH_PROVIDERS = {
    "16be806f-af06-45ed-8c35-8d8f1128d3e0": "AllThePlaces",
    "27cbc03b-720c-4575-80c6-cab7b923d168": "AllThePlaces",
    "9a5f6748-79f4-4428-a104-2d7530fe50c2": "AllThePlaces",
    "ad8db369-18f2-48d2-8ca8-351d7378f872": "AllThePlaces",
    "6550a918-cc26-464b-830b-c212e5b05bc0": "AllThePlaces",
    "db79e799-681f-43ef-a209-50661b8f7a9c": "meta",
    "b6c21dad-b5ff-4eb0-be96-530402f4ef40": "meta",
    "02b70a29-0579-4b70-b1ac-21ca629a618c": "meta",
    "c03d2cfb-a0f1-4e3d-8357-82f46fbeb3cf": "meta",
    "fddab9e1-ff08-4095-863c-16ae671114ee": "meta",
    "e8490258-2c73-4c34-8377-d90ec446278e": "Foursquare",
    "993054bc-95fb-4f61-8b1e-7bc1ab934220": "meta",
    "1c486d47-6b38-4c9b-a908-fe48b058d7a7": "meta",
    "3a3b752a-5a30-4d2b-b5c4-946c22026130": "meta",
    "4a7aa349-143d-49bd-a495-cf1440335f67": "Foursquare",
}


def providers(places, parquet):
    index = {}
    osm = read(SNAP / "poi-osm.json.gz")
    for kind, oid, x, z, _ in osm["rows"]:
        index[f"osm:{kind}/{oid}"] = (Point(x, z), ["OSM"])
    rows = read(SNAP / "poi-overture.json.gz")["rows"] + read(SNAP / "street-review.json")
    for p, names in rows:
        index[p["source"]] = (point(p), sorted(names))
    for p in read(ATLAS / "yali-research.json"):
        if p["source"].startswith("overture:"):
            supplier = RESEARCH_PROVIDERS[p["source"].split(":")[1]]
            labels = sorted(["Overture", supplier])
        else:
            labels = ["MEB" if p["source"].startswith("meb:") else "TÜRÇEV"]
        index[p["source"]] = (point(p), labels)
    if parquet:
        import geopandas as gp

        df = gp.read_parquet(parquet)
        for p in places:
            key = p["source"]
            if not key.startswith("overture:"):
                continue
            row = df.loc[key.split(":")[1]]
            actual = Point((row.geometry.x - 30.69) * 83995, (41.11 - row.geometry.y) * 111063)
            assert actual.distance(point(p)) <= 0.008, key
            assert row.operating_status not in ("permanently_closed", "temporarily_closed"), key
            assert index[key][1] == sorted({s["dataset"] for s in row.sources}), key
    for p in places:
        assert index[p["source"]][0].distance(point(p)) < 0.01, p["name"]
    return {k: v[1] for k, v in index.items()}


# Independent public map pins used only to test footprint assignments.
# Several represent school gates or address centroids, not entrance measurements.
REVIEW_PINS = {
    "Karasu Atatürk Anadolu Lisesi": (41.1003332396821, 30.70297023429407),
    "Yalı İlkokulu": (41.10392383853728, 30.698220812536405),
    "Şehit Ferhat Sözer İlkokulu": (41.108370016299524, 30.688665820822962),
    "Şehit Ferhat Sözer Ortaokulu": (41.10783352795712, 30.688763680593446),
    "Gazi Ortaokulu": (41.100268561113666, 30.711333362002506),
    "Mevlana Cami": (41.10595564935283, 30.687433741120778),
    "Hamide Baş Cami": (41.09899207875381, 30.708685664519734),
    "Hilal Can Veteriner Kliniği": (41.1070397, 30.6946515),
    "Karasu Mesleki Eğitim Merkezi": (41.10975137620086, 30.67501625194086),
    "Burger King": (41.103434, 30.710616),
    "Köfteci Serdar": (41.10334300, 30.69216790),
    "Karasu KOC ***": (41.1096032, 30.6907518),
    "Essen": (41.1006646, 30.6927867),
    "Komagene": (41.1010864, 30.6927006),
}


def audit(p, others, links, provider):
    pos, key = point(p), p["source"]
    assert boundary.covers(pos), key
    near = sorted((poly.distance(pos), bid) for bid, poly in footprints.items())
    (dist, closest), (other_dist, _) = near[:2]
    old = p.get("buildingId")
    if old is not None:
        assert footprints[old].covers(pos) and other_dist > 0, key
    decision = links.get(key)
    bid = decision["buildingId"] if decision else old
    label = p["name"]
    check_name = {
        "Burger King Karasu": "Burger King",
        "Tavuk Dünyası Karasu Cadde": "Tavuk Dünyası",
    }.get(label, label)
    flag = exceptions().get(check_name) if label != "Şok" or key == "osm:node/7594496577" else None
    if old is not None:
        status = "osm-footprint" if key == f"osm:way/{old}" else "osm-node"
        reason = (
            "OSM yapı kimliği doğrudan eşleşti."
            if status == "osm-footprint"
            else "OSM işareti tek oyun yapısı içindeydi."
        )
    elif decision:
        status, reason = "reviewed", decision["reason"]
    elif flag:
        status, reason = "conflict", flag[0]
    elif (
        p["kind"]
        in {
            "quarter",
            "theme_park",
            "park",
            "cemetery",
            "military",
            "beach",
            "harbour",
            "drain",
            "amusement_park",
            "atm",
            "fuel",
            "camp_site",
            "shopping_mall",
        }
        or (p["kind"] == "residential" and "Apartmanı" not in label)
        or label in {"karasu sanayi bölgesi", "Karasu Sanayi Sitesi", "Karasu Sahil Park"}
    ):
        status, reason = "area-or-point", "Alan, yerleşke veya bağımsız nokta. Tek yapıya indirgenmedi."
    elif dist == 0:
        status, reason = "candidate", "İşaret yapı içinde. İkinci bir kimlik kanıtı gerekli."
    elif dist <= 15:
        status, reason = "candidate", "Cephe yakınında, bina kimliği teyitsiz."
    else:
        status, reason = "unresolved", "İşaret yapı dışında. Yeterli kanıt bulunamadı."
    address = p.get("address", "")
    street, number = address_parts(address)
    road_d, road_id = min((s.distance(pos), k) for k, s in roads.items())
    same = [line.distance(pos) for k, line in roads.items() if street and street == road_names[k]]
    satso_ids = [
        int(a["source"].split("/")[4])
        for a in registry
        if number and address_parts(a["address"]) == (street, number)
    ]
    duplicates = sorted(
        set(others[key])
        | {
            q["source"]
            for q in places
            if key != q["source"] and fold(label) == fold(q["name"]) and point(q).distance(pos) < 80
        }
    )
    out = {
        "source": key,
        "name": label,
        "kind": p["kind"],
        "x": p["x"],
        "z": p["z"],
        "providers": provider[key],
        "status": status,
        "reason": reason,
        "address": address or None,
        "addressRoad": street or None,
        "house": number or None,
        "sameRoadDistanceM": round(min(same), 2) if same else None,
        "nearestRoadId": road_id,
        "nearestRoadDistanceM": round(road_d, 2),
        "satsoAddressIds": satso_ids,
        "possibleDuplicates": duplicates,
        "nearestId": closest,
        "nearestDistanceM": round(dist, 2),
        "otherDistanceM": round(other_dist, 2),
        "insideId": closest if dist == 0 else None,
        "buildingId": bid,
        "sourceURL": source_url(p),
    }
    out["usableBuildingId"] = bid if not flag else None
    if p.get("approximate"):
        out["approximate"] = True
    if street:
        out["addressRoadStatus"] = "missing" if not same else "distant" if min(same) > 85 else "near"
    out["nearbyBuildingIds"] = [i for dd, i in near if dd <= 15]
    out["featureZoneId"] = buildings[bid]["zoneId"] if bid and "zoneId" in buildings[bid] else None
    if p.get("confidence") is not None:
        out["providerScore"] = p["confidence"]
    if key == "overture:b2b5770e-36af-4c25-9559-ef2d648d0976":
        out["reason"] = (
            "Çarşı Tekel Shop 2 için OSM kaydı esas alındı. İkinci işaret yol eksenine 40 cm uzaklıkta."
        )
    if flag:
        out["warning"], out["reviewURL"] = flag
    corroboration = {
        "Komagene": "https://restaurantguru.com/Komagene-Karasu-Karasu",
        "Karasu KOC ***": "https://kocotelkarasu.com/",
        "Essen": "https://essenavm.com.tr/Subelerimiz#karasu",
        "Shell Select": "https://find.shell.com/tr/fuel/10049965-karasu/tr_TR",
        "Filizfidanoğlu İnşaat Merkez Ofis": "https://www.filizfidanoglu.com/iletisim",
    }
    if label in corroboration:
        out["reviewURL"] = corroboration[label]
    if decision:
        out["reviewURL"] = decision["url"]
    if bid:
        out["linkDistanceM"] = round(footprints[bid].distance(pos), 2)
        out["footprintSource"] = buildings[bid].get("source", "OSM" if bid > 0 else "Microsoft")
    if check_name in REVIEW_PINS:
        lat, lon = REVIEW_PINS[check_name]
        pin = Point((lon - 30.69) * 83995, (41.11 - lat) * 111063)
        out["reviewPinOffsetM"] = round(pin.distance(pos), 2)
        if bid:
            out["reviewPinToFootprintM"] = round(footprints[bid].distance(pin), 2)
    if status == "candidate":
        out["candidateId"] = closest
    return out


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument(
        "--parquet", type=Path, help="Optional original Overture 2026-12-16.0 district extract"
    )
    parser.add_argument("--check", action="store_true", help="Compare without writing outputs")
    args = parser.parse_args()
    world = read(ROOT / "public/world/yali.json")
    world["buildings"].extend(read(ATLAS / "street184.json"))
    removed = set(read(ROOT / "src/promenade.json")["removed"])
    buildings = {b["id"]: b for b in world["buildings"] if b["id"] not in removed}
    footprints = {k: Polygon(b["points"]) for k, b in buildings.items()}
    roads = {r["id"]: LineString(r["points"]) for r in world["roads"]}
    road_names = {r["id"]: fold(r["name"]) for r in world["roads"]}
    boundary = Polygon(world["boundary"])
    registry = read(ATLAS / "yali-registry.json")
    places = world["places"] + read(ATLAS / "yali-research.json")
    by_id = {p["source"]: p for p in places}
    assert len(by_id) == len(places)
    assert all(poly.is_valid and poly.area > 0 for poly in footprints.values())
    others = defaultdict(set)
    for a, b in pairs:
        assert a in by_id and b in by_id
        others[a].add(b)
        others[b].add(a)
    links = resolve_points(by_id)
    provider = providers(places, args.parquet)
    entries = [audit(p, others, links, provider) for p in places]
    for path, obj in [(DOC, entries), (ATLAS / "confirmed-links.json", links)]:
        if args.check:
            assert read(path) == obj, f"Stale file: {path}"
        else:
            path.write_text(json.dumps(obj, indent=2, ensure_ascii=False) + "\n")
    print(len(entries), Counter(a["status"] for a in entries))
    print(
        "links",
        len(links),
        "new footprints",
        len({v["buildingId"] for v in links.values()}),
        "distinct total",
        len({e["buildingId"] for e in entries if e["buildingId"]}),
    )
