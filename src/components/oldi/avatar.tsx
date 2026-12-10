import { Users } from 'lucide-react'

import { cn } from '@/lib/utils'
import { BuddyLogo } from './buddy-logo'
import type { Status } from './status'

// Avatar con marco brillante Aero y punto de estado opcional.
export function Avatar({
  url,
  size = 40,
  status,
  group,
  className,
}: {
  url?: string | null
  size?: number
  status?: Status
  group?: boolean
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
            <BuddyLogo size={size * 0.85} />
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
