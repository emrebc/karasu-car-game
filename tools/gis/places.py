"""Public names and addresses. Preserve source IDs. Never match a POI to the nearest façade."""

import gzip
import json
import subprocess
from pathlib import Path

from shapely import Point, Polygon, STRtree

SOURCE = Path(__file__).parent / "snapshot" / "poi-osm.json.gz"
QUERY = (
    "[out:json][timeout:60];("
    + "".join(
        "nwr[" + tag + "](41.096,30.66,41.127,30.718);"
        for tag in ["name", "brand", '"addr:housenumber"', '"addr:street"', '"building:levels"']
    )
    + 'rel["type"~"street|associatedStreet"](41.096,30.66,41.127,30.718););out body center;'
)
FIELDS = [
    "name",
    "brand",
    "amenity",
    "shop",
    "place",
    "tourism",
    "leisure",
    "landuse",
    "building",
    "office",
    "addr:housenumber",
    "addr:street",
    "natural",
    "building:levels",
    "height",
    "waterway",
    "type",
    "highway",
]


def refresh_osm(region, project, snapshot, payload=None):
    if payload is None:
        payload = subprocess.check_output(
            [
                "curl",
                "-fsSL",
                "--max-time",
                "120",
                "-A",
                "KarasuGameMapResearch/1.0",
                "--data-urlencode",
                "data=" + QUERY,
                "https://overpass-api.de/api/interpreter",
            ]
        )
    src = json.loads(payload)
    assert "remark" not in src and len(src["elements"]) > 100
    rows = []
    for feature in src["elements"]:
        props = feature["tags"]
        loc = feature.get("center", feature)
        p = Point(project(loc["lon"], loc["lat"]))
        if not region.covers(p) or "highway" in props or props.get("type") == "boundary":
            continue
        # Retain named waterway relations but omit transport paths and duplicate channel segments.
        if "waterway" in props and feature["type"] != "relation":
            continue
        fields = {k: props[k] for k in FIELDS if k in props}
        rows.append([feature["type"], feature["id"], round(p.x, 2), round(p.y, 2), fields])
    snapshot(SOURCE, {"timestamp": src["osm3s"]["timestamp_osm_base"], "rows": rows})


def enrich(buildings, roads, region, project, snapshot, refresh):
    if refresh:
        refresh_osm(region, project, snapshot)
    osm = json.loads(gzip.decompress(SOURCE.read_bytes()))
    polygons = [Polygon(b["points"]) for b in buildings]
    index = STRtree(polygons)
    direct = {b["id"]: b for b in buildings if b["id"] > 0}
    places = []

    def building_for(x, z):
        hits = index.query(Point(x, z), predicate="within")
        if len(hits) == 1:
            return buildings[hits[0]]

    for row_type, identifier, x, z, tags in osm["rows"]:
        street = tags.get("addr:street", "")
        number = tags.get("addr:housenumber", "")
        address = street + (" No: " + number if number else "")
        b = (
            direct.get(identifier)
            if row_type == "way"
            else building_for(x, z)
            if row_type == "node"
            else None
        )
        if b and address:
            b.setdefault("addresses", []).append(address)
        if b and "building:levels" in tags:
            b["levels"] = int(tags["building:levels"])
        name = tags.get("name") or tags.get("brand")
        if not name or name.casefold() in ("park", "yalı") or name.casefold().endswith("-blok"):
            continue
        category = next(
            (
                tags[k]
                for k in [
                    "shop",
                    "tourism",
                    "amenity",
                    "office",
                    "leisure",
                    "landuse",
                    "place",
                    "natural",
                    "waterway",
                    "building",
                ]
                if k in tags
            ),
            "building",
        )
        if category == "yes":
            category = "building"
        if tags.get("building") == "mosque":
            category = "mosque"
        p = {
            "name": name,
            "kind": category,
            "x": x,
            "z": z,
            "source": f"osm:{row_type}/{identifier}",
        }
        if b:
            p["buildingId"] = b["id"]
        if address:
            p["address"] = address
        places.append(p)
    if refresh:
        refresh_overture(region, project, snapshot)
    merge_overture(places)
    merge_review(places)
    for road in roads:
        if road["id"] == 214782196 and not road["name"]:
            road.update(name="173. Sokak", nameSource="local:173")
    for p in places:
        if (
            p["source"] == "osm:node/10801469307"
            and p["name"] == "İlkay Eczanesi"
            and not p.get("address")
        ):
            p["address"] = "173. Sokak"
    return places


OVERTURE = SOURCE.with_name("poi-overture.json.gz")
TEACHERS = "9a65ba31-4d2b-434a-8bfd-ba47e203493f"
RELEASE = "2026-12-16.0"


