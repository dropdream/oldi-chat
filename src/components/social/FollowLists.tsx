'use client'

import { X } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'

import { Avatar } from '@/components/oldi/avatar'
import { createClient } from '@/lib/supabase/client'

type P = { id: string; username: string; display_name: string; avatar_url: string | null }

// Modal simple con la lista de seguidores o seguidos de un usuario.
export function FollowLists({ userId, kind, onClose }: { userId: string; kind: 'followers' | 'following'; onClose: () => void }) {
  const supabase = useMemo(() => createClient(), [])
  const [people, setPeople] = useState<P[] | null>(null)

  useEffect(() => {
    const cols = 'id, username, display_name, avatar_url'
    const q =
      kind === 'followers'
        ? supabase.from('follows').select(`p:profiles!follows_follower_id_fkey(${cols})`).eq('followee_id', userId)
        : supabase.from('follows').select(`p:profiles!follows_followee_id_fkey(${cols})`).eq('follower_id', userId)
    q.order('created_at', { ascending: false }).then(({ data }) =>
      setPeople(((data ?? []) as unknown as { p: P | null }[]).flatMap((r) => (r.p ? [r.p] : []))),
    )
  }, [supabase, userId, kind])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const title = kind === 'followers' ? 'Seguidores' : 'Siguiendo'
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-[rgba(10,30,70,0.35)] backdrop-blur-[6px] md:items-center md:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[80dvh] w-full flex-col overflow-hidden rounded-t-[20px] bg-white text-[#0A2A5E] shadow-[0_24px_60px_rgba(10,61,145,0.25)] md:w-[min(420px,100vw-32px)] md:rounded-[18px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between bg-gradient-to-r from-[#0A3D91] via-[#0B5FFF] to-[#38BDF8] px-4 py-2.5 text-sm font-semibold text-white">
          {title}
          <button onClick={onClose} aria-label="Cerrar" className="-mr-2 flex size-11 items-center justify-center rounded-lg hover:bg-white/15">
            <X className="size-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {people === null ? (
            <p className="p-2 text-sm text-slate-500">Cargando…</p>
          ) : people.length === 0 ? (
            <p className="p-2 text-sm text-slate-500">{kind === 'followers' ? 'Aún no tiene seguidores.' : 'Aún no sigue a nadie.'}</p>
          ) : (
            people.map((p) => (
              <Link key={p.id} href={`/app/u/${p.username}`} onClick={onClose} className="flex min-h-11 items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-[#EAF3FF]">
                <Avatar url={p.avatar_url} name={p.display_name} seed={p.username} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{p.display_name}</span>
                  <span className="block truncate text-xs text-slate-500">@{p.username}</span>
                </span>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
