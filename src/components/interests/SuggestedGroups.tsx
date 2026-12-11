'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { createClient } from '@/lib/supabase/client'

type Suggested = { id: string; name: string; common: string[]; member_count: number }

// Tarjeta "Grupos para ti": grupos con intereses en común donde aún no soy miembro.
export function SuggestedGroups({ refreshKey = 0 }: { refreshKey?: number }) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [groups, setGroups] = useState<Suggested[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data } = await supabase.rpc('suggested_groups')
    setGroups(((data ?? []) as Suggested[]).map((g) => ({ ...g, member_count: Number(g.member_count) })))
  }, [supabase])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load, refreshKey])

  const join = async (id: string) => {
    setBusy(id)
    setError(null)
    const { error: err } = await supabase.rpc('join_suggested_group', { conv: id })
    setBusy(null)
    if (err) return setError(err.message)
    router.push(`/app?c=${id}`)
  }

  return (
    <section className="aero-glass overflow-hidden">
      <h2 className="aero-titlebar px-4 py-2 text-sm">Grupos para ti</h2>
      <div className="flex flex-col gap-2 p-4 text-sm">
        {groups === null ? (
          <p className="text-slate-500">Buscando grupos…</p>
        ) : groups.length === 0 ? (
          <p className="text-slate-500">Aún no hay grupos afines. Agrega intereses a tu perfil para ver sugerencias.</p>
        ) : (
          groups.map((g) => (
            <div key={g.id} className="flex items-center gap-3 rounded-2xl border border-[#0A3D91]/10 bg-white/80 p-3">
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold text-[#0A3D91]">{g.name}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {g.common.map((t) => (
                    <span key={t} className="rounded-full bg-[#E0F2FE] px-2 py-0.5 text-xs font-bold text-[#0A3D91]">{t}</span>
                  ))}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {g.member_count} {g.member_count === 1 ? 'miembro' : 'miembros'}
                </div>
              </div>
              <button className="aero-btn" disabled={busy === g.id} onClick={() => join(g.id)}>
                Unirme
              </button>
            </div>
          ))
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    </section>
  )
}
