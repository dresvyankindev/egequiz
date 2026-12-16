import { redirect } from 'next/navigation'
import { Suspense, type ReactNode } from 'react'
import { hasActiveSession } from './session'

export function GuestOnly({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <CheckSession>{children}</CheckSession>
    </Suspense>
  )
}

async function CheckSession({ children }: { children: ReactNode }) {
  if (await hasActiveSession()) redirect('/me')
  return children
}
