"""Extrae los lugares que usa Oldi Chat desde un extracto .osm.pbf de OpenStreetMap (Geofabrik).

Uso:  python extract_chile.py chile-latest.osm.pbf places.ndjson
Requiere pyosmium (pip install osmium). Escribe una fila JSON por lugar con el formato de public.places.
Datos © OpenStreetMap contributors, licencia ODbL.
"""
import json
import re
import sys

import osmium

AMENITIES = {"restaurant", "cafe", "bar", "pub", "fast_food", "ice_cream", "cinema", "theatre", "nightclub", "arts_centre"}
TOURISM = {"museum", "gallery", "attraction"}
KEEP = ("cuisine", "opening_hours", "website", "phone", "wheelchair", "outdoor_seating")


def category(tags):
    a = tags.get("amenity")
    if a in AMENITIES:
        return a
    if tags.get("leisure") == "park":
        return "park"
    t = tags.get("tourism")
    if t in TOURISM:
        return t
    return None


def row(kind, osm_id, tags, lat, lon):
    name = tags.get("name")
    cat = category(tags)
    if not name or not cat or lat is None or lon is None:
        return None
    street = tags.get("addr:street")
    address = f"{street} {tags.get('addr:housenumber')}".strip() if street and tags.get("addr:housenumber") else street
    return {
        "id": f"osm:{kind}/{osm_id}",
        "osm_type": kind,
        "osm_id": osm_id,
        "name": name[:200],
        "category": cat,
        "lat": round(lat, 7),
        "lon": round(lon, 7),
        "address": address,
        "tags": {k: tags.get(k)[:300] for k in KEEP if tags.get(k)},
    }


def centroid(points):
    pts = [(p.lat, p.lon) for p in points if p.location.valid()]
    if not pts:
        return None, None
    return sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)


def main(src, dst):
    wanted = osmium.filter.TagFilter(
        *[("amenity", a) for a in AMENITIES], ("leisure", "park"), *[("tourism", t) for t in TOURISM]
    )
    seen = set()
    counts = {"node": 0, "way": 0, "relation": 0}
    with open(dst, "w", encoding="utf-8") as out:
        fp = osmium.FileProcessor(src).with_locations().with_areas(wanted).with_filter(wanted)
        for obj in fp:
            tags = {t.k: t.v for t in obj.tags}
            r = None
            if obj.is_node():
                r = row("node", obj.id, tags, obj.location.lat, obj.location.lon)
            elif obj.is_way():
                # Ways (cerradas o no): centroide de sus nodos. Las áreas de ways cerradas se ignoran abajo.
                lat, lon = centroid(obj.nodes)
                r = row("way", obj.id, tags, lat, lon)
            elif obj.is_area() and not obj.from_way():
                # Multipolígonos (relations): centroide de los anillos exteriores.
                pts = [n for ring in obj.outer_rings() for n in ring]
                lat, lon = centroid(pts)
                r = row("relation", obj.orig_id(), tags, lat, lon)
            if r and r["id"] not in seen:
                seen.add(r["id"])
                counts[r["osm_type"]] += 1
                out.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(json.dumps({"rows": len(seen), **counts}))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
