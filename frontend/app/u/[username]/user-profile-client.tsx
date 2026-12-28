'use client'

import { Button } from '@heroui/react'
import { useTransitionRouter } from 'next-transition-router'
import { useState } from 'react'
import { FaCheck, FaShareNodes, FaUser } from 'react-icons/fa6'
import { ProfileBody } from '../../components/profile/profile-body'
import { getFullName, ProfileHero } from '../../components/profile/profile-hero'
import type { ProfileStatsScaffold, UserProfile } from '../../lib/users'

interface UserProfileClientProps {
  profile: UserProfile
  stats: ProfileStatsScaffold
  isOwnProfile?: boolean
}

export default function UserProfileClient({
  profile,
  stats,
  isOwnProfile = false,
}: UserProfileClientProps) {
  const router = useTransitionRouter()
  const [copied, setCopied] = useState(false)

  async function handleShare() {
    const url = window.location.href
    // Native share sheet on mobile, clipboard everywhere else.
    if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: `${getFullName(profile)} — ЕГЭ Викторина`, url })
        return
      } catch (error) {
        if ((error as DOMException)?.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-4 sm:gap-6 font-sans">
      <div className="flex flex-col relative">
        <ProfileHero
          profile={profile}
          actions={
            isOwnProfile ? (
              <Button
                aria-label="Перейти в мой профиль"
                onPress={() => router.push('/me')}
                className="gap-2 size-10 p-0 md:w-auto md:px-4 rounded-2xl text-sm font-semibold bg-bg-raised border border-border text-fg hover:bg-bg-subtle"
              >
                <FaUser className="size-3.5 shrink-0" />
                <span className="truncate max-md:hidden">Мой профиль</span>
              </Button>
            ) : (
              <Button
                aria-label="Поделиться профилем"
                onPress={handleShare}
                className="gap-2 size-10 p-0 md:w-auto md:px-4 rounded-2xl text-sm font-semibold bg-bg-raised border border-border text-fg hover:bg-bg-subtle"
              >
                {copied ? (
                  <FaCheck className="size-3.5 shrink-0 text-status-success" />
                ) : (
                  <FaShareNodes className="size-3.5 shrink-0" />
                )}
                <span className="truncate max-md:hidden">
                  {copied ? 'Скопировано' : 'Поделиться'}
                </span>
              </Button>
            )
          }
        />
        <ProfileBody profile={profile} stats={stats} variant="public" />
      </div>
    </main>
  )
}
