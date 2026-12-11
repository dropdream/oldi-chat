-- "Estoy escuchando": Spotify y Last.fm.

-- Interruptor de privacidad en el perfil (por defecto visible; se puede apagar).
alter table public.profiles add column if not exists show_now_playing boolean not null default true;

-- Conexiones de música: tokens PRIVADOS. RLS activo y SIN políticas => ningún cliente (anon/authenticated) puede leerlas
-- ni escribirlas; solo las Edge Functions con service role. El refresh token se guarda cifrado (AES-GCM) por la función.
create table if not exists public.music_connections (
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('spotify', 'lastfm')),
  refresh_token text,                 -- cifrado por la Edge Function (solo Spotify)
  lastfm_username text,               -- solo Last.fm
  connected_at timestamptz not null default now(),
  last_checked_at timestamptz,
  primary key (user_id, provider)
);
alter table public.music_connections enable row level security;
revoke all on public.music_connections from anon, authenticated;

-- Estado OAuth de Spotify (anti-CSRF + PKCE). Caduca a los 10 min. Solo service role.
create table if not exists public.spotify_oauth_states (
  state text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  code_verifier text not null,
  created_at timestamptz not null default now()
);
alter table public.spotify_oauth_states enable row level security;
revoke all on public.spotify_oauth_states from anon, authenticated;

-- Lo que suena ahora. Tabla aparte (y no una columna de profiles) para que la RLS respete en la BD el interruptor
-- "Mostrar lo que escucho" y los bloqueos: profiles es legible por cualquier usuario autenticado.
create table if not exists public.now_playing (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  source text not null check (source in ('spotify', 'lastfm')),
  title text not null,
  artist text not null default '',
  url text,
  image text,
  updated_at timestamptz not null default now()
);
alter table public.now_playing enable row level security;

drop policy if exists "now_playing visible" on public.now_playing;
create policy "now_playing visible" on public.now_playing
  for select to authenticated
  using (
    user_id = auth.uid()
    or (
      exists (select 1 from public.profiles p where p.id = user_id and p.show_now_playing)
      and not public.is_blocked_between(auth.uid(), user_id)
    )
  );
-- Sin políticas de escritura: solo la Edge Function (service role) actualiza.

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'now_playing') then
    alter publication supabase_realtime add table public.now_playing;
  end if;
end $$;

-- Al apagar el interruptor se borra lo que se estaba mostrando.
create or replace function public.now_playing_clear_on_hide()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.show_now_playing = false and old.show_now_playing = true then
    delete from public.now_playing where user_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists profiles_clear_now_playing on public.profiles;
create trigger profiles_clear_now_playing after update of show_now_playing on public.profiles
  for each row execute function public.now_playing_clear_on_hide();
