-- Intereses para sugerir grupos afines.
alter table public.profiles add column if not exists interests text[] not null default '{}';
alter table public.conversations add column if not exists interests text[] not null default '{}';

-- Grupos que no son míos, con intereses en común (definir intereses = el grupo acepta ser sugerido).
create or replace function public.suggested_groups()
returns table (id uuid, name text, common text[], member_count bigint)
language sql stable security definer set search_path = public as $$
  with mine as (select interests from public.profiles where id = auth.uid())
  select c.id, coalesce(c.name, 'Grupo'),
    array(select i from unnest(c.interests) i where i = any (mine.interests)) as common,
    (select count(*) from public.conversation_members m where m.conversation_id = c.id) as member_count
  from public.conversations c, mine
  where auth.uid() is not null
    and c.type = 'group'
    and cardinality(c.interests) > 0
    and c.interests && mine.interests
    and not exists (select 1 from public.conversation_members m where m.conversation_id = c.id and m.user_id = auth.uid())
  order by cardinality(array(select i from unnest(c.interests) i where i = any (mine.interests))) desc, c.last_message_at desc
  limit 10;
$$;

-- Solo se puede entrar a grupos que aceptan ser sugeridos (interests no vacío).
create or replace function public.join_suggested_group(conv uuid)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not exists (select 1 from public.conversations where id = conv and type = 'group' and cardinality(interests) > 0) then
    raise exception 'este grupo no acepta sugerencias';
  end if;
  insert into public.conversation_members (conversation_id, user_id) values (conv, auth.uid()) on conflict do nothing;
  return conv;
end $$;

-- Solo miembros; máx. 10 intereses, normalizados.
create or replace function public.set_group_interests(conv uuid, tags text[])
returns void language plpgsql security definer set search_path = public as $$
declare clean text[];
begin
  if not public.is_member(conv) then raise exception 'not a member'; end if;
  select coalesce(array_agg(distinct left(btrim(t), 24)) filter (where btrim(t) <> ''), '{}') into clean from unnest(coalesce(tags, '{}')) t;
  if cardinality(clean) > 10 then raise exception 'máximo 10 intereses'; end if;
  update public.conversations set interests = clean where id = conv and type = 'group';
end $$;

revoke all on function public.suggested_groups() from public, anon;
revoke all on function public.join_suggested_group(uuid) from public, anon;
revoke all on function public.set_group_interests(uuid, text[]) from public, anon;
grant execute on function public.suggested_groups() to authenticated;
grant execute on function public.join_suggested_group(uuid) to authenticated;
grant execute on function public.set_group_interests(uuid, text[]) to authenticated;

-- Siembra de demo: usuarios demo y el grupo 'Builder Day'.
update public.profiles set interests = case username
  when 'jhondoe' then '{Supabase,Tecnología}'::text[]
  when 'janedoe' then '{Música,Chelas}'::text[]
  when 'camirojas' then '{Tecnología,Gaming}'::text[]
  when 'matifuentes' then '{Supabase,Emprendimiento}'::text[]
  when 'valesoto' then '{Chelas,Viajes}'::text[]
  when 'benjamunoz' then '{Deportes,Cine}'::text[]
  else interests end
where username in ('jhondoe','janedoe','camirojas','matifuentes','valesoto','benjamunoz');
update public.conversations set interests = '{Supabase,Tecnología,Chelas}'::text[] where type = 'group' and name ilike '%Builder Day%';
