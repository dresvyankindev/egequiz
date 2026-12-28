'use client'

import { type ReactNode, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button, Checkbox, Dropdown, InputOTP, Label, Link, Modal, Slider, Tooltip } from "@heroui/react";
import { useTheme } from "next-themes";
import { IoMdAdd } from "react-icons/io";
import { FaArrowRight, FaCrown, FaInfo, FaInfoCircle, FaPlay, FaTelegramPlane, FaYandex } from "react-icons/fa";
import { BiLogIn } from "react-icons/bi";
import { BsGoogle } from "react-icons/bs";
import Logo from "./components/logo";
import { AnimatedPoints } from "./components/animated-points";
import { FaArrowRightToBracket, FaBuildingUser, FaCode, FaMoon, FaPencil, FaRightFromBracket, FaSun, FaTrophy, FaUser } from "react-icons/fa6";
import { useTransitionRouter } from "next-transition-router";
import { IoEnter } from "react-icons/io5";
import { ROOM_CODE_ALPHABET, ROOM_CODE_PATTERN } from "./lib/constants";
import { createGame, joinGame, leaveGameRequest } from "./lib/games";
import { RiGameFill, RiGithubFill } from "react-icons/ri";
import { pluralize } from "./lib/utils/pluralize";
import { MdPerson, MdSchool } from "react-icons/md";
import { OverviewStats } from "./lib/stats";
import BetaTestModal from "./beta-test-modal";

const SYMBOL_COUNT = 80;
const MATH_SYMBOLS = ["1", "2", "x", "y", "z", "π", "√", "∑", "∞", "±", "×", "÷", "≥", "≠", "=", "∈"];
const LABELS = ['математике', 'информатике', 'географии', 'русскому', 'биологии', 'истории', 'обществу', 'физике'];

function createSymbols() {
  const startAngle = Math.random() * 2 * Math.PI;

  return Array.from({ length: SYMBOL_COUNT }, (_, id) => {
    const angle = startAngle + ((id + Math.random()) / SYMBOL_COUNT) * 2 * Math.PI;
    const distance = 0.45 + Math.random() * 0.55;

    return {
      id,
      value: MATH_SYMBOLS[Math.floor(Math.random() * MATH_SYMBOLS.length)],
      x: `${Math.cos(angle) * distance * 44}vw`,
      y: `${Math.sin(angle) * distance * 43}vh`,
      size: 15 + Math.random() * 13,
      opacity: 0.16 + Math.random() * 0.12,
      tilt: 6 + Math.random() * 13,
      sway: 2 + Math.random() * 3,
      delay: Math.random() * 0.22,
      flightDuration: 1.15 + Math.random() * 0.7,
      wiggleDuration: 3.4 + Math.random() * 2.4,
    };
  });
}

