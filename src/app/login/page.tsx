import { LoginForm } from '@/components/login-form'
import { AuthWindow } from '@/components/oldi/auth-window'

export default function Page() {
  return (
    <AuthWindow title="Iniciar sesión">
      <LoginForm />
    </AuthWindow>
  )
}
