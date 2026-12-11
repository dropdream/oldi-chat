'use client'

import { ArrowLeft, BellRing, MapPin, Send, Settings, Smile, Sticker, Tags, User, UserPlus, Gamepad2 } from 'lucide-react'
import Link from 'next/link'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { useChatScroll } from '@/hooks/use-chat-scroll'
import dynamic from 'next/dynamic'
import { AttachButton, MediaComposer, type SendMedia } from '@/components/chat/media/MediaComposer'
import { MediaMessage } from '@/components/chat/media/MediaMessage'
import { InteractiveButtons } from '@/components/chat/interactive/InteractiveMenu'
import { InteractiveMessage } from '@/components/chat/interactive/InteractiveMessage'
import { AudioMessage } from '@/components/chat/media/AudioMessage'
import { VoiceRecorder } from '@/components/chat/media/VoiceRecorder'
import type { Attachment } from '@/lib/media/types'
import { Avatar } from './avatar'
import { BuddyLogo } from './buddy-logo'
import { RichText, isBigEmoji } from './rich-text'
import { NUDGE_COOLDOWN_MS, claimNudgeSlot, installNudgeAudioUnlock, playNudgeSound, prefersReducedMotion, vibrateNudge } from './nudge'
import { fluentUrl } from '@/lib/emoji'
import { Dialog, MemberPicker } from './messenger-shell'
import { useShell } from './shell-context'
import { STATUS_LABEL } from './status'
import type { Message, Profile } from './types'
import { SharedPostCard, type SharedPost } from '@/components/wall/SharedPostCard'
import { NowPlayingLine } from '@/components/music/NowPlayingLine'
import { useNowPlaying } from '@/components/music/now-playing-store'
import { ContactMenu } from '@/components/contacts/ContactMenu'
import { unblockUser, useContactMeta, useDisplayName } from '@/components/contacts/contact-meta'
import { FriendshipButton } from '@/components/social/FriendshipButton'
import { GroupInterestsDialog } from '@/components/interests/GroupInterestsDialog'
import { bannerStyle } from './group-banner'
import { GroupSettingsDialog } from './group-settings'

// El selector (frimousse + datos de emojibase) se carga solo al abrir el panel.
const EmojiPanel = dynamic(() => import('./emoji-popover').then((m) => m.EmojiPanel), {
  ssr: false,
  loading: () => (
    <div className="aero-glass absolute bottom-full left-2 mb-2 flex h-[360px] w-[320px] max-w-[calc(100vw-24px)] items-center justify-center !bg-white/95 text-sm text-slate-400">
      Cargando…
    </div>
  ),
})

function dayKey(iso: string) {
  return new Date(iso).toDateString()
}

function dayLabel(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Hoy'
  if (d.toDateString() === yesterday.toDateString()) return 'Ayer'
  return d.toLocaleDateString('es', { day: 'numeric', month: 'short', ...(d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) })
}

type RealtimeChannel = ReturnType<ReturnType<typeof createClient>['channel']>

