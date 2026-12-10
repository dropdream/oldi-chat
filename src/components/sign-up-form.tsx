'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import styles from '@/components/auth/auth.module.css'

import { authErrorEs } from '@/lib/auth-errors'
import { createClient } from '@/lib/supabase/client'

export function SignUpForm() {
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [noEmail, setNoEmail] = useState(true)
  const [confirm, setConfirm] = useState('')
  const [avail, setAvail] = useState<'idle' | 'checking' | 'ok' | 'taken'>('idle')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  useEffect(() => {
    if (!/^[a-zA-Z0-9_.]{3,24}$/.test(username)) {
      setAvail('idle')
      return
    }
    setAvail('checking')
    const t = setTimeout(async () => {
      const { data } = await createClient().rpc('username_available', { u: username })
      setAvail(data === false ? 'taken' : 'ok')
    }, 350)
    return () => clearTimeout(t)
  }, [username])

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!/^[a-zA-Z0-9_.]{3,24}$/.test(username)) {
      setError('El usuario debe tener 3–24 caracteres: letras, números, _ o .')
      return
    }
    if (noEmail) {
      if (password !== confirm) {
        setError('Las contraseñas no coinciden')
        return
      }
      if (avail === 'taken') {
        setError('Ese nombre de usuario ya está en uso')
        return
      }
    }
    const supabase = createClient()
    setIsLoading(true)
    try {
      const { data, error } = await supabase.auth.signUp({
        email: noEmail ? `${username.toLowerCase()}@anon.oldichat.app` : email,
        password,
        options: {
          data: { username, display_name: displayName || username, ...(noEmail ? { anonymous: true } : {}) },
          emailRedirectTo: `${window.location.origin}/app`,
        },
      })
      if (error) throw error
      router.push(data.session ? '/app' : '/login')
      router.refresh()
    } catch (error: unknown) {
      setError(authErrorEs(error))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form onSubmit={handleSignUp} className={styles.form}>
      <Link href="/" className={styles.back}>← Volver al inicio</Link>
      <div className={styles.seg} role="tablist" aria-label="Tipo de registro">
        <button type="button" role="tab" aria-selected={noEmail} onClick={() => setNoEmail(true)}>Sin correo</button>
        <button type="button" role="tab" aria-selected={!noEmail} onClick={() => setNoEmail(false)}>Con correo</button>
      </div>
      <label className={styles.field}>
        <span className={styles.label}>Nombre de usuario</span>
        <input className={styles.input} placeholder="ej. nubecita_92" required
          value={username} onChange={(e) => setUsername(e.target.value.trim())} />
        {avail !== 'idle' && (
          <span className={styles.muted}>
            {avail === 'checking' ? 'Comprobando…' : avail === 'ok' ? '✓ disponible' : '✗ en uso'}
          </span>
        )}
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Nombre visible</span>
        <input className={styles.input} placeholder="~*Nubecita*~"
          value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
      </label>
      {!noEmail && (
        <label className={styles.field}>
          <span className={styles.label}>Correo electrónico</span>
          <input className={styles.input} type="email" placeholder="tu@correo.com" required
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
      )}
      <label className={styles.field}>
        <span className={styles.label}>Contraseña</span>
        <input className={styles.input} type="password" minLength={6} required
          value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {noEmail && (
        <label className={styles.field}>
          <span className={styles.label}>Confirmar contraseña</span>
          <input className={styles.input} type="password" minLength={6} required
            value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
      )}
      {error && <p className={styles.error}>{error}</p>}
      <button type="submit" className={styles.btn} disabled={isLoading}>
        {isLoading ? 'Creando cuenta…' : 'Crear cuenta'}
      </button>
      <p className={styles.muted}>
        ¿Ya tienes cuenta?{' '}
        <Link href="/login" className={styles.link}>Inicia sesión</Link>
      </p>
    </form>
  )
}
