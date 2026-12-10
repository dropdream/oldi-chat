'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { createClient } from '@/lib/supabase/client'

export function SignUpForm() {
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!/^[a-zA-Z0-9_.]{3,24}$/.test(username)) {
      setError('El usuario debe tener 3–24 caracteres: letras, números, _ o .')
      return
    }
    const supabase = createClient()
    setIsLoading(true)
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { username, display_name: displayName || username },
          emailRedirectTo: `${window.location.origin}/app`,
        },
      })
      if (error) throw error
      router.push(data.session ? '/app' : '/login')
      router.refresh()
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : 'Ocurrió un error')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form onSubmit={handleSignUp} className="flex w-full flex-col gap-3 text-sm">
      <label className="grid gap-1">
        <span className="text-aero-muted">Nombre de usuario</span>
        <input className="aero-input" placeholder="ej. nubecita_92" required
          value={username} onChange={(e) => setUsername(e.target.value.trim())} />
      </label>
      <label className="grid gap-1">
        <span className="text-aero-muted">Nombre visible</span>
        <input className="aero-input" placeholder="~*Nubecita*~"
          value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
      </label>
      <label className="grid gap-1">
        <span className="text-aero-muted">Correo electrónico</span>
        <input className="aero-input" type="email" placeholder="tu@correo.com" required
          value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="grid gap-1">
        <span className="text-aero-muted">Contraseña</span>
        <input className="aero-input" type="password" minLength={6} required
          value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" className="aero-btn aero-btn-green mt-1 w-full" disabled={isLoading}>
        {isLoading ? 'Creando cuenta…' : 'Crear cuenta'}
      </button>
      <p className="text-center text-aero-muted">
        ¿Ya tienes cuenta?{' '}
        <Link href="/login" className="font-semibold text-aero-blue underline-offset-4 hover:underline">Inicia sesión</Link>
      </p>
    </form>
  )
}
