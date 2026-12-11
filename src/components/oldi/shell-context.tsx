'use client'

import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import { createClient } from '@/lib/supabase/client'
import { getNickname } from '@/components/contacts/contact-meta'
import { GlobalNotifier, pushNotice } from '@/components/notify/GlobalNotifier'
import { effectiveStatus, usePresence } from './presence'
import { fetchContacts, fetchConversations } from './shell-data'
import type { ConversationSummary, Profile, StatusMode } from './types'

type ShellState = {
  me: Profile
  setMe: (p: Profile) => void
  contacts: Profile[]
  conversations: ConversationSummary[]
  conversationsLoaded: boolean
  unread: Set<string>
  markRead: (conversationId: string) => void
  refreshContacts: () => Promise<void>
  refreshConversations: () => Promise<void>
  openDirect: (otherId: string) => Promise<void>
  /** Grupos eliminados mientras la sesión estaba abierta (para avisar «Este grupo fue eliminado»). */
  deletedIds: Set<string>
  /** Quita una conversación de la lista local (salir o eliminar un grupo). */
  removeConversation: (id: string, deleted?: boolean) => void
  /** Cambia el modo de estado (automático, Ocupado o Aparecer desconectado); se mantiene hasta cambiarlo. */
  setStatusMode: (mode: StatusMode) => Promise<void>
}

const ShellContext = createContext<ShellState | null>(null)

export function useShell() {
  const ctx = useContext(ShellContext)
  if (!ctx) throw new Error('useShell fuera de ShellProvider')
  return ctx
}

