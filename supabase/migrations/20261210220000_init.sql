-- Oldi Chat: esquema inicial (perfiles, contactos, conversaciones, mensajes, lugares, eventos)

-- ───────────── Perfiles ─────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-zA-Z0-9_.]{3,24}$'),
  display_name text not null,
  avatar_url text,
  status text not null default 'online' check (status in ('online','away','busy','offline')),
  personal_message text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
create policy "profiles readable by authenticated" on public.profiles
  for select to authenticated using (true);
create policy "profiles updatable by owner" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Crea el perfil al registrarse. username/display_name vienen de raw_user_meta_data.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  base text := coalesce(nullif(new.raw_user_meta_data->>'username',''), split_part(new.email,'@',1));
  uname text := regexp_replace(base, '[^a-zA-Z0-9_.]', '', 'g');
begin
  if length(uname) < 3 then uname := uname || substr(md5(new.id::text),1,4); end if;
  uname := left(uname, 24);
  if exists (select 1 from public.profiles where username = uname) then
    uname := left(uname, 19) || substr(md5(new.id::text),1,5);
  end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, uname, coalesce(nullif(new.raw_user_meta_data->>'display_name',''), uname));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────── Contactos ─────────────
create table public.contacts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  contact_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, contact_id),
  check (user_id <> contact_id)
);
alter table public.contacts enable row level security;
create policy "contacts own select" on public.contacts for select to authenticated using (user_id = auth.uid());
create policy "contacts own insert" on public.contacts for insert to authenticated with check (user_id = auth.uid());
create policy "contacts own delete" on public.contacts for delete to authenticated using (user_id = auth.uid());

-- ───────────── Lugares (cache de Overpass/OSM) ─────────────
create table public.places (
  id text primary key,                 -- 'osm:node/123'
  osm_type text not null,
  osm_id bigint not null,
  name text not null,
  category text not null,              -- restaurant, cafe, bar, park, museum, ...
  lat double precision not null,
  lon double precision not null,
  address text,
  tags jsonb not null default '{}'::jsonb,
  fetched_at timestamptz not null default now()
);
create index places_lat_lon_idx on public.places (lat, lon);
alter table public.places enable row level security;
create policy "places readable" on public.places for select to anon, authenticated using (true);

-- Celdas de cache (~1km) ya consultadas a Overpass; la edge function las usa para no repetir.
create table public.place_cache_cells (
  cell_key text primary key,           -- p.ej. '-33.45:-70.66'
  fetched_at timestamptz not null default now(),
  place_count int not null default 0
);
alter table public.place_cache_cells enable row level security;
create policy "cells readable" on public.place_cache_cells for select to anon, authenticated using (true);

-- ───────────── Conversaciones ─────────────
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('direct','group')),
  name text,
  avatar_url text,
  created_by uuid references public.profiles(id) on delete set null,
  place_id text references public.places(id) on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index conversation_members_user_idx on public.conversation_members (user_id);

create table public.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete set null,
  body text not null check (length(body) between 1 and 4000),
  kind text not null default 'text' check (kind in ('text','nudge','system')),
  created_at timestamptz not null default now()
);
create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc);

create or replace function public.is_member(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversation_members where conversation_id = conv and user_id = auth.uid());
$$;

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;

create policy "conversations members select" on public.conversations
  for select to authenticated using (public.is_member(id));
create policy "conversations members update" on public.conversations
  for update to authenticated using (public.is_member(id)) with check (public.is_member(id));

create policy "members visible to members" on public.conversation_members
  for select to authenticated using (public.is_member(conversation_id));
create policy "members update own read marker" on public.conversation_members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "members leave" on public.conversation_members
  for delete to authenticated using (user_id = auth.uid());

create policy "messages members select" on public.messages
  for select to authenticated using (public.is_member(conversation_id));
create policy "messages members insert" on public.messages
  for insert to authenticated with check (sender_id = auth.uid() and public.is_member(conversation_id));

create or replace function public.touch_conversation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end $$;
create trigger messages_touch_conversation after insert on public.messages
  for each row execute function public.touch_conversation();

-- ───────────── Eventos (en un lugar, con su chat grupal) ─────────────
create table public.events (
  id uuid primary key default gen_random_uuid(),
  place_id text not null references public.places(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  title text not null,
  description text default '',
  starts_at timestamptz not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index events_place_idx on public.events (place_id, starts_at);
alter table public.events enable row level security;
create policy "events readable" on public.events for select to authenticated using (true);
create policy "events insert own" on public.events for insert to authenticated with check (created_by = auth.uid());
create policy "events update own" on public.events for update to authenticated using (created_by = auth.uid());
create policy "events delete own" on public.events for delete to authenticated using (created_by = auth.uid());

-- ───────────── RPCs ─────────────
-- Abre (o reutiliza) el chat 1:1 con otro usuario.
create or replace function public.get_or_create_direct(other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare conv uuid;
begin
  if auth.uid() is null or other = auth.uid() then raise exception 'invalid user'; end if;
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

-- Crea un grupo con miembros (el creador queda como owner). place_id opcional.
create or replace function public.create_group(group_name text, member_ids uuid[], place text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare conv uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.conversations (type, name, created_by, place_id)
    values ('group', group_name, auth.uid(), place) returning id into conv;
  insert into public.conversation_members (conversation_id, user_id, role) values (conv, auth.uid(), 'owner');
  insert into public.conversation_members (conversation_id, user_id)
    select conv, m from unnest(coalesce(member_ids, '{}')) m where m <> auth.uid()
    on conflict do nothing;
  return conv;
end $$;

-- Añade miembros a un grupo del que ya soy miembro.
create or replace function public.add_group_members(conv uuid, member_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_member(conv) then raise exception 'not a member'; end if;
  insert into public.conversation_members (conversation_id, user_id)
    select conv, m from unnest(member_ids) m on conflict do nothing;
end $$;

-- Únete a un evento: te agrega a su chat grupal.
create or replace function public.join_event(ev uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare conv uuid;
begin
  select conversation_id into conv from public.events where id = ev;
  if conv is null then raise exception 'event has no chat'; end if;
  insert into public.conversation_members (conversation_id, user_id) values (conv, auth.uid()) on conflict do nothing;
  return conv;
end $$;

-- ───────────── Realtime ─────────────
alter publication supabase_realtime add table public.messages, public.conversation_members, public.profiles, public.conversations;
