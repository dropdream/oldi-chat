export type Status = 'online' | 'away' | 'busy' | 'offline'

export const STATUS_LABEL: Record<Status, string> = {
  online: 'Disponible',
  away: 'Ausente',
  busy: 'Ocupado',
  offline: 'Desconectado',
}

export const STATUSES = Object.keys(STATUS_LABEL) as Status[]

// Modos que elige el usuario. Disponible/Ausente son automáticos (presencia); Ocupado y Aparecer
// desconectado se mantienen hasta que el usuario los cambie.
export type Mode = 'auto' | 'busy' | 'invisible'
export const MODES: Mode[] = ['auto', 'busy', 'invisible']
export const MODE_LABEL: Record<Mode, string> = {
  auto: 'Automático (Disponible/Ausente)',
  busy: 'Ocupado',
  invisible: 'Aparecer desconectado',
}
export const MODE_DOT: Record<Mode, Status> = { auto: 'online', busy: 'busy', invisible: 'offline' }

// Color del texto del estado (contraste AA sobre blanco).
export const STATUS_TEXT: Record<Status, string> = {
  online: 'text-green-700',
  away: 'text-amber-700',
  busy: 'text-red-600',
  offline: 'text-slate-500',
}

// «Ausente · Deployando en Vercel…» (tooltips y textos planos).
export function statusLine(status: Status, personal?: string | null) {
  return personal ? `${STATUS_LABEL[status]} · ${personal}` : STATUS_LABEL[status]
}

// Degradado del marco del avatar según el estado (WLM).
export const STATUS_FRAME: Record<Status, [string, string]> = {
  online: ['#22C55E', '#86EFAC'],
  busy: ['#EF4444', '#FCA5A5'],
  away: ['#F59E0B', '#FDE68A'],
  offline: ['#94A3B8', '#CBD5E1'],
}
