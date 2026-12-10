-- Encuestas y sorteos en chats grupales.

-- messages.kind: todos los tipos (incluye audio, poll y raffle). Idempotente.
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind in ('text','nudge','system','sticker','image','video','file','audio','poll','raffle'));

-- ───────────── Encuestas ─────────────
create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  question text not null check (length(question) between 1 and 300),
  multiple boolean not null default false,
  closes_at timestamptz,
  closed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists polls_conversation_idx on public.polls (conversation_id);

create table if not exists public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  label text not null check (length(label) between 1 and 120),
  position int not null default 0
);
create index if not exists poll_options_poll_idx on public.poll_options (poll_id, position);

create table if not exists public.poll_votes (
  poll_id uuid not null references public.polls(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (poll_id, option_id, user_id)
);

-- ───────────── Sorteos ─────────────
create table if not exists public.raffles (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  title text not null check (length(title) between 1 and 120),
  prize text not null default '' check (length(prize) <= 120),
  winner_id uuid references public.profiles(id) on delete set null,
  drawn_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists raffles_conversation_idx on public.raffles (conversation_id);

create table if not exists public.raffle_entries (
  raffle_id uuid not null references public.raffles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (raffle_id, user_id)
);

-- ───────────── RLS: lectura para miembros; escritura solo vía RPC ─────────────
alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
alter table public.raffles enable row level security;
alter table public.raffle_entries enable row level security;

drop policy if exists "polls members select" on public.polls;
create policy "polls members select" on public.polls
  for select to authenticated using (public.is_member(conversation_id));

drop policy if exists "poll_options members select" on public.poll_options;
create policy "poll_options members select" on public.poll_options
  for select to authenticated using (
    exists (select 1 from public.polls p where p.id = poll_id and public.is_member(p.conversation_id)));

drop policy if exists "poll_votes members select" on public.poll_votes;
create policy "poll_votes members select" on public.poll_votes
  for select to authenticated using (
    exists (select 1 from public.polls p where p.id = poll_id and public.is_member(p.conversation_id)));

drop policy if exists "raffles members select" on public.raffles;
create policy "raffles members select" on public.raffles
  for select to authenticated using (public.is_member(conversation_id));

drop policy if exists "raffle_entries members select" on public.raffle_entries;
create policy "raffle_entries members select" on public.raffle_entries
  for select to authenticated using (
    exists (select 1 from public.raffles r where r.id = raffle_id and public.is_member(r.conversation_id)));

-- ───────────── RPCs ─────────────
-- Crea encuesta + opciones + mensaje kind='poll' (attachment {poll_id}). Devuelve el id de la encuesta.
create or replace function public.create_poll(
  conv uuid, question text, options text[], multiple boolean default false, closes timestamptz default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid; labels text[]; i int;
begin
  if auth.uid() is null or not public.is_member(conv) then raise exception 'not a member'; end if;
  select coalesce(array_agg(btrim(o)) filter (where btrim(o) <> ''), '{}') into labels from unnest(options) o;
  if coalesce(array_length(labels, 1), 0) < 2 or array_length(labels, 1) > 6 then
    raise exception 'la encuesta necesita entre 2 y 6 opciones';
  end if;
  insert into public.polls (conversation_id, created_by, question, multiple, closes_at)
    values (conv, auth.uid(), btrim(question), coalesce(multiple, false), closes) returning id into pid;
  for i in 1..array_length(labels, 1) loop
    insert into public.poll_options (poll_id, label, position) values (pid, labels[i], i);
  end loop;
  insert into public.messages (conversation_id, sender_id, kind, body, attachment)
    values (conv, auth.uid(), 'poll', '📊 ' || btrim(question), jsonb_build_object('poll_id', pid));
  return pid;
end $$;

-- Reemplaza los votos del usuario (si no es múltiple, solo uno).
create or replace function public.vote_poll(poll uuid, option_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare p public.polls%rowtype; ids uuid[];
begin
  select * into p from public.polls where id = poll;
  if not found or auth.uid() is null or not public.is_member(p.conversation_id) then raise exception 'not allowed'; end if;
  if p.closed or (p.closes_at is not null and p.closes_at <= now()) then raise exception 'encuesta cerrada'; end if;
  select coalesce(array_agg(o.id), '{}') into ids from public.poll_options o
    where o.poll_id = poll and o.id = any(option_ids);
  if coalesce(array_length(ids, 1), 0) = 0 then raise exception 'elige al menos una opción'; end if;
  if not p.multiple then ids := ids[1:1]; end if;
  delete from public.poll_votes where poll_id = poll and user_id = auth.uid();
  insert into public.poll_votes (poll_id, option_id, user_id)
    select poll, x, auth.uid() from unnest(ids) x;
end $$;

create or replace function public.close_poll(poll uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.polls set closed = true where id = poll and created_by = auth.uid();
  if not found then raise exception 'solo el creador puede cerrar la encuesta'; end if;
end $$;

create or replace function public.create_raffle(conv uuid, title text, prize text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if auth.uid() is null or not public.is_member(conv) then raise exception 'not a member'; end if;
  insert into public.raffles (conversation_id, created_by, title, prize)
    values (conv, auth.uid(), btrim(title), btrim(coalesce(prize, ''))) returning id into rid;
  insert into public.messages (conversation_id, sender_id, kind, body, attachment)
    values (conv, auth.uid(), 'raffle', '🎁 ' || btrim(title), jsonb_build_object('raffle_id', rid));
  return rid;
end $$;

create or replace function public.join_raffle(r uuid)
returns void language plpgsql security definer set search_path = public as $$
declare rf public.raffles%rowtype;
begin
  select * into rf from public.raffles where id = r;
  if not found or auth.uid() is null or not public.is_member(rf.conversation_id) then raise exception 'not allowed'; end if;
  if rf.drawn_at is not null then raise exception 'el sorteo ya se realizó'; end if;
  insert into public.raffle_entries (raffle_id, user_id) values (r, auth.uid()) on conflict do nothing;
end $$;

create or replace function public.leave_raffle(r uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.raffles where id = r and drawn_at is not null) then
    raise exception 'el sorteo ya se realizó';
  end if;
  delete from public.raffle_entries where raffle_id = r and user_id = auth.uid();
end $$;

-- Solo el creador, solo una vez; elige al azar entre los inscritos. Devuelve el ganador.
create or replace function public.draw_raffle(r uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare rf public.raffles%rowtype; win uuid; wname text;
begin
  select * into rf from public.raffles where id = r for update;
  if not found or rf.created_by is distinct from auth.uid() then raise exception 'solo el creador puede sortear'; end if;
  if rf.drawn_at is not null then raise exception 'el sorteo ya se realizó'; end if;
  select user_id into win from public.raffle_entries where raffle_id = r order by random() limit 1;
  if win is null then raise exception 'nadie se ha inscrito'; end if;
  update public.raffles set winner_id = win, drawn_at = now() where id = r;
  select display_name into wname from public.profiles where id = win;
  insert into public.messages (conversation_id, sender_id, kind, body)
    values (rf.conversation_id, auth.uid(), 'system',
      '🎉 ' || wname || ' ganó ' || case when rf.prize <> '' then rf.prize else rf.title end);
  return win;
end $$;

-- ───────────── Realtime ─────────────
do $$
declare t text;
begin
  foreach t in array array['polls','poll_options','poll_votes','raffles','raffle_entries'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
