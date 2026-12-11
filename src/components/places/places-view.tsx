"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, List, LocateFixed, RefreshCw, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  FILTERS, SANTIAGO, categoryEmoji, categoryLabel, formatDistance, formatWhen, groupOf, type FilterKey,
} from "./categories";
import PeopleNearby from "./people-nearby";
import PlaceDetail from "./place-detail";
import type { Bounds, LatLon, Place, PlaceEvent } from "./types";
import "./places.css";

const PlacesMap = dynamic(() => import("./places-map"), {
  ssr: false,
  loading: () => <div className="grid h-full w-full place-items-center bg-[var(--pl-bg)] text-sm">Cargando mapa…</div>,
});

const RADII = [500, 1000, 1500, 3000];
const MAX_MARKERS = 80;

function distanceM(a: LatLon, b: LatLon) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function timeAgo(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "hace 1 día" : `hace ${d} días`;
}

export default function PlacesView() {
  const supabase = useMemo(() => createClient(), []);
  const [me, setMe] = useState<LatLon | null>(null);
  const [center, setCenter] = useState<LatLon>(SANTIAGO);
  const [searchCenter, setSearchCenter] = useState<LatLon>(SANTIAGO);
  const [viewCenter, setViewCenter] = useState<LatLon>(SANTIAGO);
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [radius, setRadius] = useState(1500);
  const [places, setPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flyTo, setFlyTo] = useState<LatLon | null>(null);
  const [tab, setTab] = useState<"places" | "events" | "people">("places");
  const [events, setEvents] = useState<PlaceEvent[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const reqId = useRef(0);
  const lugarId = useSearchParams().get("lugar"); // /app/places?lugar=<id>: abre ese lugar (desde el feed)
  const lugarDone = useRef(false);
  const started = useRef(false);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((msg: string, ms = 3000) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), ms);
  }, []);

  // Lugares desde Supabase; la función consulta OpenStreetMap solo en zonas nuevas, en la primera búsqueda
  // del usuario o con «Buscar acá» (mode 'refresh', limitado a la zona visible).
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const search = useCallback(async (at: LatLon, r: number, mode: "auto" | "refresh" = "auto", area?: Bounds | null) => {
    const id = ++reqId.current;
    setLoading(true);
    showToast(mode === "refresh" ? "Actualizando lugares de esta zona…" : "Buscando lugares cerca…", 60000);
    setSearchCenter(at);
    const { data, error } = await supabase.functions.invoke("places-nearby", {
      body: { lat: at.lat, lon: at.lon, radius: r, mode, ...(mode === "refresh" && area ? { bounds: area } : {}) },
    });
    if (id !== reqId.current) return;
    setLoading(false);
    if (error || !data) {
      showToast("No pudimos cargar los lugares. Reintenta en un momento.");
      return;
    }
    setPlaces(data.places as Place[]);
    setUpdatedAt(data.updatedAt ?? null);
    if (data.notice) showToast(data.notice, 4000);
    else if (data.partial) showToast("OpenStreetMap no respondió para parte de la zona; mostramos lo que ya teníamos.", 4000);
    else setToast(null);
  }, [supabase, showToast]);

  const loadEvents = useCallback(async () => {
    const since = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
    const { data } = await supabase.from("events")
      .select("*, places(name, lat, lon, category), profiles:created_by(display_name)")
      .gte("starts_at", since).order("starts_at").limit(150);
    setEvents((data as PlaceEvent[]) ?? []);
  }, [supabase]);

  // Usuario + geolocalización inicial (fallback: Santiago centro)
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
    const start = (c: LatLon, isMe: boolean) => {
      if (isMe) setMe(c);
      setCenter(c);
      setViewCenter(c);
      search(c, 1500);
    };
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => start({ lat: pos.coords.latitude, lon: pos.coords.longitude }, true),
        () => start(SANTIAGO, false),
        { timeout: 6000, maximumAge: 60000 },
      );
    } else {
      start(SANTIAGO, false);
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [lugarPlace, setLugarPlace] = useState<Place | null>(null);
  useEffect(() => {
    if (!lugarId || lugarDone.current) return;
    lugarDone.current = true;
    supabase.from("places").select("id, name, category, lat, lon, address, tags").eq("id", lugarId).maybeSingle().then(({ data }) => {
      if (!data) return;
      setLugarPlace({ ...(data as Place), distance: 0, upcoming_events: 0 });
      setSelectedId(data.id);
      setFlyTo({ lat: data.lat, lon: data.lon });
    });
  }, [lugarId, supabase]);

  const origin = me ?? searchCenter;
  const visible = useMemo(() => {
    return places
      .map((p) => ({ ...p, distance: Math.round(distanceM(origin, p)) }))
      .filter((p) => p.distance <= radius || distanceM(searchCenter, p) <= radius)
      .filter((p) => (filter === "all" ? true : filter === "events" ? p.upcoming_events > 0 : groupOf(p.category) === filter))
      .sort((a, b) => a.distance - b.distance);
  }, [places, origin, radius, filter, searchCenter]);

  const onMoved = useCallback((c: LatLon, b: Bounds) => {
    setViewCenter(c);
    setBounds(b);
  }, []);

  // Solo marcadores dentro del mapa visible, máx. 80 (los más cercanos al centro de la vista).
  const markers = useMemo(() => {
    const inView = bounds
      ? visible.filter((p) => p.lat >= bounds.south && p.lat <= bounds.north && p.lon >= bounds.west && p.lon <= bounds.east)
      : visible;
    const top = inView
      .map((p) => ({ p, d: distanceM(viewCenter, p) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, MAX_MARKERS)
      .map((x) => x.p);
    const sel = visible.find((p) => p.id === selectedId);
    return sel && !top.includes(sel) ? [...top, sel] : top;
  }, [visible, bounds, viewCenter, selectedId]);

  const selected = visible.find((p) => p.id === selectedId) ?? places.find((p) => p.id === selectedId) ?? (lugarPlace?.id === selectedId ? lugarPlace : null);
  const selectedFull = selected ? { ...selected, distance: Math.round(distanceM(origin, selected)) } : null;

  const nearbyEvents = useMemo(
    () => events.filter((e) => e.places && distanceM(origin, { lat: e.places.lat, lon: e.places.lon }) <= Math.max(radius, 3000)),
    [events, origin, radius],
  );

  const select = (id: string, fly = true) => {
    setSelectedId(id);
    setListOpen(false);
    const p = places.find((x) => x.id === id);
    if (p && fly) setFlyTo({ lat: p.lat, lon: p.lon });
  };

  const movedFar = distanceM(viewCenter, searchCenter) > 400;

  const changeRadius = (r: number) => {
    setRadius(r);
    search(searchCenter, r);
  };

  return (
    <div className="pl-root relative min-h-0 w-full flex-1 overflow-hidden bg-[var(--pl-bg)]">
      {/* Mapa */}
      <div className="absolute inset-0">
        <PlacesMap
          center={center}
          me={me}
          places={markers}
          selectedId={selectedId}
          flyTo={flyTo}
          onSelect={(id) => select(id, false)}
          onMoved={onMoved}
        />
      </div>

      {/* Panel lista (desktop: columna izquierda; móvil: hoja inferior) */}
      <aside
        className={`pl-panel absolute z-[500] flex flex-col overflow-hidden rounded-3xl
          md:bottom-4 md:left-4 md:top-4 md:w-[340px]
          max-md:inset-x-2 max-md:bottom-3 max-md:max-h-[60%]
          ${listOpen ? "" : "max-md:hidden"}`}
      >
        <div className="space-y-3 border-b border-[var(--pl-line)] p-3">
          <h1 className="text-lg font-extrabold tracking-tight text-[var(--pl-primary-dark)]">Lugares</h1>
          <div className="flex flex-wrap gap-1">
            <button className="pl-chip" data-active={tab === "places"} onClick={() => setTab("places")}>
              <List size={14} /> Lugares
            </button>
            <button className="pl-chip" data-active={tab === "events"} onClick={() => { setTab("events"); loadEvents(); }}>
              <CalendarDays size={14} /> Eventos
            </button>
            <button className="pl-chip" data-active={tab === "people"} onClick={() => setTab("people")}>
              <Users size={14} /> Personas cerca
            </button>
          </div>
          {tab === "places" && (
            <>
              <div className="pl-chips">
                {FILTERS.map((f) => (
                  <button key={f.key} className="pl-chip" data-active={filter === f.key} onClick={() => setFilter(f.key)}>
                    <span>{f.emoji}</span> {f.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 text-sm">
                <span className="text-[var(--pl-muted)]">Distancia</span>
                <select className="pl-input !w-auto !py-1" value={radius} onChange={(e) => changeRadius(Number(e.target.value))}>
                  {RADII.map((r) => <option key={r} value={r}>{formatDistance(r)}</option>)}
                </select>
                <span className="ml-auto text-xs text-[var(--pl-muted)]">{markers.length} de {visible.length} en el mapa</span>
              </div>
              <p className="text-[11px] text-[var(--pl-muted)]">
                Lugares de OpenStreetMap{updatedAt && <> · actualizado {timeAgo(updatedAt)}</>}
              </p>
            </>
          )}
        </div>

        <div className="pl-scroll flex-1 overflow-y-auto p-2">
          {tab !== "people" && loading && visible.length === 0 && <p className="p-3 text-sm text-[var(--pl-muted)]">Buscando lugares cerca…</p>}
          {tab === "people" ? (
            <PeopleNearby me={me} userId={userId} />
          ) : tab === "places" ? (
            <>
              {!loading && visible.length === 0 && (
                <p className="p-3 text-sm text-[var(--pl-muted)]">No hay lugares con este filtro.</p>
              )}
              {visible.slice(0, 150).map((p) => (
                <button key={p.id} className="pl-row" data-active={p.id === selectedId} onClick={() => select(p.id)}>
                  <span className="pl-icon">{categoryEmoji(p.category)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="block truncate text-xs text-[var(--pl-muted)]">
                      {categoryLabel(p.category)} · {formatDistance(p.distance)}
                    </span>
                  </span>
                  {p.upcoming_events > 0 && <span className="pl-badge">📅 {p.upcoming_events}</span>}
                </button>
              ))}
            </>
          ) : (
            <>
              {nearbyEvents.length === 0 && (
                <p className="p-3 text-sm text-[var(--pl-muted)]">No hay eventos próximos cerca. ¡Crea uno desde un lugar!</p>
              )}
              {nearbyEvents.map((ev) => (
                <button
                  key={ev.id}
                  className="pl-row"
                  data-active={ev.place_id === selectedId}
                  onClick={() => {
                    if (ev.places) {
                      setPlaces((cur) => cur.some((p) => p.id === ev.place_id) ? cur : [
                        ...cur,
                        { id: ev.place_id, name: ev.places!.name, category: ev.places!.category, lat: ev.places!.lat,
                          lon: ev.places!.lon, address: null, tags: {}, distance: 0, upcoming_events: 1 },
                      ]);
                      setSelectedId(ev.place_id);
                      setFlyTo({ lat: ev.places.lat, lon: ev.places.lon });
                      setListOpen(false);
                    }
                  }}
                >
                  <span className="pl-icon">📅</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{ev.title}</span>
                    <span className="block truncate text-xs text-[var(--pl-muted)]">
                      {formatWhen(ev.starts_at)} · {ev.places?.name}
                    </span>
                  </span>
                </button>
              ))}
            </>
          )}
        </div>
      </aside>

      {/* Aviso temporal (3 s) */}
      {toast && (
        <div className="pl-toast" role="status">
          {toast}
        </div>
      )}

      {/* Controles flotantes */}
      <div className="absolute right-3 top-3 z-[400] flex flex-col items-end gap-2 md:right-4 md:top-4">
        {(movedFar || loading) && (
          <button className="pl-btn" disabled={loading} onClick={() => search(viewCenter, radius, "refresh", bounds)}>
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> {loading ? "Actualizando…" : "Buscar acá"}
          </button>
        )}
        <button
          className="pl-btn pl-btn-ghost !p-2.5"
          aria-label="Mi ubicación"
          onClick={() => {
            const c = me ?? SANTIAGO;
            setFlyTo({ ...c });
            if (distanceM(c, searchCenter) > 400) search(c, radius);
          }}
        >
          <LocateFixed size={18} />
        </button>
      </div>

      {/* Botón para abrir la lista en móvil */}
      {!selectedFull && (
        <button
          className="pl-btn absolute bottom-4 left-1/2 z-[400] -translate-x-1/2 md:hidden"
          onClick={() => setListOpen((v) => !v)}
        >
          <List size={16} /> {listOpen ? "Ver mapa" : `Ver lista (${visible.length})`}
        </button>
      )}

      {/* Detalle (desktop: panel derecho; móvil: hoja inferior) */}
      {selectedFull && (
        <div
          className="absolute z-[600] md:bottom-4 md:right-4 md:top-16 md:w-[380px]
            max-md:inset-x-0 max-md:bottom-0 max-md:h-[68%]"
        >
          <PlaceDetail
            place={selectedFull}
            userId={userId}
            onClose={() => setSelectedId(null)}
            onEventsChanged={() => { loadEvents(); search(searchCenter, radius); }}
          />
        </div>
      )}
    </div>
  );
}
