'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useTransitionRouter } from 'next-transition-router'
import {
  Button,
  Description,
  Dropdown,
  Label,
  Modal,
  ScrollShadow,
  Slider,
  Switch,
} from '@heroui/react'
import {
  FaCheck,
  FaCrown,
  FaLink,
  FaPlay,
  FaUser,
} from 'react-icons/fa'
import {
  FaRightFromBracket,
  FaSliders,
  FaXmark,
} from 'react-icons/fa6'
import type { AuthMeUser } from '../lib/games'
import type {
  GameDifficulty,
  RoomState,
  UpdateGameSettingsPayload,
} from '../lib/socket'
import {
  type CategoryItem,
  type SubjectItem,
  getSubjectCategories,
  getSubjects,
} from '../lib/subjects'
import { getInitials } from '../lib/utils/getInitials'
import { motion } from 'framer-motion'

const QUESTION_COUNTS = [5, 10, 15, 20, 25, 30] as const

type DifficultyFilter = 'ANY' | GameDifficulty

const DIFFICULTY_OPTIONS: { value: DifficultyFilter; label: string }[] = [
  { value: 'ANY', label: 'Любая' },
  { value: 'EASY', label: 'Лёгкая' },
  { value: 'AVERAGE', label: 'Средняя' },
  { value: 'HARD', label: 'Сложная' },
]

const DIFFICULTY_LABELS: Record<DifficultyFilter, string> = {
  ANY: 'Любая',
  EASY: 'Лёгкая',
  AVERAGE: 'Средняя',
  HARD: 'Сложная',
  EXTREME: 'Очень сложная',
}

interface LobbyClientProps {
  room: RoomState
  me: AuthMeUser | null
  isHost: boolean
  isConnected: boolean
  isLeaving: boolean
  isStarting: boolean
  error: string | null
  onLeave: () => void
  onStartGame: () => void
  onUpdateSettings: (patch: UpdateGameSettingsPayload) => void
  onKickPlayer: (userId: number) => void
}

