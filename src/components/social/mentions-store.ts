'use client'

import { useEffect, useSyncExternalStore } from 'react'

import { createClient } from '@/lib/supabase/client'

// Menciones no vistas: contador compartido (badge de la pestaña «Menciones»).
// "Visto" vive en profiles.mentions_seen_at (BD), así el badge coincide entre dispositivos y sesiones.
let count = 0
let loaded = false
let loading = false
const listeners = new Set<() => void>()

function set(n: number) {
  count = n
  loaded = true
  listeners.forEach((l) => l())
}

export async function reloadUnseenMentions(): Promise<void> {
  const { data } = await createClient().rpc('unseen_mentions_count')
  set(typeof data === 'number' ? data : 0)
}

export async function markMentionsSeen(): Promise<void> {
  set(0)
  await createClient().rpc('mark_mentions_seen')
}

let users = 0
let timer: ReturnType<typeof setInterval> | null = null
const onVisible = () => {
  if (document.visibilityState === 'visible') void reloadUnseenMentions()
}

// Respaldo ante eventos Realtime perdidos: refresca el contador cada 20 s y al volver a la pestaña (RPC muy liviana).
function startPolling() {
  if (users++ > 0) return
  timer = setInterval(() => void reloadUnseenMentions(), 20_000)
  document.addEventListener('visibilitychange', onVisible)
}
function stopPolling() {
  if (--users > 0) return
  if (timer) clearInterval(timer)
  timer = null
  document.removeEventListener('visibilitychange', onVisible)
}

export function useUnseenMentions(): number {
  useEffect(() => {
    if (!loaded && !loading) {
      loading = true
      void reloadUnseenMentions().finally(() => {
        loading = false
      })
    }
    startPolling()
    return stopPolling
  }, [])
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => count,
    () => 0,
  )
}
