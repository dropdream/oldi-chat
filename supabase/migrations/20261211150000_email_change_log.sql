-- Registro de cambios de correo hechos por la Edge Function change-email (solo service role).
create table if not exists public.email_change_log (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  old_email text,
  new_email text not null,
  ip text,
  created_at timestamptz not null default now()
);
alter table public.email_change_log enable row level security;
-- Sin políticas: ningún cliente (anon/authenticated) puede leer ni escribir; el service role omite RLS.
revoke all on public.email_change_log from anon, authenticated;
