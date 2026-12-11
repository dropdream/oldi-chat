# Lugares de Chile (OpenStreetMap → Supabase)

Oldi Chat no consulta OpenStreetMap en vivo: importa una vez al mes los lugares de Chile del extracto
oficial de [Geofabrik](https://download.geofabrik.de/south-america/chile.html) a `public.places`.
Datos © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licencia
[ODbL](https://opendatacommons.org/licenses/odbl/). La atribución debe seguir visible en el mapa.

Categorías: `amenity` restaurant, cafe, bar, pub, fast_food, ice_cream, cinema, theatre, nightclub,
arts_centre; `leisure=park`; `tourism` museum, gallery, attraction; solo con `name`. Ways y
multipolígonos se guardan en su centroide. Tags guardados: cuisine, opening_hours, website, phone,
wheelchair, outdoor_seating.

## Reimportación automática (GitHub Actions)

[`.github/workflows/places-import.yml`](../../.github/workflows/places-import.yml) corre el día 3 de cada mes
(y a mano con *Run workflow*): descarga el extracto, verifica el md5, filtra con pyosmium e importa (~2 min).
Usa los secretos del repo `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`.

- **Bajas**: lo que ya no está en OSM se **oculta** (`places.removed_at`, `places_near` lo excluye) si tiene
  eventos, o se **borra** si no. Si una corrida trae < 80 % de los lugares activos, no hay bajas
  (`status = 'skipped_removals'`).
- **Registro**: cada corrida queda en `public.place_imports` (filas, bajas, estado, notas; solo service role).

```sql
select id, status, rows_upserted, rows_removed, rows_hidden, started_at, finished_at - started_at
from place_imports order by id desc limit 5;
```

## Re-importar a mano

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
