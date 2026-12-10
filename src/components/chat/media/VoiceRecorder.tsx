'use client'

import { Loader2, Mic, Send, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { createClient } from '@/lib/supabase/client'
import { formatDuration, recorderMime } from '@/lib/media/audio'
import { uploadPrepared } from '@/lib/media/upload'
import type { SendMedia } from './MediaComposer'

const MAX_SECONDS = 120
const HOLD_MS = 350

type State = 'idle' | 'recording' | 'sending'

// Nota de voz: clic para grabar y otro clic para enviar, o mantener pulsado y soltar para enviar.
export function VoiceRecorder({
  conversationId,
  onSend,
  onRecordingChange,
}: {
  conversationId: string
  onSend: SendMedia
  onRecordingChange?: (recording: boolean) => void
}) {
  const supabase = useMemo(() => createClient(), [])
  const [state, setState] = useState<State>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const startedAt = useRef(0)
  const cancelled = useRef(false)
  const pressAt = useRef(0)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => onRecordingChange?.(state !== 'idle'), [state, onRecordingChange])
  useEffect(
    () => () => {
      cancelled.current = true
      recorder.current?.state === 'recording' && recorder.current.stop()
      if (timer.current) clearInterval(timer.current)
    },
    [],
  )

  const start = async () => {
    setError(null)
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Tu navegador no permite grabar audio')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      const mime = recorderMime()
      const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 })
      chunks.current = []
      cancelled.current = false
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data)
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        if (timer.current) clearInterval(timer.current)
        const duration = Math.min(MAX_SECONDS, (Date.now() - startedAt.current) / 1000)
        if (cancelled.current || duration < 0.6) {
          setState('idle')
          setElapsed(0)
          return
        }
        void upload(new Blob(chunks.current, { type: rec.mimeType || mime || 'audio/webm' }), duration)
      }
      recorder.current = rec
      rec.start(250)
      // eslint-disable-next-line react-hooks/purity
      startedAt.current = Date.now()
      setElapsed(0)
      setState('recording')
      timer.current = setInterval(() => {
        const s = (Date.now() - startedAt.current) / 1000
        setElapsed(s)
        if (s >= MAX_SECONDS) stop()
      }, 200)
    } catch {
      setError('No se pudo acceder al micrófono')
      setState('idle')
    }
  }

  const stop = () => {
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }

  const cancel = () => {
    cancelled.current = true
    stop()
  }

  const upload = async (blob: Blob, duration: number) => {
    setState('sending')
    try {
      const mime = blob.type.split(';')[0] || 'audio/webm'
      const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm'
      const att = await uploadPrepared(supabase, conversationId, {
        kind: 'audio',
        blob,
        mime,
        name: `nota-de-voz.${ext}`,
        originalSize: blob.size,
        duration: Math.round(duration * 10) / 10,
      })
      await onSend('audio', '', att)
    } catch (e) {
      setError((e as Error).message)
    }
    setState('idle')
    setElapsed(0)
  }

  if (state === 'idle') {
    return (
      <div className="relative">
        <button
          type="button"
          title="Nota de voz (clic o mantén pulsado)"
          aria-label="Grabar nota de voz"
          className="aero-btn aero-btn-ghost size-11 !rounded-[14px] !p-0"
          onPointerDown={() => {
            pressAt.current = Date.now()
            // Mantener pulsado: al soltar tras HOLD_MS se envía; un clic corto deja grabando.
            window.addEventListener(
              'pointerup',
              () => {
                if (Date.now() - pressAt.current > HOLD_MS) stop()
              },
              { once: true },
            )
            void start()
          }}
        >
          <Mic className="size-4" />
        </button>
        {error && (
          <span
            onClick={() => setError(null)}
            className="absolute bottom-full left-0 mb-2 w-48 rounded-lg bg-white px-2 py-1 text-xs text-red-600 shadow"
          >
            {error}
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-1 items-center gap-2 rounded-xl border border-sky-200 bg-white/90 px-2 py-1">
      <button type="button" onClick={cancel} disabled={state === 'sending'} aria-label="Cancelar" className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600">
        <Trash2 className="size-4" />
      </button>
      <span className="relative flex size-2.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-aero-blue opacity-60" />
        <span className="relative inline-flex size-2.5 rounded-full bg-aero-blue" />
      </span>
      <span className="font-mono text-sm text-aero-blue-dark tabular-nums">
        {formatDuration(elapsed)} <span className="text-slate-400">/ 2:00</span>
      </span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sky-100">
        <div className="h-full bg-gradient-to-r from-sky-400 to-aero-blue" style={{ width: `${(elapsed / MAX_SECONDS) * 100}%` }} />
      </div>
      <button
        type="button"
        onClick={stop}
        disabled={state === 'sending'}
        aria-label="Enviar nota de voz"
        className="aero-btn !px-3"
      >
        {state === 'sending' ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
      </button>
    </div>
  )
}
