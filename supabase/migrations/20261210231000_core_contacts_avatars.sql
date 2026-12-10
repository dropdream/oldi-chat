-- Core: búsqueda de perfil por correo (solo datos públicos) y bucket de avatares.

create or replace function public.find_profile_by_email(email_input text)
returns table (id uuid, username text, display_name text)
language sql stable security definer set search_path = public, auth as $$
  select p.id, p.username, p.display_name
  from auth.users u join public.profiles p on p.id = u.id
  where auth.uid() is not null and lower(u.email) = lower(trim(email_input))
  limit 1;
$$;
revoke all on function public.find_profile_by_email(text) from public, anon;
grant execute on function public.find_profile_by_email(text) to authenticated;

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;

create policy "avatars public read" on storage.objects
  for select using (bucket_id = 'avatars');
create policy "avatars owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars owner update" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
