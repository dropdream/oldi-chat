'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { shortcutInfo } from '@/lib/emoji'

import { FluentEmoji } from './rich-text'

// Emoji de un atajo (":)", "1313", "k9"…). Los códigos con historia (chilenos) muestran un tooltip al pasar el
// mouse, al enfocar con teclado o al mantener presionado en móvil; los clásicos usan el `title` nativo.
export function ShortcutEmoji({ shortcut, emoji, size, pop }: { shortcut: string; emoji: string; size: string; pop?: boolean }) {
  const info = shortcutInfo(shortcut)
  const id = useId()
  const ref = useRef<HTMLSpanElement>(null)
  const press = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [tip, setTip] = useState<{ x: number; y: number; below: boolean } | null>(null)

  const clearTimers = () => {
    if (press.current) clearTimeout(press.current)
    if (hide.current) clearTimeout(hide.current)
  }
  useEffect(() => clearTimers, [])

  const open = useCallback(() => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const x = Math.min(window.innerWidth - 130, Math.max(130, r.left + r.width / 2))
    setTip({ x, y: r.top > 90 ? r.top - 8 : r.bottom + 8, below: r.top <= 90 })
  }, [])
  const close = useCallback(() => setTip(null), [])

  if (!info.history) {
    return (
      <span title={info.title}>
        <FluentEmoji emoji={emoji} size={size} pop={pop} alt={info.label} />
      </span>
    )
  }

  return (
    <>
      <span
        ref={ref}
        tabIndex={0}
        aria-describedby={tip ? id : undefined}
        className="cursor-help rounded outline-none focus-visible:ring-2 focus-visible:ring-[#0B5FFF]"
        style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
        onMouseEnter={open}
        onMouseLeave={close}
        onFocus={open}
        onBlur={close}
        onKeyDown={(e) => e.key === 'Escape' && close()}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') return
          clearTimers()
          press.current = setTimeout(() => {
            open()
            hide.current = setTimeout(close, 4000)
          }, 400)
        }}
        onPointerUp={() => press.current && clearTimeout(press.current)}
        onPointerCancel={() => press.current && clearTimeout(press.current)}
      >
        <FluentEmoji emoji={emoji} size={size} pop={pop} alt={info.label} />
      </span>
      {tip &&
        createPortal(
          <div
            id={id}
            role="tooltip"
            className="pointer-events-none fixed z-[80] max-w-[16rem] rounded-xl bg-[#0A3D91] px-3 py-2 text-xs leading-snug font-medium text-white shadow-lg"
            style={{ left: tip.x, top: tip.y, transform: tip.below ? 'translateX(-50%)' : 'translate(-50%, -100%)' }}
          >
            {info.history}
          </div>,
          document.body,
        )}
    </>
  )
}
