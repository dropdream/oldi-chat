'use client'

import { Check, ImagePlus, LogOut, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'

import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { Avatar } from './avatar'
import { ImageCropDialog } from '@/components/media/ImageCropDialog'
import { BANNER_COLORS, bannerStyle } from './group-banner'
import { Dialog } from './messenger-shell'
import { useShell } from './shell-context'
import type { ConversationSummary } from './types'

const ASSETS = 'group-assets'
const MAX_BYTES = 5 * 1024 * 1024

type Pending = { blob: Blob; preview: string }

// Ajustes del grupo: nombre, imagen y fondo del banner (solo el creador), salir (resto) y eliminar (creador).
export function GroupSettingsDialog({ conv, onClose }: { conv: ConversationSummary; onClose: () => void }) {
  const { me, removeConversation } = useShell()
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const owner = conv.created_by === me.id

  const [name, setName] = useState(conv.name ?? '')
  const [avatarUrl, setAvatarUrl] = useState(conv.avatar_url ?? null)
  const [bannerUrl, setBannerUrl] = useState(conv.banner_url ?? null)
  const [bannerColor, setBannerColor] = useState(conv.banner_color ?? null)
  const [newAvatar, setNewAvatar] = useState<Pending | null>(null)
  const [newBanner, setNewBanner] = useState<Pending | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<'delete' | 'leave' | null>(null)
  const [confirmText, setConfirmText] = useState('')
  const [cropping, setCropping] = useState<{ file: File; kind: 'avatar' | 'banner' } | null>(null)
  const avatarInput = useRef<HTMLInputElement>(null)
  const bannerInput = useRef<HTMLInputElement>(null)

  useEffect(() => () => void (newAvatar && URL.revokeObjectURL(newAvatar.preview)), [newAvatar])
  useEffect(() => () => void (newBanner && URL.revokeObjectURL(newBanner.preview)), [newBanner])

  const pick = (file: File | undefined, kind: 'avatar' | 'banner') => {
    if (!file) return
    setError(null)
    if (!file.type.startsWith('image/')) return setError('Elige una imagen.')
    setCropping({ file, kind })
  }

  // Recorte con el componente compartido de media: 1:1 para la imagen y 4:1 para el banner.
  const cropped = (blob: Blob, kind: 'avatar' | 'banner') => {
    setCropping(null)
    if (blob.size > MAX_BYTES) return setError('La imagen supera 5 MB.')
    const p = { blob, preview: URL.createObjectURL(blob) }
    if (kind === 'avatar') setNewAvatar(p)
    else {
      setNewBanner(p)
      setBannerColor(null)
    }
  }

  const upload = async (blob: Blob, kind: 'avatar' | 'banner') => {
    const type = blob.type || 'image/webp'
    const path = `${conv.id}/${kind}-${Date.now()}.${type.includes('jpeg') ? 'jpg' : 'webp'}`
    const { error: err } = await supabase.storage.from(ASSETS).upload(path, blob, { contentType: type, cacheControl: '31536000' })
    if (err) throw new Error(err.message)
    return supabase.storage.from(ASSETS).getPublicUrl(path).data.publicUrl
  }

  // Ruta dentro del bucket a partir de la URL pública (para borrar la imagen reemplazada).
  const pathOf = (url: string | null | undefined) => url?.split(`/object/public/${ASSETS}/`)[1] ?? null

  const save = async () => {
    if (!name.trim()) return setError('El grupo necesita un nombre.')
    setBusy(true)
    setError(null)
    try {
      const finalAvatar = newAvatar ? await upload(newAvatar.blob, 'avatar') : avatarUrl
      const finalBanner = newBanner ? await upload(newBanner.blob, 'banner') : bannerUrl
      const { error: err } = await supabase.rpc('update_group', {
        conv: conv.id,
        new_name: name.trim(),
        new_avatar_url: finalAvatar,
        new_banner_url: finalBanner,
        new_banner_color: finalBanner ? null : bannerColor,
      })
      if (err) throw new Error(err.message)
      // Limpieza de las imágenes que ya no se usan (si falla, no afecta al grupo).
      const stale = [conv.avatar_url !== finalAvatar && pathOf(conv.avatar_url), conv.banner_url !== finalBanner && pathOf(conv.banner_url)].filter(
        (p): p is string => !!p,
      )
      if (stale.length) void supabase.storage.from(ASSETS).remove(stale)
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  // Borra todos los archivos de una carpeta <conv>/ del bucket (de 100 en 100).
  const wipe = async (bucket: string) => {
    for (let i = 0; i < 50; i++) {
      const { data } = await supabase.storage.from(bucket).list(conv.id, { limit: 100 })
      if (!data?.length) return
      const { error: err } = await supabase.storage.from(bucket).remove(data.map((f) => `${conv.id}/${f.name}`))
      if (err) return
    }
  }

  const remove = async () => {
    setBusy(true)
    setError(null)
    // Storage no se puede borrar desde SQL: se vacía con la sesión del creador antes de eliminar el grupo.
    await Promise.all([wipe('chat-media'), wipe(ASSETS)])
    const { error: err } = await supabase.rpc('delete_group', { conv: conv.id })
    if (err) {
      setError(err.message)
      setBusy(false)
      return
    }
    removeConversation(conv.id)
    onClose()
    router.push('/app')
  }

  const leave = async () => {
    setBusy(true)
    const { error: err } = await supabase.rpc('leave_group', { conv: conv.id })
    if (err) {
      setError(err.message)
      setBusy(false)
      return
    }
    removeConversation(conv.id)
    onClose()
    router.push('/app')
  }

  const groupName = conv.name || 'Grupo'
  const previewBanner = newBanner?.preview ?? bannerUrl
  const previewAvatar = newAvatar?.preview ?? avatarUrl
  const dirty =
    !!newAvatar ||
    !!newBanner ||
    name.trim() !== (conv.name ?? '') ||
    avatarUrl !== (conv.avatar_url ?? null) ||
    bannerUrl !== (conv.banner_url ?? null) ||
    bannerColor !== (conv.banner_color ?? null)

  if (confirming) {
    const isDelete = confirming === 'delete'
    return (
      <Dialog title={isDelete ? 'Eliminar grupo' : 'Salir del grupo'} onClose={() => (busy ? undefined : setConfirming(null))}>
        <div className="flex flex-col gap-3 text-sm">
          {isDelete ? (
            <>
              <p>
                Se borrarán <b>{groupName}</b>, todos sus mensajes, archivos, encuestas y sorteos para todos los miembros.{' '}
                <b>Esta acción no se puede deshacer.</b>
              </p>
              <label className="flex flex-col gap-1">
                <span>
                  Escribe <b>{groupName}</b> para confirmar
                </span>
                <input className="aero-input" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />
              </label>
            </>
          ) : (
            <p>
              Dejarás de recibir los mensajes de <b>{groupName}</b>. Para volver, alguien del grupo tendrá que añadirte.
            </p>
          )}
          {error && <p className="text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button
              className="aero-btn flex-1 !bg-red-600 !bg-none hover:!bg-red-700"
              disabled={busy || (isDelete && confirmText.trim() !== groupName.trim())}
              onClick={isDelete ? remove : leave}
            >
              {busy ? (isDelete ? 'Eliminando…' : 'Saliendo…') : isDelete ? 'Eliminar para todos' : 'Salir del grupo'}
            </button>
            <button className="aero-btn aero-btn-ghost" disabled={busy} onClick={() => setConfirming(null)}>
              Cancelar
            </button>
          </div>
        </div>
      </Dialog>
    )
  }

  if (cropping) {
    const avatar = cropping.kind === 'avatar'
    return (
      <ImageCropDialog
        file={cropping.file}
        aspect={avatar ? 1 : 4}
        shape="rect"
        outputWidth={avatar ? 512 : 1600}
        title={avatar ? 'Recortar imagen del grupo' : 'Recortar fondo de la cabecera'}
        onCancel={() => setCropping(null)}
        onConfirm={(blob) => cropped(blob, cropping.kind)}
      />
    )
  }

  return (
    <Dialog title="Ajustes del grupo" onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        {/* Vista previa de la cabecera */}
        <div className="aero-titlebar flex items-center gap-3 overflow-hidden rounded-xl px-3 py-3" style={bannerStyle(previewBanner, bannerColor)}>
          <Avatar url={previewAvatar} name={name.trim() || groupName} seed={conv.id} size={44} />
          <div className="min-w-0">
            <div className="truncate font-semibold">{name.trim() || groupName}</div>
            <div className="truncate text-xs font-normal text-white/85">{conv.members.length} miembros</div>
          </div>
        </div>

        {owner ? (
          <>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-aero-blue-dark">Nombre</span>
              <input className="aero-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            </label>

            <div className="flex flex-col gap-1.5">
              <span className="font-semibold text-aero-blue-dark">Imagen del grupo</span>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="aero-btn aero-btn-ghost" onClick={() => avatarInput.current?.click()}>
                  <ImagePlus className="size-4" /> {previewAvatar ? 'Cambiar imagen' : 'Subir imagen'}
                </button>
                {previewAvatar && (
                  <button
                    type="button"
                    className="aero-btn aero-btn-ghost"
                    onClick={() => {
                      setNewAvatar(null)
                      setAvatarUrl(null)
                    }}
                  >
                    Quitar
                  </button>
                )}
              </div>
              <input ref={avatarInput} type="file" accept="image/*" hidden onChange={(e) => (pick(e.target.files?.[0], 'avatar'), (e.target.value = ''))} />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="font-semibold text-aero-blue-dark">Fondo de la cabecera</span>
              <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Color del fondo">
                {Object.entries(BANNER_COLORS).map(([key, c]) => {
                  const active = !previewBanner && (bannerColor ?? 'azul') === key
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-label={c.label}
                      title={c.label}
                      onClick={() => {
                        setNewBanner(null)
                        setBannerUrl(null)
                        setBannerColor(key === 'azul' ? null : key)
                      }}
                      className={cn(
                        'flex size-10 items-center justify-center rounded-xl text-white ring-offset-2 transition',
                        active && 'ring-2 ring-aero-blue',
                      )}
                      style={{ background: c.gradient }}
                    >
                      {active && <Check className="size-4" />}
                    </button>
                  )
                })}
                <button type="button" className="aero-btn aero-btn-ghost" onClick={() => bannerInput.current?.click()}>
                  <ImagePlus className="size-4" /> Imagen
                </button>
              </div>
              <input ref={bannerInput} type="file" accept="image/*" hidden onChange={(e) => (pick(e.target.files?.[0], 'banner'), (e.target.value = ''))} />
            </div>

            {error && <p className="text-red-600">{error}</p>}
            <button className="aero-btn" disabled={busy || !dirty} onClick={save}>
              {busy ? 'Guardando…' : 'Guardar cambios'}
            </button>

            <div className="mt-1 border-t border-red-100 pt-3">
              <button
                type="button"
                className="flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 font-semibold text-red-600 hover:bg-red-50"
                onClick={() => {
                  setError(null)
                  setConfirmText('')
                  setConfirming('delete')
                }}
              >
                <Trash2 className="size-4" /> Eliminar grupo
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-slate-500">Solo quien creó el grupo puede cambiar su nombre, imagen y fondo.</p>
            {error && <p className="text-red-600">{error}</p>}
            <button
              type="button"
              className="flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 font-semibold text-red-600 hover:bg-red-50"
              onClick={() => {
                setError(null)
                setConfirming('leave')
              }}
            >
              <LogOut className="size-4" /> Salir del grupo
            </button>
          </>
        )}
      </div>
    </Dialog>
  )
}
