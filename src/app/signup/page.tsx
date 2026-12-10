import { SignUpForm } from '@/components/sign-up-form'
import AuthShell from '@/components/auth/AuthShell'

export default function Page() {
  return (
    <AuthShell title="Crear cuenta">
      <SignUpForm />
    </AuthShell>
  )
}
