import type { PreparedMedia } from './types'

const SKIP_BELOW = 8 * 1024 * 1024
const TARGET_H = 720
const BITRATE = 1_500_000

function pickMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null
  const options = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ]
  return options.find((m) => MediaRecorder.isTypeSupported(m)) ?? null
}

function loadVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video')
    v.preload = 'auto'
    v.playsInline = true
    v.src = url
    v.onloadeddata = () => {
      // WebM de MediaRecorder sin metadatos: la duración es Infinity hasta que se busca al final.
      if (v.duration !== Infinity) return resolve(v)
      const timer = setTimeout(() => resolve(v), 4000)
      v.ontimeupdate = () => {
        if (!isFinite(v.duration)) return
        v.ontimeupdate = null
        clearTimeout(timer)
        v.currentTime = 0
        resolve(v)
      }
      v.currentTime = 1e101
    }
    v.onerror = () => reject(new Error('No se pudo leer el video'))
  })
}

function seek(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 1500)
    v.onseeked = () => {
      clearTimeout(timer)
      resolve()
    }
    v.currentTime = t
  })
}

function posterOf(v: HTMLVideoElement): Promise<Blob | undefined> {
  const scale = Math.min(1, 320 / Math.max(v.videoWidth, v.videoHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(v.videoWidth * scale))
  canvas.height = Math.max(1, Math.round(v.videoHeight * scale))
  canvas.getContext('2d')!.drawImage(v, 0, 0, canvas.width, canvas.height)
  return new Promise((res) => canvas.toBlob((b) => res(b ?? undefined), 'image/webp', 0.7))
}

export async function prepareVideo(
  file: File,
  onProgress: (p: number) => void,
  signal?: AbortSignal,
): Promise<PreparedMedia> {
  const url = URL.createObjectURL(file)
  try {
    const video = await loadVideo(url)
    const duration = video.duration
    const srcW = video.videoWidth
    const srcH = video.videoHeight
    await seek(video, isFinite(duration) ? Math.min(0.1, duration / 2) : 0)
    const thumb = await posterOf(video)

    const original: PreparedMedia = {
      kind: 'video', blob: file, mime: file.type || 'video/mp4', name: file.name, originalSize: file.size,
      width: srcW, height: srcH, duration: isFinite(duration) ? duration : undefined, thumb,
    }
    const mime = pickMime()
    if (file.size <= SKIP_BELOW || !mime || !isFinite(duration) || duration <= 0) return original

    const scale = Math.min(1, TARGET_H / Math.min(srcW, srcH))
    const w = Math.max(2, Math.round((srcW * scale) / 2) * 2)
    const h = Math.max(2, Math.round((srcH * scale) / 2) * 2)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!

    const stream = canvas.captureStream(30)
    // Audio: pista del <video> sin sonido audible (volumen 0).
    video.volume = 0
    const vs = (video as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream?.()
    vs?.getAudioTracks().forEach((t) => stream.addTrack(t))

    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: BITRATE, audioBitsPerSecond: 96_000 })
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }
    const stopped = new Promise<void>((resolve, reject) => {
      rec.onstop = () => resolve()
      rec.onerror = () => reject(new Error('Error al recodificar el video'))
    })

    await seek(video, 0)
    rec.start(500)

    let raf = 0
    const draw = () => {
      ctx.drawImage(video, 0, 0, w, h)
      onProgress(Math.min(0.99, video.currentTime / duration))
      raf = requestAnimationFrame(draw)
    }
    const finish = () => {
      cancelAnimationFrame(raf)
      video.pause()
      if (rec.state !== 'inactive') rec.stop()
    }
    signal?.addEventListener('abort', finish)
    video.onended = finish
    await video.play()
    draw()
    await stopped
    if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError')
    onProgress(1)

    const outType = mime.split(';')[0]
    const blob = new Blob(chunks, { type: outType })
    // Si no mejoró, conserva el original.
    if (blob.size === 0 || blob.size >= file.size) return original
    const ext = outType === 'video/mp4' ? 'mp4' : 'webm'
    return {
      kind: 'video', blob, mime: outType, name: file.name.replace(/\.[^.]+$/, '') + '.' + ext,
      originalSize: file.size, width: w, height: h, duration, thumb,
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}
