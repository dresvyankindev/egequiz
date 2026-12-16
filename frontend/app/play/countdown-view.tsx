'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { CountdownPayload } from '../lib/socket';

interface CountdownViewProps {
  countdown: CountdownPayload;
}

const CountdownView: React.FC<CountdownViewProps> = ({ countdown }) => {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(1, Math.ceil((countdown.phaseEndsAt - Date.now()) / 1000)),
  );

  useEffect(() => {
    const update = () => {
      setSecondsLeft(
        Math.max(1, Math.ceil((countdown.phaseEndsAt - Date.now()) / 1000)),
      );
    };
    update();
    const id = setInterval(update, 100);
    return () => clearInterval(id);
  }, [countdown.phaseEndsAt]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center">
      <p className="text-lg sm:text-xl font-title tracking-wide text-fg/90 drop-shadow-xs">
        Раунд {countdown.roundNumber} из {countdown.totalRounds}
      </p>

      <div className="mt-4 h-24 flex items-center justify-center overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={secondsLeft}
            initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -20, filter: 'blur(4px)' }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="text-7xl sm:text-8xl font-title font-bold text-fg tabular-nums drop-shadow-xs"
          >
            {secondsLeft}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

export default CountdownView;
