import { Users } from 'lucide-react'

import { cn } from '@/lib/utils'
import type { Status } from './status'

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
  return (
    <span className={cn('relative inline-block shrink-0', className)}>
      <span className="aero-avatar block" style={{ padding: size > 48 ? 4 : 2, borderRadius: size > 48 ? 14 : 9 }}>
        <span
          className="flex items-center justify-center overflow-hidden bg-gradient-to-b from-white to-sky-100"
          style={{ width: size, height: size, borderRadius: size > 48 ? 10 : 7 }}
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
      {status && (
        <span
          className={`status-dot status-${status} absolute -right-1 -bottom-1`}
          style={size > 48 ? { width: 16, height: 16 } : undefined}
        />
      )}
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
