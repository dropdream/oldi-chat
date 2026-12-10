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

const SHORTCUT_RE = new RegExp(
  `(^|\\s)(${Object.keys(MSN_SHORTCUTS)
    .sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})(?=$|\\s|[.,!?])`,
  'g',
)

export function applyShortcuts(text: string) {
  return text.replace(SHORTCUT_RE, (_, pre: string, key: string) => pre + MSN_SHORTCUTS[key])
}

const EMOJI_RE =
  /(?:\p{RI}\p{RI}|[#*0-9]️?⃣|\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?(?:‍\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?)*)/gu
const URL_RE = /(https?:\/\/[^\s]+)/g

export type Segment = { type: 'text' | 'emoji' | 'url' | 'code'; value: string }

// Divide un mensaje en texto, emojis, URLs y `código` (URLs y código no se tocan).
export function segmentMessage(body: string): Segment[] {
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
      const text = applyShortcuts(chunk)
      let last = 0
      for (const m of text.matchAll(EMOJI_RE)) {
        if (m.index! > last) out.push({ type: 'text', value: text.slice(last, m.index) })
        out.push({ type: 'emoji', value: m[0] })
        last = m.index! + m[0].length
      }
      if (last < text.length) out.push({ type: 'text', value: text.slice(last) })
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
