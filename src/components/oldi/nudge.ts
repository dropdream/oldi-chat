// Zumbido: sonido (public/sounds/nudge.mp3), vibración en móvil y límite de 1 cada 10 s.
export const NUDGE_COOLDOWN_MS = 10_000
const SRC = '/sounds/nudge.mp3'
const VOLUME = 0.8

let audio: HTMLAudioElement | null = null
let unlocked = false
let listening = false

// Un único HTMLAudioElement precargado; se reutiliza (currentTime = 0) en cada zumbido.
function getAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null
  if (!audio) {
    audio = new Audio(SRC)
    audio.preload = 'auto'
    audio.volume = VOLUME
    audio.load()
  }
  return audio
}

// Política de autoplay: el navegador solo permite sonar tras una interacción. En la primera pulsación/tecla
// se hace un play()+pause() silencioso para "desbloquear" el elemento; así el zumbido RECIBIDO por Realtime suena.
export function installNudgeAudioUnlock() {
  if (typeof window === 'undefined' || listening) return
  listening = true
  const events = ['pointerdown', 'keydown'] as const
  const cleanup = () => events.forEach((e) => window.removeEventListener(e, unlock, true))
  function unlock() {
    if (unlocked) return cleanup()
    const a = getAudio()
    if (!a) return
    a.muted = true
    a.play()
      .then(() => {
        a.pause()
        a.currentTime = 0
        a.muted = false
        unlocked = true
        cleanup()
      })
      .catch(() => {
        a.muted = false // se reintenta en la próxima interacción
      })
  }
  events.forEach((e) => window.addEventListener(e, unlock, true))
}

// Reproduce el zumbido. Si el navegador lo rechaza (sin interacción previa) devuelve false y la sacudida sigue igual.
export async function playNudgeSound(): Promise<boolean> {
  const a = getAudio()
  if (!a) return false
  try {
    a.muted = false
    a.volume = VOLUME
    a.currentTime = 0
    await a.play()
    return true
  } catch {
    return false
  }
}

export function vibrateNudge() {
  try {
    navigator.vibrate?.([80, 40, 80])
  } catch {
    // ignorar
  }
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Límite compartido (chat abierto + avisos globales): como máximo un zumbido cada NUDGE_COOLDOWN_MS.
let lastNudgeSlot = 0
export function claimNudgeSlot(): boolean {
  const now = Date.now()
  if (now - lastNudgeSlot < NUDGE_COOLDOWN_MS) return false
  lastNudgeSlot = now
  return true
}
