import { serverApiUrl } from './constants'

export interface OverviewStats {
  exercisesCount: number
  usersCount: number
  gamesCount: number
  updatedAt: number
}

export async function getOverviewStats(): Promise<OverviewStats | null> {
  const res = await fetch(`${serverApiUrl.replace(/\/$/, '')}/stats/overview`, {
    next: { revalidate: 300 },
    redirect: 'error',
  }).catch(() => null)

  if (!res || !res.ok) return null
  return (await res.json().catch(() => null)) as OverviewStats | null
}