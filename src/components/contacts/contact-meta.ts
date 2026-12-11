'use client'

import { useEffect, useSyncExternalStore } from 'react'

import { createClient } from '@/lib/supabase/client'

// Estado ligero (mejores amigos y bloqueados por mí) compartido por la lista de contactos, el chat y el perfil.
export type BlockedProfile = { id: string; username: string; display_name: string; avatar_url: string | null }
export type ContactMeta = {
  favorites: ReadonlySet<string>
  blocked: ReadonlySet<string>
  blockedProfiles: BlockedProfile[]
  loaded: boolean
}

const EMPTY: ContactMeta = { favorites: new Set(), blocked: new Set(), blockedProfiles: [], loaded: false }
let state: ContactMeta = EMPTY
const listeners = new Set<() => void>()
let loading: Promise<void> | null = null

function set(next: ContactMeta) {
  state = next
  listeners.forEach((l) => l())
}

export function reloadContactMeta(): Promise<void> {
  const supabase = createClient()
  loading = (async () => {
    const [{ data: fav }, { data: blk }] = await Promise.all([
      supabase.from('contacts').select('contact_id').eq('favorite', true),
      supabase.from('blocks').select('blocked_id, profile:profiles!blocks_blocked_id_fkey(id, username, display_name, avatar_url)'),
    ])
    const rows = (blk ?? []) as unknown as { blocked_id: string; profile: BlockedProfile | null }[]
    set({
      favorites: new Set((fav ?? []).map((r: { contact_id: string }) => r.contact_id)),
      blocked: new Set(rows.map((r) => r.blocked_id)),
      blockedProfiles: rows.flatMap((r) => (r.profile ? [r.profile] : [])),
      loaded: true,
    })
  })().finally(() => {
    loading = null
  })
  return loading
}

export function useContactMeta(): ContactMeta {
  useEffect(() => {
    if (!state.loaded && !loading) void reloadContactMeta()
  }, [])
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
    () => EMPTY,
  )
}

// ── Acciones (devuelven el mensaje de error o null) ──
export async function setFavorite(meId: string, personId: string, favorite: boolean): Promise<string | null> {
  // Solo contactos (la amistad se crea por solicitud aceptada).
  const { error } = await createClient().from('contacts').update({ favorite }).eq('user_id', meId).eq('contact_id', personId)
  await reloadContactMeta()
  return error?.message ?? null
}

export async function removeContact(meId: string, personId: string): Promise<string | null> {
  // Eliminar contacto rompe la amistad en ambas direcciones (ya no pueden escribirse hasta una nueva solicitud).
  void meId
  const { error } = await createClient().rpc('remove_contact', { target: personId })
  await reloadContactMeta()
  return error?.message ?? null
}

export async function blockUser(personId: string): Promise<string | null> {
  const { error } = await createClient().rpc('block_user', { target: personId })
  await reloadContactMeta()
  return error?.message ?? null
}

export async function unblockUser(personId: string): Promise<string | null> {
  const { error } = await createClient().rpc('unblock_user', { target: personId })
  await reloadContactMeta()
  return error?.message ?? null
}
