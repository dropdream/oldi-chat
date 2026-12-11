'use client'

import { MapPin, MessageCircle, Newspaper, NotebookPen, PanelLeftClose, PanelLeftOpen, Plus, Search, User, UserPlus, Users, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ContactMenu } from '@/components/contacts/ContactMenu'
import { getNickname, useContactMeta, useDisplayName, useNameTitle } from '@/components/contacts/contact-meta'
import { NowPlayingLine, trackText } from '@/components/music/NowPlayingLine'
import { getNowPlaying, useNowPlaying, useNowPlayingTick } from '@/components/music/now-playing-store'
import { RequestsList } from '@/components/social/RequestsSection'
import { sendRequest, useRequests } from '@/components/social/requests'

import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { Avatar } from './avatar'
import { BuddyLogo } from './buddy-logo'
import MobileQR from '@/components/pwa/MobileQR'
import { useShell } from './shell-context'
import { MODES, MODE_DOT, MODE_LABEL, STATUS_LABEL, STATUS_TEXT, statusLine, type Mode, type Status } from './status'
import type { ConversationSummary, Profile } from './types'

type Tab = 'chats' | 'groups'

export function groupTitle(c: ConversationSummary, meId: string) {
  if (c.type === 'group') return c.name || 'Grupo'
  const other = c.members.find((m) => m.id !== meId)
  return (other && getNickname(other.id)) ?? other?.display_name ?? 'Conversación'
}

export function MessengerShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [tab, setTab] = useState<Tab>('chats')
  const openConv = searchParams.get('c')
  const [compact, setCompact] = useState(false) // columna de contactos compacta (solo escritorio), persistida
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCompact(localStorage.getItem('oldi:contacts-compact') === '1')
    } catch {
      // sin almacenamiento
    }
  }, [])
  const toggleCompact = useCallback(() => {
    setCompact((cur) => {
      try {
        localStorage.setItem('oldi:contacts-compact', cur ? '0' : '1')
      } catch {
        // ignorar
      }
      return !cur
    })
  }, [])
  // Atajo Ctrl+B / Ctrl+\ (no dentro de campos de texto, donde Ctrl+B puede ser «negrita»).
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || (e.key.toLowerCase() !== 'b' && e.key !== '\\')) return
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      e.preventDefault()
      toggleCompact()
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [toggleCompact])
  const { me: shellMe } = useShell()
  const pendingRequests = useRequests(shellMe.id).incoming.length

  const isPlaces = pathname.startsWith('/app/places')
  const isProfile = pathname.startsWith('/app/profile')
  const isPosts = pathname.startsWith('/app/posts')
  const isWall = pathname.startsWith('/app/wall')
  const isHome = pathname === '/app'
  // Móvil: en /app sin conversación se muestra la lista; en lo demás, el contenido.
  const mobileShowsList = isHome && !openConv
  // Móvil con chat abierto: la conversación ocupa toda la pantalla (sin barra inferior).
  const chatOpen = isHome && !!openConv

  return (
    <div className="aero-sky flex h-dvh w-full overflow-hidden text-aero-text">
      {/* Barra lateral delgada (desktop) */}
      <nav className="hidden w-14 shrink-0 flex-col items-center gap-2 border-r border-white/60 bg-white/50 py-3 backdrop-blur-xl md:flex">
        <span className="mb-2 flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0B5FFF] to-[#38BDF8] shadow-md">
          <BuddyLogo size={28} />
        </span>
        <RailButton label="Chats" active={isHome && tab === 'chats'} href="/app" onClick={() => setTab('chats')} badge={pendingRequests}>
          <MessageCircle className="size-5" />
        </RailButton>
        <RailButton label="Grupos" active={isHome && tab === 'groups'} href="/app" onClick={() => setTab('groups')}>
          <Users className="size-5" />
        </RailButton>
        <RailButton label="Lugares" active={isPlaces} href="/app/places">
          <MapPin className="size-5" />
        </RailButton>
        <RailButton label="Posts" active={isPosts} href="/app/posts">
          <Newspaper className="size-5" />
        </RailButton>
        <RailButton label="Muro" active={isWall} href="/app/wall">
          <NotebookPen className="size-5" />
        </RailButton>
        <div className="flex-1" />
        <RailButton label="Perfil" active={isProfile} href="/app/profile">
          <User className="size-5" />
        </RailButton>
      </nav>

      {/* Columna de contactos */}
      <aside
        className={cn(
          'w-full shrink-0 flex-col overflow-hidden border-r border-white/60 bg-white/55 backdrop-blur-xl md:transition-[width] md:duration-200 motion-reduce:md:transition-none',
          compact ? 'md:w-[72px]' : 'md:w-80',
          mobileShowsList ? 'flex' : 'hidden',
          isPlaces ? 'md:hidden' : 'md:flex',
        )}
      >
        <ContactsColumn tab={tab} setTab={setTab} compact={compact} onToggle={toggleCompact} />
      </aside>

      {/* Área principal */}
      <main className={cn('min-w-0 flex-1 flex-col md:pb-0', chatOpen ? 'pb-0' : 'pb-[calc(3.5rem+env(safe-area-inset-bottom))]', mobileShowsList ? 'hidden md:flex' : 'flex')}>
        {children}
      </main>

      {/* Barra inferior (móvil) */}
      <nav className={cn('fixed inset-x-0 bottom-0 z-40 h-[calc(3.5rem+env(safe-area-inset-bottom))] items-stretch border-t border-white/70 bg-white/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden', chatOpen ? 'hidden' : 'flex')}>
        <MobileTab href="/app" label="Chats" active={isHome}>
          <MessageCircle className="size-5" />
        </MobileTab>
        <MobileTab href="/app/places" label="Lugares" active={isPlaces}>
          <MapPin className="size-5" />
        </MobileTab>
        <MobileTab href="/app/posts" label="Posts" active={isPosts}>
          <Newspaper className="size-5" />
        </MobileTab>
        <MobileTab href="/app/wall" label="Muro" active={isWall}>
          <NotebookPen className="size-5" />
        </MobileTab>
        <MobileTab href="/app/profile" label="Perfil" active={isProfile}>
          <User className="size-5" />
        </MobileTab>
      </nav>
    </div>
  )
}

