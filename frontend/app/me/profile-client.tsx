'use client'

import { Button } from '@heroui/react'
import { motion, useReducedMotion } from 'framer-motion'
import { useTransitionRouter } from 'next-transition-router'
import { useState, type ReactNode } from 'react'
import { FaGear, FaPlay } from 'react-icons/fa6'
import type {
  CategoryFocusStatus,
  ProfileStatsScaffold,
  UserProfile,
} from './userdata'
import OptionsModal from './options'
import { getInitials } from '../lib/utils/getInitials'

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

const PLACEHOLDER_BAR_HEIGHTS = [36, 54, 26, 68, 44, 80, 58]

export default function ProfileClient({ profile: initialProfile, stats }: ProfileClientProps) {
  const router = useTransitionRouter()
  const [profile, setProfile] = useState(initialProfile)
  const [loggingOut, setLoggingOut] = useState(false)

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
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 flex flex-col gap-4 sm:gap-6 font-sans">
      <AnimatedBox
        index={0}
        className="rounded-3xl bg-bg-ascend border border-border p-4 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4 sm:gap-6"
      >
        <div className="flex items-center gap-4 sm:gap-5 min-w-0">
          <div className="size-16 sm:size-20 rounded-[18px] sm:rounded-[19px] overflow-hidden flex items-center justify-center">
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
              {profile.grade && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-quiz-title-start/15 text-quiz-title-start shrink-0">
                  {profile.grade} класс
                </span>
              )}
            </div>
            <p className="mt-1 font-code text-xs sm:text-sm text-fg-muted truncate">
              @{profile.username}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-[1fr_1fr] md:flex items-center gap-2 sm:gap-2.5 shrink-0">
          <Button
            onPress={() => router.push('/')}
            className="gap-2 py-2.5 px-4 sm:px-5 h-max rounded-2xl text-sm font-semibold bg-accent text-accent-foreground hover:bg-accent-hover"
          >
            <FaPlay className="size-3.5 shrink-0" />
            <span className="truncate">Создать игру</span>
          </Button>
          <OptionsModal
            profile={profile}
            onProfileUpdated={setProfile}
            onLogout={handleLogout}
            loggingOut={loggingOut}
          >
            <Button
              className="gap-2 py-2.5 px-4 sm:px-5 h-max rounded-2xl text-sm font-semibold bg-bg-raised border border-border text-fg hover:bg-bg-subtle"
            >
              <FaGear className="size-3.5 shrink-0" />
              <span className="truncate">Настройки</span>
            </Button>
          </OptionsModal>
        </div>
      </AnimatedBox>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpiCards.map((card, idx) => (
          <AnimatedBox
            key={card.label}
            index={idx + 1}
            className="rounded-2xl sm:rounded-3xl bg-bg-ascend border border-border p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-2.5 min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-medium text-fg-muted truncate">
                {card.label}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full font-code text-[10px] sm:text-xs font-semibold shrink-0 ${card.badgeClass}`}
              >
                {card.badge}
              </span>
            </div>
            <div className="font-title text-2xl sm:text-3xl font-semibold text-fg leading-tight">
              {card.value}
            </div>
            <span className="text-xs text-fg-subtle truncate">{card.sub}</span>
          </AnimatedBox>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        <div className="lg:col-span-7 flex flex-col gap-4 sm:gap-6 min-w-0">
          <AnimatedBox
            index={5}
            className="rounded-3xl bg-bg-ascend border border-border p-5 sm:p-6 shadow-xs flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-title text-base sm:text-lg font-semibold text-fg">
                Прогресс по предметам
              </h2>
              <span className="text-xs sm:text-sm text-fg-muted shrink-0">
                {stats.subjects.length > 0
                  ? `${stats.subjects.length} предмета`
                  : 'нет данных'}
              </span>
            </div>

            {stats.subjects.length > 0 ? (
              <div className="flex flex-col gap-3">
                {stats.subjects.map((subject) => (
                  <div
                    key={subject.slug}
                    className="rounded-2xl bg-bg-raised p-3.5 sm:p-4 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-fg truncate">
                          {subject.name}
                        </div>
                        <div className="text-xs text-fg-muted">
                          {subject.gamesPlayed} игр • средн. {subject.avgTimeSec} сек
                        </div>
                      </div>
                      <span className="font-code text-sm sm:text-base font-semibold text-fg shrink-0">
                        {subject.accuracyPercent}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-bg-subtle overflow-hidden">
                      <div
                        className={`h-full rounded-full ${subject.accent === 'gradient'
                            ? 'bg-linear-to-r from-quiz-title-start to-quiz-title-end'
                            : subject.accent === 'cyan'
                              ? 'bg-brand-cyan'
                              : 'bg-quiz-title-end'
                          }`}
                        style={{ width: `${subject.accuracyPercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {['Профильная математика', 'Информатика', 'Русский язык'].map(
                  (name) => (
                    <div
                      key={name}
                      className="rounded-2xl bg-bg-raised/70 border border-dashed border-border p-3.5 sm:p-4 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-fg-muted">
                          {name}
                        </span>
                        <span className="font-code text-xs text-fg-subtle">
                          0%
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-bg-subtle" />
                    </div>
                  ),
                )}
                <p className="text-xs text-fg-subtle pt-1">
                  Статистика по предметам появится автоматически после первых решённых заданий.
                </p>
              </div>
            )}
          </AnimatedBox>

          <AnimatedBox
            index={6}
            className="rounded-3xl bg-bg-ascend border border-border p-5 sm:p-6 shadow-xs flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-title text-base sm:text-lg font-semibold text-fg">
                Последние игры
              </h2>
              <span className="text-xs sm:text-sm font-medium text-fg-muted">
                с друзьями
              </span>
            </div>

            {stats.recentGames.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                {stats.recentGames.map((game) => (
                  <div
                    key={game.id}
                    className="rounded-2xl bg-bg-raised border border-border/60 px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`size-9 rounded-xl font-code text-xs sm:text-sm font-semibold flex items-center justify-center shrink-0 ${game.place === 1
                            ? 'bg-status-warning-bg text-status-warning'
                            : game.place === 2
                              ? 'bg-quiz-title-end/15 text-quiz-title-end'
                              : 'bg-bg-subtle text-fg-muted'
                          }`}
                      >
                        #{game.place}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-fg truncate">
                          {game.subjectName}
                        </div>
                        <div className="text-xs text-fg-muted truncate">
                          #{game.code} • {game.correctCount}/{game.totalQuestions} верно • {game.playedAtLabel}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="hidden sm:inline font-code text-xs text-fg-muted">
                        {game.score} pts
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-full font-code text-xs font-semibold ${game.accuracyPercent >= 75
                            ? 'bg-status-success-bg text-status-success'
                            : game.accuracyPercent >= 50
                              ? 'bg-status-warning-bg text-status-warning'
                              : 'bg-status-danger-bg text-status-danger'
                          }`}
                      >
                        {game.accuracyPercent}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl bg-bg-raised/60 border border-dashed border-border p-6 text-center flex flex-col items-center gap-2">
                <p className="text-sm font-medium text-fg">
                  Пока нет сыгранных матчей
                </p>
                <p className="text-xs text-fg-muted max-w-xs">
                  Создай комнату или зайди по коду к друзьям — здесь появятся результаты последних игр.
                </p>
              </div>
            )}
          </AnimatedBox>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-4 sm:gap-6 min-w-0">
          <AnimatedBox
            index={7}
            className="rounded-3xl bg-bg-ascend border border-border p-5 sm:p-6 shadow-xs flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1">
              <h2 className="font-title text-base sm:text-lg font-semibold text-fg">
                Активность за неделю
              </h2>
              <p className="text-xs sm:text-sm text-fg-muted">
                {stats.weeklySolvedTotal !== null &&
                  stats.weeklyAccuracyPercent !== null
                  ? `${stats.weeklySolvedTotal} заданий решено • ${stats.weeklyAccuracyPercent}% верно`
                  : 'График решённых заданий по дням'}
              </p>
            </div>

            <div className="grid grid-cols-7 gap-2 sm:gap-2.5 items-end h-32 pt-2">
              {stats.weeklyActivity.map((item, idx) => {
                const heightPct = stats.isReady
                  ? Math.max(12, Math.round((item.solved / maxDailySolved) * 100))
                  : PLACEHOLDER_BAR_HEIGHTS[idx % PLACEHOLDER_BAR_HEIGHTS.length]

                return (
                  <div
                    key={item.day}
                    className="flex flex-col items-center justify-end gap-2 h-full"
                  >
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className={`w-full rounded-xl transition-all ${stats.isReady
                            ? item.isPeak
                              ? 'bg-linear-to-t from-quiz-title-end to-quiz-title-start'
                              : 'bg-bg-raised border border-border'
                            : 'bg-bg-raised/70 border border-dashed border-border'
                          }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span
                      className={`font-code text-[11px] sm:text-xs ${item.isPeak ? 'text-fg font-semibold' : 'text-fg-muted'
                        }`}
                    >
                      {item.day}
                    </span>
                  </div>
                )
              })}
            </div>
          </AnimatedBox>

          <AnimatedBox
            index={8}
            className="rounded-3xl bg-bg-ascend border border-border p-5 sm:p-6 shadow-xs flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1">
              <h2 className="font-title text-base sm:text-lg font-semibold text-fg">
                Задания КИМ: фокус
              </h2>
              <p className="text-xs sm:text-sm text-fg-muted">
                По последним ответам — где чаще ошибки
              </p>
            </div>

            {stats.categoryFocus.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                {stats.categoryFocus.map((cat) => {
                  const badge = STATUS_BADGE[cat.status]
                  return (
                    <div
                      key={cat.number}
                      className="rounded-2xl bg-bg-raised px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="px-2 py-0.5 rounded-lg bg-bg-ascend border border-border font-code text-xs font-semibold text-fg shrink-0">
                          №{cat.number}
                        </span>
                        <span className="text-xs sm:text-sm font-medium text-fg truncate">
                          {cat.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-code text-xs sm:text-sm font-semibold text-fg">
                          {cat.accuracyPercent}%
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-code text-[10px] sm:text-xs font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="rounded-2xl bg-bg-raised/60 border border-dashed border-border p-5 flex flex-col gap-2 text-center">
                <p className="text-sm font-medium text-fg">
                  Слабые номера ещё не определены
                </p>
                <p className="text-xs text-fg-muted">
                  Реши несколько заданий, и здесь появятся номера КИМ, которые стоит подтянуть.
                </p>
              </div>
            )}

            <Button
              isDisabled
              className="w-full py-2.5 h-max rounded-2xl text-sm font-semibold bg-bg-raised border border-control-border text-fg hover:bg-bg-subtle"
            >
              Тренировать слабые темы
            </Button>
          </AnimatedBox>
        </div>
      </div>
    </main>
  )
}
