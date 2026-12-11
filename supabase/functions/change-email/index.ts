// Edge Function: cambiar o agregar el correo de la cuenta SIN enviar correo de verificación
// (decisión del person, Q-2). Mitigaciones: valida el JWT del llamador, exige la contraseña actual
// (re-autenticación), rechaza correos que ya pertenecen a otra cuenta, normaliza a minúsculas,
// valida el formato y deja un registro en public.email_change_log. La service role nunca sale de aquí.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const fail = (status: number, code: string, message: string) => json({ ok: false, code, message }, status);

const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const ANON_DOMAIN = "@anon.oldichat.app";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail(405, "method_not_allowed", "Método no permitido");

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

  // 1) JWT del llamador
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return fail(401, "no_session", "Inicia sesión para cambiar tu correo");
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: caller, error: callerErr } = await admin.auth.getUser(token);
  if (callerErr || !caller.user) return fail(401, "invalid_session", "Tu sesión caducó. Vuelve a iniciar sesión");
  const user = caller.user;

  // 2) Entrada: formato y minúsculas
  let body: { email?: unknown; password?: unknown };
  try { body = await req.json(); } catch { return fail(400, "bad_request", "Solicitud no válida"); }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return fail(400, "invalid_email", "El correo no tiene un formato válido");
  if (email.endsWith(ANON_DOMAIN)) return fail(400, "invalid_email", "Ese correo está reservado; usa uno tuyo");
  if (!password) return fail(400, "password_required", "Escribe tu contraseña actual para cambiar el correo");
  const oldEmail = (user.email ?? "").toLowerCase();
  if (email === oldEmail) return fail(400, "same_email", "Ese ya es tu correo");

  // 3) Re-autenticación con la contraseña actual (cliente aparte, sin guardar sesión)
  const verifier = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: reauth, error: reauthErr } = await verifier.auth.signInWithPassword({ email: oldEmail, password });
  if (reauthErr || reauth.user?.id !== user.id) return fail(403, "wrong_password", "La contraseña actual no es correcta");

  // 4) Rechaza si el correo ya es de otra cuenta; luego actualiza sin verificación
  const { data: taken, error: takenErr } = await admin.rpc("email_taken", { e: email, me: user.id });
  if (takenErr) {
    console.error("change-email: email_taken", takenErr.message);
    return fail(500, "update_failed", "No se pudo cambiar el correo. Inténtalo de nuevo");
  }
  if (taken) return fail(409, "email_taken", "Ese correo ya pertenece a otra cuenta");
  const { error: updErr } = await admin.auth.admin.updateUserById(user.id, { email, email_confirm: true });
  if (updErr) {
    const code = (updErr as { code?: string }).code ?? "";
    if (code === "email_exists" || /already|registered|exists/i.test(updErr.message)) {
      return fail(409, "email_taken", "Ese correo ya pertenece a otra cuenta");
    }
    console.error("change-email: updateUserById", code, updErr.message);
    return fail(500, "update_failed", "No se pudo cambiar el correo. Inténtalo de nuevo");
  }

  // 5) Registro de auditoría (best effort: no bloquea el cambio ya hecho)
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const { error: logErr } = await admin.from("email_change_log").insert({ user_id: user.id, old_email: oldEmail || null, new_email: email, ip });
  if (logErr) console.error("change-email: log", logErr.message);
  console.log(JSON.stringify({ event: "email_changed", user_id: user.id, old: oldEmail, new: email }));

  return json({ ok: true, email });
});
