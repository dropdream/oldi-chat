import type { SupabaseClient } from '@supabase/supabase-js'

import { PROFILE_COLUMNS, type ConversationSummary, type Profile } from './types'

// Consultas del shell, compartidas por el servidor (carga inicial) y el cliente (refrescos).
type ConvRow = {
  conversation: {
    id: string
    type: 'direct' | 'group'
    name: string | null
    place_id: string | null
    last_message_at: string
    avatar_url: string | null
    banner_url: string | null
    banner_color: string | null
    created_by: string | null
    conversation_members: { profile: Profile | null }[]
  } | null
}

export async function fetchContacts(supabase: SupabaseClient, userId: string): Promise<Profile[]> {
  const { data } = await supabase
    .from('contacts')
    .select(`contact:profiles!contacts_contact_id_fkey(${PROFILE_COLUMNS})`)
    .eq('user_id', userId)
  return ((data ?? []) as unknown as { contact: Profile | null }[]).flatMap((r) => (r.contact ? [r.contact] : []))
}

export async function fetchConversations(supabase: SupabaseClient, userId: string): Promise<ConversationSummary[]> {
  const { data } = await supabase
    .from('conversation_members')
    .select(
      `conversation:conversations(id, type, name, place_id, last_message_at, avatar_url, banner_url, banner_color, created_by, conversation_members(profile:profiles(${PROFILE_COLUMNS})))`,
    )
    .eq('user_id', userId)
  return ((data ?? []) as unknown as ConvRow[])
    .flatMap((r) => (r.conversation ? [r.conversation] : []))
    .map((c) => ({
      id: c.id,
      type: c.type,
      name: c.name,
      place_id: c.place_id,
      last_message_at: c.last_message_at,
      avatar_url: c.avatar_url,
      banner_url: c.banner_url,
      banner_color: c.banner_color,
      created_by: c.created_by,
      members: c.conversation_members.flatMap((m) => (m.profile ? [m.profile] : [])),
    }))
    .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
}
