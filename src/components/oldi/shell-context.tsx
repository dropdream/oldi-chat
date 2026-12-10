'use client'

import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import { createClient } from '@/lib/supabase/client'
import { fetchContacts, fetchConversations } from './shell-data'
import type { ConversationSummary, Profile } from './types'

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

  const refreshContacts = useCallback(async () => {
    setContacts(await fetchContacts(supabase, me.id))
  }, [supabase, me.id])

  const refreshConversations = useCallback(async () => {
    setConversations(await fetchConversations(supabase, me.id))
    setConversationsLoaded(true)
  }, [supabase, me.id])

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
  }, [supabase, me.id, refreshConversations])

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
      value={{ me, setMe, contacts, conversations, conversationsLoaded, unread, markRead, refreshContacts, refreshConversations, openDirect }}
    >
      {children}
    </ShellContext.Provider>
  )
}
