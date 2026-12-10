import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Oldi Chat",
    short_name: "Oldi Chat",
    description: "Mensajería con alma Frutiger Aero.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#dff3ff",
    theme_color: "#2a9df4",
    lang: "es",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
