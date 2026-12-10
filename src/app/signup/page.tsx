import { SignUpForm } from '@/components/sign-up-form'
import { AuthWindow } from '@/components/oldi/auth-window'

export default function Page() {
  return (
    <AuthWindow title="Crear cuenta">
      <SignUpForm />
    </AuthWindow>
  )
}
