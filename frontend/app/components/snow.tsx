'use client'

import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'framer-motion'
import { useTheme } from 'next-themes'

interface SnowProps {
  count?: number
  className?: string
  speed?: number
  opacity?: number
}

interface Snowflake {
  x: number
  y: number
  radius: number
  vx: number
  vy: number
  amplitude: number
  frequency: number
  phase: number
  alpha: number
}

function createFlake(width: number, height: number): Snowflake {
  const depth = Math.random()
  return {
    x: Math.random() * width,
    y: Math.random() * height,
    radius: 1.1 + depth * 2.4,
    vx: 22 + depth * 42,
    vy: 28 + depth * 52,
    amplitude: 6 + depth * 16,
    frequency: 1.4 + Math.random() * 1.8,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.25 + depth * 0.55,
  }
}

export default function Snow({
  count = 65,
  className = '',
  speed = 1,
  opacity = 1,
}: SnowProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reducedMotion = useReducedMotion()
  const { resolvedTheme } = useTheme()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = 0
    let height = 0
    let flakes: Snowflake[] = []
    let frameId = 0
    let lastTime = 0

    const isDark = resolvedTheme !== 'light'
    const rgb = isDark ? '255, 255, 255' : '148, 163, 184'

    function resize() {
      if (!canvas || !ctx) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      if (flakes.length === 0) {
        flakes = Array.from({ length: count }, () => createFlake(width, height))
      } else {
        for (const flake of flakes) {
          flake.x = flake.x % Math.max(1, width)
          flake.y = flake.y % Math.max(1, height)
        }
      }
    }

    function drawFrame() {
      if (!ctx) return
      ctx.clearRect(0, 0, width, height)

      for (const flake of flakes) {
        const drawY = flake.y + Math.sin(flake.phase) * flake.amplitude
        ctx.beginPath()
        ctx.arc(flake.x, drawY, flake.radius, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(${rgb}, ${(flake.alpha * opacity).toFixed(3)})`
        ctx.fill()
      }
    }

    function step(time: number) {
      if (!lastTime) lastTime = time
      const dt = Math.min((time - lastTime) / 1000, 0.05) * speed
      lastTime = time

      const pad = 32
      for (const flake of flakes) {
        flake.x += flake.vx * dt
        flake.y += flake.vy * dt
        flake.phase += flake.frequency * dt

        if (flake.x > width + pad) {
          flake.x = -pad
          flake.y = Math.random() * height
        }
        if (flake.y > height + pad) {
          flake.y = -pad
          flake.x = Math.random() * width
        }
      }

      drawFrame()
      frameId = requestAnimationFrame(step)
    }

    resize()
    drawFrame()

    if (!reducedMotion) {
      frameId = requestAnimationFrame(step)
    }

    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(frameId)
      window.removeEventListener('resize', resize)
    }
  }, [count, speed, opacity, reducedMotion, resolvedTheme])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-100 ${className}`}
    />
  )
}
