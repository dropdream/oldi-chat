-- Día 2 (muro): feed global ordenable, eventos patrocinados, lugares en tendencia y tendencias de 8 hashtags.

-- ───────── Eventos patrocinados (solo service role / SQL; los usuarios no pueden marcarlos) ─────────
alter table public.events add column if not exists sponsored boolean not null default false;
alter table public.events add column if not exists sponsor_name text;

create or replace function public.events_lock_sponsored()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null then -- usuario autenticado: no puede marcar ni cambiar el patrocinio
    if tg_op = 'INSERT' then
      new.sponsored := false;
      new.sponsor_name := null;
    else
      new.sponsored := old.sponsored;
      new.sponsor_name := old.sponsor_name;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists events_lock_sponsored on public.events;
create trigger events_lock_sponsored before insert or update on public.events
  for each row execute function public.events_lock_sponsored();

-- ───────── Seguidos (la tabla follows la crea el agente de Lugares; mientras no exista, devuelve vacío) ─────────
create or replace function public.my_followed_ids()
returns setof uuid language plpgsql stable security definer set search_path = public as $$
declare col text;
begin
  if auth.uid() is null or to_regclass('public.follows') is null then return; end if;
  select column_name into col from information_schema.columns
    where table_schema = 'public' and table_name = 'follows' and column_name in ('followed_id', 'following_id', 'followee_id') limit 1;
  if col is null then return; end if;
  return query execute format('select %I from public.follows where follower_id = $1', col) using auth.uid();
end $$;
revoke all on function public.my_followed_ids() from public, anon;
grant execute on function public.my_followed_ids() to authenticated;

-- ───────── Feed: ids ordenados (el cliente los hidrata con POST_SELECT) ─────────
-- sort: relevancia | nuevos | viejos | seguidos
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
        + 2 * (select count(*) from public.posts r where r.repost_of = p.id) + 1)::float8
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

-- ───────── Hashtags en tendencia: top 8 de 24 h (si hay pocos, se completa con los últimos 7 días) ─────────
create or replace function public.trending_tags()
returns table (tag text, uses bigint)
language sql stable as $$
  with d as (select h.tag, count(*) as uses from public.post_hashtags h where h.created_at > now() - interval '24 hours' group by h.tag),
  w as (select h.tag, count(*) as uses from public.post_hashtags h where h.created_at > now() - interval '7 days' group by h.tag)
  select t.tag, t.uses from (
    select d.tag, d.uses from d
    union all
    select w.tag, w.uses from w where (select count(*) from d) < 4 and w.tag not in (select d2.tag from d d2)
  ) t
  order by t.uses desc, t.tag limit 8;
$$;
grant execute on function public.trending_tags() to authenticated;

-- ───────── Lugares en tendencia cerca: actividad = eventos próximos x3 + miembros de sus chats ─────────
create or replace function public.trending_places(lat double precision, lon double precision, radius_km double precision default 3)
returns table (id text, name text, category text, dist_km double precision, events bigint, members bigint)
language sql stable security definer set search_path = public as $$
  with c as (
    select p.id, p.name, p.category,
      2 * 6371 * asin(sqrt(power(sin(radians(p.lat - lat) / 2), 2) + cos(radians(lat)) * cos(radians(p.lat)) * power(sin(radians(p.lon - lon) / 2), 2))) as dist_km,
      count(e.id) as events,
      coalesce(sum((select count(*) from public.conversation_members m where m.conversation_id = e.conversation_id)), 0)::bigint as members
    from public.places p
    join public.events e on e.place_id = p.id and e.starts_at >= now()
    where auth.uid() is not null and abs(p.lat - lat) < radius_km / 111.0 and abs(p.lon - lon) < radius_km / 90.0
    group by p.id
  )
  select c.id, c.name, c.category, c.dist_km, c.events, c.members from c
  where c.dist_km <= radius_km
  order by c.events * 3 + c.members desc, c.dist_km
  limit 6;
$$;
revoke all on function public.trending_places(double precision, double precision, double precision) from public, anon;
grant execute on function public.trending_places(double precision, double precision, double precision) to authenticated;

-- ───────── Siembra: 3 eventos patrocinados (marcas ficticias) cerca de la UDP, ligados a grupos con intereses ─────────
do $$
declare g uuid; r record;
begin
  for r in select * from (values
    ('Kódigo Labs Meetup', 'Kódigo Labs', 'Noche de código y pizza: demos de apps con Supabase.', 'osm:node/4454179104', 2, array['Tecnología','Supabase'], 'Meetup Kódigo Labs'),
    ('Nubia Café · Jam de música', 'Nubia Café', 'Jam abierta de música en vivo con café de especialidad.', 'osm:node/8348989740', 3, array['Música','Chelas'], 'Jam Nubia Café'),
    ('Brisa Sport · Running 5K', 'Brisa Sport', 'Trote grupal de 5 km y bebida incluida.', 'osm:node/8355333645', 5, array['Deportes','Viajes'], 'Running Brisa Sport')
  ) as t(title, sponsor, descr, place, days, ints, grp)
  loop
    if exists (select 1 from public.events where title = r.title) then continue; end if;
    insert into public.conversations (type, name, interests) values ('group', r.grp, r.ints) returning id into g;
    insert into public.events (place_id, conversation_id, title, description, starts_at, sponsored, sponsor_name)
      values (r.place, g, r.title, r.descr, date_trunc('day', now()) + make_interval(days => r.days, hours => 20), true, r.sponsor);
  end loop;
end $$;
