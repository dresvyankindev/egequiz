'use client'

import { Button } from '@heroui/react'
import { motion, useReducedMotion } from 'framer-motion'
import { useTransitionRouter } from 'next-transition-router'
import { useState, type ReactNode } from 'react'
import { FaBuildingUser, FaCrown, FaGear, FaLock, FaPlay } from 'react-icons/fa6'
import type {
  CategoryFocusStatus,
  ProfileStatsScaffold,
  UserProfile,
} from '../lib/users'
import OptionsModal from './options'
import { getInitials } from '../lib/utils/getInitials'
import dynamic from 'next/dynamic'
import { useTheme } from 'next-themes'
import { PiInfoFill } from 'react-icons/pi'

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
  const reducedMotion = useReducedMotion();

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
        <div className="flex pt-16 sm:pt-24 px-2 pb-2 overflow-hidden border border-border rounded-t-3xl border-b-0 relative">
          {profile.bannerUrl ? (
            <>
              <img
                src={profile.bannerUrl}
                alt=""
                className="absolute inset-0 size-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/30 to-transparent" />
            </>
          ) : (
            <Background
              className="absolute inset-0"
              colors={isDark ? DARK_COLORS : LIGHT_COLORS}
              speed={reducedMotion ? 0 : 0.4}
              distortion={1}
              swirl={1}
              grainMixer={0}
              grainOverlay={0}
            />
          )}
          <div className="w-full flex gap-4">
            <AnimatedBox
              index={0}
              className="bg-bg-ascend/75 w-full shadow-sm max-w-md p-3.5 sm:p-4 sm:pe-6 backdrop-blur-lg rounded-3xl rounded-b-xl border border-border/75 h-max flex flex-col md:flex-row md:items-center md:justify-between gap-4 sm:gap-6"
            >
              <div className="flex items-center gap-3.5 sm:gap-5 min-w-0">
                <div className="size-16 sm:size-20 shrink-0 rounded-2xl overflow-hidden flex items-center justify-center bg-bg-subtle border border-border">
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
                  <div className="flex mt-1 gap-2 items-center flex-wrap">
                    <p className="text-xs sm:text-sm text-fg-muted truncate">
                      @{profile.username}
                    </p>
                    {profile.role === 'ADMIN' && (
                      <span className="px-2.5 flex items-center gap-1 py-0.5 rounded-full text-xs font-semibold bg-red-500/15 border border-red-500/25 text-red-600 dark:text-red-400 shrink-0">
                        <FaCrown className="size-3 shrink-0" />
                        админ
                      </span>
                    )}
                    {profile.role === 'MODERATOR' && (
                      <span className="px-2.5 flex items-center gap-1 py-0.5 rounded-full text-xs font-semibold bg-blue-500/15 border border-blue-500/25 text-blue-600 dark:text-blue-400 shrink-0">
                        <FaBuildingUser className="size-3 shrink-0" />
                        модер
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

          </div>
          <div className="absolute right-3 top-3 sm:right-4 sm:top-4 flex items-center gap-2 sm:gap-2.5 shrink-0">
            <Button
              aria-label="Создать игру"
              onPress={() => router.push('/')}
              className="gap-2 size-10 p-0 md:w-auto md:px-5 rounded-2xl text-sm font-semibold bg-accent text-accent-foreground hover:bg-accent-hover"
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
                aria-label="Настройки профиля"
                className="gap-2 size-10 p-0 rounded-2xl text-sm font-semibold bg-bg-raised border border-border text-fg hover:bg-bg-subtle"
              >
                <FaGear className="size-3.5 shrink-0" />
              </Button>
            </OptionsModal>
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-bg-ascend border shadow-sm border-border rounded-b-3xl flex flex-col gap-4 sm:gap-5">
          {profile.about && (
            <AnimatedBox
              index={1}
              className="py-3 px-4 flex flex-col gap-1.5 shadow-sm bg-bg-raised rounded-2xl border border-border w-full"
            >
              <span className="flex gap-2 items-center text-xs font-semibold uppercase tracking-wide text-fg-muted">
                <PiInfoFill className="size-4 shrink-0" />
                О себе
              </span>
              <p className="text-sm text-fg leading-relaxed break-words whitespace-pre-wrap">
                {profile.about}
              </p>
            </AnimatedBox>
          )}

          {profile.isPrivate ? (
            <AnimatedBox
              index={2}
              className="py-10 px-6 bg-bg-raised rounded-2xl border border-border shadow-sm flex flex-col items-center justify-center text-center gap-2.5"
            >
              <div className="size-12 rounded-2xl bg-bg-subtle border border-border flex items-center justify-center text-fg-muted">
                <FaLock className="size-5" />
              </div>
              <h2 className="font-title text-lg font-semibold text-fg">
                Статистика скрыта
              </h2>
              <p className="text-sm text-fg-muted max-w-md">
                Включён приватный режим профиля. Чтобы снова видеть статистику, отключите его в настройках.
              </p>
            </AnimatedBox>
          ) : (
            <>
              <AnimatedBox
                index={2}
                className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
              >
                {kpiCards.map((card) => (
                  <div
                    key={card.label}
                    className="p-3.5 sm:p-4 bg-bg-raised rounded-2xl border border-border shadow-sm flex flex-col justify-between gap-2 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs sm:text-sm text-fg-muted font-medium truncate">
                        {card.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${card.badgeClass}`}
                      >
                        {card.badge}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-title text-2xl sm:text-3xl font-semibold text-fg tabular-nums">
                        {card.value}
                      </span>
                      <span className="text-xs text-fg-muted truncate">
                        {card.sub}
                      </span>
                    </div>
                  </div>
                ))}
              </AnimatedBox>

              <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-4">
                <div className="flex flex-col gap-4 min-w-0">
                  <AnimatedBox
                    index={3}
                    className="p-4 sm:p-5 bg-bg-raised rounded-2xl border border-border shadow-sm flex flex-col gap-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="font-title text-base sm:text-lg font-semibold text-fg">
                          Активность за неделю
                        </h2>
                        <p className="text-xs text-fg-muted">
                          {stats.isReady && stats.weeklySolvedTotal !== null
                            ? `${stats.weeklySolvedTotal} заданий${
                                stats.weeklyAccuracyPercent !== null
                                  ? ` · точность ${stats.weeklyAccuracyPercent}%`
                                  : ''
                              }`
                            : 'Появится после первых игр'}
                        </p>
                      </div>
                      {!stats.isReady && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-bg-subtle text-fg-muted">
                          скоро
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-36 pt-2">
                      {stats.weeklyActivity.map((day, idx) => {
                        const heightPercent = stats.isReady
                          ? Math.max(8, Math.round((day.solved / maxDailySolved) * 100))
                          : PLACEHOLDER_BAR_HEIGHTS[idx] ?? 40
                        return (
                          <div
                            key={day.day}
                            className="flex flex-col items-center gap-1.5 h-full justify-end min-w-0"
                          >
                            <div className="w-full max-w-10 flex-1 flex items-end">
                              <div
                                className={`w-full rounded-t-lg transition-all duration-300 ${
                                  stats.isReady
                                    ? day.isPeak
                                      ? 'bg-linear-to-t from-quiz-title-start to-quiz-title-end'
                                      : 'bg-accent/70'
                                    : 'bg-bg-subtle border border-border/60'
                                }`}
                                style={{ height: `${heightPercent}%` }}
                                title={stats.isReady ? `${day.day}: ${day.solved}` : undefined}
                              />
                            </div>
                            <span className="text-[11px] font-medium text-fg-muted">
                              {day.day}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </AnimatedBox>

                  <AnimatedBox
                    index={4}
                    className="p-4 sm:p-5 bg-bg-raised rounded-2xl border border-border shadow-sm flex flex-col gap-3.5"
                  >
                    <h2 className="font-title text-base sm:text-lg font-semibold text-fg">
                      Предметы
                    </h2>

                    {stats.subjects.length > 0 ? (
                      <div className="flex flex-col gap-3">
                        {stats.subjects.map((subject) => {
                          const barClass =
                            subject.accent === 'gradient'
                              ? 'bg-linear-to-r from-quiz-title-start to-quiz-title-end'
                              : subject.accent === 'blue'
                                ? 'bg-blue-500'
                                : 'bg-cyan-500'
                          return (
                            <div key={subject.slug} className="flex flex-col gap-1.5">
                              <div className="flex items-center justify-between gap-2 text-sm">
                                <span className="font-medium text-fg truncate">
                                  {subject.name}
                                </span>
                                <span className="text-xs text-fg-muted tabular-nums shrink-0">
                                  {subject.accuracyPercent}% · {subject.gamesPlayed} игр · ~{subject.avgTimeSec}с
                                </span>
                              </div>
                              <div className="h-2 w-full rounded-full bg-bg-subtle overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${barClass}`}
                                  style={{ width: `${Math.max(0, Math.min(100, subject.accuracyPercent))}%` }}
                                />
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-fg-muted py-4 text-center rounded-xl bg-bg-subtle/60 border border-dashed border-border">
                        Сыграйте хотя бы одну игру, чтобы увидеть точность и темп по предметам.
                      </p>
                    )}
                  </AnimatedBox>
                </div>

                <AnimatedBox
                  index={4}
                  className="p-4 sm:p-5 bg-bg-raised rounded-2xl border border-border shadow-sm flex flex-col gap-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-title text-base sm:text-lg font-semibold text-fg">
                      Задания КИМ: фокус
                    </h2>
                    <span className="text-xs text-fg-muted">по темам</span>
                  </div>

                  {stats.categoryFocus.length > 0 ? (
                    <div className="flex flex-col gap-2">
                      {stats.categoryFocus.map((item) => {
                        const badge = STATUS_BADGE[item.status]
                        return (
                          <div
                            key={`${item.number}-${item.name}`}
                            className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-bg-subtle/70 border border-border/60"
                          >
                            <div className="min-w-0 flex items-center gap-2.5">
                              <span className="font-code text-xs font-semibold px-2 py-0.5 rounded-md bg-bg-ascend border border-border text-fg shrink-0 tabular-nums">
                                №{item.number}
                              </span>
                              <span className="text-sm text-fg truncate">
                                {item.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-xs font-semibold text-fg tabular-nums">
                                {item.accuracyPercent}%
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="flex-1 flex items-center justify-center text-sm text-fg-muted py-8 px-4 text-center rounded-xl bg-bg-subtle/60 border border-dashed border-border">
                      Здесь появятся номера КИМ, которые стоит подтянуть.
                    </div>
                  )}
                </AnimatedBox>
              </div>

              <AnimatedBox
                index={5}
                className="p-4 sm:p-5 bg-bg-raised rounded-2xl border border-border shadow-sm flex flex-col gap-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-title text-base sm:text-lg font-semibold text-fg">
                    Последние игры
                  </h2>
                  {stats.recentGames.length > 0 && (
                    <span className="text-xs text-fg-muted tabular-nums">
                      показано {stats.recentGames.length}
                    </span>
                  )}
                </div>

                {stats.recentGames.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {stats.recentGames.map((game) => (
                      <div
                        key={game.id}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-bg-subtle/70 border border-border/60"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`size-8 rounded-lg flex items-center justify-center font-code text-xs font-bold shrink-0 tabular-nums ${
                              game.place === 1
                                ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                                : game.place === 2
                                  ? 'bg-slate-400/20 text-slate-600 dark:text-slate-300 border border-slate-400/30'
                                  : game.place === 3
                                    ? 'bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-500/30'
                                    : 'bg-bg-ascend text-fg-muted border border-border'
                            }`}
                          >
                            #{game.place}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-fg truncate">
                                {game.subjectName}
                              </span>
                              <span className="font-code text-[11px] px-1.5 py-0.5 rounded bg-bg-ascend border border-border text-fg-muted shrink-0">
                                {game.code}
                              </span>
                            </div>
                            <p className="text-xs text-fg-muted">
                              {game.correctCount}/{game.totalQuestions} верно · {game.accuracyPercent}% · {game.playedAtLabel}
                            </p>
                          </div>
                        </div>
                        <span className="font-title text-base font-semibold text-fg tabular-nums shrink-0">
                          {game.score} очк.
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-6 px-4 flex flex-col items-center justify-center text-center gap-3 rounded-xl bg-bg-subtle/60 border border-dashed border-border">
                    <p className="text-sm text-fg-muted">
                      Самое время начать первую игру!
                    </p>
                    <Button
                      onPress={() => router.push('/')}
                      className="gap-2 px-4 py-2 h-max rounded-xl text-sm font-semibold bg-accent text-accent-foreground hover:bg-accent-hover"
                    >
                      <FaPlay className="size-3 shrink-0" />
                      Создать игру
                    </Button>
                  </div>
                )}
              </AnimatedBox>
            </>
          )}
        </div>
      </div>
    </main>
  )
}
