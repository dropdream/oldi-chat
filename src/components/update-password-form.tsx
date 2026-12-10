'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import styles from '@/components/auth/auth.module.css'

import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'

export function UpdatePasswordForm({ className }: React.ComponentPropsWithoutRef<'div'>) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    const supabase = createClient()
    setIsLoading(true)
    setError(null)

    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      // Update this route to redirect to an authenticated route. The user already has an active session.
      router.push('/app')
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : 'An error occurred')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form onSubmit={handleForgotPassword} className={cn(styles.form, className)}>
      <p className={styles.muted}>Escribe tu nueva contraseña.</p>
      <label className={styles.field}>
        <span className={styles.label}>Nueva contraseña</span>
        <input
          id="password"
          className={styles.input}
          type="password"
          placeholder="Nueva contraseña"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {error && <p className={styles.error}>{error}</p>}
      <button type="submit" className={styles.btn} disabled={isLoading}>
        {isLoading ? 'Guardando…' : 'Guardar contraseña'}
      </button>
    </form>
  )
}
