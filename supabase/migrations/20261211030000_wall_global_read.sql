-- Feed global: todas las publicaciones (y sus encuestas/sorteos/likes/hashtags) son legibles por cualquier usuario autenticado.
-- can_view_wall sigue existiendo (regla de UI para /app/u/[username]).

drop policy if exists "posts visible" on public.posts;
create policy "posts visible" on public.posts for select to authenticated using (true);

drop policy if exists "hashtags visible" on public.post_hashtags;
create policy "hashtags visible" on public.post_hashtags for select to authenticated using (true);

drop policy if exists "likes visible" on public.post_likes;
create policy "likes visible" on public.post_likes for select to authenticated using (true);
drop policy if exists "likes insert own" on public.post_likes;
create policy "likes insert own" on public.post_likes for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "polls wall select" on public.polls;
create policy "polls wall select" on public.polls for select to authenticated using (post_id is not null);
drop policy if exists "poll_options wall select" on public.poll_options;
create policy "poll_options wall select" on public.poll_options for select to authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and p.post_id is not null));
drop policy if exists "poll_votes wall select" on public.poll_votes;
create policy "poll_votes wall select" on public.poll_votes for select to authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and p.post_id is not null));
drop policy if exists "raffles wall select" on public.raffles;
create policy "raffles wall select" on public.raffles for select to authenticated using (post_id is not null);
drop policy if exists "raffle_entries wall select" on public.raffle_entries;
create policy "raffle_entries wall select" on public.raffle_entries for select to authenticated
  using (exists (select 1 from public.raffles r where r.id = raffle_id and r.post_id is not null));

-- Votar / inscribirse: cualquier autenticado.
create or replace function public.vote_post_poll(poll uuid, option_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare pl public.polls%rowtype; ids uuid[];
begin
  select * into pl from public.polls where id = poll and post_id is not null;
  if not found or auth.uid() is null then raise exception 'not allowed'; end if;
  if pl.closed then raise exception 'encuesta cerrada'; end if;
  select coalesce(array_agg(o.id), '{}') into ids from public.poll_options o where o.poll_id = poll and o.id = any(option_ids);
  if coalesce(array_length(ids,1),0) = 0 then raise exception 'elige una opción'; end if;
  if not pl.multiple then ids := ids[1:1]; end if;
  delete from public.poll_votes where poll_id = poll and user_id = auth.uid();
  insert into public.poll_votes (poll_id, option_id, user_id) select poll, x, auth.uid() from unnest(ids) x;
end $$;

create or replace function public.join_post_raffle(r uuid)
returns void language plpgsql security definer set search_path = public as $$
declare rf public.raffles%rowtype;
begin
  select * into rf from public.raffles where id = r and post_id is not null;
  if not found or auth.uid() is null then raise exception 'not allowed'; end if;
  if rf.drawn_at is not null then raise exception 'el sorteo ya se realizó'; end if;
  insert into public.raffle_entries (raffle_id, user_id) values (r, auth.uid()) on conflict do nothing;
end $$;
