'use client'

import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

import { createClient } from '@/lib/supabase/client'
import { PROFILE_COLUMNS, type ConversationSummary, type Profile } from './types'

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

type ConvRow = {
  conversation: {
    id: string
    type: 'direct' | 'group'
    name: string | null
    place_id: string | null
    last_message_at: string
    conversation_members: { profile: Profile | null }[]
  } | null
}

export function ShellProvider({ initialMe, children }: { initialMe: Profile; children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [me, setMe] = useState(initialMe)
  const [contacts, setContacts] = useState<Profile[]>([])
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [conversationsLoaded, setConversationsLoaded] = useState(false)
  const [unread, setUnread] = useState<Set<string>>(new Set())

  const refreshContacts = useCallback(async () => {
    const { data } = await supabase
      .from('contacts')
      .select(`contact:profiles!contacts_contact_id_fkey(${PROFILE_COLUMNS})`)
      .eq('user_id', me.id)
    setContacts(((data ?? []) as unknown as { contact: Profile | null }[]).flatMap((r) => (r.contact ? [r.contact] : [])))
  }, [supabase, me.id])

  const refreshConversations = useCallback(async () => {
    const { data } = await supabase
      .from('conversation_members')
      .select(
        `conversation:conversations(id, type, name, place_id, last_message_at, conversation_members(profile:profiles(${PROFILE_COLUMNS})))`,
      )
      .eq('user_id', me.id)
    const list = ((data ?? []) as unknown as ConvRow[])
      .flatMap((r) => (r.conversation ? [r.conversation] : []))
      .map((c) => ({
        id: c.id,
        type: c.type,
        name: c.name,
        place_id: c.place_id,
        last_message_at: c.last_message_at,
        members: c.conversation_members.flatMap((m) => (m.profile ? [m.profile] : [])),
      }))
      .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
    setConversations(list)
    setConversationsLoaded(true)
  }, [supabase, me.id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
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
