// Traduce los errores comunes de Supabase Auth al español.
export function authErrorEs(error: unknown): string {
  const msg = error instanceof Error ? error.message : ''
  const m = msg.toLowerCase()
  const code = (error as { code?: string } | null)?.code ?? ''
  // Códigos estables de GoTrue (más fiables que el texto en inglés).
  if (code === 'email_address_invalid') return 'No se pudo enviar el correo de confirmación. Revisa el correo e inténtalo de nuevo'
  if (code === 'email_address_not_authorized') return 'Ese correo no puede recibir mensajes de confirmación por ahora'
  if (code === 'email_exists') return 'Ese correo ya está registrado en otra cuenta'
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || code === 'over_sms_send_rate_limit')
    return 'Demasiados intentos. Espera un momento e inténtalo de nuevo'
  if (code === 'same_password') return 'La nueva contraseña debe ser distinta de la actual'
  if (code === 'weak_password') return 'La contraseña es muy débil (mínimo 6 caracteres)'
  if (code === 'reauthentication_needed' || code === 'session_expired' || code === 'session_not_found')
    return 'Tu sesión caducó. Vuelve a iniciar sesión e inténtalo de nuevo'
  if (code === 'validation_failed') return 'Revisa los datos e inténtalo de nuevo'
  if (m.includes('invalid login credentials')) return 'Usuario o contraseña incorrectos'
  if (m.includes('already registered') || m.includes('already been registered') || m.includes('user_already_exists'))
    return 'Ese usuario o correo ya está registrado'
  if (m.includes('database error saving new user')) return 'Ese nombre de usuario ya está en uso'
  if (m.includes('weak') || m.includes('should be at least') || m.includes('password should'))
    return 'La contraseña es muy débil (mínimo 6 caracteres)'
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes'))
    return 'Demasiados intentos. Espera un momento e inténtalo de nuevo'
  if (m.includes('email not confirmed')) return 'Debes confirmar tu correo antes de entrar'
  if (m.includes('is invalid') && m.includes('email address')) return 'No se pudo enviar el correo de confirmación. Revisa el correo e inténtalo de nuevo'
  if (m.includes('invalid email') || m.includes('unable to validate email')) return 'El correo no es válido'
  if (m.includes('different from the old password')) return 'La nueva contraseña debe ser distinta de la actual'
  if (m.includes('not authorized')) return 'Ese correo no puede recibir mensajes de confirmación por ahora'
  if (m.includes('failed to fetch') || m.includes('network')) return 'Sin conexión. Revisa tu internet'
  return msg || 'Ocurrió un error'
}
