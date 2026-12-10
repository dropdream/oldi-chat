import { prepareAudio } from './audio'
import { prepareImage } from './image'
import { MAX_BYTES, kindOf, type PreparedMedia } from './types'
import { prepareVideo } from './video'

export * from './types'

export async function prepareMedia(
  file: File,
  onProgress: (p: number) => void,
  signal?: AbortSignal,
): Promise<PreparedMedia> {
  if (file.size > MAX_BYTES) throw new Error('El archivo supera el máximo de 50 MB')
  const kind = kindOf(file)
  if (kind === 'image') {
    try {
      const r = await prepareImage(file)
      onProgress(1)
      return r
    } catch {
      // Formato que el navegador no decodifica: se envía como archivo.
    }
  } else if (kind === 'audio') {
    onProgress(1)
    return prepareAudio(file)
  } else if (kind === 'video') {
    try {
      return await prepareVideo(file, onProgress, signal)
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
    }
  }
  onProgress(1)
  return {
    kind: kind === 'image' ? 'file' : kind,
    blob: file,
    mime: file.type || 'application/octet-stream',
    name: file.name,
    originalSize: file.size,
  }
}
