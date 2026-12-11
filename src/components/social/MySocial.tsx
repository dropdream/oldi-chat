'use client'

import { useState } from 'react'

import { useShell } from '@/components/oldi/shell-context'
import { useFollow } from './FollowButton'
import { FollowLists } from './FollowLists'
import { RequestsList } from './RequestsSection'
import { useRequests } from './requests'

// Mi perfil: contadores (Seguidores / Siguiendo / Posts con listas) y solicitudes de amistad pendientes.
export function MySocial() {
  const { me } = useShell()
  // useFollow(me, me) devuelve mis contadores (el estado "siguiendo" no aplica a uno mismo).
  const { counts } = useFollow(me.id, me.id)
  const { incoming, outgoing } = useRequests(me.id)
  const [lists, setLists] = useState<'followers' | 'following' | null>(null)

  return (
    <>
      <section className="aero-glass overflow-hidden">
        <h2 className="aero-titlebar px-4 py-2 text-sm">Mi red</h2>
        <div className="flex flex-col gap-3 p-4 text-sm">
          <dl className="flex gap-6">
            <button type="button" onClick={() => setLists('followers')} className="min-h-11 text-left hover:underline">
              <dt className="text-slate-500">Seguidores</dt>
              <dd className="text-lg font-bold text-[#0A3D91]">{counts.followers}</dd>
            </button>
            <button type="button" onClick={() => setLists('following')} className="min-h-11 text-left hover:underline">
              <dt className="text-slate-500">Siguiendo</dt>
              <dd className="text-lg font-bold text-[#0A3D91]">{counts.following}</dd>
            </button>
            <div className="min-h-11">
              <dt className="text-slate-500">Posts</dt>
              <dd className="text-lg font-bold text-[#0A3D91]">{counts.posts}</dd>
            </div>
          </dl>
          <div>
            <h3 className="mb-1 font-semibold text-[#0A3D91]">Solicitudes ({incoming.length})</h3>
            <RequestsList />
            {outgoing.length > 0 && (
              <p className="mt-2 text-xs text-slate-500">
                Enviadas pendientes: {outgoing.map((r) => `@${r.other.username}`).join(', ')}
              </p>
            )}
          </div>
        </div>
      </section>
      {lists && <FollowLists userId={me.id} kind={lists} onClose={() => setLists(null)} />}
    </>
  )
}