def refresh_overture(region, project, snapshot, frame=None):
    import re

    if frame is None:
        import tempfile, sys
        import geopandas as gp

        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "district.parquet"
            # Run the multiprocessing download from its own guarded entry point.
            subprocess.run([sys.executable, __file__, str(out)], check=True)
            frame = gp.read_parquet(out)
    rows = []
    for r in frame.sort_index().itertuples():
        v = Point(project(r.geometry.x, r.geometry.y))
        if not region.covers(v) or not r.names or not r.sources.size:
            continue
        if any(s["license"] not in ("CDLA-Permissive-2.0", "CC0-1.0") for s in r.sources):
            continue
        if r.operating_status in ("permanently_closed", "temporarily_closed"):
            continue
        name = r.names["primary"].strip().split(",Karasuda")[0]
        site = bool(re.search(r"\b(s[iİ]tes[iİ]|evler[iİ]|konakları|apartmanı)$", name, re.I))
        if r.Index != TEACHERS and not r.confidence >= (0.78 if site else 0.85):
            continue
        address = (r.addresses[0].get("freeform") or "") if r.addresses is not None else ""
        if re.search(r"Kabakoz|Aşağı|Gölkent", address, re.I):
            continue
        address = re.split(r"\s+(?:Daire|D\s*:|İç Kapı)", address, flags=re.I)[0].strip(' "')
        if not re.search(r"\b(?:sk|sok|cd|cad|no)|sokak|caddesi", address, re.I):
            address = ""
        if r.basic_category in (
            "lake",
            "bridge",
            "public_plaza",
            "military_site",
            "castle",
            "place_of_learning",
            "travel_service",
            "professional_service",
            "personal_or_beauty_service",
            "wellness_service",
            "atm",
            "financial_service",
            "event_or_party_service",
            "corporate_or_business_office",
        ):
            continue
        if not isinstance(r.basic_category, str) or len(name) > 58:
            continue
        if name in (
            "Otel karasu",
            "Orda Izgara",
            "Karasu Kuzu Kebap",
            "Agasar Vakfi Kebir Ekmek Firini",
            "Arslan İnşaat",
            "Karasu Koc Hotel",
            "Cafe-Deyim",
            "Karasu Teras Kebap",
            "Karasu İlce Jandarma Komutanligi",
        ):
            continue
        kind = (
            "industrial" if "Sanayi Sitesi" in name else "residential" if site else r.basic_category
        )
        if kind == "historic_site":
            continue
        if r.Index == TEACHERS:
            name = "66 Evler Öğretmenler Sitesi"
        kind = {
            "real_estate_service": "estate_agent",
            "coffee_shop": "cafe",
            "casual_eatery": "restaurant",
            "fast_food_restaurant": "fast_food",
            "gas_station": "fuel",
            "food_and_beverage_store": "supermarket",
            "convenience_store": "convenience",
            "muslim_place_of_worship": "mosque",
            "middle_school": "school",
            "high_school": "school",
            "elementary_school": "school",
            "campus_building": "school",
            "animal_or_pet_service": "veterinary",
            "lodging": "hotel",
            "bed_and_breakfast": "guest_house",
        }.get(kind, kind)
        p = dict(
            name=name,
            x=round(v.x, 2),
            z=round(v.y, 2),
            kind=kind,
            confidence=round(r.confidence, 4),
            source="overture:" + str(r.Index),
            approximate=True,
        )
        if address:
            p["address"] = address
        rows.append([p, sorted(set(s["dataset"] for s in r.sources))])
    snapshot(OVERTURE, {"release": RELEASE, "rows": rows})


def merge_review(places):
    """Reviewed additional Overture locations, without speculative building links."""
    known = {p["source"] for p in places}
    for place, _ in json.loads(SOURCE.with_name("street-review.json").read_text()):
        if place["source"] not in known:
            places.append(place)
            known.add(place["source"])


def merge_overture(places):
    import unicodedata, re, math

    def key(name):
        s = (
            unicodedata.normalize("NFKD", name.casefold().replace("ı", "i"))
            .encode("ascii", "ignore")
            .decode()
        )
        return (
            re.sub("[^a-z0-9]", "", s)
            .replace("karasu", "")
            .replace("market", "")
            .replace("super", "")
            .replace("cadde", "")
        )

    rows = json.loads(gzip.decompress(OVERTURE.read_bytes()))["rows"]
    for p, _ in sorted(rows, key=lambda row: -row[0]["confidence"]):
        duplicate = next(
            (
                o
                for o in places
                if key(o["name"]) == key(p["name"])
                and (
                    p["kind"] == "residential" or math.hypot(o["x"] - p["x"], o["z"] - p["z"]) < 150
                )
            ),
            None,
        )
        if not duplicate:
            places.append(p)


if __name__ == "__main__":
    import overturemaestro as om, sys

    om.convert_bounding_box_to_geodataframe(
        "places",
        "place",
        (30.66, 41.096, 30.718, 41.127),
        release=RELEASE,
        working_directory=Path(sys.argv[1]).parent,
        max_workers=3,
        sort_result=False,
    ).to_parquet(sys.argv[1])
