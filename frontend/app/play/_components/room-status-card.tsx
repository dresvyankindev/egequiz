'use client';

import type { ReactNode } from 'react';
import { Spinner } from '@heroui/react';
import { motion } from 'framer-motion';
import { cn } from '@/app/lib/utils/cn';

export interface RoomLoadingCardProps {
  children: ReactNode;
}

export function RoomLoadingCard({ children }: RoomLoadingCardProps) {
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-3 p-6 text-sm text-fg-muted">
      <div className="bg-bg-ascend/70 backdrop-blur-2xl backdrop-saturate-150 border border-fg/12 rounded-3xl px-8 py-7 shadow-lg flex flex-col items-center gap-3">
        <Spinner size="lg" />
        <span className="text-fg">{children}</span>
      </div>
    </main>
  );
}

export interface RoomStatusCardProps {
  icon: ReactNode;
  iconClassName: string;
  title: string;
  description: ReactNode;
  extra?: ReactNode;
  actions: ReactNode;
  animated?: boolean;
}

export function RoomStatusCard({
  icon,
  iconClassName,
  title,
  description,
  extra,
  actions,
  animated = false,
}: RoomStatusCardProps) {
  const content = (
    <>
      <div
        className={cn(
          'size-12 rounded-2xl border flex items-center justify-center',
          iconClassName,
        )}
      >
        {icon}
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <h1 className="text-xl font-semibold text-fg">{title}</h1>
        <p className="text-sm leading-relaxed text-fg-muted">{description}</p>
        {extra}
      </div>

      {actions}
    </>
  );

  const cardClassName =
    'bg-bg-ascend/75 backdrop-blur-2xl backdrop-saturate-150 border border-fg/12 rounded-3xl p-6 sm:p-7 max-w-md w-full text-center flex flex-col items-center gap-4 shadow-xl';

  return (
    <main className="min-h-dvh flex items-center justify-center p-4 sm:p-6">
      {animated ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className={cardClassName}
        >
          {content}
        </motion.div>
      ) : (
        <div className={cardClassName}>{content}</div>
      )}
    </main>
  );
}
