-- Muro de perfil tipo X: posts, hashtags, likes, reposts, visibilidad.

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 1000),
  repost_of uuid references public.posts(id) on delete set null,
  created_at timestamptz not null default now(),
  check (char_length(body) >= 1 or repost_of is not null)
);
create index posts_author_idx on public.posts (author_id, created_at desc);
create index posts_created_idx on public.posts (created_at desc);

create table public.post_hashtags (
  post_id uuid not null references public.posts(id) on delete cascade,
  tag text not null,
  created_at timestamptz not null default now(),
  primary key (post_id, tag)
);
create index post_hashtags_tag_idx on public.post_hashtags (tag, created_at desc);

create table public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- ¿Puede el usuario actual ver el muro de `author`?
create or replace function public.can_view_wall(author uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select auth.uid() is not null and (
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
grant execute on function public.can_view_wall(uuid) to authenticated;

create or replace function public.post_author(p uuid)
returns uuid language sql security definer set search_path = public stable
as $$ select author_id from public.posts where id = p $$;
grant execute on function public.post_author(uuid) to authenticated;

-- Hashtags extraídos en BD al publicar.
create or replace function public.extract_post_hashtags()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.post_hashtags (post_id, tag)
  select new.id, t from (
    select distinct lower(m[1]) as t
    from regexp_matches(new.body, '#([[:alnum:]_]{1,40})', 'g') as m
  ) s
  on conflict do nothing;
  return new;
end $$;
create trigger posts_extract_hashtags after insert on public.posts
  for each row execute function public.extract_post_hashtags();

alter table public.posts enable row level security;
alter table public.post_hashtags enable row level security;
alter table public.post_likes enable row level security;

create policy "posts visible" on public.posts for select to authenticated
  using (public.can_view_wall(author_id));
create policy "posts insert own" on public.posts for insert to authenticated
  with check (author_id = auth.uid());
create policy "posts delete own" on public.posts for delete to authenticated
  using (author_id = auth.uid());

create policy "hashtags visible" on public.post_hashtags for select to authenticated
  using (public.can_view_wall(public.post_author(post_id)));

create policy "likes visible" on public.post_likes for select to authenticated
  using (public.can_view_wall(public.post_author(post_id)));
create policy "likes insert own" on public.post_likes for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_wall(public.post_author(post_id)));
create policy "likes delete own" on public.post_likes for delete to authenticated
  using (user_id = auth.uid());

-- Tendencias: top hashtags últimas 24 h, solo de muros visibles (RLS aplica por ser invoker).
create or replace function public.trending_tags()
returns table (tag text, uses bigint)
language sql stable
as $$
  select h.tag, count(*) as uses
  from public.post_hashtags h
  where h.created_at > now() - interval '24 hours'
  group by h.tag
  order by uses desc, h.tag
  limit 5;
$$;
grant execute on function public.trending_tags() to authenticated;

alter publication supabase_realtime add table public.posts;
alter publication supabase_realtime add table public.post_likes;
