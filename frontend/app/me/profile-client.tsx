'use client'

import { Button } from '@heroui/react'
import { motion, useReducedMotion } from 'framer-motion'
import { useTransitionRouter } from 'next-transition-router'
import { useState, type ReactNode } from 'react'
import { FaCrown, FaGear, FaPlay } from 'react-icons/fa6'
import type {
  CategoryFocusStatus,
  ProfileStatsScaffold,
  UserProfile,
} from './userdata'
import OptionsModal from './options'
import { getInitials } from '../lib/utils/getInitials'
import dynamic from 'next/dynamic'
import { useTheme } from 'next-themes'

interface ProfileClientProps {
  profile: UserProfile
  stats: ProfileStatsScaffold
}

function getFullName(
  firstName: string | null,
  lastName: string | null,
  username: string,
) {
  const full = [firstName?.trim(), lastName?.trim()].filter(Boolean).join(' ')
  return full || username
}

function AnimatedBox({
  index,
  className,
  children,
}: {
  index: number
  className?: string
  children: ReactNode
}) {
  const reducedMotion = useReducedMotion()

  return (
    <motion.section
      className={className}
      initial={
        reducedMotion
          ? false
          : { y: 18, opacity: 0, filter: 'blur(6px)' }
      }
      animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : {
            type: 'spring',
            stiffness: 280,
            damping: 28,
            delay: index * 0.1,
          }
      }
    >
      {children}
    </motion.section>
  )
}

const STATUS_BADGE: Record<
  CategoryFocusStatus,
  { label: string; className: string }
> = {
  weak: {
    label: 'слабо',
    className: 'bg-status-danger-bg text-status-danger',
  },
  practice: {
    label: 'повторить',
    className: 'bg-status-warning-bg text-status-warning',
  },
  ok: {
    label: 'норма',
    className: 'bg-bg-subtle text-fg-muted',
  },
  strong: {
    label: 'отлично',
    className: 'bg-status-success-bg text-status-success',
  },
}

const Background = dynamic(
  () => import('@paper-design/shaders-react').then((b) => b.MeshGradient),
  { ssr: false },
);

const DARK_COLORS = ['#0a0814', '#f4259c', '#2563eb', '#ff7b00'];
const LIGHT_COLORS = ['#ffffff', '#e879f9', '#38bdf8', '#2dd4bf'];

const PLACEHOLDER_BAR_HEIGHTS = [36, 54, 26, 68, 44, 80, 58]

