import { ImageResponse } from "next/og";

export const alt = "Oldi Chat";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(#5ec3ff, #d9f5c9)",
          color: "#fff",
        }}
      >
        <div style={{ fontSize: 120, fontWeight: 900 }}>Oldi Chat</div>
        <div style={{ fontSize: 40, color: "#0a4478", marginTop: 12 }}>Mensajería con alma Frutiger Aero</div>
      </div>
    ),
    size,
  );
}
