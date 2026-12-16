import { cookies } from 'next/headers'
import { serverApiUrl } from '../lib/constants'
import type { AuthMeUser } from '../lib/games'

export async function getSessionUser(): Promise<AuthMeUser | null> {
  const session = (await cookies()).get('quiz.sid')
  if (!session) return null

  const response = await fetch(`${serverApiUrl.replace(/\/$/, '')}/auth/me`, {
    headers: { Cookie: `quiz.sid=${encodeURIComponent(session.value)}` },
    cache: 'no-store',
    redirect: 'error',
  }).catch(() => null)

  if (!response || !response.ok) return null
  return (await response.json().catch(() => null)) as AuthMeUser | null
}

export async function hasActiveSession() {
  const user = await getSessionUser()
  return user !== null
}

export async function getUserData() {
  const data = await getSessionUser()
  if (!data) return undefined
  return { data }
}
