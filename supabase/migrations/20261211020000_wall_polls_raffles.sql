-- Encuestas y sorteos adjuntos a publicaciones del muro (post_id en vez de conversation_id).
alter table public.polls alter column conversation_id drop not null;
alter table public.polls add column if not exists post_id uuid references public.posts(id) on delete cascade;
alter table public.polls drop constraint if exists polls_target_check;
alter table public.polls add constraint polls_target_check check (conversation_id is not null or post_id is not null);
create unique index if not exists polls_post_uidx on public.polls (post_id) where post_id is not null;

alter table public.raffles alter column conversation_id drop not null;
alter table public.raffles add column if not exists post_id uuid references public.posts(id) on delete cascade;
alter table public.raffles drop constraint if exists raffles_target_check;
alter table public.raffles add constraint raffles_target_check check (conversation_id is not null or post_id is not null);
create unique index if not exists raffles_post_uidx on public.raffles (post_id) where post_id is not null;

alter table public.posts drop constraint if exists posts_check;

-- Lectura de las que cuelgan de un post: quien pueda ver el muro del autor.
create policy "polls wall select" on public.polls for select to authenticated
  using (post_id is not null and public.can_view_wall(public.post_author(post_id)));
create policy "poll_options wall select" on public.poll_options for select to authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and p.post_id is not null and public.can_view_wall(public.post_author(p.post_id))));
create policy "poll_votes wall select" on public.poll_votes for select to authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and p.post_id is not null and public.can_view_wall(public.post_author(p.post_id))));
create policy "raffles wall select" on public.raffles for select to authenticated
  using (post_id is not null and public.can_view_wall(public.post_author(post_id)));
create policy "raffle_entries wall select" on public.raffle_entries for select to authenticated
  using (exists (select 1 from public.raffles r where r.id = raffle_id and r.post_id is not null and public.can_view_wall(public.post_author(r.post_id))));

create or replace function public.create_post_poll(p uuid, question text, options text[], multiple boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid; labels text[]; i int;
begin
  if public.post_author(p) is distinct from auth.uid() then raise exception 'no es tu publicación'; end if;
  select coalesce(array_agg(btrim(o)) filter (where btrim(o) <> ''), '{}') into labels from unnest(options) o;
  if coalesce(array_length(labels,1),0) < 2 or array_length(labels,1) > 6 then raise exception 'la encuesta necesita entre 2 y 6 opciones'; end if;
  insert into public.polls (post_id, created_by, question, multiple) values (p, auth.uid(), btrim(question), coalesce(multiple,false)) returning id into pid;
  for i in 1..array_length(labels,1) loop
    insert into public.poll_options (poll_id, label, position) values (pid, labels[i], i);
  end loop;
  return pid;
end $$;

create or replace function public.vote_post_poll(poll uuid, option_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare pl public.polls%rowtype; ids uuid[];
begin
  select * into pl from public.polls where id = poll and post_id is not null;
  if not found or not public.can_view_wall(public.post_author(pl.post_id)) then raise exception 'not allowed'; end if;
  if pl.closed then raise exception 'encuesta cerrada'; end if;
  select coalesce(array_agg(o.id), '{}') into ids from public.poll_options o where o.poll_id = poll and o.id = any(option_ids);
  if coalesce(array_length(ids,1),0) = 0 then raise exception 'elige una opción'; end if;
  if not pl.multiple then ids := ids[1:1]; end if;
  delete from public.poll_votes where poll_id = poll and user_id = auth.uid();
  insert into public.poll_votes (poll_id, option_id, user_id) select poll, x, auth.uid() from unnest(ids) x;
end $$;

create or replace function public.create_post_raffle(p uuid, title text, prize text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if public.post_author(p) is distinct from auth.uid() then raise exception 'no es tu publicación'; end if;
  insert into public.raffles (post_id, created_by, title, prize) values (p, auth.uid(), btrim(title), btrim(coalesce(prize,''))) returning id into rid;
  return rid;
end $$;

create or replace function public.join_post_raffle(r uuid)
returns void language plpgsql security definer set search_path = public as $$
declare rf public.raffles%rowtype;
begin
  select * into rf from public.raffles where id = r and post_id is not null;
  if not found or not public.can_view_wall(public.post_author(rf.post_id)) then raise exception 'not allowed'; end if;
  if rf.drawn_at is not null then raise exception 'el sorteo ya se realizó'; end if;
  insert into public.raffle_entries (raffle_id, user_id) values (r, auth.uid()) on conflict do nothing;
end $$;

-- Solo el creador; sin mensaje de sistema (el ganador se ve en la tarjeta).
create or replace function public.draw_post_raffle(r uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare rf public.raffles%rowtype; win uuid;
begin
  select * into rf from public.raffles where id = r and post_id is not null for update;
  if not found or rf.created_by is distinct from auth.uid() then raise exception 'solo el creador puede sortear'; end if;
  if rf.drawn_at is not null then raise exception 'el sorteo ya se realizó'; end if;
  select user_id into win from public.raffle_entries where raffle_id = r order by random() limit 1;
  if win is null then raise exception 'nadie se ha inscrito'; end if;
  update public.raffles set winner_id = win, drawn_at = now() where id = r;
  return win;
end $$;

grant execute on function public.create_post_poll(uuid,text,text[],boolean), public.vote_post_poll(uuid,uuid[]),
  public.create_post_raffle(uuid,text,text), public.join_post_raffle(uuid), public.draw_post_raffle(uuid) to authenticated;