// Ventana de conversación: historial persistido en public.messages + Realtime (postgres_changes),
// zumbidos (kind='nudge') y "está escribiendo…" por broadcast.
export function Conversation({ conversationId }: { conversationId: string }) {
  const { me, conversations, conversationsLoaded, contacts, markRead, refreshConversations, deletedIds } = useShell()
  const supabase = useMemo(() => createClient(), [])
  const conv = conversations.find((c) => c.id === conversationId)
  // Conversación aún no presente en la lista (p. ej. recién creada o unida desde Lugares): refresca una vez.
  const [checkedId, setCheckedId] = useState<string | null>(null)
  useEffect(() => {
    if (!conversationsLoaded || conv || checkedId === conversationId) return
    refreshConversations().then(() => setCheckedId(conversationId))
  }, [conversationsLoaded, conv, checkedId, conversationId, refreshConversations])
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [shaking, setShaking] = useState(false)
  const [typing, setTyping] = useState<Record<string, number>>({})
  const [adding, setAdding] = useState(false)
  const [editingInterests, setEditingInterests] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const { blocked } = useContactMeta()
  const nameOf = useDisplayName()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [dragging, setDragging] = useState(false)
  const channelRef = useRef<RealtimeChannel | null>(null)
  const lastTypingSent = useRef(0)
  const lastNudge = useRef(0)
  const [flashing, setFlashing] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [recording, setRecording] = useState(false)
  const [panel, setPanel] = useState<'emojis' | 'stickers' | 'atajos' | 'games' | null>(null)
  const composerRef = useRef<HTMLDivElement>(null)
  const { containerRef, scrollToBottom } = useChatScroll()

  const membersById = useMemo(() => new Map((conv?.members ?? []).map((m) => [m.id, m])), [conv])
  const other = conv?.type === 'direct' ? conv.members.find((m) => m.id !== me.id) : undefined
  const otherNp = useNowPlaying(other?.id)

  // Zumbido recibido/enviado: sacudida (o destello de borde con prefers-reduced-motion), sonido propio y vibración.
  // Como máximo uno cada 10 s (el mensaje del chat sí se conserva siempre).
  const shake = useCallback(() => {
    if (!claimNudgeSlot()) return
    void playNudgeSound() // si el navegador lo rechaza, la sacudida/destello igual se muestra
    vibrateNudge()
    if (prefersReducedMotion()) {
      setFlashing(false)
      requestAnimationFrame(() => setFlashing(true))
      setTimeout(() => setFlashing(false), 900)
      return
    }
    setShaking(false)
    requestAnimationFrame(() => setShaking(true))
    setTimeout(() => setShaking(false), 600)
  }, [])

  // Desbloquea el audio del zumbido en la primera interacción (política de autoplay) y precarga el archivo.
  useEffect(() => {
    installNudgeAudioUnlock()
  }, [])

  useEffect(() => {
    let cancelled = false
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true)
    setMessages([])
    markRead(conversationId)
    supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data }) => {
        if (cancelled) return
        setMessages(((data ?? []) as Message[]).reverse())
        setLoading(false)
      })

    let channel: RealtimeChannel | null = null
    supabase.realtime.setAuth().then(() => {
      if (cancelled) return
      channel = supabase
      .channel(`conv:${conversationId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          const m = payload.new as Message
          setMessages((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]))
          markRead(conversationId)
          if (m.sender_id) setTyping((cur) => ({ ...cur, [m.sender_id!]: 0 }))
          if (m.kind === 'nudge') shake()
          if (m.kind === 'system') refreshConversations()
        },
      )
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload.user_id !== me.id) setTyping((cur) => ({ ...cur, [payload.user_id]: Date.now() }))
      })
      .subscribe()
      channelRef.current = channel
    })
    return () => {
      cancelled = true
      if (channel) supabase.removeChannel(channel)
      channelRef.current = null
    }
  }, [supabase, conversationId, me.id, markRead, shake, refreshConversations])

  useEffect(() => {
    scrollToBottom()
  }, [messages, scrollToBottom])

  // Limpia indicadores de escritura viejos.
  const [now, setNow] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const typingNames = Object.entries(typing)
    .filter(([, ts]) => now - ts < 3500)
    .map(([id]) => nameOf(id, membersById.get(id)?.display_name ?? 'Alguien'))

  const insert = async (body: string, kind: Message['kind'], attachment?: Attachment) => {
    const { data, error } = await supabase
      .from('messages')
      .insert({ conversation_id: conversationId, sender_id: me.id, body, kind, ...(attachment ? { attachment } : {}) })
      .select()
      .single()
    if (!error && data) setMessages((cur) => (cur.some((x) => x.id === data.id) ? cur : [...cur, data as Message]))
    setSendError(error ? (/bloque|No puedes enviar/i.test(error.message) ? 'No puedes enviar mensajes a este usuario' : /Solo puedes escribirle/i.test(error.message) ? 'Solo puedes escribirle a tus contactos. Envíale una solicitud de amistad.' : null) : null)
    return error
  }

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const body = text.trim()
    if (!body) return
    setText('')
    const error = await insert(body, 'text')
    if (error) setText(body)
  }

  const sendMedia: SendMedia = async (kind, caption, attachment) => {
    const error = await insert(caption, kind, attachment)
    if (error) throw new Error(error.message)
  }

  const nudge = async () => {
    if (Date.now() - lastNudge.current < NUDGE_COOLDOWN_MS) return
    lastNudge.current = Date.now()
    shake()
    await insert(`${me.display_name} ha enviado un zumbido.`, 'nudge')
  }

  useEffect(() => {
    if (!panel) return
    const onDown = (e: PointerEvent) => {
      if (composerRef.current && !composerRef.current.contains(e.target as Node)) setPanel(null)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPanel(null)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [panel])

  const insertEmoji = (emoji: string) => {
    const el = inputRef.current
    const start = el?.selectionStart ?? text.length
    const end = el?.selectionEnd ?? text.length
    const next = text.slice(0, start) + emoji + text.slice(end)
    setText(next)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + emoji.length, start + emoji.length)
    })
  }

  const onType = (v: string) => {
    setText(v)
    if (Date.now() - lastTypingSent.current > 1500 && channelRef.current) {
      lastTypingSent.current = Date.now()
      channelRef.current.send({ type: 'broadcast', event: 'typing', payload: { user_id: me.id } })
    }
  }

  if (!conv && deletedIds.has(conversationId)) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-slate-500">
        <BuddyLogo size={64} />
        <p className="font-semibold text-aero-blue-dark">Este grupo fue eliminado.</p>
        <p className="text-sm">Quien lo creó lo eliminó junto con sus mensajes y archivos.</p>
        <Link href="/app" className="aero-btn">
          Volver a tus chats
        </Link>
      </div>
    )
  }

  if (conversationsLoaded && !conv && checkedId === conversationId) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-slate-500">
        <BuddyLogo size={64} />
        <p className="font-semibold text-aero-blue-dark">Esta conversación no existe o no tienes acceso.</p>
        <Link href="/app" className="aero-btn">
          Volver a tus chats
        </Link>
      </div>
    )
  }

  const title = conv?.type === 'group' ? conv.name || 'Grupo' : (other ? nameOf(other.id, other.display_name) : 'Conversación')

  return (
    <div
      className={cn('relative flex h-full min-h-0 flex-1 flex-col p-0 md:p-4', shaking && 'aero-shake', flashing && 'aero-flash')}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDragging(true)
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false)
      }}
      onDrop={(e) => {
        setDragging(false)
        const files = Array.from(e.dataTransfer.files)
        if (files.length) {
          e.preventDefault()
          setPendingFiles((cur) => [...cur, ...files])
        }
      }}
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-40 flex items-center justify-center rounded-2xl border-2 border-dashed border-aero-blue bg-sky-100/70 text-lg font-semibold text-aero-blue backdrop-blur-sm">
          Suelta aquí para enviar
        </div>
      )}
      <div className="aero-glass flex min-h-0 flex-1 flex-col overflow-hidden !rounded-none md:!rounded-2xl">
        {/* Barra de título */}
        <header
          className="aero-titlebar flex items-center gap-3 px-3 py-2.5"
          style={conv?.type === 'group' ? bannerStyle(conv.banner_url, conv.banner_color) : undefined}
        >
          <Link href="/app" className="-ml-2.5 flex size-11 items-center justify-center rounded-xl hover:bg-white/15 md:hidden" aria-label="Volver">
            <ArrowLeft className="size-6" />
          </Link>
          <HeadIdentity href={conv?.type === 'direct' && other ? `/app/u/${other.username}` : null} label={`Ver perfil de ${title}`}>
          <Avatar
            url={conv?.type === 'group' ? conv.avatar_url : other?.avatar_url}
            name={conv?.type === 'group' ? title : other?.display_name}
            seed={conv?.type === 'group' ? conv.id : other?.username}
            size={44}
            status={other?.status}
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{title}</div>
            <div className="truncate text-xs font-normal text-white/80">
              {conv?.type === 'group'
                ? conv.members.map((m) => nameOf(m.id, m.display_name)).join(', ')
                : other
                  ? (
                    <>
                      {title !== other.display_name && <>{other.display_name} @{other.username} · </>}
                      {STATUS_LABEL[other.status]}
                      {otherNp ? (
                        <>
                          {' · '}
                          <NowPlayingLine track={otherNp} className="align-bottom text-white/90" />
                        </>
                      ) : (
                        other.personal_message && <i className="opacity-85"> · {other.personal_message}</i>
                      )}
                    </>
                  )
                  : ''}
            </div>
          </div>
          </HeadIdentity>
          {conv?.place_id && (
            <Link href="/app/places" title="Ver lugar" aria-label="Ver lugar" className="rounded-lg p-1.5 hover:bg-white/15">
              <MapPin className="size-4" />
            </Link>
          )}
          {conv?.type === 'direct' && other && (
            <Link
              href={`/app/u/${other.username}`}
              title="Ver perfil"
              aria-label={`Ver perfil de ${title}`}
              className="flex size-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white/15 text-sm font-semibold hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none md:h-9 md:w-auto md:px-3"
            >
              <User className="size-5 md:size-4" />
              <span className="hidden md:inline">Ver perfil</span>
            </Link>
          )}
          {conv?.type === 'direct' && other && <ContactMenu person={other} variant="header" />}
          {conv?.type === 'group' && (
            <button onClick={() => setEditingInterests(true)} title="Intereses del grupo" aria-label="Intereses del grupo" className="rounded-lg p-1.5 hover:bg-white/15">
              <Tags className="size-4" />
            </button>
          )}
          {conv?.type === 'group' && (
            <button onClick={() => setAdding(true)} title="Añadir miembros" aria-label="Añadir miembros" className="rounded-lg p-1.5 hover:bg-white/15">
              <UserPlus className="size-4" />
            </button>
          )}
          {conv?.type === 'group' && (
            <button onClick={() => setSettingsOpen(true)} title="Ajustes del grupo" aria-label="Ajustes del grupo" className="rounded-lg p-1.5 hover:bg-white/15">
              <Settings className="size-4" />
            </button>
          )}
        </header>

        {/* Mensajes */}
        <div ref={containerRef} className="min-h-0 flex-1 space-y-1 overflow-y-auto bg-white/40 px-3 py-4 md:px-5">
          {loading && <p className="text-center text-sm text-slate-500">Cargando…</p>}
          {!loading && messages.length === 0 && (
            <div className="flex flex-col items-center gap-3 py-12 text-center text-sm text-slate-500">
              <BuddyLogo size={64} />
              <p>Aún no hay mensajes en esta conversación.</p>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={nudge} className="rounded-full bg-[#E8F1FF] px-3.5 py-2 text-sm font-semibold text-[#0A3D91] hover:bg-sky-100">
                  📳 Envía un zumbido
                </button>
                <button type="button" onClick={() => insert('¡Hola! 👋', 'text')} className="rounded-full bg-[#E8F1FF] px-3.5 py-2 text-sm font-semibold text-[#0A3D91] hover:bg-sky-100">
                  Di hola 👋
                </button>
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <Fragment key={m.id}>
            {(i === 0 || dayKey(messages[i - 1].created_at) !== dayKey(m.created_at)) && (
              <div className="flex justify-center py-2">
                <span className="rounded-full bg-[#E8F1FF] px-3 py-0.5 text-xs leading-4 font-semibold text-[#0A3D91]">
                  {dayLabel(m.created_at)}
                </span>
              </div>
            )}
            <MessageRow
              key={m.id}
              m={m}
              prev={messages[i - 1]}
              mine={m.sender_id === me.id}
              sender={m.sender_id ? membersById.get(m.sender_id) : undefined}
              showSender={conv?.type === 'group'}
              meId={me.id}
              members={membersById}
              senderBlocked={conv?.type === 'group' && !!m.sender_id && blocked.has(m.sender_id)}
            />
            </Fragment>
          ))}
        </div>

        <div className="h-5 px-4 text-xs text-slate-500 italic">
          {typingNames.length > 0 && `${typingNames.join(', ')} está escribiendo…`}
        </div>

        {/* Barra de herramientas (estilo WLM) + caja de texto */}
        {conv?.type === 'direct' && other && blocked.has(other.id) ? (
          <div className="flex items-center justify-between gap-3 border-t border-white/70 bg-white/80 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-sm text-[#0A2A5E]">
            <span>
              Bloqueaste a <b>@{other.username}</b>
            </span>
            <button
              type="button"
              onClick={() => void unblockUser(other.id)}
              className="h-11 min-w-11 rounded-xl bg-[#0B5FFF] px-4 text-sm font-bold text-white hover:bg-[#0A3D91]"
            >
              Desbloquear
            </button>
          </div>
        ) : conv?.type === 'direct' && other && !contacts.some((c) => c.id === other.id) ? (
          <div className="flex flex-col gap-2 border-t border-white/70 bg-white/80 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-sm text-[#0A2A5E]">
            <span>
              Para escribirle a <b>@{other.username}</b>, envíale una solicitud de amistad.
            </span>
            <FriendshipButton person={other} />
          </div>
        ) : (
        <div ref={composerRef} className="relative border-t border-white/70 bg-white/70">
          {sendError && (
            <p role="alert" className="border-b border-red-100 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700">{sendError}</p>
          )}
          {panel === 'games' && (
            <div className="aero-glass absolute bottom-full left-2 z-30 mb-2 flex w-[300px] max-w-[calc(100vw-24px)] flex-col gap-2 !bg-white/95 p-3">
              <p className="px-1 text-xs font-semibold tracking-wide text-aero-blue-dark uppercase">Juegos</p>
              <a
                href="https://supahappiness.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPanel(null)}
                className="flex items-center gap-3 rounded-xl border border-sky-100 bg-white p-3 hover:border-aero-blue hover:bg-sky-50"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#0B5FFF] text-2xl">😊</span>
                <span className="min-w-0 flex-1">
                  <b className="block text-sm text-aero-text">SupaHappiness</b>
                  <span className="text-xs text-slate-500">Se abre en una pestaña nueva</span>
                </span>
                <span className="text-sm font-semibold text-aero-blue">Jugar ↗</span>
              </a>
              <div aria-disabled="true" className="flex items-center gap-3 rounded-xl border border-dashed border-slate-200 bg-white/60 p-3 opacity-60">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-2xl">🎲</span>
                <b className="flex-1 text-sm text-slate-600">Más juegos pronto</b>
                <span className="rounded-full bg-[#E8F1FF] px-2 py-0.5 text-[11px] font-semibold text-[#0A3D91]">Próximamente</span>
              </div>
            </div>
          )}
          {(panel === 'emojis' || panel === 'stickers' || panel === 'atajos') && (
            <EmojiPanel
              className="absolute bottom-full left-2 mb-2"
              tab={panel}
              setTab={setPanel}
              onEmoji={insertEmoji}
              onSticker={(cp) => insert(cp, 'sticker')}
              onClose={() => setPanel(null)}
            />
          )}
          <div className="flex items-center gap-0.5 overflow-x-auto border-b border-sky-100/80 px-2 py-1 [scrollbar-width:none]">
            <button
              type="button"
              className="aero-tool"
              title="Emojis"
              aria-label="Emojis"
              data-active={panel === 'emojis' ? '' : undefined}
              onClick={() => setPanel(panel === 'emojis' ? null : 'emojis')}
            >
              <Smile className="size-[18px]" />
              <span className="hidden sm:inline">Emojis</span>
            </button>
            <button
              type="button"
              className="aero-tool"
              title="Stickers"
              aria-label="Stickers"
              data-active={panel === 'stickers' ? '' : undefined}
              onClick={() => setPanel(panel === 'stickers' ? null : 'stickers')}
            >
              <Sticker className="size-[18px]" />
              <span className="hidden sm:inline">Stickers</span>
            </button>
            <button type="button" className="aero-tool" title="Enviar un zumbido" aria-label="Enviar un zumbido" onClick={nudge}>
              <BellRing className="size-[18px]" />
              <span className="hidden sm:inline">Zumbido</span>
            </button>
            <AttachButton className="aero-tool" onFiles={(files) => setPendingFiles((cur) => [...cur, ...files])}>
              <span className="hidden sm:inline">Adjuntar</span>
            </AttachButton>
            <button
              type="button"
              className="aero-tool"
              title="Juegos"
              aria-label="Juegos"
              aria-expanded={panel === 'games'}
              data-active={panel === 'games' ? '' : undefined}
              onClick={() => setPanel(panel === 'games' ? null : 'games')}
            >
              <Gamepad2 className="size-[18px]" />
              <span className="hidden sm:inline">Juegos</span>
            </button>
            {conv?.type === 'group' && <InteractiveButtons conversationId={conversationId} className="aero-tool" />}
          </div>
          <form onSubmit={send} className="flex items-end gap-2 p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
            {!recording && (
              <textarea
                ref={inputRef}
                rows={1}
                className="aero-input max-h-32 min-h-[44px] flex-1 resize-none !rounded-[14px] placeholder:whitespace-nowrap"
                placeholder="Mensaje…"
                value={text}
                onChange={(e) => onType(e.target.value)}
                onPaste={(e) => {
                  const files = Array.from(e.clipboardData.files)
                  if (files.length) {
                    e.preventDefault()
                    setPendingFiles((cur) => [...cur, ...files])
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    send()
                  }
                }}
              />
            )}
            <VoiceRecorder conversationId={conversationId} onSend={sendMedia} onRecordingChange={setRecording} />
            {!recording && (
              <button type="submit" className="aero-btn size-11 !rounded-[14px] !p-0" disabled={!text.trim()} aria-label="Enviar" title="Enviar">
                <Send className="size-4" />
              </button>
            )}
          </form>
        </div>
        )}
      </div>
      {pendingFiles[0] && (
        <MediaComposer
          key={`${pendingFiles[0].name}-${pendingFiles[0].size}-${pendingFiles[0].lastModified}`}
          file={pendingFiles[0]}
          conversationId={conversationId}
          onSend={sendMedia}
          onClose={() => setPendingFiles((cur) => cur.slice(1))}
        />
      )}
      {settingsOpen && conv && <GroupSettingsDialog conv={conv} onClose={() => setSettingsOpen(false)} />}
      {editingInterests && <GroupInterestsDialog conversationId={conversationId} onClose={() => setEditingInterests(false)} />}
      {adding && conv && (
        <AddMembersDialog
          conversationId={conversationId}
          candidates={contacts.filter((c) => !membersById.has(c.id))}
          onClose={() => setAdding(false)}
          onAdded={async (added) => {
            await insert(`${me.display_name} añadió a ${added.map((p) => p.display_name).join(', ')}`, 'system')
            refreshConversations()
          }}
        />
      )}
    </div>
  )
}

function MessageRow({
  m,
  prev,
  mine,
  sender,
  showSender,
  meId,
  members,
  senderBlocked = false,
}: {
  m: Message
  prev?: Message
  mine: boolean
  sender?: Profile
  showSender: boolean
  meId: string
  members: Map<string, Profile>
  senderBlocked?: boolean
}) {
  const [revealed, setRevealed] = useState(false)
  const nameOf = useDisplayName()
  const time = new Date(m.created_at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })
  if (senderBlocked && !revealed && m.kind !== 'system') {
    return (
      <p className="py-1.5 text-center text-xs text-slate-500 italic">
        Mensaje de un usuario bloqueado ·{' '}
        <button type="button" onClick={() => setRevealed(true)} className="inline-flex min-h-6 items-center font-semibold text-aero-blue underline not-italic">
          Ver
        </button>
      </p>
    )
  }
  if (m.kind === 'system') {
    return <p className="py-2 text-center text-xs text-slate-500 italic">{m.body}</p>
  }
  if (m.kind === 'nudge') {
    return (
      <p className="flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-aero-blue">
        <BellRing className="size-3.5" /> {m.body} <span className="text-slate-400">{time}</span>
      </p>
    )
  }
  if (m.kind === 'poll' || m.kind === 'raffle') {
    return (
      <div className={cn('mt-3 flex', mine ? 'justify-end' : 'justify-start')}>
        <div className="flex max-w-full flex-col gap-0.5">
          <span className="px-1 text-[11px] text-slate-500">
            {!mine && <b className="mr-1 font-semibold text-slate-700">{nameOf(sender?.id, sender?.display_name ?? 'Alguien')}</b>}
            {time}
          </span>
          <InteractiveMessage kind={m.kind} attachment={m.attachment} meId={meId} members={members} />
        </div>
      </div>
    )
  }
  const grouped = prev && prev.sender_id === m.sender_id && (prev.kind === 'text' || prev.kind === 'sticker')
  const big = m.kind === 'text' && isBigEmoji(m.body)
  return (
    <div className={cn('flex gap-2', mine ? 'justify-end' : 'justify-start', !grouped && 'mt-3')}>
      {!mine && (
        <div className="w-7 shrink-0">{!grouped && (sender ? <Link href={`/app/u/${sender.username}`} aria-label={`Perfil de ${nameOf(sender.id, sender.display_name)}`}><Avatar url={sender.avatar_url} name={sender.display_name} seed={sender.username} size={24} /></Link> : <Avatar size={24} />)}</div>
      )}
      <div className={cn('flex max-w-[75%] flex-col', mine && 'items-end')}>
        {!grouped && (
          <span className="mb-0.5 px-1 text-[11px] text-slate-500">
            {!mine && showSender && (sender ? <Link href={`/app/u/${sender.username}`} className="mr-1 font-semibold text-slate-700 hover:underline"><b>{nameOf(sender.id, sender.display_name)}</b></Link> : <b className="mr-1 font-semibold text-slate-700">Alguien</b>)}
            {time}
          </span>
        )}
        {m.kind === 'audio' && m.attachment ? (
          <>
            <AudioMessage attachment={m.attachment} mine={mine} />
            {m.body && (
              <div
                className={cn(
                  'mt-1 rounded-2xl px-3.5 py-2 text-sm break-words whitespace-pre-wrap shadow-sm',
                  mine ? 'rounded-br-md bg-aero-blue text-white' : 'rounded-bl-md border border-white bg-white text-aero-text',
                )}
              >
                <RichText body={m.body} />
              </div>
            )}
          </>
        ) : (m.kind === 'image' || m.kind === 'video' || m.kind === 'file') && m.attachment ? (
          <>
            <MediaMessage kind={m.kind} attachment={m.attachment} mine={mine} />
            {m.body && (
              <div
                className={cn(
                  'mt-1 rounded-2xl px-3.5 py-2 text-sm break-words whitespace-pre-wrap shadow-sm',
                  mine ? 'rounded-br-md bg-aero-blue text-white' : 'rounded-bl-md border border-white bg-white text-aero-text',
                )}
              >
                <RichText body={m.body} />
              </div>
            )}
          </>
        ) : m.kind === 'text' && (m.attachment as unknown as SharedPost | null)?.post_id ? (
          <SharedPostCard shared={m.attachment as unknown as SharedPost} body={m.body} mine={mine} />
        ) : m.kind === 'sticker' ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fluentUrl(m.body, true)} alt="Sticker" loading="lazy" className="size-28 drop-shadow-md" />
        ) : big ? (
          <div className="py-0.5">
            <RichText body={m.body} />
          </div>
        ) : (
          <div
            className={cn(
              'rounded-2xl px-3.5 py-2 text-sm break-words whitespace-pre-wrap shadow-sm',
              mine ? 'rounded-br-md bg-aero-blue text-white' : 'rounded-bl-md border border-white bg-white text-aero-text',
            )}
          >
            <RichText body={m.body} />
          </div>
        )}
      </div>
    </div>
  )
}

function AddMembersDialog({
  conversationId,
  candidates,
  onClose,
  onAdded,
}: {
  conversationId: string
  candidates: Profile[]
  onClose: () => void
  onAdded: (added: Profile[]) => Promise<void>
}) {
  const supabase = useMemo(() => createClient(), [])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    setBusy(true)
    const { error } = await supabase.rpc('add_group_members', { conv: conversationId, member_ids: [...selected] })
    if (error) {
      setError(error.message)
      setBusy(false)
      return
    }
    await onAdded(candidates.filter((c) => selected.has(c.id)))
    onClose()
  }

  return (
    <Dialog title="Añadir miembros" onClose={onClose}>
      <div className="flex flex-col gap-3 text-sm">
        <MemberPicker people={candidates} selected={selected} setSelected={setSelected} />
        {error && <p className="text-red-600">{error}</p>}
        <button className="aero-btn" disabled={busy || selected.size === 0} onClick={submit}>
          {busy ? 'Añadiendo…' : 'Añadir'}
        </button>
      </div>
    </Dialog>
  )
}

// Avatar + nombre de la cabecera; en chats 1:1 llevan al perfil/muro del otro usuario.
function HeadIdentity({ href, label, children }: { href: string | null; label: string; children: React.ReactNode }) {
  if (!href) return <>{children}</>
  return (
    <>
      <Link
        href={href}
        aria-label={label}
        className="-m-1 flex min-w-0 items-center gap-3 rounded-xl p-1 transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
      >
        {children}
      </Link>
      <div className="flex-1" />
    </>
  )
}
