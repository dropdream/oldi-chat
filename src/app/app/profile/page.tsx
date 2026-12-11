'use client'

import { LogOut } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

import { createClient } from '@/lib/supabase/client'
import { authErrorEs } from '@/lib/auth-errors'
import { AvatarPicker } from '@/components/media/AvatarPicker'
import { Avatar } from '@/components/oldi/avatar'
import { useShell } from '@/components/oldi/shell-context'
import { ProfileWall } from '@/components/wall/ProfileWall'
import { WallSidebar } from '@/components/wall/WallSidebar'
import { MusicCard } from '@/components/music/MusicCard'
import { MySocial } from '@/components/social/MySocial'
import { ProfileInterests } from '@/components/interests/ProfileInterests'
import { SuggestedGroups } from '@/components/interests/SuggestedGroups'
import { BlockedUsers } from '@/components/contacts/BlockedUsers'
import { MODES, MODE_LABEL, type Mode } from '@/components/oldi/status'

const ANON_DOMAIN = '@anon.oldichat.app'

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="aero-glass overflow-hidden">
      <h2 className="aero-titlebar px-4 py-2 text-sm">{title}</h2>
      <div className="flex flex-col gap-3 p-4 text-sm">{children}</div>
    </section>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1">
      <span className="text-slate-600">{label}</span>
      {children}
    </label>
  )
}

