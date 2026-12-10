export type Status = 'online' | 'away' | 'busy' | 'offline'

export const STATUS_LABEL: Record<Status, string> = {
  online: 'Disponible',
  away: 'Ausente',
  busy: 'Ocupado',
  offline: 'Desconectado',
}

export const STATUSES = Object.keys(STATUS_LABEL) as Status[]

// Degradado del marco del avatar según el estado (WLM).
export const STATUS_FRAME: Record<Status, [string, string]> = {
  online: ['#22C55E', '#86EFAC'],
  busy: ['#EF4444', '#FCA5A5'],
  away: ['#F59E0B', '#FDE68A'],
  offline: ['#94A3B8', '#CBD5E1'],
}
