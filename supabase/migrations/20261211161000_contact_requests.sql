-- Solicitudes de amistad + mensajería directa solo entre contactos mutuos.

-- ───────────── Contactos mutuos ─────────────
create or replace function public.are_contacts(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.contacts where user_id = a and contact_id = b)
     and exists (select 1 from public.contacts where user_id = b and contact_id = a);
$$;
revoke all on function public.are_contacts(uuid, uuid) from public, anon;
grant execute on function public.are_contacts(uuid, uuid) to authenticated;

-- Migración de datos: pares que eran contactos en una sola dirección pasan a mutuos (salvo bloqueos).
insert into public.contacts (user_id, contact_id)
select c.contact_id, c.user_id
from public.contacts c
where not exists (select 1 from public.contacts r where r.user_id = c.contact_id and r.contact_id = c.user_id)
  and not exists (
    select 1 from public.blocks b
    where (b.blocker_id = c.user_id and b.blocked_id = c.contact_id) or (b.blocker_id = c.contact_id and b.blocked_id = c.user_id))
on conflict do nothing;

-- ───────────── Solicitudes ─────────────
create table if not exists public.contact_requests (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.profiles(id) on delete cascade,
  to_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (from_id <> to_id)
);
-- A lo sumo una solicitud pendiente por par (en cualquier dirección).
create unique index if not exists contact_requests_pending_pair_uniq
  on public.contact_requests (least(from_id, to_id), greatest(from_id, to_id)) where status = 'pending';
create index if not exists contact_requests_to_idx on public.contact_requests (to_id, status);
create index if not exists contact_requests_from_idx on public.contact_requests (from_id, status);

alter table public.contact_requests enable row level security;
-- Cada quien ve las suyas; escribir solo vía RPC (crear como from, responder como to).
drop policy if exists "contact_requests own select" on public.contact_requests;
create policy "contact_requests own select" on public.contact_requests
  for select to authenticated using (from_id = auth.uid() or to_id = auth.uid());

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'contact_requests') then
    alter publication supabase_realtime add table public.contact_requests;
  end if;
end $$;