export function ShellProvider({
  initialMe,
  initialContacts,
  initialConversations,
  children,
}: {
  initialMe: Profile
  initialContacts?: Profile[]
  initialConversations?: ConversationSummary[]
  children: React.ReactNode
}) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [me, setMe] = useState(initialMe)
  const [contacts, setContacts] = useState<Profile[]>(initialContacts ?? [])
  const [conversations, setConversations] = useState<ConversationSummary[]>(initialConversations ?? [])
  const [conversationsLoaded, setConversationsLoaded] = useState(!!initialConversations)
  const [unread, setUnread] = useState<Set<string>>(new Set())
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set())

  const removeConversation = useCallback((id: string, deleted = false) => {
    setConversations((cur) => cur.filter((c) => c.id !== id))
    if (deleted) setDeletedIds((cur) => new Set(cur).add(id))
  }, [])

  const refreshContacts = useCallback(async () => {
    setContacts(await fetchContacts(supabase, me.id))
  }, [supabase, me.id])

  const refreshConversations = useCallback(async () => {
    setConversations(await fetchConversations(supabase, me.id))
    setConversationsLoaded(true)
  }, [supabase, me.id])

  // Último estado conocido de contactos e interlocutores (para detectar inicios de sesión).
  const statusById = useRef(new Map<string, Profile['status']>())
  useEffect(() => {
    contacts.forEach((c) => statusById.current.set(c.id, c.status))
    conversations.forEach((cv) => cv.members.forEach((m) => m.id !== me.id && statusById.current.set(m.id, m.status)))
  }, [contacts, conversations, me.id])

  const lastToast = useRef(0)
  const signIn = useCallback((p: Profile) => {
    const now = Date.now()
    if (now - lastToast.current < 10_000) return
    lastToast.current = now
    pushNotice({ sender: { ...p, status: 'online' }, title: getNickname(p.id) ?? p.display_name, text: 'acaba de iniciar sesión', directUserId: p.id })
  }, [])

  // Con datos del servidor no hace falta pedirlos de nuevo al montar.
  const hasInitial = useRef(!!initialConversations)
  useEffect(() => {
    if (hasInitial.current) {
      hasInitial.current = false
      return
    }
    refreshContacts()
    refreshConversations()
  }, [refreshContacts, refreshConversations])

  // Tiempo real: estados de perfiles, nuevas membresías y mensajes (para orden y no leídos).
  useEffect(() => {
    let cancelled = false
    let channel: ReturnType<typeof supabase.channel> | null = null
    // Realtime debe llevar el JWT del usuario para que RLS deje pasar los cambios.
    supabase.realtime.setAuth().then(() => {
      if (cancelled) return
      channel = supabase
      .channel(`shell:${me.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (payload) => {
        const p = payload.new as Profile
        if (p.id === me.id) setMe((cur) => ({ ...cur, ...p }))
        // Toast «X acaba de iniciar sesión» cuando un contacto pasa de desconectado a disponible.
        const prev = statusById.current.get(p.id)
        if (p.id !== me.id && prev === 'offline' && p.status === 'online') signIn(p)
        if (statusById.current.has(p.id)) statusById.current.set(p.id, p.status)
        setContacts((cur) => cur.map((c) => (c.id === p.id ? { ...c, ...p } : c)))
        setConversations((cur) =>
          cur.map((conv) => ({ ...conv, members: conv.members.map((m) => (m.id === p.id ? { ...m, ...p } : m)) })),
        )
      })
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'conversation_members', filter: `user_id=eq.${me.id}` },
        () => refreshConversations(),
      )
      // Cambios de nombre, imagen o banner de un grupo (RLS: solo llegan los de mis conversaciones).
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversations' }, (payload) => {
        const c = payload.new as Partial<ConversationSummary> & { id: string }
        setConversations((cur) =>
          cur.map((cv) =>
            cv.id === c.id
              ? { ...cv, name: c.name ?? null, avatar_url: c.avatar_url, banner_url: c.banner_url, banner_color: c.banner_color }
              : cv,
          ),
        )
      })
      // Grupo eliminado: el DELETE solo trae el id; si es mío, desaparece de la lista.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'conversations' }, (payload) => {
        const id = (payload.old as { id?: string }).id
        if (!id) return
        setConversations((cur) => {
          if (!cur.some((c) => c.id === id)) return cur
          setDeletedIds((d) => new Set(d).add(id))
          return cur.filter((c) => c.id !== id)
        })
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const m = payload.new as { conversation_id: string; sender_id: string | null; created_at: string }
        setConversations((cur) => {
          if (!cur.some((c) => c.id === m.conversation_id)) {
            refreshConversations()
            return cur
          }
          return cur
            .map((c) => (c.id === m.conversation_id ? { ...c, last_message_at: m.created_at } : c))
            .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
        })
        if (m.sender_id !== me.id) {
          const open = new URLSearchParams(window.location.search).get('c')
          if (open !== m.conversation_id || window.location.pathname !== '/app') {
            setUnread((cur) => new Set(cur).add(m.conversation_id))
          }
        }
      })
      .subscribe()
    })
    return () => {
      cancelled = true
      if (channel) supabase.removeChannel(channel)
    }
  }, [supabase, me.id, refreshConversations, signIn])

  // Presencia: me, contactos y miembros se entregan con el estado efectivo (Disponible/Ausente automáticos).
  const { presence, effective } = usePresence(supabase, me)
  const [now, setNow] = useState(0)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])
  const live = useCallback((p: Profile): Profile => {
    const status = p.id === me.id ? effective : effectiveStatus(p, presence, now)
    return status === p.status ? p : { ...p, status }
  }, [me.id, effective, presence, now])
  const meView = useMemo(() => live(me), [live, me])
  const contactsView = useMemo(() => contacts.map(live), [contacts, live])
  const conversationsView = useMemo(
    () => conversations.map((c) => ({ ...c, members: c.members.map(live) })),
    [conversations, live],
  )

  const setStatusMode = useCallback(async (mode: StatusMode) => {
    setMe((cur) => ({ ...cur, status_mode: mode }))
    await supabase.from('profiles').update({ status_mode: mode }).eq('id', me.id)
  }, [supabase, me.id])

  const markRead = useCallback((id: string) => {
    setUnread((cur) => {
      if (!cur.has(id)) return cur
      const next = new Set(cur)
      next.delete(id)
      return next
    })
  }, [])

  const openDirect = useCallback(
    async (otherId: string) => {
      const { data, error } = await supabase.rpc('get_or_create_direct', { other: otherId })
      if (error || !data) return
      await refreshConversations()
      router.push(`/app?c=${data}`)
    },
    [supabase, router, refreshConversations],
  )

  return (
    <ShellContext.Provider
      value={{
        me: meView, setMe, contacts: contactsView, conversations: conversationsView, conversationsLoaded, unread, markRead,
        refreshContacts, refreshConversations, openDirect, deletedIds, removeConversation, setStatusMode,
      }}
    >
      {children}
      <GlobalNotifier />
    </ShellContext.Provider>
  )
}
