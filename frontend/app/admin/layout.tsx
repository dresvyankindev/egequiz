import { Suspense } from 'react'
import { notFound, redirect } from 'next/navigation'
import { getSessionUser } from '../auth/session'

async function OnlyAdmin({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser()

  if (!user) {
    redirect('/auth/login')
  }

  if (user.role !== 'ADMIN') {
    notFound()
  }

  return <>{children}</>
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <OnlyAdmin>
        {children}
      </OnlyAdmin>
    </Suspense>
  )
}