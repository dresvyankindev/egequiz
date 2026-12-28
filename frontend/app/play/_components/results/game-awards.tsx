'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { FaBolt, FaBullseye, FaFire } from 'react-icons/fa6';
import type { GameFinishedPayload } from '@/app/lib/socket';

const AWARD_META = {
  fastest: {
    icon: FaBolt,
    badge: 'bg-amber-400/20 text-amber-400',
  },
  accurate: {
    icon: FaBullseye,
    badge: 'bg-status-success-bg text-status-success',
  },
  persistent: {
    icon: FaFire,
    badge: 'bg-sky-400/20 text-sky-400',
  },
} as const;

export interface GameAwardsProps {
  awards: GameFinishedPayload['awards'];
}

export const GameAwards: React.FC<GameAwardsProps> = ({ awards }) => {
  if (awards.length === 0) return null;

  return (
    <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
      {awards.map((award, idx) => {
        const meta = AWARD_META[award.key];
        const Icon = meta.icon;
        return (
          <motion.div
            key={award.key}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.4,
              delay: 0.8 + idx * 0.1,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="bg-bg-ascend/65 backdrop-blur-2xl backdrop-saturate-150 border border-fg/12 rounded-2xl px-4 py-3 flex items-start gap-3 text-left shadow-xs"
          >
            <span
              className={`size-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${meta.badge}`}
            >
              <Icon className="size-4" />
            </span>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-semibold text-fg">
                  {award.title}
                </span>
                <span className="text-xs font-code font-semibold text-fg-muted">
                  · {award.value}
                </span>
              </div>
              <span className="text-sm font-medium text-fg truncate mt-0.5">
                {award.firstName || award.username}
              </span>
              <span className="text-[11px] text-fg-muted leading-snug">
                {award.description}
              </span>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
};
