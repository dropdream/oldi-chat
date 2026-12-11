'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

import { useShell } from '@/components/oldi/shell-context'
import { createClient } from '@/lib/supabase/client'
import { NowPlayingLine } from './NowPlayingLine'
import { useNowPlaying } from './now-playing-store'

type Status = {
  spotify: { configured: boolean; connected: boolean }
  lastfm: { configured: boolean; connected: boolean; username: string | null }
}

const REASONS: Record<string, string> = {
  not_registered:
    'Spotify aún está en modo desarrollo: solo pueden usarlo las cuentas que el administrador agregó en el panel de Spotify (User Management). Pídele que agregue tu correo de Spotify y vuelve a intentarlo.',
  state_expired: 'La conexión tardó demasiado (más de 10 minutos). Inténtalo de nuevo.',
  access_denied: 'Cancelaste la autorización en Spotify.',
  token_exchange: 'Spotify no aceptó la autorización. Inténtalo de nuevo.',
}

const btn = 'h-11 min-w-11 rounded-xl px-4 text-sm font-bold disabled:opacity-60'
const primary = `${btn} bg-[#0B5FFF] text-white hover:bg-[#0A3D91]`
const ghost = `${btn} border border-[#0A3D91]/25 bg-white text-[#0A3D91] hover:bg-[#EAF3FF]`

