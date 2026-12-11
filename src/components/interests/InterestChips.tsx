'use client'

import { useState } from 'react'

export const SUGGESTED_INTERESTS = [
  'Tecnología', 'Música', 'Deportes', 'Cine', 'Gaming', 'Viajes', 'Comida', 'Arte', 'Fotografía', 'Emprendimiento', 'Supabase', 'Chelas',
]
export const MAX_INTERESTS = 10

// Selector de intereses con chips (sugeridos + uno propio), máx. 10.
export function InterestChips({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [custom, setCustom] = useState('')
  const options = [...SUGGESTED_INTERESTS, ...value.filter((v) => !SUGGESTED_INTERESTS.includes(v))]
  const toggle = (tag: string) => {
    if (value.includes(tag)) return onChange(value.filter((v) => v !== tag))
    if (value.length >= MAX_INTERESTS) return
    onChange([...value, tag])
  }
  const addCustom = () => {
    const t = custom.trim().slice(0, 24)
    if (!t) return
    setCustom('')
    if (!value.some((v) => v.toLowerCase() === t.toLowerCase()) && value.length < MAX_INTERESTS) onChange([...value, t])
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {options.map((tag) => {
          const on = value.includes(tag)
          return (
            <button
              key={tag}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(tag)}
              className={`min-h-9 rounded-full border px-3 py-1 text-sm font-semibold transition-colors ${
                on ? 'border-[#0B5FFF] bg-[#0B5FFF] text-white' : 'border-[#0A3D91]/20 bg-white text-[#0A3D91] hover:bg-[#EAF3FF]'
              }`}
            >
              {tag}
            </button>
          )
        })}
      </div>
      <div className="flex gap-2">
        <input
          className="aero-input"
          placeholder="Otro interés…"
          value={custom}
          maxLength={24}
          disabled={value.length >= MAX_INTERESTS}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              addCustom()
            }
          }}
        />
        <button type="button" className="aero-btn aero-btn-ghost" onClick={addCustom} disabled={!custom.trim() || value.length >= MAX_INTERESTS}>
          Añadir
        </button>
      </div>
      <p className="text-xs text-slate-500">
        {value.length}/{MAX_INTERESTS} seleccionados
      </p>
    </div>
  )
}
