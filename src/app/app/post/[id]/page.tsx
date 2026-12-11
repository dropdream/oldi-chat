'use client'

import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

import { PostCard } from '@/components/wall/PostCard'
import { POST_SELECT, type WallPost } from '@/components/wall/wall-utils'
import { createClient } from '@/lib/supabase/client'

// Un post con sus comentarios abiertos (destino de los avisos de mención).
export default function PostPage() {
  const { id } = useParams<{ id: string }>()
  const supabase = useMemo(() => createClient(), [])
  const [post, setPost] = useState<WallPost | null | undefined>(undefined)

  useEffect(() => {
    supabase
      .from('posts')
      .select(POST_SELECT)
      .eq('id', id)
      .maybeSingle()
      .then(({ data }) => setPost((data as unknown as WallPost | null) ?? null))
  }, [supabase, id])

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8">
      <div className="mx-auto flex max-w-xl flex-col gap-3">
        <Link href="/app/posts" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#0A3D91] hover:underline">
          <ArrowLeft className="size-4" /> Publicaciones
        </Link>
        {post === undefined ? (
          <p className="text-slate-400">Cargando…</p>
        ) : post === null ? (
          <p className="text-slate-500">Esta publicación ya no existe.</p>
        ) : (
          <div className="rounded-2xl border border-sky-100 bg-white p-3 ring-2 ring-sky-200">
            <PostCard post={post} openComments />
          </div>
        )}
      </div>
    </div>
  )
}
