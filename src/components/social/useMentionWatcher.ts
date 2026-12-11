'use client'

import { useEffect, useMemo } from 'react'

import { getNickname } from '@/components/contacts/contact-meta'
import { useShell } from '@/components/oldi/shell-context'
import { createClient } from '@/lib/supabase/client'
import { reloadUnseenMentions } from './mentions-store'

type Author = { id: string; username: string; display_name: string; avatar_url: string | null; status: string }
const AUTHOR = 'id, username, display_name, avatar_url, status'

const snippet = (t: string) => {
  const s = t.replace(/\s+/g, ' ').trim()
  return s.length > 90 ? `${s.slice(0, 90)}…` : s
}

// Avisa en vivo cuando alguien me menciona en una publicación o comentario (Realtime filtrado por mi user_id).
export function useMentionWatcher() {
  const { me } = useShell()
  const supabase = useMemo(() => createClient(), [])

  useEffect(() => {
    let cancelled = false
    let channel: ReturnType<typeof supabase.channel> | null = null
    const notify = (sender: Author, what: 'una publicación' | 'un comentario', body: string, postId: string) => {
      if (cancelled) return
      void reloadUnseenMentions() // actualiza el badge de «Menciones»
      window.dispatchEvent(new CustomEvent('oldi:mention')) // la pestaña «Menciones» abierta se refresca
      const name = getNickname(sender.id) ?? sender.display_name
      window.dispatchEvent(
        new CustomEvent('oldi:notice', {
          detail: { sender, title: name, text: `te mencionó en ${what}: ${snippet(body)}`, href: `/app/post/${postId}` },
        }),
      )
    }

    supabase.realtime.setAuth().then(() => {
      if (cancelled) return
      channel = supabase
        .channel(`mentions:${me.id}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'post_mentions', filter: `user_id=eq.${me.id}` }, async (p) => {
          const postId = (p.new as { post_id: string }).post_id
          const { data } = await supabase.from('posts').select(`id, body, author:profiles!posts_author_id_fkey(${AUTHOR})`).eq('id', postId).maybeSingle()
          const row = data as unknown as { body: string; author: Author | null } | null
          if (row?.author) notify(row.author, 'una publicación', row.body, postId)
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comment_mentions', filter: `user_id=eq.${me.id}` }, async (p) => {
          const { comment_id: commentId, post_id: postId } = p.new as { comment_id: string; post_id: string }
          const { data } = await supabase
            .from('post_comments')
            .select(`id, body, author:profiles!post_comments_author_id_fkey(${AUTHOR})`)
            .eq('id', commentId)
            .maybeSingle()
          const row = data as unknown as { body: string; author: Author | null } | null
          if (row?.author) notify(row.author, 'un comentario', row.body, postId)
        })
        .subscribe()
    })
    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [supabase, me.id])
}
