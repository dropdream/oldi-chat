import { BuddyLogo } from './buddy-logo'

// Ventana estilo login de Messenger: barra de título de vidrio + avatar grande con marco brillante.
export function AuthWindow({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="aero-sky flex min-h-svh items-center justify-center p-4">
      <div className="aero-glass w-full max-w-sm overflow-hidden">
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
