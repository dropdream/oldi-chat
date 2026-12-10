// Utilidades compartidas de scripts/demo. Nunca imprimir ni guardar la service role key.
import { createClient } from "@supabase/supabase-js";

export const PROJECT_REF = "exlkoegucyfebrpmbywn";
export const KEEP_USERNAMES = ["dprdrm", "Tiare"];
export const KEEP_USERNAME = KEEP_USERNAMES[0];
export const DEMO_PASSWORD = "BuilderDay2026!";
export const UDP = { lat: -33.4497, lon: -70.6614 };

export function adminClient() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? `https://${PROJECT_REF}.supabase.co`;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    console.error("Falta SUPABASE_SERVICE_ROLE_KEY en el entorno (no la escribas en archivos).");
    process.exit(1);
  }
  return { url, admin: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) };
}

export async function listAllUsers(admin) {
  const out = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    out.push(...data.users);
    if (data.users.length < 200) break;
  }
  return out;
}

export const isDemo = (u) => u.user_metadata?.demo === true;
