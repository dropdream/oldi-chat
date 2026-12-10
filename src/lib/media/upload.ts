import type { SupabaseClient } from '@supabase/supabase-js'

import type { Attachment, PreparedMedia } from './types'

export const BUCKET = 'chat-media'

function extOf(name: string, mime: string): string {
  const m = /\.([a-z0-9]{1,8})$/i.exec(name)
  if (m) return m[1].toLowerCase()
  return mime.split('/')[1]?.split('+')[0] || 'bin'
}

export async function uploadPrepared(
  supabase: SupabaseClient,
  conversationId: string,
  media: PreparedMedia,
): Promise<Attachment> {
  const id = crypto.randomUUID()
  const path = `${conversationId}/${id}.${extOf(media.name, media.mime)}`
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, media.blob, { contentType: media.mime, cacheControl: '31536000', upsert: false })
  if (error) throw new Error(error.message)

  let thumb_path: string | undefined
  if (media.thumb) {
    const tp = `${conversationId}/${id}_thumb.webp`
    const { error: tErr } = await supabase.storage
      .from(BUCKET)
      .upload(tp, media.thumb, { contentType: media.thumb.type || 'image/webp', cacheControl: '31536000' })
    if (!tErr) thumb_path = tp
  }

  return {
    path,
    mime: media.mime,
    size: media.blob.size,
    width: media.width,
    height: media.height,
    duration: media.duration,
    thumb_path,
    name: media.name,
  }
}

// URLs firmadas en memoria durante 50 min (la firma dura 1 h).
const TTL_MS = 50 * 60 * 1000
const cache = new Map<string, { url: string; exp: number }>()
const inflight = new Map<string, Promise<string | null>>()

export async function signedUrl(supabase: SupabaseClient, path: string): Promise<string | null> {
  const hit = cache.get(path)
  if (hit && hit.exp > Date.now()) return hit.url
  const pending = inflight.get(path)
  if (pending) return pending
  const p = supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 3600)
    .then(({ data }) => {
      if (!data?.signedUrl) return null
      cache.set(path, { url: data.signedUrl, exp: Date.now() + TTL_MS })
      return data.signedUrl
    })
    .finally(() => inflight.delete(path))
  inflight.set(path, p)
  return p
}
