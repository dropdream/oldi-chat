export default function PlacesMap() {
  const pins: [number, number, string][] = [
    [90, 100, "#0B5FFF"],
    [230, 160, "#38BDF8"],
    [330, 80, "#0A3D91"],
    [160, 230, "#2D8CFF"],
  ];
  return (
    <svg viewBox="0 0 440 320" width="100%" height="100%" role="img" aria-label="Mapa ilustrado con lugares cercanos" preserveAspectRatio="xMidYMid slice">
      <rect width="440" height="320" fill="#EAF4FF" />
      <path d="M0 250 C90 200 160 290 250 240 S400 200 440 230 V320 H0Z" fill="#BAE6FD" />
      <rect x="30" y="30" width="110" height="70" rx="16" fill="#DBEAFE" />
      <rect x="270" y="20" width="130" height="60" rx="16" fill="#DBEAFE" />
      <path d="M0 140 H440 M200 0 V320 M0 60 L440 200" stroke="#fff" strokeWidth="14" fill="none" />
      {pins.map(([x, y, c], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <path d="M0 0c-14-18-20-26-20-36a20 20 0 0 1 40 0c0 10-6 18-20 36z" fill={c} stroke="#fff" strokeWidth="3" />
          <circle cx="0" cy="-36" r="7" fill="#fff" />
        </g>
      ))}
    </svg>
  );
}
