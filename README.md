# Oldi Chat 💬

**Messenger reimaginado para 2026**: chats y grupos en tiempo real, zumbidos, estados, muro, lugares cercanos y mucho más, con el alma de los mensajeros de siempre y un diseño limpio en azules.

[![Hecho en Supabase Builder Day Santiago](https://img.shields.io/badge/Hecho%20en-Supabase%20Builder%20Day%20Santiago-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)](https://nextjs.org)
[![Desplegado en Vercel](https://img.shields.io/badge/Vercel-producci%C3%B3n-black?logo=vercel)](https://oldi-chat.vercel.app)

- 🌐 **Producción:** <https://oldi-chat.vercel.app>
- 📦 **Repositorio:** <https://github.com/dropdream/oldi-chat>

---

## Funcionalidades

**Cuenta y presencia**
- Registro y login con **correo** o **sin correo** (solo usuario y contraseña).
- **Estados** (disponible, ausente, ocupado, desconectado) y **mensaje personal** editable en línea.
- **Perfil** con avatar (subida a Storage) y monograma por defecto.
- Recuperar y actualizar contraseña.

**Mensajería**
- **Contactos** (búsqueda por usuario o correo) y **chat 1:1** en tiempo real.
- **Grupos** con miembros añadibles después.
- Indicador **«escribiendo…»**, no leídos y estado de los contactos en vivo.
- **Zumbido** que sacude la ventana, con sonido.
- **Emojis Fluent 3D**, atajos de texto estilo MSN (`:)`, `;)`, `:D`…) y **stickers**.
- Barra de herramientas estilo Windows Live Messenger.
- **Adjuntos** de imagen, video y archivo, comprimidos en el navegador antes de subirse.
- **Notas de voz** y mensajes de audio.
- **Encuestas** y **sorteos** dentro de chats y grupos.
- **Juegos**: acceso a SupaHappiness desde el chat (se abre en pestaña nueva); más juegos, próximamente.
- **Estoy escuchando** (Spotify): conecta tu cuenta en el perfil y tus contactos ven «🎵 Canción — Artista» en la lista, en el chat 1:1 y en tu perfil; interruptor «Mostrar lo que escucho» y respeto a bloqueos en la base de datos. OAuth Authorization Code + PKCE en Edge Functions (`spotify-connect`, `spotify-callback`, `now-playing`, `music`); el refresh token se guarda cifrado (AES-GCM) en una tabla sin acceso para clientes; la app consulta cada ~30 s solo mientras está visible. YouTube y otras apps: próximamente (app de PC o extensión). Nota: mientras la app de Spotify esté en modo desarrollo, solo pueden conectarse las cuentas agregadas en *User Management* del dashboard de Spotify.

**Muro (tipo X)**
- Publicaciones de hasta **250 caracteres**, **hashtags**, **tendencias**, **likes** y **repost** (con comentario).
- **Compartir publicaciones a un chat**.
- **Feed global**, página por hashtag y muro por usuario.
- Encuestas y sorteos también en el muro.

**Lugares y personas**
- **Lugares** cercanos en un mapa (datos de OpenStreetMap importados a Supabase, mapa vectorial con estilo propio de Oldi sobre OpenFreeMap, claro y oscuro, con respaldo automático a OpenStreetMap raster).
- **Eventos** en un lugar, con **chat grupal** del evento al que te puedes unir.
- **Personas cerca**: opt-in, con ubicación redondeada a 2 decimales (~1 km) y que expira a las 24 h.
- **Intereses y grupos sugeridos**: define tus intereses en el perfil; los grupos también definen los suyos (opción "Intereses del grupo" en el chat grupal) y la tarjeta "Grupos para ti" sugiere grupos afines para unirte (RPCs `suggested_groups`, `join_suggested_group`, `set_group_interests`).

**App**
- **PWA instalable** (manifest, íconos, service worker) y botón **«Inicia con tu celular»** con **código QR** en el escritorio.
- **Landing** pública con hero, funcionalidades, lugares y preguntas frecuentes.

---

## Stack

| Capa | Tecnología |
| --- | --- |
| Framework | **Next.js 16** (App Router, `proxy.ts`), **React 19**, **TypeScript** |
| Estilos | **Tailwind CSS v4**, tokens propios, Supabase UI Library / **shadcn** + `@base-ui/react` |
| Backend | **Supabase**: Auth, Postgres + RLS, Realtime, Storage, Edge Functions |
| Emojis | **frimousse** (selector) + Fluent Emoji 3D |
| Mapa | **Leaflet** + `react-leaflet` para marcadores y popups; capa base vectorial con **MapLibre GL** (`@maplibre/maplibre-gl-leaflet`) + **OpenFreeMap**, estilo Oldi en `public/map/` (se regenera con `node scripts/build-map-style.mjs`) |
| Otros | `qrcode.react`, `react-dropzone`, `lucide-react` |
| Hosting | **Vercel** (despliegue automático desde `main`) |

---

## Cómo usamos Supabase

### Auth
- Email + contraseña con `@supabase/supabase-js` y **`@supabase/ssr`**; la sesión se refresca en **`src/proxy.ts`** (Next 16 reemplaza `middleware.ts`), que además protege `/app/**`.
- **Cuentas sin correo**: el cliente genera un correo sintético (`<usuario>@anon.oldichat.app`) y marca `anonymous: true` en `user_metadata`; la confirmación por correo está desactivada.
- El trigger `handle_new_user` crea el `profile` a partir de `username` y `display_name` del `user_metadata`.

### Postgres + RLS
Tablas principales (todas con RLS activado):

| Área | Tablas |
| --- | --- |
| Perfiles y contactos | `profiles`, `contacts`, `user_locations` |
| Chat | `conversations`, `conversation_members`, `messages` (`kind`: text, nudge, system, sticker, image, video, file, audio, poll, raffle; `attachment` jsonb) |
| Encuestas y sorteos | `polls`, `poll_options`, `poll_votes`, `raffles`, `raffle_entries` (en chat o en un post) |
| Muro | `posts`, `post_hashtags`, `post_likes` |
| Lugares | `places`, `place_cache_cells`, `events` |

Helpers de seguridad: **`is_member(conv)`** (membresía de una conversación, usado en las políticas de mensajes, encuestas, sorteos y Storage), **`can_view_wall(author)`** y **`post_author(post)`**. Hoy el muro es de lectura global para usuarios autenticados (migración `wall_global_read`); la escritura siempre es del propio usuario.

### RPCs
- `get_or_create_direct(other)`: abre (o crea) el chat 1:1.
- `create_group(group_name, member_ids, place)`: crea un grupo con sus miembros.
- `add_group_members(conv, member_ids)`: añade miembros a un grupo.
- `join_event(ev)`: te une al chat grupal de un evento.
- `find_profile_by_email(email_input)`: busca un perfil por correo para añadir contactos.
- `username_available(u)`: comprueba disponibilidad de usuario (también para anónimos).
- `create_poll`, `vote_poll`, `close_poll`: encuestas de chat.
- `create_raffle`, `join_raffle`, `leave_raffle`, `draw_raffle`: sorteos de chat (el sorteo publica un mensaje de sistema con el ganador).
- `create_post_poll`, `vote_post_poll`, `create_post_raffle`, `join_post_raffle`: encuestas y sorteos del muro.
- `trending_tags()`: los 5 hashtags más usados en 24 h.
- `nearby_users(lat, lon, radius_km)`: personas cerca (solo usuarios con ubicación vigente <24 h).

### Triggers
- `on_auth_user_created` → `handle_new_user`: crea el perfil.
- `messages_touch_conversation` → `touch_conversation`: actualiza `last_message_at`.
- `posts_extract_hashtags` → `extract_post_hashtags`: extrae hashtags de cada post.

### Realtime
- **`postgres_changes`** sobre `messages`, `conversation_members`, `profiles`, `conversations`, `posts`, `post_likes`, `polls`, `poll_votes`, `raffles` y `raffle_entries` (todas en la publicación `supabase_realtime`): mensajes nuevos, estados de contactos, likes, votos y sorteos en vivo.
- **`broadcast`** (canal `conv:<id>`, evento `typing`) para el indicador «escribiendo…», sin pasar por la base de datos.

### Storage
- **`avatars`**: bucket **público**; cada usuario solo escribe en su carpeta `<uid>/…`.
- **`chat-media`**: bucket **privado** (hasta 50 MB por archivo, tipos MIME permitidos incluidos imagen, video y audio); las políticas de lectura y subida exigen ser miembro de la conversación (`is_member`) según la carpeta `<conversation_id>/…`.

### Edge Function `places-nearby`
- Recibe `lat`, `lon`, `radius` (100–3000 m) y `mode` (`auto` | `refresh` para «Buscar acá»); identifica al usuario por su JWT.
- Lee **solo de Supabase** con la RPC `places_near` (PostGIS: columna `geography` + índice GIST, ~30 ms en Santiago centro).
- Los lugares de Chile (~25 k: restaurantes, cafés, bares, parques, museos…) se **importan** del extracto oficial de OpenStreetMap de Geofabrik; ver [`scripts/places/README.md`](scripts/places/README.md) para re-importar cada mes.
- El acceso a **Overpass** queda detrás del secreto `OVERPASS_ENABLED=true` (desactivado: overpass-api.de bloqueó nuestras IPs). Si se activa, solo consulta celdas nuevas, la primera búsqueda de cada usuario y «Buscar acá» (30 min por celda, 10 por usuario y hora), un mirror a la vez.

### Migraciones
Todo el esquema vive en [`supabase/migrations/`](supabase/migrations) (esquema inicial, contactos y avatares, medios, encuestas y sorteos, muro, personas cerca…). Se aplica con `supabase db push`.

---

## Arquitectura

```mermaid
flowchart LR
  U[Navegador / PWA] -->|HTTPS| V[Next.js 16 en Vercel]
  V -->|proxy.ts: sesión con @supabase/ssr| A[Supabase Auth]
  U -->|supabase-js| P[(Postgres + RLS)]
  U <-->|postgres_changes + broadcast| R[Realtime]
  U -->|subida / descarga| S[Storage: avatars, chat-media]
  U -->|invoke| E[Edge Function places-nearby]
  E -->|places_near PostGIS| P
  G[(Extracto OSM de Geofabrik)] -.->|import mensual| P
  P -->|publicación supabase_realtime| R
```

---

## Estructura de carpetas

```text
src/
  app/              rutas App Router: landing, /login, /signup, /auth/*, /app/*
    app/            shell autenticado: chats, muro (/wall, /posts, /tag, /u), lugares, perfil
  components/
    oldi/           shell Messenger, conversación, emojis, avatar
    chat/           medios (imagen, video, audio) y encuestas/sorteos
    wall/           muro: composer, tarjetas, tendencias
    places/         mapa, detalle de lugar, personas cerca
    landing/ auth/ pwa/ ui/
  hooks/ lib/       hooks, clientes Supabase, utilidades de medios y emojis
  proxy.ts          sesión y protección de rutas (Next 16)
supabase/
  migrations/       esquema, RLS, RPCs, Storage
  functions/        places-nearby (Edge Function)
scripts/            íconos PWA y scripts de datos demo
public/             íconos, service worker (sw.js), marca
```

---

## Desarrollo local

Requisitos: Node.js 20+, npm y (opcional) la [Supabase CLI](https://supabase.com/docs/guides/local-development).

```bash
git clone https://github.com/dropdream/oldi-chat.git
cd oldi-chat
npm install
cp .env.example .env.local   # completa tus claves
npm run dev                  # http://localhost:3000
```

Variables de entorno (`.env.local`):

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<tu-proyecto>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<tu-clave-publicable>
```

Con la CLI de Supabase:

```bash
supabase link --project-ref <tu-project-ref>
supabase db push                          # aplica supabase/migrations
supabase functions deploy places-nearby   # despliega la Edge Function
```

Otros comandos: `npm run build`, `npm run start`, `npm run lint`.

### Scripts de datos demo (`scripts/demo/`)
- `cleanup.mjs`: borra usuarios de prueba (modo **dry-run** por defecto; `--yes` para ejecutar) y conserva las cuentas protegidas y los usuarios demo.
- `seed.mjs`: siembra usuarios demo con contactos, chats, un grupo, publicaciones, encuestas, sorteos, un evento y ubicaciones (idempotente).

Ambos requieren la **service role key** de tu proyecto, que debe pasarse **solo por variable de entorno** (`SUPABASE_SERVICE_ROLE_KEY`); nunca la guardes en archivos ni la subas al repositorio.

---

## Créditos y licencias

- Emojis y stickers: [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT), servidos vía `@lobehub/fluent-emoji-3d`.
- Selector de emojis: [frimousse](https://github.com/liveblocks/frimousse) (MIT).
- Componentes base: [Supabase UI Library](https://supabase.com/ui) y [shadcn/ui](https://ui.shadcn.com) (MIT).
- Mapas y lugares: datos © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), bajo licencia [ODbL](https://opendatacommons.org/licenses/odbl/). Teselas vectoriales de [OpenFreeMap](https://openfreemap.org) (MIT) con esquema © [OpenMapTiles](https://openmaptiles.org/), dibujadas con [MapLibre GL JS](https://maplibre.org) (BSD-3-Clause) y [`@maplibre/maplibre-gl-leaflet`](https://github.com/maplibre/maplibre-gl-leaflet) (ISC). Consulta [`NOTICE.md`](NOTICE.md) para más avisos.

---

## Construido con agentes en paralelo

Este proyecto se construyó durante el **Supabase Builder Day Santiago** con varios agentes trabajando en paralelo, cada uno en su propio _worktree_, coordinados con **Pane** y **Claude Code**.
