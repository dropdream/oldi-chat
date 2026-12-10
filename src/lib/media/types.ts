export type Attachment = {
  path: string
  mime: string
  size: number
  width?: number
  height?: number
  duration?: number
  thumb_path?: string
  name: string
}

export type MediaKind = 'image' | 'video' | 'file' | 'audio'

export type PreparedMedia = {
  kind: MediaKind
  blob: Blob
  mime: string
  name: string
  originalSize: number
  width?: number
  height?: number
  duration?: number
  thumb?: Blob
}

export const MAX_BYTES = 50 * 1024 * 1024

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

export function kindOf(file: File): MediaKind {
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('video/')) return 'video'
  if (file.type.startsWith('audio/')) return 'audio'
  return 'file'
}
