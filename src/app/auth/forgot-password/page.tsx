import { ForgotPasswordForm } from '@/components/forgot-password-form'
import { AuthWindow } from '@/components/oldi/auth-window'

export default function Page() {
  return (
    <AuthWindow title="Recuperar contraseña">
      <ForgotPasswordForm />
    </AuthWindow>
  )
}
