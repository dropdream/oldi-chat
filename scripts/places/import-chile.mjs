// Importa (upsert) en public.places los lugares extraídos por extract_chile.py y da de baja los que ya no
// están en OpenStreetMap. Lo corre cada mes .github/workflows/places-import.yml.
//
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
//     node scripts/places/import-chile.mjs places.ndjson
//
// - Upsert por id (osm:<type>/<id>) en lotes de 2000 con fetched_at = inicio de la corrida y removed_at = null.
//   No toca source ni fsq/fsq_place_id (lo que aportó Foursquare se conserva).
// - Al final, finish_osm_import(): lo que no se vio en esta corrida se oculta (si tiene eventos) o se borra;
//   si la corrida trae < 80 % de los lugares activos no hay bajas. Todo queda en public.place_imports.
// Datos © OpenStreetMap contributors, licencia ODbL.
import fs from 'node:fs'
import readline from 'node:readline'
import { createClient } from '@supabase/supabase-js'

const [file] = process.argv.slice(2)
const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!file || !url || !key) {
  console.error('Uso: SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/places/import-chile.mjs places.ndjson')
  process.exit(1)
}

const sb = createClient(url, key, { auth: { persistSession: false } })
const BATCH = 2000
const CELL = 0.01
const started = new Date()
const now = started.toISOString()
const cells = new Map()
let batch = []
let total = 0

const { data: run, error: runErr } = await sb
  .from('place_imports')
  .insert({ source: 'osm', started_at: now, notes: process.env.IMPORT_NOTES ?? null })
  .select('id')
  .single()
if (runErr) throw runErr

async function flush() {
  if (!batch.length) return
  const rows = batch
  batch = []
  for (let attempt = 1; ; attempt++) {
    const { error } = await sb.from('places').upsert(rows, { onConflict: 'id' })
    if (!error) break
    if (attempt >= 3) throw error
    console.warn(`lote falló (${error.message}); reintento ${attempt}`)
    await new Promise((r) => setTimeout(r, 2000 * attempt))
  }
  total += rows.length
  if (total % 10000 < BATCH) console.log(`${total} lugares…`)
}

try {
  const rl = readline.createInterface({ input: fs.createReadStream(file, 'utf8'), crlfDelay: Infinity })
  for await (const line of rl) {
    if (!line.trim()) continue
    const p = JSON.parse(line)
    batch.push({ ...p, fetched_at: now, removed_at: null })
    const k = `${(Math.floor(p.lat / CELL) * CELL).toFixed(2)}:${(Math.floor(p.lon / CELL) * CELL).toFixed(2)}`
    cells.set(k, (cells.get(k) ?? 0) + 1)
    if (batch.length >= BATCH) await flush()
  }
  await flush()

  // Celdas con datos (si algún día se reactiva Overpass, no las volverá a pedir).
  const cellRows = [...cells].map(([cell_key, place_count]) => ({ cell_key, fetched_at: now, place_count }))
  for (let i = 0; i < cellRows.length; i += BATCH) {
    const { error } = await sb.from('place_cache_cells').upsert(cellRows.slice(i, i + BATCH))
    if (error) throw error
  }

  const { data: fin, error: finErr } = await sb.rpc('finish_osm_import', { p_import: run.id, p_started: now, p_upserted: total })
  if (finErr) throw finErr
  console.log(JSON.stringify({ import: run.id, places: total, cells: cellRows.length, ...fin, seconds: Math.round((Date.now() - started.getTime()) / 1000) }))
} catch (err) {
  await sb.from('place_imports').update({ status: 'failed', finished_at: new Date().toISOString(), rows_upserted: total, notes: String(err?.message ?? err).slice(0, 500) }).eq('id', run.id)
  throw err
}
