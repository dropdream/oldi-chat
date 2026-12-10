'use client'

import { Download, FileText, Play, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { createClient } from '@/lib/supabase/client'
import { formatBytes, type Attachment } from '@/lib/media'
import { signedUrl } from '@/lib/media/upload'

function useSigned(path?: string) {
  const supabase = useMemo(() => createClient(), [])
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    if (!path) return
    signedUrl(supabase, path).then((u) => {
      if (!cancelled) setUrl(u)
    })
    return () => {
      cancelled = true
    }
  }, [supabase, path])
  return url
}

function boxSize(a: Attachment, max = 280) {
  const w = a.width ?? max
  const h = a.height ?? max
  const s = Math.min(1, max / Math.max(w, h))
  return { width: Math.round(w * s), height: Math.round(h * s) }
}

export function MediaMessage({
  kind,
  attachment: a,
  mine,
}: {
  kind: 'image' | 'video' | 'file'
  attachment: Attachment
  mine: boolean
}) {
  if (kind === 'image') return <ImageBubble a={a} />
  if (kind === 'video') return <VideoBubble a={a} />
  return <FileBubble a={a} mine={mine} />
}

function ImageBubble({ a }: { a: Attachment }) {
  const thumb = useSigned(a.thumb_path ?? a.path)
  const [open, setOpen] = useState(false)
  const size = boxSize(a)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block overflow-hidden rounded-2xl border border-white bg-sky-100 shadow-md"
        style={{ width: size.width, height: size.height, maxWidth: '100%' }}
        aria-label="Ver imagen"
      >
        {thumb && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt={a.name} loading="lazy" className="size-full object-cover" />
        )}
      </button>
      {open && <Lightbox a={a} onClose={() => setOpen(false)} />}
    </>
  )
}

function Lightbox({ a, onClose }: { a: Attachment; onClose: () => void }) {
  const url = useSigned(a.path)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/80 p-4 backdrop-blur-md" onClick={onClose}>
      <div className="absolute top-4 right-4 flex gap-2" onClick={(e) => e.stopPropagation()}>
        {url && (
          <a href={url} download={a.name} className="aero-btn aero-btn-ghost !px-3" aria-label="Descargar">
            <Download className="size-4" />
          </a>
        )}
        <button className="aero-btn !px-3" onClick={onClose} aria-label="Cerrar">
          <X className="size-4" />
        </button>
      </div>
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={a.name} className="max-h-full max-w-full rounded-xl object-contain shadow-2xl" onClick={(e) => e.stopPropagation()} />
      )}
    </div>
  )
}

function VideoBubble({ a }: { a: Attachment }) {
  const poster = useSigned(a.thumb_path)
  const [activated, setActivated] = useState(false)
  const url = useSigned(activated ? a.path : undefined)
  const size = boxSize(a, 320)
  return (
    <div
      className="relative overflow-hidden rounded-2xl border border-white bg-slate-900 shadow-md"
      style={{ width: size.width, height: size.height, maxWidth: '100%' }}
    >
      {activated && url ? (
        <video src={url} poster={poster ?? undefined} controls autoPlay preload="metadata" playsInline className="size-full object-contain" />
      ) : (
        <button type="button" onClick={() => setActivated(true)} className="group relative size-full" aria-label="Reproducir video">
          {poster && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={poster} alt="" className="size-full object-cover" />
          )}
          <span className="absolute inset-0 flex items-center justify-center bg-black/10 group-hover:bg-black/20">
            <span className="flex size-12 items-center justify-center rounded-full border border-white/80 bg-gradient-to-b from-sky-300 to-aero-blue text-white shadow-lg">
              <Play className="size-5 translate-x-0.5 fill-current" />
            </span>
          </span>
        </button>
      )}
    </div>
  )
}

function FileBubble({ a, mine }: { a: Attachment; mine: boolean }) {
  const supabase = useMemo(() => createClient(), [])
  const [busy, setBusy] = useState(false)
  const download = async () => {
    setBusy(true)
    const url = await signedUrl(supabase, a.path)
    setBusy(false)
    if (!url) return
    const link = document.createElement('a')
    link.href = url
    link.download = a.name
    link.click()
  }
  return (
    <button
      type="button"
      onClick={download}
      className={`flex w-64 max-w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left shadow-sm transition hover:brightness-105 ${
        mine ? 'border-sky-300 bg-aero-blue text-white' : 'border-white bg-white text-aero-text'
      }`}
    >
      <FileText className="size-8 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{a.name}</span>
        <span className={`block text-xs ${mine ? 'text-white/80' : 'text-slate-500'}`}>{formatBytes(a.size)}</span>
      </span>
      <Download className={`size-4 shrink-0 ${busy ? 'animate-pulse' : ''}`} />
    </button>
  )
}
