export type Status = 'online' | 'away' | 'busy' | 'offline'

export const STATUS_LABEL: Record<Status, string> = {
  online: 'Disponible',
  away: 'Ausente',
  busy: 'Ocupado',
  offline: 'Desconectado',
}

export const STATUSES = Object.keys(STATUS_LABEL) as Status[]
