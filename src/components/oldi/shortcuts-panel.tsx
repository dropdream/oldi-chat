'use client'

import { CHILEAN_SHORTCUTS, CLASSIC_SHORTCUTS, MORE_SHORTCUTS, fluentUrl, type ShortcutEntry } from '@/lib/emoji'

function Row({ e, onInsert }: { e: ShortcutEntry; onInsert: (text: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onInsert(`${e.code} `)}
      title={e.history ?? `Insertar ${e.code}`}
      className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-sky-50 focus-visible:bg-sky-50 focus-visible:outline-none"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={fluentUrl(e.emoji)} alt="" loading="lazy" className="size-8 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <code className="rounded bg-slate-900/[.07] px-1.5 py-0.5 font-mono text-[13px] font-semibold text-[#0A3D91]">{e.code}</code>
          <span className="truncate text-sm font-medium text-slate-800">{e.meaning}</span>
        </span>
        {e.also && <span className="block truncate text-[11px] text-slate-500">también {e.also.join('  ')}</span>}
        {e.history && <span className="mt-0.5 block text-[11px] leading-snug text-slate-600">{e.history.replace(/^[^:]+:\s*/, '')}</span>}
      </span>
    </button>
  )
}

function Section({ title, items, onInsert }: { title: string; items: ShortcutEntry[]; onInsert: (text: string) => void }) {
  return (
    <section>
      <h3 className="sticky top-0 z-10 bg-white/95 px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-aero-blue-dark uppercase">{title}</h3>
      <div className="px-1.5">
        {items.map((e) => (
          <Row key={e.code} e={e} onInsert={onInsert} />
        ))}
      </div>
    </section>
  )
}

// Pestaña "Atajos MSN": lista cada atajo con su emoticón y significado; un clic inserta el texto del atajo.
export function ShortcutsPanel({ onInsert }: { onInsert: (text: string) => void }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-2">
      <p className="px-3 pt-2 text-[11px] leading-snug text-slate-500">Escribe el atajo en tu mensaje y se verá como emoticón. Toca uno para insertarlo.</p>
      <Section title="Clásicos de MSN" items={CLASSIC_SHORTCUTS} onInsert={onInsert} />
      <Section title="Códigos chilenos" items={CHILEAN_SHORTCUTS} onInsert={onInsert} />
      <Section title="Más atajos" items={MORE_SHORTCUTS} onInsert={onInsert} />
    </div>
  )
}
