'use client'

import { useState } from 'react'
import styles from '@/components/auth/auth.module.css'

import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'

export function ForgotPasswordForm({ className, ...props }: React.ComponentPropsWithoutRef<'div'>) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    const supabase = createClient()
    setIsLoading(true)
    setError(null)

    try {
      // The url which will be included in the email. This URL needs to be configured in your redirect URLs in the Supabase dashboard at https://supabase.com/dashboard/project/_/auth/url-configuration
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/update-password`,
      })
      if (error) throw error
      setSuccess(true)
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : 'An error occurred')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className={cn(styles.form, className)} {...props}>
      {success ? (
        <div className={styles.form}>
          <h2 className={styles.heading}>Revisa tu correo</h2>
          <p className={styles.label}>
            Si te registraste con correo y contraseña, recibirás un mensaje con las instrucciones para restablecerla.
          </p>
          <Link href="/login" className={styles.btn}>Volver a iniciar sesión</Link>
        </div>
      ) : (
        <form onSubmit={handleForgotPassword} className={styles.form}>
          <p className={styles.muted}>
            Escribe tu correo y te enviaremos un enlace para restablecer tu contraseña.
          </p>
          <label className={styles.field}>
            <span className={styles.label}>Correo electrónico</span>
            <input
              id="email"
              className={styles.input}
              type="email"
              placeholder="tu@correo.com"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {error && <p className={styles.error}>{error}</p>}
          <button type="submit" className={styles.btn} disabled={isLoading}>
            {isLoading ? 'Enviando…' : 'Enviar enlace'}
          </button>
          <p className={styles.muted}>
            ¿Ya tienes cuenta?{' '}
            <Link href="/login" className={styles.link}>
              Inicia sesión
            </Link>
          </p>
        </form>
      )}
    </div>
  )
}
