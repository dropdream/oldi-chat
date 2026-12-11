'use client'

import { useEffect, useMemo, useState } from 'react'

import { createClient } from '@/lib/supabase/client'
import { InterestChips } from './InterestChips'

// Editor de intereses del perfil (alimenta "Grupos para ti").
export function ProfileInterests({ userId, onSaved }: { userId: string; onSaved?: () => void }) {
  const supabase = useMemo(() => createClient(), [])
  const [tags, setTags] = useState<string[] | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.from('profiles').select('interests').eq('id', userId).single().then(({ data }) => setTags((data?.interests as string[]) ?? []))
  }, [supabase, userId])

  const save = async () => {
    if (!tags) return
    setBusy(true)
    const { error } = await supabase.from('profiles').update({ interests: tags }).eq('id', userId)
    setBusy(false)
    setMsg(error ? error.message : 'Intereses guardados.')
    if (!error) onSaved?.()
  }

  return (
    <section className="aero-glass overflow-hidden">
      <h2 className="aero-titlebar px-4 py-2 text-sm">Mis intereses</h2>
      <div className="flex flex-col gap-3 p-4 text-sm">
        {tags === null ? <p className="text-slate-500">Cargando…</p> : <InterestChips value={tags} onChange={setTags} />}
        {msg && <p className="text-slate-600">{msg}</p>}
        <button className="aero-btn self-start" onClick={save} disabled={busy || tags === null}>
          {busy ? 'Guardando…' : 'Guardar intereses'}
        </button>
      </div>
    </section>
  )
}