export function AuthButtons() {
  const router = useTransitionRouter()

  return (
    <>
      <motion.span
        className="mt-8 text-fg-muted"
        initial={{
          y: 20,
          filter: 'blur(8px)',
          opacity: 0
        }}
        animate={{
          y: 0,
          filter: 'blur(0)',
          opacity: 1
        }}
        transition={{
          type: 'spring',
          stiffness: 300,
          damping: 80,
          delay: 0.6
        }}
      >
        Зарегистрируйтесь или войдите
      </motion.span>

      <motion.div
        className="flex px-4 flex-col gap-3 w-full max-w-xl"
        initial={{
          y: 40,
          filter: 'blur(8px)',
          opacity: 0
        }}
        animate={{
          y: 0,
          filter: 'blur(0)',
          opacity: 1
        }}
        transition={{
          type: 'spring',
          stiffness: 300,
          damping: 80,
          delay: 0.6
        }}
      >
        <Button onPress={() => router.push('/auth/login')} className={'w-full mt-4 gap-3 py-3 h-max px-4 rounded-xl text-base sm:text-lg bg-accent text-accent-foreground hover:bg-accent-hover ease-in-cubic duration-150 transition-all'}>
          <BiLogIn className="size-6 shrink-0" />
          Логин
        </Button>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Button onPress={() => router.push(`${process.env.NEXT_PUBLIC_API_URL ?? ''}/auth/google`)} className={'group w-full gap-3 sm:gap-4 py-3 h-max px-4 rounded-xl text-base sm:text-lg bg-bg-ascend/80 backdrop-blur-sm border-2 border-[#4285F4] text-fg hover:bg-[#4285F4] hover:text-white ease-in-cubic duration-150 transition-all'}>
            <BsGoogle className="size-5 sm:size-6 shrink-0" />
            <div className="flex flex-col text-left">
              <span>Google</span>
              <span className="leading-4 text-xs sm:text-sm text-fg-muted group-hover:text-white/85 max-sm:hidden">Войти через Google</span>
            </div>
          </Button>
          <Button onPress={() => router.push(`${process.env.NEXT_PUBLIC_API_URL ?? ''}/auth/yandex`)} className={'group w-full gap-3 sm:gap-4 py-3 h-max px-4 rounded-xl text-base sm:text-lg bg-bg-ascend/80 backdrop-blur-sm border-2 border-[#FC3F1D] text-fg hover:bg-[#FC3F1D] hover:text-white ease-in-cubic duration-150 transition-all'}>
            <FaYandex className="size-5 sm:size-6 shrink-0" />
            <div className="flex flex-col text-left">
              <span>Яндекс</span>
              <span className="leading-4 text-xs sm:text-sm text-fg-muted group-hover:text-white/85 max-sm:hidden">Войти через Яндекс</span>
            </div>
          </Button>
        </div>
      </motion.div>
    </>
  )
}

type PendingGameAction =
  | { type: 'create'; maxPlayers: number; questions: number }
  | { type: 'join'; code: string }

