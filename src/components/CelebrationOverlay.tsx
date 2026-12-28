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

export const CelebrationOverlay: React.FC<{
  burst: CelebrationBurst | null;
  lowPower?: boolean;
}> = ({ burst, lowPower = false }) => {
  const tone = burst?.tone ?? 'accent';

  const palette =
    tone === 'gold'
      ? ['#fde047', '#f59e0b', '#fbbf24', '#fef9c3']
      : tone === 'danger'
        ? ['#f87171', '#ef4444', '#fb7185', '#fca5a5']
        : ['var(--accent)', '#38bdf8', '#fde047', '#ffffff'];

  const glowColor =
    tone === 'gold'
      ? 'rgba(251, 191, 36, 0.28)'
      : tone === 'danger'
        ? 'rgba(244, 63, 94, 0.26)'
        : 'rgba(16, 185, 129, 0.22)';

  const ringColor =
    tone === 'gold'
      ? 'border-amber-300/70'
      : tone === 'danger'
        ? 'border-rose-400/70'
        : 'accent-border-solid';

  const cardSurface =
    tone === 'gold'
      ? 'bg-[#1a1306]/96 border-amber-400/75 shadow-[0_14px_38px_rgba(0,0,0,0.72)]'
      : tone === 'danger'
        ? 'bg-[#1d090d]/96 border-rose-500/75 shadow-[0_14px_38px_rgba(0,0,0,0.72)]'
        : 'bg-[#0b141a]/96 accent-border-solid shadow-[0_14px_38px_rgba(0,0,0,0.72)]';

  const headlineColor =
    tone === 'gold'
      ? 'text-amber-300'
      : tone === 'danger'
        ? 'text-rose-300'
        : 'text-white';

  const lineAccent =
    tone === 'gold'
      ? 'from-transparent via-amber-300 to-transparent'
      : tone === 'danger'
        ? 'from-transparent via-rose-400 to-transparent'
        : 'from-transparent via-white/80 to-transparent';

  const isLongHeadline = (burst?.headline.length ?? 0) >= 11;

  if (lowPower) {
    if (!burst) return null;
    return (
      <div className="fixed inset-0 z-[120] pointer-events-none flex items-center justify-center px-5">
        <div
          className={`px-7 sm:px-9 py-4 sm:py-5 rounded-3xl border text-center max-w-[92vw] ${
            tone === 'gold'
              ? 'bg-[#1a1306] border-amber-400/80'
              : tone === 'danger'
                ? 'bg-[#1d090d] border-rose-500/80'
                : 'bg-[#0b141a] accent-border-solid'
          }`}
        >
          <div
            className={`font-display font-black uppercase tracking-tight leading-none whitespace-nowrap ${
              isLongHeadline ? 'text-4xl sm:text-5xl' : 'text-5xl sm:text-6xl'
            } ${headlineColor}`}
          >
            {burst.headline}
          </div>
          {burst.subtitle && (
            <div className="text-xs sm:text-sm font-bold tracking-wide text-zinc-100 mt-2 truncate">
              {burst.subtitle}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <AnimatePresence>
      {burst && (
        <motion.div
          key={burst.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="fixed inset-0 z-[120] pointer-events-none flex items-center justify-center px-5 overflow-hidden"
        >
          {/* Ambient radial screen flash */}
          <motion.div
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: [0, 0.85, 0.2], scale: [0.7, 1.12, 1.25] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle at center, ${glowColor} 0%, rgba(0,0,0,0.36) 55%, rgba(0,0,0,0.48) 100%)`,
            }}
          />

          <div className="relative flex items-center justify-center max-w-full">
            {/* Concentric expanding shockwave rings */}
            <motion.span
              initial={{ scale: 0.4, opacity: 0.8 }}
              animate={{ scale: 2.2, opacity: 0 }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
              className={`absolute w-44 h-44 rounded-full border-2 ${ringColor}`}
            />
            <motion.span
              initial={{ scale: 0.3, opacity: 0.6 }}
              animate={{ scale: 1.85, opacity: 0 }}
              transition={{ duration: 0.58, delay: 0.07, ease: [0.16, 1, 0.3, 1] }}
              className={`absolute w-36 h-36 rounded-full border ${ringColor}`}
            />

            {/* Directional spark streaks / danger recoil shards */}
            {SPARKS.map((s) => (
              <motion.span
                key={s.id}
                initial={{ x: 0, y: 0, scaleX: 0.25, opacity: 0 }}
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
                  duration: tone === 'danger' ? 0.58 : 0.8,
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
                  ? { scale: 0.75, opacity: 0, x: -6 }
                  : { scale: 0.62, opacity: 0, y: 16 }
              }
              animate={
                tone === 'danger'
                  ? {
                      scale: [0.75, 1.06, 1],
                      opacity: 1,
                      x: [-6, 7, -5, 3, 0],
                    }
                  : {
                      scale: [0.62, 1.08, 1],
                      opacity: 1,
                      y: [16, -4, 0],
                    }
              }
              exit={{ scale: 1.04, y: -10, opacity: 0 }}
              transition={{
                duration: 0.38,
                ease: [0.16, 1, 0.3, 1],
              }}
              className={`relative overflow-hidden px-7 sm:px-9 py-4 sm:py-5 rounded-3xl border text-center max-w-[92vw] ${cardSurface}`}
            >
              {/* Glossy diagonal sheen sweep */}
              <motion.div
                initial={{ x: '-140%', opacity: 0 }}
                animate={{ x: '160%', opacity: [0, 0.4, 0] }}
                transition={{ duration: 0.68, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/30 to-transparent"
              />

              {/* Top crisp accent line */}
              <motion.div
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 1 }}
                transition={{ duration: 0.34, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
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
                  transition={{ duration: 0.26, delay: 0.12 }}
                  className="text-xs sm:text-sm font-bold tracking-wide text-zinc-100/90 mt-2 truncate"
                >
                  {burst.subtitle}
                </motion.div>
              )}

              {/* Bottom crisp accent line */}
              <motion.div
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 1 }}
                transition={{ duration: 0.34, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                className={`h-[2px] w-16 mx-auto mt-2.5 bg-gradient-to-r ${lineAccent}`}
              />
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
