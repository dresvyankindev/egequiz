'use client'

import { useEffect, useRef } from 'react'
import type QRCodeStyling from 'qr-code-styling'
import type { Options } from 'qr-code-styling'
import { cn } from '../lib/utils/cn'

interface QrCodeProps {
  data: string
  size?: number
  className?: string
  options?: Partial<Options>
}

export function QrCode({
  data,
  size = 240,
  className,
  options,
}: QrCodeProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const qrRef = useRef<QRCodeStyling | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    if (!data) {
      container.innerHTML = ''
      qrRef.current = null
      return
    }

    let cancelled = false

    const qrOptions: Partial<Options> = {
      type: 'svg',
      width: size,
      height: size,
      data,
      margin: 0,
      backgroundOptions: { color: 'transparent' },
      dotsOptions: {
        type: 'rounded',
        color: 'currentColor',
      },
      cornersSquareOptions: { type: 'extra-rounded', color: 'currentColor' },
      cornersDotOptions: { type: 'dot', color: 'currentColor' },
      ...options,
    }

    if (qrRef.current) {
      qrRef.current.update(qrOptions)
      return
    }

    import('qr-code-styling').then(({ default: QRCodeStylingClass }) => {
      if (cancelled || !containerRef.current) return

      container.innerHTML = ''
      const qr = new QRCodeStylingClass(qrOptions)
      qrRef.current = qr
      qr.append(container)
    })

    return () => {
      cancelled = true
    }
  }, [data, size, options])

  useEffect(() => {
    const container = containerRef.current
    return () => {
      if (container) {
        container.innerHTML = ''
      }
      qrRef.current = null
    }
  }, [])

  return (
    <div
      ref={containerRef}
      style={{ width: size, height: size }}
      className={cn(
        'text-fg [&>svg]:block [&>svg]:size-full',
        className,
      )}
    />
  )
}
