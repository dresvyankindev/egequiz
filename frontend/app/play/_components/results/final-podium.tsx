'use client';

import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { FaCrown } from 'react-icons/fa6';
import { AnimatedPoints } from '@/app/components/animated-points';
import { UserAvatar } from '@/app/components/user-avatar';
import type { LeaderboardEntry } from '@/app/lib/socket';

export interface FinalPodiumProps {
  podium: LeaderboardEntry[];
  totalRounds: number;
  myUserId: number | null;
}

export const FinalPodium: React.FC<FinalPodiumProps> = ({
  podium,
  totalRounds,
  myUserId,
}) => {
  const podiumSlots = useMemo(() => {
    const first = podium[0];
    const second = podium[1];
    const third = podium[2];
    const slots: Array<{ entry: LeaderboardEntry; rank: 1 | 2 | 3 }> = [];
    if (second) slots.push({ entry: second, rank: 2 });
    if (first) slots.push({ entry: first, rank: 1 });
    if (third) slots.push({ entry: third, rank: 3 });
    return slots;
  }, [podium]);

  if (podiumSlots.length === 0) return null;

  return (
    <div className="w-full max-w-2xl flex items-end justify-center gap-2 sm:gap-4 pt-6">
      {podiumSlots.map(({ entry, rank }) => {
        const isFirst = rank === 1;
        const isMe = entry.userId === myUserId;
        const displayName = entry.firstName || entry.username;

        const pedestalHeight = rank === 1 ? 164 : rank === 2 ? 132 : 108;
        const riseDelay = rank === 3 ? 0.12 : rank === 2 ? 0.32 : 0.56;
        const pointsDelay = riseDelay + 0.3;

        const theme =
          rank === 1
            ? {
                medal:
                  'bg-amber-400 text-neutral-950 ring-2 ring-amber-200/80',
                avatarRing: 'ring-2 ring-amber-400/80',
                pedestal:
                  'bg-linear-to-b from-amber-400/35 via-amber-500/20 to-bg-ascend/65 border border-amber-400/40',
                topCap: 'bg-amber-300/60',
              }
            : rank === 2
              ? {
                  medal:
                    'bg-slate-200 text-neutral-900 ring-2 ring-white/80',
                  avatarRing: 'ring-2 ring-slate-300/75',
                  pedestal:
                    'bg-linear-to-b from-slate-200/35 via-slate-300/18 to-bg-ascend/65 border border-fg/15',
                  topCap: 'bg-slate-200/55',
                }
              : {
                  medal:
                    'bg-orange-400 text-neutral-950 ring-2 ring-orange-200/80',
                  avatarRing: 'ring-2 ring-orange-400/75',
                  pedestal:
                    'bg-linear-to-b from-orange-400/30 via-orange-500/15 to-bg-ascend/65 border border-orange-400/35',
                  topCap: 'bg-orange-300/50',
                };

        return (
          <motion.div
            key={entry.userId}
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.5,
              delay: riseDelay,
              ease: [0.22, 1, 0.36, 1],
            }}
            className={`flex flex-col items-center min-w-0 ${
              isFirst
                ? 'flex-[1.2] max-w-[232px]'
                : 'flex-1 max-w-[192px]'
            }`}
          >
            <div className="relative flex flex-col items-center mb-3">
              {isFirst && (
                <FaCrown className="size-6 text-amber-400 drop-shadow-sm mb-1" />
              )}
              <div className="relative">
                <UserAvatar
                  avatarUrl={entry.avatarUrl}
                  firstName={entry.firstName}
                  lastName={entry.lastName}
                  username={entry.username}
                  alt={displayName}
                  className={`bg-bg-ascend/90 backdrop-blur-md shadow-md ${
                    isFirst ? 'size-16 sm:size-20' : 'size-12 sm:size-15'
                  } ${theme.avatarRing}`}
                  fallbackClassName={`font-bold ${
                    isFirst ? 'text-xl sm:text-2xl' : 'text-sm sm:text-lg'
                  }`}
                />
                <span
                  className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 size-6 rounded-full text-xs font-code font-bold flex items-center justify-center shadow-sm ${theme.medal}`}
                >
                  {rank}
                </span>
              </div>
            </div>

            <div
              style={{ minHeight: pedestalHeight }}
              className={`w-full rounded-t-2xl rounded-b-xl backdrop-blur-2xl backdrop-saturate-150 shadow-sm flex flex-col items-center justify-start relative overflow-hidden ${theme.pedestal} ${
                isMe ? 'ring-1 ring-fg/25' : ''
              }`}
            >
              <div className={`w-full h-2 shrink-0 ${theme.topCap}`} />

              <div className="w-full px-2 sm:px-3 pt-3 pb-3 flex flex-col items-center text-center gap-1.5 min-w-0">
                <span
                  className={`w-full font-semibold text-fg truncate ${
                    isFirst ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'
                  }`}
                >
                  {displayName}
                  {isMe ? ' (Вы)' : ''}
                </span>

                <span
                  className={`inline-flex items-center font-title font-bold ${
                    isFirst ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'
                  }`}
                >
                  <AnimatedPoints
                    value={entry.score}
                    prefix=""
                    delay={pointsDelay}
                    duration={0.8}
                  />
                </span>

                <span className="text-[11px] font-code text-fg/75 tabular-nums">
                  {entry.correctCount}/{totalRounds} верно
                </span>
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
};
