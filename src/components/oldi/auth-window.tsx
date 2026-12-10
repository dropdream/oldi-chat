import { BuddyLogo } from './buddy-logo'

// Ventana estilo login de Messenger: barra de título de vidrio + avatar grande con marco brillante.
export function AuthWindow({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="aero-sky relative flex min-h-svh items-center justify-center overflow-hidden p-4">
      <span aria-hidden className="pointer-events-none absolute -left-10 top-20 size-40 rounded-full border border-white/60 bg-white/25" />
      <span aria-hidden className="pointer-events-none absolute -right-8 bottom-24 size-56 rounded-full border border-white/60 bg-white/20" />
      <div className="aero-glass relative w-full max-w-sm overflow-hidden">
        <div className="aero-titlebar flex items-center gap-2 px-3 py-1.5 text-sm">
          <BuddyLogo size={18} />
          <span>Oldi Chat — {title}</span>
        </div>
        <div className="flex flex-col items-center gap-4 p-6">
          <div className="aero-avatar">
            <div className="flex size-24 items-center justify-center rounded-[9px] bg-gradient-to-b from-white to-sky-100">
              <BuddyLogo size={72} />
            </div>
          </div>
          {children}
        </div>
      </div>
    </main>
  )
}
