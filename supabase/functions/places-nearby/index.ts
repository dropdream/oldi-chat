// Edge Function: lugares cercanos, solo desde Supabase (RPC places_near, PostGIS). Los lugares de Chile se
// importan del extracto de OpenStreetMap de Geofabrik (scripts/places/README.md).
// «Buscar acá» (mode='refresh') vuelve a consultar Supabase en el centro del área visible.
//
// Overpass queda detrás del flag OVERPASS_ENABLED (secreto de la función; desactivado): overpass-api.de
// bloqueó nuestras IPs. Si se reactiva, consulta: 1) celdas nunca vistas, 2) la primera búsqueda de cada
// usuario, 3) «Buscar acá», con límite de 30 min por celda y 10 refrescos por usuario y hora.
// Se despliega con --no-verify-jwt: el usuario se identifica aquí con auth.getUser(JWT del header).
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const OVERPASS_ENABLED = Deno.env.get("OVERPASS_ENABLED") === "true";
const CELL = 0.01; // grados (~1 km)
const RECENT_MS = 30 * 60 * 1000; // «Buscar acá» no re-consulta celdas refrescadas hace < 30 min
const MAX_REFRESH_PER_HOUR = 10;
const MAX_RECT = 4;
const MAX_SPAN = 0.05; // área máx. de un «Buscar acá» (~5 km)
// overpass-api.de bloqueó nuestras IPs y overpass.openstreetmap.fr es solo para usos en lista blanca.
const OVERPASS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const AMENITIES = "restaurant|cafe|bar|pub|fast_food|ice_cream|cinema|theatre|nightclub|arts_centre";
const TOURISM = "museum|gallery|attraction";

type Place = {
  id: string; osm_type: string; osm_id: number; name: string; category: string;
  lat: number; lon: number; address: string | null; tags: Record<string, string>; fetched_at: string;
};
type Box = { s: number; w: number; n: number; e: number };
type Cell = Box & { key: string; i: number; j: number };
type Rect = { i0: number; i1: number; j0: number; j1: number; cells: Cell[] };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const cellKey = (i: number, j: number) => `${(i * CELL).toFixed(2)}:${(j * CELL).toFixed(2)}`;

function buildQuery(b: Box) {
  const bb = `(${b.s},${b.w},${b.n},${b.e})`;
  return `[out:json][timeout:25];(` +
    `nwr["amenity"~"^(${AMENITIES})$"]["name"]${bb};` +
    `nwr["leisure"="park"]["name"]${bb};` +
    `nwr["tourism"~"^(${TOURISM})$"]["name"]${bb};` +
    `);out center tags;`;
}

async function overpassOne(url: string, query: string): Promise<any[]> {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "OldiChat/1.0 (+https://oldi-chat.vercel.app)",
      "Referer": "https://oldi-chat.vercel.app/",
    },
    body: "data=" + encodeURIComponent(query),
    signal: AbortSignal.timeout(20000), // maps.mail.ru tarda ~10-12 s en una zona urbana
  });
  if (!res.ok) throw new Error(`overpass ${res.status} ${(await res.text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 120)}`);
  const data = await res.json();
  if (data.error || (typeof data.remark === "string" && /error/i.test(data.remark))) {
    throw new Error(`overpass: ${String(data.error ?? data.remark).slice(0, 100)}`);
  }
  if (!Array.isArray(data.elements)) throw new Error("overpass: respuesta sin elements");
  return data.elements;
}

