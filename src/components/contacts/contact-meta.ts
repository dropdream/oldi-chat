'use client'

import { useCallback, useEffect, useSyncExternalStore } from 'react'

import { createClient } from '@/lib/supabase/client'

// Estado ligero (mejores amigos y bloqueados por mí) compartido por la lista de contactos, el chat y el perfil.
export type BlockedProfile = { id: string; username: string; display_name: string; avatar_url: string | null }
export type ContactMeta = {
  favorites: ReadonlySet<string>
  nicknames: ReadonlyMap<string, string>
  blocked: ReadonlySet<string>
  blockedProfiles: BlockedProfile[]
  loaded: boolean
}

const EMPTY: ContactMeta = { favorites: new Set(), nicknames: new Map(), blocked: new Set(), blockedProfiles: [], loaded: false }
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
      supabase.from('contacts').select('contact_id, favorite, nickname'),
      supabase.from('blocks').select('blocked_id, profile:profiles!blocks_blocked_id_fkey(id, username, display_name, avatar_url)'),
    ])
    const rows = (blk ?? []) as unknown as { blocked_id: string; profile: BlockedProfile | null }[]
    set({
      favorites: new Set(
        ((fav ?? []) as { contact_id: string; favorite: boolean }[]).filter((r) => r.favorite).map((r) => r.contact_id),
      ),
      nicknames: new Map(
        ((fav ?? []) as { contact_id: string; nickname: string | null }[]).flatMap((r) => (r.nickname ? [[r.contact_id, r.nickname] as [string, string]] : [])),
      ),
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

// ── Sobrenombres (privados): un único helper para mostrar el nombre con que YO veo a un contacto ──
export const NICKNAME_MAX = 40

/** Nombre a mostrar: sobrenombre si lo hay; si no, el nombre visible. Para código fuera de React (avisos, handlers). */
export function getNickname(userId: string | null | undefined): string | undefined {
  return userId ? state.nicknames.get(userId) : undefined
}

/** `nameOf(userId, fallback)` actualizado en vivo cuando cambian los sobrenombres. */
export function useDisplayName(): (userId: string | null | undefined, fallback: string) => string {
  const { nicknames } = useContactMeta()
  return useCallback((userId, fallback) => (userId ? nicknames.get(userId) : undefined) ?? fallback, [nicknames])
}

/** Tooltip "Cami · Camila Rojas @camirojas" (solo si hay sobrenombre). */
export function useNameTitle(): (p: { id: string; display_name: string; username: string }) => string | undefined {
  const { nicknames } = useContactMeta()
  return useCallback((p) => (nicknames.has(p.id) ? `${nicknames.get(p.id)} · ${p.display_name} @${p.username}` : undefined), [nicknames])
}

export async function setNickname(meId: string, personId: string, nickname: string | null): Promise<string | null> {
  const clean = nickname?.trim() ? nickname.trim().slice(0, NICKNAME_MAX) : null
  const { error } = await createClient().from('contacts').update({ nickname: clean }).eq('user_id', meId).eq('contact_id', personId)
  await reloadContactMeta()
  return error?.message ?? null
}
