'use client'

import { EmojiPicker } from 'frimousse'
import { Smile } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'
import { STICKERS, fluentUrl } from '@/lib/emoji'

import { ShortcutsPanel } from './shortcuts-panel'

// Botón 😊 con popover: pestaña Emojis (frimousse) y pestaña Stickers (Fluent 3D).
export function EmojiPopover({
  onEmoji,
  onSticker,
}: {
  onEmoji: (emoji: string) => void
  onSticker: (codepoints: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'emojis' | 'stickers' | 'atajos'>('emojis')
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        title="Emojis y stickers"
        aria-label="Emojis y stickers"
        className={cn('aero-btn aero-btn-ghost !px-2.5', open && '!border-aero-blue')}
      >
        <Smile className="size-4" />
      </button>
      {open && (
        <EmojiPanel
          className="absolute bottom-full left-0 mb-2"
          tab={tab}
          setTab={setTab}
          onEmoji={onEmoji}
          onSticker={onSticker}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}

// Panel de emojis/stickers sin botón propio (lo usa la barra de herramientas del chat).
export function EmojiPanel({
  tab,
  setTab,
  onEmoji,
  onSticker,
  onClose,
  className,
}: {
  tab: 'emojis' | 'stickers' | 'atajos'
  setTab: (t: 'emojis' | 'stickers' | 'atajos') => void
  onEmoji: (emoji: string) => void
  onSticker: (codepoints: string) => void
  onClose: () => void
  className?: string
}) {
  return (
    <div
      className={cn(
        'aero-glass z-30 flex h-[360px] w-[320px] max-w-[calc(100vw-24px)] flex-col overflow-hidden !bg-white/95',
        className,
      )}
    >
      <div className="flex gap-1 border-b border-slate-200/70 p-1.5">
        {(['emojis', 'stickers', 'atajos'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              'flex-1 rounded-lg py-1 text-xs font-semibold',
              tab === t ? 'bg-aero-blue text-white' : 'text-slate-600 hover:bg-sky-50',
            )}
          >
            {t === 'emojis' ? 'Emojis' : t === 'stickers' ? 'Stickers' : 'Atajos MSN'}
          </button>
        ))}
      </div>
      {tab === 'atajos' ? (
        <ShortcutsPanel onInsert={onEmoji} />
      ) : tab === 'emojis' ? (
        <EmojiPicker.Root
          locale="es"
          columns={8}
          onEmojiSelect={({ emoji }) => onEmoji(emoji)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <EmojiPicker.Search
            placeholder="Buscar emoji…"
            className="mx-2 mt-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-aero-blue"
          />
          <div className="relative flex min-h-0 flex-1 flex-col">
          {/* Sombra superior del área con scroll */}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 h-2 bg-gradient-to-b from-[rgba(10,61,145,0.14)] to-transparent" />
          <EmojiPicker.Viewport className="relative min-h-0 flex-1 outline-none">
            <EmojiPicker.Loading className="absolute inset-0 flex items-center justify-center text-sm text-slate-400">
              Cargando…
            </EmojiPicker.Loading>
            <EmojiPicker.Empty className="absolute inset-0 flex items-center justify-center text-sm text-slate-400">
              Sin resultados
            </EmojiPicker.Empty>
            <EmojiPicker.List
              className="pb-2 select-none"
              components={{
                CategoryHeader: ({ category, ...props }) => (
                  <div
                    className="bg-white/95 px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-aero-blue-dark uppercase"
                    {...props}
                  >
                    {category.label}
                  </div>
                ),
                Row: ({ children, ...props }) => (
                  <div className="scroll-my-1.5 px-1.5" {...props}>
                    {children}
                  </div>
                ),
                Emoji: ({ emoji, ...props }) => (
                  <button
                    className="flex size-9 items-center justify-center rounded-lg text-xl data-[active]:bg-sky-100"
                    {...props}
                  >
                    {emoji.emoji}
                  </button>
                ),
              }}
            />
          </EmojiPicker.Viewport>
          </div>
        </EmojiPicker.Root>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-4 gap-1 overflow-y-auto p-2">
          {STICKERS.map((cp) => (
            <button
              key={cp}
              type="button"
              onClick={() => {
                onSticker(cp)
                onClose()
              }}
              className="flex items-center justify-center rounded-xl p-1.5 hover:bg-sky-50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={fluentUrl(cp, true)} alt="" loading="lazy" className="size-14" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
