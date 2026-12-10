// "Muñequito" Oldi: dos amigos (verde y azul) en SVG propio, inspirado en el estilo Aero.
export function BuddyLogo({ size = 48, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="oldi-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b6f28f" />
          <stop offset="1" stopColor="#2f9e1c" />
        </linearGradient>
        <linearGradient id="oldi-b" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9fd8ff" />
          <stop offset="1" stopColor="#1565c8" />
        </linearGradient>
        <linearGradient id="oldi-shine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".85" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="40" cy="17" r="9" fill="url(#oldi-b)" stroke="#0d4c9c" strokeWidth="1.2" />
      <path d="M24 52c0-11 7-19 16-19s16 8 16 19c0 3-3 5-6 5H30c-3 0-6-2-6-5z" fill="url(#oldi-b)" stroke="#0d4c9c" strokeWidth="1.2" />
      <ellipse cx="38" cy="12.5" rx="5" ry="3" fill="url(#oldi-shine)" />
      <circle cx="23" cy="21" r="10" fill="url(#oldi-g)" stroke="#237a14" strokeWidth="1.2" />
      <path d="M5 57c0-12 8-21 18-21s18 9 18 21c0 3-3 5-6 5H11c-3 0-6-2-6-5z" fill="url(#oldi-g)" stroke="#237a14" strokeWidth="1.2" />
      <ellipse cx="21" cy="16" rx="6" ry="3.5" fill="url(#oldi-shine)" />
      <ellipse cx="20" cy="42" rx="9" ry="4" fill="url(#oldi-shine)" />
    </svg>
  )
}
