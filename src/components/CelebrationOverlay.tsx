import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export interface CelebrationBurst {
  id: number;
  headline: string;
  subtitle?: string;
  tone: 'gold' | 'accent' | 'danger';
}

const SPARKS = Array.from({ length: 22 }, (_, i) => {
  const angle = (i / 22) * Math.PI * 2;
  const dist = 108 + (i % 4) * 38;
  return {
    id: i,
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist,
    angleDeg: (angle * 180) / Math.PI,
    length: i % 3 === 0 ? 22 : i % 2 === 0 ? 14 : 9,
    thickness: i % 3 === 0 ? 4 : 3,
    delay: (i % 5) * 0.022,
    colorIdx: i % 4,
  };
});

export const CelebrationOverlay: React.FC<{ burst: CelebrationBurst | null }> = ({ burst }) => {
  const tone = burst?.tone ?? 'accent';

  const palette =
    tone === 'gold'
      ? ['#fde047', '#f59e0b', '#fbbf24', '#fef9c3']
      : tone === 'danger'
        ? ['#f87171', '#ef4444', '#fb7185', '#fca5a5']
        : ['var(--accent)', '#38bdf8', '#fde047', '#ffffff'];

  const glowColor =
    tone === 'gold'
      ? 'rgba(251, 191, 36, 0.34)'
      : tone === 'danger'
        ? 'rgba(244, 63, 94, 0.32)'
        : 'rgba(16, 185, 129, 0.28)';

  const ringColor =
    tone === 'gold'
      ? 'border-amber-300/70'
      : tone === 'danger'
        ? 'border-rose-400/70'
        : 'accent-border-solid';

  const cardSurface =
    tone === 'gold'
      ? 'bg-[#1a1306]/92 border-amber-400/75 shadow-[0_0_65px_rgba(251,191,36,0.35),0_20px_50px_rgba(0,0,0,0.65)]'
      : tone === 'danger'
        ? 'bg-[#1d090d]/92 border-rose-500/75 shadow-[0_0_60px_rgba(244,63,94,0.32),0_20px_50px_rgba(0,0,0,0.65)]'
        : 'bg-[#0b141a]/92 accent-border-solid shadow-[0_0_55px_rgba(56,189,248,0.22),0_20px_50px_rgba(0,0,0,0.65)]';

  const headlineColor =
    tone === 'gold'
      ? 'text-transparent bg-clip-text bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 drop-shadow-[0_2px_12px_rgba(251,191,36,0.45)]'
      : tone === 'danger'
        ? 'text-transparent bg-clip-text bg-gradient-to-b from-rose-100 via-rose-300 to-rose-500 drop-shadow-[0_2px_12px_rgba(244,63,94,0.45)]'
        : 'text-transparent bg-clip-text bg-gradient-to-b from-white via-zinc-100 to-zinc-300 drop-shadow-[0_2px_10px_rgba(0,0,0,0.4)]';

  const lineAccent =
    tone === 'gold'
      ? 'from-transparent via-amber-300 to-transparent'
      : tone === 'danger'
        ? 'from-transparent via-rose-400 to-transparent'
        : 'from-transparent via-white/80 to-transparent';

  const isLongHeadline = (burst?.headline.length ?? 0) >= 11;

  return (
    <AnimatePresence>
      {burst && (
        <motion.div
          key={burst.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="fixed inset-0 z-[120] pointer-events-none flex items-center justify-center px-5 overflow-hidden"
        >
          {/* Ambient radial screen flash */}
          <motion.div
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: [0, 0.9, 0.25], scale: [0.6, 1.15, 1.35] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle at center, ${glowColor} 0%, rgba(0,0,0,0.38) 55%, rgba(0,0,0,0.52) 100%)`,
            }}
          />

          <div className="relative flex items-center justify-center max-w-full">
            {/* Concentric expanding shockwave rings */}
            <motion.span
              initial={{ scale: 0.35, opacity: 0.85 }}
              animate={{ scale: 2.35, opacity: 0 }}
              transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
              className={`absolute w-44 h-44 rounded-full border-2 ${ringColor}`}
            />
            <motion.span
              initial={{ scale: 0.25, opacity: 0.65 }}
              animate={{ scale: 1.95, opacity: 0 }}
              transition={{ duration: 0.62, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className={`absolute w-36 h-36 rounded-full border ${ringColor}`}
            />

            {/* Directional spark streaks / danger recoil shards */}
            {SPARKS.map((s) => (
              <motion.span
                key={s.id}
                initial={{ x: 0, y: 0, scaleX: 0.2, opacity: 0 }}
                animate={
                  tone === 'danger'
                    ? {
                        x: [0, s.x * 0.72, s.x * 0.92],
                        y: [0, s.y * 0.72, s.y * 0.92],
                        scaleX: [0.3, 1.2, 0.15],
                        opacity: [0, 0.95, 0],
                      }
                    : {
                        x: [0, s.x * 0.85, s.x],
                        y: [0, s.y * 0.85, s.y + 8],
                        scaleX: [0.25, 1.35, 0.2],
                        opacity: [0, 1, 0],
                      }
                }
                transition={{
                  duration: tone === 'danger' ? 0.62 : 0.86,
                  delay: s.delay,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="absolute rounded-full origin-center"
                style={{
                  width: s.length,
                  height: s.thickness,
                  backgroundColor: palette[s.colorIdx],
                  rotate: `${s.angleDeg}deg`,
                }}
              />
            ))}

            {/* Clean broadcast center emblem */}
            <motion.div
              initial={
                tone === 'danger'
                  ? { scale: 0.72, opacity: 0, x: -6 }
                  : { scale: 0.56, opacity: 0, y: 18 }
              }
              animate={
                tone === 'danger'
                  ? {
                      scale: [0.72, 1.07, 1],
                      opacity: 1,
                      x: [-6, 7, -5, 3, 0],
                    }
                  : {
                      scale: [0.56, 1.09, 1],
                      opacity: 1,
                      y: [18, -4, 0],
                    }
              }
              exit={{ scale: 1.08, y: -14, opacity: 0, filter: 'blur(6px)' }}
              transition={{
                duration: 0.42,
                ease: [0.16, 1, 0.3, 1],
              }}
              className={`relative overflow-hidden px-7 sm:px-9 py-4 sm:py-5 rounded-3xl border backdrop-blur-2xl text-center max-w-[92vw] ${cardSurface}`}
            >
              {/* Glossy diagonal sheen sweep */}
              <motion.div
                initial={{ x: '-140%', opacity: 0 }}
                animate={{ x: '160%', opacity: [0, 0.45, 0] }}
                transition={{ duration: 0.72, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/35 to-transparent"
              />

              {/* Top crisp accent line */}
              <motion.div
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 1 }}
                transition={{ duration: 0.36, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                className={`h-[2px] w-24 mx-auto mb-2.5 bg-gradient-to-r ${lineAccent}`}
              />

              <div
                className={`font-display font-black uppercase tracking-tight leading-none whitespace-nowrap ${
                  isLongHeadline ? 'text-4xl sm:text-5xl' : 'text-5xl sm:text-6xl'
                } ${headlineColor}`}
              >
                {burst.headline}
              </div>

              {burst.subtitle && (
                <motion.div
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, delay: 0.14 }}
                  className="text-xs sm:text-sm font-bold tracking-wide text-zinc-100/90 mt-2 truncate"
                >
                  {burst.subtitle}
                </motion.div>
              )}

              {/* Bottom crisp accent line */}
              <motion.div
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 1 }}
                transition={{ duration: 0.36, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
                className={`h-[2px] w-16 mx-auto mt-2.5 bg-gradient-to-r ${lineAccent}`}
              />
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
