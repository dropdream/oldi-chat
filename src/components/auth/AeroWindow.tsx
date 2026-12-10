import Link from "next/link";
import { Doll } from "@/components/landing/Dolls";

/** Marco de ventana estilo Messenger: fondo cielo + ventana de vidrio con barra de título. */
export default function AeroWindow({
  title = "Oldi Chat",
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="aero-sky relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-8">
      <span className="pointer-events-none absolute -left-10 top-20 h-40 w-40 rounded-full bg-white/30 blur-sm" />
      <span className="pointer-events-none absolute -right-8 bottom-24 h-56 w-56 rounded-full bg-white/25 blur-sm" />
      <div className="aero-glass relative w-full max-w-sm overflow-hidden">
        <div className="aero-titlebar flex items-center justify-between px-3 py-1.5 text-sm">
          <span className="flex items-center gap-2">
            <Doll color="green" size={18} /> {title}
          </span>
          <span className="flex gap-1" aria-hidden="true">
            <i className="h-4 w-6 rounded-sm border border-white/70 bg-white/40" />
            <i className="h-4 w-6 rounded-sm border border-white/70 bg-gradient-to-b from-red-300 to-red-600" />
          </span>
        </div>
        <div className="px-6 pb-6 pt-5">
          <div className="mb-4 flex flex-col items-center gap-2">
            <div className="aero-avatar">
              <div className="flex h-24 w-24 items-end justify-center rounded-[9px] bg-gradient-to-b from-[#e6f7ff] to-[#9fd8ff]">
                <Doll color="green" size={86} />
              </div>
            </div>
            <Link href="/" className="text-lg font-extrabold text-[color:var(--aero-blue-dark)]">
              Oldi Chat
            </Link>
          </div>
          {children}
        </div>
      </div>
    </main>
  );
}
