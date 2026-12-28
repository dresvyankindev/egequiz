'use client'

import { Button } from '@heroui/react'
import { useTransitionRouter } from 'next-transition-router'
import { useState } from 'react'
import { FaGear, FaPlay } from 'react-icons/fa6'
import { ProfileBody } from '../components/profile/profile-body'
import { ProfileHero } from '../components/profile/profile-hero'
import type { ProfileStatsScaffold, UserProfile } from '../lib/users'
import OptionsModal from './options'

interface ProfileClientProps {
  profile: UserProfile
  stats: ProfileStatsScaffold
}

export default function ProfileClient({ profile: initialProfile, stats }: ProfileClientProps) {
  const router = useTransitionRouter()
  const [profile, setProfile] = useState(initialProfile)
  const [loggingOut, setLoggingOut] = useState(false)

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

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-4 sm:gap-6 font-sans">
      <div className="flex flex-col relative">
        <ProfileHero
          profile={profile}
          actions={
            <>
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
            </>
          }
        />
        <ProfileBody profile={profile} stats={stats} variant="self" />
      </div>
    </main>
  )
}
