'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

import { useNicknameByUsername } from '@/components/contacts/nickname-by-username'
import { useShell } from '@/components/oldi/shell-context'
import { createClient } from '@/lib/supabase/client'
import { Trending } from './ProfileWall'

export const SANTIAGO = { lat: -33.4489, lon: -70.6693 }
const RADIUS_KM = 3
const STATUS_COLOR: Record<string, string> = { online: '#22c55e', away: '#facc15', busy: '#ef4444', offline: '#94a3b8' }

export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

export function useLocation() {
  const [loc, setLoc] = useState<{ lat: number; lon: number } | null>(null)
  useEffect(() => {
    if (!navigator.geolocation) return setLoc(SANTIAGO)
    navigator.geolocation.getCurrentPosition(
      (p) => setLoc({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => setLoc(SANTIAGO),
      { timeout: 4000, maximumAge: 600000 },
    )
  }, [])
  return loc
}

export function Card({ title, children, dense }: { title: string; children: React.ReactNode; dense?: boolean }) {
  return (
    <section className={`rounded-2xl border border-white/70 bg-white/60 shadow-sm backdrop-blur-xl ${dense ? 'p-3' : 'p-4'}`}>
      <h3 className={`${dense ? 'mb-1.5' : 'mb-2'} text-sm font-bold text-slate-900`}>{title}</h3>
      {children}
    </section>
  )
}

type Ev = { id: string; title: string; starts_at: string; conversation_id: string | null; place: { name: string; lat: number; lon: number } | null }

function NearbyEvents({ loc }: { loc: { lat: number; lon: number } | null }) {
  const supabase = useMemo(() => createClient(), [])
  const { me } = useShell()
  const router = useRouter()
  const [events, setEvents] = useState<Ev[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    if (!loc) return
    supabase
      .from('events')
      .select('id, title, starts_at, conversation_id, place:places(name, lat, lon)')
      .neq('created_by', me.id)
      .gte('starts_at', new Date().toISOString())
      .order('starts_at')
      .limit(50)
      .then(({ data }) => {
        const list = ((data ?? []) as unknown as Ev[]).filter((e) => e.place && km(loc, e.place) <= RADIUS_KM)
        setEvents(list.slice(0, 5))
      })
  }, [supabase, loc, me.id])

  const join = async (id: string) => {
    setBusy(id)
    const { data, error } = await supabase.rpc('join_event', { ev: id })
    setBusy(null)
    if (!error && data) router.push(`/app?c=${data}`)
  }

  return (
    <Card title="Eventos cerca">
      {events === null ? (
        <p className="text-sm text-slate-400">Buscando…</p>
      ) : events.length === 0 ? (
        <p className="text-sm text-slate-500">No hay eventos próximos a {RADIUS_KM} km.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {events.map((e) => (
            <li key={e.id} className="rounded-xl bg-white/70 p-2.5">
              <p className="truncate text-sm font-semibold text-slate-900">{e.title}</p>
              <p className="truncate text-xs text-slate-500">
                {e.place?.name} · {new Date(e.starts_at).toLocaleString('es', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </p>
              {e.conversation_id && (
                <button
                  onClick={() => join(e.id)}
                  disabled={busy === e.id}
                  className="mt-1.5 rounded-full bg-blue-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Unirse
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

type Person = { username: string; status: string }

function PeopleNearby({ loc }: { loc: { lat: number; lon: number } | null }) {
  const supabase = useMemo(() => createClient(), [])
  const nickOf = useNicknameByUsername()
  const { me } = useShell()
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [people, setPeople] = useState<Person[]>([])

  useEffect(() => {
    supabase
      .from('user_locations')
      .select('user_id')
      .eq('user_id', me.id)
      .maybeSingle()
      .then(({ data }) => setEnabled(!!data))
  }, [supabase, me.id])

  useEffect(() => {
    if (!enabled || !loc) return
    supabase
      .rpc('nearby_users', { lat: Math.round(loc.lat * 100) / 100, lon: Math.round(loc.lon * 100) / 100, radius_km: RADIUS_KM })
      .then(({ data }) => setPeople(((data ?? []) as Person[]).filter((p) => p.status !== 'offline')))
  }, [supabase, enabled, loc])

  return (
    <Card title="Personas cerca conectadas">
      {enabled === null ? (
        <p className="text-sm text-slate-400">Cargando…</p>
      ) : !enabled ? (
        <Link href="/app/places" className="text-sm font-medium text-blue-600 hover:underline">
          Activa «Personas cerca» en Lugares
        </Link>
      ) : people.length === 0 ? (
        <p className="text-sm text-slate-500">Nadie conectado cerca por ahora.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {people.map((p) => (
            <li key={p.username}>
              <Link href={`/app/u/${p.username}`} className="flex items-center gap-2 text-sm text-slate-800 hover:underline">
                <span className="size-2.5 rounded-full" style={{ background: STATUS_COLOR[p.status] ?? '#94a3b8' }} />
                {nickOf(p.username) ? <>{nickOf(p.username)} <span className="text-xs text-slate-500">@{p.username}</span></> : <>@{p.username}</>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function WallSidebar() {
  const loc = useLocation()
  return (
    <aside className="flex w-full flex-col gap-4 lg:w-80 lg:shrink-0">
      <Card title="Tendencias">
        <div className="[&>div]:border-0 [&>div]:bg-transparent [&>div]:p-0 [&_h3]:hidden">
          <Trending />
        </div>
      </Card>
      <NearbyEvents loc={loc} />
      <PeopleNearby loc={loc} />
    </aside>
  )
}
