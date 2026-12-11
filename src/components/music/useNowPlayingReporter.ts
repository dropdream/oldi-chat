'use client'

import { useEffect, useMemo } from 'react'

import { createClient } from '@/lib/supabase/client'

const INTERVAL_MS = 30_000

// Reporta lo que suena cada ~30 s SOLO mientras la app está visible y el usuario tiene Spotify o Last.fm conectado.
// Respeta Retry-After (429) y se detiene si no hay conexiones.
export function useNowPlayingReporter() {
  const supabase = useMemo(() => createClient(), [])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    let alive = true
    let connected = false
    let running = false

    const stop = () => {
      running = false
      if (timer) clearTimeout(timer)
      timer = null
    }
    const schedule = (ms: number) => {
      if (!alive || !running) return
      timer = setTimeout(() => void tick(), ms)
    }
    const tick = async () => {
      if (!alive || !running || document.visibilityState !== 'visible') return
      const { data, error } = await supabase.functions.invoke('now-playing', { body: {} })
      if (!alive || !running) return
      const status = (data as { status?: string; retry_after?: number } | null)?.status
      if (error || status === 'no_connections') {
        connected = status !== 'no_connections' && connected
        return stop()
      }
      schedule(status === 'rate_limited' ? Math.max(INTERVAL_MS, ((data as { retry_after?: number }).retry_after ?? 30) * 1000) : INTERVAL_MS)
    }
    const start = () => {
      if (!connected || running || document.visibilityState !== 'visible') return
      running = true
      void tick()
    }

    const refreshConnections = async () => {
      const { data } = await supabase.functions.invoke('music', { body: { action: 'status' } })
      const s = data as { spotify?: { connected: boolean }; lastfm?: { connected: boolean } } | null
      connected = !!(s?.spotify?.connected || s?.lastfm?.connected)
      stop()
      if (connected) start()
    }
    const onVisibility = () => (document.visibilityState === 'visible' ? start() : stop())

    void refreshConnections()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('oldi:music-changed', refreshConnections)
    return () => {
      alive = false
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('oldi:music-changed', refreshConnections)
    }
  }, [supabase])
}
