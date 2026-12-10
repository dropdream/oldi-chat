/** Muñequito reinterpretado en estilo flat/3D moderno (SVG propio). */
export function Doll({ color = "blue", size = 120 }: { color?: "blue" | "white"; size?: number }) {
  const [a, b] = color === "white" ? ["#FFFFFF", "#BAE6FD"] : ["#38BDF8", "#0A3D91"];
  const id = `doll-${color}`;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <path d="M60 60c-26 0-40 16-40 40v10c0 4 3 6 6 6h68c3 0 6-2 6-6v-10c0-24-14-40-40-40z" fill={`url(#${id})`} />
      <circle cx="60" cy="34" r="24" fill={`url(#${id})`} />
      <path d="M38 27a24 24 0 0 1 30-17" stroke="#fff" strokeOpacity=".6" strokeWidth="5" strokeLinecap="round" fill="none" />
      <circle cx="26" cy="64" r="12" fill={`url(#${id})`} opacity=".9" />
      <circle cx="94" cy="64" r="12" fill={`url(#${id})`} opacity=".9" />
    </svg>
  );
}

export default Doll;
