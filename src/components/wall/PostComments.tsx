'use client'

import { Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { useDisplayName } from '@/components/contacts/contact-meta'
import { Avatar } from '@/components/oldi/avatar'
import { EmojiPopover } from '@/components/oldi/emoji-popover'
import { useShell } from '@/components/oldi/shell-context'
import { createClient } from '@/lib/supabase/client'
import { MentionTextarea } from './MentionTextarea'
import { MAX_POST, PostBody, graphemeCount, timeAgo } from './wall-utils'

export type PostComment = {
  id: string
  post_id: string
  author_id: string
  body: string
  created_at: string
  author: { id: string; username: string; display_name: string; avatar_url: string | null } | null
}

const COMMENT_SELECT =
  'id, post_id, author_id, body, created_at, author:profiles!post_comments_author_id_fkey(id, username, display_name, avatar_url)'

// Comentarios de un post: lista en vivo (Realtime) + conteo. Se usa desde PostCard.
export function useComments(postId: string) {
  const supabase = useMemo(() => createClient(), [])
  const [comments, setComments] = useState<PostComment[]>([])

  const load = useCallback(async () => {
    const { data } = await supabase.from('post_comments').select(COMMENT_SELECT).eq('post_id', postId).order('created_at', { ascending: true }).limit(200)
    setComments((data ?? []) as unknown as PostComment[])
  }, [supabase, postId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    const ch = supabase
      .channel(`comments-${postId}-${Math.random()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'post_comments', filter: `post_id=eq.${postId}` }, () => void load())
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'post_comments' }, () => void load())
      .subscribe()
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [supabase, postId, load])

  return { comments, reload: load }
}

export function CommentsSection({
  postId,
  postAuthorId,
  comments,
  reload,
}: {
  postId: string
  postAuthorId: string
  comments: PostComment[]
  reload: () => Promise<void>
}) {
  const { me } = useShell()
  const supabase = useMemo(() => createClient(), [])
  const nameOf = useDisplayName()
  const [all, setAll] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const count = graphemeCount(text)
  const left = MAX_POST - count
  const shown = all ? comments : comments.slice(-2)

  const send = async () => {
    const body = text.trim()
    if (!body || busy || left < 0) return
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.from('post_comments').insert({ post_id: postId, author_id: me.id, body })
    setBusy(false)
    if (err) return setError(/row-level security/i.test(err.message) ? 'No puedes comentar en esta publicación.' : err.message)
    setText('')
    setAll(false)
    await reload()
  }

  const remove = async (id: string) => {
    const { error: err } = await supabase.from('post_comments').delete().eq('id', id)
    if (err) setError(err.message)
    else await reload()
  }

  return (
    <section aria-label="Comentarios" className="mt-2 rounded-xl bg-sky-50/60 p-2">
      {comments.length > 2 && !all && (
        <button onClick={() => setAll(true)} className="mb-1 min-h-8 px-1 text-sm font-medium text-blue-600 hover:underline">
          Ver los {comments.length} comentarios
        </button>
      )}
      <ul className="flex flex-col gap-2">
        {shown.map((c) => (
          <li key={c.id} className="flex gap-2">
            <Link href={`/app/u/${c.author?.username ?? ''}`} className="shrink-0">
              <Avatar url={c.author?.avatar_url} name={c.author?.display_name} seed={c.author?.username} size={26} />
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-1.5 text-xs">
                <Link href={`/app/u/${c.author?.username ?? ''}`} className="truncate font-semibold text-slate-900 hover:underline">
                  {nameOf(c.author?.id, c.author?.display_name ?? 'Usuario')}
                </Link>
                <span className="text-slate-400">· {timeAgo(c.created_at)}</span>
                {(c.author_id === me.id || postAuthorId === me.id) && (
                  <button onClick={() => remove(c.id)} aria-label="Borrar comentario" className="ml-auto flex size-8 items-center justify-center rounded-full text-slate-400 hover:text-red-500">
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
              <PostBody body={c.body} />
            </div>
          </li>
        ))}
        {comments.length === 0 && <li className="px-1 text-sm text-slate-500">Aún no hay comentarios. ¡Sé el primero!</li>}
      </ul>

      <div className="mt-2 rounded-xl border border-sky-100 bg-white p-2">
        <MentionTextarea
          value={text}
          onChange={setText}
          rows={2}
          ariaLabel="Escribe un comentario"
          placeholder="Escribe un comentario… usa @ para mencionar"
          className="w-full resize-none bg-transparent text-sm outline-none placeholder:text-slate-400"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void send()
            }
          }}
        />
        <div className="flex items-center gap-2 pt-1">
          <EmojiPopover onEmoji={(e) => setText((t) => t + e)} onSticker={() => {}} />
          <span className="flex-1" />
          {left <= 40 && <span className={`text-xs ${left < 0 ? 'text-red-500' : 'text-slate-500'}`}>{left}</span>}
          <button
            onClick={() => void send()}
            disabled={busy || left < 0 || !text.trim()}
            className="h-9 rounded-full bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
          >
            Comentar
          </button>
        </div>
        {error && <p role="alert" className="mt-1 text-xs text-red-500">{error}</p>}
      </div>
    </section>
  )
}
