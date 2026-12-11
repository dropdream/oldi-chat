// Pruebas de la función pura de atajos. Ejecutar: node scripts/test-shortcuts.mjs   (Node 22.6+/24)
import assert from 'node:assert/strict'

import { applyShortcuts, segmentMessage, tokenizeShortcuts } from '../src/lib/emoji.ts'

let n = 0
const eq = (input, expected, whole) => {
  const got = whole === undefined ? applyShortcuts(input) : tokenizeShortcuts(input, whole).map((t) => (t.type === 'text' ? t.value : t.emoji)).join('')
  assert.equal(got, expected, `"${input}" -> "${got}" (esperado "${expected}")`)
  n++
}

// Clásicos (con y sin nariz)
eq(':)', '🙂'); eq(':-)', '🙂'); eq('hola :)', 'hola 🙂'); eq(':D', '😃'); eq(':-D', '😃')
eq(';)', '😉'); eq(';-)', '😉'); eq(':P', '😛'); eq(':p', '😛'); eq(':-P', '😛'); eq(':-p', '😛')
eq(':(', '🙁'); eq(':-(', '🙁'); eq(":'(", '😢'); eq('(H)', '😎'); eq('(L)', '❤️')
eq('xD', '😆'); eq('XD', '😆'); eq('jaja xD!', 'jaja 😆!'); eq('¬¬', '😒'); eq('ya po ¬¬', 'ya po 😒')
// Chilenos
eq('1313', '😏'); eq('1313 jaja', '😏 jaja'); eq('oye 1313?', 'oye 😏?'); eq('k9', '😑'); eq('K9', '😑'); eq('uf k9...', 'uf 😑...')
// 1313 / k9: no se convierten dentro de otras cosas
for (const s of ['113130', '31313', '$1313', '#1313', '@1313', '#k9', '@k9', 'k9@mail.com', 'a.k9', 'k9.com', '1313.50', '1313,5', 'ak9', 'k99', 'K9x']) eq(s, s)
// precios, horas, cantidades, teléfono
for (const s of ['cuesta 1313 pesos', 'son 1313 lucas', 'llamar al 56 1313', 'hay 1313 personas', '12 1313', '1313 km']) eq(s, s)
// 1313 en frase
eq('te vi 1313 anoche', 'te vi 😏 anoche')
// 77
eq('77', '🤭'); eq(' 77 ', ' 🤭 '); eq('77!', '🤭!'); eq('(77)', '(🤭)'); eq('jaja 😂77', 'jaja 😂🤭')
for (const s of ['77 personas', 'somos 77', 'el 77 de la calle', 'hay 77 en total', 'a las 77', '177', '770', '$77', '#77', '77.5', '77%', 'que fome 77 hoy']) eq(s, s)
// regla 77 "exacto" usa el mensaje completo (posts con hashtags/menciones parten el texto en trozos)
eq(' 77', ' 🤭', '77'); eq(' 77', ' 77', 'hola #tag 77')
// URLs y código no se tocan (segmentMessage los separa antes)
const kinds = (s) => segmentMessage(s).map((x) => x.type).join(',')
assert.equal(kinds('mira https://k9.com/1313 :)'), 'text,url,text,shortcut'); n++
assert.equal(kinds('`1313 :)`'), 'code'); n++
assert.equal(kinds('1313'), 'shortcut'); n++
// Segmentos: emoji nativos conviven con atajos
assert.equal(kinds('😂 1313'), 'emoji,text,shortcut'); n++
const seg = segmentMessage('k9')[0]; assert.deepEqual([seg.type, seg.key, seg.value], ['shortcut', 'k9', '😑']); n++
// Lo guardado no cambia: las funciones no mutan la entrada
const original = 'hola 1313 :)'; applyShortcuts(original); assert.equal(original, 'hola 1313 :)'); n++
console.log(`OK: ${n} comprobaciones`)
