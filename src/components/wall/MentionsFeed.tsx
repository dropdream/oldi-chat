'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { useContactMeta, useDisplayName } from '@/components/contacts/contact-meta'
import { Avatar } from '@/components/oldi/avatar'
import { markMentionsSeen } from '@/components/social/mentions-store'
import { createClient } from '@/lib/supabase/client'
import { PostCard } from './PostCard'
import { type PostComment } from './PostComments'
import { POST_SELECT, PostBody, timeAgo, type WallPost } from './wall-utils'

type Row = { kind: 'post' | 'comment'; post_id: string; comment_id: string | null; created_at: string }
type Item = { key: string; kind: 'post' | 'comment'; created_at: string; post: WallPost; comment?: PostComment }

const COMMENT_SELECT =
  'id, post_id, author_id, body, created_at, author:profiles!post_comments_author_id_fkey(id, username, display_name, avatar_url)'
const PAGE = 20

// Pestaña «Menciones»: posts y comentarios donde me mencionaron, más recientes primero.
export function MentionsFeed() {
  const supabase = useMemo(() => createClient(), [])
  const nameOf = useDisplayName()
  const { blocked } = useContactMeta()
  const [items, setItems] = useState<Item[] | null>(null)
  const [more, setMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const fetchPage = useCallback(
    async (offset: number) => {
      const { data } = await supabase.rpc('my_mentions', { page_size: PAGE, page_offset: offset })
      const rows = (data ?? []) as Row[]
      if (rows.length === 0) return { items: [] as Item[], full: false }
      const postIds = [...new Set(rows.map((r) => r.post_id))]
      const commentIds = rows.flatMap((r) => (r.comment_id ? [r.comment_id] : []))
      const [{ data: posts }, { data: comments }] = await Promise.all([
        supabase.from('posts').select(POST_SELECT).in('id', postIds),
        commentIds.length ? supabase.from('post_comments').select(COMMENT_SELECT).in('id', commentIds) : Promise.resolve({ data: [] }),
      ])
      const postById = new Map(((posts ?? []) as unknown as WallPost[]).map((p) => [p.id, p]))
      const commentById = new Map(((comments ?? []) as unknown as PostComment[]).map((c) => [c.id, c]))
      const out: Item[] = []
      for (const r of rows) {
        const post = postById.get(r.post_id)
        if (!post) continue
        const comment = r.comment_id ? commentById.get(r.comment_id) : undefined
        if (r.kind === 'comment' && !comment) continue
        out.push({ key: `${r.kind}-${r.comment_id ?? r.post_id}`, kind: r.kind, created_at: r.created_at, post, comment })
      }
      return { items: out, full: rows.length === PAGE }
    },
    [supabase],
  )

  useEffect(() => {
    let alive = true
    void fetchPage(0).then((r) => {
      if (!alive) return
      setItems(r.items)
      setMore(r.full)
    })
    // Al abrir la pestaña, las menciones pasan a "vistas" (el badge vuelve a 0).
    void markMentionsSeen()
    return () => {
      alive = false
    }
  }, [fetchPage])

  // Mención nueva con la pestaña abierta: refresca la lista y mantiene el badge en 0.
  useEffect(() => {
    const on = () => {
      void fetchPage(0).then((r) => {
        setItems(r.items)
        setMore(r.full)
      })
      void markMentionsSeen()
    }
    window.addEventListener('oldi:mention', on)
    return () => window.removeEventListener('oldi:mention', on)
  }, [fetchPage])

  const loadMore = async () => {
    if (!items) return
    setLoadingMore(true)
    const r = await fetchPage(items.length)
    setItems((cur) => [...(cur ?? []), ...r.items.filter((i) => !cur?.some((c) => c.key === i.key))])
    setMore(r.full)
    setLoadingMore(false)
  }

  if (items === null) return <p className="py-6 text-center text-sm text-slate-400">Cargando…</p>
  const visible = items.filter((i) => !blocked.has(i.kind === 'comment' ? (i.comment?.author_id ?? '') : i.post.author_id))
  if (visible.length === 0) {
    return (
      <p className="rounded-2xl border border-white/70 bg-white/60 p-5 text-center text-sm text-slate-600 backdrop-blur-xl">
        Aún nadie te ha mencionado. Cuando alguien escriba <b>@tuusuario</b> en una publicación o comentario, aparecerá aquí.
      </p>
    )
  }

  return (
    <div>
      {visible.map((i) => {
        const who = i.kind === 'comment' ? i.comment?.author : i.post.author
        const name = nameOf(who?.id, who?.display_name ?? 'Alguien')
        return (
          <section key={i.key} aria-label={`${name} te mencionó`} className="border-b border-sky-100 pb-1">
            <p className="px-1 pt-3 text-xs font-semibold text-slate-500">
              {name} te mencionó en {i.kind === 'comment' ? 'un comentario' : 'una publicación'} · {timeAgo(i.created_at)}
            </p>
            <PostCard post={i.post} />
            {i.comment && (
              <div className="mb-2 ml-12 flex gap-2 rounded-xl bg-sky-50 p-2 ring-2 ring-sky-200">
                <Link href={`/app/u/${i.comment.author?.username ?? ''}`} className="shrink-0">
                  <Avatar url={i.comment.author?.avatar_url} name={i.comment.author?.display_name} seed={i.comment.author?.username} size={26} />
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5 text-xs">
                    <Link href={`/app/u/${i.comment.author?.username ?? ''}`} className="truncate font-semibold text-slate-900 hover:underline">
                      {name}
                    </Link>
                    <span className="text-slate-400">· {timeAgo(i.comment.created_at)}</span>
                    <Link href={`/app/post/${i.post.id}`} className="ml-auto font-medium text-blue-600 hover:underline">
                      Ver conversación
                    </Link>
                  </div>
                  <PostBody body={i.comment.body} />
                </div>
              </div>
            )}
          </section>
        )
      })}
      {more && (
        <button
          type="button"
          onClick={loadMore}
          disabled={loadingMore}
          className="mx-auto mt-2 block rounded-full border border-blue-600 px-5 py-2 text-sm font-semibold text-blue-600 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50"
        >
          {loadingMore ? 'Cargando…' : 'Cargar más'}
        </button>
      )}
    </div>
  )
}
