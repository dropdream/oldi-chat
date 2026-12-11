// Genera el estilo de mapa de Oldi Chat (public/map/oldi-light.json y oldi-dark.json) a partir de los estilos
// base de OpenFreeMap (positron y dark), recoloreados con la paleta de Oldi y con etiquetas en español.
//
//   node scripts/build-map-style.mjs
//
// Los estilos resultantes siguen apuntando a los tiles, sprites y fuentes de OpenFreeMap
// (https://openfreemap.org, MIT; datos © OpenStreetMap contributors, ODbL). Ejecuta el script de nuevo si cambia la paleta.
import { mkdir, writeFile } from 'node:fs/promises'

const BASE = 'https://tiles.openfreemap.org/styles'
const OUT = new URL('../public/map/', import.meta.url)

const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> © <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> · Datos © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'

// Paleta Oldi para el mapa: el azul de marca (#0A3D91 #0B5FFF #2F7BFF #38BDF8 #7DD3FC) es ACENTO y vive en los marcadores y en
// «tú estás aquí»; el mapa en sí es neutro (pizarra en oscuro, casi blanco en claro) para que los marcadores sean lo más llamativo.
const PALETTES = {
  light: {
    base: 'positron',
    bg: '#F6F8FB', land: '#F6F8FB', residential: '#F2F5F9', park: '#E4F2E7', wood: '#DCEEDF', water: '#CFE6FB',
    building: '#EBEFF5', road: '#FFFFFF', roadMajor: '#DCE6F5', motorway: '#D3E0F3', casing: '#E2E8F0', casingMajor: '#C9D6EA', rail: '#D5DDE8', boundary: '#C0CCDC',
    label: '#475569', labelMajor: '#334155', roadLabel: '#475569', waterLabel: '#2F5F8F', halo: '#FFFFFF',
  },
  dark: {
    base: 'dark',
    bg: '#0B1220', land: '#0F172A', residential: '#0F172A', park: '#10261C', wood: '#112B20', water: '#0C2A4A',
    building: '#131C2E', road: '#222E42', roadMajor: '#334155', motorway: '#3A4D69', casing: '#0B1220', casingMajor: '#0B1220', rail: '#273449', boundary: '#334155',
    label: '#94A3B8', labelMajor: '#CBD5E1', roadLabel: '#94A3B8', waterLabel: '#7FA8CF', halo: '#0B1220',
  },
}

// Contraste WCAG: las etiquetas deben cumplir AA (≥ 4,5) contra su halo y contra los fondos donde se pintan.
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
function checkContrast(name, P) {
  const pairs = [
    ['label / halo', P.label, P.halo], ['labelMajor / halo', P.labelMajor, P.halo], ['roadLabel / halo', P.roadLabel, P.halo], ['waterLabel / halo', P.waterLabel, P.halo],
    ['label / tierra', P.label, P.land], ['label / parque', P.label, P.park], ['labelMajor / tierra', P.labelMajor, P.land], ['labelMajor / parque', P.labelMajor, P.park],
    ['waterLabel / agua', P.waterLabel, P.water],
  ]
  let bad = 0
  for (const [n, fg, bg] of pairs) {
    const c = contrast(fg, bg)
    if (c < 4.5) bad++
    console.log(`  ${name.padEnd(5)} ${n.padEnd(22)} ${fg} sobre ${bg}  ${c.toFixed(2)}:1 ${c >= 4.5 ? 'AA ✓' : 'FALLA AA'}`)
  }
  if (bad) throw new Error(`${bad} pares de etiquetas no cumplen AA en el estilo ${name}`)
}

const NAME_ES = ['coalesce', ['get', 'name:es'], ['get', 'name:latin'], ['get', 'name']]

function recolor(style, P) {
  const set = (l, key, val) => {
    l.paint = l.paint || {}
    l.paint[key] = val
  }
  for (const l of style.layers) {
    const id = l.id
    if (l.type === 'background') set(l, 'background-color', P.bg)
    else if (id === 'water') set(l, 'fill-color', P.water)
    else if (id === 'waterway') set(l, 'line-color', P.water)
    else if (id === 'park') set(l, 'fill-color', P.park)
    else if (id.startsWith('landcover_wood')) set(l, 'fill-color', P.wood)
    else if (id.startsWith('landcover_')) set(l, 'fill-color', P.land)
    else if (id === 'landuse_residential') set(l, 'fill-color', P.residential)
    else if (id === 'building') {
      set(l, 'fill-color', P.building)
      set(l, 'fill-opacity', 1)
    } else if (/(major|motorway).*casing/.test(id)) set(l, 'line-color', P.casingMajor)
    else if (/casing/.test(id)) set(l, 'line-color', P.casing)
    else if (/motorway_inner|motorway_bridge_inner/.test(id)) set(l, 'line-color', P.motorway)
    else if (/major_inner/.test(id)) set(l, 'line-color', P.roadMajor)
    else if (/highway_minor|highway_path|major_subtle|motorway_subtle/.test(id)) set(l, 'line-color', P.road)
    else if (id.startsWith('railway')) set(l, 'line-color', P.rail)
    else if (id.startsWith('boundary')) set(l, 'line-color', P.boundary)
    else if (l.type === 'symbol' && l.paint && 'text-color' in l.paint) {
      const color = /water/.test(id) ? P.waterLabel : /highway-name|waterway/.test(id) ? P.roadLabel : /label_(city|state|country|town)/.test(id) ? P.labelMajor : P.label
      set(l, 'text-color', color)
      set(l, 'text-halo-color', P.halo)
      set(l, 'text-halo-width', 1.4)
      if (l.layout && l.layout['text-field'] && JSON.stringify(l.layout['text-field']).includes('name')) l.layout['text-field'] = NAME_ES
    }
  }
  // Atribución exigida por OpenFreeMap / OpenMapTiles / OSM (la muestra el plugin en el control de Leaflet).
  for (const src of Object.values(style.sources)) if (src.type === 'vector') src.attribution = ATTRIBUTION
  return style
}

await mkdir(OUT, { recursive: true })
for (const [name, P] of Object.entries(PALETTES)) {
  checkContrast(name, P)
  const res = await fetch(`${BASE}/${P.base}`)
  if (!res.ok) throw new Error(`No se pudo descargar ${P.base}: ${res.status}`)
  const style = recolor(await res.json(), P)
  style.name = `Oldi ${name}`
  await writeFile(new URL(`oldi-${name}.json`, OUT), JSON.stringify(style))
  console.log(`public/map/oldi-${name}.json  (${style.layers.length} capas)`)
}
