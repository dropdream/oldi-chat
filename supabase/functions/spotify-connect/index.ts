// Inicia el OAuth de Spotify (Authorization Code + PKCE, con client secret en el intercambio, que ocurre en servidor).
// Se llama con fetch + JWT del usuario (una navegación del navegador no puede enviar Authorization), y devuelve la URL
// de autorización a la que el cliente redirige. El `state` es aleatorio, de un solo uso y caduca a los 10 min.
// PKCE añade protección frente a la interceptación del code aunque el client secret solo viva en el servidor.
import { CORS, SPOTIFY_REDIRECT, admin, base64url, json, randomHex, sha256, spotifyConfigured, userFromRequest } from "../_shared/music.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ code: "method_not_allowed" }, 405);
  if (!spotifyConfigured()) return json({ code: "not_configured", message: "Spotify no configurado" }, 503);

  const db = admin();
  const uid = await userFromRequest(req, db);
  if (!uid) return json({ code: "no_session", message: "Inicia sesión para conectar Spotify" }, 401);

  const state = randomHex(24);
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = base64url(await sha256(verifier));

  // Limpia estados vencidos y guarda el nuevo.
  await db.from("spotify_oauth_states").delete().lt("created_at", new Date(Date.now() - 10 * 60_000).toISOString());
  const { error } = await db.from("spotify_oauth_states").insert({ state, user_id: uid, code_verifier: verifier });
  if (error) return json({ code: "state_error", message: "No se pudo iniciar la conexión" }, 500);

  const q = new URLSearchParams({
    client_id: Deno.env.get("SPOTIFY_CLIENT_ID")!,
    response_type: "code",
    redirect_uri: SPOTIFY_REDIRECT,
    scope: "user-read-currently-playing user-read-playback-state",
    state,
    code_challenge_method: "S256",
    code_challenge: challenge,
    show_dialog: "false",
  });
  return json({ url: `https://accounts.spotify.com/authorize?${q}` });
});
