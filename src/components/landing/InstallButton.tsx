"use client";

import { useEffect, useState } from "react";
import styles from "./landing.module.css";

type BIPEvent = Event & { prompt: () => Promise<void> };

export default function InstallButton({ className }: { className?: string }) {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [hint, setHint] = useState(false);

  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
    };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  return (
    <div>
      <button
        type="button"
        className={className ?? styles.btnGreen}
        onClick={async () => {
          if (evt) {
            await evt.prompt();
            setEvt(null);
          } else setHint(true);
        }}
      >
        Instalar app
      </button>
      {hint && (
        <p className={styles.hint}>
          Abre el menú de tu navegador y elige «Añadir a pantalla de inicio» (en iPhone: Compartir → Añadir a inicio).
        </p>
      )}
    </div>
  );
}
