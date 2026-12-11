'use client'

import { UserCheck, UserPlus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { createClient } from '@/lib/supabase/client'

export type FollowCounts = { followers: number; following: number; posts: number }

// Seguir / Siguiendo (seguir NO permite enviar mensajes) + contadores del perfil.
export function useFollow(meId: string, targetId: string) {
  const supabase = useMemo(() => createClient(), [])
  const [following, setFollowing] = useState<boolean | null>(null)
  const [counts, setCounts] = useState<FollowCounts>({ followers: 0, following: 0, posts: 0 })
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const head = { count: 'exact' as const, head: true }
    const [mine, followers, followingN, posts] = await Promise.all([
      supabase.from('follows').select('followee_id').eq('follower_id', meId).eq('followee_id', targetId).maybeSingle(),
      supabase.from('follows').select('follower_id', head).eq('followee_id', targetId),
      supabase.from('follows').select('followee_id', head).eq('follower_id', targetId),
      supabase.from('posts').select('id', head).eq('author_id', targetId),
    ])
    setFollowing(!!mine.data)
    setCounts({ followers: followers.count ?? 0, following: followingN.count ?? 0, posts: posts.count ?? 0 })
  }, [supabase, meId, targetId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const toggle = async () => {
    setError(null)
    const on = !!following
    setFollowing(!on) // optimista
    const q = on
      ? supabase.from('follows').delete().eq('follower_id', meId).eq('followee_id', targetId)
      : supabase.from('follows').insert({ follower_id: meId, followee_id: targetId })
    const { error: err } = await q
    if (err) {
      setFollowing(on)
      setError(err.message)
    }
    void load()
  }

  return { following, counts, toggle, error }
}

export function FollowButton({ following, onToggle }: { following: boolean | null; onToggle: () => void }) {
  return (
    <button
      type="button"
      disabled={following === null}
      aria-pressed={!!following}
      onClick={onToggle}
      className={`inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold disabled:opacity-60 ${
        following ? 'border border-[#0A3D91]/25 bg-white text-[#0A3D91] hover:bg-[#EAF3FF]' : 'bg-[#0B5FFF] text-white hover:bg-[#0A3D91]'
      }`}
    >
      {following ? <UserCheck className="size-4" /> : <UserPlus className="size-4" />}
      {following ? 'Siguiendo' : 'Seguir'}
    </button>
  )
}
