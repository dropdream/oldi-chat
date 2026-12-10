"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, MessageCircle, Navigation, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { categoryEmoji, categoryLabel, formatDistance, formatWhen } from "./categories";
import type { Place, PlaceEvent } from "./types";

type Contact = { id: string; display_name: string };
type Group = { id: string; name: string | null };

function toLocalInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function PlaceDetail({
  place, userId, onClose, onEventsChanged,
}: {
  place: Place;
  userId: string | null;
  onClose: () => void;
  onEventsChanged: () => void;
}) {
  const supabase = createClient();
  const router = useRouter();
  const [events, setEvents] = useState<PlaceEvent[]>([]);
  const [myConvs, setMyConvs] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const since = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
    const [{ data: evs }, { data: mem }] = await Promise.all([
      supabase.from("events").select("*, profiles:created_by(display_name)")
        .eq("place_id", place.id).gte("starts_at", since).order("starts_at"),
      userId
        ? supabase.from("conversation_members").select("conversation_id").eq("user_id", userId)
        : Promise.resolve({ data: [] as { conversation_id: string }[] }),
    ]);
    setEvents((evs as PlaceEvent[]) ?? []);
    setMyConvs(new Set((mem ?? []).map((m) => m.conversation_id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place.id, userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCreating(false);
    setError(null);
    load();
  }, [load]);

  const join = async (ev: PlaceEvent) => {
    if (!ev.conversation_id) return;
    setBusy(ev.id);
    setError(null);
    if (!myConvs.has(ev.conversation_id)) {
      const { error } = await supabase.rpc("join_event", { ev: ev.id });
      if (error) { setError(error.message); setBusy(null); return; }
    }
    router.push(`/app?c=${ev.conversation_id}`);
  };

  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}`;

  return (
    <div className="pl-panel flex h-full flex-col overflow-hidden rounded-t-3xl md:rounded-3xl">
      <div className="flex items-start gap-3 border-b border-[var(--pl-line)] p-4">
        <div className="pl-icon">{categoryEmoji(place.category)}</div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold leading-tight">{place.name}</h2>
          <p className="text-sm text-[var(--pl-muted)]">
            {categoryLabel(place.category)} · {formatDistance(place.distance)}
          </p>
          {place.address && <p className="truncate text-sm">{place.address}</p>}
        </div>
        <button onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 hover:bg-[var(--pl-bg)]">
          <X size={18} />
        </button>
      </div>

      <div className="pl-scroll flex-1 space-y-4 overflow-y-auto p-4">
        <div className="flex flex-wrap gap-2">
          <a href={mapsUrl} target="_blank" rel="noreferrer" className="pl-btn pl-btn-ghost">
            <Navigation size={16} /> Cómo llegar
          </a>
          {userId && !creating && (
            <button className="pl-btn" onClick={() => setCreating(true)}>
              <CalendarPlus size={16} /> Crear evento
            </button>
          )}
        </div>

        {place.tags.opening_hours && (
          <p className="text-xs text-[var(--pl-muted)]">🕒 {place.tags.opening_hours}</p>
        )}

        {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}

        {creating && userId && (
          <CreateEventForm
            place={place}
            userId={userId}
            onCancel={() => setCreating(false)}
            onCreated={async (convId) => {
              setCreating(false);
              await load();
              onEventsChanged();
              router.push(`/app?c=${convId}`);
            }}
          />
        )}

        <section>
          <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-[var(--pl-muted)]">Próximos eventos</h3>
          {events.length === 0 ? (
            <p className="text-sm text-[var(--pl-muted)]">Aún no hay eventos aquí. ¡Crea el primero!</p>
          ) : (
            <ul className="space-y-2">
              {events.map((ev) => (
                <li key={ev.id} className="rounded-2xl border border-[var(--pl-line)] bg-[var(--pl-bg)] p-3">
                  <p className="font-semibold">{ev.title}</p>
                  <p className="text-sm text-[var(--pl-primary-dark)]">{formatWhen(ev.starts_at)}</p>
                  {ev.description && <p className="mt-1 text-sm">{ev.description}</p>}
                  <p className="mt-1 text-xs text-[var(--pl-muted)]">
                    Por {ev.profiles?.display_name ?? "alguien"}
                  </p>
                  {ev.conversation_id && userId && (
                    <button className="pl-btn mt-2" disabled={busy === ev.id} onClick={() => join(ev)}>
                      <MessageCircle size={16} />
                      {myConvs.has(ev.conversation_id) ? "Abrir chat" : "Unirme al evento"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function CreateEventForm({
  place, userId, onCancel, onCreated,
}: {
  place: Place;
  userId: string;
  onCancel: () => void;
  onCreated: (conversationId: string) => void;
}) {
  const supabase = createClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [when, setWhen] = useState(() => {
    const d = new Date(Date.now() + 24 * 3600 * 1000);
    d.setMinutes(0, 0, 0);
    return toLocalInput(d);
  });
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [groupId, setGroupId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data: cs } = await supabase.from("contacts")
        .select("contact_id, profiles:contact_id(display_name)").eq("user_id", userId);
      type CRow = { contact_id: string; profiles: { display_name: string } | null };
      setContacts(
        ((cs ?? []) as unknown as CRow[]).map((c) => ({ id: c.contact_id, display_name: c.profiles?.display_name ?? "Contacto" })),
      );
      const { data: gs } = await supabase.from("conversation_members")
        .select("conversation_id, conversations!inner(id, name, type)")
        .eq("user_id", userId).eq("conversations.type", "group");
      type GRow = { conversations: { id: string; name: string | null } };
      const list: Group[] = ((gs ?? []) as unknown as GRow[]).map((g) => ({ id: g.conversations.id, name: g.conversations.name }));
      setGroups(list);
      if (list[0]) setGroupId(list[0].id);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError("Ponle un título al evento.");
    const startsAt = new Date(when);
    if (Number.isNaN(startsAt.getTime())) return setError("Fecha y hora inválidas.");
    if (mode === "existing" && !groupId) return setError("Elige uno de tus grupos.");
    setSaving(true);
    setError(null);
    try {
      let convId: string;
      if (mode === "new") {
        const { data, error } = await supabase.rpc("create_group", {
          group_name: title.trim(), member_ids: [...picked], place: place.id,
        });
        if (error) throw error;
        convId = data as string;
      } else {
        convId = groupId;
      }
      const { error: evErr } = await supabase.from("events").insert({
        place_id: place.id, conversation_id: convId, title: title.trim(),
        description: description.trim(), starts_at: startsAt.toISOString(), created_by: userId,
      });
      if (evErr) throw evErr;
      await supabase.from("messages").insert({
        conversation_id: convId, sender_id: userId, kind: "system",
        body: `📅 Nuevo evento: ${title.trim()} — ${place.name}, ${formatWhen(startsAt.toISOString())}`,
      });
      onCreated(convId);
    } catch (err) {
      setError((err as { message?: string })?.message ?? "No se pudo crear el evento.");
      setSaving(false);
    }
  };

  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-[rgba(11,95,255,0.3)] bg-white p-3">
      <h3 className="font-bold">Nuevo evento en {place.name}</h3>
      <input className="pl-input" placeholder="Título" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
      <textarea className="pl-input" rows={2} placeholder="Descripción (opcional)" value={description}
        onChange={(e) => setDescription(e.target.value)} />
      <input className="pl-input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />

      <div className="flex gap-2">
        <button type="button" className="pl-chip" data-active={mode === "new"} onClick={() => setMode("new")}>
          Grupo nuevo
        </button>
        <button type="button" className="pl-chip" data-active={mode === "existing"} onClick={() => setMode("existing")}>
          Grupo existente
        </button>
      </div>

      {mode === "new" ? (
        <div>
          <p className="mb-1 text-xs text-[var(--pl-muted)]">Invita a tus contactos al grupo del evento:</p>
          {contacts.length === 0 ? (
            <p className="text-sm text-[var(--pl-muted)]">Aún no tienes contactos; podrán unirse desde el evento.</p>
          ) : (
            <div className="pl-scroll flex max-h-32 flex-wrap gap-2 overflow-y-auto">
              {contacts.map((c) => (
                <button type="button" key={c.id} className="pl-chip" data-active={picked.has(c.id)} onClick={() => toggle(c.id)}>
                  {c.display_name}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : groups.length === 0 ? (
        <p className="text-sm text-[var(--pl-muted)]">No perteneces a ningún grupo todavía.</p>
      ) : (
        <select className="pl-input" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name ?? "Grupo sin nombre"}</option>)}
        </select>
      )}

      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="pl-btn" disabled={saving}>{saving ? "Creando…" : "Crear evento"}</button>
        <button type="button" className="pl-btn pl-btn-ghost" onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  );
}
