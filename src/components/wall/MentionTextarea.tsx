'use client'

import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from 'react'

import { useContactMeta } from '@/components/contacts/contact-meta'
import { Avatar } from '@/components/oldi/avatar'
import { useShell } from '@/components/oldi/shell-context'
import { createClient } from '@/lib/supabase/client'

type Candidate = { id: string; username: string; display_name: string; avatar_url: string | null; nickname?: string; contact: boolean }

// Detecta "@consulta" justo antes del cursor (el @ debe ir al inicio o tras un espacio/salto de línea).
function currentMention(value: string, caret: number): { start: number; query: string } | null {
  const before = value.slice(0, caret)
  const m = /(^|\s)@([A-Za-z0-9_.]{0,24})$/.exec(before)
  if (!m) return null
  return { start: before.length - m[2].length - 1, query: m[2] }
}

export type MentionTextareaHandle = { focus: () => void }

// Textarea con autocompletado de @menciones: contactos primero (con sobrenombre), luego usuarios por username/nombre.
export const MentionTextarea = forwardRef<
  MentionTextareaHandle,
  {
    value: string
    onChange: (v: string) => void
    rows?: number
    placeholder?: string
    className?: string
    ariaLabel?: string
    onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void
  }
>(function MentionTextarea({ value, onChange, rows = 3, placeholder, className, ariaLabel, onKeyDown }, ref) {
  const supabase = useMemo(() => createClient(), [])
  const { me, contacts } = useShell()
  const { nicknames } = useContactMeta()
  const taRef = useRef<HTMLTextAreaElement>(null)
  const listId = useId()
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null)
  const [remote, setRemote] = useState<Candidate[]>([])
  const [active, setActive] = useState(0)
  const [dismissed, setDismissed] = useState(false)

  useImperativeHandle(ref, () => ({ focus: () => taRef.current?.focus() }))

  const update = useCallback((v: string, caret: number) => {
    setMention(currentMention(v, caret))
    setDismissed(false)
    setActive(0)
  }, [])

  // Usuarios por username/nombre (debounce).
  useEffect(() => {
    if (!mention || mention.query.length < 1) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRemote([])
      return
    }
    const q = mention.query.replace(/[%_,()]/g, '')
    const t = setTimeout(async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .or(`username.ilike.${q}%,display_name.ilike.%${q}%`)
        .neq('id', me.id)
        .limit(6)
      setRemote(((data ?? []) as Omit<Candidate, 'contact'>[]).map((p) => ({ ...p, contact: false })))
    }, 180)
    return () => clearTimeout(t)
  }, [mention, supabase, me.id])

  const options = useMemo(() => {
    if (!mention) return []
    const q = mention.query.toLowerCase()
    const mine: Candidate[] = contacts
      .map((c) => ({ id: c.id, username: c.username, display_name: c.display_name, avatar_url: c.avatar_url, nickname: nicknames.get(c.id), contact: true }))
      .filter((c) => !q || c.username.toLowerCase().startsWith(q) || c.display_name.toLowerCase().includes(q) || (c.nickname ?? '').toLowerCase().includes(q))
      .slice(0, 5)
    const seen = new Set(mine.map((c) => c.id))
    return [...mine, ...remote.filter((r) => !seen.has(r.id))].slice(0, 8)
  }, [mention, contacts, nicknames, remote])

  const open = !!mention && !dismissed && options.length > 0

  const choose = (c: Candidate) => {
    if (!mention) return
    const caret = taRef.current?.selectionStart ?? value.length
    const next = `${value.slice(0, mention.start)}@${c.username} ${value.slice(caret)}`
    onChange(next)
    setMention(null)
    const pos = mention.start + c.username.length + 2
    requestAnimationFrame(() => {
      taRef.current?.focus()
      taRef.current?.setSelectionRange(pos, pos)
    })
  }

  return (
    <div className="relative">
      <textarea
        ref={taRef}
        value={value}
        rows={rows}
        placeholder={placeholder}
        aria-label={ariaLabel}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        className={className}
        onChange={(e) => {
          onChange(e.target.value)
          update(e.target.value, e.target.selectionStart)
        }}
        onClick={(e) => update(value, e.currentTarget.selectionStart)}
        onKeyUp={(e) => {
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) update(value, e.currentTarget.selectionStart)
        }}
        onBlur={() => setTimeout(() => setMention(null), 120)}
        onKeyDown={(e) => {
          if (open) {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              return setActive((a) => (a + 1) % options.length)
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              return setActive((a) => (a - 1 + options.length) % options.length)
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault()
              return choose(options[active])
            }
            if (e.key === 'Escape') {
              e.preventDefault()
              return setDismissed(true)
            }
          }
          onKeyDown?.(e)
        }}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Sugerencias de menciones"
          className="absolute top-full left-0 z-30 mt-1 max-h-64 w-72 max-w-full overflow-y-auto rounded-xl border border-sky-100 bg-white p-1 shadow-lg"
        >
          {options.map((c, i) => (
            <li
              key={c.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault()
                choose(c)
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${i === active ? 'bg-sky-50' : ''}`}
            >
              <Avatar url={c.avatar_url} name={c.display_name} seed={c.username} size={24} />
              <span className="min-w-0 flex-1 truncate">
                <b className="font-semibold text-slate-900">{c.nickname ?? c.display_name}</b>{' '}
                <span className="text-slate-500">{c.nickname ? `${c.display_name} ` : ''}@{c.username}</span>
              </span>
              {c.contact && <span className="rounded-full bg-sky-100 px-1.5 text-[10px] font-bold text-[#0A3D91]">Contacto</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
})
