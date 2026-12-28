'use client'

import { useReducedMotion } from 'framer-motion'
import { useTheme } from 'next-themes'
import dynamic from 'next/dynamic'
import type { ReactNode } from 'react'
import { FaBuildingUser, FaCrown } from 'react-icons/fa6'
import type { UserProfile } from '../../lib/users'
import { getInitials } from '../../lib/utils/getInitials'
import { AnimatedSection } from './animated-section'

const Background = dynamic(
  () => import('@paper-design/shaders-react').then((b) => b.MeshGradient),
  { ssr: false },
)

const DARK_COLORS = ['#0a0814', '#f4259c', '#2563eb', '#ff7b00']
const LIGHT_COLORS = ['#ffffff', '#e879f9', '#38bdf8', '#2dd4bf']

export function getFullName(profile: UserProfile) {
  const full = [profile.firstName?.trim(), profile.lastName?.trim()]
    .filter(Boolean)
    .join(' ')
  return full || profile.username
}

interface ProfileHeroProps {
  profile: UserProfile
  /** Buttons rendered in the top-right corner of the banner. */
  actions?: ReactNode
}

export function ProfileHero({ profile, actions }: ProfileHeroProps) {
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'
  const reducedMotion = useReducedMotion()

  const fullName = getFullName(profile)
  const initials = getInitials(
    profile.firstName,
    profile.lastName,
    profile.username,
  )

  return (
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
        <AnimatedSection
          index={0}
          blur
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
        </AnimatedSection>
      </div>

      {actions && (
        <div className="absolute right-3 top-3 sm:right-4 sm:top-4 flex items-center gap-2 sm:gap-2.5 shrink-0">
          {actions}
        </div>
      )}
    </div>
  )
}
