-- Sobrenombres privados para contactos: solo los ve quien los pone (contacts ya es legible solo por su dueño).
alter table public.contacts add column if not exists nickname text;

-- Normaliza: recorta espacios y vacío = null.
create or replace function public.contacts_normalize_nickname()
returns trigger language plpgsql as $$
begin
  new.nickname := nullif(btrim(new.nickname), '');
  return new;
end $$;

drop trigger if exists contacts_normalize_nickname on public.contacts;
create trigger contacts_normalize_nickname before insert or update on public.contacts
  for each row execute function public.contacts_normalize_nickname();

alter table public.contacts drop constraint if exists contacts_nickname_len;
alter table public.contacts add constraint contacts_nickname_len check (nickname is null or char_length(nickname) <= 40);

-- La política "contacts own update" (user_id = auth.uid()) ya cubre favorite y nickname; se reafirma explícitamente.
drop policy if exists "contacts own update" on public.contacts;
create policy "contacts own update" on public.contacts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
