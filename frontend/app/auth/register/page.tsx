import { GuestOnly } from '../guest-only'
import RegisterForm from './register-form'

export default function RegisterPage() {
  return (
    <GuestOnly>
      <RegisterForm />
    </GuestOnly>
  )
}
