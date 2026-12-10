'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { safeNextPath } from '@/lib/safe-next-path'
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

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    const supabase = createClient()
    setIsLoading(true)
    setError(null)
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      await supabase.from('profiles').update({ status }).eq('id', data.user.id)
      const next = new URLSearchParams(window.location.search).get('next')
      router.push(safeNextPath(next, '/app'))
      router.refresh()
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : 'Ocurrió un error')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form onSubmit={handleLogin} className="flex w-full flex-col gap-3 text-sm">
      <label className="grid gap-1">
        <span className="text-aero-muted">Correo electrónico</span>
        <input className="aero-input" type="email" placeholder="tu@correo.com" required
          value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="grid gap-1">
        <span className="text-aero-muted">Contraseña</span>
        <input className="aero-input" type="password" required
          value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <label className="flex items-center gap-2">
        <span className="text-aero-muted">Iniciar sesión como:</span>
        <span className={`status-dot status-${status}`} />
        <select className="aero-input !w-auto !py-1" value={status} onChange={(e) => setStatus(e.target.value as Status)}>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{STATUS_LABEL[s]}</option>
          ))}
        </select>
      </label>
      <div className="flex items-center justify-between text-aero-muted">
        <RememberMe />
        <Link href="/auth/forgot-password" className="text-aero-blue underline-offset-4 hover:underline">¿Olvidaste tu contraseña?</Link>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" className="aero-btn mt-1 w-full" disabled={isLoading}>
        {isLoading ? 'Iniciando sesión…' : 'Iniciar sesión'}
      </button>
      <p className="text-center text-aero-muted">
        ¿No tienes cuenta?{' '}
        <Link href="/signup" className="font-semibold text-aero-blue underline-offset-4 hover:underline">Regístrate</Link>
      </p>
    </form>
  )
}