const LobbyClient: React.FC<LobbyClientProps> = ({
  room,
  me,
  isHost,
  isConnected,
  isStarting,
  error,
  onStartGame,
  onUpdateSettings,
  onKickPlayer,
}) => {
  const router = useTransitionRouter()

  const [subjects, setSubjects] = useState<SubjectItem[]>([])
  const [subjectsLoaded, setSubjectsLoaded] = useState(false)
  const [categoriesBySlug, setCategoriesBySlug] = useState<
    Record<string, CategoryItem[]>
  >({})
  const [loadingSlugs, setLoadingSlugs] = useState<Record<string, boolean>>({})
  const mountedRef = useRef(true)
  const requestedSlugsRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const [maxPlayersDraft, setMaxPlayersDraft] = useState<number | null>(null)
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<number[]>(() =>
    room.subjects.map((s) => s.id),
  )
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>(() =>
    room.categories.map((c) => c.id),
  )

  const [isSubjectsModalOpen, setIsSubjectsModalOpen] = useState(false)
  const [copiedCode, setCopiedCode] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)

  const displayedMaxPlayers = maxPlayersDraft ?? room.maxPlayers
  const currentDifficulty: DifficultyFilter = room.difficulty ?? 'ANY'

  useEffect(() => {
    if (isSubjectsModalOpen) return
    setSelectedSubjectIds(room.subjects.map((s) => s.id))
    setSelectedCategoryIds(room.categories.map((c) => c.id))
  }, [room.subjects, room.categories, isSubjectsModalOpen])

  useEffect(() => {
    let cancelled = false
    getSubjects().then((data) => {
      if (!cancelled) {
        setSubjects(data)
        setSubjectsLoaded(true)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  const selectedSubjects = useMemo(() => {
    const map = new Map<number, { id: number; slug: string; name: string }>()
    for (const s of room.subjects) map.set(s.id, s)
    for (const s of subjects) map.set(s.id, s)
    return selectedSubjectIds
      .map((id) => map.get(id))
      .filter((s): s is { id: number; slug: string; name: string } => Boolean(s))
  }, [room.subjects, subjects, selectedSubjectIds])

  useEffect(() => {
    const toFetch = selectedSubjects.filter(
      (s) => !requestedSlugsRef.current.has(s.slug),
    )
    if (toFetch.length === 0) return

    for (const s of toFetch) {
      requestedSlugsRef.current.add(s.slug)
    }

    setLoadingSlugs((prev) => {
      const next = { ...prev }
      for (const s of toFetch) next[s.slug] = true
      return next
    })

    for (const s of toFetch) {
      getSubjectCategories(s.slug)
        .then((list) => {
          if (!mountedRef.current) return
          const sorted = [...list].sort((a, b) => a.number - b.number)
          setCategoriesBySlug((prev) => ({
            ...prev,
            [s.slug]: sorted,
          }))
        })
        .catch(() => {
          requestedSlugsRef.current.delete(s.slug)
        })
        .finally(() => {
          if (!mountedRef.current) return
          setLoadingSlugs((prev) => {
            if (!prev[s.slug]) return prev
            const next = { ...prev }
            delete next[s.slug]
            return next
          })
        })
    }
  }, [selectedSubjects])

  function toggleSubject(subject: { id: number; slug: string }) {
    const exists = selectedSubjectIds.includes(subject.id)
    if (exists) {
      const catIdsOfSubject = new Set([
        ...(categoriesBySlug[subject.slug] ?? []).map((c) => c.id),
        ...room.categories
          .filter((c) => c.subjectId === subject.id)
          .map((c) => c.id),
      ])
      setSelectedSubjectIds((prev) => prev.filter((id) => id !== subject.id))
      if (catIdsOfSubject.size > 0) {
        setSelectedCategoryIds((prev) =>
          prev.filter((id) => !catIdsOfSubject.has(id)),
        )
      }
    } else {
      setSelectedSubjectIds((prev) => [...prev, subject.id])
    }
  }

  function toggleCategory(categoryId: number) {
    setSelectedCategoryIds((prev) =>
      prev.includes(categoryId)
        ? prev.filter((id) => id !== categoryId)
        : [...prev, categoryId],
    )
  }

  function clearSubjectCategories(subjectId: number, slug: string) {
    const catIds = new Set([
      ...(categoriesBySlug[slug] ?? []).map((c) => c.id),
      ...room.categories
        .filter((c) => c.subjectId === subjectId)
        .map((c) => c.id),
    ])
    setSelectedCategoryIds((prev) => prev.filter((id) => !catIds.has(id)))
  }

  function removeSubjectImmediately(subject: { id: number; slug: string }) {
    const nextSubjectIds = room.subjects
      .map((s) => s.id)
      .filter((id) => id !== subject.id)
    const nextCategoryIds = room.categories
      .filter((c) => c.subjectId !== subject.id)
      .map((c) => c.id)

    setSelectedSubjectIds(nextSubjectIds)
    setSelectedCategoryIds(nextCategoryIds)
    onUpdateSettings({
      subjectIds: nextSubjectIds,
      categoryIds: nextCategoryIds,
    })
  }

  function applySubjectsModal() {
    onUpdateSettings({
      subjectIds: selectedSubjectIds,
      categoryIds: selectedCategoryIds,
    })
    setIsSubjectsModalOpen(false)
  }

  function resetSubjects() {
    setSelectedSubjectIds([])
    setSelectedCategoryIds([])
  }

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(room.code)
      setCopiedCode(true)
      setTimeout(() => setCopiedCode(false), 1800)
    } catch {
    }
  }

  async function handleCopyLink() {
    try {
      const url = `${window.location.origin}/play/${room.code}`
      await navigator.clipboard.writeText(url)
      setCopiedLink(true)
      setTimeout(() => setCopiedLink(false), 1800)
    } catch {
    }
  }

  const minPlayersLimit = Math.max(2, room.players.length)
  const hostPlayer = room.players.find((p) => p.isHost)
  const hostDisplayName =
    hostPlayer?.firstName || hostPlayer?.username || 'хост'

  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)')
    const update = () => setIsMobile(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  return (
    <div className="min-h-screen relative">
      <div className="mx-auto grid w-full max-w-6xl min-h-screen grid-cols-1 lg:grid-cols-2 items-center gap-8 lg:gap-12 px-4 sm:px-6 pt-24 pb-10">
        <div className="order-2 lg:order-1 flex flex-col justify-center w-full">
          <motion.div
            className="bg-bg-ascend/65 backdrop-blur-2xl border border-fg/10 px-5 sm:px-6 py-5 rounded-3xl h-max mx-auto w-full max-w-xl shadow-sm"
            variants={{
              initial: {
                opacity: 0,
                filter: 'blur(2px)',
              },
              animate: {
                opacity: 1,
                y: 0,
                filter: 'blur(0px)',
                transition: {
                  ease: 'easeInOut',
                  duration: 0.5,
                },
              },
              exit: {
                opacity: 0,
                x: isMobile ? -120 : 0,
                y: isMobile ? 0 : 120,
                filter: 'blur(2px)',
                transition: {
                  ease: 'easeIn',
                  duration: 0.15,
                  delay: 0,
                },
              },
            }}
          >
            <div className="flex justify-center items-center gap-2.5 mb-5">
              <FaSliders className="text-fg" />
              <span className="text-xl font-medium">
                {isHost ? 'Настройки игры' : 'Параметры игры'}
              </span>
            </div>

            {isHost ? (
              <div className="flex flex-col gap-5">
                <Slider
                  className="w-full"
                  value={Math.max(displayedMaxPlayers, minPlayersLimit)}
                  onChange={(value) =>
                    setMaxPlayersDraft(Array.isArray(value) ? value[0] : value)
                  }
                  onChangeEnd={(value) => {
                    const next = Array.isArray(value) ? value[0] : value
                    setMaxPlayersDraft(null)
                    if (next !== room.maxPlayers) {
                      onUpdateSettings({ maxPlayers: next })
                    }
                  }}
                  minValue={minPlayersLimit}
                  maxValue={35}
                >
                  <Label>Количество игроков</Label>
                  <Slider.Output />
                  <Slider.Track className="bg-bg-ascend/50">
                    <Slider.Fill />
                    <Slider.Thumb />
                  </Slider.Track>
                </Slider>

                <div className="flex flex-col gap-1.5">
                  <Label>Количество вопросов</Label>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {QUESTION_COUNTS.map((n) => (
                      <Button
                        key={n}
                        data-selected={n === room.questionsCount}
                        className="w-full min-w-0 px-0 bg-bg-ascend/50 border-none rounded-xl transition-all duration-200 ease-out data-[selected=true]:scale-105 data-[selected=true]:bg-linear-30 from-quiz-title-start to-quiz-title-end data-[selected=true]:text-neutral-100"
                        variant="outline"
                        onPress={() => onUpdateSettings({ questionsCount: n })}
                      >
                        {n}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label>Сложность</Label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {DIFFICULTY_OPTIONS.map((opt) => (
                      <Button
                        key={opt.value}
                        data-selected={currentDifficulty === opt.value}
                        className="w-full min-w-0 px-2 bg-bg-ascend/50 border-none rounded-xl text-sm transition-all duration-200 ease-out data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"
                        variant="outline"
                        onPress={() =>
                          onUpdateSettings({
                            difficulty: opt.value === 'ANY' ? null : opt.value,
                          })
                        }
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>

                <Switch
                  id="allow-retry"
                  name="allowRetry"
                  isSelected={room.allowRetry}
                  onChange={(val) => onUpdateSettings({ allowRetry: val })}
                  className="[--switch-control-bg:color-mix(in_oklab,var(--bg-ascend)_50%,transparent)]"
                >
                  <Switch.Content>
                    <Switch.Control>
                      <Switch.Thumb />
                    </Switch.Control>
                    Повторный ответ
                  </Switch.Content>
                  <Description className="text-fg-muted">
                    Игрок сразу узнает, что ответ неправильный, и может его поменять
                  </Description>
                </Switch>

                <Switch
                  id="chat-enabled"
                  name="chatEnabled"
                  isSelected={room.enableChat}
                  onChange={(val) => onUpdateSettings({ enableChat: val })}
                  className="[--switch-control-bg:color-mix(in_oklab,var(--bg-ascend)_50%,transparent)]"
                >
                  <Switch.Content>
                    <Switch.Control>
                      <Switch.Thumb />
                    </Switch.Control>
                    Чат в комнате
                  </Switch.Content>
                  <Description className="text-fg-muted">
                    Разрешить игрокам пользоваться чатом
                  </Description>
                </Switch>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label>Предметы</Label>
                    <Button
                      className="rounded-xl bg-bg-ascend/50 border-none h-max py-1.5 px-3 text-sm"
                      variant="outline"
                      onPress={() => setIsSubjectsModalOpen(true)}
                    >
                      Настроить
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {room.subjects.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setIsSubjectsModalOpen(true)}
                        className="text-xs sm:text-sm text-fg-muted bg-bg-ascend/45 hover:bg-bg-ascend/65 transition-colors px-3 py-1.5 rounded-xl cursor-pointer"
                      >
                        Все предметы · случайные задания
                      </button>
                    ) : (
                      room.subjects.map((s) => {
                        const pickedNums = room.categories
                          .filter((c) => c.subjectId === s.id)
                          .sort((a, b) => a.number - b.number)
                          .map((c) => `№${c.number}`)

                        return (
                          <div
                            key={s.id}
                            className="inline-flex items-center gap-1.5 py-1.5 ps-3 pe-2 rounded-xl bg-bg-ascend/55 text-sm text-fg"
                          >
                            <span>{s.name}</span>
                            {pickedNums.length > 0 && (
                              <span className="text-xs text-fg-muted font-code">
                                ({pickedNums.length <= 3
                                  ? pickedNums.join(', ')
                                  : `${pickedNums.length} тем`})
                              </span>
                            )}
                            <button
                              type="button"
                              aria-label={`Убрать ${s.name}`}
                              onClick={() => removeSubjectImmediately(s)}
                              className="p-1 rounded-lg text-fg-muted hover:text-fg hover:bg-bg-ascend/60 transition-colors cursor-pointer"
                            >
                              <FaXmark className="size-3.5" />
                            </button>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>

                <div className="pt-2">
                  <Button
                    isDisabled={room.players.length < 2 || isStarting}
                    onPress={onStartGame}
                    className="w-full h-max py-3 rounded-xl text-base font-medium gap-2.5 bg-accent text-accent-foreground hover:bg-accent-hover"
                  >
                    <FaPlay className="text-xs" />
                    <span>{isStarting ? 'Запуск…' : 'Начать игру'}</span>
                  </Button>
                  {room.players.length < 2 && (
                    <p className="text-center text-xs text-fg-muted mt-2">
                      Для старта нужно минимум 2 игрока
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs text-fg-muted">Предметы</span>
                  <div className="flex flex-wrap gap-2">
                    {room.subjects.length === 0 ? (
                      <span className="text-sm bg-bg-ascend/50 px-3 py-1.5 rounded-xl">
                        Все предметы
                      </span>
                    ) : (
                      room.subjects.map((s) => {
                        const pickedNums = room.categories
                          .filter((c) => c.subjectId === s.id)
                          .sort((a, b) => a.number - b.number)
                          .map((c) => `№${c.number}`)

                        return (
                          <span
                            key={s.id}
                            className="inline-flex items-center gap-1.5 text-sm bg-linear-30 from-quiz-title-start to-quiz-title-end text-neutral-100 px-3 py-1.5 rounded-xl"
                          >
                            <span>{s.name}</span>
                            {pickedNums.length > 0 && (
                              <span className="text-xs text-neutral-100/80 font-code">
                                ({pickedNums.length <= 3
                                  ? pickedNums.join(', ')
                                  : `${pickedNums.length} тем`})
                              </span>
                            )}
                          </span>
                        )
                      })
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="bg-bg-ascend/50 rounded-2xl px-3.5 py-2.5">
                    <div className="text-xs text-fg-muted">Вопросов</div>
                    <div className="text-lg font-code font-semibold">
                      {room.questionsCount}
                    </div>
                  </div>
                  <div className="bg-bg-ascend/50 rounded-2xl px-3.5 py-2.5">
                    <div className="text-xs text-fg-muted">Лимит игроков</div>
                    <div className="text-lg font-code font-semibold">
                      до {room.maxPlayers}
                    </div>
                  </div>
                  <div className="bg-bg-ascend/50 rounded-2xl px-3.5 py-2.5">
                    <div className="text-xs text-fg-muted">Повторный ответ</div>
                    <div className="text-sm font-medium mt-0.5">
                      {room.allowRetry ? 'Включён' : 'Выключен'}
                    </div>
                  </div>
                  <div className="bg-bg-ascend/50 rounded-2xl px-3.5 py-2.5">
                    <div className="text-xs text-fg-muted">Чат</div>
                    <div className="text-sm font-medium mt-0.5">
                      {room.enableChat ? 'Включён' : 'Выключен'}
                    </div>
                  </div>
                  <div className="col-span-2 bg-bg-ascend/50 rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-xs text-fg-muted">Сложность</span>
                    <span className="text-sm font-medium">
                      {DIFFICULTY_LABELS[currentDifficulty]}
                    </span>
                  </div>
                </div>

                <div className="bg-bg-ascend/50 rounded-2xl px-4 py-3 text-sm text-fg-muted text-center">
                  Ожидаем, пока <span className="text-fg font-medium">{hostDisplayName}</span> запустит игру…
                </div>
              </div>
            )}

            {error && (
              <p className="mt-3 text-center text-xs text-status-danger">
                {error}
              </p>
            )}
          </motion.div>
        </div>

        <motion.div
          className="order-1 lg:order-2 flex flex-col items-center justify-center w-full"
          variants={{
            initial: {
              opacity: 0,
              filter: 'blur(2px)',
            },
            animate: {
              opacity: 1,
              y: 0,
              filter: 'blur(0px)',
              transition: {
                ease: 'easeInOut',
                duration: 0.5,
                delay: 0.25,
              },
            },
            exit: {
              opacity: 0,
              x: isMobile ? 120 : 0,
              y: isMobile ? 0 : 120,
              filter: 'blur(4px)',
              transition: {
                ease: 'easeIn',
                duration: 0.15,
                delay: 0.15,
              },
            },
          }}
        >
          <button
            type="button"
            onClick={handleCopyCode}
            className="flex flex-col w-max mx-auto items-center cursor-pointer group"
          >
            <span className="text-sm text-fg/80 drop-shadow-xs transition-opacity">
              {copiedCode ? 'Код скопирован ✓' : 'Нажмите, чтобы скопировать'}
            </span>
            <span className="text-5xl sm:text-6xl font-title tracking-wider drop-shadow-xs group-hover:scale-[1.03] transition-transform">
              {room.code}
            </span>
            <span className="text-lg text-fg/90 drop-shadow-xs">
              код комнаты
            </span>
          </button>

          <div className="flex justify-center mt-3">
            <Button
              onPress={handleCopyLink}
              className="rounded-full bg-bg-ascend/90 text-fg border border-border hover:bg-bg-ascend gap-2 px-5 shadow-xs"
            >
              {copiedLink ? <FaCheck className="text-status-success" /> : <FaLink />}
              <span>{copiedLink ? 'Ссылка скопирована' : 'Скопировать ссылку'}</span>
            </Button>
          </div>

          <div className="w-full max-w-xl mt-6 flex flex-col items-center">
            <div className="flex items-center gap-2 text-sm text-fg/85 mb-2.5">
              <span>Участники</span>
              <span className="font-code font-semibold px-2.5 py-0.5 rounded-full bg-bg-ascend/55 backdrop-blur-md text-xs">
                {room.players.length} из {isHost ? displayedMaxPlayers : room.maxPlayers}
              </span>
              {!isConnected && (
                <span className="text-xs text-status-warning bg-status-warning-bg px-2 py-0.5 rounded-full">
                  Переподключение…
                </span>
              )}
            </div>

            <ScrollShadow className="max-h-56 w-full py-1 px-1">
              <div className="flex justify-center gap-2 flex-wrap w-full">
                {room.players.map((p) => {
                  const isMe = p.userId === me?.id
                  const displayName = p.firstName || p.username

                  return (
                    <Dropdown key={p.userId}>
                      <Dropdown.Trigger
                        className={`p-1.5 pe-3.5 h-max flex items-center transition-all duration-150 ease-in-out text-fg font-normal text-sm gap-2 rounded-full backdrop-blur-md ${isMe
                          ? 'bg-bg-ascend/80 ring-1 ring-fg/25'
                          : 'bg-bg-ascend/55 hover:bg-bg-ascend/75'
                          }`}
                      >
                        <span className="size-6 relative overflow-hidden rounded-full bg-bg-raised flex items-center justify-center shrink-0">
                          {p.avatarUrl ? (
                            <img
                              src={p.avatarUrl}
                              alt={displayName}
                              width={24}
                              height={24}
                              className="size-6 object-cover rounded-full"
                            />
                          ) : (
                            <span className="font-title text-xs font-semibold text-fg select-none">
                              {getInitials(p.firstName, p.lastName, p.username)}
                            </span>
                          )}
                        </span>
                        <span className="max-w-32 truncate">
                          {displayName}
                          {isMe ? ' (Вы)' : ''}
                        </span>
                        {p.isHost && (
                          <FaCrown
                            className="size-3.5 text-amber-400 shrink-0"
                            title="Хост комнаты"
                          />
                        )}
                      </Dropdown.Trigger>
                      <Dropdown.Popover
                        placement="bottom"
                        className="bg-bg-ascend/90 backdrop-blur-2xl border border-border rounded-2xl"
                      >
                        <Dropdown.Menu
                          onAction={(key) => {
                            if (key === 'profile') {
                              router.push(`/u/${p.username}`)
                            } else if (key === 'kick') {
                              onKickPlayer(p.userId)
                            }
                          }}
                        >
                          <Dropdown.Item
                            id="profile"
                            textValue="Профиль"
                            className="hover:bg-fg-muted/15 rounded-lg"
                          >
                            <FaUser />
                            <Label>Профиль</Label>
                          </Dropdown.Item>
                          {isHost && !isMe && (
                            <Dropdown.Item
                              id="kick"
                              textValue="Выгнать"
                              variant="danger"
                              className="text-danger hover:bg-danger/20 rounded-lg"
                            >
                              <FaRightFromBracket />
                              <Label>Выгнать</Label>
                            </Dropdown.Item>
                          )}
                        </Dropdown.Menu>
                      </Dropdown.Popover>
                    </Dropdown>
                  )
                })}
              </div>
            </ScrollShadow>
          </div>
        </motion.div>
      </div>

      <Modal
        isOpen={isSubjectsModalOpen}
        onOpenChange={setIsSubjectsModalOpen}
      >
        <Modal.Backdrop>
          <Modal.Container placement="center">
            <Modal.Dialog className="bg-bg-ascend border border-border rounded-3xl max-w-2xl w-full p-0 overflow-hidden">
              <Modal.CloseTrigger />
              <Modal.Header className="px-6 pt-5 pb-3 border-b border-border flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-fg">
                    Предметы и задания КИМ
                  </h3>
                  <p className="text-xs text-fg-muted mt-0.5">
                    Если ничего не выбирать, в игру попадут задания по всем предметам
                  </p>
                </div>
              </Modal.Header>

              <Modal.Body className="px-6 py-4">
                <ScrollShadow className="max-h-[58vh] pr-1">
                  <div className="flex flex-col gap-5">
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-fg">
                          Предметы
                        </span>
                        {selectedSubjectIds.length > 0 && (
                          <button
                            type="button"
                            onClick={resetSubjects}
                            className="text-xs text-fg-muted hover:text-fg transition-colors cursor-pointer"
                          >
                            Сбросить все
                          </button>
                        )}
                      </div>

                      {!subjectsLoaded ? (
                        <p className="text-sm text-fg-muted py-2">
                          Загружаем предметы…
                        </p>
                      ) : subjects.length === 0 ? (
                        <p className="text-sm text-fg-muted py-2">
                          Предметы пока не добавлены в базу данных.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {subjects.map((subject) => {
                            const selected = selectedSubjectIds.includes(
                              subject.id,
                            )
                            return (
                              <Button
                                key={subject.id}
                                data-selected={selected}
                                variant="outline"
                                onPress={() => toggleSubject(subject)}
                                className={`rounded-xl text-sm h-max py-1.5 px-3.5 border transition-all ${selected
                                  ? 'border-transparent bg-linear-30 from-quiz-title-start to-quiz-title-end text-neutral-100'
                                  : 'bg-bg-raised border-border text-fg hover:bg-bg-subtle'
                                  }`}
                              >
                                {subject.name}
                              </Button>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    {selectedSubjects.length > 0 && (
                      <div className="flex flex-col gap-4 pt-3 border-t border-border">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-fg">
                            Номера заданий КИМ
                          </span>
                          <span className="text-xs text-fg-muted">
                            Пусто = все номера предмета
                          </span>
                        </div>

                        {selectedSubjects.map((s) => {
                          const cats = categoriesBySlug[s.slug] ?? []
                          const isLoading = Boolean(loadingSlugs[s.slug])
                          const hasPicked = cats.some((c) =>
                            selectedCategoryIds.includes(c.id),
                          )

                          return (
                            <div key={s.id} className="flex flex-col gap-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-fg-muted">
                                  {s.name}
                                </span>
                                {hasPicked && (
                                  <button
                                    type="button"
                                    onClick={() => clearSubjectCategories(s.id, s.slug)}
                                    className="text-xs text-fg-muted hover:text-fg cursor-pointer"
                                  >
                                    Все номера
                                  </button>
                                )}
                              </div>

                              {isLoading ? (
                                <span className="text-xs text-fg-subtle">
                                  Загружаем номера…
                                </span>
                              ) : cats.length === 0 ? (
                                <span className="text-xs text-fg-subtle">
                                  Номера заданий не найдены
                                </span>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {cats.map((cat) => {
                                    const picked = selectedCategoryIds.includes(
                                      cat.id,
                                    )
                                    return (
                                      <Button
                                        key={cat.id}
                                        data-selected={picked}
                                        variant="outline"
                                        aria-label={`№${cat.number} ${cat.name}`}
                                        onPress={() => toggleCategory(cat.id)}
                                        className={`min-w-11 h-8 px-2.5 rounded-lg text-xs font-code border transition-all ${picked
                                          ? 'border-transparent bg-accent text-accent-foreground hover:bg-accent-hover'
                                          : 'bg-bg-root border-border text-fg hover:bg-bg-raised'
                                          }`}
                                      >
                                        <span title={cat.name}>
                                          №{cat.number}
                                        </span>
                                      </Button>
                                    )
                                  })}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </ScrollShadow>
              </Modal.Body>

              <Modal.Footer className="px-6 py-4 border-t border-border flex items-center justify-between gap-3">
                <span className="text-xs text-fg-muted">
                  {selectedSubjects.length === 0
                    ? 'Выбраны все предметы'
                    : `Предметов: ${selectedSubjects.length}${selectedCategoryIds.length > 0
                      ? ` · Номеров КИМ: ${selectedCategoryIds.length}`
                      : ' · Все номера'
                    }`}
                </span>
                <Button
                  onPress={applySubjectsModal}
                  className="rounded-xl h-max py-2 px-5 bg-accent text-accent-foreground hover:bg-accent-hover text-sm font-medium"
                >
                  Готово
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </div>
  )
}

export default LobbyClient
