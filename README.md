# Oldi Chat 💬

Reimaginamos **Windows Live Messenger** con estilo *Frutiger Aero*: chat 1:1, grupos, perfiles con estado y **Lugares** cercanos (OpenStreetMap + Overpass) donde puedes crear eventos con su propio chat grupal.

Construido en el **Supabase Builder Day Santiago** con Next.js, Supabase (Auth, Postgres, Realtime, Edge Functions) y Vercel.

## Stack
- Next.js (App Router, TypeScript, Tailwind) — web + PWA móvil
- Supabase: Auth (email + contraseña), Postgres con RLS, Realtime para mensajes, Edge Function `places-nearby` que cachea Overpass en Postgres
- Leaflet + OpenStreetMap para el mapa de Lugares
- Vercel para el despliegue

## Desarrollo
```bash
cp .env.example .env.local
npm install
npm run dev
```

Esquema de base de datos: `supabase/migrations/`.
