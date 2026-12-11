'use client'

import { useContactMeta } from '@/components/contacts/contact-meta'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { createClient } from '@/lib/supabase/client'
import { Composer } from './Composer'
import { PostCard } from './PostCard'
import { POST_SELECT, type WallPost } from './wall-utils'

export function Trending() {
  const supabase = useMemo(() => createClient(), [])
  const [tags, setTags] = useState<{ tag: string; uses: number }[]>([])
  useEffect(() => {
    supabase.rpc('trending_tags').then(({ data }) => setTags((data as { tag: string; uses: number }[]) ?? []))
  }, [supabase])
  if (tags.length === 0) return null
  return (
    <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
      <h3 className="mb-1 text-sm font-semibold text-slate-800">Tendencias</h3>
      <div className="flex flex-wrap gap-2">
        {tags.map((t) => (
          <Link key={t.tag} href={`/app/tag/${encodeURIComponent(t.tag)}`} className="rounded-full bg-white px-3 py-1 text-sm text-blue-600 shadow-sm hover:bg-blue-50">
            #{t.tag} <span className="text-slate-400">{t.uses}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}

// Lista de posts: de un autor (userId) o de un hashtag (tag). Realtime en posts.
export function PostList({ userId, tag }: { userId?: string; tag?: string }) {
  const supabase = useMemo(() => createClient(), [])
  const [posts, setPosts] = useState<WallPost[] | null>(null)
  const { blocked } = useContactMeta()

  const load = useCallback(async () => {
    if (tag) {
      const { data: ids } = await supabase.from('post_hashtags').select('post_id').eq('tag', tag.toLowerCase()).order('created_at', { ascending: false }).limit(50)
      const list = (ids ?? []).map((r) => r.post_id)
      if (list.length === 0) return setPosts([])
      const { data } = await supabase.from('posts').select(POST_SELECT).in('id', list).order('created_at', { ascending: false })
      setPosts((data as unknown as WallPost[]) ?? [])
    } else {
      let q = supabase.from('posts').select(POST_SELECT)
      if (userId) q = q.eq('author_id', userId)
      const { data } = await q.order('created_at', { ascending: false }).limit(50)
      setPosts((data as unknown as WallPost[]) ?? [])
    }
  }, [supabase, tag, userId])

  useEffect(() => {
    load()
    const ch = supabase
      .channel(`posts-${tag ?? userId}-${Math.random()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts' }, () => load())
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'posts' }, () => load())
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [load, supabase, tag, userId])

  if (posts === null) return <p className="py-6 text-center text-sm text-slate-400">Cargando…</p>
  const visible = posts.filter((p) => !blocked.has(p.author_id)) // oculta publicaciones de usuarios que bloqueé
  if (visible.length === 0) return <p className="py-6 text-center text-sm text-slate-400">Aún no hay publicaciones.</p>
  return (
    <div>
      {visible.map((p) => (
        <PostCard key={p.id} post={p} onDeleted={(id) => setPosts((l) => l?.filter((x) => x.id !== id) ?? null)} />
      ))}
    </div>
  )
}

export function ProfileWall({ userId, editable, trending = true }: { userId: string; editable?: boolean; trending?: boolean }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold text-slate-900">Muro</h2>
      {editable && (
        <>
          <Composer userId={userId} />
          {trending && <Trending />}
        </>
      )}
      <PostList userId={userId} />
    </section>
  )
}
