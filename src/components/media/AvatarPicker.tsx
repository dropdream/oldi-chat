'use client'

import { Loader2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'

import { ImageCropDialog } from '@/components/media/ImageCropDialog'

// Selector de foto de perfil: elegir o arrastrar una imagen abre el recorte y luego se sube.
export function AvatarPicker({
  onCropped,
  maxBytes = 10 * 1024 * 1024,
}: {
  /** Recibe el recorte (WebP 512×512); debe lanzar un error si la subida falla. */
  onCropped: (blob: Blob) => Promise<void>
  maxBytes?: number
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [drag, setDrag] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const pick = (f?: File | null) => {
    setMsg(null)
    if (!f) return
    if (!f.type.startsWith('image/')) return setMsg({ ok: false, text: 'Elige una imagen (JPG, PNG o WebP).' })
    if (f.size > maxBytes) return setMsg({ ok: false, text: 'La imagen pesa demasiado (máx. 10 MB).' })
    setFile(f)
  }

  return (
    <>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          pick(e.dataTransfer.files[0])
        }}
        className={`flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center ${drag ? 'border-[#0B5FFF] bg-sky-100' : 'border-sky-300 bg-white/60'}`}
      >
        {busy ? <Loader2 className="size-5 animate-spin text-[#0B5FFF]" /> : <Upload className="size-5 text-slate-500" />}
        <p className="text-sm">Sube una foto</p>
        <p className="text-xs text-slate-500">
          Arrastra una imagen o{' '}
          <button type="button" className="underline" onClick={() => inputRef.current?.click()}>
            elige un archivo
          </button>
          . La recortas antes de guardarla.
        </p>
        {msg && <p className={`text-xs ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.text}</p>}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            pick(f)
          }}
        />
      </div>
      {file && (
        <ImageCropDialog
          file={file}
          aspect={1}
          shape="rect"
          outputWidth={512}
          title="Recortar foto de perfil"
          confirmLabel="Usar foto"
          onCancel={() => setFile(null)}
          onConfirm={async (blob) => {
            setBusy(true)
            try {
              await onCropped(blob)
              setMsg({ ok: true, text: 'Foto actualizada.' })
            } catch (e) {
              setMsg({ ok: false, text: (e as Error).message || 'No se pudo subir la foto.' })
            } finally {
              setBusy(false)
              setFile(null)
            }
          }}
        />
      )}
    </>
  )
}
