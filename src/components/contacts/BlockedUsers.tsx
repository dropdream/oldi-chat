'use client'

import { useState } from 'react'

import { Avatar } from '@/components/oldi/avatar'
import { unblockUser, useContactMeta } from './contact-meta'

// Sección "Usuarios bloqueados" del perfil: lista con "Desbloquear".
export function BlockedUsers() {
  const { blockedProfiles, loaded } = useContactMeta()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const unblock = async (id: string) => {
    setBusy(id)
    setError(null)
    const err = await unblockUser(id)
    setBusy(null)
    if (err) setError(err)
  }

  return (
    <section className="aero-glass overflow-hidden">
      <h2 className="aero-titlebar px-4 py-2 text-sm">Usuarios bloqueados</h2>
      <div className="flex flex-col gap-2 p-4 text-sm">
        {!loaded ? (
          <p className="text-slate-500">Cargando…</p>
        ) : blockedProfiles.length === 0 ? (
          <p className="text-slate-500">No has bloqueado a nadie.</p>
        ) : (
          blockedProfiles.map((p) => (
            <div key={p.id} className="flex items-center gap-3 rounded-2xl border border-[#0A3D91]/10 bg-white/80 p-2 pl-3">
              <Avatar url={p.avatar_url} name={p.display_name} seed={p.username} size={30} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold text-[#0A3D91]">{p.display_name}</div>
                <div className="truncate text-xs text-slate-500">@{p.username}</div>
              </div>
              <button
                className="h-11 min-w-11 rounded-xl border border-[#0A3D91]/20 bg-white px-4 text-sm font-bold text-[#0A3D91] hover:bg-[#EAF3FF] disabled:opacity-60"
                disabled={busy === p.id}
                onClick={() => unblock(p.id)}
                aria-label={`Desbloquear a @${p.username}`}
              >
                Desbloquear
              </button>
            </div>
          ))
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    </section>
  )
}
