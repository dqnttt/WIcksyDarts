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
    const timer = setTimeout(onComplete, prefersReduced ? 450 : 1450);
    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.04 }}
      transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
      onClick={onComplete}
      role="button"
      tabIndex={0}
      aria-label="Enter Wicksy Darts"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onComplete();
      }}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#070709] cursor-pointer select-none overflow-hidden"
    >
      {/* Ambient accent spotlight */}
      <motion.div
        initial={{ opacity: 0, scale: 0.65 }}
        animate={{ opacity: 0.95, scale: 1.05 }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        className="absolute w-[340px] h-[340px] rounded-full pointer-events-none"
        style={{
          background:
            'radial-gradient(circle, var(--accent-glow-strong) 0%, var(--accent-glow) 36%, transparent 72%)',
        }}
      />

      <div className="relative flex flex-col items-center text-center px-6">
        {/* Precision concentric reticle + app emblem */}
        <div className="relative w-32 h-32 flex items-center justify-center">
          <motion.div
            initial={{ scale: 0.5, opacity: 0, rotate: -35 }}
            animate={{ scale: 1.16, opacity: 0.45, rotate: 0 }}
            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 rounded-full border border-dashed"
            style={{ borderColor: 'var(--accent-border)' }}
          />
          <motion.div
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1.02, opacity: 0.75 }}
            transition={{ duration: 0.6, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-1.5 rounded-full border"
            style={{ borderColor: 'var(--accent)' }}
          />
          <motion.div
            initial={{ scale: 0.45, opacity: 0, y: 10 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 22, delay: 0.06 }}
            className="relative w-24 h-24 rounded-3xl overflow-hidden border border-white/20 shadow-[0_20px_50px_rgba(0,0,0,0.75)] bg-[#101014]"
          >
            <img
              src="./icon-512.png"
              alt="Wicksy Darts"
              className="w-full h-full object-cover"
            />
          </motion.div>
        </div>

        {/* Brand wordmark reveal */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.44, delay: 0.26, ease: [0.16, 1, 0.3, 1] }}
          className="mt-5"
        >
          <h1 className="font-display text-5xl font-black uppercase tracking-tight text-white leading-none">
            Wicksy Darts
          </h1>
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.5, delay: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="h-[2.5px] w-28 mx-auto mt-2.5 rounded-full accent-bg origin-center"
          />
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.78 }}
            transition={{ duration: 0.38, delay: 0.52 }}
            className="text-xs font-medium text-zinc-400 tracking-wide mt-2.5"
          >
            Scoreboard · Practice · Club
          </motion.p>
        </motion.div>
      </div>
    </motion.div>
  );
};
