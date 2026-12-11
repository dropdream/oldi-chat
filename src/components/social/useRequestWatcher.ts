'use client'

import { useEffect, useMemo } from 'react'

import { useShell } from '@/components/oldi/shell-context'
import { createClient } from '@/lib/supabase/client'
import { reloadContactMeta, getNickname } from '@/components/contacts/contact-meta'
import { reloadRequests, respondRequest, type ReqProfile } from './requests'

type Row = { id: string; from_id: string; to_id: string; status: string }

// Escucha contact_requests en tiempo real: refresca el estado y avisa ("X quiere agregarte" / "X aceptó tu solicitud").
export function useRequestWatcher() {
  const { me, refreshContacts } = useShell()
  const supabase = useMemo(() => createClient(), [])

  useEffect(() => {
    let cancelled = false
    let channel: ReturnType<typeof supabase.channel> | null = null
    const notify = (sender: ReqProfile, title: string, text: string, actions?: { label: string; run: () => void; primary?: boolean }[]) =>
      window.dispatchEvent(new CustomEvent('oldi:notice', { detail: { sender, title, text, actions } }))
    const profile = async (id: string) =>
      ((await supabase.from('profiles').select('id, username, display_name, avatar_url, status').eq('id', id).maybeSingle()).data as ReqProfile | null) ?? null

    void reloadRequests(me.id)
    supabase.realtime.setAuth().then(() => {
      if (cancelled) return
      channel = supabase
        .channel(`requests:${me.id}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'contact_requests' }, async (p) => {
          const r = p.new as Row
          if (r.to_id !== me.id || r.status !== 'pending') return
          await reloadRequests(me.id)
          const from = await profile(r.from_id)
          if (!from || cancelled) return
          notify(from, getNickname(from.id) ?? from.display_name, 'quiere agregarte como contacto', [
            { label: 'Aceptar', primary: true, run: () => void respondRequest(me.id, r.id, true).then(() => refreshContacts()) },
            { label: 'Rechazar', run: () => void respondRequest(me.id, r.id, false) },
          ])
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'contact_requests' }, async (p) => {
          const r = p.new as Row
          if (r.from_id !== me.id && r.to_id !== me.id) return
          await reloadRequests(me.id)
          if (r.status !== 'accepted') return
          await refreshContacts()
          void reloadContactMeta()
          if (r.from_id === me.id) {
            const to = await profile(r.to_id)
            if (to && !cancelled) notify(to, to.display_name, 'aceptó tu solicitud de amistad')
          }
        })
        .subscribe()
    })
    return () => {
      cancelled = true
      if (channel) supabase.removeChannel(channel)
    }
  }, [supabase, me.id, refreshContacts])
}
