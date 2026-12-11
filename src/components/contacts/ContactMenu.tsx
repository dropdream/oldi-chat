'use client'

import { Ban, MoreHorizontal, Pencil, Star, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useShell } from '@/components/oldi/shell-context'
import type { Profile } from '@/components/oldi/types'
import { NICKNAME_MAX, blockUser, removeContact, setFavorite, setNickname, unblockUser, useContactMeta } from './contact-meta'

type Person = Pick<Profile, 'id' | 'username' | 'display_name'>

// Confirmación en portal: centrada en escritorio, hoja inferior en móvil; botones de 44 px.
export function ConfirmDialog({
  title, body, confirmLabel, danger, busy, error, onConfirm, onClose,
}: {
  title: string
  body: string
  confirmLabel: string
  danger?: boolean
  busy?: boolean
  error?: string | null
  onConfirm: () => void
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-[rgba(10,30,70,0.35)] backdrop-blur-[6px] md:items-center md:p-4" onClick={onClose}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="w-full rounded-t-[20px] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-[#0A2A5E] shadow-[0_24px_60px_rgba(10,61,145,0.25)] md:w-[min(420px,100vw-32px)] md:rounded-[18px] md:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-extrabold text-[#0A3D91]">{title}</h2>
        <p className="mt-2 text-sm text-slate-600">{body}</p>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <div className="mt-4 flex gap-2">
          <button
            autoFocus
            disabled={busy}
            onClick={onConfirm}
            className={`h-11 min-w-11 flex-1 rounded-xl px-4 text-sm font-bold text-white disabled:opacity-60 ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-[#0B5FFF] hover:bg-[#0A3D91]'}`}
          >
            {busy ? 'Un momento…' : confirmLabel}
          </button>
          <button onClick={onClose} className="h-11 min-w-11 flex-1 rounded-xl border border-[#0A3D91]/20 bg-white px-4 text-sm font-bold text-[#0A3D91] hover:bg-[#EAF3FF]">
            Cancelar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

// Diálogo simple para poner/editar el sobrenombre (privado: solo lo ves tú).
function NicknameDialog({ person, current, meId, onClose }: { person: Person; current: string; meId: string; onClose: () => void }) {
  const [value, setValue] = useState(current)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async (next: string | null) => {
    setBusy(true)
    setError(null)
    const err = await setNickname(meId, person.id, next)
    setBusy(false)
    if (err) return setError(err)
    onClose()
  }
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-[rgba(10,30,70,0.35)] backdrop-blur-[6px] md:items-center md:p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label="Sobrenombre"
        onSubmit={(e) => {
          e.preventDefault()
          void save(value.trim() || null)
        }}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        className="w-full rounded-t-[20px] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-[#0A2A5E] shadow-[0_24px_60px_rgba(10,61,145,0.25)] md:w-[min(420px,100vw-32px)] md:rounded-[18px] md:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-extrabold text-[#0A3D91]">{current ? 'Editar sobrenombre' : 'Poner sobrenombre'}</h2>
        <p className="mt-1 text-sm text-slate-600">
          Así verás a {person.display_name} (@{person.username}). Es privado: nadie más lo ve.
        </p>
        <input
          autoFocus
          maxLength={NICKNAME_MAX}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={person.display_name}
          aria-label="Sobrenombre"
          className="mt-3 h-11 w-full rounded-xl border border-[#0A3D91]/25 px-3 text-sm outline-none focus:border-[#0B5FFF] focus:ring-2 focus:ring-[#0B5FFF]/25"
        />
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button disabled={busy} className="h-11 min-w-11 flex-1 rounded-xl bg-[#0B5FFF] px-4 text-sm font-bold text-white hover:bg-[#0A3D91] disabled:opacity-60">
            Guardar
          </button>
          {current && (
            <button type="button" disabled={busy} onClick={() => void save(null)} className="h-11 min-w-11 rounded-xl border border-[#0A3D91]/25 bg-white px-4 text-sm font-bold text-[#0A3D91] hover:bg-[#EAF3FF]">
              Quitar
            </button>
          )}
          <button type="button" onClick={onClose} className="h-11 min-w-11 rounded-xl border border-[#0A3D91]/25 bg-white px-4 text-sm font-bold text-[#0A3D91] hover:bg-[#EAF3FF]">
            Cancelar
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}

type Pending = 'remove' | 'block' | 'nickname' | null

// Botón "⋯" (visible al hover/foco en escritorio, siempre en móvil) + menú contextual (clic derecho) por contacto.
export function ContactMenu({ person, variant = 'row' }: { person: Person; variant?: 'row' | 'header' }) {
  const { me, contacts, refreshContacts } = useShell()
  const meta = useContactMeta()
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const [pending, setPending] = useState<Pending>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isContact = contacts.some((c) => c.id === person.id)
  const isFav = meta.favorites.has(person.id)
  const isBlocked = meta.blocked.has(person.id)
  const nickname = meta.nicknames.get(person.id) ?? ''

  const closeMenu = useCallback(() => setPos(null), [])

  const openAt = useCallback((x: number, y: number) => {
    const w = 240
    const h = 260
    setPos({ x: Math.max(8, Math.min(x, window.innerWidth - w - 8)), y: Math.max(8, Math.min(y, window.innerHeight - h - 8)) })
  }, [])

  // Clic derecho sobre la fila.
  useEffect(() => {
    const row = btnRef.current?.closest('[data-contact-row]')
    if (!row) return
    const h = (e: Event) => {
      e.preventDefault()
      const m = e as MouseEvent
      openAt(m.clientX, m.clientY)
    }
    row.addEventListener('contextmenu', h)
    return () => row.removeEventListener('contextmenu', h)
  }, [openAt])

  useEffect(() => {
    if (!pos) return
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !btnRef.current?.contains(e.target as Node)) closeMenu()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMenu()
        btnRef.current?.focus()
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
        const i = items.indexOf(document.activeElement as HTMLElement)
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', closeMenu, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', closeMenu, true)
    }
  }, [pos, closeMenu])

  const run = async (fn: () => Promise<string | null>, done?: () => void) => {
    setBusy(true)
    setError(null)
    const err = await fn()
    await refreshContacts()
    setBusy(false)
    if (err) return setError(err)
    setPending(null)
    done?.()
  }

  const toggleFav = () => {
    closeMenu()
    void run(() => setFavorite(me.id, person.id, !isFav))
  }

  const item = 'flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-semibold hover:bg-[#EAF3FF] focus-visible:bg-[#EAF3FF] focus-visible:outline-none'

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={`Opciones de ${person.display_name}`}
        aria-haspopup="menu"
        aria-expanded={!!pos}
        onClick={(e) => {
          e.stopPropagation()
          const r = e.currentTarget.getBoundingClientRect()
          pos ? closeMenu() : openAt(r.right - 240, r.bottom + 4)
        }}
        className={
          variant === 'header'
            ? 'flex size-11 items-center justify-center rounded-lg text-white hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none'
            : 'flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-white focus-visible:ring-2 focus-visible:ring-[#0B5FFF] focus-visible:outline-none md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 md:data-[open=true]:opacity-100'
        }
        data-open={!!pos}
      >
        <MoreHorizontal className="size-4" />
      </button>

      {pos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Acciones para ${person.display_name}`}
            style={{ left: pos.x, top: pos.y }}
            className="fixed z-[105] w-60 rounded-xl border border-[#0A3D91]/15 bg-white p-1.5 text-[#0A2A5E] shadow-[0_12px_32px_rgba(10,61,145,0.22)]"
          >
            {!isBlocked && isContact && (
              <button role="menuitem" className={item} onClick={toggleFav}>
                <Star className={`size-4 ${isFav ? 'fill-amber-400 text-amber-500' : ''}`} />
                {isFav ? 'Quitar de mejores amigos' : 'Añadir a mejores amigos'}
              </button>
            )}
            {isContact && (
              <button role="menuitem" className={item} onClick={() => { closeMenu(); setPending('nickname') }}>
                <Pencil className="size-4" /> {nickname ? 'Editar sobrenombre' : 'Poner sobrenombre'}
              </button>
            )}
            {isContact && nickname && (
              <button role="menuitem" className={item} onClick={() => { closeMenu(); void run(() => setNickname(me.id, person.id, null)) }}>
                <Pencil className="size-4" /> Quitar sobrenombre
              </button>
            )}
            {isContact && (
              <button role="menuitem" className={item} onClick={() => { closeMenu(); setPending('remove') }}>
                <Trash2 className="size-4" /> Eliminar contacto
              </button>
            )}
            {isBlocked ? (
              <button role="menuitem" className={item} onClick={() => { closeMenu(); void run(() => unblockUser(person.id)) }}>
                <Ban className="size-4" /> Desbloquear
              </button>
            ) : (
              <button role="menuitem" className={`${item} text-red-700`} onClick={() => { closeMenu(); setPending('block') }}>
                <Ban className="size-4" /> Bloquear
              </button>
            )}
          </div>,
          document.body,
        )}

      {pending === 'nickname' && <NicknameDialog person={person} current={nickname} meId={me.id} onClose={() => setPending(null)} />}
      {pending === 'remove' && (
        <ConfirmDialog
          title="Eliminar contacto"
          body={`${person.display_name} dejará de ser tu contacto (y tú el suyo). No se borra la conversación ni se bloquea a la persona; para volver a escribirse habrá que enviar una nueva solicitud de amistad.`}
          confirmLabel="Eliminar"
          danger
          busy={busy}
          error={error}
          onConfirm={() => run(() => removeContact(me.id, person.id))}
          onClose={() => setPending(null)}
        />
      )}
      {pending === 'block' && (
        <ConfirmDialog
          title={`Bloquear a @${person.username}`}
          body="No podrán enviarse mensajes ni zumbidos, se eliminarán como contactos mutuamente y no se verán en Personas cerca ni en el muro. No recibirá ningún aviso. Puedes desbloquear cuando quieras desde tu perfil."
          confirmLabel="Bloquear"
          danger
          busy={busy}
          error={error}
          onConfirm={() => run(() => blockUser(person.id))}
          onClose={() => setPending(null)}
        />
      )}
    </>
  )
}
