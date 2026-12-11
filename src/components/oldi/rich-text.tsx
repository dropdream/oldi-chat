'use client'

import { useState } from 'react'

import { fluentUrl, segmentMessage } from '@/lib/emoji'

import { ShortcutEmoji } from './shortcut-emoji'

export function FluentEmoji({ emoji, size = '1.25em', pop = false, alt }: { emoji: string; size?: string | number; pop?: boolean; alt?: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <span style={{ fontSize: size }}>{emoji}</span>
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={fluentUrl(emoji)}
      alt={alt ?? emoji}
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
      className={pop ? 'inline-block align-[-0.25em] emoji-pop' : 'inline-block align-[-0.25em]'}
      style={{ width: size, height: size }}
    />
  )
}

// Texto del mensaje con emojis Fluent 3D, atajos MSN y enlaces. 1–3 emojis solos se ven grandes.
// `inline`: trozo dentro de un texto mayor (posts con #hashtags): nunca se agranda. `whole`: mensaje completo
// (regla del atajo "77", que depende de todo el texto).
export function RichText({ body, inline = false, whole }: { body: string; inline?: boolean; whole?: string }) {
  const segments = segmentMessage(body, whole ?? body)
  const isEmoji = (t: string) => t === 'emoji' || t === 'shortcut'
  const onlyEmoji = segments.every((s) => isEmoji(s.type) || (s.type === 'text' && !s.value.trim()))
  const emojiCount = segments.filter((s) => isEmoji(s.type)).length
  const big = !inline && onlyEmoji && emojiCount > 0 && emojiCount <= 3

  return (
    <>
      {segments.map((s, i) => {
        if (s.type === 'emoji') return <FluentEmoji key={i} emoji={s.value} size={big ? '2.75em' : '1.25em'} pop={big} />
        if (s.type === 'shortcut') return <ShortcutEmoji key={i} shortcut={s.key} emoji={s.value} size={big ? '2.75em' : '1.25em'} pop={big} />
        if (s.type === 'url')
          return (
            <a key={i} href={s.value} target="_blank" rel="noreferrer" className="underline underline-offset-2">
              {s.value}
            </a>
          )
        if (s.type === 'code')
          return (
            <code key={i} className="rounded bg-slate-900/10 px-1 font-mono text-[0.9em]">
              {s.value}
            </code>
          )
        return <span key={i}>{s.value}</span>
      })}
    </>
  )
}

export function isBigEmoji(body: string) {
  const segments = segmentMessage(body)
  const isEmoji = (t: string) => t === 'emoji' || t === 'shortcut'
  const n = segments.filter((s) => isEmoji(s.type)).length
  return n > 0 && n <= 3 && segments.every((s) => isEmoji(s.type) || (s.type === 'text' && !s.value.trim()))
}
