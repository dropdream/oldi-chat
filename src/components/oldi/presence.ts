'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState } from 'react'

import type { Status } from './status'
import type { Profile, StatusMode } from './types'

// Presencia con Supabase Realtime Presence (canal global, una entrada por pestaña o dispositivo):
//  - modo 'auto': cada pestaña publica 'online' (visible, con foco y actividad en 5 min) o 'away';
//    el usuario está Disponible si alguna pestaña está online, Ausente si todas están away.
//  - modo 'busy': publica 'busy' (Ocupado mientras esté conectado).
//  - modo 'invisible': no publica nada; los demás lo ven Desconectado.
// Sin entradas en el canal = Desconectado (al cerrar la última pestaña, los demás lo ven al instante).
// El estado efectivo se guarda en profiles.status (al cambiar y como latido cada 60 s con last_seen_at)
// para quien no escucha la presencia; un cron lo pasa a offline sin latido en 2 min. No se escribe
// 'offline' al cerrar: una recarga haría desconectado→disponible y dispararía «acaba de iniciar sesión».
const IDLE_MS = 5 * 60_000
const HEARTBEAT_MS = 60_000
export const STALE_MS = 2 * 60_000

type Meta = { state?: string }

function combine(states: (string | undefined)[]): Status | null {
  if (states.includes('online')) return 'online'
  if (states.includes('busy')) return 'busy'
  if (states.includes('away')) return 'away'
  return null
}

// Estado de esta pestaña en modo automático.
function useLocalActivity() {
  const [local, setLocal] = useState<'online' | 'away'>('online')
  useEffect(() => {
    let last = Date.now()
    let focused = document.hasFocus()
    const recompute = () =>
      setLocal(document.visibilityState === 'visible' && focused && Date.now() - last < IDLE_MS ? 'online' : 'away')
    const activity = () => {
      const wasIdle = Date.now() - last >= IDLE_MS
      last = Date.now()
      if (wasIdle) recompute()
    }
    const onFocus = () => {
      focused = true
      last = Date.now()
      recompute()
    }
    const onBlur = () => {
      focused = false
      recompute()
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') last = Date.now()
      recompute()
    }
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, activity, { passive: true }))
    window.addEventListener('focus', onFocus)
    window.addEventListener('blur', onBlur)
    document.addEventListener('visibilitychange', onVisibility)
    const timer = setInterval(recompute, 15_000)
    recompute()
    return () => {
      events.forEach((e) => window.removeEventListener(e, activity))
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', onVisibility)
      clearInterval(timer)
    }
  }, [])
  return local
}

export function usePresence(supabase: SupabaseClient, me: Profile) {
  const mode: StatusMode = me.status_mode ?? 'auto'
  const local = useLocalActivity()
  const tracked: Status | null = mode === 'busy' ? 'busy' : mode === 'invisible' ? null : local
  // null hasta la primera sincronización del canal.
  const [presence, setPresence] = useState<Map<string, Status> | null>(null)
  const channelRef = useRef<ReturnType<SupabaseClient['channel']> | null>(null)
  const subscribed = useRef(false)
  const trackedRef = useRef(tracked)

  const applyTrack = useCallback(() => {
    const ch = channelRef.current
    if (!ch || !subscribed.current) return
    const t = trackedRef.current
    if (t) void ch.track({ state: t })
    else void ch.untrack()
  }, [])

  useEffect(() => {
    const ch = supabase.channel('presence:global', { config: { presence: { key: me.id } } })
    channelRef.current = ch
    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState<Meta>()
      const map = new Map<string, Status>()
      for (const [key, metas] of Object.entries(state)) {
        const s = combine(metas.map((m) => m.state))
        if (s) map.set(key, s)
      }
      setPresence(map)
    }).subscribe((status) => {
      subscribed.current = status === 'SUBSCRIBED'
      if (subscribed.current) applyTrack()
    })
    return () => {
      subscribed.current = false
      channelRef.current = null
      void supabase.removeChannel(ch)
    }
  }, [supabase, me.id, applyTrack])

  useEffect(() => {
    trackedRef.current = tracked
    applyTrack()
  }, [tracked, applyTrack])

  // Mi estado efectivo: lo que ven los demás (invisible = desconectado).
  const own = presence?.get(me.id) ?? tracked
  const effective: Status = mode === 'invisible' ? 'offline' : mode === 'busy' ? 'busy' : own === 'online' ? 'online' : 'away'

  // Persistencia: al cambiar (con debounce) y como latido. (El builder de PostgREST es perezoso: hay que
  // llamar a .then() para que la petición salga.)
  const save = useCallback(
    (status: Status) =>
      supabase.from('profiles').update({ status, last_seen_at: new Date().toISOString() }).eq('id', me.id).then(() => undefined),
    [supabase, me.id],
  )
  const effectiveRef = useRef(effective)
  useEffect(() => {
    effectiveRef.current = effective
    const t = setTimeout(() => void save(effective), 1500)
    return () => clearTimeout(t)
  }, [effective, save])
  useEffect(() => {
    const beat = setInterval(() => {
      if (effectiveRef.current !== 'offline') void save(effectiveRef.current)
    }, HEARTBEAT_MS)
    return () => clearInterval(beat)
  }, [save])

  return { presence, effective, mode }
}

// Estado efectivo de otra persona: presencia si ya sincronizó; si no, lo guardado (con latido reciente).
export function effectiveStatus(p: Profile, presence: Map<string, Status> | null, now: number): Status {
  if (presence) return presence.get(p.id) ?? 'offline'
  if (p.status === 'offline' || !p.last_seen_at) return 'offline'
  return now - new Date(p.last_seen_at).getTime() > STALE_MS ? 'offline' : p.status
}
