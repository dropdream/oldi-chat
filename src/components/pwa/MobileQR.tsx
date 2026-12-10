"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Smartphone, X } from "lucide-react";

/** Botón discreto (solo escritorio) que abre un modal con QR para abrir /app en el móvil. */
export default function MobileQR() {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");

  useEffect(() => {
    setUrl(`${window.location.origin}/app`);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="hidden border-t border-white/60 px-3 py-2 md:block">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-sky-800 transition hover:bg-white/70"
      >
        <Smartphone className="size-4" /> Inicia con tu celular
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Inicia con tu celular"
        >
          <div
            className="relative w-full max-w-sm rounded-3xl border border-white/80 bg-white/85 p-6 text-slate-900 shadow-2xl shadow-blue-900/20 backdrop-blur-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute top-3 right-3 rounded-full p-1.5 text-slate-500 hover:bg-sky-100"
              aria-label="Cerrar"
            >
              <X className="size-4" />
            </button>
            <h2 className="mb-4 text-center text-lg font-bold text-[#0A3D91]">Inicia con tu celular</h2>
            <div className="mx-auto w-fit rounded-2xl border border-sky-200 bg-white p-3 shadow-sm">
              {url ? <QRCodeSVG value={url} size={176} fgColor="#0A3D91" bgColor="#FFFFFF" level="M" /> : <div className="size-44" />}
            </div>
            <ol className="mt-5 grid gap-2.5 text-sm text-slate-700">
              {[
                "Escanea el código con la cámara de tu celular.",
                "Ábrelo en tu navegador e inicia sesión.",
                "Agrégala a tu pantalla de inicio: en iPhone, Compartir › Agregar a inicio; en Android, Instalar app.",
              ].map((t, i) => (
                <li key={i} className="flex gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#0B5FFF] text-xs font-bold text-white">
                    {i + 1}
                  </span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
