-- Comentarios en posts y menciones con @.

-- ───────────── Comentarios ─────────────
create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) >= 1 and char_length(body) <= 1000), -- tope de seguridad; el límite de 250 grafemas lo aplica el cliente
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_idx on public.post_comments (post_id, created_at);

alter table public.post_comments enable row level security;
drop policy if exists "comments readable" on public.post_comments;
create policy "comments readable" on public.post_comments for select to authenticated using (true);

-- Insert propio; no se comenta si hay bloqueo con el autor del post.
drop policy if exists "comments insert own" on public.post_comments;
create policy "comments insert own" on public.post_comments
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and not exists (
      select 1 from public.posts p
      where p.id = post_id and public.is_blocked_between(auth.uid(), p.author_id)
    )
  );

-- Borra el autor del comentario o el autor del post.
drop policy if exists "comments delete own or post owner" on public.post_comments;
create policy "comments delete own or post owner" on public.post_comments
  for delete to authenticated
  using (
    author_id = auth.uid()
    or exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid())
  );

-- ───────────── Menciones ─────────────
create table if not exists public.post_mentions (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists post_mentions_user_idx on public.post_mentions (user_id, created_at desc);

create table if not exists public.comment_mentions (
  comment_id uuid not null references public.post_comments(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists comment_mentions_user_idx on public.comment_mentions (user_id, created_at desc);

-- Lectura para authenticated; nadie escribe directo (solo los triggers).
alter table public.post_mentions enable row level security;
alter table public.comment_mentions enable row level security;
drop policy if exists "post_mentions readable" on public.post_mentions;
create policy "post_mentions readable" on public.post_mentions for select to authenticated using (true);
drop policy if exists "comment_mentions readable" on public.comment_mentions;
create policy "comment_mentions readable" on public.comment_mentions for select to authenticated using (true);

-- ids de usuarios mencionados con @username válidos en un texto (sin el autor ni usuarios con bloqueo).
create or replace function public.mentioned_user_ids(body text, author uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select distinct p.id
  from regexp_matches(coalesce(body, ''), '@([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*)', 'g') m
  join public.profiles p on lower(p.username) = lower(m[1])
  where p.id <> author and not public.is_blocked_between(author, p.id);
$$;
revoke all on function public.mentioned_user_ids(text, uuid) from public, anon, authenticated;

create or replace function public.extract_post_mentions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.post_mentions (post_id, user_id)
  select new.id, u from public.mentioned_user_ids(new.body, new.author_id) u
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists posts_extract_mentions on public.posts;
create trigger posts_extract_mentions after insert on public.posts
  for each row execute function public.extract_post_mentions();

create or replace function public.extract_comment_mentions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.comment_mentions (comment_id, post_id, user_id)
  select new.id, new.post_id, u from public.mentioned_user_ids(new.body, new.author_id) u
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists comments_extract_mentions on public.post_comments;
create trigger comments_extract_mentions after insert on public.post_comments
  for each row execute function public.extract_comment_mentions();

-- ───────────── Realtime ─────────────
do $$
declare t text;
begin
  foreach t in array array['post_comments','post_mentions','comment_mentions'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ───────────── Relevancia del feed: +1,5 por comentario ─────────────
create or replace function public.feed_posts(sort text default 'relevancia', page_size int default 20, page_offset int default 0)
returns table (id uuid)
language sql stable set search_path = public as $$
  with me as (
    select coalesce(array_agg(translate(lower(i), 'áéíóúüñ', 'aeiouun')), '{}') as ints
    from public.profiles p, unnest(p.interests) i where p.id = auth.uid()
  ), followed as (select f as uid from public.my_followed_ids() f),
  scored as (
    select p.id, p.created_at,
      ((select count(*) from public.post_likes l where l.post_id = p.id)
        + 2 * (select count(*) from public.posts r where r.repost_of = p.id)
        + 1.5 * (select count(*) from public.post_comments c where c.post_id = p.id) + 1)::float8
      / power(extract(epoch from now() - p.created_at) / 3600 + 2, 1.5)
      * case when p.author_id in (select uid from followed) then 2 else 1 end
      * case when exists (
          select 1 from public.post_hashtags h, me
          where h.post_id = p.id and translate(lower(h.tag), 'áéíóúüñ', 'aeiouun') = any (me.ints)
        ) then 1.5 else 1 end as score
    from public.posts p
    where not public.is_blocked_between(auth.uid(), p.author_id)
      and (sort <> 'seguidos' or p.author_id in (select uid from followed))
  )
  select s.id from scored s
  order by
    case when sort not in ('nuevos', 'viejos', 'seguidos') then s.score end desc nulls last,
    case when sort = 'viejos' then s.created_at end asc,
    s.created_at desc
  limit greatest(1, least(page_size, 50)) offset greatest(0, page_offset);
$$;
revoke all on function public.feed_posts(text, int, int) from public, anon;
grant execute on function public.feed_posts(text, int, int) to authenticated;
