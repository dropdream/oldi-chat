import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Oldi Chat",
    short_name: "Oldi Chat",
    description: "Messenger reimaginado: chats, grupos, zumbidos y lugares cercanos.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#F5FAFF",
    theme_color: "#0B5FFF",
    lang: "es",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
