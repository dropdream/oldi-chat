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

// Paleta Oldi: #0A3D91 #0B5FFF #2F7BFF #38BDF8 #7DD3FC #E8F1FF #F5FAFF #FFFFFF · texto #0F172A
const PALETTES = {
  light: {
    base: 'positron',
    bg: '#F5FAFF', land: '#EEF6FF', residential: '#EAF3FF', park: '#DCEEFF', wood: '#D0E7FF', water: '#A5DAF9',
    building: '#E3EEFB', road: '#FFFFFF', roadMajor: '#FFFFFF', motorway: '#FFFFFF', casing: '#C9DCF2', rail: '#C9DCF2', boundary: '#9FC3EA',
    label: '#0F172A', roadLabel: '#0A3D91', waterLabel: '#0B5FFF', halo: '#F5FAFF',
  },
  dark: {
    base: 'dark',
    bg: '#071B3D', land: '#0A2347', residential: '#0A2347', park: '#0C2A52', wood: '#0D2F5C', water: '#0B3A7A',
    building: '#0E2C57', road: '#18407F', roadMajor: '#2A5CB0', motorway: '#2F7BFF', casing: '#06142E', rail: '#1E4B8E', boundary: '#2A5CB0',
    label: '#E8F1FF', roadLabel: '#9CC4F2', waterLabel: '#7DD3FC', halo: '#071B3D',
  },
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
    } else if (/casing/.test(id)) set(l, 'line-color', P.casing)
    else if (/motorway_inner|motorway_bridge_inner/.test(id)) set(l, 'line-color', P.motorway)
    else if (/major_inner/.test(id)) set(l, 'line-color', P.roadMajor)
    else if (/highway_minor|highway_path|major_subtle|motorway_subtle/.test(id)) set(l, 'line-color', P.road)
    else if (id.startsWith('railway')) set(l, 'line-color', P.rail)
    else if (id.startsWith('boundary')) set(l, 'line-color', P.boundary)
    else if (l.type === 'symbol' && l.paint && 'text-color' in l.paint) {
      const color = /water/.test(id) ? P.waterLabel : /highway-name|waterway/.test(id) ? P.roadLabel : P.label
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
  const res = await fetch(`${BASE}/${P.base}`)
  if (!res.ok) throw new Error(`No se pudo descargar ${P.base}: ${res.status}`)
  const style = recolor(await res.json(), P)
  style.name = `Oldi ${name}`
  await writeFile(new URL(`oldi-${name}.json`, OUT), JSON.stringify(style))
  console.log(`public/map/oldi-${name}.json  (${style.layers.length} capas)`)
}
