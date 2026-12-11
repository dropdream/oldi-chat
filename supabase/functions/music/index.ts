// Gestión de conexiones de música: estado, conectar Last.fm (valida con user.getInfo) y desconectar.
// Los tokens nunca salen de aquí: el cliente solo recibe booleans y el usuario de Last.fm.
import { CORS, admin, json, lastfmConfigured, spotifyConfigured, userFromRequest } from "../_shared/music.ts";

const LASTFM_USER = /^[A-Za-z][A-Za-z0-9_-]{1,14}$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ code: "method_not_allowed" }, 405);

  const db = admin();
  const uid = await userFromRequest(req, db);
  if (!uid) return json({ code: "no_session", message: "Inicia sesión" }, 401);

  let body: { action?: string; username?: string; provider?: string };
  try { body = await req.json(); } catch { return json({ code: "bad_request" }, 400); }

  const status = async () => {
    const { data } = await db.from("music_connections").select("provider, lastfm_username, connected_at").eq("user_id", uid);
    const s = data?.find((c) => c.provider === "spotify");
    const l = data?.find((c) => c.provider === "lastfm");
    return {
      spotify: { configured: spotifyConfigured(), connected: !!s },
      lastfm: { configured: lastfmConfigured(), connected: !!l, username: l?.lastfm_username ?? null },
    };
  };

  switch (body.action) {
    case "status":
      return json(await status());

    case "lastfm_connect": {
      if (!lastfmConfigured()) return json({ code: "not_configured", message: "Last.fm no configurado" }, 503);
      const username = (body.username ?? "").trim();
      if (!LASTFM_USER.test(username)) return json({ code: "invalid_username", message: "Usuario de Last.fm no válido" }, 400);
      const q = new URLSearchParams({ method: "user.getInfo", user: username, api_key: Deno.env.get("LASTFM_API_KEY")!, format: "json" });
      const r = await fetch(`https://ws.audioscrobbler.com/2.0/?${q}`);
      const d = await r.json().catch(() => ({}));
      if (d?.error === 6 || r.status === 404) return json({ code: "lastfm_user_not_found", message: "No existe ese usuario en Last.fm" }, 404);
      if (!r.ok || d?.error || !d?.user?.name) return json({ code: "lastfm_error", message: "No pudimos validar el usuario en Last.fm" }, 502);
      const { error } = await db.from("music_connections").upsert(
        { user_id: uid, provider: "lastfm", lastfm_username: d.user.name, connected_at: new Date().toISOString(), last_checked_at: null },
        { onConflict: "user_id,provider" },
      );
      if (error) return json({ code: "save_failed", message: "No se pudo guardar" }, 500);
      return json(await status());
    }

    case "disconnect": {
      if (body.provider !== "spotify" && body.provider !== "lastfm") return json({ code: "bad_request" }, 400);
      // Borra el token / usuario guardado (revocación local) y lo que se estaba mostrando de esa fuente.
      await db.from("music_connections").delete().eq("user_id", uid).eq("provider", body.provider);
      await db.from("now_playing").delete().eq("user_id", uid).eq("source", body.provider);
      return json(await status());
    }

    default:
      return json({ code: "bad_request" }, 400);
  }
});
