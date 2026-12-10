'use client'

import { useMemo, useState } from 'react'

import { EmojiPopover } from '@/components/oldi/emoji-popover'
import { createClient } from '@/lib/supabase/client'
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
  const count = graphemeCount(text)
  const left = MAX_POST - count
  const over = left < 0
  const empty = !text.trim() && !repostOf
  const pct = Math.min(1, count / MAX_POST)
  const R = 10
  const C = 2 * Math.PI * R

  const publish = async () => {
    if (busy || over || empty) return
    setBusy(true)
    setError(null)
    const { error } = await supabase
      .from('posts')
      .insert({ author_id: userId, body: text.trim(), ...(repostOf ? { repost_of: repostOf } : {}) })
    setBusy(false)
    if (error) return setError(error.message)
    setText('')
    onDone?.()
  }

  return (
    <div className="rounded-2xl border border-sky-100 bg-white p-3 shadow-sm">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={compact ? 2 : 3}
        placeholder={placeholder}
        className="w-full resize-none bg-transparent text-[15px] outline-none placeholder:text-slate-400"
      />
      <div className="flex items-center gap-2 border-t border-sky-50 pt-2">
        <EmojiPopover onEmoji={(e) => setText((t) => t + e)} onSticker={() => {}} />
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
