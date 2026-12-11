// Actualiza "lo que escucho" del usuario. El cliente la llama cada ~30 s SOLO mientras la app está visible.
// Prioridad: Spotify > Last.fm. Respeta 429 (Retry-After) y el interruptor profiles.show_now_playing.
import { CORS, admin, decrypt, encrypt, json, lastfmConfigured, spotifyBasic, spotifyConfigured, userFromRequest } from "../_shared/music.ts";

type Track = { source: "spotify" | "lastfm"; title: string; artist: string; url: string | null; image: string | null };
type Result = { track: Track | null } | { rateLimited: number } | { revoked: true };

const MIN_INTERVAL_MS = 10_000; // freno del lado servidor, por usuario

async function spotifyNow(db: ReturnType<typeof admin>, uid: string, blob: string): Promise<Result> {
  let refresh: string;
  try { refresh = await decrypt(blob); } catch { return { revoked: true }; }

  const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { Authorization: spotifyBasic(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh }),
  });
  if (tokenRes.status === 429) return { rateLimited: Number(tokenRes.headers.get("Retry-After") ?? 30) };
  if (!tokenRes.ok) return { revoked: true }; // invalid_grant: el usuario revocó el acceso en Spotify
  const tok = (await tokenRes.json()) as { access_token: string; refresh_token?: string };
  if (tok.refresh_token && tok.refresh_token !== refresh) {
    await db.from("music_connections").update({ refresh_token: await encrypt(tok.refresh_token) }).eq("user_id", uid).eq("provider", "spotify");
  }

  const r = await fetch("https://api.spotify.com/v1/me/player/currently-playing?additional_types=episode", {
    headers: { Authorization: `Bearer ${tok.access_token}` },
  });
  if (r.status === 429) return { rateLimited: Number(r.headers.get("Retry-After") ?? 30) };
  if (r.status === 401) return { revoked: true };
  if (r.status === 204 || r.status === 403 || !r.ok) return { track: null };
  const d = await r.json();
  if (!d?.is_playing || !d.item) return { track: null }; // pausado o sin reproducción
  const it = d.item;
  const imgs: { url: string }[] = it.album?.images ?? it.images ?? [];
  return {
    track: {
      source: "spotify",
      title: String(it.name ?? ""),
      artist: it.artists ? it.artists.map((a: { name: string }) => a.name).join(", ") : String(it.show?.publisher ?? it.show?.name ?? ""),
      url: it.external_urls?.spotify ?? null,
      image: imgs[1]?.url ?? imgs[0]?.url ?? null,
    },
  };
}

async function lastfmNow(username: string): Promise<Result> {
  const q = new URLSearchParams({ method: "user.getrecenttracks", user: username, api_key: Deno.env.get("LASTFM_API_KEY")!, limit: "1", format: "json" });
  const r = await fetch(`https://ws.audioscrobbler.com/2.0/?${q}`);
  if (r.status === 429) return { rateLimited: Number(r.headers.get("Retry-After") ?? 30) };
  if (!r.ok) return { track: null };
  const d = await r.json();
  const t = d?.recenttracks?.track;
  const tr = Array.isArray(t) ? t[0] : t;
  if (!tr || tr["@attr"]?.nowplaying !== "true") return { track: null };
  const imgs: { "#text": string; size: string }[] = tr.image ?? [];
  return {
    track: {
      source: "lastfm",
      title: String(tr.name ?? ""),
      artist: String(tr.artist?.["#text"] ?? tr.artist?.name ?? ""),
      url: tr.url ?? null,
      image: imgs.find((i) => i.size === "large")?.["#text"] || imgs[imgs.length - 1]?.["#text"] || null,
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ code: "method_not_allowed" }, 405);

  const db = admin();
  const uid = await userFromRequest(req, db);
  if (!uid) return json({ code: "no_session" }, 401);

  const [{ data: prof }, { data: conns }] = await Promise.all([
    db.from("profiles").select("show_now_playing").eq("id", uid).maybeSingle(),
    db.from("music_connections").select("provider, refresh_token, lastfm_username, last_checked_at").eq("user_id", uid),
  ]);
  const spotify = conns?.find((c) => c.provider === "spotify");
  const lastfm = conns?.find((c) => c.provider === "lastfm");
  if (!spotify && !lastfm) return json({ status: "no_connections" });

  if (prof && prof.show_now_playing === false) {
    await db.from("now_playing").delete().eq("user_id", uid);
    return json({ status: "hidden" });
  }

  const last = Math.max(...(conns ?? []).map((c) => (c.last_checked_at ? new Date(c.last_checked_at).getTime() : 0)));
  if (Date.now() - last < MIN_INTERVAL_MS) return json({ status: "throttled" });
  await db.from("music_connections").update({ last_checked_at: new Date().toISOString() }).eq("user_id", uid);

  let track: Track | null = null;
  let retryAfter = 0;
  let spotifyRevoked = false;

  if (spotify?.refresh_token && spotifyConfigured()) {
    const r = await spotifyNow(db, uid, spotify.refresh_token);
    if ("track" in r) track = r.track;
    else if ("rateLimited" in r) retryAfter = r.rateLimited;
    else {
      spotifyRevoked = true;
      await db.from("music_connections").delete().eq("user_id", uid).eq("provider", "spotify");
    }
  }
  if (!track && !retryAfter && lastfm?.lastfm_username && lastfmConfigured()) {
    const r = await lastfmNow(lastfm.lastfm_username);
    if ("track" in r) track = r.track;
    else if ("rateLimited" in r) retryAfter = r.rateLimited;
  }

  if (retryAfter) return json({ status: "rate_limited", retry_after: retryAfter }, 200, { "Retry-After": String(retryAfter) });

  if (track && track.title) {
    await db.from("now_playing").upsert({ user_id: uid, ...track, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    return json({ status: "playing", track });
  }
  await db.from("now_playing").delete().eq("user_id", uid);
  return json({ status: spotifyRevoked ? "spotify_revoked" : "idle" });
});
