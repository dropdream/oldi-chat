'use client'

import { X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { Avatar } from '@/components/oldi/avatar'
import { claimNudgeSlot, installNudgeAudioUnlock, playNudgeSound, prefersReducedMotion, vibrateNudge } from '@/components/oldi/nudge'
import { useShell } from '@/components/oldi/shell-context'
import { PROFILE_COLUMNS, type Message, type Profile } from '@/components/oldi/types'
import { createClient } from '@/lib/supabase/client'
import { getNickname } from '@/components/contacts/contact-meta'
import { useNowPlayingReporter } from '@/components/music/useNowPlayingReporter'
import { useMentionWatcher } from '@/components/social/useMentionWatcher'
import { useRequestWatcher } from '@/components/social/useRequestWatcher'

type NoticeAction = { label: string; run: () => void; primary?: boolean }
type Notice = { id: number; conversationId?: string; directUserId?: string; sender: Profile; title: string; text: string; actions?: NoticeAction[]; href?: string }

// Otros módulos (p. ej. «X acaba de iniciar sesión») publican avisos en la misma pila.
export function pushNotice(n: Omit<Notice, 'id'>) {
  window.dispatchEvent(new CustomEvent('oldi:notice', { detail: n }))
}

const MAX_STACK = 3
const LIFETIME_MS = 6000

function preview(m: Message): string {
  switch (m.kind) {
    case 'image':
    case 'sticker':
      return '📷 Foto'
    case 'video':
      return '🎬 Video'
    case 'audio':
      return '🎤 Nota de voz'
    case 'file':
      return '📎 Archivo'
    case 'poll':
      return '📊 Encuesta'
    case 'raffle':
      return '🎁 Sorteo'
    case 'nudge':
      return 'te envió un zumbido'
    default:
      return m.attachment && (m.attachment as { post_id?: string }).post_id ? '🔗 Compartió una publicación' : m.body
  }
}

// Aviso global estilo MSN (esquina inferior derecha): mensajes y zumbidos de conversaciones que no tienes abiertas.
export function GlobalNotifier() {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const { me, contacts, conversations, unread, openDirect } = useShell()
  const [notices, setNotices] = useState<Notice[]>([])
  const seq = useRef(0)
  const data = useRef({ contacts, conversations })
  const blocked = useRef(new Set<string>())
  useRequestWatcher()
  useMentionWatcher()
  useNowPlayingReporter()

  useEffect(() => {
    data.current = { contacts, conversations }
  }, [contacts, conversations])

  useEffect(() => {
    installNudgeAudioUnlock()
    supabase
      .from('blocks')
      .select('blocked_id')
      .eq('blocker_id', me.id)
      .then(({ data: rows }) => {
        blocked.current = new Set((rows ?? []).map((r: { blocked_id: string }) => r.blocked_id))
      })
  }, [supabase, me.id])

  // Título de la pestaña: «(3) Oldi Chat» con los no leídos.
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s*/, '')
    document.title = unread.size ? `(${unread.size}) ${base}` : base
  }, [unread])

  useEffect(() => {
    const on = (e: Event) => {
      const n = (e as CustomEvent<Omit<Notice, 'id'>>).detail
      setNotices((cur) => [...cur, { ...n, id: ++seq.current }].slice(-MAX_STACK))
    }
    window.addEventListener('oldi:notice', on)
    return () => window.removeEventListener('oldi:notice', on)
  }, [])

  const dismiss = useCallback((id: number) => setNotices((cur) => cur.filter((n) => n.id !== id)), [])

  const shakeScreen = useCallback(() => {
    const root = document.querySelector<HTMLElement>('.aero-sky.h-dvh') ?? document.body
    const cls = prefersReducedMotion() ? 'aero-flash' : 'aero-shake'
    root.classList.remove('aero-shake', 'aero-flash')
    void root.offsetWidth
    root.classList.add(cls)
    setTimeout(() => root.classList.remove(cls), 1000)
  }, [])

  useEffect(() => {
    let cancelled = false
    let channel: ReturnType<typeof supabase.channel> | null = null

    const handle = async (m: Message) => {
      if (m.sender_id === me.id || !m.sender_id || m.kind === 'system') return
      if (blocked.current.has(m.sender_id)) return
      // Con ese chat abierto manda el chat (sin popup ni doble sonido).
      const open = new URLSearchParams(window.location.search).get('c')
      if (window.location.pathname === '/app' && open === m.conversation_id && !document.hidden) return

      const { contacts: cs, conversations: cvs } = data.current
      const conv = cvs.find((c) => c.id === m.conversation_id)
      let sender: Profile | undefined = conv?.members.find((x) => x.id === m.sender_id) ?? cs.find((c) => c.id === m.sender_id)
      if (!sender) {
        const { data: p } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', m.sender_id).maybeSingle()
        sender = (p as Profile | null) ?? undefined
      }
      if (!sender || cancelled) return

      const group = conv?.type === 'group'
      const name = getNickname(sender.id) ?? sender.display_name
      let title = group ? `${name} en ${conv?.name || 'Grupo'}` : name
      let text = preview(m)

      if (m.kind === 'nudge') {
        text = group ? `${name} te envió un zumbido` : 'te envió un zumbido'
        title = group ? conv?.name || 'Grupo' : name
        if (claimNudgeSlot()) {
          void playNudgeSound()
          vibrateNudge()
          shakeScreen()
        }
      } else if (m.kind === 'text') {
        if (!group) text = `dice: ${text}`
      }

      const id = ++seq.current
      setNotices((cur) => [...cur, { id, conversationId: m.conversation_id, sender, title, text }].slice(-MAX_STACK))
    }

    supabase.realtime.setAuth().then(() => {
      if (cancelled) return
      channel = supabase
        .channel(`notify:${me.id}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => void handle(p.new as Message))
        .subscribe()
    })
    return () => {
      cancelled = true
      if (channel) supabase.removeChannel(channel)
    }
  }, [supabase, me.id, shakeScreen])

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[95] flex flex-col gap-2 md:inset-x-auto md:top-auto md:right-5 md:bottom-5 md:w-[340px] md:flex-col-reverse"
    >
      {notices.map((n) => (
        <Toast
          key={n.id}
          n={n}
          onClose={() => dismiss(n.id)}
          onOpen={() => {
            dismiss(n.id)
            if (n.directUserId) void openDirect(n.directUserId)
            else if (n.href) router.push(n.href)
            else if (n.conversationId) router.push(`/app?c=${n.conversationId}`)
            else router.push(`/app/u/${n.sender.username}`)
          }}
        />
      ))}
    </div>
  )
}

function Toast({ n, onOpen, onClose }: { n: Notice; onOpen: () => void; onClose: () => void }) {
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused) return
    const t = setTimeout(onClose, LIFETIME_MS)
    return () => clearTimeout(t)
  }, [paused, onClose])

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="pointer-events-auto relative min-h-[84px] overflow-hidden rounded-2xl border border-white bg-white/90 shadow-[0_12px_32px_-8px_rgba(10,61,145,0.35)] backdrop-blur-xl animate-in fade-in slide-in-from-bottom-4 duration-[250ms]"
    >
      <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0B5FFF] to-[#38BDF8]" />
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 p-3.5 pt-4 pr-9 text-left">
        <Avatar url={n.sender.avatar_url} name={n.sender.display_name} seed={n.sender.username} size={48} status={n.sender.status} />
        <span className="min-w-0 text-sm">
          <b className="block truncate text-aero-blue-dark">{n.title}</b>
          <span className="line-clamp-2 break-words text-slate-600">{n.text}</span>
        </span>
      </button>
      {n.actions && (
        <div className="flex gap-2 px-3.5 pb-3">
          {n.actions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => {
                a.run()
                onClose()
              }}
              className={`h-11 min-w-11 flex-1 rounded-xl px-3 text-sm font-bold ${a.primary ? 'bg-[#0B5FFF] text-white hover:bg-[#0A3D91]' : 'border border-[#0A3D91]/25 bg-white text-[#0A3D91] hover:bg-[#EAF3FF]'}`}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        aria-label="Cerrar aviso"
        onClick={onClose}
        className="absolute top-2.5 right-2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}
