import type { PreparedMedia } from './types'

// Lee la duración (s) de un archivo de audio; null si el navegador no la conoce.
export function audioDuration(blob: Blob): Promise<number | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob)
    const a = new Audio()
    const done = (d?: number) => {
      URL.revokeObjectURL(url)
      resolve(d && Number.isFinite(d) ? Math.round(d * 10) / 10 : undefined)
    }
    a.preload = 'metadata'
    a.onloadedmetadata = () => done(a.duration)
    a.onerror = () => done()
    setTimeout(() => done(), 4000)
    a.src = url
  })
}

export async function prepareAudio(file: File): Promise<PreparedMedia> {
  return {
    kind: 'audio',
    blob: file,
    mime: file.type || 'audio/mpeg',
    name: file.name,
    originalSize: file.size,
    duration: await audioDuration(file),
  }
}

// Formato de grabación soportado: Opus/WebM (Chrome, Firefox) o AAC/MP4 (Safari).
export function recorderMime(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm']
  if (typeof MediaRecorder === 'undefined') return ''
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
}

export function formatDuration(s?: number) {
  if (!s || !Number.isFinite(s)) return '0:00'
  const t = Math.round(s)
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}
