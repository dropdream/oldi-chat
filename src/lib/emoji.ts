// Emojis Fluent 3D (Microsoft, MIT) servidos desde jsDelivr + atajos clásicos de MSN.

const FLUENT_BASE = 'https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@1.1.0/assets'

export function toCodepoints(emoji: string) {
  return [...emoji].map((c) => c.codePointAt(0)!.toString(16)).join('-')
}

export function fromCodepoints(cps: string) {
  return String.fromCodePoint(...cps.split('-').map((h) => parseInt(h, 16)))
}

export function fluentUrl(emojiOrCodepoints: string, isCodepoints = false) {
  return `${FLUENT_BASE}/${isCodepoints ? emojiOrCodepoints : toCodepoints(emojiOrCodepoints)}.webp`
}

// Atajos MSN → emoji (se aplican solo al renderizar; lo guardado no cambia).
export const MSN_SHORTCUTS: Record<string, string> = {
  ':)': '🙂',
  ':-)': '🙂',
  ':D': '😃',
  ':-D': '😃',
  ';)': '😉',
  ';-)': '😉',
  ':(': '🙁',
  ':-(': '🙁',
  ':P': '😛',
  ':p': '😛',
  ':-P': '😛',
  ':-p': '😛',
  'xD': '😆',
  'XD': '😆',
  'xd': '😆',
  '¬¬': '😒',
  // Códigos chilenos (ver CHILEAN_SHORTCUTS para su historia). 77 = 🤭: se distingue del guiño ;) 😉.
  '1313': '😏',
  'k9': '😑',
  'K9': '😑',
  '77': '🤭',
  ':O': '😮',
  ':o': '😮',
  ':@': '😠',
  ':S': '😕',
  ':s': '😕',
  ':$': '😳',
  ':|': '😐',
  ":'(": '😢',
  '8)': '😎',
  '8-)': '😎',
  '(H)': '😎',
  '(h)': '😎',
  '(A)': '😇',
  '(a)': '😇',
  '(6)': '😈',
  '(y)': '👍',
  '(Y)': '👍',
  '(n)': '👎',
  '(N)': '👎',
  '<3': '❤️',
  '(L)': '❤️',
  '(l)': '❤️',
  '(U)': '💔',
  '(u)': '💔',
  '(K)': '💋',
  '(k)': '💋',
  '(F)': '🌹',
  '(f)': '🌹',
  '(*)': '⭐',
  '(coffee)': '☕',
  '(C)': '☕',
  '(c)': '☕',
  '(B)': '🍺',
  '(b)': '🍺',
  '(D)': '🍸',
  '(d)': '🍸',
  '(^)': '🎂',
  '(G)': '🎁',
  '(g)': '🎁',
  '(8)': '🎵',
  '(S)': '🌙',
  '(#)': '☀️',
  '(R)': '🌈',
  '(r)': '🌈',
  '(E)': '✉️',
  '(e)': '✉️',
  '(O)': '⏰',
  '(o)': '⏰',
  '(mp)': '📱',
  '(pi)': '🍕',
  '(ip)': '🏝️',
  '(@)': '🐱',
  '(&)': '🐶',
}

