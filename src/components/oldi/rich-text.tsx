'use client'

import { useState } from 'react'

import { fluentUrl, segmentMessage } from '@/lib/emoji'

export function FluentEmoji({ emoji, size = '1.25em', pop = false }: { emoji: string; size?: string | number; pop?: boolean }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <span style={{ fontSize: size }}>{emoji}</span>
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={fluentUrl(emoji)}
      alt={emoji}
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
      className={pop ? 'inline-block align-[-0.25em] emoji-pop' : 'inline-block align-[-0.25em]'}
      style={{ width: size, height: size }}
    />
  )
}

// Texto del mensaje con emojis Fluent 3D, atajos MSN y enlaces. 1–3 emojis solos se ven grandes.
export function RichText({ body }: { body: string }) {
  const segments = segmentMessage(body)
  const onlyEmoji = segments.every((s) => s.type === 'emoji' || (s.type === 'text' && !s.value.trim()))
  const emojiCount = segments.filter((s) => s.type === 'emoji').length
  const big = onlyEmoji && emojiCount > 0 && emojiCount <= 3

  return (
    <>
      {segments.map((s, i) => {
        if (s.type === 'emoji') return <FluentEmoji key={i} emoji={s.value} size={big ? '2.75em' : '1.25em'} pop={big} />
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
  const n = segments.filter((s) => s.type === 'emoji').length
  return n > 0 && n <= 3 && segments.every((s) => s.type === 'emoji' || (s.type === 'text' && !s.value.trim()))
}
