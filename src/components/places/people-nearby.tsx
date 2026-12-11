"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNicknameByUsername } from "@/components/contacts/nickname-by-username";
import { createClient } from "@/lib/supabase/client";
import type { LatLon } from "./types";

type Person = { username: string; status: string; distance_km: number };

const STATUS_LABEL: Record<string, string> = {
  online: "Disponible", away: "Ausente", busy: "Ocupado", offline: "Desconectado",
};
const STATUS_COLOR: Record<string, string> = {
  online: "#22c55e", away: "#facc15", busy: "#ef4444", offline: "#94a3b8",
};

// Ubicación aproximada (~1 km): se redondea a 2 decimales en el cliente (y la BD lo exige).
const round2 = (n: number) => Math.round(n * 100) / 100;

function distanceLabel(km: number) {
  return km < 1 ? "menos de 1 km" : `${Math.round(km)} km`;
}

// Pestaña "Personas cerca": opt-in, solo username + estado, sin avatar ni nombre real ni mapa.
export default function PeopleNearby({ me, userId }: { me: LatLon | null; userId: string | null }) {
  const supabase = useMemo(() => createClient(), []);
  const nickOf = useNicknameByUsername();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshList = useCallback(async () => {
    if (!me) return;
    setLoading(true);
    const { data, error: err } = await supabase.rpc("nearby_users", { lat: round2(me.lat), lon: round2(me.lon), radius_km: 3 });
    setLoading(false);
    if (err) return setError(err.message);
    setPeople(((data ?? []) as Person[]).map((p) => ({ ...p, distance_km: Number(p.distance_km) })));
  }, [supabase, me]);

  const publish = useCallback(async (loc: LatLon) => {
    if (!userId) return "Sin sesión.";
    const { error: err } = await supabase.from("user_locations").upsert(
      { user_id: userId, lat: round2(loc.lat), lon: round2(loc.lon), updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
    return err?.message ?? null;
  }, [supabase, userId]);

  // Estado inicial del interruptor (solo puedo leer mi propia fila).
  useEffect(() => {
    if (!userId) return;
    supabase.from("user_locations").select("user_id").eq("user_id", userId).maybeSingle()
      .then(({ data }) => setEnabled(!!data));
  }, [supabase, userId]);

  // Con el interruptor activo: refresca mi ubicación aproximada y la lista.
  useEffect(() => {
    if (!enabled || !me) return;
    let cancelled = false;
    (async () => {
      const err = await publish(me);
      if (cancelled) return;
      if (err) setError(err);
      refreshList();
    })();
    return () => { cancelled = true; };
  }, [enabled, me, publish, refreshList]);

  const toggle = async (on: boolean) => {
    if (!userId) return;
    setBusy(true);
    setError(null);
    if (on) {
      if (!me) {
        setBusy(false);
        return setError("Activa la ubicación del navegador para usar esta función.");
      }
      const err = await publish(me);
      if (err) setError(err);
      else setEnabled(true);
    } else {
      const { error: err } = await supabase.from("user_locations").delete().eq("user_id", userId);
      if (err) setError(err.message);
      else {
        setEnabled(false);
        setPeople([]);
      }
    }
    setBusy(false);
  };

  return (
    <div className="space-y-3 p-2">
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[var(--pl-line)] bg-[var(--pl-bg)] p-3">
        <input
          type="checkbox"
          className="mt-1 size-4 accent-[#0B5FFF]"
          checked={!!enabled}
          disabled={busy || enabled === null || !userId}
          onChange={(e) => toggle(e.target.checked)}
        />
        <span className="text-sm">
          <b>Aparecer en Personas cerca</b>
          <span className="mt-0.5 block text-xs text-[var(--pl-muted)]">
            Se comparte solo tu zona aproximada (~1 km), nunca tu ubicación exacta. Otros verán únicamente tu usuario y estado.
            Puedes desactivarlo cuando quieras y se borra al instante.
          </span>
        </span>
      </label>

      {error && <p className="rounded-xl bg-red-50 p-2 text-xs text-red-700">{error}</p>}
      {!me && <p className="px-1 text-xs text-[var(--pl-muted)]">Necesitamos la ubicación del navegador para mostrar personas cerca.</p>}

      {!enabled ? (
        <p className="px-1 text-sm text-[var(--pl-muted)]">Activa el interruptor para ver quién está cerca (a menos de 3 km).</p>
      ) : loading && people.length === 0 ? (
        <p className="px-1 text-sm text-[var(--pl-muted)]">Buscando personas cerca…</p>
      ) : people.length === 0 ? (
        <p className="px-1 text-sm text-[var(--pl-muted)]">Nadie más cerca por ahora.</p>
      ) : (
        <ul className="space-y-1">
          {people.map((p) => (
            <li key={p.username} className="flex items-center gap-3 rounded-2xl px-3 py-2 hover:bg-[var(--pl-bg)]">
              <span
                title={STATUS_LABEL[p.status] ?? p.status}
                className="size-2.5 shrink-0 rounded-full border border-white shadow"
                style={{ background: STATUS_COLOR[p.status] ?? STATUS_COLOR.offline }}
              />
              <span className="min-w-0 flex-1 truncate font-semibold" title={nickOf(p.username) ? `${nickOf(p.username)} · @${p.username}` : undefined}>
                {nickOf(p.username) ?? `@${p.username}`}
                {nickOf(p.username) && <span className="ml-1.5 text-xs font-normal text-[var(--pl-muted)]">@{p.username}</span>}
              </span>
              <span className="text-xs text-[var(--pl-muted)]">{distanceLabel(p.distance_km)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
