'use client'

import { X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { createClient } from '@/lib/supabase/client'
import { InterestChips } from './InterestChips'

// "Intereses del grupo": al definir al menos uno, el grupo puede ser sugerido a personas afines.
export function GroupInterestsDialog({ conversationId, onClose }: { conversationId: string; onClose: () => void }) {
  const supabase = useMemo(() => createClient(), [])
  const [tags, setTags] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase.from('conversations').select('interests').eq('id', conversationId).single().then(({ data }) => setTags((data?.interests as string[]) ?? []))
  }, [supabase, conversationId])

  const save = async () => {
    if (!tags) return
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.rpc('set_group_interests', { conv: conversationId, tags })
    setBusy(false)
    if (err) return setError(err.message)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[rgba(10,42,94,0.35)] p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 text-[#0A2A5E] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#0A3D91]">Intereses del grupo</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-2 hover:bg-[#EAF3FF]">
            <X className="size-5" />
          </button>
        </div>
        <p className="mb-3 text-xs text-slate-500">Al definir intereses, el grupo se sugiere a personas con gustos afines. Déjalo vacío para que no se sugiera.</p>
        {tags === null ? <p className="text-sm text-slate-500">Cargando…</p> : <InterestChips value={tags} onChange={setTags} />}
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <div className="mt-4 flex gap-2">
          <button className="aero-btn" onClick={save} disabled={busy || tags === null}>
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
          <button className="aero-btn aero-btn-ghost" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}
