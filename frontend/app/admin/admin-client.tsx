'use client'

import React from 'react'
import { Button } from '@heroui/react'
import { useTransitionRouter } from 'next-transition-router'
import { FaPlus, FaShieldHalved, FaUser } from 'react-icons/fa6'
import { MdReport } from 'react-icons/md'
import type { UserProfile } from '../lib/users'
import { getInitials } from '../lib/utils/getInitials'

interface AdminClientProps {
  profile: UserProfile
  openReportsCount?: number | null
}

const AdminClient = ({ profile, openReportsCount = null }: AdminClientProps) => {
  const router = useTransitionRouter()
  const initials = getInitials(profile.firstName, profile.lastName, profile.username)
  const displayName = profile.firstName?.trim() || profile.username
  const isModerator = profile.role === 'MODERATOR'

  return (
    <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 font-sans">
      <div className="flex flex-col items-center text-center gap-3">
        <h1 className="text-2xl sm:text-4xl font-semibold flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          <span>Здравствуйте,</span>
          <span className="inline-flex items-center gap-2">
            <span className="size-9 sm:size-11 shrink-0 rounded-full overflow-hidden flex items-center justify-center bg-bg-subtle border border-border">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={displayName}
                  className="size-full object-cover"
                />
              ) : (
                <span className="font-title text-sm sm:text-lg font-semibold text-fg select-none">
                  {initials}
                </span>
              )}
            </span>
            <span className="truncate max-w-[16rem] sm:max-w-none">{displayName}!</span>
          </span>
        </h1>

        <p className="text-base sm:text-xl text-fg-muted flex flex-wrap items-center justify-center gap-2">
          <span>Сейчас</span>
          <span className="px-2 py-0.5 font-code font-semibold text-fg bg-bg-raised border border-border rounded-lg tabular-nums">
            {openReportsCount ?? '-'}
          </span>
          <span>заданий на рассмотрении.</span>
        </p>
      </div>

      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          isModerator ? 'lg:grid-cols-2' : 'lg:grid-cols-3'
        } gap-4 mt-8`}
      >
        <div className="bg-bg-ascend border border-border rounded-2xl p-5 flex flex-col gap-4 shadow-sm h-full">
          <div className="flex-1 flex flex-col gap-1.5">
            <h2 className="text-lg sm:text-xl font-semibold text-fg">
              Кастомные вопросы
            </h2>
            <p className="text-sm text-fg-muted">
              Не входят в базу заданий. Можно включить в игре, отметив кастомные.
            </p>
          </div>
          <Button
            variant="outline"
            onPress={() => router.push('/admin/exercises')}
            className="w-full py-2.5 gap-2 rounded-xl"
          >
            <FaPlus className="size-3.5 shrink-0" />
            Создать задание
          </Button>
        </div>

        <div className="bg-bg-ascend border border-border rounded-2xl p-5 flex flex-col gap-4 shadow-sm h-full">
          <div className="flex-1 flex flex-col gap-1.5">
            <h2 className="text-lg sm:text-xl font-semibold text-fg">
              Жалобы пользователей
            </h2>
            <p className="text-sm text-fg-muted">
              Задания с ошибками, на которые пользователи подали жалобу.
            </p>
          </div>
          <Button
            variant="outline"
            onPress={() => router.push('/admin/reports')}
            className="w-full py-2.5 gap-2 rounded-xl"
          >
            <MdReport className="size-4 shrink-0" />
            Рассмотр жалоб
          </Button>
        </div>

        <div className="bg-bg-ascend border border-border rounded-2xl p-5 flex flex-col gap-4 shadow-sm h-full">
          <div className="flex-1 flex flex-col gap-1.5">
            <h2 className="text-lg sm:text-xl font-semibold text-fg">
              Пользователи
            </h2>
            <p className="text-sm text-fg-muted">
              Поиск и модерация профилей пользователей.
            </p>
          </div>
          <Button
            variant="outline"
            onPress={() => router.push('/admin/users')}
            className="w-full py-2.5 gap-2 rounded-xl"
          >
            <FaUser className="size-3.5 shrink-0" />
            Модерация пользователей
          </Button>
        </div>

        {isModerator && (
          <div className="bg-bg-ascend border border-border rounded-2xl p-5 flex flex-col gap-4 shadow-sm h-full">
            <div className="flex-1 flex flex-col gap-1.5">
              <h2 className="text-lg sm:text-xl font-semibold text-fg">
                Администраторы
              </h2>
              <p className="text-sm text-fg-muted">
                Назначение и снятие роли администратора. Доступно только модераторам.
              </p>
            </div>
            <Button
              variant="outline"
              onPress={() => router.push('/admin/users?tab=admins')}
              className="w-full py-2.5 gap-2 rounded-xl"
            >
              <FaShieldHalved className="size-3.5 shrink-0" />
              Управление ролями
            </Button>
          </div>
        )}
      </div>
    </main>
  )
}

export default AdminClient
