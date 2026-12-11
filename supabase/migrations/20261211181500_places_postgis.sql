-- Core (día 2): lugares de Chile importados desde el extracto de OpenStreetMap (Geofabrik).
-- Búsqueda espacial con PostGIS: columna geography generada + GIST y RPC places_near.

create extension if not exists postgis with schema extensions;

alter table public.places
  add column if not exists geog extensions.geography(Point, 4326)
  generated always as (extensions.st_setsrid(extensions.st_makepoint(lon, lat), 4326)::extensions.geography) stored;
create index if not exists places_geog_idx on public.places using gist (geog);
create index if not exists places_category_idx on public.places (category);

-- Lugares a menos de radius_m metros, del más cercano al más lejano.
create or replace function public.places_near(lat double precision, lon double precision, radius_m double precision, max_rows int default 500)
returns table (
  id text, name text, category text, lat double precision, lon double precision,
  address text, tags jsonb, distance int
)
language sql stable set search_path = public, extensions as $$
  with c as (select st_setsrid(st_makepoint(places_near.lon, places_near.lat), 4326)::geography g)
  select p.id, p.name, p.category, p.lat, p.lon, p.address, p.tags, round(st_distance(p.geog, c.g))::int
  from public.places p, c
  where st_dwithin(p.geog, c.g, least(greatest(radius_m, 50), 5000))
  order by p.geog <-> c.g
  limit least(greatest(max_rows, 1), 1000);
$$;
grant execute on function public.places_near(double precision, double precision, double precision, int) to authenticated, service_role;
