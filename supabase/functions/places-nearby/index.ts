// Edge Function: lugares cercanos desde OpenStreetMap (Overpass) con cache en Supabase.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const CELL = 0.01; // grados (~1 km)
const FRESH_MS = 7 * 24 * 3600 * 1000;
const OVERPASS = [
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];
const AMENITIES = "restaurant|cafe|bar|pub|fast_food|ice_cream|cinema|theatre|nightclub|arts_centre";
const TOURISM = "museum|gallery|attraction";

type Place = {
  id: string; osm_type: string; osm_id: number; name: string; category: string;
  lat: number; lon: number; address: string | null; tags: Record<string, string>; fetched_at: string;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const cellKey = (i: number, j: number) => `${(i * CELL).toFixed(2)}:${(j * CELL).toFixed(2)}`;

function haversine(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function buildQuery(s: number, w: number, n: number, e: number) {
  const bb = `(${s},${w},${n},${e})`;
  return `[out:json][timeout:20];(` +
    `nwr["amenity"~"^(${AMENITIES})$"]["name"]${bb};` +
    `nwr["leisure"="park"]["name"]${bb};` +
    `nwr["tourism"~"^(${TOURISM})$"]["name"]${bb};` +
    `);out center tags;`;
}

async function overpassOne(url: string, query: string): Promise<any[]> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "oldi-chat/1.0" },
    body: "data=" + encodeURIComponent(query),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`overpass ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data.elements)) throw new Error("overpass: respuesta sin elements");
  return data.elements;
}

// Hedged request: lanza el siguiente mirror si el anterior tarda >5 s o falla; gana el primero válido.
function overpass(query: string): Promise<any[]> {
  return new Promise((resolve, reject) => {
    let pending = 0, started = 0, done = false, lastErr: unknown;
    const launch = () => {
      if (done || started >= OVERPASS.length) return;
      const url = OVERPASS[started++];
      pending++;
      const timer = setTimeout(launch, 5000);
      overpassOne(url, query).then((r) => {
        clearTimeout(timer);
        if (!done) { done = true; resolve(r); }
      }).catch((err) => {
        clearTimeout(timer);
        lastErr = err;
        pending--;
        if (done) return;
        if (started < OVERPASS.length) launch();
        else if (pending === 0) { done = true; reject(lastErr); }
      });
    };
    launch();
  });
}

function toPlace(el: any, cell: { s: number; w: number; n: number; e: number }): Place | null {
  const t = el.tags ?? {};
  const name = t.name;
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (!name || lat == null || lon == null) return null;
  // Evita duplicar el mismo elemento en celdas vecinas: solo lo guarda la celda que lo contiene.
  if (lat < cell.s || lat >= cell.n || lon < cell.w || lon >= cell.e) return null;
  const category = t.amenity ?? (t.leisure === "park" ? "park" : t.tourism);
  if (!category) return null;
  const street = t["addr:street"];
  const address = street ? `${street}${t["addr:housenumber"] ? " " + t["addr:housenumber"] : ""}` : null;
  const keep: Record<string, string> = {};
  for (const k of ["cuisine", "opening_hours", "website", "phone", "wheelchair", "outdoor_seating"]) {
    if (t[k]) keep[k] = t[k];
  }
  return {
    id: `osm:${el.type}/${el.id}`, osm_type: el.type, osm_id: el.id, name, category,
    lat, lon, address, tags: keep, fetched_at: new Date().toISOString(),
  };
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>) {
  const out: R[] = [];
  let idx = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const my = idx++;
      out[my] = await fn(items[my]);
    }
  }));
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  let body: { lat?: number; lon?: number; radius?: number };
  try { body = await req.json(); } catch { return json({ error: "invalid json" }, 400); }
  const lat = Number(body.lat), lon = Number(body.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return json({ error: "lat/lon required" }, 400);
  }
  const radius = Math.min(Math.max(Number(body.radius) || 1500, 100), 3000);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // bbox del radio y celdas que lo cubren
  const dLat = radius / 111320;
  const dLon = radius / (111320 * Math.max(Math.cos(lat * Math.PI / 180), 0.01));
  const south = lat - dLat, north = lat + dLat, west = lon - dLon, east = lon + dLon;
  const i0 = Math.floor(south / CELL), i1 = Math.floor(north / CELL);
  const j0 = Math.floor(west / CELL), j1 = Math.floor(east / CELL);
  const cells: { key: string; s: number; w: number; n: number; e: number }[] = [];
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      cells.push({ key: cellKey(i, j), s: i * CELL, w: j * CELL, n: (i + 1) * CELL, e: (j + 1) * CELL });
    }
  }

  const { data: fresh } = await sb.from("place_cache_cells").select("cell_key, fetched_at")
    .in("cell_key", cells.map((c) => c.key));
  const freshKeys = new Set(
    (fresh ?? []).filter((r) => Date.now() - new Date(r.fetched_at).getTime() < FRESH_MS).map((r) => r.cell_key),
  );
  const stale = cells.filter((c) => !freshKeys.has(c.key));

  let overpassFailed = 0;
  await mapLimit(stale, 3, async (c) => {
    try {
      const els = await overpass(buildQuery(c.s, c.w, c.n, c.e));
      const map = new Map<string, Place>();
      for (const el of els) { const p = toPlace(el, c); if (p) map.set(p.id, p); }
      const rows = [...map.values()];
      if (rows.length) {
        const { error } = await sb.from("places").upsert(rows, { onConflict: "id" });
        if (error) throw error;
      }
      await sb.from("place_cache_cells").upsert({ cell_key: c.key, fetched_at: new Date().toISOString(), place_count: rows.length });
    } catch (err) {
      overpassFailed++;
      console.error("cell failed", c.key, err);
    }
  });

  const { data: rows, error } = await sb.from("places").select("*")
    .gte("lat", south).lte("lat", north).gte("lon", west).lte("lon", east).limit(2000);
  if (error) return json({ error: error.message }, 500);

  const places = (rows ?? [])
    .map((p) => ({ ...p, distance: Math.round(haversine(lat, lon, p.lat, p.lon)), upcoming_events: 0 }))
    .filter((p) => p.distance <= radius)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 500);

  if (places.length) {
    const { data: evs } = await sb.from("events").select("place_id")
      .in("place_id", places.map((p) => p.id)).gte("starts_at", new Date(Date.now() - 3 * 3600 * 1000).toISOString());
    const counts = new Map<string, number>();
    for (const e of evs ?? []) counts.set(e.place_id, (counts.get(e.place_id) ?? 0) + 1);
    for (const p of places) p.upcoming_events = counts.get(p.id) ?? 0;
  }

  return json({ places, radius, partial: overpassFailed > 0 });
});
