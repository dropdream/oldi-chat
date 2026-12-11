'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

import { useShell } from '@/components/oldi/shell-context'
import { createClient } from '@/lib/supabase/client'
import { NowPlayingLine } from './NowPlayingLine'
import { useNowPlaying } from './now-playing-store'

type Status = {
  spotify: { configured: boolean; connected: boolean }
}

const REDIRECT_URI = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/spotify-callback`

const REASONS: Record<string, string> = {
  redirect_uri: `Spotify no reconoce la dirección de retorno de Oldi Chat (redirect_uri: Not matching configuration). El administrador debe registrar exactamente ${REDIRECT_URI} en el panel de la app de Spotify y pulsar Save; luego vuelve a intentarlo.`,
  invalid_client: 'La app de Spotify de Oldi Chat no está bien configurada (client inválido). Avisa al administrador.',
  not_registered:
    'Spotify aún está en modo desarrollo: solo pueden usarlo las cuentas que el administrador agregó en el panel de Spotify (User Management). Pídele que agregue tu correo de Spotify y vuelve a intentarlo.',
  state_expired: 'La conexión tardó demasiado (más de 10 minutos). Inténtalo de nuevo.',
  access_denied: 'Cancelaste la autorización en Spotify.',
  token_exchange: 'Spotify no aceptó la autorización. Inténtalo de nuevo.',
}

const btn = 'h-11 min-w-11 rounded-xl px-4 text-sm font-bold disabled:opacity-60'
const primary = `${btn} bg-[#0B5FFF] text-white hover:bg-[#0A3D91]`
const ghost = `${btn} border border-[#0A3D91]/25 bg-white text-[#0A3D91] hover:bg-[#EAF3FF]`

// Perfil: tarjeta "Estoy escuchando" (Spotify, interruptor de privacidad, desconectar).
export function MusicCard() {
  const { me } = useShell()
  const supabase = useMemo(() => createClient(), [])
  const [status, setStatus] = useState<Status | null>(null)
  const [show, setShow] = useState<boolean | null>(null)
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

  const disconnect = () =>
    run('d-spotify', async () => {
      setStatus(await call({ action: 'disconnect' }))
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

  const any = !!status?.spotify.connected

  return (
    <section className="aero-glass overflow-hidden">
      <h2 className="aero-titlebar px-4 py-2 text-sm">🎵 Estoy escuchando</h2>
      <div className="flex flex-col gap-3 p-4 text-sm">
        {mine && <NowPlayingLine track={mine} className="text-sm font-semibold text-[#0A3D91]" />}
        <p className="text-slate-600">Muestra a tus contactos la canción que suena ahora, tomada de tu cuenta de Spotify.</p>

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
                  <button className={`${ghost} ml-auto`} disabled={busy === 'd-spotify'} onClick={disconnect}>
                    Desconectar
                  </button>
                </>
              ) : (
                <button className={`${primary} ml-auto`} disabled={busy === 'spotify'} onClick={connectSpotify}>
                  Conectar Spotify
                </button>
              )}
            </div>

            {!status.spotify.connected && status.spotify.configured && (
              <details className="rounded-2xl border border-[#0A3D91]/10 bg-white/60 p-3 text-xs text-slate-600">
                <summary className="min-h-8 cursor-pointer font-semibold text-[#0A3D91]">¿Spotify muestra un error al conectar?</summary>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  <li>
                    <b>«redirect_uri: Not matching configuration»</b>: el administrador debe agregar exactamente <code className="rounded bg-slate-900/10 px-1 break-all">{REDIRECT_URI}</code> en <i>Redirect URIs</i> de la app de Spotify y pulsar <b>Save</b>.
                  </li>
                  <li>
                    <b>«user not registered»</b>: mientras la app esté en modo desarrollo, solo pueden conectarse las cuentas agregadas en <i>User Management</i> del panel de Spotify.
                  </li>
                </ul>
              </details>
            )}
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
