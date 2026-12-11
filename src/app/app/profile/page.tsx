'use client'

import { LogOut } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

import { createClient } from '@/lib/supabase/client'
import { useSupabaseUpload } from '@/hooks/use-supabase-upload'
import { Dropzone, DropzoneContent, DropzoneEmptyState } from '@/components/dropzone'
import { Avatar } from '@/components/oldi/avatar'
import { useShell } from '@/components/oldi/shell-context'
import { ProfileWall } from '@/components/wall/ProfileWall'
import { WallSidebar } from '@/components/wall/WallSidebar'
import { ProfileInterests } from '@/components/interests/ProfileInterests'
import { SuggestedGroups } from '@/components/interests/SuggestedGroups'
import { STATUSES, STATUS_LABEL, type Status } from '@/components/oldi/status'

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
  const [status, setStatus] = useState<Status>(me.status)
  const [profileMsg, setProfileMsg] = useState<string | null>(null)

  const [email, setEmail] = useState('')
  const [currentEmail, setCurrentEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accountMsg, setAccountMsg] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const mail = data.user?.email ?? ''
      setCurrentEmail(mail)
      // Cuentas sin correo usan un correo interno (<usuario>@anon.oldichat.app): no se muestra.
      setEmail(mail.endsWith(ANON_DOMAIN) ? '' : mail)
    })
  }, [supabase])

  const upload = useSupabaseUpload({
    bucketName: 'avatars',
    path: me.id,
    allowedMimeTypes: ['image/*'],
    maxFiles: 1,
    maxFileSize: 2 * 1024 * 1024,
    upsert: true,
  })

  // Tras subir, guarda la URL pública en el perfil.
  useEffect(() => {
    if (!upload.isSuccess || upload.successes.length === 0) return
    const name = upload.successes[0]
    const { data } = supabase.storage.from('avatars').getPublicUrl(`${me.id}/${name}`)
    const url = `${data.publicUrl}?v=${Date.now()}`
    supabase
      .from('profiles')
      .update({ avatar_url: url })
      .eq('id', me.id)
      .then(({ error }) => {
        if (!error) setMe({ ...me, avatar_url: url })
      })
    upload.setFiles([])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upload.isSuccess])

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setProfileMsg(null)
    if (!/^[a-zA-Z0-9_.]{3,24}$/.test(username)) {
      setProfileMsg('El usuario debe tener 3–24 caracteres: letras, números, _ o .')
      return
    }
    const patch = { username, display_name: displayName.trim() || username, personal_message: personal, status }
    const { error } = await supabase.from('profiles').update(patch).eq('id', me.id)
    if (error) setProfileMsg(error.code === '23505' ? 'Ese nombre de usuario ya está en uso.' : error.message)
    else {
      setMe({ ...me, ...patch })
      setProfileMsg('¡Perfil guardado!')
    }
  }

  const saveAccount = async (e: React.FormEvent) => {
    e.preventDefault()
    setAccountMsg(null)
    const attrs: { email?: string; password?: string } = {}
    if (email && email !== currentEmail) attrs.email = email
    if (password) attrs.password = password
    if (!attrs.email && !attrs.password) return setAccountMsg('No hay cambios.')
    const { error } = await supabase.auth.updateUser(attrs)
    if (error) setAccountMsg(error.message)
    else {
      setPassword('')
      setAccountMsg(attrs.email ? 'Cuenta actualizada. Si se requiere, confirma el nuevo correo.' : 'Contraseña actualizada.')
    }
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

        <ProfileInterests userId={me.id} onSaved={() => setSuggestKey((k) => k + 1)} />
        <SuggestedGroups refreshKey={suggestKey} />

        <Card title="Imagen para mostrar">
          <Dropzone {...upload} className="!border-sky-300 !bg-white/60">
            <DropzoneEmptyState />
            <DropzoneContent />
          </Dropzone>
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
              <select className="aero-input" value={status} onChange={(e) => setStatus(e.target.value as Status)}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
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
            {accountMsg && <p className="text-slate-600">{accountMsg}</p>}
            <button className="aero-btn self-start">Actualizar cuenta</button>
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
