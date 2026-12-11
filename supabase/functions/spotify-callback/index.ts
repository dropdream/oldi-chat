// Callback de OAuth de Spotify (se despliega con --no-verify-jwt: lo invoca el navegador redirigido por Spotify).
// Valida el `state` (existe, es de un solo uso y tiene < 10 min), intercambia el code, guarda el refresh token CIFRADO
// en music_connections (solo service role) y redirige a /app/profile?music=connected.
import { APP_URL, SPOTIFY_REDIRECT, admin, encrypt, spotifyBasic, spotifyConfigured } from "../_shared/music.ts";

const back = (q: string) => Response.redirect(`${APP_URL}/app/profile?${q}`, 302);

Deno.serve(async (req) => {
  const u = new URL(req.url);
  const code = u.searchParams.get("code");
  const state = u.searchParams.get("state");
  if (u.searchParams.get("error")) return back(`music=error&reason=${encodeURIComponent(u.searchParams.get("error")!)}`);
  if (!code || !state || !spotifyConfigured()) return back("music=error&reason=invalid_request");

  const db = admin();
  const { data: st } = await db.from("spotify_oauth_states").select("user_id, code_verifier, created_at").eq("state", state).maybeSingle();
  // Un solo uso: se borra siempre, sea válido o no.
  await db.from("spotify_oauth_states").delete().eq("state", state);
  if (!st || Date.now() - new Date(st.created_at).getTime() > 10 * 60_000) return back("music=error&reason=state_expired");

  const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { Authorization: spotifyBasic(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: SPOTIFY_REDIRECT, code_verifier: st.code_verifier }),
  });
  if (!tokenRes.ok) {
    // Motivo legible para la UI (sin filtrar secretos): redirect URI no registrada, client mal configurado u otro.
    const err = (await tokenRes.json().catch(() => ({}))) as { error?: string; error_description?: string };
    const desc = `${err.error ?? ""} ${err.error_description ?? ""}`.toLowerCase();
    const reason = desc.includes("redirect") ? "redirect_uri" : desc.includes("invalid_client") ? "invalid_client" : "token_exchange";
    return back(`music=error&reason=${reason}`);
  }
  const tok = (await tokenRes.json()) as { access_token: string; refresh_token?: string };
  if (!tok.refresh_token) return back("music=error&reason=no_refresh_token");

  // En modo desarrollo Spotify solo deja usar la API a usuarios agregados en el dashboard (User Management):
  // si no está registrado, la API responde 403. Se detecta aquí para avisar con un mensaje claro.
  const probe = await fetch("https://api.spotify.com/v1/me/player/currently-playing", { headers: { Authorization: `Bearer ${tok.access_token}` } });
  if (probe.status === 403) return back("music=error&reason=not_registered");

  const { error } = await db.from("music_connections").upsert(
    { user_id: st.user_id, provider: "spotify", refresh_token: await encrypt(tok.refresh_token), connected_at: new Date().toISOString(), last_checked_at: null },
    { onConflict: "user_id,provider" },
  );
  if (error) return back("music=error&reason=save_failed");
  return back("music=connected");
});
