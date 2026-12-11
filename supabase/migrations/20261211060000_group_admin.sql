-- Core (día 2): editar y eliminar grupos. Solo quien creó el grupo (created_by o rol owner) puede hacerlo.

alter table public.conversations add column if not exists banner_url text;
alter table public.conversations add column if not exists banner_color text;
alter table public.conversations drop constraint if exists conversations_banner_color_check;
alter table public.conversations add constraint conversations_banner_color_check
  check (banner_color is null or banner_color in ('azul', 'celeste', 'turquesa', 'indigo', 'noche'));

create or replace function public.is_group_owner(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1 from public.conversations c
    where c.id = conv and c.type = 'group'
      and (c.created_by = auth.uid()
        or exists (select 1 from public.conversation_members m
                   where m.conversation_id = c.id and m.user_id = auth.uid() and m.role = 'owner'))
  );
$$;
revoke all on function public.is_group_owner(uuid) from public, anon;
grant execute on function public.is_group_owner(uuid) to authenticated;

-- Antes cualquier miembro podía actualizar la fila (renombrar por API). Ahora todo cambio pasa por RPCs
-- security definer (update_group, set_group_interests, trigger de last_message_at).
drop policy if exists "conversations members update" on public.conversations;

-- Bucket público para imagen y banner del grupo: <conversation_id>/<archivo>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('group-assets', 'group-assets', true, 5242880, array['image/*'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/*'];

drop policy if exists "group-assets public read" on storage.objects;
create policy "group-assets public read" on storage.objects
  for select using (bucket_id = 'group-assets');
drop policy if exists "group-assets owner insert" on storage.objects;
create policy "group-assets owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'group-assets' and public.is_group_owner(((storage.foldername(name))[1])::uuid));
drop policy if exists "group-assets owner update" on storage.objects;
create policy "group-assets owner update" on storage.objects
  for update to authenticated
  using (bucket_id = 'group-assets' and public.is_group_owner(((storage.foldername(name))[1])::uuid));
drop policy if exists "group-assets owner delete" on storage.objects;
create policy "group-assets owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'group-assets' and public.is_group_owner(((storage.foldername(name))[1])::uuid));

-- El creador puede borrar los adjuntos del grupo (chat-media/<conv>/…) al eliminarlo.
-- Storage no permite borrar storage.objects desde SQL, así que el cliente lo hace con la API antes del RPC.
drop policy if exists "chat-media group owner delete" on storage.objects;
create policy "chat-media group owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'chat-media' and public.is_group_owner(((storage.foldername(name))[1])::uuid));

-- Editar grupo: recibe el estado final (nombre, imagen, banner, color) y deja un mensaje de sistema por cambio.
create or replace function public.update_group(
  conv uuid, new_name text, new_avatar_url text, new_banner_url text, new_banner_color text
) returns void language plpgsql security definer set search_path = public as $$
declare
  c public.conversations;
  who text;
  prefix text := '%/storage/v1/object/public/group-assets/' || conv::text || '/%';
  clean_name text := left(btrim(coalesce(new_name, '')), 60);
begin
  if not public.is_group_owner(conv) then raise exception 'solo quien creó el grupo puede editarlo'; end if;
  if clean_name = '' then raise exception 'el grupo necesita un nombre'; end if;
  if new_avatar_url is not null and new_avatar_url not like prefix then raise exception 'imagen no válida'; end if;
  if new_banner_url is not null and new_banner_url not like prefix then raise exception 'banner no válido'; end if;

  select * into c from public.conversations where id = conv for update;
  select display_name into who from public.profiles where id = auth.uid();

  update public.conversations
     set name = clean_name, avatar_url = new_avatar_url, banner_url = new_banner_url, banner_color = new_banner_color
   where id = conv;

  if c.name is distinct from clean_name then
    insert into public.messages (conversation_id, sender_id, kind, body)
    values (conv, auth.uid(), 'system', who || ' cambió el nombre del grupo a «' || clean_name || '»');
  end if;
  if c.avatar_url is distinct from new_avatar_url then
    insert into public.messages (conversation_id, sender_id, kind, body)
    values (conv, auth.uid(), 'system',
      who || case when new_avatar_url is null then ' quitó la imagen del grupo' else ' cambió la imagen del grupo' end);
  end if;
  if c.banner_url is distinct from new_banner_url or c.banner_color is distinct from new_banner_color then
    insert into public.messages (conversation_id, sender_id, kind, body)
    values (conv, auth.uid(), 'system', who || ' cambió el fondo del grupo');
  end if;
end $$;
revoke all on function public.update_group(uuid, text, text, text, text) from public, anon;
grant execute on function public.update_group(uuid, text, text, text, text) to authenticated;

-- Eliminar grupo: cascada a miembros, mensajes, encuestas y sorteos. Los eventos ligados se borran
-- (un evento existe para tener su chat; con conversation_id null, join_event fallaría).
create or replace function public.delete_group(conv uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_group_owner(conv) then raise exception 'solo quien creó el grupo puede eliminarlo'; end if;
  delete from public.events where conversation_id = conv;
  delete from public.conversations where id = conv and type = 'group';
end $$;
revoke all on function public.delete_group(uuid) from public, anon;
grant execute on function public.delete_group(uuid) to authenticated;

-- Salir del grupo (los no creadores). Deja un aviso de sistema antes de salir.
create or replace function public.leave_group(conv uuid)
returns void language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if not public.is_member(conv) then raise exception 'not a member'; end if;
  if not exists (select 1 from public.conversations where id = conv and type = 'group') then
    raise exception 'solo se puede salir de grupos';
  end if;
  select display_name into who from public.profiles where id = auth.uid();
  insert into public.messages (conversation_id, sender_id, kind, body)
  values (conv, auth.uid(), 'system', who || ' salió del grupo');
  delete from public.conversation_members where conversation_id = conv and user_id = auth.uid();
end $$;
revoke all on function public.leave_group(uuid) from public, anon;
grant execute on function public.leave_group(uuid) to authenticated;
