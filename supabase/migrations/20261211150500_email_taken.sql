-- ¿Ya existe una cuenta (distinta de `me`) con este correo? Solo la usa la Edge Function change-email (service role).
create or replace function public.email_taken(e text, me uuid)
returns boolean language sql stable security definer set search_path = public, auth as $$
  select exists (select 1 from auth.users where lower(email) = lower(e) and id <> me);
$$;
revoke all on function public.email_taken(text, uuid) from public, anon, authenticated;
grant execute on function public.email_taken(text, uuid) to service_role;
