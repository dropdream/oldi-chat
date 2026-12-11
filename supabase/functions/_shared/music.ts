// Utilidades compartidas de las Edge Functions de música (Spotify / Last.fm).
// Los secretos (SPOTIFY_*, LASTFM_API_KEY, MUSIC_ENC_KEY) solo se leen de Deno.env; nunca se devuelven ni se registran.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

export const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", ...extra } });

export const APP_URL = (Deno.env.get("APP_URL") ?? "https://oldi-chat.vercel.app").replace(/\/$/, "");
export const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
export const SPOTIFY_REDIRECT = `${SUPABASE_URL}/functions/v1/spotify-callback`;

export const spotifyConfigured = () => !!Deno.env.get("SPOTIFY_CLIENT_ID") && !!Deno.env.get("SPOTIFY_CLIENT_SECRET");
export const lastfmConfigured = () => !!Deno.env.get("LASTFM_API_KEY");

export function admin(): SupabaseClient {
  return createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Valida el JWT del llamador y devuelve su id (o null). */
export async function userFromRequest(req: Request, db: SupabaseClient): Promise<string | null> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  return error || !data.user ? null : data.user.id;
}

// ── Cifrado del refresh token (AES-GCM, clave MUSIC_ENC_KEY de 32 bytes en base64) ──
const b64 = {
  enc: (u: Uint8Array) => btoa(String.fromCharCode(...u)),
  dec: (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
};

async function key(): Promise<CryptoKey> {
  const raw = Deno.env.get("MUSIC_ENC_KEY");
  if (!raw) throw new Error("MUSIC_ENC_KEY no configurada");
  return crypto.subtle.importKey("raw", b64.dec(raw), "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encrypt(plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), new TextEncoder().encode(plain)));
  return `v1.${b64.enc(iv)}.${b64.enc(ct)}`;
}

export async function decrypt(blob: string): Promise<string> {
  const [v, iv, ct] = blob.split(".");
  if (v !== "v1" || !iv || !ct) throw new Error("formato de token no válido");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64.dec(iv) }, await key(), b64.dec(ct));
  return new TextDecoder().decode(pt);
}

export const randomHex = (bytes: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");

export const base64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function sha256(s: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
}

export const spotifyBasic = () => "Basic " + btoa(`${Deno.env.get("SPOTIFY_CLIENT_ID")}:${Deno.env.get("SPOTIFY_CLIENT_SECRET")}`);