function RailButton({
  label,
  active,
  href,
  onClick,
  badge,
  children,
}: {
  label: string
  active: boolean
  href: string
  onClick?: () => void
  badge?: number
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        'relative flex size-10 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-white hover:text-aero-blue focus-visible:ring-2 focus-visible:ring-[#0B5FFF] focus-visible:ring-offset-2 focus-visible:outline-none',
        active && 'bg-aero-blue text-white shadow-md hover:bg-aero-blue hover:text-white',
      )}
    >
      {children}
      {!!badge && (
        <span aria-label={`${badge} solicitudes pendientes`} className="absolute -top-1 -right-1 flex min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] leading-4 font-bold text-white">
          {badge}
        </span>
      )}
    </Link>
  )
}

function MobileTab({ href, label, active, children }: { href: string; label: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn('flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] text-slate-500', active && 'text-aero-blue')}
    >
      {children}
      {label}
    </Link>
  )
}

function MeHeader({ onCollapse }: { onCollapse?: () => void }) {
  const { me, setMe, setStatusMode } = useShell()
  const supabase = useMemo(() => createClient(), [])
  const [editing, setEditing] = useState(false)
  const [msg, setMsg] = useState(me.personal_message ?? '')

  const update = async (patch: Partial<Profile>) => {
    setMe({ ...me, ...patch })
    await supabase.from('profiles').update(patch).eq('id', me.id)
  }

  return (
    <div className="flex items-center gap-3 p-4">
      <Link href="/app/profile">
        <Avatar url={me.avatar_url} name={me.display_name} seed={me.username} size={52} status={me.status} />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate font-semibold">{me.display_name}</span>
          <StatusMenu status={me.status} mode={me.status_mode ?? 'auto'} onChange={(m) => void setStatusMode(m)} />
        </div>
        {editing ? (
          <input
            autoFocus
            className="aero-input !px-2 !py-0.5 text-xs"
            value={msg}
            maxLength={140}
            onChange={(e) => setMsg(e.target.value)}
            onBlur={() => {
              setEditing(false)
              update({ personal_message: msg })
            }}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
        ) : (
          <button
            onClick={() => setEditing(true)}
            className="block w-full truncate rounded px-0.5 text-left text-[13px] text-[#475569] italic hover:bg-white/70 focus-visible:ring-2 focus-visible:ring-[#0B5FFF] focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            {me.personal_message || '¿Qué estás pensando?'}
          </button>
        )}
      </div>
      {onCollapse && (
        <button
          type="button"
          onClick={onCollapse}
          title="Contraer contactos (Ctrl+B)"
          aria-label="Contraer contactos"
          className="hidden shrink-0 self-start rounded-lg p-1.5 text-slate-500 hover:bg-white/80 focus-visible:ring-2 focus-visible:ring-[#0B5FFF] focus-visible:outline-none md:block"
        >
          <PanelLeftClose className="size-5" />
        </button>
      )}
    </div>
  )
}

