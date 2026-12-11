import type { CSSProperties } from 'react'

// Fondos de la cabecera de un grupo. Tonos oscuros a la izquierda para que el texto blanco cumpla AA.
export const BANNER_COLORS: Record<string, { label: string; gradient: string }> = {
  azul: { label: 'Azul', gradient: 'linear-gradient(90deg, #0A3D91, #0B5FFF 60%, #38BDF8)' },
  celeste: { label: 'Celeste', gradient: 'linear-gradient(90deg, #075985, #0284C7 60%, #0EA5E9)' },
  turquesa: { label: 'Turquesa', gradient: 'linear-gradient(90deg, #134E4A, #0F766E 55%, #0891B2)' },
  indigo: { label: 'Índigo', gradient: 'linear-gradient(90deg, #312E81, #4338CA 60%, #6366F1)' },
  noche: { label: 'Noche', gradient: 'linear-gradient(90deg, #0F172A, #1E3A8A 60%, #0A3D91)' },
}

// Estilo de la cabecera: imagen con velo oscuro, color de la paleta o el degradado por defecto (.aero-titlebar).
export function bannerStyle(url?: string | null, color?: string | null): CSSProperties | undefined {
  if (url) {
    return {
      backgroundImage: `linear-gradient(90deg, rgba(2,6,23,.72), rgba(2,6,23,.45)), url("${url}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    }
  }
  if (color && BANNER_COLORS[color]) return { background: BANNER_COLORS[color].gradient }
  return undefined
}
