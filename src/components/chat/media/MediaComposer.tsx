'use client'

import { FileText, Loader2, Paperclip, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { createClient } from '@/lib/supabase/client'
import { formatBytes, prepareMedia, type Attachment, type PreparedMedia } from '@/lib/media'
import { uploadPrepared } from '@/lib/media/upload'

export type SendMedia = (kind: 'image' | 'video' | 'file' | 'audio', caption: string, attachment: Attachment) => Promise<unknown>

// Botón 📎 con selector de archivos.
export function AttachButton({
  onFiles,
  className = 'aero-btn aero-btn-ghost !px-3',
  children,
}: {
  onFiles: (files: File[]) => void
  className?: string
  children?: React.ReactNode
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.click()}
        title="Enviar imagen, video, audio o archivo"
        aria-label="Adjuntar"
        className={className}
      >
        <Paperclip className="size-4" />
        {children}
      </button>
      <input
        ref={ref}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
    </>
  )
}

type Phase = 'preparing' | 'ready' | 'uploading' | 'error'

// Vista previa: comprime en el navegador, muestra el ahorro y permite añadir un texto antes de enviar.
export function MediaComposer({
  file,
  conversationId,
  onSend,
  onClose,
}: {
  file: File
  conversationId: string
  onSend: SendMedia
  onClose: () => void
}) {
  const supabase = useMemo(() => createClient(), [])
  const [phase, setPhase] = useState<Phase>('preparing')
  const [progress, setProgress] = useState(0)
  const [prepared, setPrepared] = useState<PreparedMedia | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [caption, setCaption] = useState('')
  const abort = useRef<AbortController | null>(null)

  useEffect(() => {
    const ctl = new AbortController()
    abort.current = ctl
    prepareMedia(file, setProgress, ctl.signal)
      .then((p) => {
        if (ctl.signal.aborted) return
        setPrepared(p)
        setPhase('ready')
      })
      .catch((e: Error) => {
        if (ctl.signal.aborted) return
        setError(e.message)
        setPhase('error')
      })
    return () => ctl.abort()
  }, [file])

  const previewUrl = useMemo(() => {
    const src = prepared?.thumb ?? (prepared?.kind === 'image' ? prepared.blob : null)
    return src ? URL.createObjectURL(src) : null
  }, [prepared])
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl) }, [previewUrl])

  const send = async () => {
    if (!prepared) return
    setError(null)
    setPhase('uploading')
    try {
      const att = await uploadPrepared(supabase, conversationId, prepared)
      await onSend(prepared.kind, caption.trim(), att)
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setPhase('error')
    }
  }

  const saved =
    prepared && prepared.blob.size < prepared.originalSize
      ? `${formatBytes(prepared.originalSize)} → ${formatBytes(prepared.blob.size)}`
      : prepared
        ? formatBytes(prepared.blob.size)
        : null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/40 p-4 backdrop-blur-sm" role="dialog" aria-modal>
      <div className="aero-glass flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden !rounded-2xl">
        <header className="aero-titlebar flex items-center justify-between px-4 py-2.5">
          <span className="text-sm font-semibold">Enviar {prepared?.kind === 'video' ? 'video' : prepared?.kind === 'audio' ? 'audio' : prepared?.kind === 'file' ? 'archivo' : 'adjunto'}</span>
          <button onClick={() => { abort.current?.abort(); onClose() }} aria-label="Cancelar" className="rounded-lg p-1 hover:bg-white/15">
            <X className="size-4" />
          </button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-white/70 p-4">
          <div className="flex min-h-40 items-center justify-center overflow-hidden rounded-xl border border-white bg-sky-50">
            {phase === 'preparing' ? (
              <div className="flex w-full flex-col items-center gap-2 p-6 text-sm text-slate-600">
                <Loader2 className="size-6 animate-spin text-aero-blue" />
                Comprimiendo… {Math.round(progress * 100)}%
                <div className="h-2 w-full overflow-hidden rounded-full bg-sky-100">
                  <div className="h-full bg-gradient-to-r from-sky-400 to-aero-blue transition-[width]" style={{ width: `${progress * 100}%` }} />
                </div>
              </div>
            ) : previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewUrl} alt="" className="max-h-72 w-full object-contain" />
            ) : (
              <div className="flex flex-col items-center gap-1 p-6 text-slate-600">
                <FileText className="size-10 text-aero-blue" />
                <span className="max-w-full truncate text-sm">{file.name}</span>
              </div>
            )}
          </div>
          {saved && (
            <p className="text-center text-xs text-slate-600">
              {prepared?.name} · <b className="text-aero-blue">{saved}</b>
            </p>
          )}
          {error && <p className="text-center text-sm text-red-600">{error}</p>}
          <input
            className="aero-input"
            placeholder="Añade un mensaje (opcional)"
            value={caption}
            maxLength={500}
            onChange={(e) => setCaption(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (phase === 'ready' || (phase === 'error' && prepared)) && send()}
            disabled={phase === 'uploading'}
          />
          {phase === 'uploading' && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-sky-100">
              <div className="h-full w-1/3 animate-[media-slide_1s_ease-in-out_infinite] bg-gradient-to-r from-sky-300 to-aero-blue" />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button className="aero-btn aero-btn-ghost" onClick={() => { abort.current?.abort(); onClose() }}>
              Cancelar
            </button>
            <button className="aero-btn" disabled={phase === 'preparing' || phase === 'uploading' || (phase === 'error' && !prepared)} onClick={send}>
              {phase === 'uploading' ? 'Enviando…' : phase === 'error' && prepared ? 'Reintentar' : 'Enviar'}
            </button>
          </div>
        </div>
      </div>
      <style>{`@keyframes media-slide{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}`}</style>
    </div>,
    document.body,
  )
}
