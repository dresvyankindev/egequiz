'use client'

import { Button, Modal, Slider } from '@heroui/react'
import { AnimatePresence, motion } from 'framer-motion'
import { useTheme } from 'next-themes'
import { usePathname } from 'next/navigation'
import { useTransitionRouter } from 'next-transition-router'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { BiArrowBack } from 'react-icons/bi'
import { FaMoon, FaSun } from 'react-icons/fa'
import { FaArrowRightFromBracket } from 'react-icons/fa6'
import { MdPerson } from 'react-icons/md'
import { LuLogIn } from 'react-icons/lu'
import ProjectLogo from './components/ege'
import ActiveGame from './components/active-game'
import { HiSpeakerWave, HiSpeakerXMark } from 'react-icons/hi2'
import { cn } from './lib/utils/cn'
import {
  getCurrentGamePhase,
  leaveActiveGame,
  shouldConfirmActiveLeave,
  subscribeGamePhase,
} from './lib/games'

const apiUrl =
  process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || 'http://localhost:3001'

const PAGE_TITLES: Record<string, string> = {
  '/me': 'Профиль',
  '/info': 'О проекте',
}

const LeaveModal = ({
  isOpen,
  onOpenChange,
}: {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
}) => {
  const [leavingGame, setLeavingGame] = useState(false)
  const router = useTransitionRouter()

  async function handleLeaveGame() {
    if (leavingGame) return
    setLeavingGame(true)
    try {
      onOpenChange(false)
      await new Promise((resolve) => setTimeout(resolve, 120))
      const { redirected } = await leaveActiveGame()
      if (!redirected) router.replace('/')
    } finally {
      setLeavingGame(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Backdrop variant="blur" className="px-4">
        <Modal.Container placement="center">
          <Modal.Dialog className="bg-bg-ascend border border-border rounded-3xl max-w-md w-full shadow-xl p-0 overflow-hidden">
            <Modal.CloseTrigger />

            <Modal.Header className="items-center flex gap-3 text-center px-6 pt-6 justify-center">
              <div className="size-12 rounded-2xl bg-status-danger-bg border border-status-danger/20 text-status-danger flex items-center justify-center">
                <FaArrowRightFromBracket className="size-5" />
              </div>
              <span className="text-xl font-semibold text-fg">
                Покинуть комнату?
              </span>
            </Modal.Header>

            <Modal.Body className="text-center text-sm leading-relaxed text-fg-muted mt-2 px-6 pb-6">
              Вы уверены, что хотите выйти? Если игра уже начнётся, вернуться в эту комнату не получится.
            </Modal.Body>

            <Modal.Footer className="mt-0 px-4 py-5 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Button
                isDisabled={leavingGame}
                className="w-full h-11 rounded-xl text-sm font-medium bg-accent text-accent-foreground hover:bg-accent-hover"
                onPress={() => onOpenChange(false)}
              >
                Остаться
              </Button>
              <Button
                isDisabled={leavingGame}
                className="w-full h-11 rounded-xl text-sm font-medium gap-2 bg-status-danger-bg border border-status-danger/20 text-status-danger hover:bg-status-danger-bg-hover hover:border-status-danger/35"
                onPress={handleLeaveGame}
              >
                <FaArrowRightFromBracket className="size-3.5" />
                <span>{leavingGame ? 'Выходим…' : 'Выйти'}</span>
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}

const Header = () => {
  const [mounted, setMounted] = useState(false)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isLeaveModalOpened, setIsLeaveModalOpened] = useState(false)
  const [volume, setVolume] = useState(70)
  const [isMuted, setIsMuted] = useState(false)
  const [isVolumeOpen, setIsVolumeOpen] = useState(false)
  const lastVolumeRef = useRef(70)
  const volumeCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const { resolvedTheme, setTheme } = useTheme()
  const router = useTransitionRouter()
  const pathname = usePathname()

  useEffect(() => {
    return () => {
      if (volumeCloseTimerRef.current) {
        clearTimeout(volumeCloseTimerRef.current)
      }
    }
  }, [])

  function openVolumePopover() {
    if (volumeCloseTimerRef.current) {
      clearTimeout(volumeCloseTimerRef.current)
      volumeCloseTimerRef.current = null
    }
    setIsVolumeOpen(true)
  }

  function scheduleCloseVolumePopover() {
    if (volumeCloseTimerRef.current) {
      clearTimeout(volumeCloseTimerRef.current)
    }
    volumeCloseTimerRef.current = setTimeout(() => {
      setIsVolumeOpen(false)
    }, 180)
  }

  function handleToggleMute() {
    if (isMuted || volume === 0) {
      const restored = lastVolumeRef.current > 0 ? lastVolumeRef.current : 70
      setVolume(restored)
      setIsMuted(false)
    } else {
      lastVolumeRef.current = volume
      setIsMuted(true)
    }
  }

  function handleVolumeChange(value: number | number[]) {
    const next = Math.max(0, Math.min(100, Array.isArray(value) ? value[0] : value))
    if (next === 0) {
      setVolume(0)
      setIsMuted(true)
    } else {
      lastVolumeRef.current = next
      setVolume(next)
      setIsMuted(false)
    }
  }

  function handleExitGameClick() {
    if (shouldConfirmActiveLeave()) {
      setIsLeaveModalOpened(true)
    } else {
      void leaveActiveGame().then(({ redirected }) => {
        if (!redirected) router.replace('/')
      })
    }
  }

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setMounted(true)
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    if (pathname !== '/') return
    const controller = new AbortController()

    fetch(`${apiUrl.replace(/\/$/, '')}/auth/me`, {
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => setIsAuthenticated(res.ok))
      .catch(() => {
        if (!controller.signal.aborted) setIsAuthenticated(false)
      })

    return () => controller.abort()
  }, [pathname])

  const gamePhase = useSyncExternalStore(
    subscribeGamePhase,
    getCurrentGamePhase,
    () => null,
  )

  useEffect(() => {
    if (pathname !== '/play') {
      setIsLeaveModalOpened(false)
    }
  }, [pathname])

  const isAuth = pathname.startsWith('/auth')
  const isHome = pathname === '/'
  const isGame = pathname === '/play' || pathname === '/play/preview'
  const isQuestion = isGame && gamePhase === 'QUESTION'
  const isSolidPage = !isAuth && !isHome && !isGame
  const isDark = mounted && resolvedTheme === 'dark'
  const pageTitle = PAGE_TITLES[pathname]

  return (
    <>
      <AnimatePresence initial={false}>
        {!isAuth && (
          <motion.header
            key="app-header"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              'fixed top-0 inset-x-0 px-4 py-4 z-20 border-b transition-[background-color,border-color,backdrop-filter] duration-300 ease-out',
              isHome &&
              'bg-transparent backdrop-blur-none border-transparent pointer-events-none',
              isGame &&
              (isQuestion
                ? 'bg-bg-ascend/70 backdrop-blur-xl border-border delay-200 pointer-events-none'
                : 'bg-transparent backdrop-blur-none border-transparent delay-0 pointer-events-none'),
              isSolidPage &&
              'bg-bg-ascend backdrop-blur-none border-border',
            )}
          >
            <div className="mx-auto w-full container flex justify-between items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (isHome) return
                  if (isGame) {
                    handleExitGameClick()
                    return
                  }
                  router.push('/')
                }}
                className={`pointer-events-auto flex gap-2 items-center min-w-0 text-left ${isHome ? 'cursor-default' : 'cursor-pointer'}`}
              >
                <div className="relative">

                  <ProjectLogo />
                  <span className='absolute top-full leading-none font-code text-[0.6rem] text-muted inset-x-0 text-center select-none'>{'</> бета-тест'}</span>
                </div>
                <AnimatePresence mode="wait">
                  {!isHome && pageTitle && (
                    <motion.span
                      key={pageTitle}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -6 }}
                      transition={{ duration: 0.2 }}
                      className="flex items-center gap-2 min-w-0"
                    >
                      <span className="text-fg-subtle font-code">/</span>
                      <span className="text-sm sm:text-base text-fg-muted truncate">
                        {pageTitle}
                      </span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>

              <div className="pointer-events-auto flex gap-1.5 items-center shrink-0">
                {isHome ? (
                  isAuthenticated ? (
                    <Button
                      className="rounded-xl bg-bg-ascend border border-border text-fg hover:bg-bg-raised px-3 text-sm sm:text-base"
                      onPress={() => router.push('/me')}
                    >
                      <MdPerson />
                      <span className="max-[24rem]:hidden">Профиль</span>
                    </Button>
                  ) : (
                    <Button
                      className="rounded-xl bg-bg-ascend border border-border text-fg hover:bg-bg-raised px-3 text-sm sm:text-base"
                      onPress={() => router.push('/auth/login')}
                    >
                      <LuLogIn />
                      <span className="max-[24rem]:hidden">Войти</span>
                    </Button>
                  )
                ) : isGame ? (
                  <Button
                    className="rounded-xl bg-bg-raised border border-border text-fg hover:bg-bg-subtle px-3 text-sm sm:text-base"
                    onPress={handleExitGameClick}
                  >
                    <FaArrowRightFromBracket />
                    <span className="max-[24rem]:hidden">
                      Выйти
                    </span>
                  </Button>
                ) : (
                  <Button
                    className="rounded-xl bg-bg-raised border border-border text-fg hover:bg-bg-subtle px-3 text-sm sm:text-base"
                    onPress={() => router.push('/')}
                  >
                    <BiArrowBack />
                    <span className="max-[24rem]:hidden">На главную</span>
                  </Button>
                )}

                {isGame && (
                  <div
                    className="relative"
                    onMouseEnter={openVolumePopover}
                    onMouseLeave={scheduleCloseVolumePopover}
                    onFocus={openVolumePopover}
                    onBlur={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        scheduleCloseVolumePopover()
                      }
                    }}
                  >
                    <Button
                      aria-label={isMuted || volume === 0 ? 'Включить звук' : 'Выключить звук'}
                      onPress={handleToggleMute}
                      className="rounded-xl px-3 bg-bg-raised hover:bg-bg-subtle border border-border text-fg"
                    >
                      <AnimatePresence initial={false} mode="wait">
                        {isMuted || volume === 0 ? (
                          <motion.span
                            className="text-status-danger"
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            transition={{ ease: 'easeInOut', duration: 0.1 }}
                            key="off"
                          >
                            <HiSpeakerXMark />
                          </motion.span>
                        ) : (
                          <motion.span
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            transition={{ ease: 'easeInOut', duration: 0.1 }}
                            key="on"
                          >
                            <HiSpeakerWave />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </Button>

                    <AnimatePresence>
                      {isVolumeOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: -4, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -4, scale: 0.96 }}
                          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                          className="absolute top-full right-0 pt-2 z-50"
                        >
                          <div className="bg-bg-ascend/80 backdrop-blur-2xl backdrop-saturate-150 border border-fg/12 rounded-2xl shadow-lg px-3.5 py-2.5 w-44">
                            <div className="flex items-center justify-between text-xs mb-1.5">
                              <span className="text-fg-muted font-medium">Громкость</span>
                              <span className="font-code text-fg tabular-nums">
                                {isMuted || volume === 0 ? 'Выкл' : `${volume}%`}
                              </span>
                            </div>
                            <Slider
                              aria-label="Громкость"
                              minValue={0}
                              maxValue={100}
                              value={isMuted ? 0 : volume}
                              onChange={handleVolumeChange}
                              className="w-full"
                            >
                              <Slider.Track className="bg-fg/15">
                                <Slider.Fill />
                                <Slider.Thumb />
                              </Slider.Track>
                            </Slider>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                <Button
                  aria-label="Переключить тему"
                  className={`px-3 rounded-xl border border-border text-fg ${isHome
                    ? 'bg-bg-ascend hover:bg-bg-raised'
                    : 'bg-bg-raised hover:bg-bg-subtle'
                    }`}
                  onPress={() => setTheme(isDark ? 'light' : 'dark')}
                >
                  <AnimatePresence initial={false} mode="wait">
                    {isDark ? (
                      <motion.span
                        key="sun"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ ease: 'easeInOut', duration: 0.1 }}
                      >
                        <FaSun />
                      </motion.span>
                    ) : (
                      <motion.span
                        key="moon"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ ease: 'easeInOut', duration: 0.1 }}
                      >
                        <FaMoon />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </Button>
              </div>
            </div>
            {isGame && (
              <LeaveModal
                isOpen={isLeaveModalOpened}
                onOpenChange={setIsLeaveModalOpened}
              />
            )}
          </motion.header>
        )}
      </AnimatePresence>

      {isSolidPage && <div aria-hidden="true" className="h-[73px] shrink-0" />}
      <ActiveGame />
    </>
  )
}

export default Header
