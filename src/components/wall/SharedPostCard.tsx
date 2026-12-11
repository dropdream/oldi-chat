'use client'

import Link from 'next/link'

import { useNicknameByUsername } from '@/components/contacts/nickname-by-username'
import { cn } from '@/lib/utils'
import { PostBody } from './wall-utils'

export type SharedPost = { post_id: string; author_username?: string; author_name?: string; body?: string }

// Tarjeta de una publicación compartida en el chat (snapshot guardado en el attachment).
export function SharedPostCard({ shared, body, mine }: { shared: SharedPost; body: string; mine: boolean }) {
  const nickOf = useNicknameByUsername()
  const nick = nickOf(shared.author_username)
  return (
    <div className="max-w-full">
      {body && body !== 'Compartió una publicación' && (
        <div className={cn('mb-1 rounded-2xl px-3.5 py-2 text-sm break-words shadow-sm', mine ? 'bg-aero-blue text-white' : 'border border-white bg-white')}>{body}</div>
      )}
      <div className="rounded-2xl border border-sky-100 bg-white p-3 text-left shadow-sm">
        <p className="mb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Publicación compartida</p>
        <Link href={`/app/u/${shared.author_username ?? ''}`} className="text-sm font-semibold text-slate-900 hover:underline">
          {nick ?? shared.author_name ?? 'Usuario'}{' '}
          <span className="font-normal text-slate-500">{nick && shared.author_name ? `${shared.author_name} ` : ''}@{shared.author_username}</span>
        </Link>
        {shared.body && <PostBody body={shared.body} />}
      </div>
    </div>
  )
}
