-- Core (día 2): reimportación mensual de lugares (GitHub Actions) con bajas y registro, y columnas para
-- sumar Foursquare Open Source Places.

alter table public.places add column if not exists removed_at timestamptz;
alter table public.places add column if not exists source text not null default 'osm';
alter table public.places drop constraint if exists places_source_check;
alter table public.places add constraint places_source_check check (source in ('osm', 'fsq', 'osm+fsq'));
alter table public.places add column if not exists fsq_place_id text;
-- Datos que aporta Foursquare (website, teléfono, categoría FSQ…) aparte de los tags de OSM, para que la
-- reimportación de OSM no los pise.
alter table public.places add column if not exists fsq jsonb;
create unique index if not exists places_fsq_place_id_key on public.places (fsq_place_id) where fsq_place_id is not null;

-- Registro de importaciones (solo service role).
create table if not exists public.place_imports (
  id bigint generated always as identity primary key,
  source text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  rows_upserted int not null default 0,
  rows_removed int not null default 0,
  rows_hidden int not null default 0,
  status text not null default 'running' check (status in ('running', 'done', 'failed', 'skipped_removals')),
  notes text
);
alter table public.place_imports enable row level security;
revoke all on public.place_imports from anon, authenticated;
grant all on public.place_imports to service_role;

-- places_near no devuelve lugares dados de baja.
create or replace function public.places_near(lat double precision, lon double precision, radius_m double precision, max_rows int default 500)
returns table (
  id text, name text, category text, lat double precision, lon double precision,
  address text, tags jsonb, distance int
)
language sql stable set search_path = public, extensions as $$
  with c as (select st_setsrid(st_makepoint(places_near.lon, places_near.lat), 4326)::geography g)
  select p.id, p.name, p.category, p.lat, p.lon, p.address,
         coalesce(p.fsq, '{}'::jsonb) - 'fsq_category' || p.tags, round(st_distance(p.geog, c.g))::int
  from public.places p, c
  where p.removed_at is null and st_dwithin(p.geog, c.g, least(greatest(radius_m, 50), 5000))
  order by p.geog <-> c.g
  limit least(greatest(max_rows, 1), 1000);
$$;

-- Cierra una importación de OSM: lo que no se vio en esta corrida (fetched_at < p_started) desapareció de
-- OSM. Si tiene eventos se oculta (removed_at); si no, se borra. Los lugares también presentes en
-- Foursquare pasan a ser solo 'fsq'. Si la corrida trae < 80 % de los lugares OSM activos, no se dan
-- bajas (extracto incompleto o error).
create or replace function public.finish_osm_import(p_import bigint, p_started timestamptz, p_upserted int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  active int;
  hidden int := 0;
  removed int := 0;
  demoted int := 0;
begin
  select count(*) into active from public.places where id like 'osm:%' and removed_at is null;
  if p_upserted < active * 0.8 then
    update public.place_imports set finished_at = now(), rows_upserted = p_upserted, status = 'skipped_removals',
      notes = format('solo %s de %s lugares OSM activos; no se dan bajas', p_upserted, active) where id = p_import;
    return jsonb_build_object('status', 'skipped_removals', 'active', active);
  end if;

  with gone as (
    select p.id, p.fsq_place_id is not null as has_fsq,
           exists (select 1 from public.events e where e.place_id = p.id) as has_events
    from public.places p
    where p.id like 'osm:%' and p.removed_at is null and p.fetched_at < p_started
  ),
  h as (
    update public.places p set removed_at = now() from gone g
    where p.id = g.id and g.has_events and not g.has_fsq returning 1
  ),
  d as (
    update public.places p set source = 'fsq' from gone g
    where p.id = g.id and g.has_fsq returning 1
  ),
  r as (
    delete from public.places p using gone g
    where p.id = g.id and not g.has_events and not g.has_fsq returning 1
  )
  select (select count(*) from h), (select count(*) from r), (select count(*) from d) into hidden, removed, demoted;

  update public.place_imports set finished_at = now(), rows_upserted = p_upserted, rows_removed = removed,
    rows_hidden = hidden, status = 'done', notes = format('%s pasan a solo Foursquare', demoted) where id = p_import;
  return jsonb_build_object('status', 'done', 'hidden', hidden, 'removed', removed, 'fsq_only', demoted);
end $$;
revoke all on function public.finish_osm_import(bigint, timestamptz, int) from public, anon, authenticated;
grant execute on function public.finish_osm_import(bigint, timestamptz, int) to service_role;
