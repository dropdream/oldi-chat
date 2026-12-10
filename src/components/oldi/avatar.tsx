import { Users } from 'lucide-react'

import { cn } from '@/lib/utils'
import { STATUS_FRAME, type Status } from './status'

// Seis tonos azul/celeste/turquesa; el degradado se deriva del usuario para que cada monograma sea estable.
const TONES = ['#0B5FFF', '#2F7BFF', '#38BDF8', '#06B6D4', '#6366F1', '#0EA5E9']

function hashOf(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] ?? '').slice(0, 2)
  return letters.toUpperCase() || '?'
}

// Avatar con marco brillante Aero y punto de estado opcional.
export function Avatar({
  url,
  size = 40,
  status,
  group,
  name,
  seed,
  className,
}: {
  url?: string | null
  size?: number
  status?: Status
  group?: boolean
  /** Nombre para las iniciales del avatar por defecto. */
  name?: string | null
  /** Usuario (username) del que se deriva el color del monograma. */
  seed?: string | null
  className?: string
}) {
  // Con estado, el marco toma su color (#6 UI/UX); el punto solo se mantiene en tamaños pequeños.
  const frame = status ? STATUS_FRAME[status] : null
  const big = size > 48
  const radius = big ? 14 : size > 32 ? 12 : 9
  return (
    <span className={cn('relative inline-block shrink-0', className)}>
      <span
        className={cn('block', !frame && 'aero-avatar')}
        style={{
          padding: frame ? (size > 32 ? 3 : 2) : big ? 4 : 2,
          borderRadius: radius,
          transition: 'background 0.3s, box-shadow 0.3s',
          ...(frame
            ? {
                background: `linear-gradient(135deg, ${frame[0]}, ${frame[1]})`,
                boxShadow: `0 4px 12px -4px ${frame[0]}88`,
              }
            : {}),
        }}
      >
        <span
          className="flex items-center justify-center overflow-hidden bg-gradient-to-b from-white to-sky-100"
          style={{
            width: size,
            height: size,
            borderRadius: radius - 3,
            ...(frame ? { boxShadow: 'inset 0 0 0 2px #fff', outline: '2px solid #fff', outlineOffset: -2 } : {}),
            ...(status === 'offline' ? { opacity: 0.6, filter: 'grayscale(.4)' } : {}),
          }}
        >
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" className="size-full object-cover" />
          ) : group ? (
            <Users className="text-aero-blue" style={{ width: size * 0.6, height: size * 0.6 }} />
          ) : (
            <Monogram name={name ?? seed ?? ''} seed={seed ?? name ?? ''} size={size} />
          )}
        </span>
      </span>
      {status && size <= 32 && <span className={`status-dot status-${status} absolute -right-1 -bottom-1`} />}
    </span>
  )
}

function Monogram({ name, seed, size }: { name: string; seed: string; size: number }) {
  const h = hashOf(seed || name)
  const from = TONES[h % TONES.length]
  const to = TONES[(h + 2) % TONES.length]
  return (
    <span
      className="flex size-full items-center justify-center font-semibold text-white select-none"
      style={{ background: `linear-gradient(135deg, ${from}, ${to})`, fontSize: Math.max(10, size * 0.4) }}
      aria-hidden
    >
      {name || seed ? initialsOf(name || seed) : '💬'}
    </span>
  )
}
