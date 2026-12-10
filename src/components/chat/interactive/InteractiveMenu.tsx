'use client'

import { Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'

import { createClient } from '@/lib/supabase/client'
import './interactive.css'

function toLocalInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return createPortal(
    <div className="ix-overlay" onClick={onClose}>
      <div className="ix-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#0A3D91]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 hover:bg-[#EAF3FF]">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

function PollDialog({ conversationId, onClose }: { conversationId: string; onClose: () => void }) {
  const supabase = useMemo(() => createClient(), [])
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState(['', ''])
  const [multiple, setMultiple] = useState(false)
  const [closes, setCloses] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const labels = options.map((o) => o.trim()).filter(Boolean)
    if (!question.trim()) return setError('Escribe la pregunta.')
    if (labels.length < 2) return setError('Agrega al menos 2 opciones.')
    let closesAt: string | null = null
    if (closes) {
      const d = new Date(closes)
      if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now()) return setError('El cierre debe ser una fecha futura.')
      closesAt = d.toISOString()
    }
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.rpc('create_poll', {
      conv: conversationId,
      question: question.trim(),
      options: labels,
      multiple,
      closes: closesAt,
    })
    if (err) {
      setBusy(false)
      return setError(err.message)
    }
    onClose()
  }

  return (
    <Modal title="📊 Nueva encuesta" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <input className="ix-input" placeholder="Pregunta" value={question} maxLength={300} autoFocus onChange={(e) => setQuestion(e.target.value)} />
        <div className="space-y-2">
          {options.map((o, i) => (
            <div key={i} className="flex gap-2">
              <input
                className="ix-input"
                placeholder={`Opción ${i + 1}`}
                value={o}
                maxLength={120}
                onChange={(e) => setOptions((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))}
              />
              {options.length > 2 && (
                <button type="button" className="rounded-full p-2 hover:bg-[#EAF3FF]" aria-label="Quitar opción" onClick={() => setOptions((cur) => cur.filter((_, j) => j !== i))}>
                  <X className="size-4" />
                </button>
              )}
            </div>
          ))}
          {options.length < 6 && (
            <button type="button" className="ix-btn ix-btn-ghost" onClick={() => setOptions((cur) => [...cur, ''])}>
              <Plus className="size-4" /> Agregar opción
            </button>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={multiple} onChange={(e) => setMultiple(e.target.checked)} /> Permitir varias respuestas
        </label>
        <label className="block text-sm">
          <span className="font-medium">Cierre (opcional)</span>
          <input
            className="ix-input mt-1"
            type="datetime-local"
            value={closes}
            min={toLocalInput(new Date())}
            onChange={(e) => setCloses(e.target.value)}
          />
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          <button className="ix-btn" disabled={busy}>{busy ? 'Creando…' : 'Crear encuesta'}</button>
          <button type="button" className="ix-btn ix-btn-ghost" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Modal>
  )
}

function RaffleDialog({ conversationId, onClose }: { conversationId: string; onClose: () => void }) {
  const supabase = useMemo(() => createClient(), [])
  const [title, setTitle] = useState('')
  const [prize, setPrize] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return setError('Ponle un título al sorteo.')
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.rpc('create_raffle', { conv: conversationId, title: title.trim(), prize: prize.trim() })
    if (err) {
      setBusy(false)
      return setError(err.message)
    }
    onClose()
  }

  return (
    <Modal title="🎁 Nuevo sorteo" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <input className="ix-input" placeholder="Título" value={title} maxLength={120} autoFocus onChange={(e) => setTitle(e.target.value)} />
        <input className="ix-input" placeholder="Premio (opcional)" value={prize} maxLength={120} onChange={(e) => setPrize(e.target.value)} />
        <p className="text-xs text-[#5B7AA6]">Los miembros del grupo podrán participar. Solo tú podrás sortear.</p>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          <button className="ix-btn" disabled={busy}>{busy ? 'Creando…' : 'Crear sorteo'}</button>
          <button type="button" className="ix-btn ix-btn-ghost" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Modal>
  )
}

const TOOL_CLASS = 'inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-[#0A3D91] hover:bg-[#EAF3FF]'

// Botones para la barra de herramientas del chat (solo grupos). `className` permite igualar el estilo de la barra.
export function PollButton({ conversationId, className }: { conversationId: string; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" title="Crear encuesta" onClick={() => setOpen(true)} className={className ?? TOOL_CLASS}>
        <span aria-hidden>📊</span>
        <span className="hidden sm:inline">Encuesta</span>
      </button>
      {open && <PollDialog conversationId={conversationId} onClose={() => setOpen(false)} />}
    </>
  )
}

export function RaffleButton({ conversationId, className }: { conversationId: string; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" title="Crear sorteo" onClick={() => setOpen(true)} className={className ?? TOOL_CLASS}>
        <span aria-hidden>🎁</span>
        <span className="hidden sm:inline">Sorteo</span>
      </button>
      {open && <RaffleDialog conversationId={conversationId} onClose={() => setOpen(false)} />}
    </>
  )
}

// Ambos botones juntos.
export function InteractiveButtons({ conversationId, className }: { conversationId: string; className?: string }) {
  return (
    <>
      <PollButton conversationId={conversationId} className={className} />
      <RaffleButton conversationId={conversationId} className={className} />
    </>
  )
}
