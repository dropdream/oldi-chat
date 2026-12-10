import { ForgotPasswordForm } from '@/components/forgot-password-form'
import AuthShell from '@/components/auth/AuthShell'

export default function Page() {
  return (
    <AuthShell title="Recuperar contraseña">
      <ForgotPasswordForm />
    </AuthShell>
  )
}
