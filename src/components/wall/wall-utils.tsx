import Link from 'next/link'
import type { ReactNode } from 'react'

import { RichText } from '@/components/oldi/rich-text'
import { Mention } from './Mention'

export const MAX_POST = 250

export function graphemeCount(t: string): number {
  return [...new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(t)].length
}

export type WallPost = {
  id: string
  author_id: string
  body: string
  repost_of: string | null
  created_at: string
  author: { id: string; username: string; display_name: string; avatar_url: string | null } | null
}

export const POST_SELECT =
  'id, author_id, body, repost_of, created_at, author:profiles!posts_author_id_fkey(id, username, display_name, avatar_url)'

export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'ahora'
  if (s < 3600) return `${Math.floor(s / 60)} min`
  if (s < 86400) return `${Math.floor(s / 3600)} h`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d`
  return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short' })
}

// Cuerpo con #hashtags y @menciones resaltados en azul.
export function PostBody({ body }: { body: string }): ReactNode {
  const parts = body.split(/(#[\p{L}\p{N}_]{1,40}|@[a-zA-Z0-9_.]{3,24})/gu)
  return (
    <p className="break-words whitespace-pre-wrap text-[15px] leading-snug text-slate-900">
      {parts.map((p, i) => {
        if (p.startsWith('#'))
          return (
            <Link key={i} href={`/app/tag/${encodeURIComponent(p.slice(1).toLowerCase())}`} className="font-medium text-blue-600 hover:underline">
              {p}
            </Link>
          )
        if (p.startsWith('@')) {
          // @usuario (sin punto final): enlace al perfil con sobrenombre; inexistentes quedan como texto.
          const m = /^@([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*)(.*)$/.exec(p)
          return m && m[1].length >= 3 ? (
            <span key={i}>
              <Mention username={m[1]} />
              {m[2]}
            </span>
          ) : (
            p
          )
        }
        return p ? <RichText key={i} body={p} whole={body} inline /> : null
      })}
    </p>
  )
}
