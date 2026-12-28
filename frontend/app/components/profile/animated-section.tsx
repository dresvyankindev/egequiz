'use client'

import { motion, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'

interface AnimatedSectionProps {
  index: number
  className?: string
  /** Blur-in effect. Used only by the hero card; body sections skip it for performance. */
  blur?: boolean
  children: ReactNode
}

export function AnimatedSection({
  index,
  className,
  blur = false,
  children,
}: AnimatedSectionProps) {
  const reducedMotion = useReducedMotion()

  return (
    <motion.section
      className={className}
      initial={
        reducedMotion
          ? false
          : blur
            ? { y: 18, opacity: 0, filter: 'blur(6px)' }
            : { y: 12, opacity: 0 }
      }
      animate={blur ? { y: 0, opacity: 1, filter: 'blur(0px)' } : { y: 0, opacity: 1 }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : {
              type: 'spring',
              stiffness: 280,
              damping: 28,
              delay: index * 0.05,
            }
      }
    >
      {children}
    </motion.section>
  )
}
