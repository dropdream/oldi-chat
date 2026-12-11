-- Core (día 2): presencia. Se separa el modo elegido (status_mode) del estado efectivo (status).
--  - status_mode: 'auto' (Disponible/Ausente automáticos por Realtime Presence), 'busy' (Ocupado) o
--    'invisible' (Aparecer desconectado). Lo elige el usuario y se mantiene hasta que lo cambie.
--  - status: estado efectivo que ven los demás (online/away/busy/offline). Lo escribe el cliente con un
--    latido (last_seen_at, cada 60 s) y un cron lo pasa a offline si no hay latido en 2 min.

alter table public.profiles add column if not exists status_mode text not null default 'auto';
alter table public.profiles drop constraint if exists profiles_status_mode_check;
alter table public.profiles add constraint profiles_status_mode_check check (status_mode in ('auto', 'busy', 'invisible'));
alter table public.profiles add column if not exists last_seen_at timestamptz;

-- Solo «Ocupado» era claramente una elección manual. 'offline' hoy lo deja también el cierre de sesión,
-- así que no se migra a 'invisible' (dejaría invisibles para siempre a quienes solo salieron).
update public.profiles set status_mode = 'busy' where status = 'busy' and status_mode = 'auto';

-- Sin latido reciente: desconectado (pestañas cerradas sin aviso, usuarios demo que nunca se conectan).
create or replace function public.expire_stale_presence()
returns void language sql security definer set search_path = public as $$
  update public.profiles set status = 'offline'
  where status <> 'offline' and (last_seen_at is null or last_seen_at < now() - interval '2 minutes');
$$;
revoke all on function public.expire_stale_presence() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
select cron.unschedule('expire-stale-presence') where exists (select 1 from cron.job where jobname = 'expire-stale-presence');
select cron.schedule('expire-stale-presence', '* * * * *', 'select public.expire_stale_presence()');

select public.expire_stale_presence();
