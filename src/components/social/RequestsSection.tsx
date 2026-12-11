'use client'

import { useState } from 'react'

import { Avatar } from '@/components/oldi/avatar'
import { useShell } from '@/components/oldi/shell-context'
import { respondRequest, useRequests } from './requests'

// "Solicitudes (n)": lista de solicitudes recibidas con Aceptar / Rechazar (columna de contactos y perfil).
export function RequestsList({ compact = false }: { compact?: boolean }) {
  const { me, refreshContacts } = useShell()
  const { incoming } = useRequests(me.id)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (incoming.length === 0) return compact ? null : <p className="text-sm text-slate-500">No tienes solicitudes pendientes.</p>

  const answer = async (id: string, accept: boolean) => {
    setBusy(id)
    setError(null)
    const err = await respondRequest(me.id, id, accept)
    await refreshContacts()
    setBusy(null)
    if (err) setError(err)
  }

  return (
    <div className="flex flex-col gap-1">
      {incoming.map((r) => (
        <div key={r.id} className="flex items-center gap-2 rounded-xl bg-white/70 px-2 py-1.5">
          <Avatar url={r.other.avatar_url} name={r.other.display_name} seed={r.other.username} size={30} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-[#0A3D91]">{r.other.display_name}</div>
            <div className="truncate text-xs text-slate-500">@{r.other.username}</div>
          </div>
          <button
            disabled={busy === r.id}
            onClick={() => answer(r.id, true)}
            aria-label={`Aceptar solicitud de ${r.other.display_name}`}
            className="h-11 min-w-11 rounded-xl bg-[#0B5FFF] px-3 text-xs font-bold text-white hover:bg-[#0A3D91] disabled:opacity-60"
          >
            Aceptar
          </button>
          <button
            disabled={busy === r.id}
            onClick={() => answer(r.id, false)}
            aria-label={`Rechazar solicitud de ${r.other.display_name}`}
            className="h-11 min-w-11 rounded-xl border border-[#0A3D91]/25 bg-white px-3 text-xs font-bold text-[#0A3D91] hover:bg-[#EAF3FF] disabled:opacity-60"
          >
            Rechazar
          </button>
        </div>
      ))}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
