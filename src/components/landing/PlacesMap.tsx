export default function PlacesMap() {
  const pins: [number, number, string][] = [
    [90, 90, "#e8453c"],
    [230, 150, "#2f9a1f"],
    [330, 70, "#e8a21c"],
    [160, 220, "#1668c9"],
  ];
  return (
    <svg viewBox="0 0 440 320" width="100%" height="100%" role="img" aria-label="Mapa ilustrado con lugares cercanos">
      <rect width="440" height="320" fill="#d6f0ff" />
      <path d="M0 250 C90 200 160 290 250 240 S400 200 440 230 V320 H0Z" fill="#9edcff" />
      <rect x="30" y="30" width="110" height="70" rx="12" fill="#c8efb0" />
      <rect x="270" y="20" width="130" height="60" rx="12" fill="#c8efb0" />
      <path d="M0 140 H440 M200 0 V320 M0 60 L440 200" stroke="#fff" strokeWidth="14" fill="none" />
      <path d="M0 140 H440 M200 0 V320 M0 60 L440 200" stroke="#bcd9ee" strokeWidth="2" strokeDasharray="8 8" fill="none" />
      {pins.map(([x, y, c], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <path d="M0 0c-14-18-20-26-20-36a20 20 0 0 1 40 0c0 10-6 18-20 36z" fill={c} stroke="#fff" strokeWidth="3" />
          <circle cx="0" cy="-36" r="7" fill="#fff" />
        </g>
      ))}
    </svg>
  );
}
