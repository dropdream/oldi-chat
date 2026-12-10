'use client'

import { useState } from 'react'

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
    <div className={cn('flex w-full flex-col gap-3 text-sm', className)} {...props}>
      {success ? (
        <div className="grid gap-2 text-center">
          <h2 className="text-lg font-bold text-aero-blue-dark">Revisa tu correo</h2>
          <p className="text-aero-muted">
            Si te registraste con correo y contraseña, recibirás un mensaje con las instrucciones para restablecerla.
          </p>
          <Link href="/login" className="aero-btn mt-2">Volver a iniciar sesión</Link>
        </div>
      ) : (
        <form onSubmit={handleForgotPassword} className="flex flex-col gap-3">
          <p className="text-center text-aero-muted">
            Escribe tu correo y te enviaremos un enlace para restablecer tu contraseña.
          </p>
          <label className="grid gap-1">
            <span className="text-aero-muted">Correo electrónico</span>
            <input
              id="email"
              className="aero-input"
              type="email"
              placeholder="tu@correo.com"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button type="submit" className="aero-btn w-full" disabled={isLoading}>
            {isLoading ? 'Enviando…' : 'Enviar enlace'}
          </button>
          <p className="text-center text-aero-muted">
            ¿Ya tienes cuenta?{' '}
            <Link href="/login" className="font-semibold text-aero-blue underline-offset-4 hover:underline">
              Inicia sesión
            </Link>
          </p>
        </form>
      )}
    </div>
  )
}
