'use client'

import { memo, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button } from '@heroui/react'
import { FaCheck, FaLink } from 'react-icons/fa'
import { QrCode } from '@/app/components/qr-code'

const emptySubscribe = () => () => {}

interface RoomInviteProps {
  code: string
}

export const RoomInvite = memo(function RoomInvite({ code }: RoomInviteProps) {
  const [copiedCode, setCopiedCode] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)
  const codeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const linkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const origin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => '',
  )
  const joinUrl = origin
    ? new URL(`/play/${encodeURIComponent(code)}`, origin).href
    : ''

  useEffect(() => {
    return () => {
      if (codeTimerRef.current) clearTimeout(codeTimerRef.current)
      if (linkTimerRef.current) clearTimeout(linkTimerRef.current)
    }
  }, [])

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(true)
      if (codeTimerRef.current) clearTimeout(codeTimerRef.current)
      codeTimerRef.current = setTimeout(() => setCopiedCode(false), 1800)
    } catch {
    }
  }

  async function handleCopyLink() {
    try {
      const url =
        joinUrl ||
        new URL(`/play/${encodeURIComponent(code)}`, window.location.origin).href
      await navigator.clipboard.writeText(url)
      setCopiedLink(true)
      if (linkTimerRef.current) clearTimeout(linkTimerRef.current)
      linkTimerRef.current = setTimeout(() => setCopiedLink(false), 1800)
    } catch {
    }
  }

  return (
    <>
      <QrCode data={joinUrl} size={184} className="mb-4 drop-shadow-xs" />

      <button
        type="button"
        onClick={handleCopyCode}
        className="flex flex-col w-max mx-auto items-center cursor-pointer group"
      >
        <span className="text-lg text-fg/90 drop-shadow-xs">
          код комнаты
        </span>
        <span className="text-5xl sm:text-6xl font-title tracking-wider drop-shadow-xs group-hover:scale-[1.03] transition-transform">
          {code}
        </span>
        <span className="text-sm text-fg/80 drop-shadow-xs transition-opacity">
          {copiedCode ? 'Код скопирован ✓' : 'Нажмите, чтобы скопировать'}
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
    </>
  )
})
