'use client'

import { Button } from '@heroui/react'
import { motion, useReducedMotion } from 'framer-motion'
import { useTransitionRouter } from 'next-transition-router'
import type { ComponentType, ReactNode } from 'react'
import {
  FaArrowRight,
  FaBookOpen,
  FaBullseye,
  FaChartColumn,
  FaClockRotateLeft,
  FaCrosshairs,
  FaEyeSlash,
  FaFire,
  FaGamepad,
  FaListCheck,
  FaLock,
  FaPlay,
} from 'react-icons/fa6'
import { PiInfoFill } from 'react-icons/pi'
import type {
  CategoryFocusStatus,
  KimCategoryFocus,
  ProfileStatsScaffold,
  RecentGameItem,
  SubjectProgressItem,
  UserProfile,
  WeeklyActivityDay,
} from '../../lib/users'
import { cn } from '../../lib/utils/cn'
import { pluralize } from '../../lib/utils/pluralize'
import { AnimatedSection } from './animated-section'

type ProfileVariant = 'self' | 'public'

interface ProfileBodyProps {
  profile: UserProfile
  stats: ProfileStatsScaffold
  /** `self` — owner viewing /me, `public` — anyone viewing /u/[username]. */
  variant: ProfileVariant
}

const CARD = 'rounded-2xl border border-border bg-bg-raised/60 p-4 sm:p-5'
const numberFormat = new Intl.NumberFormat('ru-RU')

function formatNumber(value: number | null) {
  return value === null ? '—' : numberFormat.format(value)
}

/* -------------------------------------------------------------------------- */
/*                                   Shell                                    */
/* -------------------------------------------------------------------------- */

