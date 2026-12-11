'use client'

import { BarChart3, Gift } from 'lucide-react'
import { useMemo, useState } from 'react'

import { EmojiPopover } from '@/components/oldi/emoji-popover'
import { createClient } from '@/lib/supabase/client'
import { MentionTextarea } from './MentionTextarea'
import { MAX_POST, graphemeCount } from './wall-utils'

export function Composer({
  userId,
  repostOf,
  placeholder = '¿Qué está pasando?',
  onDone,
  compact,
}: {
  userId: string
  repostOf?: string
  placeholder?: string
  onDone?: () => void
  compact?: boolean
}) {
  const supabase = useMemo(() => createClient(), [])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [extra, setExtra] = useState<null | 'poll' | 'raffle'>(null)
  const [options, setOptions] = useState(['', ''])
  const [raffleTitle, setRaffleTitle] = useState('')
  const [prize, setPrize] = useState('')
  const count = graphemeCount(text)
  const left = MAX_POST - count
  const over = left < 0
  const empty = !text.trim() && !repostOf && extra !== 'raffle'
  const pct = Math.min(1, count / MAX_POST)
  const R = 10
  const C = 2 * Math.PI * R

  const publish = async () => {
    if (busy || over || empty) return
    setBusy(true)
    setError(null)
    if (extra === 'poll' && options.filter((o) => o.trim()).length < 2) {
      setBusy(false)
      return setError('La encuesta necesita al menos 2 opciones')
    }
    if (extra === 'raffle' && !raffleTitle.trim()) {
      setBusy(false)
      return setError('Pon un título al sorteo')
    }
    const { data, error } = await supabase
      .from('posts')
      .insert({ author_id: userId, body: text.trim(), ...(repostOf ? { repost_of: repostOf } : {}) })
      .select('id')
      .single()
    if (error || !data) {
      setBusy(false)
      return setError(error?.message ?? 'No se pudo publicar')
    }
    let extraErr: string | null = null
    if (extra === 'poll') {
      const r = await supabase.rpc('create_post_poll', { p: data.id, question: text.trim() || 'Encuesta', options, multiple: false })
      extraErr = r.error?.message ?? null
    } else if (extra === 'raffle') {
      const r = await supabase.rpc('create_post_raffle', { p: data.id, title: raffleTitle, prize })
      extraErr = r.error?.message ?? null
    }
    setBusy(false)
    if (extraErr) setError(extraErr)
    setText('')
    setExtra(null)
    setOptions(['', ''])
    setRaffleTitle('')
    setPrize('')
    onDone?.()
  }

  return (
    <div className="rounded-2xl border border-sky-100 bg-white p-3 shadow-sm">
      <MentionTextarea
        value={text}
        onChange={setText}
        rows={compact ? 2 : 3}
        placeholder={placeholder}
        ariaLabel="Escribe una publicación"
        className="w-full resize-none bg-transparent text-[15px] outline-none placeholder:text-slate-400"
      />
      {extra === 'poll' && (
        <div className="mb-2 flex flex-col gap-1.5">
          {options.map((o, i) => (
            <input key={i} value={o} maxLength={120} placeholder={`Opción ${i + 1}`}
              onChange={(e) => setOptions((l) => l.map((x, j) => (j === i ? e.target.value : x)))}
              className="rounded-lg border border-sky-100 px-3 py-1.5 text-sm outline-none focus:border-blue-400" />
          ))}
          {options.length < 4 && (
            <button type="button" onClick={() => setOptions((l) => [...l, ''])} className="self-start text-sm text-blue-600">+ Añadir opción</button>
          )}
        </div>
      )}
      {extra === 'raffle' && (
        <div className="mb-2 flex flex-col gap-1.5">
          <input value={raffleTitle} maxLength={120} placeholder="Título del sorteo" onChange={(e) => setRaffleTitle(e.target.value)}
            className="rounded-lg border border-sky-100 px-3 py-1.5 text-sm outline-none focus:border-blue-400" />
          <input value={prize} maxLength={120} placeholder="Premio (opcional)" onChange={(e) => setPrize(e.target.value)}
            className="rounded-lg border border-sky-100 px-3 py-1.5 text-sm outline-none focus:border-blue-400" />
        </div>
      )}
      <div className="flex items-center gap-2 border-t border-sky-50 pt-2">
        <EmojiPopover onEmoji={(e) => setText((t) => t + e)} onSticker={() => {}} />
        {!repostOf && (
          <>
            <button type="button" title="Encuesta" onClick={() => setExtra(extra === 'poll' ? null : 'poll')}
              className={`rounded-full p-1.5 hover:bg-sky-50 ${extra === 'poll' ? 'bg-sky-100 text-blue-600' : 'text-slate-500'}`}>
              <BarChart3 className="size-4" />
            </button>
            <button type="button" title="Sorteo" onClick={() => setExtra(extra === 'raffle' ? null : 'raffle')}
              className={`rounded-full p-1.5 hover:bg-sky-50 ${extra === 'raffle' ? 'bg-sky-100 text-blue-600' : 'text-slate-500'}`}>
              <Gift className="size-4" />
            </button>
          </>
        )}
        <span className="flex-1" />
        {count > 0 && (
          <span className="flex items-center gap-1.5">
            {left <= 20 && <span className={`text-xs ${over ? 'text-red-500' : 'text-slate-500'}`}>{left}</span>}
            <svg width="26" height="26" viewBox="0 0 26 26" aria-label={`${count} de ${MAX_POST}`}>
              <circle cx="13" cy="13" r={R} fill="none" stroke="#e0f2fe" strokeWidth="3" />
              <circle
                cx="13" cy="13" r={R} fill="none" strokeWidth="3" strokeLinecap="round"
                stroke={over ? '#ef4444' : left <= 20 ? '#f59e0b' : '#0B5FFF'}
                strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 13 13)"
              />
            </svg>
          </span>
        )}
        <button
          onClick={publish}
          disabled={busy || over || empty}
          className="rounded-full bg-blue-600 px-4 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-40"
        >
          {repostOf ? 'Compartir' : 'Publicar'}
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  )
}
