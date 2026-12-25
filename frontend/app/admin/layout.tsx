import { Suspense } from 'react'
import { notFound, redirect } from 'next/navigation'
import { getSessionUser } from '../auth/session'
import { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'ЕГЭ викторина - админ-панель'
}

async function OnlyAdmin({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser()

  if (!user) {
    redirect('/auth/login')
  }

  if (user.role !== 'ADMIN' && user.role !== 'MODERATOR') {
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