import { Input } from '@heroui/react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import type { ComponentProps, ReactNode } from 'react'

export function FormError({ id, message }: { id?: string; message?: string }) {
  const reduceMotion = useReducedMotion()

  return (
    <div aria-live="polite">
      <AnimatePresence initial={false}>
        {message && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <p id={id} className="px-1 pt-1 text-sm text-danger">{message}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

type AuthFieldProps = ComponentProps<typeof Input> & {
  id: string
  label: string
  icon: ReactNode
  error?: string
}

export function AuthField({ id, label, icon, error, ...inputProps }: AuthFieldProps) {
  const errorId = `${id}-error`

  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="mb-1.5 block text-sm text-fg-muted">
        {label}
      </label>
      <div className="relative">
        <Input
          {...inputProps}
          id={id}
          name={id}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className="py-3 h-max w-full text-base ps-11 bg-bg-raised/70 border border-border backdrop-blur-xs aria-invalid:ring-1 aria-invalid:ring-danger"
        />
        <span aria-hidden="true" className="pointer-events-none absolute left-6 top-1/2 -translate-1/2 text-fg-muted w-max h-max">
          {icon}
        </span>
      </div>
      <FormError id={errorId} message={error} />
    </div>
  )
}
