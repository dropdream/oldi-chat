'use client'

import { Heart, MessageCircle, Repeat2, Send, Trash2, Share2 } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'

import { Avatar } from '@/components/oldi/avatar'
import { useDisplayName, useNameTitle } from '@/components/contacts/contact-meta'
import { useShell } from '@/components/oldi/shell-context'
import { createClient } from '@/lib/supabase/client'
import { Composer } from './Composer'
import { CommentsSection, useComments } from './PostComments'
import { PostExtras } from './PostExtras'
import { POST_SELECT, PostBody, timeAgo, type WallPost } from './wall-utils'

function Header({ post }: { post: WallPost }) {
  const a = post.author
  const nameOf = useDisplayName()
  const titleOf = useNameTitle()
  return (
    <div className="flex items-baseline gap-1.5 text-sm">
      <Link href={`/app/u/${a?.username ?? ''}`} title={a ? titleOf(a) : undefined} className="truncate font-semibold text-slate-900 hover:underline">
        {nameOf(a?.id, a?.display_name ?? 'Usuario')}
      </Link>
      <span className="truncate text-slate-500">@{a?.username}</span>
      <span className="text-slate-400">· {timeAgo(post.created_at)}</span>
    </div>
  )
}

function Quoted({ id }: { id: string }) {
  const supabase = useMemo(() => createClient(), [])
  const [p, setP] = useState<WallPost | null | undefined>(undefined)
  useEffect(() => {
    supabase.from('posts').select(POST_SELECT).eq('id', id).maybeSingle().then(({ data }) => setP((data as unknown as WallPost) ?? null))
  }, [id, supabase])
  if (p === undefined) return null
  return (
    <div className="mt-2 rounded-xl border border-sky-100 bg-sky-50/50 p-2.5">
      {p ? (
        <>
          <Header post={p} />
          <PostBody body={p.body} />
        </>
      ) : (
        <p className="text-sm text-slate-400">Publicación no disponible</p>
      )}
    </div>
  )
}