export function ProfileBody({ profile, stats, variant }: ProfileBodyProps) {
  const isSelf = variant === 'self'
  const statsHidden = profile.isPrivate && !isSelf

  return (
    <div className="p-4 sm:p-5 bg-bg-ascend border shadow-sm border-border rounded-b-3xl flex flex-col gap-4 sm:gap-5">
      {profile.about && <AboutCard about={profile.about} />}

      {isSelf && profile.isPrivate && (
        <AnimatedSection
          index={1}
          className="flex items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-3 text-sm text-fg-muted"
        >
          <FaEyeSlash className="size-4 shrink-0" />
          <span>
            Профиль приватный — статистику ниже видите только вы.
          </span>
        </AnimatedSection>
      )}

      {statsHidden ? (
        <PrivateStatsCard />
      ) : !stats.isReady ? (
        <EmptyStatsCard isSelf={isSelf} username={profile.username} />
      ) : (
        <>
          <KpiGrid stats={stats} />

          <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-4">
            <div className="flex flex-col gap-4 min-w-0">
              <ActivityCard stats={stats} />
              <SubjectsCard subjects={stats.subjects} />
            </div>
            {isSelf ? (
              <KimFocusCard items={stats.categoryFocus} />
            ) : (
              <RecentGamesCard games={stats.recentGames} index={4} />
            )}
          </div>

          {isSelf && <RecentGamesCard games={stats.recentGames} index={5} />}
        </>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*                                 Primitives                                 */
/* -------------------------------------------------------------------------- */

function SectionCard({
  index,
  title,
  icon,
  aside,
  className,
  children,
}: {
  index: number
  title: string
  icon: ReactNode
  aside?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <AnimatedSection index={index} className={cn(CARD, 'flex flex-col gap-4 min-w-0', className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 min-w-0 font-title text-base sm:text-lg font-semibold text-fg">
          <span className="text-fg-subtle shrink-0 [&>svg]:size-4">{icon}</span>
          <span className="truncate">{title}</span>
        </h2>
        {aside && (
          <div className="text-xs text-fg-muted shrink-0 tabular-nums">{aside}</div>
        )}
      </div>
      {children}
    </AnimatedSection>
  )
}

function InlineEmpty({ children }: { children: ReactNode }) {
  return (
    <p className="flex-1 flex items-center justify-center text-center text-sm text-fg-muted py-6 px-4 rounded-xl border border-dashed border-border">
      {children}
    </p>
  )
}

function ProgressBar({
  percent,
  className,
  delay = 0,
}: {
  percent: number
  className: string
  delay?: number
}) {
  const reducedMotion = useReducedMotion()
  const width = `${Math.max(0, Math.min(100, percent))}%`

  return (
    <div className="h-1.5 w-full rounded-full bg-bg-subtle overflow-hidden">
      <motion.div
        className={cn('h-full rounded-full', className)}
        initial={reducedMotion ? false : { width: 0 }}
        animate={{ width }}
        transition={
          reducedMotion
            ? { duration: 0 }
            : { duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.25 + delay }
        }
      />
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*                               Profile states                               */
/* -------------------------------------------------------------------------- */

function AboutCard({ about }: { about: string }) {
  return (
    <AnimatedSection index={1} className={cn(CARD, 'py-3.5 sm:py-4 flex flex-col gap-1.5')}>
      <span className="flex gap-2 items-center text-xs font-semibold uppercase tracking-wide text-fg-muted">
        <PiInfoFill className="size-4 shrink-0" />О себе
      </span>
      <p className="text-sm text-fg leading-relaxed wrap-break-word whitespace-pre-wrap">
        {about}
      </p>
    </AnimatedSection>
  )
}

function PrivateStatsCard() {
  return (
    <AnimatedSection
      index={2}
      className={cn(CARD, 'py-10 flex flex-col items-center justify-center text-center gap-2.5')}
    >
      <div className="size-12 rounded-2xl bg-bg-subtle flex items-center justify-center text-fg-muted">
        <FaLock className="size-5" />
      </div>
      <h2 className="font-title text-lg font-semibold text-fg">Статистика скрыта</h2>
      <p className="text-sm text-fg-muted max-w-md">
        Пользователь скрыл свою статистику настройками приватности.
      </p>
    </AnimatedSection>
  )
}

const EMPTY_PREVIEW = [
  {
    icon: FaBookOpen,
    title: 'Предметы',
    text: 'Точность и темп ответа',
  },
  {
    icon: FaCrosshairs,
    title: 'Номера КИМ',
    text: 'Что стоит подтянуть',
  },
  {
    icon: FaClockRotateLeft,
    title: 'История',
    text: 'Места и очки в играх',
  },
] as const

function EmptyStatsCard({ isSelf, username }: { isSelf: boolean; username: string }) {
  const router = useTransitionRouter()

  return (
    <AnimatedSection
      index={2}
      className={cn(CARD, 'relative overflow-hidden flex flex-col items-center text-center gap-5 py-8 sm:py-10')}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 size-64 rounded-full bg-linear-to-br from-quiz-title-start/25 to-quiz-title-end/25 blur-3xl"
      />

      <div className="relative size-14 rounded-2xl bg-linear-30 from-quiz-title-start to-quiz-title-end flex items-center justify-center text-white shadow-lg shadow-quiz-title-end/20">
        <FaChartColumn className="size-6" />
      </div>

      <div className="relative flex flex-col gap-1.5 max-w-md">
        <h2 className="font-title text-lg sm:text-xl font-semibold text-fg">
          {isSelf ? 'Здесь будет ваша статистика' : `@${username} ещё не играл`}
        </h2>
        <p className="text-sm text-fg-muted">
          {isSelf
            ? 'Сыграйте первую игру — и профиль покажет точность по предметам, слабые номера КИМ и историю матчей.'
            : 'Создайте игру и отправьте код — сыграете вместе, а здесь появится статистика.'}
        </p>
      </div>

      <Button
        onPress={() => router.push('/')}
        className="relative gap-2 px-5 h-11 rounded-2xl text-sm font-semibold bg-accent text-accent-foreground hover:bg-accent-hover"
      >
        <FaPlay className="size-3 shrink-0" />
        {isSelf ? 'Сыграть первую игру' : 'Создать игру'}
      </Button>

      {isSelf && (
        <div className="relative grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full max-w-2xl pt-2">
          {EMPTY_PREVIEW.map(({ icon: Icon, title, text }) => (
            <div
              key={title}
              className="flex items-center gap-3 rounded-xl bg-bg-ascend/70 border border-border px-3.5 py-3 text-left"
            >
              <span className="size-8 shrink-0 rounded-lg bg-bg-subtle text-fg-muted flex items-center justify-center">
                <Icon className="size-3.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-fg">{title}</span>
                <span className="block text-xs text-fg-muted truncate">{text}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </AnimatedSection>
  )
}

/* -------------------------------------------------------------------------- */
/*                                    KPI                                     */
/* -------------------------------------------------------------------------- */

type ChipTone = 'success' | 'danger' | 'warning' | 'neutral'

const CHIP_TONE: Record<ChipTone, string> = {
  success: 'bg-status-success-bg text-status-success',
  danger: 'bg-status-danger-bg text-status-danger',
  warning: 'bg-status-warning-bg text-status-warning',
  neutral: 'bg-bg-subtle text-fg-muted',
}

interface KpiItem {
  key: string
  label: string
  icon: ComponentType<{ className?: string }>
  iconClass: string
  value: string
  sub: string
  chip: { text: string; tone: ChipTone } | null
}

function buildKpis(stats: ProfileStatsScaffold): KpiItem[] {
  const k = stats.kpi
  const winRate =
    k.gamesPlayed && k.gamesWon !== null
      ? Math.round((k.gamesWon / k.gamesPlayed) * 100)
      : null
  const accuracyDelta =
    stats.weeklyAccuracyPercent !== null && k.accuracyPercent !== null
      ? stats.weeklyAccuracyPercent - k.accuracyPercent
      : null

  return [
    {
      key: 'solved',
      label: 'Решено заданий',
      icon: FaListCheck,
      iconClass: 'bg-quiz-title-end/15 text-quiz-title-end',
      value: formatNumber(k.totalSolved),
      sub: 'за всё время',
      chip: k.solvedThisWeek
        ? { text: `+${formatNumber(k.solvedThisWeek)} за неделю`, tone: 'success' }
        : null,
    },
    {
      key: 'accuracy',
      label: 'Точность',
      icon: FaBullseye,
      iconClass: 'bg-status-success-bg text-status-success',
      value: k.accuracyPercent !== null ? `${k.accuracyPercent}%` : '—',
      sub:
        k.correctAnswers !== null && k.totalSolved !== null
          ? `${formatNumber(k.correctAnswers)} из ${formatNumber(k.totalSolved)} верно`
          : 'верных ответов',
      chip: accuracyDelta
        ? {
            text: `${accuracyDelta > 0 ? '↑' : '↓'} ${Math.abs(accuracyDelta)}% за неделю`,
            tone: accuracyDelta > 0 ? 'success' : 'danger',
          }
        : null,
    },
    {
      key: 'games',
      label: 'Сыграно игр',
      icon: FaGamepad,
      iconClass: 'bg-quiz-title-start/15 text-quiz-title-start',
      value: formatNumber(k.gamesPlayed),
      sub:
        k.gamesWon !== null
          ? `${formatNumber(k.gamesWon)} ${pluralize(k.gamesWon, ['победа', 'победы', 'побед'])}`
          : 'с друзьями',
      chip: winRate !== null ? { text: `${winRate}% побед`, tone: 'neutral' } : null,
    },
    {
      key: 'streak',
      label: 'Лучшая серия',
      icon: FaFire,
      iconClass: 'bg-status-warning-bg text-status-warning',
      value: formatNumber(k.bestStreak),
      sub: 'верных подряд',
      chip: k.currentStreak
        ? { text: `🔥 сейчас ${k.currentStreak}`, tone: 'warning' }
        : null,
    },
  ]
}

function KpiGrid({ stats }: { stats: ProfileStatsScaffold }) {
  const items = buildKpis(stats)

  return (
    <AnimatedSection index={2} className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {items.map(({ key, label, icon: Icon, iconClass, value, sub, chip }) => (
        <div key={key} className={cn(CARD, 'p-3.5 sm:p-4 flex flex-col min-w-0')}>
          <div className="flex items-center gap-2 min-w-0">
            <span className={cn('size-7 shrink-0 rounded-lg flex items-center justify-center', iconClass)}>
              <Icon className="size-3.5" />
            </span>
            <span className="text-xs sm:text-sm text-fg-muted font-medium truncate">
              {label}
            </span>
          </div>
          <span className="mt-3 font-title text-2xl sm:text-3xl font-semibold text-fg tabular-nums leading-none">
            {value}
          </span>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-xs text-fg-muted">{sub}</span>
            {chip && (
              <span
                className={cn(
                  'px-1.5 py-0.5 rounded-md text-[11px] font-semibold tabular-nums',
                  CHIP_TONE[chip.tone],
                )}
              >
                {chip.text}
              </span>
            )}
          </div>
        </div>
      ))}
    </AnimatedSection>
  )
}

/* -------------------------------------------------------------------------- */
/*                                  Activity                                  */
/* -------------------------------------------------------------------------- */

function ActivityCard({ stats }: { stats: ProfileStatsScaffold }) {
  const aside =
    stats.weeklySolvedTotal !== null
      ? `${formatNumber(stats.weeklySolvedTotal)} ${pluralize(stats.weeklySolvedTotal, ['задание', 'задания', 'заданий'])}${
          stats.weeklyAccuracyPercent !== null
            ? ` · ${stats.weeklyAccuracyPercent}% верно`
            : ''
        }`
      : null

  return (
    <SectionCard index={3} title="Активность за неделю" icon={<FaChartColumn />} aside={aside}>
      <ActivityChart days={stats.weeklyActivity} />
    </SectionCard>
  )
}

function ActivityChart({ days }: { days: WeeklyActivityDay[] }) {
  const reducedMotion = useReducedMotion()
  const max = Math.max(1, ...days.map((d) => d.solved))

  return (
    <div className="grid grid-cols-7 gap-2 sm:gap-3 h-40 pt-5">
      {days.map((day, idx) => {
        const percent = day.solved > 0 ? Math.max(10, Math.round((day.solved / max) * 100)) : 0
        const isPeak = day.isPeak ?? (day.solved > 0 && day.solved === max)

        return (
          <div key={day.day} className="flex flex-col items-center gap-2 h-full min-w-0">
            <div className="w-full max-w-10 flex-1 flex items-end">
              {percent > 0 ? (
                <motion.div
                  className={cn(
                    'relative w-full rounded-t-lg rounded-b-sm origin-bottom',
                    isPeak
                      ? 'bg-linear-to-t from-quiz-title-start to-quiz-title-end'
                      : day.isToday
                        ? 'bg-accent'
                        : 'bg-fg-subtle/35',
                  )}
                  style={{ height: `${percent}%` }}
                  initial={reducedMotion ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={
                    reducedMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 220, damping: 24, delay: 0.25 + idx * 0.04 }
                  }
                >
                  <span className="absolute -top-5 inset-x-0 text-center text-[11px] font-semibold tabular-nums text-fg-muted">
                    {day.solved}
                  </span>
                </motion.div>
              ) : (
                <div className="h-1 w-full rounded-full bg-bg-subtle" />
              )}
            </div>
            <span
              className={cn(
                'text-[11px] leading-none',
                day.isToday
                  ? 'font-semibold text-fg px-1.5 py-1 -my-1 rounded-md bg-bg-subtle'
                  : 'font-medium text-fg-muted',
              )}
            >
              {day.day}
            </span>
          </div>
        )
      })}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*                                  Subjects                                  */
/* -------------------------------------------------------------------------- */

const SUBJECT_BAR: Record<SubjectProgressItem['accent'], string> = {
  gradient: 'bg-linear-to-r from-quiz-title-start to-quiz-title-end',
  blue: 'bg-quiz-title-end',
  cyan: 'bg-brand-cyan',
}

function SubjectsCard({ subjects }: { subjects: SubjectProgressItem[] }) {
  return (
    <SectionCard index={4} title="Предметы" icon={<FaBookOpen />}>
      {subjects.length > 0 ? (
        <div className="flex flex-col gap-4">
          {subjects.map((subject, idx) => (
            <div key={subject.slug} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-medium text-fg truncate">{subject.name}</span>
                <span className="font-title text-sm font-semibold text-fg tabular-nums shrink-0">
                  {subject.accuracyPercent}%
                </span>
              </div>
              <ProgressBar
                percent={subject.accuracyPercent}
                className={SUBJECT_BAR[subject.accent]}
                delay={idx * 0.08}
              />
              <span className="text-xs text-fg-muted tabular-nums">
                {subject.gamesPlayed} {pluralize(subject.gamesPlayed, ['игра', 'игры', 'игр'])} · ~
                {subject.avgTimeSec} с на ответ
              </span>
            </div>
          ))}
        </div>
      ) : (
        <InlineEmpty>Статистика по предметам появится после первых игр.</InlineEmpty>
      )}
    </SectionCard>
  )
}

/* -------------------------------------------------------------------------- */
/*                                 KIM focus                                  */
/* -------------------------------------------------------------------------- */

const STATUS_META: Record<
  CategoryFocusStatus,
  { label: string; badge: string; bar: string; order: number }
> = {
  weak: {
    label: 'слабо',
    badge: 'bg-status-danger-bg text-status-danger',
    bar: 'bg-status-danger',
    order: 0,
  },
  practice: {
    label: 'повторить',
    badge: 'bg-status-warning-bg text-status-warning',
    bar: 'bg-status-warning',
    order: 1,
  },
  ok: {
    label: 'норма',
    badge: 'bg-bg-subtle text-fg-muted',
    bar: 'bg-fg-subtle',
    order: 2,
  },
  strong: {
    label: 'отлично',
    badge: 'bg-status-success-bg text-status-success',
    bar: 'bg-status-success',
    order: 3,
  },
}

function KimFocusCard({ items }: { items: KimCategoryFocus[] }) {
  const router = useTransitionRouter()
  const sorted = [...items].sort(
    (a, b) =>
      STATUS_META[a.status].order - STATUS_META[b.status].order ||
      a.accuracyPercent - b.accuracyPercent,
  )
  const needsWork = sorted.filter((i) => i.status === 'weak' || i.status === 'practice').length

  return (
    <SectionCard
      index={4}
      title="Фокус по КИМ"
      icon={<FaCrosshairs />}
      aside={
        needsWork > 0
          ? `${needsWork} ${pluralize(needsWork, ['номер', 'номера', 'номеров'])} подтянуть`
          : null
      }
    >
      {sorted.length > 0 ? (
        <>
          <ul className="flex flex-col divide-y divide-border/70 -my-1">
            {sorted.map((item, idx) => {
              const meta = STATUS_META[item.status]
              return (
                <li key={`${item.number}-${item.name}`} className="flex items-center gap-3 py-2.5">
                  <span className="font-code text-xs font-semibold w-9 py-1 text-center rounded-md bg-bg-ascend border border-border text-fg shrink-0 tabular-nums">
                    №{item.number}
                  </span>
                  <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm text-fg truncate">{item.name}</span>
                      <span className="text-xs font-semibold text-fg tabular-nums shrink-0">
                        {item.accuracyPercent}%
                      </span>
                    </div>
                    <ProgressBar percent={item.accuracyPercent} className={meta.bar} delay={idx * 0.05} />
                  </div>
                  <span
                    className={cn(
                      'w-18 text-center py-0.5 rounded-full text-[11px] font-semibold shrink-0',
                      meta.badge,
                    )}
                  >
                    {meta.label}
                  </span>
                </li>
              )
            })}
          </ul>

          {needsWork > 0 && (
            <Button
              onPress={() => router.push('/')}
              className="mt-auto w-full h-11 gap-2 rounded-xl text-sm font-semibold bg-accent text-accent-foreground hover:bg-accent-hover"
            >
              Потренировать слабые номера
              <FaArrowRight className="size-3 shrink-0" />
            </Button>
          )}
        </>
      ) : (
        <InlineEmpty>Здесь появятся номера КИМ, которые стоит подтянуть.</InlineEmpty>
      )}
    </SectionCard>
  )
}

/* -------------------------------------------------------------------------- */
/*                                Recent games                                */
/* -------------------------------------------------------------------------- */

function placeClass(place: number) {
  switch (place) {
    case 1:
      return 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30'
    case 2:
      return 'bg-slate-400/20 text-slate-600 dark:text-slate-300 border-slate-400/30'
    case 3:
      return 'bg-orange-500/20 text-orange-600 dark:text-orange-400 border-orange-500/30'
    default:
      return 'bg-bg-ascend text-fg-muted border-border'
  }
}

function RecentGamesCard({ games, index }: { games: RecentGameItem[]; index: number }) {
  return (
    <SectionCard index={index} title="Последние игры" icon={<FaClockRotateLeft />}>
      {games.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border/70 -my-1">
          {games.map((game) => (
            <li key={game.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={cn(
                    'size-9 rounded-xl border flex items-center justify-center font-code text-xs font-bold shrink-0 tabular-nums',
                    placeClass(game.place),
                  )}
                >
                  #{game.place}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-semibold text-fg truncate">{game.subjectName}</span>
                    <span className="font-code text-[11px] px-1.5 py-0.5 rounded bg-bg-ascend border border-border text-fg-muted shrink-0">
                      {game.code}
                    </span>
                  </div>
                  <p className="text-xs text-fg-muted truncate">
                    {game.correctCount}/{game.totalQuestions} верно · {game.accuracyPercent}% ·{' '}
                    {game.playedAtLabel}
                  </p>
                </div>
              </div>
              <span className="flex items-baseline gap-1 shrink-0">
                <span className="font-title text-base font-semibold text-fg tabular-nums">
                  {formatNumber(game.score)}
                </span>
                <span className="text-xs text-fg-muted">
                  {pluralize(game.score, ['очко', 'очка', 'очков'])}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <InlineEmpty>Пока нет сыгранных матчей.</InlineEmpty>
      )}
    </SectionCard>
  )
}
