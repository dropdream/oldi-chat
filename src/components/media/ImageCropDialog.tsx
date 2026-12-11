'use client'

import { Minus, Plus, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export type ImageCropDialogProps = {
  /** Imagen elegida por la persona. */
  file: Blob
  /** Relación ancho/alto del recorte: 1 = avatar, 4 = banner. */
  aspect?: number
  /** 'round' = máscara circular; 'rect' = rectángulo con esquinas redondeadas (como el avatar). */
  shape?: 'round' | 'rect'
  /** Ancho en píxeles de la imagen exportada (alto = ancho / aspect). */
  outputWidth?: number
  title?: string
  confirmLabel?: string
  onCancel: () => void
  /** Recibe el recorte en WebP (JPEG si el navegador no codifica WebP). */
  onConfirm: (blob: Blob) => void | Promise<void>
}

const MAX_ZOOM = 4
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

// Modal de recorte reutilizable: arrastrar para mover, rueda / pellizco / slider para el zoom,
// teclado (flechas, +/-, Esc, Enter) y foco atrapado. Sin dependencias: canvas propio.
export function ImageCropDialog({
  file,
  aspect = 1,
  shape = 'rect',
  outputWidth = 512,
  title = 'Recortar imagen',
  confirmLabel = 'Usar foto',
  onCancel,
  onConfirm,
}: ImageCropDialogProps) {
  const url = useMemo(() => URL.createObjectURL(file), [file])
  useEffect(() => () => URL.revokeObjectURL(url), [url])

  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [off, setOff] = useState({ x: 0, y: 0 })
  const [vw, setVw] = useState(360)
  const dialogRef = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ dist: number; zoom: number } | null>(null)

  useEffect(() => {
    const update = () => setVw(window.innerWidth)
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  // Marco visible del recorte (px CSS).
  const W = Math.min(320, vw - 64)
  const H = W / aspect
  const PAD = 24

  useEffect(() => {
    const i = new Image()
    i.onload = () => setImg(i)
    i.onerror = () => setError('No se pudo leer la imagen. Prueba con otra (JPG, PNG o WebP).')
    i.src = url
  }, [url])

  const base = img ? Math.max(W / img.naturalWidth, H / img.naturalHeight) : 1
  const scale = base * zoom

  const limit = useCallback(
    (o: { x: number; y: number }, z: number) => {
      if (!img) return o
      const s = base * z
      const mx = Math.max(0, (img.naturalWidth * s - W) / 2)
      const my = Math.max(0, (img.naturalHeight * s - H) / 2)
      return { x: clamp(o.x, -mx, mx), y: clamp(o.y, -my, my) }
    },
    [img, base, W, H],
  )

  const setZoomSafe = useCallback(
    (z: number) => {
      const nz = clamp(z, 1, MAX_ZOOM)
      setZoom(nz)
      setOff((o) => limit(o, nz))
    },
    [limit],
  )

  // Si cambia el tamaño del marco, mantiene la imagen cubriéndolo.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOff((o) => limit(o, zoom))
  }, [limit, zoom])

  const onPointerDown = (e: React.PointerEvent) => {
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      gesture.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom }
    }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 1) {
      const dx = e.clientX - prev.x
      const dy = e.clientY - prev.y
      setOff((o) => limit({ x: o.x + dx, y: o.y + dy }, zoom))
    } else if (pointers.current.size === 2 && gesture.current) {
      const [a, b] = [...pointers.current.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      setZoomSafe(gesture.current.zoom * (d / gesture.current.dist))
    }
  }
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    gesture.current = null
  }

  // Rueda: listener nativo no pasivo para poder evitar el scroll de la página.
  const stageRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setZoom((z) => {
        const nz = clamp(z * (e.deltaY < 0 ? 1.08 : 1 / 1.08), 1, MAX_ZOOM)
        setOff((o) => limit(o, nz))
        return nz
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [limit, img])

  const confirm = useCallback(async () => {
    if (!img || busy) return
    setBusy(true)
    try {
      const outW = Math.round(outputWidth)
      const outH = Math.round(outputWidth / aspect)
      const canvas = document.createElement('canvas')
      canvas.width = outW
      canvas.height = outH
      const ctx = canvas.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      const left = W / 2 + off.x - (img.naturalWidth * scale) / 2
      const top = H / 2 + off.y - (img.naturalHeight * scale) / 2
      const sx = -left / scale
      const sy = -top / scale
      ctx.drawImage(img, sx, sy, W / scale, H / scale, 0, 0, outW, outH)
      const blob: Blob = await new Promise((resolve, reject) =>
        canvas.toBlob(
          (b) =>
            b && b.type === 'image/webp'
              ? resolve(b)
              : canvas.toBlob((j) => (j ? resolve(j) : reject(new Error('No se pudo exportar la imagen'))), 'image/jpeg', 0.88),
          'image/webp',
          0.85,
        ),
      )
      await onConfirm(blob)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }, [img, busy, outputWidth, aspect, W, H, off, scale, onConfirm])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      return onCancel()
    }
    if (e.key === 'Tab') {
      const items = [...(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input,[tabindex="0"]') ?? [])]
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
  }

  const step = 12
  const onStageKey = (e: React.KeyboardEvent) => {
    const k = e.key
    if (k === 'ArrowLeft') setOff((o) => limit({ x: o.x + step, y: o.y }, zoom))
    else if (k === 'ArrowRight') setOff((o) => limit({ x: o.x - step, y: o.y }, zoom))
    else if (k === 'ArrowUp') setOff((o) => limit({ x: o.x, y: o.y + step }, zoom))
    else if (k === 'ArrowDown') setOff((o) => limit({ x: o.x, y: o.y - step }, zoom))
    else if (k === '+' || k === '=') setZoomSafe(zoom + 0.1)
    else if (k === '-') setZoomSafe(zoom - 0.1)
    else if (k === 'Enter') confirm()
    else return
    e.preventDefault()
  }

  useEffect(() => {
    stageRef.current?.focus()
  }, [img])

  const radius = shape === 'round' ? '9999px' : '18px'

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-sky-950/45 backdrop-blur-sm sm:items-center sm:p-4"
      onKeyDown={onKeyDown}
      onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[20px] bg-white shadow-[0_24px_60px_rgba(10,61,145,.25)] sm:max-w-md sm:rounded-[18px]"
      >
        <header className="flex items-center justify-between bg-gradient-to-r from-[#0A3D91] via-[#0B5FFF] to-[#38BDF8] px-4 py-2.5 text-white">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button type="button" onClick={onCancel} aria-label="Cerrar" className="-mr-2 flex size-11 items-center justify-center rounded-xl hover:bg-white/15">
            <X className="size-5" />
          </button>
        </header>

        <div className="flex flex-col items-center gap-4 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div
            ref={stageRef}
            tabIndex={0}
            role="application"
            aria-label="Área de recorte: arrastra para mover; + y - para el zoom"
            onKeyDown={onStageKey}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="relative cursor-grab touch-none overflow-hidden rounded-2xl bg-slate-900 outline-none select-none focus-visible:ring-2 focus-visible:ring-[#0B5FFF] active:cursor-grabbing"
            style={{ width: W + PAD * 2, height: H + PAD * 2 }}
          >
            {img && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={url}
                alt=""
                draggable={false}
                className="pointer-events-none absolute max-w-none"
                style={{
                  width: img.naturalWidth * scale,
                  height: img.naturalHeight * scale,
                  left: PAD + W / 2 + off.x - (img.naturalWidth * scale) / 2,
                  top: PAD + H / 2 + off.y - (img.naturalHeight * scale) / 2,
                }}
              />
            )}
            {/* Máscara: oscurece fuera del marco y deja el borde del avatar */}
            <div
              className="pointer-events-none absolute border-2 border-white"
              style={{ left: PAD, top: PAD, width: W, height: H, borderRadius: radius, boxShadow: '0 0 0 999px rgba(5,20,60,.6)' }}
            />
            {!img && !error && <div className="absolute inset-0 flex items-center justify-center text-sm text-white/80">Cargando…</div>}
          </div>

          <div className="flex w-full items-center gap-2">
            <button type="button" aria-label="Alejar" onClick={() => setZoomSafe(zoom - 0.2)} className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-sky-200 text-[#0A3D91]">
              <Minus className="size-4" />
            </button>
            <input
              type="range"
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              value={zoom}
              onChange={(e) => setZoomSafe(Number(e.target.value))}
              aria-label="Zoom"
              className="h-11 flex-1 accent-[#0B5FFF]"
            />
            <button type="button" aria-label="Acercar" onClick={() => setZoomSafe(zoom + 0.2)} className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-sky-200 text-[#0A3D91]">
              <Plus className="size-4" />
            </button>
          </div>

          {error && <p className="text-center text-sm text-red-600">{error}</p>}

          <div className="flex w-full gap-2">
            <button type="button" onClick={onCancel} className="h-11 flex-1 rounded-[14px] border border-sky-200 bg-white text-sm font-semibold text-[#0A3D91]">
              Cancelar
            </button>
            <button
              type="button"
              onClick={confirm}
              disabled={!img || busy}
              className="h-11 flex-1 rounded-[14px] bg-gradient-to-br from-[#0B5FFF] to-[#38BDF8] text-sm font-semibold text-white shadow-md disabled:opacity-55"
            >
              {busy ? 'Procesando…' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export default ImageCropDialog
