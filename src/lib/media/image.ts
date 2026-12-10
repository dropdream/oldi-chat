import type { PreparedMedia } from './types'

const MAX_SIDE = 1600
const THUMB_SIDE = 320
const GIF_MAX = 8 * 1024 * 1024

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<{ blob: Blob; mime: string }> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (webp) => {
        if (webp && webp.type === 'image/webp') return resolve({ blob: webp, mime: 'image/webp' })
        canvas.toBlob(
          (jpg) => (jpg ? resolve({ blob: jpg, mime: 'image/jpeg' }) : reject(new Error('No se pudo codificar la imagen'))),
          'image/jpeg',
          quality,
        )
      },
      'image/webp',
      quality,
    )
  })
}

function drawScaled(bitmap: ImageBitmap, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, w, h)
  return { canvas, w, h }
}

export async function prepareImage(file: File): Promise<PreparedMedia> {
  const base = file.name.replace(/\.[^.]+$/, '') || 'imagen'

  // GIF animado: se sube tal cual si es razonable.
  if (file.type === 'image/gif' && file.size < GIF_MAX) {
    const bmp = await createImageBitmap(file)
    const { canvas } = drawScaled(bmp, THUMB_SIDE)
    const thumb = (await canvasToBlob(canvas, 0.7)).blob
    const res: PreparedMedia = {
      kind: 'image', blob: file, mime: 'image/gif', name: file.name, originalSize: file.size,
      width: bmp.width, height: bmp.height, thumb,
    }
    bmp.close()
    return res
  }

  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const { canvas, w, h } = drawScaled(bitmap, MAX_SIDE)
    const { blob, mime } = await canvasToBlob(canvas, 0.8)
    const thumb = (await canvasToBlob(drawScaled(bitmap, THUMB_SIDE).canvas, 0.7)).blob
    // Si la recompresión no ayuda (p. ej. PNG ya pequeño), conserva el original.
    if (blob.size >= file.size && bitmap.width <= MAX_SIDE && bitmap.height <= MAX_SIDE) {
      return {
        kind: 'image', blob: file, mime: file.type || 'image/png', name: file.name, originalSize: file.size,
        width: bitmap.width, height: bitmap.height, thumb,
      }
    }
    const ext = mime === 'image/webp' ? 'webp' : 'jpg'
    return { kind: 'image', blob, mime, name: `${base}.${ext}`, originalSize: file.size, width: w, height: h, thumb }
  } finally {
    bitmap.close()
  }
}