export function GameForm() {
  const router = useTransitionRouter()
  const [maxPlayers, setMaxPlayers] = useState(4)
  const [questions, setQuestions] = useState(15)
  const [code, setCode] = useState('')
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [joinError, setJoinError] = useState<string | null>(null)
  const [activeCode, setActiveCode] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<PendingGameAction | null>(null)

  function closeErrorModal() {
    setErrorMessage(null)
    setActiveCode(null)
    setPendingAction(null)
  }

  async function handleCreateGame(
    targetMaxPlayers = maxPlayers,
    targetQuestions = questions,
  ) {
    if (creating) return
    setCreating(true)
    closeErrorModal()

    const result = await createGame(targetMaxPlayers, targetQuestions)
    setCreating(false)

    if (result.ok) {
      router.push('/play')
      return
    }

    if (result.status === 401) {
      router.push('/auth/login')
      return
    }

    setErrorMessage(result.message)
    setActiveCode(result.activeCode ?? null)
    if (result.activeCode) {
      setPendingAction({
        type: 'create',
        maxPlayers: targetMaxPlayers,
        questions: targetQuestions,
      })
    }
  }

  async function handleJoinGame(targetCode = code) {
    if (joining || targetCode.length < 6) return
    setJoining(true)
    setJoinError(null)
    closeErrorModal()

    const result = await joinGame(targetCode)
    setJoining(false)

    if (result.ok) {
      router.push('/play')
      return
    }

    if (result.status === 401) {
      router.push('/auth/login')
      return
    }

    if (result.activeCode) {
      setErrorMessage(result.message)
      setActiveCode(result.activeCode)
      setPendingAction({ type: 'join', code: targetCode })
      return
    }

    setJoinError(result.message)
  }

  async function handleLeaveActiveGame() {
    if (leaving) return
    const actionToContinue = pendingAction
    setLeaving(true)
    const result = await leaveGameRequest()
    setLeaving(false)

    if (result.ok) {
      closeErrorModal()
      if (actionToContinue?.type === 'create') {
        await handleCreateGame(
          actionToContinue.maxPlayers,
          actionToContinue.questions,
        )
      } else if (actionToContinue?.type === 'join') {
        await handleJoinGame(actionToContinue.code)
      }
      return
    }

    if (result.status === 401) {
      closeErrorModal()
      router.push('/auth/login')
      return
    }

    setErrorMessage(result.message)
  }

  function handleContinueActiveGame() {
    closeErrorModal()
    router.push('/play')
  }

  return (
    <>
      <Modal
        isOpen={errorMessage !== null}
        onOpenChange={(open) => {
          if (!open && !leaving) closeErrorModal()
        }}
      >
        <Modal.Backdrop variant="blur" className="px-4">
          <Modal.Container placement="center">
            <Modal.Dialog className="bg-bg-ascend border border-border p-0 rounded-3xl max-w-md w-full shadow-xl overflow-hidden">
              <Modal.CloseTrigger />

              <Modal.Header className="items-center flex flex-col gap-3 text-center px-6 pt-6 justify-center">
                <div
                  className={
                    activeCode
                      ? 'size-12 rounded-2xl bg-status-warning-bg border border-status-warning/20 text-status-warning flex items-center justify-center'
                      : 'size-12 rounded-2xl bg-status-danger-bg border border-status-danger/20 text-status-danger flex items-center justify-center'
                  }
                >
                  {activeCode ? (
                    <RiGameFill className="size-5" />
                  ) : (
                    <FaInfoCircle className="size-5" />
                  )}
                </div>
                <span className="text-xl font-semibold text-fg">
                  {activeCode ? 'Вы уже в активной игре' : 'Ошибка'}
                </span>
              </Modal.Header>

              <Modal.Body className="text-center text-sm leading-relaxed text-fg-muted mt-2 px-6 pb-6">
                {activeCode ? (
                  <div className="flex flex-col items-center gap-3">
                    <p>{errorMessage}</p>
                    <div className="inline-flex items-center gap-2 rounded-xl bg-bg-raised/80 border border-border px-3 py-1.5">
                      <span className="text-xs text-fg-muted">Комната</span>
                      <span className="font-code text-sm font-semibold tracking-widest text-fg">
                        {activeCode}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p>{errorMessage}</p>
                )}
              </Modal.Body>

              <Modal.Footer className="mt-0 px-4 py-5 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeCode ? (
                  <>
                    <Button
                      isDisabled={leaving}
                      onPress={handleContinueActiveGame}
                      className="w-full h-11 rounded-xl text-sm font-medium gap-2 bg-accent text-accent-foreground hover:bg-accent-hover"
                    >
                      <FaPlay className="size-3" />
                      <span>Продолжить</span>
                    </Button>
                    <Button
                      isDisabled={leaving}
                      onPress={handleLeaveActiveGame}
                      className="w-full h-11 rounded-xl text-sm font-medium gap-2 bg-status-danger-bg border border-status-danger/20 text-status-danger hover:bg-status-danger-bg-hover hover:border-status-danger/35"
                    >
                      <FaRightFromBracket className="size-3.5" />
                      <span>{leaving ? 'Выходим…' : 'Выйти'}</span>
                    </Button>
                  </>
                ) : (
                  <Button
                    onPress={closeErrorModal}
                    className="w-full h-11 rounded-xl sm:col-span-2 text-sm font-medium bg-accent text-accent-foreground hover:bg-accent-hover"
                  >
                    Понятно
                  </Button>
                )}
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
      <motion.span
        className="mt-8 text-fg-muted"
        initial={{
          y: 20,
          filter: 'blur(8px)',
          opacity: 0
        }}
        animate={{
          y: 0,
          filter: 'blur(0)',
          opacity: 1
        }}
        transition={{
          type: 'spring',
          stiffness: 300,
          damping: 80,
          delay: 0.6
        }}
      >
        Создайте комнату или войдите в игру по коду
      </motion.span>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-5xl w-full px-4 mt-4 relative">
        <motion.div
          className="backdrop-blur-sm bg-bg-ascend/85 shadow-sm px-5 sm:px-6 py-5 rounded-3xl border border-border relative overflow-hidden"
          initial={{
            y: 20,
            filter: 'blur(8px)',
            opacity: 0
          }}
          animate={{
            y: 0,
            filter: 'blur(0)',
            opacity: 1
          }}
          transition={{
            type: 'spring',
            stiffness: 300,
            damping: 80,
            delay: 0.6
          }}
        >
          <span aria-hidden="true" className="dots pointer-events-none z-0 inset-0 absolute text-fg/10 mask-radial-at-center mask-radial-from-0% mask-radial-to-100%" />
          <div className="relative z-10">
            <div className="flex items-center justify-center gap-2"><IoMdAdd className="text-2xl" /><h3 className="text-lg sm:text-xl font-semibold">Создайте комнату</h3></div>
            <Slider
              className="w-full mt-6"
              value={maxPlayers}
              onChange={(value) => setMaxPlayers(Array.isArray(value) ? value[0] : value)}
              minValue={2}
              maxValue={35}
            >
              <Label>Количество игроков</Label>
              <Slider.Output />
              <Slider.Track>
                <Slider.Fill />
                <Slider.Thumb />
              </Slider.Track>
            </Slider>
            <div className="flex flex-col mt-4 gap-1">
              <Label>Количество вопросов</Label>
              <div className="flex gap-2">
                {
                  [5, 10, 15, 20, 25, 30].map((n) => {
                    return (
                      <Button
                        data-selected={n == questions}
                        className={'w-full rounded-xl backdrop-blur-xl min-w-0 px-0 transition-all duration-200 ease-out data-[selected=true]:scale-115 data-[selected=true]:bg-linear-30 from-quiz-title-start to-quiz-title-end data-[selected=true]:text-neutral-100'}
                        variant="outline"
                        onPress={() => setQuestions(n)}
                        key={n}
                      >
                        {n}
                      </Button>
                    )
                  })
                }
              </div>
            </div>
            <Button
              isDisabled={creating}
              className={'mt-10 w-full text-base h-max py-2.5 bg-accent text-accent-foreground hover:bg-accent-hover rounded-xl gap-3'}
              onPress={() => void handleCreateGame()}
            >
              <FaPencil className="text-sm" />
              <span>{creating ? 'Создаём...' : 'Создать комнату'}</span>
            </Button>
          </div>
        </motion.div>
        <motion.div
          className="backdrop-blur-sm bg-bg-ascend/85 shadow-sm px-5 sm:px-6 py-5 rounded-3xl border border-border relative overflow-hidden"
          initial={{
            y: 20,
            filter: 'blur(8px)',
            opacity: 0
          }}
          animate={{
            y: 0,
            filter: 'blur(0)',
            opacity: 1
          }}
          transition={{
            type: 'spring',
            stiffness: 300,
            damping: 80,
            delay: 0.7
          }}
        >
          <span aria-hidden="true" className="dots pointer-events-none z-0 inset-0 absolute text-fg/10 mask-radial-at-center mask-radial-from-0% mask-radial-to-100%" />
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void handleJoinGame()
            }}
            className="relative z-10 flex flex-col h-full"
          >
            <div className="flex flex-col h-full">
              <div className="flex items-center justify-center gap-3">
                <FaArrowRightToBracket />
                <h3 className="text-lg sm:text-xl font-semibold">Войдите по коду</h3>
              </div>
              <InputOTP
                maxLength={6}
                className="mt-6 w-full items-center justify-center"
                value={code}
                onChange={(v) => {
                  setCode(v.toUpperCase())
                  if (joinError) setJoinError(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && code.length === 6 && !joining) {
                    e.preventDefault()
                    void handleJoinGame()
                  }
                }}
                pattern={ROOM_CODE_PATTERN}
                inputMode="text"
                pasteTransformer={(p) =>
                  p.trim().toUpperCase().replace(new RegExp(`[^${ROOM_CODE_ALPHABET}]`, 'g'), '')
                }
                onComplete={handleJoinGame}
              >
                <InputOTP.Group className="gap-1.5 sm:gap-2">
                  {
                    Array.from({ length: 6 }, (_, n) => (
                      <InputOTP.Slot
                        index={n}
                        key={n}
                        className={`h-12 w-10 sm:h-14 sm:w-12 border-2 ${joinError ? 'border-status-danger' : 'border-border'}`}
                      />
                    ))
                  }
                </InputOTP.Group>
              </InputOTP>
              {joinError ? (
                <p role="alert" className="text-center mt-2 text-xs sm:text-sm text-status-danger">
                  {joinError}
                </p>
              ) : (
                <Label className="text-center mt-2 text-muted">
                  Русские заглавные буквы
                </Label>
              )}
            </div>
            <Button
              type="submit"
              isDisabled={joining || code.length < 6}
              className={'w-full text-base mt-4 h-max py-2.5 bg-bg-raised border border-border text-fg hover:bg-bg-subtle rounded-xl gap-3'}
            >
              <FaArrowRight className="text-sm" />
              <span>{joining ? 'Входим...' : 'Войти в игру'}</span>
            </Button>
          </form>
        </motion.div >
      </div >
    </>
  )
}

