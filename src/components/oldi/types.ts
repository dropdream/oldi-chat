import type { Attachment } from '@/lib/media/types'
import type { Status } from './status'

export type Profile = {
  id: string
  username: string
  display_name: string
  avatar_url: string | null
  status: Status
  personal_message: string | null
  /** Modo elegido: automático (Disponible/Ausente), Ocupado o Aparecer desconectado. */
  status_mode?: StatusMode
  last_seen_at?: string | null
}

export type StatusMode = 'auto' | 'busy' | 'invisible'

export type ConversationSummary = {
  id: string
  type: 'direct' | 'group'
  name: string | null
  place_id: string | null
  last_message_at: string
  members: Profile[]
  /** Grupos: imagen, banner de la cabecera (imagen o color de la paleta) y creador. */
  avatar_url?: string | null
  banner_url?: string | null
  banner_color?: string | null
  created_by?: string | null
}

export type Message = {
  id: number
  conversation_id: string
  sender_id: string | null
  body: string
  kind: 'text' | 'nudge' | 'system' | 'sticker' | 'image' | 'video' | 'file' | 'audio' | 'poll' | 'raffle'
  attachment?: Attachment | null
  created_at: string
}

export const PROFILE_COLUMNS = 'id, username, display_name, avatar_url, status, personal_message, status_mode, last_seen_at'
