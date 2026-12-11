'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

import { createClient } from '@/lib/supabase/client'
import { PostCard } from './PostCard'
import { POST_SELECT, type WallPost } from './wall-utils'

export type FeedSort = 'relevancia' | 'nuevos' | 'viejos' | 'seguidos' | 'menciones'
const PAGE = 20

// Feed global ordenado por la RPC feed_posts (ids) e hidratado con POST_SELECT. «Cargar más» pagina por offset.
export function FeedList({ sort }: { sort: FeedSort }) {
  const supabase = useMemo(() => createClient(), [])
  const [posts, setPosts] = useState<WallPost[] | null>(null)
  const [more, setMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const fetchPage = useCallback(
    async (offset: number) => {
      const { data: ids } = await supabase.rpc('feed_posts', { sort: sort === 'menciones' ? 'relevancia' : sort, page_size: PAGE, page_offset: offset })
      const list = ((ids ?? []) as { id: string }[]).map((r) => r.id)
      if (list.length === 0) return { rows: [] as WallPost[], full: false }
      const { data } = await supabase.from('posts').select(POST_SELECT).in('id', list)
      const byId = new Map(((data ?? []) as unknown as WallPost[]).map((p) => [p.id, p]))
      return { rows: list.map((id) => byId.get(id)).filter((p): p is WallPost => !!p), full: list.length === PAGE }
    },
    [supabase, sort],
  )

  const reload = useCallback(async () => {
    const { rows, full } = await fetchPage(0)
    setPosts(rows)
    setMore(full)
  }, [fetchPage])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPosts(null)
    reload()
    // Publicaciones nuevas: en orden cronológico se reflejan al instante; en «Relevancia» no se reordena bajo el dedo.
    const ch = supabase
      .channel(`feed-${sort}-${Math.random()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts' }, () => {
        if (sort === 'nuevos' || sort === 'seguidos') reload()
      })
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [reload, supabase, sort])

  const loadMore = async () => {
    if (!posts) return
    setLoadingMore(true)
    const { rows, full } = await fetchPage(posts.length)
    setPosts((cur) => [...(cur ?? []), ...rows.filter((r) => !cur?.some((c) => c.id === r.id))])
    setMore(full)
    setLoadingMore(false)
  }

  if (posts === null) return <p className="py-6 text-center text-sm text-slate-400">Cargando…</p>
  if (posts.length === 0) {
    return sort === 'seguidos' ? (
      <p className="rounded-2xl border border-white/70 bg-white/60 p-5 text-center text-sm text-slate-600 backdrop-blur-xl">
        Aún no ves publicaciones de seguidos. <b>Sigue a personas desde su perfil</b> para llenar este feed.
      </p>
    ) : (
      <p className="py-6 text-center text-sm text-slate-400">Aún no hay publicaciones.</p>
    )
  }
  return (
    <div>
      {posts.map((p) => (
        <PostCard key={p.id} post={p} onDeleted={(id) => setPosts((l) => l?.filter((x) => x.id !== id) ?? null)} />
      ))}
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
