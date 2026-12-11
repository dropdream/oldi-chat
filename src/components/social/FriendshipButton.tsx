'use client'

import { Check, MessageCircle, UserPlus } from 'lucide-react'
import { useState } from 'react'

import { useShell } from '@/components/oldi/shell-context'
import { cancelRequest, respondRequest, sendRequest, useRequests } from './requests'

type Person = { id: string; username: string; display_name: string }

const base = 'inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold disabled:opacity-60'
const primary = `${base} bg-[#0B5FFF] text-white hover:bg-[#0A3D91]`
const ghost = `${base} border border-[#0A3D91]/25 bg-white text-[#0A3D91] hover:bg-[#EAF3FF]`

// Estado de amistad con una persona: Enviar solicitud / Solicitud enviada (cancelar) / Aceptar solicitud / Contacto ✓.
export function FriendshipButton({ person, className = '' }: { person: Person; className?: string }) {
  const { me, contacts, openDirect, refreshContacts } = useShell()
  const { incoming, outgoing } = useRequests(me.id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isContact = contacts.some((c) => c.id === person.id)
  const inc = incoming.find((r) => r.from_id === person.id)
  const out = outgoing.find((r) => r.to_id === person.id)

  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true)
    setError(null)
    const err = await fn()
    await refreshContacts()
    setBusy(false)
    if (err) setError(err)
  }

  let button: React.ReactNode
  if (isContact) {
    button = (
      <>
        <span className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#E0F2FE] px-3 text-sm font-bold text-[#0A3D91]">
          <Check className="size-4" /> Contacto
        </span>
        <button className={primary} onClick={() => void openDirect(person.id)}>
          <MessageCircle className="size-4" /> Enviar mensaje
        </button>
      </>
    )
  } else if (inc) {
    button = (
      <>
        <button className={primary} disabled={busy} onClick={() => run(() => respondRequest(me.id, inc.id, true))}>
          <UserPlus className="size-4" /> Aceptar solicitud
        </button>
        <button className={ghost} disabled={busy} onClick={() => run(() => respondRequest(me.id, inc.id, false))}>
          Rechazar
        </button>
      </>
    )
  } else if (out) {
    button = (
      <button className={ghost} disabled={busy} onClick={() => run(() => cancelRequest(me.id, out.id))} aria-label="Cancelar solicitud enviada">
        Solicitud enviada · cancelar
      </button>
    )
  } else {
    button = (
      <button
        className={primary}
        disabled={busy}
        onClick={() =>
          run(async () => {
            const r = await sendRequest(me.id, person.id)
            return r.error
          })
        }
      >
        <UserPlus className="size-4" /> Enviar solicitud de amistad
      </button>
    )
  }

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {button}
      {error && <p role="alert" className="w-full text-xs font-semibold text-red-600">{error}</p>}
    </div>
  )
}
