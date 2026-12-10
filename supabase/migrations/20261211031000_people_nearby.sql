-- "Personas cerca": ubicación aproximada (~1 km) opt-in. Nadie lee las filas ajenas; solo la RPC devuelve username/estado.
create table if not exists public.user_locations (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  lat numeric(5,2) not null check (lat between -90 and 90),
  lon numeric(5,2) not null check (lon between -180 and 180),
  updated_at timestamptz not null default now()
);

alter table public.user_locations enable row level security;

-- Cada usuario solo ve/gestiona la suya (para saber si el interruptor está activo). Las demás no se leen directo.
drop policy if exists "user_locations own select" on public.user_locations;
create policy "user_locations own select" on public.user_locations
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "user_locations own insert" on public.user_locations;
create policy "user_locations own insert" on public.user_locations
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "user_locations own update" on public.user_locations;
create policy "user_locations own update" on public.user_locations
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "user_locations own delete" on public.user_locations;
create policy "user_locations own delete" on public.user_locations
  for delete to authenticated using (user_id = auth.uid());

-- Solo username, estado y distancia aproximada de otros usuarios con ubicación de las últimas 24 h.
create or replace function public.nearby_users(lat double precision, lon double precision, radius_km double precision default 3)
returns table (username text, status text, distance_km numeric)
language sql stable security definer set search_path = public as $$
  with me as (select round(lat::numeric, 2) as la, round(lon::numeric, 2) as lo),
  d as (
    select p.username, p.status,
      2 * 6371 * asin(sqrt(
        power(sin(radians((l.lat - me.la)::double precision) / 2), 2) +
        cos(radians(me.la::double precision)) * cos(radians(l.lat::double precision)) *
        power(sin(radians((l.lon - me.lo)::double precision) / 2), 2)
      )) as km
    from public.user_locations l
    join public.profiles p on p.id = l.user_id, me
    where l.user_id <> auth.uid()
      and l.updated_at > now() - interval '24 hours'
  )
  select username, status, round(km::numeric, 1) as distance_km
  from d
  where auth.uid() is not null and km <= least(greatest(radius_km, 0.5), 50)
  order by km asc, username asc
  limit 50;
$$;

revoke all on function public.nearby_users(double precision, double precision, double precision) from public, anon;
grant execute on function public.nearby_users(double precision, double precision, double precision) to authenticated;
