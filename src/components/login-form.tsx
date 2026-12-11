'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import styles from '@/components/auth/auth.module.css'

import { safeNextPath } from '@/lib/safe-next-path'
import { authErrorEs } from '@/lib/auth-errors'
import { createClient } from '@/lib/supabase/client'
import RememberMe from '@/components/auth/RememberMe'
import { STATUSES, STATUS_LABEL, type Status } from '@/components/oldi/status'

export function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState<Status>('online')
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  // Sesión obsoleta (usuario borrado con JWT válido): cerrarla para evitar el bucle /app ↔ /login.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('stale') === '1') {
      createClient().auth.signOut()
    }
  }, [])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    const supabase = createClient()
    setIsLoading(true)
    setError(null)
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.includes('@') ? email.trim() : `${email.trim().toLowerCase()}@anon.oldichat.app`,
        password,
      })
      if (error) throw error
      await supabase.from('profiles').update({ status }).eq('id', data.user.id)
      const next = new URLSearchParams(window.location.search).get('next')
      router.push(safeNextPath(next, '/app'))
      router.refresh()
    } catch (error: unknown) {
      setError(authErrorEs(error))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form onSubmit={handleLogin} className={styles.form}>
      <label className={styles.field}>
        <span className={styles.label}>Correo o usuario</span>
        <input className={styles.input} type="text" autoCapitalize="none" placeholder="tu@correo.com o tu_usuario" required
          value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Contraseña</span>
        <input className={styles.input} type="password" required
          value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <label className={styles.statusRow}>
        <span>Iniciar sesión como:</span>
        <span className={`status-dot status-${status}`} />
        <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{STATUS_LABEL[s]}</option>
          ))}
        </select>
      </label>
      <div className={styles.row}>
        <RememberMe />
        <Link href="/auth/forgot-password" className={styles.link}>¿Olvidaste tu contraseña?</Link>
      </div>
      {error && <p className={styles.error}>{error}</p>}
      <button type="submit" className={styles.btn} disabled={isLoading}>
        {isLoading ? 'Iniciando sesión…' : 'Iniciar sesión'}
      </button>
      <p className={styles.muted}>
        ¿No tienes cuenta?{' '}
        <Link href="/signup" className={styles.link}>Regístrate</Link>
      </p>
    </form>
  )
}
