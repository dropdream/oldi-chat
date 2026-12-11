'use client'

import { useSearchParams } from 'next/navigation'

import { BuddyLogo } from '@/components/oldi/buddy-logo'
import { Conversation } from '@/components/oldi/conversation'
import { SuggestedGroups } from '@/components/interests/SuggestedGroups'

export default function AppHome() {
  const c = useSearchParams().get('c')
  if (c) return <Conversation key={c} conversationId={c} />
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-slate-500">
      <BuddyLogo size={88} />
      <h1 className="text-xl font-semibold text-aero-blue-dark">Bienvenido a Oldi Chat</h1>
      <p className="max-w-xs text-sm">Elige un contacto o un grupo para empezar a conversar.</p>
      <div className="w-full max-w-md text-left"><SuggestedGroups /></div>
    </div>
  )
}
