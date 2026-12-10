import { createBrowserClient } from "@supabase/ssr";
import { processLock } from "@supabase/supabase-js";

// Cliente Supabase para componentes del navegador ("use client").
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    // Lock en el proceso (no navigator.locks entre pestañas): evita esperas de hasta 10 s
    // cuando otra pestaña tiene el lock de auth.
    { auth: { lock: processLock } },
  );
}