export default function Home({ children, overview }: { children: ReactNode, overview: OverviewStats
 }) {
  const [symbols, setSymbols] = useState<ReturnType<typeof createSymbols>>([]);
  const [mounted, setMounted] = useState(false);
  const [labelIndex, setLabelIndex] = useState(0);
  const { resolvedTheme, setTheme } = useTheme();
  const reducedMotion = useReducedMotion();
  const router = useTransitionRouter()

  const label = LABELS[labelIndex];

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setMounted(true);
      setSymbols(createSymbols());
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setLabelIndex((prev) => (prev + 1) % LABELS.length);
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  const kpiValues = [
    {
      icon: (<MdSchool />),
      value: overview.exercisesCount,
      label: `${pluralize(overview.exercisesCount, ['задание', 'задания', 'заданий'])} в банке`,
    },
    {
      icon: (<MdPerson />),
      value: overview.usersCount,
      label: pluralize(overview.usersCount, ['пользователь', 'пользователя', 'пользователей']),
    },
    {
      icon: (<RiGameFill />),
      value: overview.gamesCount,
      label: pluralize(overview.gamesCount, ['игра', 'игры', 'игр']),
    },
  ]

  return (
    <main className="flex-1 relative flex flex-col justify-between overflow-x-clip font-sans">
      <BetaTestModal />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 select-none overflow-hidden font-math">
        {symbols.map((symbol) => (
          <motion.div
            key={symbol.id}
            className="absolute top-1/2 left-1/2 -mt-3 -ml-3 grid size-6 place-items-center text-fg"
            initial={reducedMotion ? false : { x: "0vw", y: "0vh", opacity: 0, scale: 0.3 }}
            animate={{ x: symbol.x, y: symbol.y, opacity: symbol.opacity, scale: 1 }}
            transition={reducedMotion ? { duration: 0 } : {
              type: "tween",
              duration: symbol.flightDuration,
              delay: symbol.delay,
              ease: [0.2, 0.75, 0.25, 1],
            }}
          >
            <motion.span
              className="block leading-none"
              style={{ fontSize: symbol.size }}
              animate={reducedMotion ? { x: 0, y: 0, rotate: 0 } : {
                x: [0, -symbol.sway, 0, symbol.sway, 0],
                y: [0, -2, 0, 2, 0],
                rotate: [0, -symbol.tilt, 0, symbol.tilt, 0],
              }}
              transition={reducedMotion ? { duration: 0 } : {
                duration: symbol.wiggleDuration,
                delay: symbol.delay + symbol.flightDuration,
                ease: [0.504, 0.292, 0.484, 0.824],
                repeat: Infinity,
              }}
            >
              {symbol.value}
            </motion.span>
          </motion.div>
        ))}
      </div>
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 pt-20 pb-12 sm:pt-24">
        <motion.div
          className="flex flex-col items-center text-center"
          initial={{
            y: 20,
            filter: 'blur(8px)',
            opacity: 0
          }}
          animate={{
            y: 0,
            filter: 'blur(0)',
            opacity: 1
          }}
          transition={{
            type: 'spring',
            stiffness: 300,
            damping: 80
          }}
        >
          <h1 className="flex flex-wrap justify-center text-6xl max-md:text-5xl max-[26rem]:text-4xl font-black">
            ЕГЭ -
            <span className="bg-linear-30 from-quiz-title-start to-quiz-title-end bg-clip-text ps-2 sm:ps-3 text-transparent drop-shadow-quiz-title-start drop-shadow-[0_10px_50px]">
              Викторина
            </span>
          </h1>
          <h2 className="mt-2 text-3xl flex flex-wrap items-baseline justify-center gap-x-2 max-md:text-2xl max-[26rem]:text-lg font-regular text-fg-muted">
            <motion.span
              layout={!reducedMotion}
              transition={{ type: 'spring', stiffness: 400, damping: 35 }}
            >
              Подготовка к ЕГЭ по
            </motion.span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={label}
                layout={!reducedMotion}
                className="inline-block text-fg"
                initial={reducedMotion ? false : {
                  y: 12,
                  opacity: 0,
                  filter: 'blur(4px)'
                }}
                animate={{
                  y: 0,
                  opacity: 1,
                  filter: 'blur(0px)'
                }}
                exit={reducedMotion ? undefined : {
                  y: -12,
                  opacity: 0,
                  filter: 'blur(4px)'
                }}
                transition={{
                  ease: 'easeInOut',
                  duration: reducedMotion ? 0 : 0.25,
                  layout: { type: 'spring', stiffness: 400, damping: 35 }
                }}
              >
                {label}
              </motion.span>
            </AnimatePresence>
          </h2>
        </motion.div>
        <motion.div
          className="mt-7 flex flex-col items-center gap-4 w-full max-w-xl"
          initial={reducedMotion ? false : {
            y: 20,
            filter: 'blur(8px)',
            opacity: 0
          }}
          animate={{
            y: 0,
            filter: 'blur(0)',
            opacity: 1
          }}
          transition={reducedMotion ? { duration: 0 } : {
            type: 'spring',
            stiffness: 300,
            damping: 80,
            delay: 0.3
          }}
        >
          {
            overview && (
              <div className="w-full grid grid-cols-3 gap-3 sm:flex sm:w-auto sm:items-center sm:justify-center sm:gap-10">
                {kpiValues.map((v, i) => (
                  <div
                    key={v.label}
                    className="flex flex-col relative items-center text-center gap-0.5 min-w-0"
                  >
                    <span className="font-title flex items-center gap-3 text-2xl sm:text-3xl font-semibold text-fg tabular-nums leading-tight">
                      <span>
                        {v.icon}
                      </span>
                      <AnimatedPoints
                        value={v.value}
                        prefix=""
                        locale="ru-RU"
                        delay={0.45 + i * 0.1}
                        duration={1.1}
                      />
                    </span>
                    <span className="text-[11px] sm:text-xs text-fg-muted leading-tight">
                      {v.label}
                    </span>
                  </div>
                ))}
              </div>
            )
          }
        </motion.div>

        {children}
      </div>
      <footer className="relative z-10 px-4 container text-xs sm:text-sm mx-auto text-fg-muted py-4 flex justify-between items-center gap-2 max-lg:flex-col max-lg:text-center">
        <span className="flex gap-x-2 gap-y-1 relative">
          <Link href="https://dresvyankin.ru" className={'gap-1'}>
            <Logo size={16} />
            dresvyankin.ru
          </Link>
          <span aria-hidden="true">•</span>
          <Link className={'text-fg font-medium'} onPress={() => {
            router.push('/contact')
          }}>
            Связаться
          </Link>
        </span>
        <span className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          <Link href="https://github.com/dresvyankindev" className='gap-1'><RiGithubFill />Github</Link>
          <span aria-hidden="true">•</span>
          <Link onPress={() => {
            router.push('/info')
          }} className={'gap-1'}><FaInfoCircle /> Инфа</Link>
          <span aria-hidden="true">•</span>
          <Link href="https://fipi.ru">fipi.ru</Link>
          <span aria-hidden="true">•</span>
          <Link href="https://kege.ru">kege.ru</Link>
        </span>
      </footer>
    </main>
  );
}
