'use client'

import { useParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

import { NowPlayingLine } from '@/components/music/NowPlayingLine'
import { ContactMenu } from '@/components/contacts/ContactMenu'
import { useDisplayName } from '@/components/contacts/contact-meta'
import { Avatar } from '@/components/oldi/avatar'
import { useShell } from '@/components/oldi/shell-context'
import { PROFILE_COLUMNS, type Profile } from '@/components/oldi/types'
import { FollowButton, useFollow } from '@/components/social/FollowButton'
import { FriendshipButton } from '@/components/social/FriendshipButton'
import { FollowLists } from '@/components/social/FollowLists'
import { ProfileWall } from '@/components/wall/ProfileWall'
import { createClient } from '@/lib/supabase/client'

type PublicProfile = Profile & { interests: string[] | null }

export default function PublicProfilePage() {
  const { username } = useParams<{ username: string }>()
  const { me } = useShell()
  const supabase = useMemo(() => createClient(), [])
  const [profile, setProfile] = useState<PublicProfile | null | undefined>(undefined)

  useEffect(() => {
    supabase
      .from('profiles')
      .select(`${PROFILE_COLUMNS}, interests`)
      .ilike('username', decodeURIComponent(username))
      .maybeSingle()
      .then(({ data }) => setProfile((data as PublicProfile | null) ?? null))
  }, [username, supabase])

  if (profile === undefined) return <p className="p-8 text-center text-slate-400">Cargando…</p>
  if (!profile) return <p className="p-8 text-center text-slate-500">No existe @{username}</p>
  return <ProfileView profile={profile} self={profile.id === me.id} meId={me.id} />
}

function ProfileView({ profile, self, meId }: { profile: PublicProfile; self: boolean; meId: string }) {
  const { following, counts, toggle, error } = useFollow(meId, profile.id)
  const nameOf = useDisplayName()
  const shown = nameOf(profile.id, profile.display_name)
  const [lists, setLists] = useState<'followers' | 'following' | null>(null)

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8">
      <div className="mx-auto flex max-w-xl flex-col gap-5">
        <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-sky-400 p-5 text-white">
          <div className="flex items-center gap-4">
            <Avatar url={profile.avatar_url} name={profile.display_name} seed={profile.username} size={72} status={profile.status} />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-xl font-bold">{shown}</h1>
              <p className="text-sm text-white/80">
                {shown !== profile.display_name && <>{profile.display_name} · </>}@{profile.username}
              </p>
              {profile.personal_message && <p className="mt-1 truncate text-sm text-white/90">{profile.personal_message}</p>}
              <NowPlayingLine userId={profile.id} className="mt-1 text-sm text-white" />
            </div>
            {!self && <ContactMenu person={profile} variant="header" />}
          </div>

          <dl className="mt-4 flex gap-5 text-sm">
            <button type="button" onClick={() => setLists('followers')} className="min-h-11 text-left hover:underline">
              <dt className="text-white/80">Seguidores</dt>
              <dd className="text-lg font-bold">{counts.followers}</dd>
            </button>
            <button type="button" onClick={() => setLists('following')} className="min-h-11 text-left hover:underline">
              <dt className="text-white/80">Siguiendo</dt>
              <dd className="text-lg font-bold">{counts.following}</dd>
            </button>
            <div className="min-h-11">
              <dt className="text-white/80">Posts</dt>
              <dd className="text-lg font-bold">{counts.posts}</dd>
            </div>
          </dl>

          {profile.interests && profile.interests.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {profile.interests.map((t) => (
                <span key={t} className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
                  {t}
                </span>
              ))}
            </div>
          )}

          {!self && (
            <div className="mt-4 flex flex-wrap items-center gap-2 [&_button]:!shadow-none">
              <FollowButton following={following} onToggle={toggle} />
              <FriendshipButton person={profile} />
            </div>
          )}
          {error && <p role="alert" className="mt-2 text-xs font-semibold text-white">{error}</p>}
        </div>

        <ProfileWall userId={profile.id} />
      </div>
      {lists && <FollowLists userId={profile.id} kind={lists} onClose={() => setLists(null)} />}
    </div>
  )
}
