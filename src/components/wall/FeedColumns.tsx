'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

import { categoryEmoji, categoryLabel } from '@/components/places/categories'
import { createClient } from '@/lib/supabase/client'
import type { FeedSort } from './FeedList'
import { useUnseenMentions } from '@/components/social/mentions-store'
import { Card, km, useLocation } from './WallSidebar'

const OPTIONS: { value: FeedSort; label: string }[] = [
  { value: 'relevancia', label: 'Relevancia' },
  { value: 'nuevos', label: 'Más nuevos primero' },
  { value: 'viejos', label: 'Más viejos primero' },
  { value: 'seguidos', label: 'Seguidos' },
  { value: 'menciones', label: 'Menciones' },
]
const STORE = 'oldi:feed-orden'

const isSort = (v: string | null): v is FeedSort => !!v && OPTIONS.some((o) => o.value === v)

// Orden activo: ?orden= (URL) → localStorage → relevancia.
export function useFeedSort(): [FeedSort, (s: FeedSort) => void] {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const fromUrl = params.get('orden')
  const [stored, setStored] = useState<string | null>(null)
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStored(localStorage.getItem(STORE))
    } catch {
      // sin almacenamiento
    }
  }, [])
  const sort: FeedSort = isSort(fromUrl) ? fromUrl : isSort(stored) ? stored : 'relevancia'
  const set = (s: FeedSort) => {
    // «Menciones» es una vista puntual: no se guarda como orden por defecto del feed.
    if (s !== 'menciones') {
      try {
        localStorage.setItem(STORE, s)
      } catch {
        // ignorar
      }
      setStored(s)
    }
    const next = new URLSearchParams(params.toString())
    next.set('orden', s)
    router.replace(`${pathname}?${next.toString()}`, { scroll: false })
  }
  return [sort, set]
}

