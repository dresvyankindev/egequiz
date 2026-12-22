import { cookies } from 'next/headers'
import { serverApiUrl } from '../lib/constants'

export interface UserProfile {
  username: string
  firstName: string | null
  lastName: string | null
  grade: number | null
  avatarUrl: string | null
  bannerUrl: string | null
  role: 'ADMIN' | 'DEFAULT'
}

export interface UserKpiStats {
  totalSolved: number | null
  solvedThisWeek: number | null
  accuracyPercent: number | null
  correctAnswers: number | null
  gamesPlayed: number | null
  gamesWon: number | null
  bestStreak: number | null
  currentStreak: number | null
}

export interface SubjectProgressItem {
  slug: string
  name: string
  accuracyPercent: number
  gamesPlayed: number
  avgTimeSec: number
  accent: 'gradient' | 'blue' | 'cyan'
}

export interface WeeklyActivityDay {
  day: string
  solved: number
  isPeak?: boolean
}

export type CategoryFocusStatus = 'weak' | 'practice' | 'ok' | 'strong'

export interface KimCategoryFocus {
  number: number
  name: string
  accuracyPercent: number
  status: CategoryFocusStatus
}

export interface RecentGameItem {
  id: number
  code: string
  subjectName: string
  place: number
  correctCount: number
  totalQuestions: number
  score: number
  accuracyPercent: number
  playedAtLabel: string
}

export interface ProfileStatsScaffold {
  isReady: boolean
  kpi: UserKpiStats
  subjects: SubjectProgressItem[]
  weeklyActivity: WeeklyActivityDay[]
  weeklySolvedTotal: number | null
  weeklyAccuracyPercent: number | null
  categoryFocus: KimCategoryFocus[]
  recentGames: RecentGameItem[]
}

export async function getUserProfile(): Promise<UserProfile | null> {
  const session = (await cookies()).get('quiz.sid')
  if (!session) return null

  const response = await fetch(`${serverApiUrl.replace(/\/$/, '')}/users/me`, {
    headers: { Cookie: `quiz.sid=${encodeURIComponent(session.value)}` },
    cache: 'no-store',
    redirect: 'error',
  }).catch(() => null)

  if (!response || !response.ok) return null

  const data = (await response.json().catch(() => null)) as Partial<UserProfile> | null
  if (!data || typeof data.username !== 'string') return null

  return {
    username: data.username,
    firstName: typeof data.firstName === 'string' ? data.firstName : null,
    lastName: typeof data.lastName === 'string' ? data.lastName : null,
    grade: typeof data.grade === 'number' ? data.grade : null,
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : null,
    bannerUrl: typeof data.bannerUrl === 'string' ? data.bannerUrl : null,
    role: data.role === 'ADMIN' ? 'ADMIN' : 'DEFAULT',
  }
}

export function createStatsScaffold(): ProfileStatsScaffold {
  return {
    isReady: false,
    kpi: {
      totalSolved: null,
      solvedThisWeek: null,
      accuracyPercent: null,
      correctAnswers: null,
      gamesPlayed: null,
      gamesWon: null,
      bestStreak: null,
      currentStreak: null,
    },
    subjects: [],
    weeklyActivity: [
      { day: 'Пн', solved: 0 },
      { day: 'Вт', solved: 0 },
      { day: 'Ср', solved: 0 },
      { day: 'Чт', solved: 0 },
      { day: 'Пт', solved: 0 },
      { day: 'Сб', solved: 0 },
      { day: 'Вс', solved: 0 },
    ],
    weeklySolvedTotal: null,
    weeklyAccuracyPercent: null,
    categoryFocus: [],
    recentGames: [],
  }
}