export default function ProfileClient({ profile: initialProfile, stats }: ProfileClientProps) {
  const router = useTransitionRouter()
  const [profile, setProfile] = useState(initialProfile)
  const [loggingOut, setLoggingOut] = useState(false)
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const fullName = getFullName(
    profile.firstName,
    profile.lastName,
    profile.username,
  )
  const initials = getInitials(
    profile.firstName,
    profile.lastName,
    profile.username,
  )

  async function handleLogout() {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      const apiUrl =
        process.env.NEXT_PUBLIC_API_URL ||
        process.env.API_URL ||
        'http://localhost:3001'
      await fetch(`${apiUrl.replace(/\/$/, '')}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      })
    } catch {
    } finally {
      router.replace('/')
    }
  }

  const winRate =
    stats.kpi.gamesPlayed && stats.kpi.gamesWon !== null
      ? Math.round((stats.kpi.gamesWon / stats.kpi.gamesPlayed) * 100)
      : null

  const kpiCards = [
    {
      label: 'Решено заданий',
      value: stats.kpi.totalSolved !== null ? String(stats.kpi.totalSolved) : '—',
      badge:
        stats.kpi.solvedThisWeek !== null
          ? `+${stats.kpi.solvedThisWeek} нед.`
          : 'скоро',
      badgeClass:
        stats.kpi.solvedThisWeek !== null
          ? 'bg-status-success-bg text-status-success'
          : 'bg-bg-raised text-fg-muted',
      sub: 'за всё время',
    },
    {
      label: 'Точность ответов',
      value:
        stats.kpi.accuracyPercent !== null
          ? `${stats.kpi.accuracyPercent}%`
          : '—',
      badge: stats.isReady ? 'лично' : 'скоро',
      badgeClass: stats.isReady
        ? 'bg-status-success-bg text-status-success'
        : 'bg-bg-raised text-fg-muted',
      sub:
        stats.kpi.correctAnswers !== null && stats.kpi.totalSolved !== null
          ? `${stats.kpi.correctAnswers} из ${stats.kpi.totalSolved} верно`
          : 'после первых игр',
    },
    {
      label: 'Сыграно игр',
      value: stats.kpi.gamesPlayed !== null ? String(stats.kpi.gamesPlayed) : '—',
      badge: winRate !== null ? `${winRate}% побед` : 'скоро',
      badgeClass:
        winRate !== null
          ? 'bg-quiz-title-end/15 text-quiz-title-end'
          : 'bg-bg-raised text-fg-muted',
      sub:
        stats.kpi.gamesWon !== null
          ? `${stats.kpi.gamesWon} первых мест`
          : 'с друзьями',
    },
    {
      label: 'Лучшая серия',
      value: stats.kpi.bestStreak !== null ? String(stats.kpi.bestStreak) : '—',
      badge:
        stats.kpi.currentStreak !== null
          ? `сейчас ${stats.kpi.currentStreak}`
          : 'скоро',
      badgeClass:
        stats.kpi.currentStreak !== null
          ? 'bg-status-warning-bg text-status-warning'
          : 'bg-bg-raised text-fg-muted',
      sub: 'верных подряд',
    },
  ]

  const maxDailySolved = Math.max(
    1,
    ...stats.weeklyActivity.map((d) => d.solved),
  )

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-4 sm:gap-6 font-sans">
      <div className="flex flex-col relative">
        <div className="flex pt-24 px-2 pb-2 overflow-hidden rounded-t-3xl relative">
          {profile.bannerUrl ? (
            <img
              src={profile.bannerUrl}
              alt=""
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            <Background
              className="absolute inset-0"
              colors={isDark ? DARK_COLORS : LIGHT_COLORS}
              speed={0.5}
              distortion={1}
              swirl={1}
              grainMixer={0}
              grainOverlay={0}
            />
          )}
          <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-4">
            <AnimatedBox
              index={0}
              className="bg-bg-ascend/75 max-w-md pe-6 backdrop-blur-lg rounded-3xl rounded-bl-xl border border-border/75 h-max p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4 sm:gap-6"
            >
              <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                <div className="size-16 sm:size-20 rounded-2xl overflow-hidden flex items-center justify-center">
                  {profile.avatarUrl ? (
                    <img
                      src={profile.avatarUrl}
                      alt={fullName}
                      className="size-full object-cover"
                    />
                  ) : (
                    <span className="font-title text-lg sm:text-2xl font-semibold text-fg select-none">
                      {initials}
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <h1 className="font-title text-lg sm:text-2xl font-semibold text-fg truncate max-w-full">
                      {fullName}
                    </h1>
                  </div>
                  <div className="flex mt-1 gap-2 items-center">
                    <p className="text-xs sm:text-sm text-fg-muted truncate">
                      @{profile.username}
                    </p>
                    {profile.role === 'ADMIN' && (
                      <span className="px-2.5 flex items-center gap-1 py-0.5 rounded-full text-xs font-semibold bg-red-800/25 border border-red-400/25 text-red-400 shrink-0">
                        <FaCrown />
                        администратор
                      </span>
                    )}
                    {profile.grade && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-quiz-title-start/15 text-quiz-title-start shrink-0">
                        {profile.grade} класс
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </AnimatedBox>
            <AnimatedBox
              index={0}
              className="bg-bg-ascend/75 max-w-xs backdrop-blur-lg rounded-3xl border border-border/75 p-4 flex flex-col gap-1"
            >
              <span className='text-sm'>О себе:</span>
              <span className='text-xs text-muted'>About text, Lorem ipsum dolor sit amet consectetur.</span>
            </AnimatedBox>
          </div>
          <div className="absolute right-4 top-4 grid grid-cols-[1fr_1fr] md:flex items-center gap-2 sm:gap-2.5 shrink-0">
            <Button
              onPress={() => router.push('/')}
              className="gap-2 py-2.5 px-4 sm:px-5 h-max rounded-2xl text-sm font-semibold bg-accent text-accent-foreground hover:bg-accent-hover"
            >
              <FaPlay className="size-3.5 shrink-0" />
              <span className="truncate max-md:hidden">Создать игру</span>
            </Button>
            <OptionsModal
              profile={profile}
              onProfileUpdated={setProfile}
              onLogout={handleLogout}
              loggingOut={loggingOut}
            >
              <Button
                className="gap-2 py-2.5 aspect-square h-max rounded-2xl text-sm font-semibold bg-bg-raised border border-border text-fg hover:bg-bg-subtle"
              >
                <FaGear className="size-3.5 shrink-0" />
              </Button>
            </OptionsModal>
          </div>
        </div>

        <div className="p-4 bg-bg-ascend border border-border rounded-b-3xl">
        </div>

      </div>
    </main>
  )
}