// Columna izquierda (escritorio): radios. En móvil: chips horizontales arriba.
export function SortPanel({ sort, onChange, variant }: { sort: FeedSort; onChange: (s: FeedSort) => void; variant: 'radios' | 'chips' }) {
  const unseen = useUnseenMentions()
  const badge = (v: FeedSort) =>
    v === 'menciones' && unseen > 0 ? (
      <span aria-label={`${unseen} menciones nuevas`} className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] leading-5 font-bold text-white">
        {unseen}
      </span>
    ) : null
  return variant === 'radios' ? (
      <fieldset className="rounded-2xl border border-white/70 bg-white/60 p-4 shadow-sm backdrop-blur-xl">
        <legend className="sr-only">Ordenar publicaciones</legend>
        <h2 className="mb-2 text-sm font-bold text-slate-900">Ordenar</h2>
        <div className="flex flex-col gap-1">
          {OPTIONS.map((o) => (
            <label
              key={o.value}
              className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-700 hover:bg-white/80 has-[:checked]:bg-blue-50 has-[:checked]:font-semibold has-[:checked]:text-blue-700 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-blue-600"
            >
              <input type="radio" name="orden" value={o.value} checked={sort === o.value} onChange={() => onChange(o.value)} className="accent-blue-600" />
              {o.label}
              {badge(o.value)}
            </label>
          ))}
        </div>
      </fieldset>
  ) : (
      <div role="radiogroup" aria-label="Ordenar publicaciones" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={sort === o.value}
            onClick={() => onChange(o.value)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
              sort === o.value ? 'border-blue-600 bg-blue-600 font-semibold text-white' : 'border-sky-100 bg-white/80 text-slate-700'
            }`}
          >
            {o.label}
            {badge(o.value)}
          </button>
        ))}
      </div>
  )
}

type Loc = { lat: number; lon: number }
type SponsoredEv = { id: string; title: string; starts_at: string; sponsor_name: string | null; conversation_id: string | null; place: { name: string; lat: number; lon: number } | null }

function SponsoredEvents({ loc }: { loc: Loc | null }) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [events, setEvents] = useState<SponsoredEv[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('events')
      .select('id, title, starts_at, sponsor_name, conversation_id, place:places(name, lat, lon)')
      .eq('sponsored', true)
      .gte('starts_at', new Date().toISOString())
      .order('starts_at')
      .limit(20)
      .then(({ data }) => setEvents((data ?? []) as unknown as SponsoredEv[]))
  }, [supabase])

  const list = useMemo(() => {
    if (!events) return null
    const d = (e: SponsoredEv) => (loc && e.place ? km(loc, e.place) : 0)
    return [...events].sort((a, b) => d(a) - d(b)).slice(0, 2)
  }, [events, loc])

  const join = async (id: string) => {
    setBusy(id)
    const { data, error } = await supabase.rpc('join_event', { ev: id })
    setBusy(null)
    if (!error && data) router.push(`/app?c=${data}`)
  }

  return (
    <Card title="Eventos patrocinados" dense>
      {list === null ? (
        <p className="text-sm text-slate-400">Buscando…</p>
      ) : list.length === 0 ? (
        <p className="text-sm text-slate-500">No hay eventos patrocinados por ahora.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map((e) => (
            <li key={e.id} className="flex items-center gap-2 rounded-xl bg-white/70 p-2">
              <div className="min-w-0 flex-1">
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Patrocinado{e.sponsor_name ? ` · ${e.sponsor_name}` : ''}</span>
                <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">{e.title}</p>
                <p className="truncate text-xs text-slate-500">
                  {e.place?.name} · {new Date(e.starts_at).toLocaleString('es', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
              {e.conversation_id && (
                <button
                  onClick={() => join(e.id)}
                  disabled={busy === e.id}
                  className="shrink-0 rounded-full bg-blue-600 px-3 py-1 text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50"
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

type TrendPlace = { id: string; name: string; category: string; dist_km: number; events: number; members: number }

function TrendingPlaces({ loc }: { loc: Loc | null }) {
  const supabase = useMemo(() => createClient(), [])
  const [places, setPlaces] = useState<TrendPlace[] | null>(null)
  useEffect(() => {
    if (!loc) return
    supabase
      .rpc('trending_places', { lat: Math.round(loc.lat * 1000) / 1000, lon: Math.round(loc.lon * 1000) / 1000, radius_km: 3 })
      .then(({ data }) => setPlaces((data ?? []) as TrendPlace[]))
  }, [supabase, loc])

  return (
    <Card title="Lugares en tendencia cerca de ti" dense>
      {places === null ? (
        <p className="text-sm text-slate-400">Buscando…</p>
      ) : places.length === 0 ? (
        <p className="text-sm text-slate-500">Sin actividad en lugares a 3 km.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {places.slice(0, 3).map((p) => (
            <li key={p.id}>
              <Link
                href={`/app/places?lugar=${encodeURIComponent(p.id)}`}
                className="flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-white/80 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <span className="text-xl" aria-hidden>
                  {categoryEmoji(p.category)}
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm text-slate-900">{p.name}</b>
                  <span className="block truncate text-xs text-slate-500">
                    {categoryLabel(p.category)} · {p.dist_km < 1 ? `${Math.round(p.dist_km * 1000)} m` : `${p.dist_km.toFixed(1)} km`} · {p.events} {p.events === 1 ? 'evento' : 'eventos'}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function TrendingHashtags() {
  const supabase = useMemo(() => createClient(), [])
  const [tags, setTags] = useState<{ tag: string; uses: number }[] | null>(null)
  useEffect(() => {
    supabase.rpc('trending_tags').then(({ data }) => setTags((data ?? []) as { tag: string; uses: number }[]))
  }, [supabase])
  return (
    <Card title="Hashtags en tendencia" dense>
      {tags === null ? (
        <p className="text-sm text-slate-400">Cargando…</p>
      ) : tags.length === 0 ? (
        <p className="text-sm text-slate-500">Aún no hay hashtags en tendencia.</p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {tags.slice(0, 5).map((t, i) => (
            <li key={t.tag}>
              <Link
                href={`/app/tag/${encodeURIComponent(t.tag)}`}
                className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-sm hover:bg-white/80 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <span className="w-4 text-xs text-slate-400">{i + 1}</span>
                <span className="flex-1 truncate font-medium text-blue-600">#{t.tag}</span>
                <span className="text-xs text-slate-500">
                  {t.uses} {t.uses === 1 ? 'uso' : 'usos'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function FeedSidebar() {
  const loc = useLocation()
  return (
    <aside className="flex w-full flex-col gap-3 lg:sticky lg:top-0 lg:max-h-[calc(100dvh-4rem)] lg:w-80 lg:shrink-0 lg:self-start lg:overflow-y-auto lg:pr-1 lg:[scrollbar-width:thin]">
      <SponsoredEvents loc={loc} />
      <TrendingPlaces loc={loc} />
      <TrendingHashtags />
    </aside>
  )
}
