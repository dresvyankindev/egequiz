import { cookies } from 'next/headers'
import { serverApiUrl } from './constants'
import { normalizeUserProfile, type UserProfile } from './users'

export async function getUserProfile(): Promise<UserProfile | null> {
  const session = (await cookies()).get('quiz.sid')
  if (!session) return null

  const response = await fetch(`${serverApiUrl.replace(/\/$/, '')}/users/me`, {
    headers: { Cookie: `quiz.sid=${encodeURIComponent(session.value)}` },
    cache: 'no-store',
    redirect: 'error',
  }).catch(() => null)

  if (!response || !response.ok) return null

  return normalizeUserProfile(await response.json().catch(() => null))
}

export type PublicProfileResult =
  | { status: 'ok'; profile: UserProfile }
  | { status: 'unauthorized' }
  | { status: 'not_found' }
  | { status: 'error' }

export async function getPublicProfile(
  username: string,
): Promise<PublicProfileResult> {
  const session = (await cookies()).get('quiz.sid')
  const headers: Record<string, string> = {}
  if (session) {
    headers.Cookie = `quiz.sid=${encodeURIComponent(session.value)}`
  }

  const response = await fetch(
    `${serverApiUrl.replace(/\/$/, '')}/users/${encodeURIComponent(username)}`,
    {
      headers,
      cache: 'no-store',
      redirect: 'error',
    },
  ).catch(() => null)

  if (!response) return { status: 'error' }
  if (response.status === 401) return { status: 'unauthorized' }
  if (response.status === 404) return { status: 'not_found' }
  if (!response.ok) return { status: 'error' }

  const profile = normalizeUserProfile(await response.json().catch(() => null))
  if (!profile) return { status: 'error' }

  return { status: 'ok', profile }
}