// ───────────── Tokenizador de atajos (función pura; ver scripts/test-shortcuts.mjs) ─────────────
// Reglas para evitar falsos positivos (el texto guardado en la BD nunca cambia, solo el render):
//  • Un atajo solo se reconoce como TOKEN AISLADO. Antes: inicio de texto, espacio, ( [ { " ' ¡ ¿ o un emoji.
//    Después: fin de texto, espacio, . , ! ? ; … comillas, ] } o un emoji. Así "113130", "$1313", "#k9", "@77",
//    "k9@x.com", "1313.50" (precio) o "k9.com" (dominio) no se convierten. (URLs y `código` se separan antes.)
//  • 1313 y 77 (números): además NO se convierten si la palabra de al lado es un número o una palabra de
//    cantidad ("77 personas", "1313 pesos", "56 1313").
//  • 77 es el más ambiguo: solo se convierte si el mensaje es exactamente "77" o si va PEGADO (sin espacio) a
//    puntuación o a un emoji ("77!", "(77)", "😂77"). Nunca suelto en medio de una frase.
const QUANTITY_WORDS = new Set([
  'personas', 'persona', 'gente', 'pesos', 'peso', 'clp', 'usd', 'dolares', 'dólares', 'euros', 'lucas', 'luca', 'mil',
  'km', 'kms', 'kg', 'kgs', 'kilos', 'kilo', 'metros', 'mts', 'cm', 'años', 'año', 'dias', 'días', 'dia', 'día', 'horas',
  'hora', 'hrs', 'minutos', 'min', 'segundos', 'seg', 'veces', 'vez', 'litros', 'ml', 'mg', 'grados', 'unidades', 'items',
  'likes', 'seguidores', 'cuotas', 'puntos', 'pts', 'kb', 'mb', 'gb', 'x',
])
const NUMERIC_CODES = new Set(['1313', '77'])
const OPEN_PUNCT = '([{"\'¡¿'
const CLOSE_PUNCT = '.,!?;…"\']}'

