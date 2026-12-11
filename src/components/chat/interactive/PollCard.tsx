'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { createClient } from '@/lib/supabase/client'
import { useDisplayName } from '@/components/contacts/contact-meta'
import type { Profile } from '@/components/oldi/types'
import './interactive.css'

type Poll = {
  id: string
  conversation_id: string
  created_by: string | null
  question: string
  multiple: boolean
  closes_at: string | null
  closed: boolean
}
type Option = { id: string; label: string; position: number }
type Vote = { option_id: string; user_id: string }

export function MiniAvatar({ p }: { p?: Profile }) {
  const nameOf = useDisplayName()
  const label = p ? nameOf(p.id, p.display_name) : 'Alguien'
  if (p?.avatar_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={p.avatar_url} alt={label} title={label} className="ix-mini" />
  }
  return (
    <span className="ix-mini" title={label}>
      {(p ? label : '?').slice(0, 1).toUpperCase()}
    </span>
  )
}

// Tarjeta de encuesta con resultados en vivo (Realtime en poll_votes / polls).
export function PollCard({ pollId, meId, members }: { pollId: string; meId: string; members: Map<string, Profile> }) {
  const supabase = useMemo(() => createClient(), [])
  const nameOf = useDisplayName()
  const [poll, setPoll] = useState<Poll | null>(null)
  const [options, setOptions] = useState<Option[]>([])
  const [votes, setVotes] = useState<Vote[]>([])
  const [draft, setDraft] = useState<Set<string> | null>(null) // selección local en encuestas múltiples
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async () => {
    const [{ data: p }, { data: o }, { data: v }] = await Promise.all([
      supabase.from('polls').select('*').eq('id', pollId).single(),
      supabase.from('poll_options').select('id,label,position').eq('poll_id', pollId).order('position'),
      supabase.from('poll_votes').select('option_id,user_id').eq('poll_id', pollId),
    ])
    if (p) setPoll(p as Poll)
    setOptions((o ?? []) as Option[])
    setVotes((v ?? []) as Vote[])
  }, [supabase, pollId])

  const reload = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(load, 150)
  }, [load])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    let channel: ReturnType<typeof supabase.channel> | null = null
    let cancelled = false
    supabase.realtime.setAuth().then(() => {
      if (cancelled) return
      channel = supabase
        .channel(`poll:${pollId}:${Math.random().toString(36).slice(2, 8)}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'poll_votes', filter: `poll_id=eq.${pollId}` }, reload)
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'poll_votes' }, (pl) => {
          const old = pl.old as { poll_id?: string }
          if (!old.poll_id || old.poll_id === pollId) reload()
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'polls', filter: `id=eq.${pollId}` }, reload)
        .subscribe()
    })
    // Respaldo por si Realtime se pierde un evento (y para que "cierra a las…" se actualice).
    const iv = setInterval(() => {
      setNow(Date.now())
    }, 15000)
    return () => {
      cancelled = true
      clearInterval(iv)
      if (timer.current) clearTimeout(timer.current)
      if (channel) supabase.removeChannel(channel)
    }
  }, [supabase, pollId, load, reload])

  const byOption = useMemo(() => {
    const m = new Map<string, string[]>()
    for (const v of votes) m.set(v.option_id, [...(m.get(v.option_id) ?? []), v.user_id])
    return m
  }, [votes])
  const voters = useMemo(() => new Set(votes.map((v) => v.user_id)), [votes])
  const myVotes = useMemo(() => new Set(votes.filter((v) => v.user_id === meId).map((v) => v.option_id)), [votes, meId])

  if (!poll) return <div className="ix-card"><div className="ix-body ix-meta">Cargando encuesta…</div></div>

  const expired = !!poll.closes_at && new Date(poll.closes_at).getTime() <= now
  const isClosed = poll.closed || expired
  const total = voters.size
  const selection = draft ?? myVotes
  const mine = poll.created_by === meId

  const send = async (ids: string[]) => {
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.rpc('vote_poll', { poll: pollId, option_ids: ids })
    setBusy(false)
    if (err) return setError(err.message)
    setDraft(null)
    load()
  }

  const onPick = (id: string) => {
    if (isClosed || busy) return
    if (!poll.multiple) return void send([id])
    const next = new Set(selection)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setDraft(next)
  }

  const close = async () => {
    setBusy(true)
    const { error: err } = await supabase.rpc('close_poll', { poll: pollId })
    setBusy(false)
    if (err) setError(err.message)
    else load()
  }

  const creatorP = poll.created_by ? members.get(poll.created_by) : undefined
  const creator = creatorP ? nameOf(creatorP.id, creatorP.display_name) : undefined

  return (
    <div className="ix-card">
      <div className="ix-head">
        <div className="ix-tag">📊 Encuesta{poll.multiple ? ' · varias respuestas' : ''}</div>
        <div className="ix-title">{poll.question}</div>
      </div>
      <div className="ix-body">
        {options.map((o) => {
          const ids = byOption.get(o.id) ?? []
          const pct = total ? Math.round((ids.length / total) * 100) : 0
          return (
            <button key={o.id} className="ix-opt" data-mine={selection.has(o.id)} disabled={isClosed || busy} onClick={() => onPick(o.id)}>
              <span className="ix-bar" style={{ width: `${pct}%` }} />
              <span className="ix-opt-row">
                <span aria-hidden>{selection.has(o.id) ? '✔️' : '○'}</span>
                <span className="ix-opt-label">{o.label}</span>
                <span className="ix-pct">
                  {ids.length} · {pct}%
                </span>
              </span>
              {ids.length > 0 && (
                <span className="ix-voters">
                  {ids.slice(0, 8).map((uid) => (
                    <MiniAvatar key={uid} p={members.get(uid)} />
                  ))}
                  {ids.length > 8 && <span className="ix-mini">+{ids.length - 8}</span>}
                </span>
              )}
            </button>
          )
        })}
        {draft && (
          <button className="ix-btn" disabled={busy || draft.size === 0} onClick={() => send([...draft])}>
            Votar
          </button>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex items-center justify-between gap-2">
          <span className="ix-meta">
            {total} {total === 1 ? 'voto' : 'votos'}
            {creator ? ` · por ${creator}` : ''}
            {isClosed ? ' · cerrada' : poll.closes_at ? ` · cierra ${new Date(poll.closes_at).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}
          </span>
          {mine && !isClosed && (
            <button className="ix-btn ix-btn-ghost !px-3 !py-1.5" disabled={busy} onClick={close}>
              Cerrar encuesta
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