// Overpass es un servicio comunitario: un mirror a la vez y el siguiente solo si el anterior falla.
// Hasta 3 intentos (esperas de 3 y 6 s) en el mismo mirror ante 5xx/429/timeout: maps.mail.ru devuelve
// 504 inmediatos (sin ejecutar la consulta) cerca de la mitad de las veces.
async function overpass(query: string, mirrorErrors: string[]): Promise<any[]> {
  let lastErr: unknown;
  for (const url of OVERPASS) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await overpassOne(url, query);
      } catch (err) {
        lastErr = err;
        const msg = String((err as { message?: string })?.message ?? err);
        mirrorErrors.push(new URL(url).host + ': ' + msg.slice(0, 80));
        console.error("mirror failed", url, msg);
        if (!/overpass (5\d\d|429)|timed out|timeout/i.test(msg)) break;
        if (attempt < 2) await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

// Agrupa celdas en rectángulos contiguos (tramos por fila que se fusionan con la fila siguiente si coinciden),
// para hacer una sola consulta bbox por rectángulo en vez de una por celda (máx. MAX_RECT×MAX_RECT celdas).
function groupCells(cells: Cell[]): Rect[] {
  const byRow = new Map<number, number[]>();
  for (const c of cells) byRow.set(c.i, [...(byRow.get(c.i) ?? []), c.j]);
  const runs: { i: number; j0: number; j1: number }[] = [];
  for (const [i, js] of [...byRow.entries()].sort((a, b) => a[0] - b[0])) {
    js.sort((a, b) => a - b);
    let j0 = js[0], prev = js[0];
    for (const j of js.slice(1)) {
      if (j !== prev + 1 || j - j0 >= MAX_RECT) { runs.push({ i, j0, j1: prev }); j0 = j; }
      prev = j;
    }
    runs.push({ i, j0, j1: prev });
  }
  const rects: Rect[] = [];
  for (const r of runs) {
    const open = rects.find((x) => x.i1 === r.i - 1 && x.i1 - x.i0 + 1 < MAX_RECT && x.j0 === r.j0 && x.j1 === r.j1);
    if (open) open.i1 = r.i;
    else rects.push({ i0: r.i, i1: r.i, j0: r.j0, j1: r.j1, cells: [] });
  }
  for (const c of cells) rects.find((x) => c.i >= x.i0 && c.i <= x.i1 && c.j >= x.j0 && c.j <= x.j1)!.cells.push(c);
  return rects;
}

function toPlace(el: any, box: Box): Place | null {
  const t = el.tags ?? {};
  const name = t.name;
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (!name || lat == null || lon == null) return null;
  // Solo lo que cae dentro del rectángulo consultado (los vecinos los guarda su propia consulta).
  if (lat < box.s || lat >= box.n || lon < box.w || lon >= box.e) return null;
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

function cellsIn(b: Box): Cell[] {
  const out: Cell[] = [];
  for (let i = Math.floor(b.s / CELL); i <= Math.floor(b.n / CELL); i++) {
    for (let j = Math.floor(b.w / CELL); j <= Math.floor(b.e / CELL); j++) {
      out.push({ key: cellKey(i, j), i, j, s: i * CELL, w: j * CELL, n: (i + 1) * CELL, e: (j + 1) * CELL });
    }
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  let body: { lat?: number; lon?: number; radius?: number; mode?: string; bounds?: { south: number; west: number; north: number; east: number } };
  try { body = await req.json(); } catch { return json({ error: "invalid json" }, 400); }
  const lat = Number(body.lat), lon = Number(body.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return json({ error: "lat/lon required" }, 400);
  }
  const radius = Math.min(Math.max(Number(body.radius) || 1500, 100), 3000);
  const mode = body.mode === "refresh" ? "refresh" : "auto";

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // Usuario desde el JWT del header (nunca desde el body).
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const userId = jwt ? (await sb.auth.getUser(jwt)).data.user?.id : undefined;
  if (!userId) return json({ error: "inicia sesión para buscar lugares" }, 401);

  // bbox del radio y celdas que lo cubren
  const dLat = radius / 111320;
  const dLon = radius / (111320 * Math.max(Math.cos(lat * Math.PI / 180), 0.01));
  const area: Box = { s: lat - dLat, n: lat + dLat, w: lon - dLon, e: lon + dLon };
  const cells = cellsIn(area);

  const { data: known } = await sb.from("place_cache_cells").select("cell_key, fetched_at").in("cell_key", cells.map((c) => c.key));
  const fetchedAt = new Map((known ?? []).map((r) => [r.cell_key as string, r.fetched_at as string]));
  const unseen = cells.filter((c) => !fetchedAt.has(c.key));

  let toRefresh: Cell[];
  let notice: string | null = null;
  let firstSearch = false;
  if (!OVERPASS_ENABLED) {
    toRefresh = [];
  } else if (mode === "refresh") {
    // Área visible del mapa, acotada al radio y a ~5 km, sin celdas refrescadas hace < 30 min.
    const b = body.bounds;
    let box: Box = area;
    if (b && [b.south, b.west, b.north, b.east].every(Number.isFinite)) {
      const clip = { s: Math.max(b.south, area.s), n: Math.min(b.north, area.n), w: Math.max(b.west, area.w), e: Math.min(b.east, area.e) };
      if (clip.s < clip.n && clip.w < clip.e) box = clip;
    }
    box = { s: Math.max(box.s, lat - MAX_SPAN / 2), n: Math.min(box.n, lat + MAX_SPAN / 2), w: Math.max(box.w, lon - MAX_SPAN / 2), e: Math.min(box.e, lon + MAX_SPAN / 2) };
    toRefresh = cellsIn(box).filter((c) => {
      const f = fetchedAt.get(c.key);
      return !f || Date.now() - new Date(f).getTime() >= RECENT_MS;
    });
    const { count } = await sb.from("place_refresh_log").select("id", { count: "exact", head: true })
      .eq("user_id", userId).gte("refreshed_at", new Date(Date.now() - 3600 * 1000).toISOString());
    if (toRefresh.length === 0) {
      notice = "Ya actualizamos esta zona hace poco.";
      toRefresh = unseen;
    } else if ((count ?? 0) >= MAX_REFRESH_PER_HOUR) {
      notice = "Ya actualizamos esta zona hace poco. Vuelve a intentarlo en un rato.";
      toRefresh = unseen; // las zonas nunca vistas se cargan igual
    }
  } else {
    const { data: first } = await sb.from("user_place_searches").select("user_id").eq("user_id", userId).maybeSingle();
    firstSearch = !first;
    toRefresh = firstSearch ? cells : unseen;
  }

  // Overpass: una consulta por rectángulo de celdas contiguas, en serie.
  const refreshedCells: string[] = [];
  let overpassFailed = 0;
  const errors: string[] = [];
  const mirrorErrors: string[] = [];
  for (const rect of groupCells(toRefresh)) {
    const box: Box = { s: rect.i0 * CELL, w: rect.j0 * CELL, n: (rect.i1 + 1) * CELL, e: (rect.j1 + 1) * CELL };
    try {
      const els = await overpass(buildQuery(box), mirrorErrors);
      const map = new Map<string, Place>();
      const perCell = new Map<string, number>();
      for (const el of els) {
        const p = toPlace(el, box);
        if (!p || map.has(p.id)) continue;
        map.set(p.id, p);
        const k = cellKey(Math.floor(p.lat / CELL), Math.floor(p.lon / CELL));
        perCell.set(k, (perCell.get(k) ?? 0) + 1);
      }
      const rows = [...map.values()];
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await sb.from("places").upsert(rows.slice(i, i + 500), { onConflict: "id" });
        if (error) throw error;
      }
      const now = new Date().toISOString();
      const { error: cErr } = await sb.from("place_cache_cells").upsert(
        rect.cells.map((c) => ({ cell_key: c.key, fetched_at: now, place_count: perCell.get(c.key) ?? 0 })),
      );
      if (cErr) throw cErr;
      for (const c of rect.cells) { refreshedCells.push(c.key); fetchedAt.set(c.key, now); }
    } catch (err) {
      overpassFailed++;
      console.error("rect failed", JSON.stringify(box), String(err));
      errors.push(String((err as { message?: string })?.message ?? err).slice(0, 160));
    }
  }

  if (firstSearch && overpassFailed === 0) await sb.from("user_place_searches").upsert({ user_id: userId });
  // Cuenta cada «Buscar acá» que llegó a Overpass (aunque fallara), para el límite por hora.
  if (mode === "refresh" && toRefresh.length) {
    await sb.from("place_refresh_log").insert({ user_id: userId, cells: refreshedCells.length });
  }

  const { data: rows, error } = await sb.rpc("places_near", { lat, lon, radius_m: radius, max_rows: 500 });
  if (error) return json({ error: error.message }, 500);
  const places = ((rows ?? []) as { id: string; distance: number }[]).map((p) => ({ ...p, upcoming_events: 0 }));
  if (mode === "refresh" && !OVERPASS_ENABLED && places.length === 0) notice = "No hay lugares guardados en esta zona.";

  if (places.length) {
    const { data: evs } = await sb.from("events").select("place_id")
      .in("place_id", places.map((p) => p.id)).gte("starts_at", new Date(Date.now() - 3 * 3600 * 1000).toISOString());
    const counts = new Map<string, number>();
    for (const e of evs ?? []) counts.set(e.place_id, (counts.get(e.place_id) ?? 0) + 1);
    for (const p of places) p.upcoming_events = counts.get(p.id) ?? 0;
  }

  const source = refreshedCells.length === 0 ? "cache" : refreshedCells.length >= cells.length ? "overpass" : "mixed";
  // Fecha de la celda del centro (para «actualizado hace X»).
  const updatedAt = fetchedAt.get(cellKey(Math.floor(lat / CELL), Math.floor(lon / CELL))) ?? null;
  return json({
    places, radius, overpass: OVERPASS_ENABLED, partial: overpassFailed > 0, source, refreshedCells, updatedAt, notice, mode, firstSearch,
    overpassQueries: groupCells(toRefresh).length, errors, mirrorErrors,
  });
});
