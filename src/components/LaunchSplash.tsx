import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

interface LaunchSplashProps {
  onExitStart?: () => void;
  onComplete: () => void;
}

const ENTER_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const ZOOM_EXIT_EASE: [number, number, number, number] = [0.42, 0, 0.18, 1];

export const LaunchSplash: React.FC<LaunchSplashProps> = ({ onExitStart, onComplete }) => {
  const [exiting, setExiting] = useState(false);
  const startedExitRef = useRef(false);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onExitStartRef = useRef(onExitStart);
  const onCompleteRef = useRef(onComplete);
  onExitStartRef.current = onExitStart;
  onCompleteRef.current = onComplete;

  const beginExit = useCallback(() => {
    if (startedExitRef.current) return;
    startedExitRef.current = true;
    setExiting(true);
    onExitStartRef.current?.();

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    exitTimerRef.current = setTimeout(
      () => onCompleteRef.current(),
      prefersReduced ? 180 : 720
    );
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const holdTimer = setTimeout(beginExit, prefersReduced ? 350 : 1250);
    return () => {
      clearTimeout(holdTimer);
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    };
  }, [beginExit]);

  return (
    <div
      onClick={beginExit}
      role="button"
      tabIndex={0}
      aria-label="Enter Wicksy Darts"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') beginExit();
      }}
      className={`fixed inset-0 z-[80] flex items-center justify-center select-none overflow-hidden ${
        exiting ? 'pointer-events-none' : 'cursor-pointer'
      }`}
    >
      {/* Layer 1: Backdrop fades smoothly without multiplying logo opacity */}
      <motion.div
        initial={{ opacity: 1 }}
        animate={{ opacity: exiting ? 0 : 1 }}
        transition={{
          duration: exiting ? 0.62 : 0,
          delay: exiting ? 0.08 : 0,
          ease: ZOOM_EXIT_EASE,
        }}
        className="absolute inset-0 bg-[#060608]"
      />

      {/* Layer 2: Ambient theme glow blooms outward and dissolves */}
      <motion.div
        initial={{ opacity: 0, scale: 0.45 }}
        animate={
          exiting
            ? { opacity: 0, scale: 1.9 }
            : { opacity: 0.92, scale: 1.08 }
        }
        transition={
          exiting
            ? { duration: 0.68, ease: ZOOM_EXIT_EASE }
            : { duration: 1.05, ease: ENTER_EASE }
        }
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
          initial={{ scale: 0.4, opacity: 0.68 }}
          animate={
            exiting
              ? { scale: 2.8, opacity: 0 }
              : { scale: 2.15, opacity: 0 }
          }
          transition={{
            duration: exiting ? 0.64 : 1.25,
            delay: exiting ? idx * 0.05 : 0.1 + delay,
            ease: exiting ? ZOOM_EXIT_EASE : ENTER_EASE,
          }}
          className="absolute w-40 h-40 rounded-full border pointer-events-none"
          style={{ borderColor: idx === 0 ? 'var(--accent)' : 'var(--accent-border)' }}
        />
      ))}

      {/* Layer 3: Emblem + wordmark zoom straight toward camera and melt away */}
      <motion.div
        initial={{ scale: 1, opacity: 1 }}
        animate={exiting ? { scale: 1.42, opacity: 0 } : { scale: 1, opacity: 1 }}
        transition={{ duration: 0.64, ease: ZOOM_EXIT_EASE }}
        className="relative flex flex-col items-center text-center px-6"
      >
        {/* Precision concentric reticle + app emblem */}
        <div className="relative w-36 h-36 flex items-center justify-center">
          <motion.div
            initial={{ scale: 0.4, opacity: 0, rotate: -65 }}
            animate={
              exiting
                ? { scale: 1.85, opacity: 0, rotate: 55 }
                : { scale: 1.18, opacity: 0.55, rotate: 20 }
            }
            transition={{ duration: exiting ? 0.6 : 1.0, ease: exiting ? ZOOM_EXIT_EASE : ENTER_EASE }}
            className="absolute inset-0 rounded-full border border-dashed"
            style={{ borderColor: 'var(--accent-border)' }}
          />
          <motion.div
            initial={{ scale: 0.65, opacity: 0, rotate: 35 }}
            animate={
              exiting
                ? { scale: 1.55, opacity: 0, rotate: -20 }
                : { scale: 1.03, opacity: 0.88, rotate: 0 }
            }
            transition={{
              duration: exiting ? 0.56 : 0.72,
              delay: exiting ? 0 : 0.08,
              ease: exiting ? ZOOM_EXIT_EASE : ENTER_EASE,
            }}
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
              transition={{ duration: 0.82, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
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
          transition={{ type: 'spring', stiffness: 260, damping: 24, delay: 0.22 }}
          className="mt-6"
        >
          <motion.h1
            initial={{ letterSpacing: '0.16em', opacity: 0 }}
            animate={{ letterSpacing: '-0.02em', opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.22, ease: ENTER_EASE }}
            className="font-display text-5xl font-black uppercase text-white leading-none"
          >
            Wicksy Darts
          </motion.h1>
          <motion.div
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.42, ease: ENTER_EASE }}
            className="h-[3px] w-32 mx-auto mt-3 rounded-full accent-bg origin-center"
          />
        </motion.div>
      </motion.div>
    </div>
  );
};
