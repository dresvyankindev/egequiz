'use client'

import { Button, Modal, Switch } from '@heroui/react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  useRef,
  useState,
  type ChangeEvent,
  type FC,
  type FormEvent,
  type ReactNode,
} from 'react'
import { FaLock, FaTrash, FaUser } from 'react-icons/fa'
import { FaShieldHalved } from 'react-icons/fa6'
import { FiLogOut } from 'react-icons/fi'
import { IoCheckmark } from 'react-icons/io5'
import { AuthField } from '../auth/form-fields'
import { authErrorMessage } from '../auth/request'
import {
  validateFirstName,
  validateLastName,
  validatePassword,
} from '../auth/validation'
import type { UserProfile } from '../lib/users'
import { getInitials } from '../lib/utils/getInitials'

type TabKey = 'profile' | 'security'
type GradeChoice = 9 | 10 | 11 | null

interface Feedback {
  tone: 'success' | 'error'
  text: string
}

interface OptionsModalProps {
  profile: UserProfile
  onProfileUpdated: (next: UserProfile) => void
  onLogout: () => void | Promise<void>
  loggingOut?: boolean
  children?: ReactNode
}

const GRADE_OPTIONS: Array<{ value: GradeChoice; label: string }> = [
  { value: null, label: 'Не указан' },
  { value: 9, label: '9 класс' },
  { value: 10, label: '10 класс' },
  { value: 11, label: '11 класс' },
]

const AVATAR_MAX_BYTES = 5 * 1024 * 1024
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const ABOUT_MAX_LENGTH = 200

function getApiUrl() {
  return (
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.API_URL ||
    'http://localhost:3001'
  ).replace(/\/$/, '')
}