export default function ProfilePage() {
  const { me, setMe } = useShell()
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [suggestKey, setSuggestKey] = useState(0)

  const [username, setUsername] = useState(me.username)
  const [displayName, setDisplayName] = useState(me.display_name)
  const [personal, setPersonal] = useState(me.personal_message ?? '')
  const [statusMode, setStatusMode] = useState<Mode>(me.status_mode ?? 'auto')
  const [profileMsg, setProfileMsg] = useState<string | null>(null)

  const [email, setEmail] = useState('')
  const [currentEmail, setCurrentEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accountMsg, setAccountMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [accountBusy, setAccountBusy] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const mail = data.user?.email ?? ''
      setCurrentEmail(mail)
      // Cuentas sin correo usan un correo interno (<usuario>@anon.oldichat.app): no se muestra.
      setEmail(mail.endsWith(ANON_DOMAIN) ? '' : mail)
    })
  }, [supabase])

  // Sube el recorte (WebP 512×512) y guarda la URL pública en el perfil.
  const uploadAvatar = async (blob: Blob) => {
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg'
    const path = `${me.id}/avatar.${ext}`
    const { error: upErr } = await supabase.storage
      .from('avatars')
      .upload(path, blob, { upsert: true, contentType: blob.type, cacheControl: '3600' })
    if (upErr) throw new Error('No se pudo subir la foto. Inténtalo de nuevo.')
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    const url = `${data.publicUrl}?v=${Date.now()}`
    const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', me.id)
    if (error) throw new Error('La foto se subió, pero no se pudo guardar en tu perfil.')
    setMe({ ...me, avatar_url: url })
  }

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setProfileMsg(null)
    if (!/^[a-zA-Z0-9_.]{3,24}$/.test(username)) {
      setProfileMsg('El usuario debe tener 3–24 caracteres: letras, números, _ o .')
      return
    }
    const patch = { username, display_name: displayName.trim() || username, personal_message: personal, status_mode: statusMode }
    const { error } = await supabase.from('profiles').update(patch).eq('id', me.id)
    if (error) setProfileMsg(error.code === '23505' ? 'Ese nombre de usuario ya está en uso.' : error.message)
    else {
      setMe({ ...me, ...patch })
      setProfileMsg('¡Perfil guardado!')
    }
  }

  // Correo y contraseña se guardan por separado: un error en uno no bloquea el otro.
  const saveAccount = async (e: React.FormEvent) => {
    e.preventDefault()
    setAccountMsg(null)
    const wantsEmail = !!email.trim() && email.trim().toLowerCase() !== currentEmail.toLowerCase()
    const wantsPassword = !!password
    if (!wantsEmail && !wantsPassword) return setAccountMsg({ ok: false, text: 'No hay cambios.' })
    setAccountBusy(true)
    const results: { ok: boolean; text: string }[] = []
    if (wantsEmail) {
      if (!currentPassword) {
        results.push({ ok: false, text: 'Correo: escribe tu contraseña actual para cambiarlo.' })
      } else {
        const newEmail = email.trim().toLowerCase()
        const { data, error } = await supabase.functions.invoke('change-email', { body: { email: newEmail, password: currentPassword } })
        let message = (data as { message?: string } | null)?.message
        if (error && !message) {
          // FunctionsHttpError trae la respuesta de la función con el motivo en español.
          const res = (error as { context?: Response }).context
          message = await res?.json().then((j: { message?: string }) => j.message).catch(() => undefined)
        }
        if (error || !(data as { ok?: boolean } | null)?.ok) results.push({ ok: false, text: `Correo: ${message ?? authErrorEs(error)}` })
        else {
          await supabase.auth.refreshSession()
          setCurrentEmail(newEmail)
          setEmail(newEmail)
          setCurrentPassword('')
          results.push({ ok: true, text: 'Correo actualizado. Ya puedes iniciar sesión con él.' })
        }
      }
    }
    if (wantsPassword) {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) results.push({ ok: false, text: `Contraseña: ${authErrorEs(error)}` })
      else {
        setPassword('')
        setCurrentPassword('')
        results.push({ ok: true, text: 'Contraseña actualizada.' })
      }
    }
    setAccountBusy(false)
    setAccountMsg({ ok: results.every((r) => r.ok), text: results.map((r) => r.text).join(' ') })
  }

  const logout = async () => {
    await supabase.from('profiles').update({ status: 'offline' }).eq('id', me.id)
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-5 lg:flex-row lg:items-start">
      <div className="flex min-w-0 max-w-xl flex-1 flex-col gap-5">
        <div className="grid grid-cols-[88px_1fr] items-center gap-4 sm:flex">
          <Avatar url={me.avatar_url} name={me.display_name} seed={me.username} size={80} status={me.status} />
          <div className="min-w-0 flex-1">
            <h1 className="line-clamp-2 text-[22px] leading-7 font-bold break-words text-aero-blue-dark sm:truncate sm:text-2xl">{me.display_name}</h1>
            <p className="truncate text-sm text-slate-500">@{me.username}</p>
          </div>
          <button onClick={logout} className="aero-btn aero-btn-ghost hidden sm:inline-flex">
            <LogOut className="size-4" /> Cerrar sesión
          </button>
        </div>

        <ProfileWall userId={me.id} editable trending={false} />

        <MySocial />
        <MusicCard />
        <ProfileInterests userId={me.id} onSaved={() => setSuggestKey((k) => k + 1)} />
        <SuggestedGroups refreshKey={suggestKey} />
        <BlockedUsers />

        <Card title="Imagen para mostrar">
          <AvatarPicker onCropped={uploadAvatar} />
        </Card>

        <Card title="Perfil">
          <form onSubmit={saveProfile} className="flex flex-col gap-3">
            <Field label="Nombre de usuario">
              <input className="aero-input" value={username} onChange={(e) => setUsername(e.target.value.trim())} />
            </Field>
            <Field label="Nombre visible">
              <input className="aero-input" value={displayName} maxLength={60} onChange={(e) => setDisplayName(e.target.value)} />
            </Field>
            <Field label="Mensaje personal">
              <input className="aero-input" value={personal} maxLength={140} onChange={(e) => setPersonal(e.target.value)} />
            </Field>
            <Field label="Estado">
              <select className="aero-input" value={statusMode} onChange={(e) => setStatusMode(e.target.value as Mode)}>
                {MODES.map((m) => (
                  <option key={m} value={m}>
                    {MODE_LABEL[m]}
                  </option>
                ))}
              </select>
            </Field>
            {profileMsg && <p className="text-slate-600">{profileMsg}</p>}
            <button className="aero-btn self-start">Guardar perfil</button>
          </form>
        </Card>

        <Card title="Cuenta">
          <form onSubmit={saveAccount} className="flex flex-col gap-3">
            <Field label="Correo electrónico">
              {currentEmail.endsWith(ANON_DOMAIN) && (
                <span className="text-xs text-slate-500">
                  <b className="text-aero-blue-dark">Sin correo.</b> Puedes agregar uno para recuperar tu cuenta e iniciar sesión con él.
                </span>
              )}
              <input
                className="aero-input"
                type="email"
                placeholder={currentEmail.endsWith(ANON_DOMAIN) ? 'Agregar un correo (opcional)' : 'tu@correo.com'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            {!!email.trim() && email.trim().toLowerCase() !== currentEmail.toLowerCase() && (
              <Field label="Contraseña actual (para confirmar el cambio de correo)">
                <input
                  className="aero-input"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Tu contraseña actual"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </Field>
            )}
            <Field label="Nueva contraseña">
              <input
                className="aero-input"
                type="password"
                minLength={6}
                placeholder="Déjalo vacío para no cambiarla"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            {accountMsg && <p className={accountMsg.ok ? 'text-emerald-700' : 'text-red-600'}>{accountMsg.text}</p>}
            <button className="aero-btn self-start" disabled={accountBusy}>{accountBusy ? 'Guardando…' : 'Actualizar cuenta'}</button>
          </form>
        </Card>

        <button
          onClick={logout}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-300 bg-white/70 text-sm font-semibold text-red-700 sm:hidden"
        >
          <LogOut className="size-4" /> Cerrar sesión
        </button>
      </div>
      <WallSidebar />
      </div>
    </div>
  )
}
