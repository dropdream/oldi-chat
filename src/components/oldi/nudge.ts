// Zumbido: sonido corto propio (WebAudio, sin samples), vibración en móvil y límite de 1 cada 10 s.
export const NUDGE_COOLDOWN_MS = 10_000

let ctx: AudioContext | null = null

// Dos ráfagas graves cortas (~0,32 s en total), generadas con osciladores.
export function playNudgeSound() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    ctx ??= new AC()
    if (ctx.state === 'suspended') void ctx.resume()
    const t0 = ctx.currentTime
    ;[0, 0.17].forEach((delay, i) => {
      const osc = ctx!.createOscillator()
      const gain = ctx!.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(i === 0 ? 330 : 247, t0 + delay)
      osc.frequency.exponentialRampToValueAtTime(i === 0 ? 220 : 165, t0 + delay + 0.13)
      gain.gain.setValueAtTime(0.0001, t0 + delay)
      gain.gain.exponentialRampToValueAtTime(0.22, t0 + delay + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + 0.14)
      osc.connect(gain).connect(ctx!.destination)
      osc.start(t0 + delay)
      osc.stop(t0 + delay + 0.15)
    })
  } catch {
    // Sin audio disponible o bloqueado por el navegador: el zumbido sigue siendo visual.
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