const OptionsModal: FC<OptionsModalProps> = ({
  profile,
  onProfileUpdated,
  onLogout,
  loggingOut = false,
  children,
}) => {
  const reduceMotion = useReducedMotion()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [tab, setTab] = useState<TabKey>('profile')

  const [firstName, setFirstName] = useState(profile.firstName ?? '')
  const [lastName, setLastName] = useState(profile.lastName ?? '')
  const [grade, setGrade] = useState<GradeChoice>(
    profile.grade === 9 || profile.grade === 10 || profile.grade === 11
      ? profile.grade
      : null,
  )
  const [about, setAbout] = useState(profile.about ?? '')
  const [isPrivate, setIsPrivate] = useState(profile.isPrivate)
  const [profileTouched, setProfileTouched] = useState(false)
  const [profilePending, setProfilePending] = useState(false)

  const [avatarPending, setAvatarPending] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [passwordTouched, setPasswordTouched] = useState(false)
  const [passwordPending, setPasswordPending] = useState(false)

  const [feedback, setFeedback] = useState<Feedback | null>(null)

  function syncFromProfile() {
    setFirstName(profile.firstName ?? '')
    setLastName(profile.lastName ?? '')
    setGrade(
      profile.grade === 9 || profile.grade === 10 || profile.grade === 11
        ? profile.grade
        : null,
    )
    setAbout(profile.about ?? '')
    setIsPrivate(profile.isPrivate)
    setCurrentPassword('')
    setNewPassword('')
    setProfileTouched(false)
    setPasswordTouched(false)
    setFeedback(null)
  }

  const firstNameError = firstName.trim()
    ? validateFirstName(firstName)
    : undefined
  const lastNameError = lastName.trim()
    ? validateLastName(lastName)
    : undefined

  const aboutError =
    about.trim().length > ABOUT_MAX_LENGTH
      ? `Максимум ${ABOUT_MAX_LENGTH} символов.`
      : undefined

  const profileDirty =
    firstName.trim() !== (profile.firstName ?? '').trim() ||
    lastName.trim() !== (profile.lastName ?? '').trim() ||
    grade !== (profile.grade ?? null) ||
    about.trim() !== (profile.about ?? '').trim() ||
    isPrivate !== profile.isPrivate

  const currentPasswordError = validatePassword(currentPassword)
  const newPasswordError =
    validatePassword(newPassword, true) ??
    (currentPassword && newPassword === currentPassword
      ? 'Новый пароль совпадает с текущим.'
      : undefined)

  async function handleAvatarSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || avatarPending) return

    setFeedback(null)
    if (!AVATAR_TYPES.includes(file.type)) {
      setFeedback({
        tone: 'error',
        text: 'Поддерживаются только JPEG, PNG и WebP.',
      })
      return
    }
    if (file.size > AVATAR_MAX_BYTES) {
      setFeedback({
        tone: 'error',
        text: 'Изображение должно быть не больше 5 МБ.',
      })
      return
    }

    setAvatarPending(true)
    try {
      const formData = new FormData()
      formData.append('avatar', file)
      const response = await fetch(`${getApiUrl()}/users/me/avatar`, {
        method: 'PUT',
        credentials: 'include',
        body: formData,
      })
      if (!response.ok) {
        setFeedback({ tone: 'error', text: await authErrorMessage(response) })
        return
      }
      const updated = (await response.json()) as UserProfile
      onProfileUpdated(updated)
      setFeedback({ tone: 'success', text: 'Аватарка обновлена.' })
    } catch {
      setFeedback({
        tone: 'error',
        text: 'Не удалось загрузить фото. Проверьте подключение.',
      })
    } finally {
      setAvatarPending(false)
    }
  }

  async function handleAvatarRemove() {
    if (avatarPending || !profile.avatarUrl) return
    setFeedback(null)
    setAvatarPending(true)
    try {
      const response = await fetch(`${getApiUrl()}/users/me/avatar`, {
        method: 'DELETE',
        credentials: 'include',
      })
      if (!response.ok) {
        setFeedback({ tone: 'error', text: await authErrorMessage(response) })
        return
      }
      const updated = (await response.json()) as UserProfile
      onProfileUpdated(updated)
      setFeedback({ tone: 'success', text: 'Аватарка удалена.' })
    } catch {
      setFeedback({
        tone: 'error',
        text: 'Не удалось удалить фото. Попробуйте позже.',
      })
    } finally {
      setAvatarPending(false)
    }
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (profilePending) return
    setProfileTouched(true)
    setFeedback(null)

    if (firstNameError || lastNameError || aboutError) return

    const payload: Record<string, unknown> = {}
    if (firstName.trim() && firstName.trim() !== (profile.firstName ?? '').trim()) {
      payload.firstName = firstName.trim()
    }
    if (lastName.trim() && lastName.trim() !== (profile.lastName ?? '').trim()) {
      payload.lastName = lastName.trim()
    }
    if (grade !== null && grade !== (profile.grade ?? null)) {
      payload.grade = grade
    }
    if (about.trim() !== (profile.about ?? '').trim()) {
      payload.about = about.trim() || null
    }
    if (isPrivate !== profile.isPrivate) {
      payload.isPrivate = isPrivate
    }

    if (Object.keys(payload).length === 0) {
      setFeedback({ tone: 'error', text: 'Заполните хотя бы одно поле.' })
      return
    }

    setProfilePending(true)
    try {
      const response = await fetch(`${getApiUrl()}/users/me`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setFeedback({ tone: 'error', text: await authErrorMessage(response) })
        return
      }
      const updated = (await response.json()) as UserProfile
      onProfileUpdated(updated)
      setFirstName(updated.firstName ?? '')
      setLastName(updated.lastName ?? '')
      setGrade(
        updated.grade === 9 || updated.grade === 10 || updated.grade === 11
          ? updated.grade
          : null,
      )
      setAbout(updated.about ?? '')
      setIsPrivate(updated.isPrivate)
      setFeedback({ tone: 'success', text: 'Профиль сохранён.' })
    } catch {
      setFeedback({
        tone: 'error',
        text: 'Не удалось связаться с сервером. Попробуйте ещё раз.',
      })
    } finally {
      setProfilePending(false)
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (passwordPending) return
    setPasswordTouched(true)
    setFeedback(null)

    if (currentPasswordError || newPasswordError) return

    setPasswordPending(true)
    try {
      const response = await fetch(`${getApiUrl()}/auth/password`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      if (!response.ok) {
        setFeedback({ tone: 'error', text: await authErrorMessage(response) })
        return
      }
      setCurrentPassword('')
      setNewPassword('')
      setPasswordTouched(false)
      setFeedback({
        tone: 'success',
        text: 'Пароль обновлён. Остальные сессии завершены.',
      })
    } catch {
      setFeedback({
        tone: 'error',
        text: 'Не удалось связаться с сервером. Попробуйте ещё раз.',
      })
    } finally {
      setPasswordPending(false)
    }
  }

  const initials = getInitials(profile.firstName, profile.lastName, profile.username)

  return (
    <Modal onOpenChange={(open) => { if (open) syncFromProfile() }}>
      {children}
      <Modal.Backdrop variant="blur">
        <Modal.Container size="md" placement="center" scroll="inside">
          <Modal.Dialog className="rounded-3xl bg-bg-ascend border border-border p-0 shadow-xl overflow-hidden font-sans">
            <Modal.CloseTrigger className="top-4 right-4 text-fg-muted hover:text-fg hover:bg-bg-raised rounded-xl" />

            <Modal.Header className="px-5 sm:px-6 pt-5 pb-4 border-b border-border flex flex-row items-center gap-3.5">
              <div className="min-w-0 pr-8">
                <Modal.Heading className="font-title text-base sm:text-lg font-semibold text-fg leading-snug">
                  @{profile.username}
                </Modal.Heading>
              </div>
            </Modal.Header>

            <Modal.Body className="px-5 sm:px-6 py-5 flex flex-col gap-4">
              <div
                role="tablist"
                aria-label="Разделы настроек"
                className="grid grid-cols-2 gap-1 rounded-2xl bg-bg-raised p-1 border border-border/70"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'profile'}
                  onClick={() => {
                    setTab('profile')
                    setFeedback(null)
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl py-2 px-3 text-sm font-medium transition-all cursor-pointer ${tab === 'profile'
                    ? 'bg-bg-ascend text-fg shadow-xs border border-border/80'
                    : 'text-fg-muted hover:text-fg border border-transparent'
                    }`}
                >
                  <FaUser className="size-3.5" />
                  Профиль
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'security'}
                  onClick={() => {
                    setTab('security')
                    setFeedback(null)
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl py-2 px-3 text-sm font-medium transition-all cursor-pointer ${tab === 'security'
                    ? 'bg-bg-ascend text-fg shadow-xs border border-border/80'
                    : 'text-fg-muted hover:text-fg border border-transparent'
                    }`}
                >
                  <FaShieldHalved className="size-3.5" />
                  Безопасность
                </button>
              </div>

              <AnimatePresence initial={false}>
                {feedback && (
                  <motion.div
                    initial={reduceMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: reduceMotion ? 0 : 0.18 }}
                    role="status"
                    className={`rounded-2xl px-3.5 py-2.5 text-sm font-medium ${feedback.tone === 'success'
                      ? 'bg-status-success-bg text-status-success'
                      : 'bg-status-danger-bg text-status-danger'
                      }`}
                  >
                    {feedback.text}
                  </motion.div>
                )}
              </AnimatePresence>

              {tab === 'profile' ? (
                <div className="flex flex-col gap-4">
                  <div className="rounded-2xl bg-bg-raised/60 border border-border p-3.5 sm:p-4 flex items-center gap-4">

                    <div className="size-16 rounded-[18px] bg-bg-ascend overflow-hidden flex items-center justify-center">
                      {profile.avatarUrl ? (
                        <img
                          src={profile.avatarUrl}
                          alt="Аватар"
                          className="size-full object-cover"
                        />
                      ) : (
                        <span className="font-title text-lg font-semibold text-fg select-none">
                          {initials}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleAvatarSelect}
                          className="hidden"
                        />
                        <Button
                          type="button"
                          isDisabled={avatarPending}
                          onPress={() => fileInputRef.current?.click()}
                          className="h-max py-1.5 px-3 rounded-xl text-xs sm:text-sm font-semibold bg-bg-ascend border border-border text-fg hover:bg-bg-subtle gap-1.5"
                        >
                          {avatarPending
                            ? 'Загрузка…'
                            : profile.avatarUrl
                              ? 'Сменить фото'
                              : 'Загрузить фото'}
                        </Button>
                        {profile.avatarUrl && (
                          <Button
                            type="button"
                            isDisabled={avatarPending}
                            onPress={handleAvatarRemove}
                            className="h-max py-1.5 px-2.5 rounded-xl text-xs sm:text-sm font-medium bg-status-danger-bg border border-status-danger/20 text-status-danger hover:bg-status-danger-bg-hover hover:border-status-danger/35 gap-1.5"
                          >
                            <FaTrash className="size-3" />
                            Удалить
                          </Button>
                        )}
                      </div>
                      <span className="text-xs text-fg-subtle">
                        JPEG, PNG или WebP, до 5 МБ
                      </span>
                    </div>
                  </div>

                  <form
                    onSubmit={handleProfileSubmit}
                    noValidate
                    className="flex flex-col gap-3.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <AuthField
                        id="options-firstName"
                        label="Имя"
                        placeholder="Имя"
                        icon={<FaUser />}
                        value={firstName}
                        onChange={(e) => {
                          setFirstName(e.target.value)
                          setFeedback(null)
                        }}
                        error={profileTouched ? firstNameError : undefined}
                        autoComplete="given-name"
                        disabled={profilePending}
                      />
                      <AuthField
                        id="options-lastName"
                        label="Фамилия"
                        placeholder="Фамилия"
                        icon={<FaUser />}
                        value={lastName}
                        onChange={(e) => {
                          setLastName(e.target.value)
                          setFeedback(null)
                        }}
                        error={profileTouched ? lastNameError : undefined}
                        autoComplete="family-name"
                        disabled={profilePending}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-sm text-fg-muted">Класс</span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {GRADE_OPTIONS.map((option) => {
                          const active = grade === option.value
                          return (
                            <button
                              key={String(option.value)}
                              type="button"
                              disabled={profilePending}
                              onClick={() => {
                                setGrade(option.value)
                                setFeedback(null)
                              }}
                              className={`rounded-xl py-2 px-2.5 text-xs sm:text-sm font-semibold border transition-all cursor-pointer ${active
                                ? 'bg-linear-30 from-quiz-title-start to-quiz-title-end text-gray-50 border-transparent shadow-sm'
                                : 'bg-bg-raised/70 text-fg-muted border-border hover:bg-bg-subtle hover:text-fg'
                                }`}
                            >
                              {option.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="options-about" className="text-sm text-fg-muted">
                          О себе
                        </label>
                        <span
                          className={`text-xs tabular-nums ${about.length > ABOUT_MAX_LENGTH
                            ? 'text-status-danger'
                            : 'text-fg-subtle'
                            }`}
                        >
                          {about.length}/{ABOUT_MAX_LENGTH}
                        </span>
                      </div>
                      <textarea
                        id="options-about"
                        rows={3}
                        maxLength={ABOUT_MAX_LENGTH}
                        value={about}
                        disabled={profilePending}
                        onChange={(e) => {
                          setAbout(e.target.value)
                          setFeedback(null)
                        }}
                        placeholder="Расскажите немного о себе или какие предметы сдаёте"
                        className={`w-full resize-none rounded-2xl bg-bg-raised/70 border px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-subtle outline-none transition-colors focus:border-accent ${profileTouched && aboutError
                          ? 'border-status-danger'
                          : 'border-border'
                          }`}
                      />
                      {profileTouched && aboutError && (
                        <span className="text-xs text-status-danger">{aboutError}</span>
                      )}
                    </div>

                    <div className="rounded-2xl bg-bg-raised/60 border border-border px-3.5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex items-start gap-2.5">
                        <FaLock className="size-3.5 text-fg-muted mt-1 shrink-0" />
                        <div className="min-w-0">
                          <span className="block text-sm font-medium text-fg">
                            Приватный профиль
                          </span>
                          <span className="block text-xs text-fg-muted">
                            Скрывает статистику профиля от других игроков
                          </span>
                        </div>
                      </div>
                      <Switch
                        isSelected={isPrivate}
                        isDisabled={profilePending}
                        aria-label="Приватный профиль"
                        onChange={(selected) => {
                          setIsPrivate(selected)
                          setFeedback(null)
                        }}
                      >
                        <Switch.Control>
                          <Switch.Thumb />
                        </Switch.Control>
                      </Switch>
                    </div>

                    <Button
                      type="submit"
                      isDisabled={profilePending || !profileDirty}
                      className="mt-1 w-full h-max py-2.5 rounded-2xl text-sm font-semibold bg-accent text-accent-foreground hover:bg-accent-hover gap-2"
                    >
                      <IoCheckmark className="size-4" />
                      {profilePending ? 'Сохраняем…' : 'Сохранить изменения'}
                    </Button>
                  </form>
                </div>
              ) : (
                <form
                  onSubmit={handlePasswordSubmit}
                  noValidate
                  className="flex flex-col gap-3.5"
                >
                  <AuthField
                    id="options-currentPassword"
                    label="Текущий пароль"
                    placeholder="Введите текущий пароль"
                    icon={<FaLock />}
                    type="password"
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value)
                      setFeedback(null)
                    }}
                    error={passwordTouched ? currentPasswordError : undefined}
                    autoComplete="current-password"
                    disabled={passwordPending}
                  />
                  <AuthField
                    id="options-newPassword"
                    label="Новый пароль"
                    placeholder="Минимум 8 символов"
                    icon={<FaLock />}
                    type="password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value)
                      setFeedback(null)
                    }}
                    error={passwordTouched ? newPasswordError : undefined}
                    autoComplete="new-password"
                    disabled={passwordPending}
                  />

                  <Button
                    type="submit"
                    isDisabled={passwordPending}
                    className="mt-1 w-full h-max py-2.5 rounded-2xl text-sm font-semibold bg-accent text-accent-foreground hover:bg-accent-hover gap-2"
                  >
                    <IoCheckmark className="size-4" />
                    {passwordPending ? 'Обновляем…' : 'Обновить пароль'}
                  </Button>
                </form>
              )}
            </Modal.Body>

            <Modal.Footer className="mt-0 px-4 py-5 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
              <Button
                type="button"
                slot="close"
                isDisabled={loggingOut}
                className="w-full h-11 rounded-xl text-sm font-medium bg-bg-raised border border-border text-fg hover:bg-bg-subtle"
              >
                Закрыть
              </Button>
              <Button
                type="button"
                isDisabled={loggingOut}
                onPress={onLogout}
                className="w-full h-11 rounded-xl text-sm font-medium gap-2 bg-status-danger-bg border border-status-danger/20 text-status-danger hover:bg-status-danger-bg-hover hover:border-status-danger/35"
              >
                <FiLogOut className="size-4" />
                <span>{loggingOut ? 'Выходим…' : 'Выйти из аккаунта'}</span>
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}

export default OptionsModal
