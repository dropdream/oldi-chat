'use client'

import { createClient } from '@/lib/supabase/client'

// Hub Realtime del muro: UN solo canal para todas las tarjetas de post.
//
// Antes cada PostCard abría 4 canales propios (likes, comentarios, encuesta, sorteo): con ~20 posts eran ~80 canales
// sobre un único websocket. Ese exceso dejaba joins atascados («joining»), provocaba `heartbeat timeout` y hacía
// perder eventos de otros canales (p. ej. las menciones). Ahora se abre un canal compartido por tabla y se reparte
// cada evento a los oyentes interesados.
type Table = 'post_likes' | 'post_comments' | 'poll_votes' | 'polls' | 'raffle_entries' | 'raffles'
type Row = Record<string, unknown>
type Listener = { postId: string | null; fn: () => void }

const BINDINGS: { table: Table; event: 'INSERT' | 'UPDATE' | 'DELETE' | '*' }[] = [
  { table: 'post_likes', event: '*' },
  { table: 'post_comments', event: 'INSERT' },
  { table: 'post_comments', event: 'DELETE' },
  { table: 'poll_votes', event: '*' },
  { table: 'polls', event: 'INSERT' },
  { table: 'raffle_entries', event: '*' },
  { table: 'raffles', event: 'INSERT' },
  { table: 'raffles', event: 'UPDATE' },
]

const listeners = new Map<Table, Set<Listener>>()
let channel: ReturnType<ReturnType<typeof createClient>['channel']> | null = null
let count = 0
let closeTimer: ReturnType<typeof setTimeout> | null = null
let generation = 0

function dispatch(table: Table, payload: { new?: Row; old?: Row }) {
  const row = (payload.new && Object.keys(payload.new).length ? payload.new : payload.old) ?? {}
  const postId = typeof row.post_id === 'string' ? row.post_id : null
  listeners.get(table)?.forEach((l) => {
    // Con post_id conocido solo se avisa a ese post; si no viene (p. ej. DELETE con PK, votos de encuesta) se avisa a todos.
    if (postId === null || l.postId === null || l.postId === postId) l.fn()
  })
}

function open() {
  if (channel) return
  const supabase = createClient()
  const gen = ++generation
  void supabase.realtime.setAuth().then(() => {
    if (gen !== generation || channel) return
    let ch = supabase.channel(`wall-hub:${Math.random().toString(36).slice(2, 8)}`)
    for (const b of BINDINGS) {
      ch = ch.on('postgres_changes', { event: b.event, schema: 'public', table: b.table }, (p) => dispatch(b.table, p as { new?: Row; old?: Row }))
    }
    ch.subscribe()
    channel = ch
  })
}

function close() {
  generation++
  if (channel) void createClient().removeChannel(channel)
  channel = null
}

/** Escucha cambios de una tabla del muro (opcionalmente de un post concreto). Devuelve la función para cancelar. */
export function onWallChange(table: Table, postId: string | null, fn: () => void): () => void {
  const l: Listener = { postId, fn }
  if (!listeners.has(table)) listeners.set(table, new Set())
  listeners.get(table)!.add(l)
  if (closeTimer) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
  if (count++ === 0) open()
  return () => {
    listeners.get(table)?.delete(l)
    if (--count === 0) {
      // Pequeña espera para no cerrar/abrir el canal al remontar (StrictMode, navegación entre pestañas del feed).
      closeTimer = setTimeout(close, 400)
    }
  }
}
