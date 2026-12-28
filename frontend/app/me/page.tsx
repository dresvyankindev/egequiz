import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import ProfileClient from './profile-client'
import { ProfileSkeleton } from '../components/profile/profile-skeleton'
import { createStatsScaffold } from '../lib/users'
import { getUserProfile } from '../lib/users.server'

export const metadata: Metadata = {
  title: 'ЕГЭ Викторина - Профиль',
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileContent />
    </Suspense>
  )
}

async function ProfileContent() {
  const profile = await getUserProfile()
  if (!profile) {
    redirect('/auth/login')
  }

  const stats = createStatsScaffold()

  return <ProfileClient profile={profile} stats={stats} />
}
