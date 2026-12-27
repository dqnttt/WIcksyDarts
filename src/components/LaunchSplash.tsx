import React, { useEffect } from 'react';
import { motion } from 'framer-motion';

interface LaunchSplashProps {
  onComplete: () => void;
}

export const LaunchSplash: React.FC<LaunchSplashProps> = ({ onComplete }) => {
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(onComplete, prefersReduced ? 450 : 1650);
    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{
        opacity: 0,
        scale: 1.09,
        filter: 'blur(10px)',
      }}
      transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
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
        initial={{ opacity: 0, scale: 0.45 }}
        animate={{ opacity: [0, 1, 0.85], scale: [0.45, 1.15, 1.05] }}
        transition={{ duration: 1.25, ease: [0.16, 1, 0.3, 1] }}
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
          transition={{ duration: 1.35, delay: 0.12 + delay, ease: [0.16, 1, 0.3, 1] }}
          className="absolute w-40 h-40 rounded-full border pointer-events-none"
          style={{ borderColor: idx === 0 ? 'var(--accent)' : 'var(--accent-border)' }}
        />
      ))}

      <motion.div
        exit={{ y: -26, scale: 0.94, opacity: 0 }}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
        className="relative flex flex-col items-center text-center px-6"
      >
        {/* Precision concentric reticle + app emblem */}
        <div className="relative w-36 h-36 flex items-center justify-center">
          <motion.div
            initial={{ scale: 0.4, opacity: 0, rotate: -65 }}
            animate={{ scale: 1.18, opacity: 0.5, rotate: 20 }}
            transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 rounded-full border border-dashed"
            style={{ borderColor: 'var(--accent-border)' }}
          />
          <motion.div
            initial={{ scale: 0.65, opacity: 0, rotate: 35 }}
            animate={{ scale: 1.03, opacity: 0.85, rotate: 0 }}
            transition={{ duration: 0.72, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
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
              transition={{ duration: 0.85, delay: 0.48, ease: [0.22, 1, 0.36, 1] }}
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
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 24, delay: 0.28 }}
          className="mt-6"
        >
          <motion.h1
            initial={{ letterSpacing: '0.16em', opacity: 0 }}
            animate={{ letterSpacing: '-0.02em', opacity: 1 }}
            transition={{ duration: 0.65, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="font-display text-5xl font-black uppercase text-white leading-none"
          >
            Wicksy Darts
          </motion.h1>
          <motion.div
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: 1 }}
            transition={{ duration: 0.58, delay: 0.48, ease: [0.16, 1, 0.3, 1] }}
            className="h-[3px] w-32 mx-auto mt-3 rounded-full accent-bg origin-center"
          />
          <motion.p
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 0.82, y: 0 }}
            transition={{ duration: 0.45, delay: 0.62, ease: [0.16, 1, 0.3, 1] }}
            className="text-xs font-medium text-zinc-400 tracking-wide mt-2.5"
          >
            Scoreboard · Practice · Club
          </motion.p>
        </motion.div>
      </motion.div>
    </motion.div>
  );
};
