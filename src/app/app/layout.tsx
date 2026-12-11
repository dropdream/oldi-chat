/**
 * Shell de Oldi Chat (/app/**): barra lateral + columna de contactos + área principal.
 *
 * Convención para otras secciones (p. ej. Lugares):
 *   /app?c=<conversation_id>  abre esa conversación en el área de chat.
 * Para abrir un chat 1:1 desde código cliente: `useShell().openDirect(userId)`
 * (de '@/components/oldi/shell-context').
 *
 * /app/places (agente Lugares) se renderiza en el área principal; en desktop la
 * columna de contactos se oculta allí para dar espacio al mapa.
 */
import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { createClient } from '@/lib/supabase/server'
import { MessengerShell } from '@/components/oldi/messenger-shell'
import { ShellProvider } from '@/components/oldi/shell-context'
import { fetchContacts, fetchConversations } from '@/components/oldi/shell-data'
import { PROFILE_COLUMNS, type Profile } from '@/components/oldi/types'

async function ShellLoader({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const uid = claims?.claims?.sub
  if (!uid) redirect('/login?next=/app')

  // Perfil, contactos y conversaciones en paralelo: el shell llega ya poblado.
  const [{ data: me }, contacts, conversations] = await Promise.all([
    supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', uid).single(),
    fetchContacts(supabase, uid),
    fetchConversations(supabase, uid),
  ])
  if (!me) redirect('/login?stale=1')

  return (
    <ShellProvider initialMe={me as Profile} initialContacts={contacts} initialConversations={conversations}>
      <MessengerShell>{children}</MessengerShell>
    </ShellProvider>
  )
}

export default function AppLayout({ children }: LayoutProps<'/app'>) {
  return (
    <Suspense fallback={<div className="aero-sky flex h-svh items-center justify-center text-slate-500">Conectando…</div>}>
      <ShellLoader>{children}</ShellLoader>
    </Suspense>
  )
}