// Selector de estado (estilo WLM): Automático (Disponible/Ausente según la presencia), Ocupado o
// Aparecer desconectado. El botón muestra el estado efectivo actual.
function StatusMenu({ status, mode, onChange }: { status: Status; mode: Mode; onChange: (m: Mode) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Estado: ${mode === 'invisible' ? MODE_LABEL.invisible : STATUS_LABEL[status]}`}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs text-slate-500 hover:bg-white/80"
      >
        <span className={`status-dot status-${status}`} />
        {mode === 'invisible' ? MODE_LABEL.invisible : STATUS_LABEL[status]}
        <span aria-hidden className="text-[10px]">▾</span>
      </button>
      {open && (
        <div role="menu" className="absolute top-full left-0 z-40 mt-1 w-64 overflow-hidden rounded-xl border border-white bg-white/95 py-1 shadow-[0_12px_32px_-8px_rgba(10,61,145,0.3)] backdrop-blur-xl">
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              role="menuitemradio"
              aria-checked={m === mode}
              onClick={() => {
                onChange(m)
                setOpen(false)
              }}
              className={cn('flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-sky-50', m === mode && 'font-semibold text-aero-blue')}
            >
              <span className={`status-dot status-${MODE_DOT[m]}`} />
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function ContactsColumn({ tab, setTab, compact, onToggle }: { tab: Tab; setTab: (t: Tab) => void; compact: boolean; onToggle: () => void }) {
  const { me, contacts, conversations, unread, openDirect } = useShell()
  const searchParams = useSearchParams()
  const openConv = searchParams.get('c')
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [creatingGroup, setCreatingGroup] = useState(false)
  const { nicknames } = useContactMeta()

  // Personas = contactos ∪ interlocutores de chats 1:1.
  const people = useMemo(() => {
    const map = new Map<string, Profile>()
    contacts.forEach((c) => map.set(c.id, c))
    conversations
      .filter((c) => c.type === 'direct')
      .forEach((c) => c.members.forEach((m) => m.id !== me.id && !map.has(m.id) && map.set(m.id, m)))
    const q = query.toLowerCase()
    return [...map.values()]
      .filter((p) => !q || p.display_name.toLowerCase().includes(q) || p.username.toLowerCase().includes(q) || (nicknames.get(p.id) ?? '').toLowerCase().includes(q))
      .sort((a, b) => (nicknames.get(a.id) ?? a.display_name).localeCompare(nicknames.get(b.id) ?? b.display_name))
  }, [contacts, conversations, me.id, query, nicknames])

  const directByPerson = useMemo(() => {
    const map = new Map<string, string>()
    conversations
      .filter((c) => c.type === 'direct')
      .forEach((c) => c.members.forEach((m) => m.id !== me.id && map.set(m.id, c.id)))
    return map
  }, [conversations, me.id])

  // Si ya hay un 1:1 se abre directo (get_or_create_direct falla con bloqueo, y el bloqueador debe poder ver el chat).
  const router = useRouter()
  const openPerson = (id: string) => {
    const conv = directByPerson.get(id)
    if (conv) router.push(`/app?c=${conv}`)
    else void openDirect(id)
  }

  const groups = conversations.filter(
    (c) => c.type === 'group' && (!query || (c.name ?? '').toLowerCase().includes(query.toLowerCase())),
  )
  const { incoming } = useRequests(me.id)
  const incomingCount = incoming.length
  const { favorites, blocked } = useContactMeta()
  const favs = people.filter((p) => favorites.has(p.id) && !blocked.has(p.id))
  const rest = people.filter((p) => !favs.includes(p))
  const online = rest.filter((p) => p.status !== 'offline')
  const offline = rest.filter((p) => p.status === 'offline')

  const nameOf = useDisplayName()
  const titleOf = useNameTitle()
  useNowPlayingTick() // re-renderiza el tooltip del modo compacto cuando cambia lo que suena
  const compactRow = (p: Profile) => {
    const convId = directByPerson.get(p.id)
    return (
      <button
        key={p.id}
        type="button"
        title={`${titleOf(p)}
${statusLine(p.status, p.personal_message)}${getNowPlaying(p.id) ? `
🎵 ${trackText(getNowPlaying(p.id)!)}` : ''}`}
        aria-label={`Abrir chat con ${nameOf(p.id, p.display_name)}`}
        onClick={() => openPerson(p.id)}
        className={cn('relative rounded-xl p-1 hover:bg-white/80 focus-visible:ring-2 focus-visible:ring-[#0B5FFF] focus-visible:outline-none', !!openConv && convId === openConv && 'bg-white shadow-sm', p.status === 'offline' && 'opacity-60')}
      >
        <Avatar url={p.avatar_url} name={p.display_name} seed={p.username} size={40} status={p.status} />
        {unread.has(convId ?? '') && <span aria-label="No leídos" className="absolute top-0.5 right-0.5 size-3 rounded-full border-2 border-white bg-red-500" />}
      </button>
    )
  }
  const sep = (label: string) => <div role="separator" aria-label={label} title={label} className="my-1 h-px w-8 bg-sky-200" />

  const expanded = (
    <>
      <MeHeader onCollapse={onToggle} />
      <div className="flex items-center gap-2 px-4 pb-3">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-slate-400" />
          <input
            className="aero-input !py-1.5 !pl-8 text-sm"
            placeholder="Buscar contactos o grupos"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <button className="aero-btn-ghost aero-btn !p-2 focus-visible:ring-2 focus-visible:ring-[#0B5FFF] focus-visible:ring-offset-2 focus-visible:outline-none" title="Añadir contacto" aria-label="Añadir contacto" onClick={() => setAdding(true)}>
          <UserPlus className="size-4" />
        </button>
        <button className="aero-btn-ghost aero-btn !p-2 focus-visible:ring-2 focus-visible:ring-[#0B5FFF] focus-visible:ring-offset-2 focus-visible:outline-none" title="Nuevo grupo" aria-label="Nuevo grupo" onClick={() => setCreatingGroup(true)}>
          <Plus className="size-4" />
        </button>
      </div>
      <div className="flex gap-1 px-4 pb-2 md:hidden">
        {(['chats', 'groups'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn('rounded-full px-3 py-1 text-xs focus-visible:ring-2 focus-visible:ring-[#0B5FFF] focus-visible:ring-offset-2 focus-visible:outline-none', tab === t ? 'bg-aero-blue text-white' : 'bg-white/70 text-slate-600')}
          >
            {t === 'chats' ? 'Contactos' : 'Grupos'}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {tab === 'chats' && (
          <>
            {incomingCount > 0 && (
              <Section title={`Solicitudes (${incomingCount})`}>
                <RequestsList compact />
              </Section>
            )}
            {favs.length > 0 && (
              <Section title={`⭐ Mejores amigos (${favs.length})`}>
                {favs.map((p) => (
                  <PersonRow
                    key={p.id}
                    p={p}
                    active={!!openConv && directByPerson.get(p.id) === openConv}
                    unread={unread.has(directByPerson.get(p.id) ?? '')}
                    onClick={() => openPerson(p.id)}
                  />
                ))}
              </Section>
            )}
            <Section title={`Disponibles (${online.length})`}>
              {online.map((p) => (
                <PersonRow
                  key={p.id}
                  p={p}
                  active={!!openConv && directByPerson.get(p.id) === openConv}
                  unread={unread.has(directByPerson.get(p.id) ?? '')}
                  onClick={() => openPerson(p.id)}
                />
              ))}
            </Section>
            <Section title={`Desconectados (${offline.length})`}>
              {offline.map((p) => (
                <PersonRow
                  key={p.id}
                  p={p}
                  active={!!openConv && directByPerson.get(p.id) === openConv}
                  unread={unread.has(directByPerson.get(p.id) ?? '')}
                  onClick={() => openPerson(p.id)}
                />
              ))}
            </Section>
          </>
        )}
        <Section title={`Grupos (${groups.length})`}>
          {groups.map((g) => (
            <Link
              key={g.id}
              href={`/app?c=${g.id}`}
              className={cn(
                'flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-white/80 focus-visible:ring-2 focus-visible:ring-[#0B5FFF] focus-visible:ring-offset-2 focus-visible:outline-none',
                openConv === g.id && 'bg-white shadow-sm',
              )}
            >
              <Avatar url={g.avatar_url} name={g.name || 'Grupo'} seed={g.id} size={30} />
              <div className="min-w-0 flex-1">
                <div className={cn('truncate text-sm', unread.has(g.id) && 'font-bold text-aero-blue')}>{g.name}</div>
                <div className="truncate text-xs text-slate-500">{g.members.length} miembros</div>
              </div>
              {unread.has(g.id) && <span className="size-2 rounded-full bg-aero-blue" />}
            </Link>
          ))}
        </Section>
        {people.length === 0 && groups.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-slate-500">
            Aún no tienes contactos. Pulsa <UserPlus className="inline size-4" /> para añadir uno por usuario o correo.
          </p>
        )}
      </div>
      <MobileQR />
      {adding && <AddContactDialog onClose={() => setAdding(false)} />}
      {creatingGroup && <CreateGroupDialog onClose={() => setCreatingGroup(false)} />}
    </>
  )

  if (!compact) return expanded
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col md:hidden">{expanded}</div>
      <div className="hidden min-h-0 flex-1 flex-col items-center gap-1.5 overflow-y-auto py-3 [scrollbar-width:none] md:flex [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={onToggle}
          title="Expandir contactos (Ctrl+B)"
          aria-label="Expandir contactos"
          className="relative rounded-xl p-2 text-slate-600 hover:bg-white/80 focus-visible:ring-2 focus-visible:ring-[#0B5FFF] focus-visible:outline-none"
        >
          <PanelLeftOpen className="size-5" />
          {incomingCount > 0 && <span aria-label="Solicitudes pendientes" className="absolute top-1 right-1 size-2.5 rounded-full bg-red-500" />}
        </button>
        <Link href="/app/profile" title={me.display_name} aria-label="Mi perfil" className="rounded-xl p-1 hover:bg-white/80 focus-visible:ring-2 focus-visible:ring-[#0B5FFF] focus-visible:outline-none">
          <Avatar url={me.avatar_url} name={me.display_name} seed={me.username} size={40} status={me.status} />
        </Link>
        {favs.length > 0 && (
          <>
            {sep('Mejores amigos')}
            {favs.map(compactRow)}
          </>
        )}
        {sep('Contactos')}
        {online.map(compactRow)}
        {offline.map(compactRow)}
        {groups.length > 0 && sep('Grupos')}
        {groups.map((g) => (
          <Link
            key={g.id}
            href={`/app?c=${g.id}`}
            title={`${g.name ?? 'Grupo'} · ${g.members.length} miembros`}
            aria-label={`Abrir grupo ${g.name ?? ''}`}
            className={cn('relative rounded-xl p-1 hover:bg-white/80 focus-visible:ring-2 focus-visible:ring-[#0B5FFF] focus-visible:outline-none', openConv === g.id && 'bg-white shadow-sm')}
          >
            <Avatar url={g.avatar_url} name={g.name || 'Grupo'} seed={g.id} size={40} />
            {unread.has(g.id) && <span aria-label="No leídos" className="absolute top-0.5 right-0.5 size-3 rounded-full border-2 border-white bg-red-500" />}
          </Link>
        ))}
      </div>
    </>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true)
  return (
    <div className="mb-2">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold tracking-wide text-aero-blue-dark uppercase focus-visible:ring-2 focus-visible:ring-[#0B5FFF] focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        <span aria-hidden className={cn('flex size-11 -ml-3 shrink-0 items-center justify-center transition-transform duration-150', open ? 'rotate-90' : '')}>▸</span> {title}
      </button>
      {open && <div className="flex flex-col">{children}</div>}
    </div>
  )
}

function PersonRow({ p, active, unread, onClick }: { p: Profile; active: boolean; unread: boolean; onClick: () => void }) {
  const { favorites, blocked } = useContactMeta()
  const nameOf = useDisplayName()
  const titleOf = useNameTitle()
  const shown = nameOf(p.id, p.display_name)
  const np = useNowPlaying(p.id)
  return (
    <div data-contact-row className="group relative flex items-center">
      <button
        onClick={onClick}
        className={cn('flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-white/80 focus-visible:ring-2 focus-visible:ring-[#0B5FFF] focus-visible:ring-offset-2 focus-visible:outline-none', active && 'bg-white shadow-sm')}
      >
        <Avatar url={p.avatar_url} name={p.display_name} seed={p.username} size={30} status={p.status} />
        <div className={cn('min-w-0 flex-1', p.status === 'offline' && 'opacity-60')}>
          <div title={titleOf(p)} className={cn('truncate text-sm', unread && 'font-bold text-aero-blue')}>
            {favorites.has(p.id) && <span aria-label="Mejor amigo" title="Mejor amigo" className="mr-1">⭐</span>}
            {shown}
            {shown !== p.display_name && <span className="ml-1.5 text-xs font-normal text-slate-500">{p.display_name}</span>}
            {blocked.has(p.id) && <span className="ml-1.5 text-xs font-semibold text-red-600">· bloqueado</span>}
          </div>
          {/* Estado y mensaje personal en su propia línea (antes iban tras el nombre y el truncado los ocultaba). */}
          {np ? (
            <div className="flex min-w-0 items-center gap-1 text-xs leading-4">
              <span className={cn('shrink-0 font-medium', STATUS_TEXT[p.status])}>{STATUS_LABEL[p.status]} ·</span>
              <NowPlayingLine track={np} className="text-slate-600" />
            </div>
          ) : (
            <div title={statusLine(p.status, p.personal_message)} className="truncate text-xs leading-4">
              <span className={cn('font-medium', STATUS_TEXT[p.status])}>{STATUS_LABEL[p.status]}</span>
              {p.personal_message && <span className="text-slate-500 italic"> · {p.personal_message}</span>}
            </div>
          )}
        </div>
        {unread && <span className="size-2 rounded-full bg-aero-blue" />}
      </button>
      <ContactMenu person={p} />
    </div>
  )
}

// Diálogo en portal (fuera de los contenedores con backdrop-filter): centrado en desktop,
// hoja inferior en móvil. Cierra con Esc, atrapa el foco y enfoca el primer campo.
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    const panel = panelRef.current
    const prev = document.activeElement as HTMLElement | null
    const focusables = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>('input, select, textarea, button, [href], [tabindex]:not([tabindex="-1"])') ?? [],
      ).filter((el) => !el.hasAttribute('disabled'))
    ;(panel?.querySelector<HTMLElement>('input, select, textarea') ?? focusables()[0])?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
      if (e.key !== 'Tab') return
      const els = focusables()
      if (!els.length) return
      const first = els[0]
      const last = els[els.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [])

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-[rgba(10,30,70,0.35)] backdrop-blur-[6px] md:items-center md:p-4"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full overflow-hidden rounded-t-[20px] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_24px_60px_rgba(10,61,145,0.25)] md:w-[min(420px,100vw-32px)] md:rounded-[18px] md:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between bg-gradient-to-r from-[#0A3D91] via-[#0B5FFF] to-[#38BDF8] px-4 py-2.5 text-sm font-semibold text-white">
          {title}
          <button onClick={onClose} aria-label="Cerrar" className="-mr-2 flex size-9 items-center justify-center rounded-lg hover:bg-white/15">
            <X className="size-4" />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

function AddContactDialog({ onClose }: { onClose: () => void }) {
  const { me, refreshContacts } = useShell()
  const supabase = useMemo(() => createClient(), [])
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setSent(null)
    const v = value.trim().replace(/^@/, '')
    let id: string | undefined
    if (v.includes('@')) {
      const { data } = await supabase.rpc('find_profile_by_email', { email_input: v })
      id = (data as { id: string }[] | null)?.[0]?.id
    } else {
      const { data } = await supabase.from('profiles').select('id').ilike('username', v).maybeSingle()
      id = data?.id
    }
    if (!id) setError('No encontramos a nadie con ese usuario o correo.')
    else if (id === me.id) setError('Ese eres tú 🙂')
    else {
      const r = await sendRequest(me.id, id)
      if (r.error) setError(r.error)
      else {
        await refreshContacts()
        setSent(r.status === 'accepted' ? 'Ya tenía una solicitud tuya: ¡ahora son contactos!' : 'Solicitud enviada. Podrán escribirse cuando la acepte.')
      }
    }
    setBusy(false)
  }

  return (
    <Dialog title="Enviar solicitud de amistad" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3 text-sm">
        <label className="grid gap-1">
          <span className="text-slate-600">Usuario o correo electrónico</span>
          <input autoFocus className="aero-input" value={value} onChange={(e) => setValue(e.target.value)} placeholder="nubecita_92 o amigo@correo.com" required />
        </label>
        {error && <p className="text-red-600">{error}</p>}
        {sent && <p role="status" className="font-semibold text-[#0A3D91]">{sent}</p>}
        <button className="aero-btn" disabled={busy}>
          {busy ? 'Enviando…' : 'Enviar solicitud'}
        </button>
      </form>
    </Dialog>
  )
}

export function MemberPicker({
  people,
  selected,
  setSelected,
}: {
  people: Profile[]
  selected: Set<string>
  setSelected: (s: Set<string>) => void
}) {
  const nameOf = useDisplayName()
  if (people.length === 0) return <p className="text-slate-500">No hay contactos disponibles para añadir.</p>
  return (
    <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white/70">
      {people.map((p) => (
        <label key={p.id} className="flex cursor-pointer items-center gap-2 px-3 py-1.5 hover:bg-sky-50">
          <input
            type="checkbox"
            checked={selected.has(p.id)}
            onChange={(e) => {
              const next = new Set(selected)
              if (e.target.checked) next.add(p.id)
              else next.delete(p.id)
              setSelected(next)
            }}
          />
          <Avatar url={p.avatar_url} name={p.display_name} seed={p.username} size={22} status={p.status} />
          <span className="truncate">{nameOf(p.id, p.display_name)}</span>
        </label>
      ))}
    </div>
  )
}

function CreateGroupDialog({ onClose }: { onClose: () => void }) {
  const { me, contacts, refreshConversations } = useShell()
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [name, setName] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const { data, error } = await supabase.rpc('create_group', { group_name: name.trim(), member_ids: [...selected] })
    if (error || !data) {
      setError(error?.message ?? 'No se pudo crear el grupo')
      setBusy(false)
      return
    }
    await supabase
      .from('messages')
      .insert({ conversation_id: data, sender_id: me.id, kind: 'system', body: `${me.display_name} creó el grupo «${name.trim()}»` })
    await refreshConversations()
    router.push(`/app?c=${data}`)
    onClose()
  }

  return (
    <Dialog title="Nuevo grupo" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3 text-sm">
        <label className="grid gap-1">
          <span className="text-slate-600">Nombre del grupo</span>
          <input autoFocus className="aero-input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
        </label>
        <span className="text-slate-600">Miembros</span>
        <MemberPicker people={contacts} selected={selected} setSelected={setSelected} />
        {error && <p className="text-red-600">{error}</p>}
        <button className="aero-btn" disabled={busy || !name.trim()}>
          {busy ? 'Creando…' : 'Crear grupo'}
        </button>
      </form>
    </Dialog>
  )
}