// Perfil: tarjeta "Estoy escuchando" (Spotify y Last.fm, interruptor de privacidad, desconectar).
export function MusicCard() {
  const { me } = useShell()
  const supabase = useMemo(() => createClient(), [])
  const [status, setStatus] = useState<Status | null>(null)
  const [show, setShow] = useState<boolean | null>(null)
  const [lfm, setLfm] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const mine = useNowPlaying(me.id)

  const call = useCallback(
    async (body: Record<string, unknown>) => {
      const { data, error } = await supabase.functions.invoke('music', { body })
      if (error) {
        let message = 'No se pudo completar la acción.'
        try {
          const j = await (error as { context?: Response }).context?.json()
          if (j?.message) message = j.message
        } catch {
          /* usar mensaje genérico */
        }
        throw new Error(message)
      }
      return data as Status
    },
    [supabase],
  )

  useEffect(() => {
    let alive = true
    void call({ action: 'status' }).then((s) => alive && setStatus(s)).catch(() => alive && setMsg({ ok: false, text: 'No pudimos cargar el estado de tus conexiones.' }))
    void supabase.from('profiles').select('show_now_playing').eq('id', me.id).maybeSingle().then(({ data }) => alive && setShow(data?.show_now_playing ?? true))
    // Resultado del OAuth de Spotify (?music=connected | error&reason=…).
    const q = new URLSearchParams(window.location.search)
    const m = q.get('music')
    if (m === 'connected') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMsg({ ok: true, text: '¡Spotify conectado! Ya puedes mostrar lo que escuchas.' })
      window.dispatchEvent(new Event('oldi:music-changed'))
    } else if (m === 'error') {
      setMsg({ ok: false, text: REASONS[q.get('reason') ?? ''] ?? 'No se pudo conectar Spotify. Inténtalo de nuevo.' })
    }
    if (m) window.history.replaceState(null, '', window.location.pathname)
    return () => {
      alive = false
    }
  }, [call, supabase, me.id])

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key)
    setMsg(null)
    try {
      await fn()
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    }
    setBusy(null)
  }

  const connectSpotify = () =>
    run('spotify', async () => {
      const { data, error } = await supabase.functions.invoke('spotify-connect', { body: {} })
      if (error) {
        const j = await (error as { context?: Response }).context?.json().catch(() => null)
        throw new Error(j?.code === 'not_configured' ? 'Spotify no configurado todavía.' : (j?.message ?? 'No se pudo iniciar la conexión con Spotify.'))
      }
      window.location.href = (data as { url: string }).url
    })

  const connectLastfm = () =>
    run('lastfm', async () => {
      setStatus(await call({ action: 'lastfm_connect', username: lfm }))
      setLfm('')
      setMsg({ ok: true, text: 'Last.fm conectado.' })
      window.dispatchEvent(new Event('oldi:music-changed'))
    })

  const disconnect = (provider: 'spotify' | 'lastfm') =>
    run(`d-${provider}`, async () => {
      setStatus(await call({ action: 'disconnect', provider }))
      window.dispatchEvent(new Event('oldi:music-changed'))
    })

  const toggle = (on: boolean) =>
    run('show', async () => {
      setShow(on)
      const { error } = await supabase.from('profiles').update({ show_now_playing: on }).eq('id', me.id)
      if (error) {
        setShow(!on)
        throw new Error(error.message)
      }
    })

  const any = status?.spotify.connected || status?.lastfm.connected

  return (
    <section className="aero-glass overflow-hidden">
      <h2 className="aero-titlebar px-4 py-2 text-sm">🎵 Estoy escuchando</h2>
      <div className="flex flex-col gap-3 p-4 text-sm">
        {mine && <NowPlayingLine track={mine} className="text-sm font-semibold text-[#0A3D91]" />}
        <p className="text-slate-600">Muestra a tus contactos la canción que suena ahora, tomada de Spotify o Last.fm (si tienes ambos, gana Spotify).</p>

        {status === null ? (
          <p className="text-slate-500">Cargando…</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#0A3D91]/10 bg-white/80 p-3">
              <b className="min-w-24 text-[#0A3D91]">Spotify</b>
              {!status.spotify.configured ? (
                <span className="text-slate-500">Spotify no configurado todavía</span>
              ) : status.spotify.connected ? (
                <>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">Conectado</span>
                  <button className={`${ghost} ml-auto`} disabled={busy === 'd-spotify'} onClick={() => disconnect('spotify')}>
                    Desconectar
                  </button>
                </>
              ) : (
                <button className={`${primary} ml-auto`} disabled={busy === 'spotify'} onClick={connectSpotify}>
                  Conectar Spotify
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#0A3D91]/10 bg-white/80 p-3">
              <b className="min-w-24 text-[#0A3D91]">Last.fm</b>
              {!status.lastfm.configured ? (
                <span className="text-slate-500">Last.fm no configurado todavía</span>
              ) : status.lastfm.connected ? (
                <>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">@{status.lastfm.username}</span>
                  <button className={`${ghost} ml-auto`} disabled={busy === 'd-lastfm'} onClick={() => disconnect('lastfm')}>
                    Desconectar
                  </button>
                </>
              ) : (
                <form
                  className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void connectLastfm()
                  }}
                >
                  <input
                    className="aero-input min-w-40 flex-1"
                    value={lfm}
                    maxLength={15}
                    onChange={(e) => setLfm(e.target.value)}
                    placeholder="Tu usuario de Last.fm"
                    aria-label="Usuario de Last.fm"
                  />
                  <button className={primary} disabled={busy === 'lastfm' || lfm.trim().length < 2}>
                    {busy === 'lastfm' ? 'Validando…' : 'Conectar Last.fm'}
                  </button>
                </form>
              )}
            </div>

            {any && (
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="checkbox" className="size-5 accent-[#0B5FFF]" checked={show ?? true} disabled={show === null || busy === 'show'} onChange={(e) => void toggle(e.target.checked)} />
                <span>
                  <b>Mostrar lo que escucho</b>
                  <span className="block text-xs text-slate-500">Si lo apagas, nadie lo ve y se borra al instante. Los usuarios bloqueados nunca lo ven.</span>
                </span>
              </label>
            )}
          </>
        )}
        {msg && (
          <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'font-semibold text-emerald-700' : 'text-red-600'}>
            {msg.text}
          </p>
        )}
      </div>
    </section>
  )
}
