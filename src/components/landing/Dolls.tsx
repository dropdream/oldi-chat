export function Doll({ color, size = 120 }: { color: "green" | "blue"; size?: number }) {
  const [a, b] = color === "green" ? ["#b9f27a", "#3fae2a"] : ["#8fd0ff", "#2a6fd6"];
  const id = `d-${color}`;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <circle cx="60" cy="32" r="22" fill={`url(#${id})`} stroke="#fff" strokeWidth="4" />
      <path d="M60 58c-26 0-42 18-42 44v8h84v-8c0-26-16-44-42-44z" fill={`url(#${id})`} stroke="#fff" strokeWidth="4" />
      <ellipse cx="52" cy="24" rx="9" ry="5" fill="#fff" opacity=".55" />
    </svg>
  );
}

export default function Dolls() {
  return (
    <>
      <Doll color="green" />
      <Doll color="blue" size={104} />
    </>
  );
}
