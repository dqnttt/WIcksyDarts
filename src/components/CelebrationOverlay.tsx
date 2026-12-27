import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export interface CelebrationBurst {
  id: number;
  headline: string;
  subtitle?: string;
  tone: 'gold' | 'accent' | 'danger';
}

const PARTICLES = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2;
  const dist = 78 + (i % 3) * 34;
  return {
    id: i,
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist - 14,
    size: 5 + (i % 3) * 2.5,
    delay: (i % 4) * 0.025,
    colorIdx: i % 4,
  };
});

export const CelebrationOverlay: React.FC<{ burst: CelebrationBurst | null }> = ({ burst }) => {
  const palette =
    burst?.tone === 'gold'
      ? ['#fbbf24', '#fef08a', '#f59e0b', '#34d399']
      : burst?.tone === 'danger'
        ? ['#f87171', '#ef4444', '#fca5a5', '#fb923c']
        : ['#34d399', '#10b981', '#fbbf24', '#38bdf8'];

  return (
    <AnimatePresence>
      {burst && (
        <motion.div
          key={burst.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center overflow-hidden"
        >
          <div className="relative flex items-center justify-center">
            {burst.tone !== 'danger' &&
              PARTICLES.map((p) => (
                <motion.span
                  key={p.id}
                  initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
                  animate={{
                    x: p.x,
                    y: p.y,
                    scale: [0, 1.15, 0.3],
                    opacity: [1, 1, 0],
                    rotate: p.id % 2 === 0 ? 140 : -140,
                  }}
                  transition={{
                    duration: 0.78,
                    delay: p.delay,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="absolute rounded-full"
                  style={{
                    width: p.size,
                    height: p.size,
                    backgroundColor: palette[p.colorIdx],
                  }}
                />
              ))}

            <motion.div
              initial={{ scale: 0.6, y: 12, opacity: 0 }}
              animate={{ scale: [0.6, 1.1, 1], y: 0, opacity: 1 }}
              exit={{ scale: 0.85, y: -12, opacity: 0 }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className={`px-7 py-3.5 rounded-3xl border shadow-2xl backdrop-blur-xl text-center ${
                burst.tone === 'gold'
                  ? 'bg-amber-950/90 border-amber-400/70'
                  : burst.tone === 'danger'
                    ? 'bg-rose-950/90 border-rose-500/70'
                    : 'bg-[#0e1726]/92 accent-border-solid'
              }`}
            >
              <div
                className={`font-display text-4xl font-extrabold tracking-wide leading-none ${
                  burst.tone === 'gold'
                    ? 'text-amber-300'
                    : burst.tone === 'danger'
                      ? 'text-rose-300'
                      : 'accent-text'
                }`}
              >
                {burst.headline}
              </div>
              {burst.subtitle && (
                <div className="text-xs font-semibold text-white/90 mt-1">{burst.subtitle}</div>
              )}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
