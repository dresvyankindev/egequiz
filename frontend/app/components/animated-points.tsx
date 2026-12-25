'use client';

import React, { useEffect, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';

interface AnimatedPointsProps {
  value: number;
  delay?: number;
  duration?: number;
  prefix?: string;
  locale?: string;
  className?: string;
}

export const AnimatedPoints: React.FC<AnimatedPointsProps> = ({
  value,
  delay = 0,
  duration = 0.7,
  prefix = '+',
  locale,
  className = '',
}) => {
  const reducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (reducedMotion || value <= 0) {
      setDisplay(Math.max(0, value));
      return;
    }

    setDisplay(0);

    const controls = animate(0, value, {
      duration,
      delay,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });

    return () => controls.stop();
  }, [value, delay, duration, reducedMotion]);

  const formatted = locale ? display.toLocaleString(locale) : display;

  return (
    <span className={`tabular-nums ${className}`.trim()}>
      {prefix}
      {formatted}
    </span>
  );
};
