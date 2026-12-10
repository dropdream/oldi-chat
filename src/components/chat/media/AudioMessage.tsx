'use client'

import { Loader2, Pause, Play } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { formatDuration } from '@/lib/media/audio'
import { signedUrl } from '@/lib/media/upload'
import type { Attachment } from '@/lib/media'

const BARS = 32

// Forma de onda decorativa estable (derivada del path) para no decodificar el audio.
function bars(seed: string) {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return Array.from({ length: BARS }, (_, i) => {
    h = Math.imul(h ^ (h >>> 13), 1274126177) + i
    return 0.25 + ((h >>> 0) % 1000) / 1333
  })
}

// Reproductor compacto para notas de voz y archivos de audio.
export function AudioMessage({ attachment, mine }: { attachment: Attachment; mine: boolean }) {
  const supabase = useMemo(() => createClient(), [])
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(attachment.duration ?? 0)
  const shape = useMemo(() => bars(attachment.path), [attachment.path])

  useEffect(() => () => audioRef.current?.pause(), [])

  const ensureAudio = async () => {
    if (audioRef.current) return audioRef.current
    setLoading(true)
    const u = url ?? (await signedUrl(supabase, attachment.path))
    setLoading(false)
    if (!u) return null
    setUrl(u)
    const a = new Audio(u)
    a.preload = 'auto'
    a.ontimeupdate = () => setCurrent(a.currentTime)
    a.onloadedmetadata = () => Number.isFinite(a.duration) && a.duration > 0 && setDuration(a.duration)
    a.onended = () => {
      setPlaying(false)
      setCurrent(0)
    }
    a.onpause = () => setPlaying(false)
    a.onplay = () => setPlaying(true)
    audioRef.current = a
    return a
  }

  const toggle = async () => {
    const a = await ensureAudio()
    if (!a) return
    if (a.paused) {
      // Pausa cualquier otro audio del chat.
      document.dispatchEvent(new CustomEvent('oldi-audio-play', { detail: a }))
      a.play().catch(() => setPlaying(false))
    } else a.pause()
  }

  useEffect(() => {
    const onOther = (e: Event) => {
      if ((e as CustomEvent).detail !== audioRef.current) audioRef.current?.pause()
    }
    document.addEventListener('oldi-audio-play', onOther)
    return () => document.removeEventListener('oldi-audio-play', onOther)
  }, [])

  const seek = async (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
    const a = await ensureAudio()
    if (!a || !duration) return
    a.currentTime = ratio * duration
    setCurrent(a.currentTime)
  }

  const progress = duration ? Math.min(1, current / duration) : 0

  return (
    <div
      className={cn(
        'flex w-64 max-w-full items-center gap-2.5 rounded-2xl px-2.5 py-2 shadow-sm',
        mine ? 'rounded-br-md bg-aero-blue text-white' : 'rounded-bl-md border border-white bg-white text-aero-text',
      )}
    >
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pausar' : 'Reproducir'}
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full',
          mine ? 'bg-white text-aero-blue' : 'bg-aero-blue text-white',
        )}
      >
        {loading ? (
          <Loader2 className="size-4 animate-spin" />
        ) : playing ? (
          <Pause className="size-4 fill-current" />
        ) : (
          <Play className="ml-0.5 size-4 fill-current" />
        )}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex h-7 cursor-pointer items-center gap-[2px]" onClick={seek} role="slider" aria-valuenow={Math.round(progress * 100)} aria-label="Progreso">
          {shape.map((v, i) => (
            <span
              key={i}
              className={cn(
                'flex-1 rounded-full transition-colors',
                i / BARS < progress
                  ? mine ? 'bg-white' : 'bg-aero-blue'
                  : mine ? 'bg-white/40' : 'bg-sky-200',
              )}
              style={{ height: `${v * 100}%` }}
            />
          ))}
        </div>
        <div className={cn('flex justify-between text-[11px]', mine ? 'text-white/80' : 'text-slate-500')}>
          <span>{formatDuration(playing || current ? current : duration)}</span>
          {attachment.name && !attachment.name.startsWith('nota-de-voz') && (
            <span className="ml-2 truncate">{attachment.name}</span>
          )}
        </div>
      </div>
    </div>
  )
}
