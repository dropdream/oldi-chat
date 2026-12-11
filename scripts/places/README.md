# Lugares de Chile (OpenStreetMap → Supabase)

Oldi Chat no consulta OpenStreetMap en vivo: importa una vez al mes los lugares de Chile del extracto
oficial de [Geofabrik](https://download.geofabrik.de/south-america/chile.html) a `public.places`.
Datos © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licencia
[ODbL](https://opendatacommons.org/licenses/odbl/). La atribución debe seguir visible en el mapa.

Categorías: `amenity` restaurant, cafe, bar, pub, fast_food, ice_cream, cinema, theatre, nightclub,
arts_centre; `leisure=park`; `tourism` museum, gallery, attraction; solo con `name`. Ways y
multipolígonos se guardan en su centroide. Tags guardados: cuisine, opening_hours, website, phone,
wheelchair, outdoor_seating.

## Re-importar (mensual)

Trabaja fuera del repo (el `.pbf` pesa ~350 MB). Requisitos: Python 3.10+ y Node 20+.

```bash
mkdir -p /tmp/osm && cd /tmp/osm
curl -LO https://download.geofabrik.de/south-america/chile-latest.osm.pbf
curl -LO https://download.geofabrik.de/south-america/chile-latest.osm.pbf.md5 && md5sum -c chile-latest.osm.pbf.md5

python -m venv venv && ./venv/bin/pip install osmium          # Windows: venv\Scripts\pip
./venv/bin/python <repo>/scripts/places/extract_chile.py chile-latest.osm.pbf places.ndjson
# → {"rows": ~25000, ...} en unos segundos

cd <repo>
SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<service role> \
  node scripts/places/import-chile.mjs /tmp/osm/places.ndjson
```

- El import hace **upsert** por `id` (`osm:<type>/<id>`) en lotes de 2000 (~10 s). No borra lugares
  desaparecidos de OSM, porque pueden tener eventos asociados.
- La service role va solo por variable de entorno; nunca la guardes en el repo.
- Primera importación (11-12-2026, extracto del 10-12-2026): 24 905 lugares, `places` ≈ 10 MB.
