import React, { useEffect } from 'react';
import { motion } from 'framer-motion';

interface LaunchSplashProps {
  onComplete: () => void;
}

const EXIT_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const LaunchSplash: React.FC<LaunchSplashProps> = ({ onComplete }) => {
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(onComplete, prefersReduced ? 450 : 1550);
    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 1, scale: 1 }}
      exit={{
        opacity: 0,
        scale: 1.07,
        pointerEvents: 'none',
      }}
      transition={{ duration: 0.54, ease: EXIT_EASE }}
      onClick={onComplete}
      role="button"
      tabIndex={0}
      aria-label="Enter Wicksy Darts"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onComplete();
      }}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#060608] cursor-pointer select-none overflow-hidden"
    >
      {/* Dual breathing ambient glow */}
      <motion.div
        initial={{ opacity: 0, scale: 0.48 }}
        animate={{ opacity: [0, 1, 0.85], scale: [0.48, 1.14, 1.04] }}
        exit={{ opacity: 0, scale: 1.5 }}
        transition={{ duration: 1.18, ease: EXIT_EASE }}
        className="absolute w-[420px] h-[420px] rounded-full pointer-events-none"
        style={{
          background:
            'radial-gradient(circle, var(--accent-glow-strong) 0%, var(--accent-glow) 34%, var(--accent-glow-2, transparent) 55%, transparent 74%)',
        }}
      />

      {/* Expanding precision radar rings */}
      {[0, 0.22].map((delay, idx) => (
        <motion.div
          key={idx}
          initial={{ scale: 0.4, opacity: 0.65 }}
          animate={{ scale: 2.3, opacity: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.3, delay: 0.12 + delay, ease: EXIT_EASE }}
          className="absolute w-40 h-40 rounded-full border pointer-events-none"
          style={{ borderColor: idx === 0 ? 'var(--accent)' : 'var(--accent-border)' }}
        />
      ))}

      <motion.div
        exit={{ scale: 1.16, opacity: 0 }}
        transition={{ duration: 0.48, ease: EXIT_EASE }}
        className="relative flex flex-col items-center text-center px-6"
      >
        {/* Precision concentric reticle + app emblem */}
        <div className="relative w-36 h-36 flex items-center justify-center">
          <motion.div
            initial={{ scale: 0.4, opacity: 0, rotate: -65 }}
            animate={{ scale: 1.18, opacity: 0.5, rotate: 20 }}
            exit={{ scale: 1.48, opacity: 0 }}
            transition={{ duration: 1.05, ease: EXIT_EASE }}
            className="absolute inset-0 rounded-full border border-dashed"
            style={{ borderColor: 'var(--accent-border)' }}
          />
          <motion.div
            initial={{ scale: 0.65, opacity: 0, rotate: 35 }}
            animate={{ scale: 1.03, opacity: 0.85, rotate: 0 }}
            exit={{ scale: 1.28, opacity: 0 }}
            transition={{ duration: 0.72, delay: 0.08, ease: EXIT_EASE }}
            className="absolute inset-1.5 rounded-full border-2"
            style={{ borderColor: 'var(--accent)' }}
          />
          <motion.div
            initial={{ scale: 0.35, opacity: 0, y: 18, rotate: -10 }}
            animate={{ scale: 1, opacity: 1, y: 0, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 280, damping: 20, delay: 0.05 }}
            className="relative w-24 h-24 rounded-3xl overflow-hidden border border-white/25 shadow-[0_24px_60px_rgba(0,0,0,0.82)] bg-[#101014]"
          >
            <img
              src="./icon-512.png"
              alt="Wicksy Darts"
              className="w-full h-full object-cover"
            />
            {/* Glossy light sheen sweep across the logo */}
            <motion.span
              initial={{ x: '-140%' }}
              animate={{ x: '220%' }}
              transition={{ duration: 0.82, delay: 0.44, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12"
              style={{
                background:
                  'linear-gradient(90deg, transparent, rgba(255,255,255,0.42), transparent)',
              }}
            />
          </motion.div>
        </div>

        {/* Brand wordmark reveal */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 24, delay: 0.24 }}
          className="mt-6"
        >
          <motion.h1
            initial={{ letterSpacing: '0.16em', opacity: 0 }}
            animate={{ letterSpacing: '-0.02em', opacity: 1 }}
            transition={{ duration: 0.62, delay: 0.24, ease: EXIT_EASE }}
            className="font-display text-5xl font-black uppercase text-white leading-none"
          >
            Wicksy Darts
          </motion.h1>
          <motion.div
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: 1 }}
            transition={{ duration: 0.54, delay: 0.44, ease: EXIT_EASE }}
            className="h-[3px] w-32 mx-auto mt-3 rounded-full accent-bg origin-center"
          />
        </motion.div>
      </motion.div>
    </motion.div>
  );
};
