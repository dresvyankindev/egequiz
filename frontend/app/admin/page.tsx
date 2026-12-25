import { Suspense } from 'react'
import { cookies } from 'next/headers'
import AdminClient from './admin-client'
import { getUserProfile } from '../lib/users.server'

async function AdminContent() {
  const session = (await cookies()).get('quiz.sid')
  if (!session) return null
  const profile = await getUserProfile();
  if (!profile) return null

  return (
    <AdminClient
      profile={profile}
    />
  )
}

export default function AdminPage() {
  return (
    <Suspense fallback={null}>
      <AdminContent />
    </Suspense>
  )
}