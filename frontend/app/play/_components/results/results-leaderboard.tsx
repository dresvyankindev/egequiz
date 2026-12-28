'use client';

import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { ScrollShadow } from '@heroui/react';
import { AnimatedPoints } from '@/app/components/animated-points';
import { UserAvatar } from '@/app/components/user-avatar';
import type { LeaderboardEntry } from '@/app/lib/socket';

export interface ResultsLeaderboardProps {
  leaderboard: LeaderboardEntry[];
  totalRounds: number;
  myUserId: number | null;
}

export const ResultsLeaderboard: React.FC<ResultsLeaderboardProps> = ({
  leaderboard,
  totalRounds,
  myUserId,
}) => {
  const restLeaderboard = useMemo(() => leaderboard.slice(3), [leaderboard]);
  const myEntry = leaderboard.find((e) => e.userId === myUserId);
  const showMyCard = Boolean(myEntry && myEntry.place > 3);

  return (
    <>
      {showMyCard && myEntry && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.4,
            delay: 0.35,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="w-full max-w-lg bg-bg-ascend/72 backdrop-blur-2xl backdrop-saturate-150 border border-fg/15 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="size-10 rounded-xl bg-bg-raised/85 font-code font-bold text-base text-fg flex items-center justify-center shrink-0">
              #{myEntry.place}
            </span>
            <div className="flex flex-col min-w-0">
              <span className="text-[11px] text-fg-muted leading-tight">
                Ваш результат
              </span>
              <span className="text-sm sm:text-base font-medium text-fg truncate">
                {myEntry.firstName || myEntry.username}
              </span>
              <span className="text-xs text-fg-muted font-code tabular-nums">
                Верно: {myEntry.correctCount} из {totalRounds}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end shrink-0">
            <span className="text-[11px] text-fg-muted">Очки</span>
            <span className="font-code text-xl sm:text-2xl font-bold text-fg tabular-nums">
              <AnimatedPoints
                value={myEntry.score}
                prefix=""
                delay={0.45}
                duration={0.85}
              />
            </span>
          </div>
        </motion.div>
      )}

      {restLeaderboard.length > 0 && (
        <div className="w-full max-w-lg bg-bg-ascend/60 backdrop-blur-2xl backdrop-saturate-150 border border-fg/12 rounded-3xl p-2 shadow-xs">
          <ScrollShadow className="max-h-56 px-1 py-0.5">
            <div className="flex flex-col gap-1.5">
              {restLeaderboard.map((entry) => {
                const isMe = entry.userId === myUserId;
                const displayName = entry.firstName || entry.username;

                return (
                  <div
                    key={entry.userId}
                    className={`flex items-center justify-between gap-3 px-3 py-2 rounded-2xl ${
                      isMe
                        ? 'bg-bg-ascend/85 ring-1 ring-fg/20'
                        : 'bg-bg-ascend/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 text-center text-xs font-code font-semibold text-fg-muted shrink-0 tabular-nums">
                        #{entry.place}
                      </span>
                      <UserAvatar
                        avatarUrl={entry.avatarUrl}
                        firstName={entry.firstName}
                        lastName={entry.lastName}
                        username={entry.username}
                        alt={displayName}
                        className="size-8"
                        fallbackClassName="text-xs"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="text-sm font-medium text-fg truncate">
                          {displayName}
                          {isMe ? ' (Вы)' : ''}
                        </span>
                        <span className="text-[11px] font-code text-fg-muted tabular-nums">
                          {entry.correctCount}/{totalRounds} верно
                        </span>
                      </div>
                    </div>

                    <span className="font-code text-sm font-bold text-fg shrink-0 tabular-nums">
                      {entry.score}
                    </span>
                  </div>
                );
              })}
            </div>
          </ScrollShadow>
        </div>
      )}
    </>
  );
};