export function PostCard({ post, onDeleted, openComments = false }: { post: WallPost; onDeleted?: (id: string) => void; openComments?: boolean }) {
  const { me, conversations } = useShell()
  const { comments, reload: reloadComments } = useComments(post.id)
  const [showComments, setShowComments] = useState(openComments)
  const nameOf = useDisplayName()
  const supabase = useMemo(() => createClient(), [])
  const [likes, setLikes] = useState(0)
  const [liked, setLiked] = useState(false)
  const [menu, setMenu] = useState<null | 'root' | 'repost' | 'chat'>(null)
  const [sent, setSent] = useState<string | null>(null)
  const mine = post.author_id === me.id

  useEffect(() => {
    let alive = true
    const load = async () => {
      const { data } = await supabase.from('post_likes').select('user_id').eq('post_id', post.id)
      if (!alive || !data) return
      setLikes(data.length)
      setLiked(data.some((r) => r.user_id === me.id))
    }
    load()
    const ch = supabase
      .channel(`likes-${post.id}-${Math.random()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_likes', filter: `post_id=eq.${post.id}` }, load)
      .subscribe()
    return () => {
      alive = false
      supabase.removeChannel(ch)
    }
  }, [post.id, me.id, supabase])

  const toggleLike = async () => {
    setLiked(!liked)
    setLikes((n) => n + (liked ? -1 : 1))
    if (liked) await supabase.from('post_likes').delete().eq('post_id', post.id).eq('user_id', me.id)
    else await supabase.from('post_likes').insert({ post_id: post.id, user_id: me.id })
  }

  const remove = async () => {
    const { error } = await supabase.from('posts').delete().eq('id', post.id)
    if (!error) onDeleted?.(post.id)
  }

  const shareToChat = async (convId: string) => {
    const a = post.author
    const { error } = await supabase.from('messages').insert({
      conversation_id: convId,
      sender_id: me.id,
      kind: 'text',
      body: 'Compartió una publicación',
      attachment: {
        post_id: post.id,
        author_username: a?.username,
        author_name: a?.display_name,
        body: post.body,
      },
    })
    setSent(error ? error.message : '¡Enviado!')
    setTimeout(() => {
      setSent(null)
      setMenu(null)
    }, 1200)
  }

  const convName = (c: (typeof conversations)[number]) =>
    c.name || c.members.filter((m) => m.id !== me.id).map((m) => nameOf(m.id, m.display_name)).join(', ') || 'Chat'

  return (
    <article id={`post-${post.id}`} className="flex gap-3 border-b border-sky-100 px-1 py-3">
      <Link href={`/app/u/${post.author?.username ?? ''}`}>
        <Avatar url={post.author?.avatar_url} name={post.author?.display_name} seed={post.author?.username} size={40} />
      </Link>
      <div className="min-w-0 flex-1">
        <Header post={post} />
        {post.body && <PostBody body={post.body} />}
        {post.repost_of && !post.body?.trim() && (
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500">
            <Repeat2 className="size-4" /> compartió una publicación
          </p>
        )}
        {post.repost_of && <Quoted id={post.repost_of} />}
        <PostExtras postId={post.id} body={post.body} />
        <div className="relative mt-2 flex items-center gap-5 text-sm text-slate-500">
          <button onClick={toggleLike} className={`flex items-center gap-1 transition hover:text-rose-500 ${liked ? 'text-rose-500' : ''}`}>
            <Heart className="size-4" fill={liked ? 'currentColor' : 'none'} /> {likes > 0 && likes}
          </button>
          <button
            onClick={() => setShowComments((v) => !v)}
            aria-expanded={showComments}
            aria-label={`Comentarios${comments.length ? `: ${comments.length}` : ''}`}
            className={`flex min-h-8 items-center gap-1 hover:text-blue-600 ${showComments ? 'text-blue-600' : ''}`}
          >
            <MessageCircle className="size-4" /> {comments.length > 0 && comments.length}
          </button>
          <button onClick={() => setMenu(menu ? null : 'root')} className="flex items-center gap-1 hover:text-blue-600" aria-label="Compartir">
            <Share2 className="size-4" />
          </button>
          {mine && (
            <button onClick={remove} className="ml-auto hover:text-red-500" aria-label="Borrar">
              <Trash2 className="size-4" />
            </button>
          )}
          {menu === 'root' && (
            <div className="absolute top-7 left-0 z-10 w-56 rounded-xl border border-sky-100 bg-white p-1 shadow-lg">
              <button onClick={() => setMenu('repost')} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-sky-50">
                <Repeat2 className="size-4" /> En mi muro
              </button>
              <button onClick={() => setMenu('chat')} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-sky-50">
                <Send className="size-4" /> En un chat o grupo
              </button>
            </div>
          )}
          {menu === 'chat' && (
            <div className="absolute top-7 left-0 z-10 max-h-60 w-64 overflow-y-auto rounded-xl border border-sky-100 bg-white p-1 shadow-lg">
              {sent ? (
                <p className="p-3 text-center">{sent}</p>
              ) : conversations.length === 0 ? (
                <p className="p-3 text-slate-400">Aún no tienes chats</p>
              ) : (
                conversations.map((c) => (
                  <button key={c.id} onClick={() => shareToChat(c.id)} className="block w-full truncate rounded-lg px-3 py-2 text-left hover:bg-sky-50">
                    {convName(c)}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
        {showComments && <CommentsSection postId={post.id} postAuthorId={post.author_id} comments={comments} reload={reloadComments} />}
        {menu === 'repost' && (
          <div className="mt-2">
            <Composer userId={me.id} repostOf={post.id} placeholder="Añade un comentario (opcional)" compact onDone={() => setMenu(null)} />
          </div>
        )}
      </div>
    </article>
  )
}
