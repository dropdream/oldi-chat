import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Oldi Chat";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const emoji = `data:image/png;base64,${(await readFile(join(process.cwd(), "public/brand/chat-3d.png"))).toString("base64")}`;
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
          background: "linear-gradient(135deg, #0B5FFF, #38BDF8)",
          color: "#fff",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={emoji} width={220} height={220} alt="" />
        <div style={{ fontSize: 120, fontWeight: 900, marginTop: 8 }}>Oldi Chat</div>
        <div style={{ fontSize: 40, color: "#e0f2fe", marginTop: 12 }}>Mensajería con alma Frutiger Aero</div>
      </div>
    ),
    size,
  );
}