const KEYS_BY_LENGTH = Object.keys(MSN_SHORTCUTS).sort((a, b) => b.length - a.length)
const KEY_RE = new RegExp(KEYS_BY_LENGTH.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g')
const PICTO = /[\p{Extended_Pictographic}️]/u

const lastChar = (t: string) => Array.from(t.slice(-2)).pop() ?? ''
const firstChar = (t: string) => Array.from(t.slice(0, 2))[0] ?? ''
const wordClean = (w: string) => w.toLowerCase().replace(/^[^\p{L}\p{N}%]+|[^\p{L}\p{N}%]+$/gu, '')
const isQuantity = (w: string) => /^[\d.,]+%?$/.test(w) || QUANTITY_WORDS.has(w)

export type ShortcutToken = { type: 'text'; value: string } | { type: 'shortcut'; key: string; emoji: string }

function isIsolated(text: string, start: number, end: number, key: string, whole: string) {
  const prev = lastChar(text.slice(0, start))
  const next = firstChar(text.slice(end))
  const prevOk = !prev || /\s/.test(prev) || OPEN_PUNCT.includes(prev) || PICTO.test(prev)
  // ')' cierra un paréntesis solo tras atajos alfanuméricos: "(77)" sí, pero ":))" no es ":)" + ")".
  let nextOk = !next || /\s/.test(next) || CLOSE_PUNCT.includes(next) || PICTO.test(next) || (next === ')' && /[\p{L}\p{N}]$/u.test(key))
  if (!prevOk || !nextOk) return false
  // "k9.com", "1313.50", "1313,5": un signo seguido de letra o dígito no es puntuación de cierre.
  if ((next === '.' || next === ',') && /[\p{L}\p{N}]/u.test(firstChar(text.slice(end + 1)))) nextOk = false
  if (!nextOk) return false
  if (NUMERIC_CODES.has(key)) {
    const before = text.slice(0, start).match(/(\S+)\s+$/)
    const after = text.slice(end).match(/^\s+(\S+)/)
    if (before && isQuantity(wordClean(before[1]))) return false
    if (after && isQuantity(wordClean(after[1]))) return false
  }
  if (key === '77') {
    const exact = whole.trim() === '77'
    const glued = (!!prev && !/\s/.test(prev)) || (!!next && !/\s/.test(next))
    if (!exact && !glued) return false
  }
  return true
}

/** Divide un texto en trozos de texto y atajos aislados. `whole` = mensaje completo (para la regla de "77"). */
export function tokenizeShortcuts(text: string, whole: string = text): ShortcutToken[] {
  const out: ShortcutToken[] = []
  let last = 0
  for (const m of text.matchAll(KEY_RE)) {
    const start = m.index!
    const end = start + m[0].length
    if (start < last || !isIsolated(text, start, end, m[0], whole)) continue
    if (start > last) out.push({ type: 'text', value: text.slice(last, start) })
    out.push({ type: 'shortcut', key: m[0], emoji: MSN_SHORTCUTS[m[0]] })
    last = end
  }
  if (last < text.length) out.push({ type: 'text', value: text.slice(last) })
  return out
}

export function applyShortcuts(text: string) {
  return tokenizeShortcuts(text)
    .map((t) => (t.type === 'text' ? t.value : t.emoji))
    .join('')
}

// ───────────── Catálogo para la pestaña "Atajos MSN" y los tooltips ─────────────
export type ShortcutEntry = { code: string; also?: string[]; emoji: string; meaning: string; history?: string }

export const CHILEAN_SHORTCUTS: ShortcutEntry[] = [
  {
    code: '1313', emoji: '😏', meaning: 'Picardía',
    history: '1313: de un emoticón personalizado de MSN a código clásico para coquetear o tirar talla con doble sentido.',
  },
  {
    code: 'k9', also: ['K9'], emoji: '😑', meaning: 'Desgano',
    history: 'k9: nació en Fotolog y se masificó en MSN; desgano, fastidio o mala onda (como -_-).',
  },
  {
    code: '77', emoji: '🤭', meaning: 'Talla interna',
    history: '77: código de la época para un guiño o talla interna entre contactos.',
  },
]

export const CLASSIC_SHORTCUTS: ShortcutEntry[] = [
  { code: ':)', also: [':-)'], emoji: '🙂', meaning: 'Sonrisa' },
  { code: ':D', also: [':-D'], emoji: '😃', meaning: 'Risa' },
  { code: ';)', also: [';-)'], emoji: '😉', meaning: 'Guiño' },
  { code: ':P', also: [':-P', ':p', ':-p'], emoji: '😛', meaning: 'Sacando la lengua' },
  { code: ':(', also: [':-('], emoji: '🙁', meaning: 'Triste' },
  { code: ":'(", emoji: '😢', meaning: 'Llorando' },
  { code: '(H)', also: ['(h)', '8)', '8-)'], emoji: '😎', meaning: 'Canchero, con lentes de sol' },
  { code: '(L)', also: ['(l)', '<3'], emoji: '❤️', meaning: 'Corazón' },
  { code: 'xD', also: ['XD', 'xd'], emoji: '😆', meaning: 'Carcajada' },
  { code: '¬¬', emoji: '😒', meaning: 'Mirada de reojo, sarcasmo' },
]

export const MORE_SHORTCUTS: ShortcutEntry[] = [
  { code: '(y)', also: ['(Y)'], emoji: '👍', meaning: 'Me gusta' },
  { code: '(n)', also: ['(N)'], emoji: '👎', meaning: 'No me gusta' },
  { code: ':O', also: [':o'], emoji: '😮', meaning: 'Sorpresa' },
  { code: ':@', emoji: '😠', meaning: 'Enojo' },
  { code: ':S', also: [':s'], emoji: '😕', meaning: 'Confusión' },
  { code: ':$', emoji: '😳', meaning: 'Vergüenza' },
  { code: ':|', emoji: '😐', meaning: 'Serio' },
  { code: '(A)', also: ['(a)'], emoji: '😇', meaning: 'Angelito' },
  { code: '(6)', emoji: '😈', meaning: 'Diablillo' },
  { code: '(U)', also: ['(u)'], emoji: '💔', meaning: 'Corazón roto' },
  { code: '(K)', also: ['(k)'], emoji: '💋', meaning: 'Beso' },
  { code: '(F)', also: ['(f)'], emoji: '🌹', meaning: 'Rosa' },
  { code: '(*)', emoji: '⭐', meaning: 'Estrella' },
  { code: '(C)', also: ['(c)', '(coffee)'], emoji: '☕', meaning: 'Café' },
  { code: '(B)', also: ['(b)'], emoji: '🍺', meaning: 'Cerveza' },
  { code: '(D)', also: ['(d)'], emoji: '🍸', meaning: 'Trago' },
  { code: '(^)', emoji: '🎂', meaning: 'Torta' },
  { code: '(G)', also: ['(g)'], emoji: '🎁', meaning: 'Regalo' },
  { code: '(8)', emoji: '🎵', meaning: 'Música' },
  { code: '(S)', emoji: '🌙', meaning: 'Luna' },
  { code: '(#)', emoji: '☀️', meaning: 'Sol' },
  { code: '(R)', also: ['(r)'], emoji: '🌈', meaning: 'Arcoíris' },
  { code: '(E)', also: ['(e)'], emoji: '✉️', meaning: 'Correo' },
  { code: '(O)', also: ['(o)'], emoji: '⏰', meaning: 'Hora' },
  { code: '(mp)', emoji: '📱', meaning: 'Celular' },
  { code: '(pi)', emoji: '🍕', meaning: 'Pizza' },
  { code: '(ip)', emoji: '🏝️', meaning: 'Isla' },
  { code: '(@)', emoji: '🐱', meaning: 'Gato' },
  { code: '(&)', emoji: '🐶', meaning: 'Perro' },
]

const INFO = new Map<string, ShortcutEntry>()
for (const e of [...CLASSIC_SHORTCUTS, ...CHILEAN_SHORTCUTS, ...MORE_SHORTCUTS]) {
  INFO.set(e.code, e)
  for (const a of e.also ?? []) INFO.set(a, e)
}

/** Significado (y, si existe, historia) de un atajo ya reconocido. */
export function shortcutInfo(key: string): { label: string; title: string; history?: string } {
  const e = INFO.get(key)
  if (!e) return { label: key, title: key }
  return { label: `${key}: ${e.meaning.toLowerCase()}`, title: e.history ?? `${key} · ${e.meaning}`, history: e.history }
}

const EMOJI_RE =
  /(?:\p{RI}\p{RI}|[#*0-9]️?⃣|\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?(?:‍\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?)*)/gu
const URL_RE = /(https?:\/\/[^\s]+)/g

export type Segment = { type: 'text' | 'emoji' | 'url' | 'code'; value: string } | { type: 'shortcut'; value: string; key: string }

// Divide un mensaje en texto, emojis, URLs y `código` (URLs y código no se tocan).
export function segmentMessage(body: string, whole: string = body): Segment[] {
  const out: Segment[] = []
  const parts = body.split(/(`[^`]+`)/g)
  for (const part of parts) {
    if (!part) continue
    if (part.startsWith('`') && part.endsWith('`') && part.length > 1) {
      out.push({ type: 'code', value: part.slice(1, -1) })
      continue
    }
    for (const chunk of part.split(URL_RE)) {
      if (!chunk) continue
      if (/^https?:\/\//.test(chunk)) {
        out.push({ type: 'url', value: chunk })
        continue
      }
      for (const tok of tokenizeShortcuts(chunk, whole)) {
        if (tok.type === 'shortcut') {
          out.push({ type: 'shortcut', value: tok.emoji, key: tok.key })
          continue
        }
        const text = tok.value
        let last = 0
        for (const m of text.matchAll(EMOJI_RE)) {
          if (m.index! > last) out.push({ type: 'text', value: text.slice(last, m.index) })
          out.push({ type: 'emoji', value: m[0] })
          last = m.index! + m[0].length
        }
        if (last < text.length) out.push({ type: 'text', value: text.slice(last) })
      }
    }
  }
  return out
}

// Stickers: Fluent 3D grandes (body = codepoints).
export const STICKERS = [
  '1f600', '1f602', '1f60d', '1f618', '1f60e', '1f97a', '1f62d', '1f621',
  '1f914', '1f973', '1f634', '1f92f', '2764-fe0f', '1f496', '1f525', '1f389',
  '1f382', '1f381', '2615', '1f355', '1f354', '1f37f', '1f44d', '1f44f',
  '1f64c', '1f308', '1f431', '1f436',
]
