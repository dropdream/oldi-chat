'use client'

import { useEffect, useSyncExternalStore } from 'react'

import { createClient } from '@/lib/supabase/client'

export type NowPlayingTrack = {
  user_id: string
  source: 'spotify' | 'lastfm'
  title: string
  artist: string
  url: string | null
  image: string | null
  updated_at: string
}

// "Lo que escucho" de los demás (y el mío). La RLS de la BD ya filtra por interruptor y bloqueos;
// el cliente solo descarta registros viejos (si alguien cierra la app, su fila deja de actualizarse).
const FRESH_MS = 3 * 60_000
let tracks = new Map<string, NowPlayingTrack>()
let started = false
let tick = 0
const listeners = new Set<() => void>()

function emit() {
  tick++
  listeners.forEach((l) => l())
}

async function load() {
  const { data } = await createClient().from('now_playing').select('*')
  tracks = new Map(((data ?? []) as NowPlayingTrack[]).map((t) => [t.user_id, t]))
  emit()
}

function start() {
  if (started) return
  started = true
  void load()
  const supabase = createClient()
  // Un único canal para toda la app (la RLS decide qué filas llegan).
  void supabase.realtime.setAuth().then(() => {
    supabase
      .channel(`now-playing:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'now_playing' }, (p) => {
        const next = new Map(tracks)
        if (p.eventType === 'DELETE') {
          const id = (p.old as { user_id?: string }).user_id
          if (id) next.delete(id)
        } else {
          const row = p.new as NowPlayingTrack
          next.set(row.user_id, row)
        }
        tracks = next
        emit()
      })
      .subscribe()
  })
  // Reevalúa la frescura aunque no lleguen eventos.
  setInterval(emit, 30_000)
}

function useStore<T>(select: () => T): T {
  useEffect(start, [])
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => tick,
    () => 0,
  )
  return select()
}

/** Pista actual de un usuario (o null si no suena nada / está oculta). */
export function useNowPlaying(userId: string | null | undefined): NowPlayingTrack | null {
  return useStore(() => {
    const t = userId ? tracks.get(userId) : undefined
    return t && Date.now() - new Date(t.updated_at).getTime() < FRESH_MS ? t : null
  })
}

/** Acceso sin hook (para tooltips y listas); combínalo con useNowPlayingTick() para re-renderizar. */
export function getNowPlaying(userId: string | null | undefined): NowPlayingTrack | null {
  const t = userId ? tracks.get(userId) : undefined
  return t && Date.now() - new Date(t.updated_at).getTime() < FRESH_MS ? t : null
}

/** Re-renderiza el componente cuando cambia lo que escucha cualquier usuario. */
export function useNowPlayingTick(): number {
  return useStore(() => tick)
}
