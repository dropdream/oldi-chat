// Traduce los errores comunes de Supabase Auth al español.
export function authErrorEs(error: unknown): string {
  const msg = error instanceof Error ? error.message : ''
  const m = msg.toLowerCase()
  if (m.includes('invalid login credentials')) return 'Usuario o contraseña incorrectos'
  if (m.includes('already registered') || m.includes('already been registered') || m.includes('user_already_exists'))
    return 'Ese usuario o correo ya está registrado'
  if (m.includes('database error saving new user')) return 'Ese nombre de usuario ya está en uso'
  if (m.includes('weak') || m.includes('should be at least') || m.includes('password should'))
    return 'La contraseña es muy débil (mínimo 6 caracteres)'
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes'))
    return 'Demasiados intentos. Espera un momento e inténtalo de nuevo'
  if (m.includes('email not confirmed')) return 'Debes confirmar tu correo antes de entrar'
  if (m.includes('invalid email') || m.includes('unable to validate email')) return 'El correo no es válido'
  if (m.includes('failed to fetch') || m.includes('network')) return 'Sin conexión. Revisa tu internet'
  return msg || 'Ocurrió un error'
}
