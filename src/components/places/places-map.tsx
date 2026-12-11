"use client";

import { useEffect, useMemo } from "react";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "./places.css";
import { categoryEmoji } from "./categories";
import type { Bounds, LatLon, Place } from "./types";

const meIcon = L.divIcon({
  className: "pl-marker",
  html: '<div class="pl-me"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function placeIcon(p: Place, active: boolean) {
  const cls = ["pl-marker", active ? "is-active" : "", p.upcoming_events > 0 ? "has-events" : ""].join(" ");
  return L.divIcon({
    className: cls,
    html: `<div class="pl-marker-bubble"><span>${categoryEmoji(p.category)}</span></div>`,
    iconSize: [30, 30],
    iconAnchor: [6, 30],
  });
}

function report(map: L.Map, onMoved: (c: LatLon, b: Bounds) => void) {
  const c = map.getCenter();
  const b = map.getBounds();
  onMoved({ lat: c.lat, lon: c.lng }, { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() });
}

function Controller({ center, flyTo, onMoved }: { center: LatLon; flyTo: LatLon | null; onMoved: (c: LatLon, b: Bounds) => void }) {
  const map = useMap();
  useEffect(() => {
    report(map, onMoved);
  }, [map, onMoved]);
  useEffect(() => {
    map.setView([center.lat, center.lon], map.getZoom());
  }, [center.lat, center.lon, map]);
  useEffect(() => {
    if (flyTo) map.flyTo([flyTo.lat, flyTo.lon], Math.max(map.getZoom(), 16), { duration: 0.6 });
  }, [flyTo, map]);
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  useMapEvents({
    moveend: () => report(map, onMoved),
  });
  return null;
}

export default function PlacesMap({
  center, me, places, selectedId, flyTo, onSelect, onMoved,
}: {
  center: LatLon;
  me: LatLon | null;
  places: Place[];
  selectedId: string | null;
  flyTo: LatLon | null;
  onSelect: (id: string) => void;
  onMoved: (c: LatLon, b: Bounds) => void;
}) {
  const shown = places;
  const icons = useMemo(
    () => new Map(shown.map((p) => [p.id + (p.id === selectedId ? "|a" : ""), placeIcon(p, p.id === selectedId)])),
    [shown, selectedId],
  );
  return (
    <MapContainer center={[center.lat, center.lon]} zoom={15} zoomControl={false} className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Controller center={center} flyTo={flyTo} onMoved={onMoved} />
      {me && <Marker position={[me.lat, me.lon]} icon={meIcon} zIndexOffset={1000} keyboard={false} />}
      {shown.map((p) => {
        const active = p.id === selectedId;
        return (
          <Marker
            key={p.id + (active ? "|a" : "")}
            position={[p.lat, p.lon]}
            icon={icons.get(p.id + (active ? "|a" : ""))!}
            zIndexOffset={active ? 900 : 0}
            title={p.name}
            eventHandlers={{ click: () => onSelect(p.id) }}
          />
        );
      })}
    </MapContainer>
  );
}
