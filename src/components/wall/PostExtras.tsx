'use client'

import { useDisplayName } from '@/components/contacts/contact-meta'
import { Gift, Trophy } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { useShell } from '@/components/oldi/shell-context'
import { createClient } from '@/lib/supabase/client'

type Poll = { id: string; question: string; multiple: boolean; closed: boolean; options: { id: string; label: string; position: number }[] }
type Raffle = { id: string; title: string; prize: string; created_by: string | null; winner_id: string | null; drawn_at: string | null }

function PollCard({ postId, body }: { postId: string; body: string }) {
  const { me } = useShell()
  const supabase = useMemo(() => createClient(), [])
  const [poll, setPoll] = useState<Poll | null>(null)
  const [votes, setVotes] = useState<{ option_id: string; user_id: string }[]>([])
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('polls')
      .select('id, question, multiple, closed, options:poll_options!poll_options_poll_id_fkey(id, label, position)')
      .eq('post_id', postId)
      .maybeSingle()
    if (!data) return
    const p = data as unknown as Poll
    p.options.sort((a, b) => a.position - b.position)
    setPoll(p)
    const { data: v } = await supabase.from('poll_votes').select('option_id, user_id').eq('poll_id', p.id)
    setVotes(v ?? [])
  }, [supabase, postId])

  useEffect(() => {
    load()
    const ch = supabase
      .channel(`pv-${postId}-${Math.random()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'poll_votes' }, load)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'polls', filter: `post_id=eq.${postId}` }, load)
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [load, supabase, postId])

  if (!poll) return null
  const total = new Set(votes.map((v) => v.user_id)).size
  const mine = new Set(votes.filter((v) => v.user_id === me.id).map((v) => v.option_id))

  const vote = async (optionId: string) => {
    setErr(null)
    let next = [optionId]
    if (poll.multiple) next = mine.has(optionId) ? [...mine].filter((x) => x !== optionId) : [...mine, optionId]
    if (next.length === 0) return
    const { error } = await supabase.rpc('vote_post_poll', { poll: poll.id, option_ids: next })
    if (error) setErr(error.message)
    load()
  }

  return (
    <div className="mt-2 rounded-xl border border-sky-100 bg-sky-50/50 p-3">
      {poll.question.trim() !== body.trim() && <p className="mb-2 text-sm font-semibold text-slate-800">📊 {poll.question}</p>}
      <div className="flex flex-col gap-1.5">
        {poll.options.map((o) => {
          const n = votes.filter((v) => v.option_id === o.id).length
          const pct = total ? Math.round((n / total) * 100) : 0
          return (
            <button
              key={o.id}
              onClick={() => vote(o.id)}
              className={`relative overflow-hidden rounded-lg border px-3 py-1.5 text-left text-sm ${mine.has(o.id) ? 'border-blue-500' : 'border-sky-100'} bg-white`}
            >
              <span className="absolute inset-y-0 left-0 bg-sky-200/60" style={{ width: `${pct}%` }} />
              <span className="relative flex justify-between gap-2">
                <span>{o.label}</span>
                <span className="text-slate-500">{pct}%</span>
              </span>
            </button>
          )
        })}
      </div>
      <p className="mt-1.5 text-xs text-slate-400">{total} {total === 1 ? 'voto' : 'votos'}</p>
      {err && <p className="text-xs text-red-500">{err}</p>}
    </div>
  )
}

type WinnerProfile = { id: string; display_name: string; username: string }

function RaffleCard({ postId }: { postId: string }) {
  const { me } = useShell()
  const nickOf = useDisplayName()
  const supabase = useMemo(() => createClient(), [])
  const [raffle, setRaffle] = useState<Raffle | null>(null)
  const [entries, setEntries] = useState<string[]>([])
  const [winner, setWinner] = useState<WinnerProfile | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data } = await supabase.from('raffles').select('id, title, prize, created_by, winner_id, drawn_at').eq('post_id', postId).maybeSingle()
    if (!data) return
    setRaffle(data)
    const { data: e } = await supabase.from('raffle_entries').select('user_id').eq('raffle_id', data.id)
    setEntries((e ?? []).map((x) => x.user_id))
    if (data.winner_id) {
      const { data: w } = await supabase.from('profiles').select('id, display_name, username').eq('id', data.winner_id).maybeSingle()
      setWinner(w)
    }
  }, [supabase, postId])

  useEffect(() => {
    load()
    const ch = supabase
      .channel(`re-${postId}-${Math.random()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'raffle_entries' }, load)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'raffles' }, load)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'raffles', filter: `post_id=eq.${postId}` }, load)
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [load, supabase, postId])

  if (!raffle) return null
  const joined = entries.includes(me.id)
  const act = async (fn: 'join_post_raffle' | 'draw_post_raffle') => {
    setErr(null)
    const { error } = await supabase.rpc(fn, { r: raffle.id })
    if (error) setErr(error.message)
    load()
  }

  return (
    <div className="mt-2 rounded-xl border border-sky-100 bg-gradient-to-br from-sky-50 to-white p-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
        <Gift className="size-4 text-blue-600" /> {raffle.title}
      </p>
      {raffle.prize && <p className="text-sm text-slate-600">Premio: {raffle.prize}</p>}
      <p className="mt-1 text-xs text-slate-400">{entries.length} {entries.length === 1 ? 'participante' : 'participantes'}</p>
      {raffle.drawn_at ? (
        <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-700">
          <Trophy className="size-4" /> Ganó {winner ? `${nickOf(winner.id, winner.display_name)} (@${winner.username})` : '…'}
        </p>
      ) : (
        <div className="mt-2 flex gap-2">
          <button
            onClick={() => act('join_post_raffle')}
            disabled={joined}
            className="rounded-full bg-blue-600 px-3.5 py-1 text-sm font-semibold text-white disabled:opacity-50"
          >
            {joined ? 'Participas ✓' : 'Participar'}
          </button>
          {raffle.created_by === me.id && (
            <button onClick={() => act('draw_post_raffle')} className="rounded-full border border-blue-600 px-3.5 py-1 text-sm font-semibold text-blue-600">
              Sortear
            </button>
          )}
        </div>
      )}
      {err && <p className="mt-1 text-xs text-red-500">{err}</p>}
    </div>
  )
}

export function PostExtras({ postId, body }: { postId: string; body: string }) {
  return (
    <>
      <PollCard postId={postId} body={body} />
      <RaffleCard postId={postId} />
    </>
  )
}
