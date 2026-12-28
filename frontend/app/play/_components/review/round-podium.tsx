'use client';

import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { AnimatedPoints } from '@/app/components/animated-points';
import { UserAvatar } from '@/app/components/user-avatar';

export interface CorrectRoundPlayer {
  userId: number;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  points: number;
  answerTimeMs: number | null;
  rank: number;
}

export function formatAnswerTime(ms: number | null): string | null {
  if (ms === null || !Number.isFinite(ms)) return null;
  return `${(Math.max(0, ms) / 1000).toFixed(1)} с`;
}

export interface RoundPodiumProps {
  roundIndex: number;
  correctPlayers: CorrectRoundPlayer[];
  myUserId: number | null;
}

export const RoundPodium: React.FC<RoundPodiumProps> = ({
  roundIndex,
  correctPlayers,
  myUserId,
}) => {
  const podiumOrder = useMemo(() => {
    const first = correctPlayers[0];
    const second = correctPlayers[1];
    const third = correctPlayers[2];
    const slots: CorrectRoundPlayer[] = [];
    if (second) slots.push(second);
    if (first) slots.push(first);
    if (third) slots.push(third);
    return slots;
  }, [correctPlayers]);

  const extraCorrectPlayers =
    correctPlayers.length >= 4 ? correctPlayers.slice(3) : [];

  if (podiumOrder.length === 0) {
    return (
      <div className="px-4 py-2.5 rounded-2xl bg-bg-ascend/60 backdrop-blur-2xl border border-fg/12 text-sm text-fg-muted">
        Никто не дал правильный ответ в этом раунде
      </div>
    );
  }

  return (
    <>
      <div className="w-full flex flex-row items-end sm:items-center justify-center gap-2 sm:gap-3 pt-1">
        {podiumOrder.map((player) => {
          const isFirst = player.rank === 1;
          const isMe = player.userId === myUserId;
          const displayName = player.firstName || player.username;
          const timeLabel = formatAnswerTime(player.answerTimeMs);

          const cardDelay =
            player.rank === 3 ? 0.1 : player.rank === 2 ? 0.25 : 0.4;
          const pointsDelay =
            player.rank === 3 ? 0.25 : player.rank === 2 ? 0.55 : 0.9;
          const pointsDuration =
            player.rank === 3 ? 0.65 : player.rank === 2 ? 0.7 : 0.8;

          return (
            <motion.div
              key={player.userId}
              initial={{ opacity: 0, y: 18, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                duration: 0.4,
                delay: cardDelay,
                ease: [0.22, 1, 0.36, 1],
              }}
              className={`flex flex-col sm:flex-row items-center gap-2 sm:gap-3 rounded-2xl bg-bg-ascend/65 backdrop-blur-2xl backdrop-saturate-150 border shadow-sm min-w-0 ${
                isFirst
                  ? 'flex-[1.2] max-w-[272px] px-3 py-3.5 sm:px-5 sm:py-4 border-amber-400/40'
                  : 'flex-1 max-w-[228px] px-2.5 py-2.5 sm:px-4 sm:py-3 border-fg/12'
              } ${isMe ? 'ring-1 ring-fg/25' : ''}`}
            >
              <UserAvatar
                avatarUrl={player.avatarUrl}
                firstName={player.firstName}
                lastName={player.lastName}
                username={player.username}
                alt={displayName}
                className={isFirst ? 'size-11 sm:size-12' : 'size-9 sm:size-10'}
                fallbackClassName={isFirst ? 'text-base' : 'text-xs sm:text-sm'}
              />

              <div className="flex flex-col w-full sm:w-auto min-w-0 sm:flex-1 text-center sm:text-left">
                <span
                  className={`font-medium text-fg truncate ${
                    isFirst ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'
                  }`}
                >
                  {displayName}
                  {isMe ? ' (Вы)' : ''}
                </span>
                <div className="flex items-center justify-center sm:justify-start gap-1.5 flex-wrap">
                  <span
                    className={`font-code font-bold text-status-success leading-tight ${
                      isFirst ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
                    }`}
                  >
                    <AnimatedPoints
                      key={`${roundIndex}-${player.userId}`}
                      value={player.points}
                      delay={pointsDelay}
                      duration={pointsDuration}
                    />
                  </span>
                  {timeLabel && (
                    <span className="font-code text-xs sm:text-sm text-fg-muted tabular-nums">
                      • {timeLabel}
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {extraCorrectPlayers.length > 0 && (
        <div className="flex justify-center gap-2 flex-wrap w-full">
          {extraCorrectPlayers.map((player) => {
            const isMe = player.userId === myUserId;
            const displayName = player.firstName || player.username;
            const timeLabel = formatAnswerTime(player.answerTimeMs);

            return (
              <div
                key={player.userId}
                className={`p-1.5 pe-3 h-max flex items-center gap-2 rounded-full backdrop-blur-xl border border-fg/10 text-sm text-fg ${
                  isMe ? 'bg-bg-ascend/80 ring-1 ring-fg/25' : 'bg-bg-ascend/60'
                }`}
              >
                <UserAvatar
                  avatarUrl={player.avatarUrl}
                  firstName={player.firstName}
                  lastName={player.lastName}
                  username={player.username}
                  alt={displayName}
                  sizePx={24}
                  className="size-6 relative"
                  fallbackClassName="text-xs"
                />
                <span className="max-w-32 truncate">
                  {displayName}
                  {isMe ? ' (Вы)' : ''}
                </span>
                <span className="text-xs font-code font-semibold text-status-success tabular-nums">
                  +{player.points}
                </span>
                {timeLabel && (
                  <span className="text-xs font-code text-fg-muted tabular-nums">
                    • {timeLabel}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};
