// Importa (upsert) en public.places los lugares extraídos por extract_chile.py.
//
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
//     node scripts/places/import-chile.mjs places.ndjson
//
// Upsert por id (osm:<type>/<id>) en lotes de 2000. No borra lugares que ya no estén en OSM
// (pueden tener eventos asociados). Marca como «consultadas» las celdas de ~1 km del área importada.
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
const now = new Date().toISOString()
const cells = new Map()
let batch = []
let total = 0
const started = Date.now()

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
  console.log(`${total} lugares…`)
}

const rl = readline.createInterface({ input: fs.createReadStream(file, 'utf8'), crlfDelay: Infinity })
for await (const line of rl) {
  if (!line.trim()) continue
  const p = JSON.parse(line)
  batch.push({ ...p, fetched_at: now })
  const k = `${(Math.floor(p.lat / CELL) * CELL).toFixed(2)}:${(Math.floor(p.lon / CELL) * CELL).toFixed(2)}`
  cells.set(k, (cells.get(k) ?? 0) + 1)
  if (batch.length >= BATCH) await flush()
}
await flush()

// Celdas con datos (útil si algún día se reactiva Overpass: no las volverá a pedir).
const cellRows = [...cells].map(([cell_key, place_count]) => ({ cell_key, fetched_at: now, place_count }))
for (let i = 0; i < cellRows.length; i += BATCH) {
  const { error } = await sb.from('place_cache_cells').upsert(cellRows.slice(i, i + BATCH))
  if (error) throw error
}

console.log(JSON.stringify({ places: total, cells: cellRows.length, seconds: Math.round((Date.now() - started) / 1000) }))
