"use client";

import { useEffect } from "react";
import L from "leaflet";
import { useMap } from "react-leaflet";
import "maplibre-gl/dist/maplibre-gl.css";

// Capa base del mapa de Lugares: tiles vectoriales de OpenFreeMap dibujados con MapLibre y el estilo Oldi
// (public/map/oldi-light.json y oldi-dark.json, generados por scripts/build-map-style.mjs).
// Si OpenFreeMap no responde (error de estilo/tiles o más de 8 s) o el navegador no tiene WebGL,
// cambia sola al raster de OpenStreetMap con la URL y atribución que exige su política de uso.
//
// Atributos en el contenedor del mapa (útiles para pruebas): data-basemap="vector" | "raster",
// data-basemap-ready (primer render completo) y data-basemap-fallback (motivo del respaldo).

const STYLE_TIMEOUT_MS = 8000;
const MAX_TILE_ERRORS = 3;
const OSM_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"; // sin {s}: la política de OSM ya no usa subdominios
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

const styleUrl = (dark: boolean) => (dark ? "/map/oldi-dark.json" : "/map/oldi-light.json");

function hasWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function BaseLayer() {
  const map = useMap();

  useEffect(() => {
    let disposed = false;
    let vector: L.MaplibreGL | null = null;
    let raster: L.TileLayer | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const container = map.getContainer();
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    // Prefijo de Leaflet sin la bandera, para que la atribución quepa en una línea en móvil.
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noreferrer">Leaflet</a>');

    const switchToRaster = (reason: string) => {
      if (disposed || raster) return;
      clearTimeout(timer);
      // Se quita la capa vectorial fuera del manejador de eventos de MapLibre que detectó el fallo.
      setTimeout(() => {
        if (disposed) return;
        if (vector) {
          map.removeLayer(vector);
          vector = null;
        }
        raster = L.tileLayer(OSM_URL, { maxZoom: 19, attribution: OSM_ATTRIBUTION }).addTo(map);
        raster.once("load", () => {
          container.dataset.basemapReady = "1";
        });
        container.dataset.basemap = "raster";
        container.dataset.basemapFallback = reason;
      }, 0);
    };

    const onScheme = () => {
      vector?.getMaplibreMap().setStyle(styleUrl(scheme.matches));
    };

    (async () => {
      if (!hasWebGL()) return switchToRaster("webgl");
      try {
        // Carga perezosa: MapLibre solo se descarga al abrir Lugares.
        const { maplibreGL } = await import("@maplibre/maplibre-gl-leaflet");
        if (disposed) return;
        vector = maplibreGL({ style: styleUrl(scheme.matches) });
        vector.addTo(map);
        container.dataset.basemap = "vector";
        const gl = vector.getMaplibreMap();
        let ready = false;
        let tileErrors = 0;
        gl.on("error", (e: { sourceId?: string; error?: { message?: string } }) => {
          if (ready) return; // después del primer render, un tile suelto que falle no cambia de capa
          // Error de estilo/sprites/fuentes (sin sourceId) o varios tiles seguidos sin responder.
          if (!e.sourceId || ++tileErrors >= MAX_TILE_ERRORS) switchToRaster("error");
        });
        gl.once("idle", () => {
          ready = true;
          clearTimeout(timer);
          container.dataset.basemapReady = "1";
        });
        timer = setTimeout(() => {
          if (!ready) switchToRaster("timeout");
        }, STYLE_TIMEOUT_MS);
        scheme.addEventListener("change", onScheme);
      } catch {
        switchToRaster("import");
      }
    })();

    return () => {
      disposed = true;
      clearTimeout(timer);
      scheme.removeEventListener("change", onScheme);
      if (vector) map.removeLayer(vector);
      if (raster) map.removeLayer(raster);
      delete container.dataset.basemap;
      delete container.dataset.basemapReady;
      delete container.dataset.basemapFallback;
    };
  }, [map]);

  return null;
}
