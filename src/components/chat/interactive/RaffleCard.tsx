'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { createClient } from '@/lib/supabase/client'
import { useDisplayName } from '@/components/contacts/contact-meta'
import type { Profile } from '@/components/oldi/types'
import { MiniAvatar } from './PollCard'
import './interactive.css'

type Raffle = {
  id: string
  conversation_id: string
  created_by: string | null
  title: string
  prize: string
  winner_id: string | null
  drawn_at: string | null
}

const CONFETTI = ['#0B5FFF', '#38BDF8', '#7DD3FC', '#0A3D91', '#FFFFFF']

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        left: (i * 37) % 100,
        delay: ((i * 53) % 90) / 100,
        color: CONFETTI[i % CONFETTI.length],
        rot: (i * 29) % 90,
      })),
    [],
  )
  return (
    <div className="ix-confetti" aria-hidden>
      {pieces.map((p, i) => (
        <i key={i} style={{ left: `${p.left}%`, background: p.color, animationDelay: `${p.delay}s`, rotate: `${p.rot}deg` }} />
      ))}
    </div>
  )
}

// Tarjeta de sorteo: inscritos en vivo, ruleta de nombres y ganador.
export function RaffleCard({ raffleId, meId, members }: { raffleId: string; meId: string; members: Map<string, Profile> }) {
  const supabase = useMemo(() => createClient(), [])
  const [raffle, setRaffle] = useState<Raffle | null>(null)
  const [entries, setEntries] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [spinName, setSpinName] = useState<string | null>(null) // != null mientras gira la ruleta
  const [celebrate, setCelebrate] = useState(false)
  const wasDrawn = useRef<boolean | null>(null)
  const entriesRef = useRef<string[]>([])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const spinTimers = useRef<ReturnType<typeof setInterval>[]>([])

  const nick = useDisplayName()
  const nameOf = useCallback((id: string) => nick(id, members.get(id)?.display_name ?? 'Alguien'), [members, nick])

  const startSpin = useCallback(
    (winnerId: string) => {
      const pool = entriesRef.current.length ? entriesRef.current : [winnerId]
      let i = 0
      setSpinName(nameOf(pool[0]))
      const iv = setInterval(() => {
        i += 1
        setSpinName(nameOf(pool[i % pool.length]))
      }, 90)
      spinTimers.current.push(iv)
      setTimeout(() => {
        clearInterval(iv)
        setSpinName(null)
        setCelebrate(true)
        setTimeout(() => setCelebrate(false), 3200)
      }, 2600)
    },
    [nameOf],
  )

  const load = useCallback(async () => {
    const [{ data: r }, { data: e }] = await Promise.all([
      supabase.from('raffles').select('*').eq('id', raffleId).single(),
      supabase.from('raffle_entries').select('user_id').eq('raffle_id', raffleId),
    ])
    const ids = ((e ?? []) as { user_id: string }[]).map((x) => x.user_id)
    entriesRef.current = ids
    setEntries(ids)
    if (r) {
      const rf = r as Raffle
      const drawn = !!rf.drawn_at
      // Si el sorteo se realiza mientras la tarjeta está montada, todos ven la ruleta.
      if (wasDrawn.current === false && drawn && rf.winner_id) startSpin(rf.winner_id)
      wasDrawn.current = drawn
      setRaffle(rf)
    }
  }, [supabase, raffleId, startSpin])

  const reload = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(load, 150)
  }, [load])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    let channel: ReturnType<typeof supabase.channel> | null = null
    let cancelled = false
    const timers = spinTimers.current
    supabase.realtime.setAuth().then(() => {
      if (cancelled) return
      channel = supabase
        .channel(`raffle:${raffleId}:${Math.random().toString(36).slice(2, 8)}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'raffle_entries', filter: `raffle_id=eq.${raffleId}` }, reload)
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'raffle_entries' }, (pl) => {
          const old = pl.old as { raffle_id?: string }
          if (!old.raffle_id || old.raffle_id === raffleId) reload()
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'raffles', filter: `id=eq.${raffleId}` }, reload)
        .subscribe()
    })
    return () => {
      cancelled = true
      if (timer.current) clearTimeout(timer.current)
      timers.forEach(clearInterval)
      if (channel) supabase.removeChannel(channel)
    }
  }, [supabase, raffleId, load, reload])

  if (!raffle) return <div className="ix-card"><div className="ix-body ix-meta">Cargando sorteo…</div></div>

  const drawn = !!raffle.drawn_at
  const joined = entries.includes(meId)
  const mine = raffle.created_by === meId
  const creator = raffle.created_by ? nameOf(raffle.created_by) : undefined

  const run = async (fn: 'join_raffle' | 'leave_raffle' | 'draw_raffle') => {
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.rpc(fn, { r: raffleId })
    setBusy(false)
    if (err) setError(err.message)
    else await load()
  }

  return (
    <div className="ix-card">
      <div className="ix-head">
        <div className="ix-tag">🎁 Sorteo</div>
        <div className="ix-title">{raffle.title}</div>
        {raffle.prize && <div className="ix-meta">Premio: <b>{raffle.prize}</b></div>}
      </div>
      <div className="ix-body">
        {spinName !== null ? (
          <div className="ix-roulette" data-spin="true">🎲 {spinName}</div>
        ) : drawn && raffle.winner_id ? (
          <div className="ix-winner">
            {celebrate && <Confetti />}
            <span>🏆 ¡Ganador!</span>
            <b>{nameOf(raffle.winner_id)}</b>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <div className="flex">
                {entries.slice(0, 8).map((uid) => (
                  <span key={uid} style={{ marginLeft: -4 }}>
                    <MiniAvatar p={members.get(uid)} />
                  </span>
                ))}
              </div>
              <span className="ix-meta">
                {entries.length} {entries.length === 1 ? 'inscrito' : 'inscritos'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {joined ? (
                <button className="ix-btn ix-btn-ghost" disabled={busy} onClick={() => run('leave_raffle')}>
                  Salir
                </button>
              ) : (
                <button className="ix-btn" disabled={busy} onClick={() => run('join_raffle')}>
                  Participar
                </button>
              )}
              {mine && (
                <button className="ix-btn" disabled={busy || entries.length === 0} onClick={() => run('draw_raffle')}>
                  🎲 Sortear
                </button>
              )}
            </div>
          </>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
        <span className="ix-meta">
          {creator ? `Por ${creator}` : ''}
          {drawn ? ` · ${entries.length} participantes` : ''}
        </span>
      </div>
    </div>
  )
}
