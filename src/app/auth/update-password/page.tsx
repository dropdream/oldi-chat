import { UpdatePasswordForm } from '@/components/update-password-form'
import { AuthWindow } from '@/components/oldi/auth-window'

export default function Page() {
  return (
    <AuthWindow title="Nueva contraseña">
      <UpdatePasswordForm />
    </AuthWindow>
  )
}
