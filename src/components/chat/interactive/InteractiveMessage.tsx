'use client'

import type { Profile } from '@/components/oldi/types'
import { PollCard } from './PollCard'
import { RaffleCard } from './RaffleCard'

// Renderiza mensajes kind='poll' | 'raffle' (el id viaja en attachment.poll_id / attachment.raffle_id).
export function InteractiveMessage({
  kind,
  attachment,
  meId,
  members,
}: {
  kind: 'poll' | 'raffle'
  attachment: unknown
  meId: string
  members: Map<string, Profile>
}) {
  const a = (attachment ?? {}) as { poll_id?: string; raffle_id?: string }
  if (kind === 'poll' && a.poll_id) return <PollCard pollId={a.poll_id} meId={meId} members={members} />
  if (kind === 'raffle' && a.raffle_id) return <RaffleCard raffleId={a.raffle_id} meId={meId} members={members} />
  return null
}
