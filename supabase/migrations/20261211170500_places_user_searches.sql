-- Core (día 2): Lugares desde Supabase primero; Overpass solo en zonas nuevas, la primera búsqueda
-- de cada usuario y «Buscar acá». Ambas tablas las escribe solo la Edge Function (service role).

-- Primera búsqueda de lugares de cada usuario (refresca su zona una vez).
create table if not exists public.user_place_searches (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  first_search_at timestamptz not null default now()
);
alter table public.user_place_searches enable row level security;
revoke all on public.user_place_searches from anon, authenticated;

-- Refrescos forzados con «Buscar acá» (límite por usuario y hora).
create table if not exists public.place_refresh_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  refreshed_at timestamptz not null default now(),
  cells int not null default 0
);
create index if not exists place_refresh_log_user_idx on public.place_refresh_log (user_id, refreshed_at desc);
alter table public.place_refresh_log enable row level security;
revoke all on public.place_refresh_log from anon, authenticated;

grant all on public.user_place_searches, public.place_refresh_log to service_role;
grant usage, select on sequence public.place_refresh_log_id_seq to service_role;
