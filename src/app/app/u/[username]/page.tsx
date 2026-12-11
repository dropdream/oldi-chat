'use client'

import { MessageCircle } from 'lucide-react'
import { useParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

import { Avatar } from '@/components/oldi/avatar'
import { useShell } from '@/components/oldi/shell-context'
import { PROFILE_COLUMNS, type Profile } from '@/components/oldi/types'
import { ProfileWall } from '@/components/wall/ProfileWall'
import { ContactMenu } from '@/components/contacts/ContactMenu'
import { createClient } from '@/lib/supabase/client'

export default function PublicProfilePage() {
  const { username } = useParams<{ username: string }>()
  const { me, openDirect } = useShell()
  const supabase = useMemo(() => createClient(), [])
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [canView, setCanView] = useState(false)

  useEffect(() => {
    supabase
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .ilike('username', decodeURIComponent(username))
      .maybeSingle()
      .then(async ({ data }) => {
        const p = data as Profile | null
        setProfile(p)
        if (p) {
          const { data: ok } = await supabase.rpc('can_view_wall', { author: p.id })
          setCanView(!!ok)
        }
      })
  }, [username, supabase])

  if (profile === undefined) return <p className="p-8 text-center text-slate-400">Cargando…</p>
  if (!profile) return <p className="p-8 text-center text-slate-500">No existe @{username}</p>
  const self = profile.id === me.id

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8">
      <div className="mx-auto flex max-w-xl flex-col gap-5">
        <div className="flex items-center gap-4 rounded-2xl bg-gradient-to-br from-blue-600 to-sky-400 p-5 text-white">
          <Avatar url={profile.avatar_url} name={profile.display_name} seed={profile.username} size={72} status={profile.status} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold">{profile.display_name}</h1>
            <p className="text-sm text-white/80">@{profile.username}</p>
            {profile.personal_message && <p className="mt-1 truncate text-sm text-white/90">{profile.personal_message}</p>}
          </div>
          {!self && <ContactMenu person={profile} variant="header" />}
          {!self && (
            <button onClick={() => openDirect(profile.id)} className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-blue-700 shadow">
              <MessageCircle className="size-4" /> Enviar mensaje
            </button>
          )}
        </div>
        {canView ? (
          <ProfileWall userId={profile.id} />
        ) : (
          <p className="rounded-2xl border border-sky-100 bg-sky-50 p-5 text-center text-slate-600">
            Habla con @{profile.username} para ver su muro.
          </p>
        )}
      </div>
    </div>
  )
}