-- Acepta una solicitud pendiente: marca aceptada e inserta contactos en ambas direcciones.
create or replace function public._accept_contact_request(req uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r public.contact_requests%rowtype;
begin
  select * into r from public.contact_requests where id = req and status = 'pending' for update;
  if not found then raise exception 'solicitud no disponible'; end if;
  if public.is_blocked_between(r.from_id, r.to_id) then raise exception 'No puedes agregar a este usuario'; end if;
  update public.contact_requests set status = 'accepted', responded_at = now() where id = req;
  insert into public.contacts (user_id, contact_id) values (r.from_id, r.to_id), (r.to_id, r.from_id) on conflict do nothing;
end $$;
revoke all on function public._accept_contact_request(uuid) from public, anon, authenticated;

-- Envía una solicitud. Si la otra persona ya me había enviado una pendiente, se acepta automáticamente.
create or replace function public.send_contact_request(to_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); rid uuid; counter uuid;
begin
  if me is null or to_user is null or to_user = me then raise exception 'invalid user'; end if;
  if public.is_blocked_between(me, to_user) then raise exception 'No puedes enviar una solicitud a este usuario'; end if;
  if public.are_contacts(me, to_user) then raise exception 'Ya son contactos'; end if;
  select id into rid from public.contact_requests where from_id = me and to_id = to_user and status = 'pending';
  if rid is not null then return jsonb_build_object('id', rid, 'status', 'pending'); end if;
  select id into counter from public.contact_requests where from_id = to_user and to_id = me and status = 'pending';
  if counter is not null then
    perform public._accept_contact_request(counter);
    return jsonb_build_object('id', counter, 'status', 'accepted');
  end if;
  insert into public.contact_requests (from_id, to_id) values (me, to_user) returning id into rid;
  return jsonb_build_object('id', rid, 'status', 'pending');
end $$;

-- Responder (solo el destinatario).
create or replace function public.respond_contact_request(req uuid, accept boolean)
returns text language plpgsql security definer set search_path = public as $$
declare r public.contact_requests%rowtype;
begin
  select * into r from public.contact_requests where id = req and status = 'pending';
  if not found or r.to_id is distinct from auth.uid() then raise exception 'solicitud no disponible'; end if;
  if accept then
    perform public._accept_contact_request(req);
    return 'accepted';
  end if;
  update public.contact_requests set status = 'declined', responded_at = now() where id = req;
  return 'declined';
end $$;

-- Cancelar (solo quien la envió).
create or replace function public.cancel_contact_request(req uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.contact_requests set status = 'cancelled', responded_at = now()
    where id = req and from_id = auth.uid() and status = 'pending';
  if not found then raise exception 'solicitud no disponible'; end if;
end $$;

-- Eliminar contacto = romper la amistad en ambas direcciones (no bloquea ni borra conversaciones).
create or replace function public.remove_contact(target uuid)
returns void language sql security definer set search_path = public as $$
  delete from public.contacts
  where (user_id = auth.uid() and contact_id = target) or (user_id = target and contact_id = auth.uid());
$$;

revoke all on function public.send_contact_request(uuid) from public, anon;
revoke all on function public.respond_contact_request(uuid, boolean) from public, anon;
revoke all on function public.cancel_contact_request(uuid) from public, anon;
revoke all on function public.remove_contact(uuid) from public, anon;
grant execute on function public.send_contact_request(uuid) to authenticated;
grant execute on function public.respond_contact_request(uuid, boolean) to authenticated;
grant execute on function public.cancel_contact_request(uuid) to authenticated;
grant execute on function public.remove_contact(uuid) to authenticated;

-- Los contactos solo se crean por solicitud aceptada (RPC); ya no se insertan directo desde el cliente.
drop policy if exists "contacts own insert" on public.contacts;

-- ───────────── Regla de mensajería directa ─────────────
create or replace function public.messages_block_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare a uuid; b uuid;
begin
  select m1.user_id, m2.user_id into a, b
  from public.conversations c
  join public.conversation_members m1 on m1.conversation_id = c.id
  join public.conversation_members m2 on m2.conversation_id = c.id and m2.user_id > m1.user_id
  where c.id = new.conversation_id and c.type = 'direct'
  limit 1;
  if a is null then return new; end if; -- grupos: sin cambios
  if public.is_blocked_between(a, b) then
    raise exception 'No puedes enviar mensajes a este usuario' using errcode = '42501';
  end if;
  if not public.are_contacts(a, b) then
    raise exception 'Solo puedes escribirle a tus contactos. Envíale una solicitud de amistad.' using errcode = '42501';
  end if;
  return new;
end $$;

-- Política de insert: misma regla (defensa en profundidad).
create or replace function public.direct_messaging_allowed(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1
    from public.conversations c
    join public.conversation_members m1 on m1.conversation_id = c.id
    join public.conversation_members m2 on m2.conversation_id = c.id and m2.user_id > m1.user_id
    where c.id = conv and c.type = 'direct'
      and (public.is_blocked_between(m1.user_id, m2.user_id) or not public.are_contacts(m1.user_id, m2.user_id))
  );
$$;
revoke all on function public.direct_messaging_allowed(uuid) from public, anon;
grant execute on function public.direct_messaging_allowed(uuid) to authenticated;

drop policy if exists "messages members insert" on public.messages;
create policy "messages members insert" on public.messages
  for insert to authenticated
  with check (sender_id = auth.uid() and public.is_member(conversation_id) and public.direct_messaging_allowed(conversation_id));

-- Abrir un 1:1 nuevo requiere contactos mutuos y sin bloqueo.
create or replace function public.get_or_create_direct(other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare conv uuid;
begin
  if auth.uid() is null or other = auth.uid() then raise exception 'invalid user'; end if;
  if public.is_blocked_between(auth.uid(), other) then raise exception 'No puedes enviar mensajes a este usuario'; end if;
  if not public.are_contacts(auth.uid(), other) then
    raise exception 'Solo puedes escribirle a tus contactos. Envíale una solicitud de amistad.';
  end if;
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

-- Bloquear también limpia seguimientos y solicitudes pendientes entre ambos.
create or replace function public.block_user(target uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or target = auth.uid() then raise exception 'invalid user'; end if;
  insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), target) on conflict do nothing;
  delete from public.contacts
    where (user_id = auth.uid() and contact_id = target) or (user_id = target and contact_id = auth.uid());
  delete from public.follows
    where (follower_id = auth.uid() and followee_id = target) or (follower_id = target and followee_id = auth.uid());
  update public.contact_requests set status = 'cancelled', responded_at = now()
    where status = 'pending'
      and ((from_id = auth.uid() and to_id = target) or (from_id = target and to_id = auth.uid()));
end $$;
