'use client'

import { Button } from '@heroui/react'
import { AnimatePresence, motion } from 'framer-motion'
import { usePathname } from 'next/navigation'
import { useTransitionRouter } from 'next-transition-router'
import { useCallback, useEffect, useState } from 'react'
import { FaPlay, FaRightFromBracket } from 'react-icons/fa6'
import {
  getActiveGame,
  leaveGameRequest,
  subscribeActiveGameChange,
} from '../lib/games'

export default function ActiveGame() {
  const pathname = usePathname()
  const router = useTransitionRouter()
  const [activeCode, setActiveCode] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)

  const isHiddenRoute =
    pathname.startsWith('/auth') || pathname.startsWith('/play')

  const refreshActiveGame = useCallback(async () => {
    if (isHiddenRoute) {
      return
    }
    const res = await getActiveGame()
    if (res.ok) {
      setActiveCode(res.data?.code ?? null)
    } else if (res.status === 401) {
      setActiveCode(null)
    }
  }, [isHiddenRoute])

  useEffect(() => {
    if (isHiddenRoute) {
      return
    }
    let cancelled = false
    getActiveGame().then((res) => {
      if (cancelled) return
      if (res.ok) {
        setActiveCode(res.data?.code ?? null)
      } else if (res.status === 401) {
        setActiveCode(null)
      }
    })
    return () => {
      cancelled = true
    }
  }, [isHiddenRoute, pathname])

  useEffect(() => {
    return subscribeActiveGameChange(() => {
      void refreshActiveGame()
    })
  }, [refreshActiveGame])

  async function handleLeave() {
    if (leaving) return
    setLeaving(true)
    try {
      const res = await leaveGameRequest()
      if (res.ok) {
        setActiveCode(null)
      } else if (res.status === 401) {
        setActiveCode(null)
      }
    } finally {
      setLeaving(false)
    }
  }

  const visible = !isHiddenRoute && activeCode !== null

  return (
    <div className="pointer-events-none fixed top-[78px] inset-x-0 px-4 z-20">
      <div className="mx-auto w-full container flex justify-end">
        <AnimatePresence>
          {visible && (
            <motion.div
              key="active-game-widget"
              initial={{ opacity: 0, y: -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto bg-bg-ascend/70 backdrop-blur-2xl backdrop-saturate-150 border border-fg/12 rounded-2xl shadow-lg px-3.5 py-2.5 flex items-center gap-3 max-w-[calc(100vw-2rem)]"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-fg-muted leading-tight whitespace-nowrap">
                  <span className="relative flex size-2 shrink-0">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-status-success opacity-70" />
                    <span className="relative inline-flex size-2 rounded-full bg-status-success" />
                  </span>
                </span>
                <span className="font-code text-sm font-semibold tracking-wider text-fg leading-tight mt-0.5 truncate">
                  {activeCode}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  isDisabled={leaving}
                  onPress={() => router.push('/play')}
                  className="rounded-xl px-3 py-1.5 h-max text-xs font-medium gap-1.5 bg-accent text-accent-foreground hover:bg-accent-hover"
                >
                  <FaPlay className="size-2.5" />
                  <span>Вернуться</span>
                </Button>
                <Button
                  isDisabled={leaving}
                  onPress={() => void handleLeave()}
                  className="rounded-xl px-2.5 py-1.5 h-max text-xs font-medium gap-1.5 bg-status-danger-bg/85 border border-status-danger/20 text-status-danger hover:bg-status-danger-bg-hover hover:border-status-danger/35"
                >
                  <FaRightFromBracket className="size-3" />
                  <span className="max-[24rem]:hidden">
                    {leaving ? 'Выходим…' : 'Выйти'}
                  </span>
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
