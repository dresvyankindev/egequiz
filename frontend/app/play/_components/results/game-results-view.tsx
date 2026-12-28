'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Button } from '@heroui/react';
import { FaHouse } from 'react-icons/fa6';
import type { GameFinishedPayload } from '@/app/lib/socket';
import { FinalPodium } from './final-podium';
import { GameAwards } from './game-awards';
import { ResultsLeaderboard } from './results-leaderboard';

export interface GameResultsViewProps {
  finished: GameFinishedPayload;
  myUserId: number | null;
  onExit: () => void;
}

export const GameResultsView: React.FC<GameResultsViewProps> = ({
  finished,
  myUserId,
  onExit,
}) => {
  return (
    <div className="min-h-dvh flex items-center justify-center max-sm:items-start px-4 sm:px-6 pt-24 pb-24">
      <div className="mx-auto w-full max-w-3xl flex flex-col items-center gap-6">
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="text-center"
        >
          <span className="text-xs sm:text-sm font-title text-fg/80 drop-shadow-xs">
            {finished.totalRounds} Раундов сыграно
          </span>
          <h1 className="text-3xl sm:text-5xl font-title font-bold tracking-wide text-fg drop-shadow-xs mt-1">
            Игра окончена
          </h1>
        </motion.div>

        <FinalPodium
          podium={finished.podium}
          totalRounds={finished.totalRounds}
          myUserId={myUserId}
        />

        <GameAwards awards={finished.awards} />

        <ResultsLeaderboard
          leaderboard={finished.leaderboard}
          totalRounds={finished.totalRounds}
          myUserId={myUserId}
        />

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35, delay: 1.0 }}
        >
          <Button
            onPress={onExit}
            className="rounded-xl px-6 py-2.5 h-max bg-accent text-accent-foreground hover:bg-accent-hover gap-2"
          >
            <FaHouse className="size-3.5" />
            <span>На главную</span>
          </Button>
        </motion.div>
      </div>
    </div>
  );
};
