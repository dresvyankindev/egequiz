import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'
import { createStatsScaffold } from '../../lib/users'
import { getPublicProfile, getUserProfile } from '../../lib/users.server'
import UserProfileClient from './user-profile-client'
import { ProfileSkeleton } from '../../components/profile/profile-skeleton'

interface UserPageProps {
  params: Promise<{ username: string }>
}

export async function generateMetadata({
  params,
}: UserPageProps): Promise<Metadata> {
  const { username } = await params
  return {
    title: `@${username} — ЕГЭ Викторина`,
  }
}

export default function UserPage({ params }: UserPageProps) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <UserContent params={params} />
    </Suspense>
  )
}

async function UserContent({ params }: UserPageProps) {
  const { username } = await params
  const [result, me] = await Promise.all([
    getPublicProfile(username),
    getUserProfile(),
  ])

  if (result.status === 'unauthorized') {
    redirect('/auth/login')
  }

  if (result.status === 'not_found' || result.status === 'error') {
    notFound()
  }

  const isOwnProfile =
    me !== null &&
    me.username.toLowerCase() === result.profile.username.toLowerCase()

  const stats = createStatsScaffold()

  return (
    <UserProfileClient
      profile={result.profile}
      stats={stats}
      isOwnProfile={isOwnProfile}
    />
  )
}
