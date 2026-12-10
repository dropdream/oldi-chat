"use client";

import { useEffect, useState } from "react";

export const LOGIN_STATUS_KEY = "oldi.loginStatus";
const OPTIONS = [
  ["online", "Disponible", "status-online"],
  ["away", "Ausente", "status-away"],
  ["busy", "Ocupado", "status-busy"],
  ["offline", "Desconectado", "status-offline"],
] as const;

/** Lee el estado elegido en el login (para que Core lo aplique a profiles.status). */
export function readLoginStatus(): string {
  try {
    return localStorage.getItem(LOGIN_STATUS_KEY) || "online";
  } catch {
    return "online";
  }
}

export default function StatusSelect() {
  const [value, setValue] = useState("online");
  useEffect(() => setValue(readLoginStatus()), []);
  const current = OPTIONS.find((o) => o[0] === value) ?? OPTIONS[0];

  return (
    <label className="flex items-center gap-2 text-sm text-[color:var(--aero-text)]">
      <span className="shrink-0">Iniciar sesión como:</span>
      <span className={`status-dot ${current[2]}`} />
      <select
        className="aero-input !w-auto flex-1 !py-1"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          try {
            localStorage.setItem(LOGIN_STATUS_KEY, e.target.value);
          } catch {}
        }}
      >
        {OPTIONS.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}
