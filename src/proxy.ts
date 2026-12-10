import { type NextRequest } from 'next/server'

import { updateSession } from '@/lib/supabase/proxy'

// Next 16: proxy.ts reemplaza a middleware.ts. Refresca la sesión y protege /app/**.
export async function proxy(request: NextRequest) {
  return await updateSession(request)
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons/|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
