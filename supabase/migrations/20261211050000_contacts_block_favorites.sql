-- Día 2: mejores amigos (favoritos), eliminar contacto y bloquear (efectos aplicados en BD).

-- ───────────── Favoritos ─────────────
alter table public.contacts add column if not exists favorite boolean not null default false;
drop policy if exists "contacts own update" on public.contacts;
create policy "contacts own update" on public.contacts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ───────────── Bloqueos ─────────────
create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.blocks enable row level security;
-- Solo el bloqueador ve y borra sus filas; nadie más las ve. Crear va por RPC (block_user) para limpiar contactos.
drop policy if exists "blocks own select" on public.blocks;
create policy "blocks own select" on public.blocks for select to authenticated using (blocker_id = auth.uid());
drop policy if exists "blocks own delete" on public.blocks;
create policy "blocks own delete" on public.blocks for delete to authenticated using (blocker_id = auth.uid());

-- ¿Hay bloqueo entre a y b en cualquier dirección? (no revela a quién bloqueó quién)
create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;
revoke all on function public.is_blocked_between(uuid, uuid) from public, anon;
grant execute on function public.is_blocked_between(uuid, uuid) to authenticated;

-- ¿La conversación es directa y sus dos miembros tienen un bloqueo entre sí?
create or replace function public.direct_blocked(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.conversations c
    join public.conversation_members m1 on m1.conversation_id = c.id
    join public.conversation_members m2 on m2.conversation_id = c.id and m2.user_id <> m1.user_id
    where c.id = conv and c.type = 'direct' and public.is_blocked_between(m1.user_id, m2.user_id)
  );
$$;
revoke all on function public.direct_blocked(uuid) from public, anon;
grant execute on function public.direct_blocked(uuid) to authenticated;

-- Bloquear: crea el bloqueo y saca el contacto en ambas direcciones (sin avisar al bloqueado).
create or replace function public.block_user(target uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or target = auth.uid() then raise exception 'invalid user'; end if;
  insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), target) on conflict do nothing;
  delete from public.contacts
    where (user_id = auth.uid() and contact_id = target) or (user_id = target and contact_id = auth.uid());
end $$;

create or replace function public.unblock_user(target uuid)
returns void language sql security definer set search_path = public as $$
  delete from public.blocks where blocker_id = auth.uid() and blocked_id = target;
$$;
revoke all on function public.block_user(uuid) from public, anon;
revoke all on function public.unblock_user(uuid) from public, anon;
grant execute on function public.block_user(uuid) to authenticated;
grant execute on function public.unblock_user(uuid) to authenticated;

-- ───────────── Efectos del bloqueo en BD ─────────────
-- contacts: no se puede agregar a alguien con quien hay bloqueo.
drop policy if exists "contacts own insert" on public.contacts;
create policy "contacts own insert" on public.contacts
  for insert to authenticated
  with check (user_id = auth.uid() and not public.is_blocked_between(user_id, contact_id));

-- messages: en conversaciones directas con bloqueo no se escribe (incluye zumbidos).
drop policy if exists "messages members insert" on public.messages;
create policy "messages members insert" on public.messages
  for insert to authenticated
  with check (sender_id = auth.uid() and public.is_member(conversation_id) and not public.direct_blocked(conversation_id));

-- Mensaje de error claro (el trigger se ejecuta antes de la política RLS).
create or replace function public.messages_block_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.direct_blocked(new.conversation_id) then
    raise exception 'No puedes enviar mensajes a este usuario' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists messages_block_guard on public.messages;
create trigger messages_block_guard before insert on public.messages
  for each row execute function public.messages_block_guard();

-- Abrir un 1:1 falla si hay bloqueo.
create or replace function public.get_or_create_direct(other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare conv uuid;
begin
  if auth.uid() is null or other = auth.uid() then raise exception 'invalid user'; end if;
  if public.is_blocked_between(auth.uid(), other) then raise exception 'No puedes enviar mensajes a este usuario'; end if;
  select c.id into conv from public.conversations c
    join public.conversation_members a on a.conversation_id = c.id and a.user_id = auth.uid()
    join public.conversation_members b on b.conversation_id = c.id and b.user_id = other
    where c.type = 'direct' limit 1;
  if conv is null then
    insert into public.conversations (type, created_by) values ('direct', auth.uid()) returning id into conv;
    insert into public.conversation_members (conversation_id, user_id, role)
      values (conv, auth.uid(), 'owner'), (conv, other, 'member');
  end if;
  return conv;
end $$;

-- Muro: no se ve el muro de alguien con quien hay bloqueo.
create or replace function public.can_view_wall(author uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
    and not public.is_blocked_between(auth.uid(), author)
    and (
      auth.uid() = author
      or exists (
        select 1 from public.conversation_members a
        join public.conversation_members b on b.conversation_id = a.conversation_id
        where a.user_id = auth.uid() and b.user_id = author
      )
      or exists (
        select 1 from public.contacts c
        where (c.user_id = auth.uid() and c.contact_id = author)
           or (c.user_id = author and c.contact_id = auth.uid())
      )
    );
$$;

-- Personas cerca: excluye usuarios con bloqueo.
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
      and not public.is_blocked_between(auth.uid(), l.user_id)
  )
  select username, status, round(km::numeric, 1) as distance_km
  from d
  where auth.uid() is not null and km <= least(greatest(radius_km, 0.5), 50)
  order by km asc, username asc
  limit 50;
$$;
revoke all on function public.nearby_users(double precision, double precision, double precision) from public, anon;
grant execute on function public.nearby_users(double precision, double precision, double precision) to authenticated;
