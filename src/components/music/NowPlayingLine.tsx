'use client'

import { useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'
import { useNowPlaying, type NowPlayingTrack } from './now-playing-store'

const SOURCE_LABEL = { spotify: 'Spotify', lastfm: 'Last.fm' } as const

export function trackText(t: NowPlayingTrack) {
  return t.artist ? `${t.title} — ${t.artist}` : t.title
}

// Línea estilo WLM: "🎵 Canción — Artista". Si no cabe, se desplaza suavemente (no con prefers-reduced-motion);
// el clic abre la canción en Spotify/Last.fm en una pestaña nueva.
export function NowPlayingLine({ userId, className, track: given }: { userId?: string; className?: string; track?: NowPlayingTrack | null }) {
  const fromStore = useNowPlaying(given === undefined ? userId : null)
  const t = given === undefined ? fromStore : given
  const box = useRef<HTMLSpanElement>(null)
  const inner = useRef<HTMLSpanElement>(null)
  const [overflow, setOverflow] = useState(0)

  useEffect(() => {
    const b = box.current
    const i = inner.current
    if (!b || !i) return
    const measure = () => setOverflow(Math.max(0, i.scrollWidth - b.clientWidth))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(b)
    return () => ro.disconnect()
  }, [t?.title, t?.artist])

  if (!t) return null
  const text = trackText(t)
  const label = `Escuchando en ${SOURCE_LABEL[t.source]}: ${text}`
  const body = (
    <>
      <span aria-hidden className="np-note mr-1 inline-block">🎵</span>
      <span ref={box} className="min-w-0 flex-1 overflow-hidden whitespace-nowrap">
        <span
          ref={inner}
          className={cn('inline-block', overflow > 0 && 'np-marquee')}
          style={overflow > 0 ? ({ '--np-shift': `-${overflow + 12}px`, '--np-dur': `${Math.max(6, (overflow + 12) / 18)}s` } as React.CSSProperties) : undefined}
        >
          {text}
        </span>
      </span>
    </>
  )
  const cls = cn('inline-flex max-w-full min-w-0 items-center text-xs font-normal', className)
  return t.url ? (
    <a href={t.url} target="_blank" rel="noopener noreferrer" title={label} aria-label={label} className={cn(cls, 'hover:underline')} onClick={(e) => e.stopPropagation()}>
      {body}
    </a>
  ) : (
    <span title={label} aria-label={label} className={cls}>
      {body}
    </span>
  )
}
