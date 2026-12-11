-- Pestaña "Menciones": menciones recibidas (posts y comentarios) y contador de no vistas.
-- "Visto" se guarda en la BD (no en localStorage) para que el badge sea consistente entre dispositivos y sesiones.
alter table public.profiles add column if not exists mentions_seen_at timestamptz not null default now();

-- Menciones hacia mí, más recientes primero; sin bloqueos (en cualquier dirección con quien me mencionó).
create or replace function public.my_mentions(page_size int default 30, page_offset int default 0)
returns table (kind text, post_id uuid, comment_id uuid, created_at timestamptz)
language sql stable set search_path = public as $$
  select m.kind, m.post_id, m.comment_id, m.created_at from (
    select 'post'::text as kind, pm.post_id, null::uuid as comment_id, pm.created_at
    from public.post_mentions pm
    join public.posts p on p.id = pm.post_id
    where pm.user_id = auth.uid() and not public.is_blocked_between(auth.uid(), p.author_id)
    union all
    select 'comment'::text, cm.post_id, cm.comment_id, cm.created_at
    from public.comment_mentions cm
    join public.post_comments c on c.id = cm.comment_id
    where cm.user_id = auth.uid() and not public.is_blocked_between(auth.uid(), c.author_id)
  ) m
  order by m.created_at desc
  limit greatest(1, least(page_size, 50)) offset greatest(0, page_offset);
$$;

create or replace function public.unseen_mentions_count()
returns int language sql stable set search_path = public as $$
  select count(*)::int from (
    select pm.created_at from public.post_mentions pm
    join public.posts p on p.id = pm.post_id
    where pm.user_id = auth.uid() and not public.is_blocked_between(auth.uid(), p.author_id)
    union all
    select cm.created_at from public.comment_mentions cm
    join public.post_comments c on c.id = cm.comment_id
    where cm.user_id = auth.uid() and not public.is_blocked_between(auth.uid(), c.author_id)
  ) x
  where x.created_at > (select mentions_seen_at from public.profiles where id = auth.uid());
$$;

create or replace function public.mark_mentions_seen()
returns void language sql security definer set search_path = public as $$
  update public.profiles set mentions_seen_at = now() where id = auth.uid();
$$;

revoke all on function public.my_mentions(int, int) from public, anon;
revoke all on function public.unseen_mentions_count() from public, anon;
revoke all on function public.mark_mentions_seen() from public, anon;
grant execute on function public.my_mentions(int, int) to authenticated;
grant execute on function public.unseen_mentions_count() to authenticated;
grant execute on function public.mark_mentions_seen() to authenticated;
