'use client';

import dynamic from 'next/dynamic';
import { useTheme } from 'next-themes';
import { motion } from 'framer-motion';

const MeshGradient = dynamic(
  () => import('@paper-design/shaders-react').then((b) => b.MeshGradient),
  { ssr: false },
);

const DARK_COLORS = ['#0a0814', '#f4259c', '#2563eb', '#ff7b00'];
const LIGHT_COLORS = ['#ffffff', '#e879f9', '#38bdf8', '#2dd4bf'];

export interface GameBackgroundProps {
  speed: number;
}

export function GameBackground({ speed }: GameBackgroundProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  return (
    <motion.div
      className="fixed inset-0 pointer-events-none -z-5"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ ease: 'easeInOut', duration: 1 }}
    >
      <MeshGradient
        className="w-full h-full"
        colors={isDark ? DARK_COLORS : LIGHT_COLORS}
        speed={speed}
        distortion={1}
        swirl={1}
        grainMixer={0}
        grainOverlay={0}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-bg-root/15 dark:bg-black/15"
      />
    </motion.div>
  );
}
