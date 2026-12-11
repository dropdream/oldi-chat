// Gestión de la conexión de Spotify: estado y desconectar. Los tokens nunca salen de aquí: el cliente solo recibe booleans.
import { CORS, admin, json, spotifyConfigured, userFromRequest } from "../_shared/music.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ code: "method_not_allowed" }, 405);

  const db = admin();
  const uid = await userFromRequest(req, db);
  if (!uid) return json({ code: "no_session", message: "Inicia sesión" }, 401);

  let body: { action?: string };
  try { body = await req.json(); } catch { return json({ code: "bad_request" }, 400); }

  const status = async () => {
    const { data } = await db.from("music_connections").select("provider").eq("user_id", uid).eq("provider", "spotify");
    return { spotify: { configured: spotifyConfigured(), connected: !!data?.length } };
  };

  switch (body.action) {
    case "status":
      return json(await status());

    case "disconnect": {
      // Borra el token guardado (revocación local) y lo que se estaba mostrando.
      await db.from("music_connections").delete().eq("user_id", uid).eq("provider", "spotify");
      await db.from("now_playing").delete().eq("user_id", uid);
      return json(await status());
    }

    default:
      return json({ code: "bad_request" }, 400);
  }
});
