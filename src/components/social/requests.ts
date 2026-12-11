'use client'

import { useEffect, useSyncExternalStore } from 'react'

import { createClient } from '@/lib/supabase/client'

// Solicitudes de amistad pendientes (recibidas y enviadas) compartidas por columna de contactos, chat y perfiles.
export type ReqProfile = { id: string; username: string; display_name: string; avatar_url: string | null; status: string }
export type ContactRequest = { id: string; from_id: string; to_id: string; status: string; created_at: string; other: ReqProfile }
export type RequestsState = { incoming: ContactRequest[]; outgoing: ContactRequest[]; loaded: boolean }

const EMPTY: RequestsState = { incoming: [], outgoing: [], loaded: false }
let state: RequestsState = EMPTY
let meId: string | null = null
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function set(next: RequestsState) {
  state = next
  listeners.forEach((l) => l())
}

const COLS = 'id, from_id, to_id, status, created_at'
const PROFILE = 'id, username, display_name, avatar_url, status'

export function reloadRequests(me: string): Promise<void> {
  meId = me
  const supabase = createClient()
  loading = (async () => {
    const { data } = await supabase.from('contact_requests').select(COLS).eq('status', 'pending')
    const rows = (data ?? []) as Omit<ContactRequest, 'other'>[]
    const ids = [...new Set(rows.map((r) => (r.from_id === me ? r.to_id : r.from_id)))]
    const { data: profs } = ids.length ? await supabase.from('profiles').select(PROFILE).in('id', ids) : { data: [] }
    const byId = new Map(((profs ?? []) as ReqProfile[]).map((p) => [p.id, p]))
    const withOther = rows.flatMap((r) => {
      const other = byId.get(r.from_id === me ? r.to_id : r.from_id)
      return other ? [{ ...r, other }] : []
    })
    set({
      incoming: withOther.filter((r) => r.to_id === me),
      outgoing: withOther.filter((r) => r.from_id === me),
      loaded: true,
    })
  })().finally(() => {
    loading = null
  })
  return loading
}

export function useRequests(me: string): RequestsState {
  useEffect(() => {
    if (meId !== me) set(EMPTY)
    if ((!state.loaded || meId !== me) && !loading) void reloadRequests(me)
  }, [me])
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
export async function sendRequest(me: string, to: string): Promise<{ error: string | null; status?: string }> {
  const { data, error } = await createClient().rpc('send_contact_request', { to_user: to })
  await reloadRequests(me)
  return { error: error?.message ?? null, status: (data as { status?: string } | null)?.status }
}

export async function respondRequest(me: string, id: string, accept: boolean): Promise<string | null> {
  const { error } = await createClient().rpc('respond_contact_request', { req: id, accept })
  await reloadRequests(me)
  return error?.message ?? null
}

export async function cancelRequest(me: string, id: string): Promise<string | null> {
  const { error } = await createClient().rpc('cancel_contact_request', { req: id })
  await reloadRequests(me)
  return error?.message ?? null
}
