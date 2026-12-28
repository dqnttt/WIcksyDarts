import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Heart, RotateCcw, Skull } from 'lucide-react';
import { getSmartCheckout } from '../checkouts';
import {
  formatGolfRel,
  getActiveThrowerName,
  getGolfActivePlayers,
  getInitials,
} from '../engine';
import type {
  CricketMatchState,
  ExtraMatchState,
  GolfMatchState,
  KillerMatchState,
  MatchState,
  PreferredDouble,
  X01MatchState,
} from '../types';
import { ScoreWormChart } from './ScoreWormChart';

interface MatchViewProps {
  match: MatchState;
  shakeKey: number;
  compact?: boolean;
  playerPreferredDoubles: Record<string, PreferredDouble>;
  onSetMultiplier: (mult: 1 | 2 | 3) => void;
  onUndo: () => void;
  onX01Dart: (baseNum: number, forcedMult?: 1 | 2 | 3) => void;
  onCricketDart: (target: number, forcedMult?: 1 | 2 | 3) => void;
  onGolfHoleResult: (strokes: number) => void;
  onGolfDart: (code: 'D' | 'T' | 'S' | 'M') => void;
  onKillerDart: (num: number, forcedMult?: 1 | 2 | 3) => void;
  onExtraDart: (num: number, forcedMult?: 1 | 2 | 3) => void;
  onOpenStats?: (focusPlayerId?: string) => void;
  liveLocked?: boolean;
  liveTurnOwnerLabel?: string;
  onOverrideLiveTurn?: () => void;
  lowPower?: boolean;
}

const LiveKeypadGate: React.FC<{
  locked?: boolean;
  ownerLabel?: string;
  onOverride?: () => void;
  className: string;
  children: React.ReactNode;
}> = ({ locked, ownerLabel, onOverride, className, children }) => {
  if (!locked) {
    return <div className={className}>{children}</div>;
  }
  return (
    <div className={`relative ${className}`}>
      <div className="flex-1 min-h-0 flex flex-col gap-1.5 opacity-30 pointer-events-none select-none">
        {children}
      </div>
      <div className="absolute inset-0 z-30 flex items-center justify-center p-4 text-center">
        <div className="surface-card-active bg-[#10131c] rounded-2xl px-4 py-3.5 max-w-xs w-full space-y-2.5 shadow-2xl border border-white/15">
          <div className="inline-flex items-center justify-center gap-2 text-[11px] font-bold accent-text uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Remote Turn
          </div>
          <div className="text-sm font-bold text-white leading-snug">
            {ownerLabel || 'Another phone'} is throwing now
          </div>
          {onOverride && (
            <button
              type="button"
              onClick={onOverride}
              className="w-full py-2.5 px-3 rounded-xl accent-btn text-xs font-bold min-h-[40px]"
            >
              Score From This Phone Anyway
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const NUMBERS_1_TO_20 = Array.from({ length: 20 }, (_, i) => i + 1);
const NUMBERS_1_TO_18 = Array.from({ length: 18 }, (_, i) => i + 1);

const CricketMark: React.FC<{ count: number; dense?: boolean }> = React.memo(({ count, dense = false }) => {
  if (count === 0) return <span className="text-zinc-700 font-bold text-sm leading-none">·</span>;
  if (count === 1) {
    return (
      <motion.svg
        initial={{ scale: 0.55, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 460, damping: 24 }}
        className={`${dense ? 'w-4 h-4' : 'w-5 h-5'} text-amber-400 mx-auto`}
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="3.2"
      >
        <line x1="18" y1="6" x2="6" y2="18" strokeLinecap="round" />
      </motion.svg>
    );
  }
  if (count === 2) {
    return (
      <motion.svg
        initial={{ scale: 0.55, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 460, damping: 24 }}
        className={`${dense ? 'w-4 h-4' : 'w-5 h-5'} text-sky-400 mx-auto`}
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="3.2"
      >
        <line x1="18" y1="6" x2="6" y2="18" strokeLinecap="round" />
        <line x1="6" y1="6" x2="18" y2="18" strokeLinecap="round" />
      </motion.svg>
    );
  }
  return (
    <motion.svg
      initial={{ scale: 0.5, rotate: -25, opacity: 0 }}
      animate={{ scale: 1, rotate: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
      className={`${dense ? 'w-[18px] h-[18px]' : 'w-6 h-6'} accent-text mx-auto`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
    >
      <circle cx="12" cy="12" r="9" />
      <line x1="16" y1="8" x2="8" y2="16" strokeLinecap="round" />
      <line x1="8" y1="8" x2="16" y2="16" strokeLinecap="round" />
    </motion.svg>
  );
});

const DartSlotRow: React.FC<{ slots: Array<string | undefined>; compact?: boolean }> = React.memo(({
  slots,
  compact = false,
}) => (
  <div className="flex flex-col items-start gap-1">
    <div className="flex gap-1">
      {[0, 1, 2].map((i) => {
        const val = slots[i];
        return (
          <motion.div
            key={`${i}_${val ?? 'empty'}`}
            initial={val ? { scale: 0.7, y: -3, opacity: 0 } : false}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 520, damping: 24 }}
            className={`${compact ? 'w-11 h-8 text-[11px]' : 'w-12 h-9 text-xs'} rounded-lg border flex items-center justify-center font-mono-stat font-bold whitespace-nowrap tabular-nums ${
              val
                ? 'accent-soft accent-text'
                : 'bg-[#090a0e]/85 border-white/[0.08] text-zinc-600'
            }`}
          >
            {val || '·'}
          </motion.div>
        );
      })}
    </div>
    <div className="flex gap-1 w-full" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={`flex-1 h-[2.5px] rounded-full transition-colors duration-200 ${
            slots[i] ? 'accent-bg' : 'bg-white/[0.1]'
          }`}
        />
      ))}
    </div>
  </div>
));

const RoundProgressBar: React.FC<{ current: number; max: number }> = React.memo(({ current, max }) => {
  const pct = max > 0 ? Math.max(0, Math.min(100, (current / max) * 100)) : 0;
  return (
    <div className="w-full h-[3.5px] rounded-full bg-white/[0.08] overflow-hidden" aria-hidden="true">
      <motion.div
        initial={false}
        animate={{ scaleX: pct / 100 }}
        transition={{ type: 'spring', stiffness: 260, damping: 28 }}
        className="h-full w-full origin-left rounded-full accent-bg"
      />
    </div>
  );
});

const MultiplierRow: React.FC<{
  mult: 1 | 2 | 3;
  onSetMult: (m: 1 | 2 | 3) => void;
  onUndo?: () => void;
  undoDisabled?: boolean;
  compact?: boolean;
}> = React.memo(({ mult, onSetMult, onUndo, undoDisabled, compact = false }) => (
  <div className={`grid ${onUndo ? 'grid-cols-4' : 'grid-cols-3'} gap-1.5`}>
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      onClick={() => onSetMult(1)}
      className={`rounded-xl font-bold text-xs border transition-colors whitespace-nowrap ${
        compact ? 'min-h-[42px]' : 'min-h-[46px]'
      } ${
        mult === 1
          ? 'bg-zinc-100 text-zinc-950 border-white shadow-md'
          : 'surface-key text-zinc-300'
      }`}
    >
      Single
    </motion.button>
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      onClick={() => onSetMult(2)}
      className={`rounded-xl font-bold text-xs border transition-colors whitespace-nowrap ${
        compact ? 'min-h-[42px]' : 'min-h-[46px]'
      } ${
        mult === 2 ? 'accent-btn border-transparent' : 'surface-key accent-text'
      }`}
    >
      Double
    </motion.button>
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      onClick={() => onSetMult(3)}
      className={`rounded-xl font-bold text-xs border transition-colors whitespace-nowrap ${
        compact ? 'min-h-[42px]' : 'min-h-[46px]'
      } ${
        mult === 3
          ? 'bg-gradient-to-b from-rose-400 to-rose-600 text-white border-rose-300 shadow-md'
          : 'surface-key text-rose-400'
      }`}
    >
      Triple
    </motion.button>
    {onUndo && (
      <motion.button
        type="button"
        whileTap={{ scale: 0.94 }}
        onClick={onUndo}
        disabled={undoDisabled}
        className={`rounded-xl font-bold text-xs bg-amber-950/55 border border-amber-700/55 text-amber-300 disabled:opacity-35 inline-flex items-center justify-center gap-1 whitespace-nowrap ${
          compact ? 'min-h-[42px]' : 'min-h-[46px]'
        }`}
      >
        <RotateCcw className="w-3.5 h-3.5" />
        Undo
      </motion.button>
    )}
  </div>
));

const TURN_SPRING = { type: 'spring' as const, stiffness: 260, damping: 26, mass: 0.85 };
const GLIDE_ZIP_SPRING = { type: 'spring' as const, stiffness: 320, damping: 28, mass: 0.72 };

interface GlidingTurnOverlayProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  turnKey: string | number;
  tone?: 'accent' | 'amber' | 'purple';
  barEdge?: 'top' | 'left';
  lowPower?: boolean;
}

const GlidingTurnOverlay: React.FC<GlidingTurnOverlayProps> = React.memo(({
  containerRef,
  turnKey,
  tone = 'accent',
  barEdge = 'top',
  lowPower = false,
}) => {
  const [rect, setRect] = React.useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [isZipping, setIsZipping] = React.useState(false);
  const prevTurnKeyRef = React.useRef<string | number>(turnKey);
  const zipTimerRef = React.useRef<number | null>(null);

  const measure = React.useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const target = container.querySelector('[data-active-turn="true"]') as HTMLElement | null;
    if (!target) {
      setRect(null);
      return;
    }
    const next = {
      x: target.offsetLeft,
      y: target.offsetTop,
      w: target.offsetWidth,
      h: target.offsetHeight,
    };
    setRect((prev) =>
      prev && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h
        ? prev
        : next
    );
  }, [containerRef]);

  React.useLayoutEffect(() => {
    measure();
  }, [measure, turnKey]);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    let rafId: number | null = null;
    const ro = new ResizeObserver(() => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        measure();
      });
    });
    ro.observe(container);
    return () => {
      ro.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [containerRef, measure]);

  React.useEffect(() => {
    if (lowPower) {
      setIsZipping(false);
      return;
    }
    if (prevTurnKeyRef.current !== turnKey) {
      prevTurnKeyRef.current = turnKey;
      setIsZipping(true);
      if (zipTimerRef.current !== null) window.clearTimeout(zipTimerRef.current);
      zipTimerRef.current = window.setTimeout(() => {
        setIsZipping(false);
        zipTimerRef.current = null;
      }, 115);
    }
  }, [turnKey, lowPower]);

  React.useEffect(() => {
    return () => {
      if (zipTimerRef.current !== null) window.clearTimeout(zipTimerRef.current);
    };
  }, []);

  if (!rect) return null;

  const bgStyle: React.CSSProperties | undefined =
    tone === 'accent'
      ? lowPower
        ? {
            backgroundColor: 'rgba(24, 28, 40, 0.96)',
            boxShadow: 'inset 0 0 0 1px var(--accent-border)',
          }
        : {
            background:
              'radial-gradient(circle at 92% 8%, var(--accent-glow) 0%, transparent 58%), radial-gradient(circle at 6% 94%, var(--accent-glow-2, transparent) 0%, transparent 60%), rgba(24, 28, 40, 0.94)',
            boxShadow: 'inset 0 0 0 1px var(--accent-border)',
          }
      : undefined;

  const fillClass =
    tone === 'amber'
      ? 'bg-gradient-to-br from-amber-500/26 via-amber-950/42 to-[#151822]/94 ring-1 ring-inset ring-amber-400/50'
      : tone === 'purple'
        ? 'bg-gradient-to-br from-purple-500/28 via-purple-950/44 to-[#151822]/94 ring-1 ring-inset ring-purple-400/50'
        : '';

  const barClass =
    tone === 'amber'
      ? lowPower
        ? 'bg-amber-400'
        : 'bg-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.55)]'
      : tone === 'purple'
        ? lowPower
          ? 'bg-purple-400'
          : 'bg-purple-400 shadow-[0_0_16px_rgba(192,132,252,0.55)]'
        : lowPower
          ? 'bg-[var(--accent)]'
          : 'bg-[var(--accent)] shadow-[0_0_16px_var(--accent-glow-strong)]';

  if (lowPower) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-10"
        style={{
          transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`,
          width: rect.w,
          height: rect.h,
        }}
      >
        <div style={bgStyle} className={`w-full h-full relative ${fillClass}`}>
          <span
            className={
              barEdge === 'left'
                ? `absolute inset-y-0 left-0 w-[4px] ${barClass}`
                : `absolute inset-x-0 top-0 h-[3.5px] ${barClass}`
            }
          />
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={false}
      animate={{
        x: rect.x,
        y: rect.y,
      }}
      transition={GLIDE_ZIP_SPRING}
      style={{
        width: rect.w,
        height: rect.h,
      }}
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-10"
    >
      <motion.div
        initial={false}
        animate={{ scale: isZipping ? 0.92 : 1 }}
        transition={{ type: 'spring', stiffness: 460, damping: 28, mass: 0.65 }}
        style={{ ...bgStyle, originX: 0.5, originY: 0.5 }}
        className={`w-full h-full relative ${fillClass}`}
      >
        <span
          className={
            barEdge === 'left'
              ? `absolute inset-y-0 left-0 w-[4px] ${barClass}`
              : `absolute inset-x-0 top-0 h-[3.5px] ${barClass}`
          }
        />
      </motion.div>
    </motion.div>
  );
});

/** Computes balanced flex basis so multi-player roster rows never leave orphan holes */
function getRosterBasisClass(count: number): string {
  if (count <= 3) return 'flex-1 min-w-[28%]';
  if (count === 4) return 'flex-1 min-w-[44%]';
  if (count === 5 || count === 6) return 'flex-1 min-w-[30%]';
  return 'flex-1 min-w-[22%]';
}

/** Scales player card names, scores, and metadata generously when fewer players share the screen */
function getAdaptiveCardScale(count: number) {
  if (count <= 1) {
    return {
      name: 'text-xl sm:text-2xl',
      score: 'text-[76px] sm:text-[90px]',
      sub: 'text-sm',
      dot: 'w-3 h-3',
    };
  }
  if (count === 2) {
    return {
      name: 'text-base sm:text-xl',
      score: 'text-[60px] sm:text-[72px]',
      sub: 'text-xs sm:text-sm',
      dot: 'w-2.5 h-2.5',
    };
  }
  if (count <= 4) {
    return {
      name: 'text-sm sm:text-base',
      score: 'text-4xl sm:text-5xl',
      sub: 'text-xs',
      dot: 'w-2.5 h-2.5',
    };
  }
  if (count <= 6) {
    return {
      name: 'text-xs sm:text-sm',
      score: 'text-3xl sm:text-4xl',
      sub: 'text-[11px]',
      dot: 'w-2 h-2',
    };
  }
  return {
    name: 'text-[11px] sm:text-xs',
    score: 'text-2xl sm:text-3xl',
    sub: 'text-[10px]',
    dot: 'w-2 h-2',
  };
}

export const MatchView: React.FC<MatchViewProps> = React.memo(({
  match,
  shakeKey,
  compact = false,
  playerPreferredDoubles,
  onSetMultiplier,
  onUndo,
  onX01Dart,
  onCricketDart,
  onGolfHoleResult,
  onGolfDart,
  onKillerDart,
  onExtraDart,
  onOpenStats,
  liveLocked = false,
  liveTurnOwnerLabel,
  onOverrideLiveTurn,
  lowPower = false,
}) => {
  const [golfShowStrip, setGolfShowStrip] = React.useState(false);
  const rosterRef = React.useRef<HTMLDivElement | null>(null);

  // =========================================================================
  // X01 — Broadcast Scoreboard + Full-Height Adaptive Input (Zero Dead Gaps)
  // =========================================================================
  if (match.mode === 'x01') {
    const m = match as X01MatchState;
    const isCamden = Boolean(m.camdenClassic);
    const activePlayer = m.players[m.turnIndex];
    const activeIsCamden251 = isCamden && activePlayer.camdenTier === '251';
    const activeBullHunt = activeIsCamden251 && Boolean(activePlayer.camdenBullUnlocked);
    const effectiveDoubleOut = activeIsCamden251 ? false : m.doubleOut;
    const activePrefDouble: PreferredDouble =
      playerPreferredDoubles[activePlayer.id] ?? activePlayer.preferredDouble ?? 'any';
    const dartsLeft = Math.max(1, 3 - m.currentDarts.length) as 1 | 2 | 3;
    const smart = activeBullHunt
      ? {
          primary: m.camdenBull25Allowed ? '25 or BULL to Win!' : 'BULL (50) to Win!',
          alternative: null,
          isBogey: false,
          usedPreferred: false,
          targetToken: 'BULL',
        }
      : activePlayer.opened
        ? getSmartCheckout(activePlayer.score, effectiveDoubleOut, activePrefDouble, dartsLeft)
        : { primary: null, alternative: null, isBogey: false, usedPreferred: false, targetToken: null };
    const turnSum = m.currentDarts.reduce((acc, d) => acc + d.score, 0);
    const hasLegsOrSets = m.legsToWin > 1 || m.setsToWin > 1;
    const activeAvg =
      activePlayer.dartsThrown > 0
        ? ((activePlayer.totalPointsScored / activePlayer.dartsThrown) * 3).toFixed(1)
        : '0.0';
    const isMultiplayerSpotlight = m.players.length >= 3;
    const isCrowdGrid = m.players.length >= 5;
    const isSuperCrowded = m.players.length >= 7;

    const activeStatusText = activeBullHunt
      ? 'Bull Hunt'
      : activePlayer.opened
        ? activeIsCamden251
          ? 'Single Out'
          : 'Open'
        : 'Need Dbl';

    const hintKey = activeBullHunt
      ? 'bull'
      : smart.isBogey
        ? 'bogey'
        : smart.primary
          ? `out_${smart.primary}`
          : `left_${dartsLeft}_${activePlayer.opened}`;

    const renderHintLine = () => (
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={hintKey}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="flex items-center gap-1.5 min-w-0 w-full"
        >
          {activeBullHunt ? (
            <>
              <span className="text-[11px] font-bold text-amber-300 shrink-0">Bull Hunt</span>
              <span className="text-zinc-500" aria-hidden="true">·</span>
              <span className="text-xs font-extrabold text-white truncate">{smart.primary}</span>
            </>
          ) : smart.isBogey ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="text-[11px] font-bold text-rose-300 truncate">Bogey · No 3-dart finish</span>
            </>
          ) : smart.primary ? (
            <>
              <span className="text-[11px] font-bold text-amber-400 shrink-0">
                {activeIsCamden251
                  ? 'Out'
                  : smart.usedPreferred && activePrefDouble !== 'any'
                    ? activePrefDouble
                    : 'Out'}
              </span>
              <span className="text-zinc-500" aria-hidden="true">·</span>
              <span className="text-xs font-extrabold text-white tracking-wide truncate tabular-nums">
                {smart.primary}
              </span>
            </>
          ) : (
            <span className="text-[11px] font-medium text-zinc-400 tabular-nums">
              {activePlayer.opened ? `${dartsLeft} dart${dartsLeft === 1 ? '' : 's'} left` : 'Double in required'}
            </span>
          )}
        </motion.div>
      </AnimatePresence>
    );

    return (
      <div
        key={!lowPower && shakeKey > 0 ? `shake_${shakeKey}` : 'x01_wrap'}
        className={`flex-1 min-h-0 flex flex-col gap-2 ${!lowPower && shakeKey > 0 ? 'animate-bust-shake' : ''}`}
      >
        {/* Unified Broadcast Scoreboard Card — Balanced 50/50 split */}
        <section className="flex-1 min-h-0 surface-card rounded-2xl overflow-hidden flex flex-col">
          {/* Meta row (Camden or Legs/Sets) */}
          {(isCamden || hasLegsOrSets) && (
            <div className="px-3 py-1 bg-white/[0.02] border-b border-white/[0.07] flex items-center justify-between text-[10px] font-semibold tabular-nums">
              {isCamden ? (
                <>
                  <span className="text-amber-300 tracking-wide">
                    The Camden Classic {m.camdenYear || new Date().getFullYear()}
                  </span>
                  <span className="text-zinc-400">
                    {m.camdenBull25Allowed ? '25/Bull finishes' : 'Bull (50) finishes'}
                  </span>
                </>
              ) : (
                <>
                  <span className="accent-text">
                    Set {m.currentSet} · Leg {m.currentLeg}
                  </span>
                  <span className="text-zinc-400">
                    First to {m.legsToWin}L / {m.setsToWin}S
                  </span>
                </>
              )}
            </div>
          )}

          {/* Score Area: Single Hero | 2-Player Gliding Split | 3+ Spotlight + High-Contrast Roster */}
          {m.players.length === 1 ? (
            <button
              type="button"
              onClick={() => onOpenStats?.(activePlayer.id)}
              className="w-full px-4 sm:px-5 flex-1 min-h-0 py-4 flex items-center justify-between gap-3 text-left surface-card-active border-0 rounded-none"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-lg sm:text-xl font-semibold text-zinc-300">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{ backgroundColor: activePlayer.color }}
                  />
                  <span className="truncate text-white font-black">{activePlayer.name}</span>
                  <span className="text-zinc-500">·</span>
                  <span className="text-zinc-400 text-xs sm:text-sm shrink-0">{activeStatusText}</span>
                </div>
                <motion.div
                  key={`${activePlayer.id}_${activeBullHunt ? 'BULL' : activePlayer.score}`}
                  initial={{ scale: 1.12, y: -3 }}
                  animate={{ scale: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                  className={`font-display text-[86px] sm:text-[100px] font-black leading-[0.9] mt-1.5 tabular-nums ${
                    activeBullHunt ? 'text-amber-300' : 'text-white'
                  }`}
                >
                  {activeBullHunt ? 'BULL' : activePlayer.score}
                </motion.div>
              </div>
              <div className="text-right tabular-nums shrink-0 space-y-2.5 pl-3 border-l border-white/[0.08]">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-bold">Average</div>
                  <div className="font-display text-4xl sm:text-5xl font-black text-zinc-100 leading-none mt-0.5">
                    {activeAvg}
                  </div>
                </div>
                {activePlayer.lastTurnScore !== null && (
                  <div className="text-sm text-zinc-400">
                    Last <span className="font-bold text-zinc-200">{activePlayer.lastTurnScore}</span>
                  </div>
                )}
              </div>
            </button>
          ) : m.players.length === 2 ? (
            <div ref={rosterRef} className="relative flex flex-1 min-h-0 divide-x divide-white/[0.08] bg-[#12151d] overflow-hidden">
              <GlidingTurnOverlay
                containerRef={rosterRef}
                turnKey={`${m.turnIndex}_${activePlayer.id}`}
                tone={activeBullHunt ? 'amber' : 'accent'}
                lowPower={lowPower}
              />
              {m.players.map((p, idx) => {
                const isTurn = idx === m.turnIndex;
                const avg =
                  p.dartsThrown > 0 ? ((p.totalPointsScored / p.dartsThrown) * 3).toFixed(1) : '0.0';
                const isTeam = Boolean(p.teamMembers?.length);
                const isHandicap =
                  !isCamden && typeof p.startScore === 'number' && p.startScore !== m.startScore;
                const isP251 = isCamden && p.camdenTier === '251';
                const isPBullHunt = isP251 && Boolean(p.camdenBullUnlocked);
                return (
                  <button
                    key={p.id}
                    data-active-turn={isTurn ? 'true' : undefined}
                    type="button"
                    onClick={() => onOpenStats?.(p.id)}
                    className="relative flex-1 min-w-0 px-4 py-3 flex flex-col justify-center text-left bg-transparent"
                  >
                    <motion.div
                      animate={{
                        scale: isTurn ? 1.05 : 0.95,
                        opacity: isTurn ? 1 : 0.92,
                      }}
                      transition={TURN_SPRING}
                      style={{ originX: 0 }}
                      className="relative z-20"
                    >
                      <div className="flex items-center justify-between gap-1 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ backgroundColor: p.color }}
                          />
                          <span className="font-black text-white truncate text-lg sm:text-xl">
                            {p.name}
                          </span>
                        </div>
                        {hasLegsOrSets ? (
                          <span className="text-xs font-bold text-amber-300 tabular-nums shrink-0">
                            {p.setsWon}·{p.legsWon}
                          </span>
                        ) : isHandicap ? (
                          <span className="text-xs font-semibold text-amber-300 tabular-nums shrink-0">
                            H{p.startScore}
                          </span>
                        ) : null}
                      </div>
                      {isTeam && (
                        <div className="text-[11px] text-zinc-300 truncate mt-0.5">
                          {isTurn
                            ? `Throwing: ${getActiveThrowerName(p)}`
                            : p.teamMembers?.map((tm) => tm.name).join(' · ')}
                        </div>
                      )}
                      <motion.div
                        key={`${p.id}_${isPBullHunt ? 'BULL' : p.score}`}
                        initial={{ scale: 1.14, y: -3 }}
                        animate={{ scale: 1, y: 0 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                        className={`font-display font-black leading-[0.9] mt-2 tabular-nums text-[68px] sm:text-[82px] ${
                          isPBullHunt ? 'text-amber-300' : 'text-white'
                        }`}
                      >
                        {isPBullHunt ? 'BULL' : p.score}
                      </motion.div>
                      <div className="mt-2.5 flex items-center justify-between text-xs sm:text-sm text-zinc-200 tabular-nums">
                        <span>
                          Avg <span className="font-bold text-white">{avg}</span>
                        </span>
                        <span className="font-semibold">
                          {isPBullHunt
                            ? `${p.camdenBullDarts || 0} tries`
                            : p.lastTurnScore !== null
                              ? `Last ${p.lastTurnScore}`
                              : p.opened
                                ? isP251
                                  ? 'Sgl Out'
                                  : 'Open'
                                : 'Dbl In'}
                        </span>
                      </div>
                    </motion.div>
                  </button>
                );
              })}
            </div>
          ) : !isCrowdGrid ? (
            /* 3–4 Players: Fixed-Order Vertical Stack with Smooth Gliding Highlight */
            <div ref={rosterRef} className="relative flex-1 min-h-0 flex flex-col divide-y divide-white/[0.08] bg-[#12151d] overflow-hidden">
              <GlidingTurnOverlay
                containerRef={rosterRef}
                turnKey={`${m.turnIndex}_${activePlayer.id}`}
                tone={activeBullHunt ? 'amber' : 'accent'}
                barEdge="left"
                lowPower={lowPower}
              />
              {m.players.map((p, idx) => {
                const isTurn = idx === m.turnIndex;
                const avg =
                  p.dartsThrown > 0 ? ((p.totalPointsScored / p.dartsThrown) * 3).toFixed(1) : '0.0';
                const isP251 = isCamden && p.camdenTier === '251';
                const isPBullHunt = isP251 && Boolean(p.camdenBullUnlocked);
                const statusStr = isPBullHunt
                  ? 'Bull Hunt'
                  : p.lastTurnScore !== null
                    ? `Last ${p.lastTurnScore}`
                    : p.opened
                      ? isP251
                        ? 'Sgl Out'
                        : 'Open'
                      : 'Dbl In';
                return (
                  <button
                    key={p.id}
                    data-active-turn={isTurn ? 'true' : undefined}
                    type="button"
                    onClick={() => onOpenStats?.(p.id)}
                    className="relative flex-1 min-h-0 w-full px-4 py-2 flex items-center justify-between gap-3 text-left bg-transparent"
                  >
                    <motion.div
                      animate={{ scale: isTurn ? 1.045 : 0.96, opacity: isTurn ? 1 : 0.92 }}
                      transition={TURN_SPRING}
                      style={{ originX: 0 }}
                      className="relative z-20 flex-1 min-w-0 space-y-1"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-sm shrink-0"
                          style={{ backgroundColor: p.color }}
                        />
                        <span className="text-lg sm:text-xl font-black text-white truncate leading-tight">
                          {p.name}
                        </span>
                        {p.teamMembers?.length ? (
                          <span className="text-[11px] font-semibold text-zinc-300 truncate">
                            · {isTurn ? getActiveThrowerName(p) : p.teamMembers.map((tm) => tm.name).join(' · ')}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-3 text-xs font-semibold text-zinc-300 tabular-nums">
                        <span>
                          Avg <span className="text-white font-bold">{avg}</span>
                        </span>
                        <span>{statusStr}</span>
                        {hasLegsOrSets && (
                          <span className="text-amber-300 font-bold">
                            {p.setsWon}·{p.legsWon}
                          </span>
                        )}
                      </div>
                      {isTurn && (
                        <div className="max-w-[170px] pt-0.5">
                          <RoundProgressBar
                            current={Math.max(0, (p.startScore || m.startScore) - p.score)}
                            max={Math.max(1, p.startScore || m.startScore)}
                          />
                        </div>
                      )}
                    </motion.div>

                    <motion.div
                      animate={{ scale: isTurn ? 1.06 : 0.95 }}
                      transition={TURN_SPRING}
                      style={{ originX: 1 }}
                      className="relative z-20 shrink-0 pl-3 border-l border-white/[0.1] text-right"
                    >
                      <motion.div
                        key={`${p.id}_${isPBullHunt ? 'BULL' : p.score}`}
                        initial={{ scale: 1.14, y: -2 }}
                        animate={{ scale: 1, y: 0 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                        className={`font-display text-[42px] sm:text-[50px] font-black leading-[0.88] tabular-nums ${
                          isPBullHunt ? 'text-amber-300' : 'text-white'
                        }`}
                      >
                        {isPBullHunt ? 'BULL' : p.score}
                      </motion.div>
                    </motion.div>
                  </button>
                );
              })}
            </div>
          ) : (
            /* 5+ Players (up to 8+): Shrink & Glide Spotlight + Fixed-Order Gliding Roster */
            <div className="flex-1 min-h-0 flex flex-col">
              <div className={`relative overflow-hidden ${isSuperCrowded ? 'flex-[0.7] min-h-[76px]' : 'flex-[0.84] min-h-[88px]'}`}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.button
                    key={activePlayer.id}
                    type="button"
                    initial={{ opacity: 0, x: 56, scale: 0.92 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: -56, scale: 0.92 }}
                    transition={GLIDE_ZIP_SPRING}
                    onClick={() => onOpenStats?.(activePlayer.id)}
                    style={
                      activeBullHunt
                        ? undefined
                        : {
                            background:
                              'radial-gradient(circle at 92% 8%, var(--accent-glow) 0%, transparent 58%), radial-gradient(circle at 6% 94%, var(--accent-glow-2, transparent) 0%, transparent 60%), rgba(21, 24, 34, 0.94)',
                          }
                    }
                    className={`absolute inset-0 w-full h-full px-4 ${
                      isSuperCrowded ? 'py-2' : 'py-2.5'
                    } text-left flex items-center gap-3.5 ${
                      activeBullHunt
                        ? 'bg-amber-950/40 shadow-[inset_0_3.5px_0_#fbbf24]'
                        : 'shadow-[inset_0_3.5px_0_var(--accent)]'
                    }`}
                  >
                    <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-sm shrink-0"
                          style={{ backgroundColor: activePlayer.color }}
                        />
                        <span className="text-xl sm:text-2xl font-black text-white truncate leading-tight">
                          {activePlayer.name}
                        </span>
                        <span className="text-[11px] font-semibold text-zinc-200 shrink-0 whitespace-nowrap">
                          ·{' '}
                          {activePlayer.teamMembers?.length
                            ? getActiveThrowerName(activePlayer)
                            : activeStatusText}
                        </span>
                      </div>

                      <div className="flex items-center gap-4 tabular-nums">
                        <div>
                          <div className="text-[9px] uppercase tracking-wider text-zinc-300 font-bold leading-none">
                            Avg
                          </div>
                          <div className="text-base sm:text-lg font-extrabold text-white leading-tight mt-0.5">
                            {activeAvg}
                          </div>
                        </div>
                        {activePlayer.lastTurnScore !== null && (
                          <div>
                            <div className="text-[9px] uppercase tracking-wider text-zinc-300 font-bold leading-none">
                              Last
                            </div>
                            <div className="text-base sm:text-lg font-extrabold text-white leading-tight mt-0.5">
                              {activePlayer.lastTurnScore}
                            </div>
                          </div>
                        )}
                        {hasLegsOrSets && (
                          <div>
                            <div className="text-[9px] uppercase tracking-wider text-amber-300 font-bold leading-none">
                              Sets·Legs
                            </div>
                            <div className="text-base sm:text-lg font-extrabold text-amber-300 leading-tight mt-0.5">
                              {activePlayer.setsWon}·{activePlayer.legsWon}
                            </div>
                          </div>
                        )}
                        {!isCamden &&
                          typeof activePlayer.startScore === 'number' &&
                          activePlayer.startScore !== m.startScore && (
                            <div>
                              <div className="text-[9px] uppercase tracking-wider text-amber-300 font-bold leading-none">
                                Hcp
                              </div>
                              <div className="text-base sm:text-lg font-extrabold text-amber-300 leading-tight mt-0.5">
                                {activePlayer.startScore}
                              </div>
                            </div>
                          )}
                      </div>

                      <RoundProgressBar
                        current={Math.max(
                          0,
                          (activePlayer.startScore || m.startScore) - activePlayer.score
                        )}
                        max={Math.max(1, activePlayer.startScore || m.startScore)}
                      />
                    </div>

                    <div className="shrink-0 pl-3.5 border-l border-white/[0.12] flex flex-col items-end justify-center">
                      <motion.div
                        key={`${activePlayer.id}_${activeBullHunt ? 'BULL' : activePlayer.score}`}
                        initial={{ scale: 1.15, y: -2 }}
                        animate={{ scale: 1, y: 0 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                        className={`font-display ${
                          isSuperCrowded
                            ? 'text-[56px] sm:text-[64px]'
                            : 'text-[66px] sm:text-[74px]'
                        } font-black leading-[0.88] tabular-nums ${
                          activeBullHunt ? 'text-amber-300' : 'text-white'
                        }`}
                      >
                        {activeBullHunt ? 'BULL' : activePlayer.score}
                      </motion.div>
                    </div>
                  </motion.button>
                </AnimatePresence>
              </div>

              {/* Fixed-Order Balanced Roster — Highlight Shrinks & Zips Across All Players */}
              <div ref={rosterRef} className="relative flex-1 min-h-0 flex flex-wrap gap-px bg-white/[0.08] border-t border-white/[0.08] overflow-hidden">
                <GlidingTurnOverlay
                  containerRef={rosterRef}
                  turnKey={`${m.turnIndex}_${activePlayer.id}`}
                  tone={activeBullHunt ? 'amber' : 'accent'}
                  lowPower={lowPower}
                />
                {m.players.map((p, idx) => {
                  const isTurn = idx === m.turnIndex;
                  const isPBullHunt = isCamden && p.camdenTier === '251' && Boolean(p.camdenBullUnlocked);
                  const avg =
                    p.dartsThrown > 0 ? ((p.totalPointsScored / p.dartsThrown) * 3).toFixed(0) : '0';
                  return (
                    <button
                      key={p.id}
                      data-active-turn={isTurn ? 'true' : undefined}
                      type="button"
                      onClick={() => onOpenStats?.(p.id)}
                      className={`${getRosterBasisClass(m.players.length)} bg-[#12151d] hover:bg-[#191d28] active:bg-[#1f2431] px-2.5 ${
                        isSuperCrowded ? 'py-1' : 'py-1.5'
                      } text-left flex flex-col justify-center min-w-0`}
                    >
                      <motion.div
                        animate={{ scale: isTurn ? 1.04 : 0.96, opacity: isTurn ? 1 : 0.92 }}
                        transition={TURN_SPRING}
                        style={{ originX: 0 }}
                        className="relative z-20"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: p.color }}
                          />
                          <span className="text-xs font-bold text-zinc-100 truncate">
                            {p.name}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-1 mt-0.5 tabular-nums">
                          <motion.span
                            key={`${p.id}_${isPBullHunt ? 'BULL' : p.score}`}
                            initial={{ scale: 1.1 }}
                            animate={{ scale: 1 }}
                            transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                            className={`font-display ${
                              isSuperCrowded ? 'text-2xl sm:text-[26px]' : 'text-[26px] sm:text-3xl'
                            } font-extrabold leading-none ${
                              isPBullHunt ? 'text-amber-300' : isTurn ? 'accent-text' : 'text-white'
                            }`}
                          >
                            {isPBullHunt ? 'BULL' : p.score}
                          </motion.span>
                          <span className="text-[11px] text-zinc-300 font-semibold">{avg}</span>
                        </div>
                      </motion.div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Integrated Live Turn Strip */}
          <div className="shrink-0 px-3 py-2 border-t border-white/[0.08] bg-[#0d0f14]/85 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <DartSlotRow slots={m.currentDarts.map((d) => d.label)} compact={isMultiplayerSpotlight || compact} />
                <div className="flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-[10px] font-semibold text-zinc-400">
                    {activeBullHunt ? 'Target' : 'Turn'}
                  </span>
                  <motion.span
                    key={activeBullHunt ? 'bull' : turnSum}
                    initial={{ scale: 1.18 }}
                    animate={{ scale: 1 }}
                    className={`font-display text-2xl font-black leading-none ${
                      activeBullHunt ? 'text-amber-300' : 'accent-text'
                    }`}
                  >
                    {activeBullHunt ? 'BULL' : turnSum}
                  </motion.span>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-zinc-400 tabular-nums whitespace-nowrap shrink-0">
                {dartsLeft} left
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 min-h-[18px]">
              {renderHintLine()}
            </div>
          </div>
        </section>

        {/* Full-Height Keypad Input Area */}
        <LiveKeypadGate
          locked={liveLocked}
          ownerLabel={liveTurnOwnerLabel}
          onOverride={onOverrideLiveTurn}
          className="flex-1 min-h-0 flex flex-col gap-1.5"
        >
          <div className="shrink-0">
            <MultiplierRow
              mult={m.multiplier}
              onSetMult={onSetMultiplier}
              onUndo={onUndo}
              undoDisabled={m.undoStack.length === 0}
              compact={compact}
            />
          </div>
          <div className="flex-1 min-h-0 grid grid-cols-5 auto-rows-fr gap-1.5">
            {NUMBERS_1_TO_20.map((num) => {
              const armedScore = m.multiplier > 1 ? num * m.multiplier : null;
              return (
                <motion.button
                  key={num}
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={() => onX01Dart(num)}
                  className={`surface-key keypad-btn rounded-xl flex flex-col items-center justify-center tabular-nums transition-colors ${
                    activeBullHunt
                      ? 'text-zinc-500 opacity-70'
                      : m.multiplier === 3
                        ? 'border-rose-500/45 text-white bg-rose-950/20'
                        : m.multiplier === 2
                          ? 'accent-border text-white'
                          : 'text-white'
                  }`}
                >
                  <span className="font-display text-2xl sm:text-[28px] font-extrabold leading-none">
                    {num}
                  </span>
                  {armedScore !== null && !activeBullHunt && (
                    <motion.span
                      key={`${num}_${m.multiplier}`}
                      initial={{ opacity: 0, y: 3, scale: 0.85 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.14 }}
                      className={`text-[10px] font-bold leading-none mt-1 ${
                        m.multiplier === 3 ? 'text-rose-300' : 'accent-text'
                      }`}
                    >
                      {m.multiplier === 3 ? 'T' : 'D'}{num} · {armedScore}
                    </motion.span>
                  )}
                </motion.button>
              );
            })}
          </div>
          <div className="shrink-0 grid grid-cols-3 gap-1.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => onX01Dart(0, 1)}
              className="surface-key keypad-btn px-2 rounded-xl text-zinc-300 font-bold text-xs min-h-[50px] sm:min-h-[54px] whitespace-nowrap"
            >
              Miss (0)
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => onX01Dart(25, 1)}
              className={`keypad-btn px-2 rounded-xl font-bold text-xs min-h-[50px] sm:min-h-[54px] whitespace-nowrap ${
                activeBullHunt && m.camdenBull25Allowed
                  ? 'bg-amber-400 border border-amber-200 text-zinc-950 shadow-lg shadow-amber-500/25'
                  : 'bg-emerald-950/75 border border-emerald-600/55 text-emerald-300'
              }`}
            >
              Outer Bull (25)
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => onX01Dart(25, 2)}
              className={`keypad-btn px-2 rounded-xl font-bold text-xs min-h-[50px] sm:min-h-[54px] whitespace-nowrap ${
                activeBullHunt
                  ? 'bg-amber-400 border border-amber-200 text-zinc-950 shadow-lg shadow-amber-500/25'
                  : 'bg-rose-950/80 border border-rose-600/65 text-rose-300'
              }`}
            >
              Bullseye (50)
            </motion.button>
          </div>
        </LiveKeypadGate>
      </div>
    );
  }

  // =========================================================================
  // CRICKET — Unified Marks Board + Full-Height Adaptive Input
  // =========================================================================
  if (match.mode === 'cricket') {
    const m = match as CricketMatchState;
    const denseMarks = m.players.length >= 4;
    const activePlayer = m.players[m.turnIndex];

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-2">
        {/* Unified Scoreboard + Marks Matrix */}
        <section className="surface-card rounded-2xl overflow-hidden flex flex-col flex-[1.08] min-h-0">
          {/* Player Points Row */}
          <div ref={rosterRef} className="relative flex flex-wrap gap-px bg-white/[0.08] border-b border-white/[0.08] shrink-0 overflow-hidden">
            <GlidingTurnOverlay
              containerRef={rosterRef}
              turnKey={`${m.turnIndex}_${activePlayer.id}`}
              lowPower={lowPower}
            />
            {m.players.map((p, idx) => {
              const isTurn = idx === m.turnIndex;
              const hasHcp = typeof p.startingMarks === 'number' && p.startingMarks > 0;
              return (
                <button
                  key={p.id}
                  data-active-turn={isTurn ? 'true' : undefined}
                  type="button"
                  onClick={() => onOpenStats?.(p.id)}
                  className="flex-1 min-w-[20%] px-2 py-2 text-center bg-[#12151d]"
                >
                  <motion.div
                    animate={{ scale: isTurn ? 1.06 : 0.94, opacity: isTurn ? 1 : 0.92 }}
                    transition={TURN_SPRING}
                    style={{ originX: 0.5 }}
                    className="relative z-20"
                  >
                    <div className="font-black text-white truncate text-xs sm:text-sm">
                      {p.name}
                    </div>
                    {hasHcp && <div className="text-[9px] text-amber-300">+{p.startingMarks} mark</div>}
                    <motion.div
                      key={p.points}
                      initial={{ scale: 1.15 }}
                      animate={{ scale: 1 }}
                      className={`font-display font-extrabold tabular-nums leading-tight text-[26px] ${
                        isTurn ? 'accent-text' : 'text-white'
                      }`}
                    >
                      {p.points}
                    </motion.div>
                  </motion.div>
                </button>
              );
            })}
          </div>

          {/* Target Marks Grid */}
          <div className="flex flex-col divide-y divide-white/[0.07] flex-1 min-h-0">
            {m.targets.map((t) => {
              const allClosed = m.players.every((pl) => pl.marks[t] >= 3);
              return (
                <div
                  key={t}
                  className={`grid items-center px-2 flex-1 min-h-[30px] ${
                    allClosed ? 'opacity-35 bg-[#0a0b0e]/60' : ''
                  }`}
                  style={{ gridTemplateColumns: `52px repeat(${m.players.length}, minmax(0, 1fr))` }}
                >
                  <div
                    className={`font-display ${denseMarks ? 'text-base' : 'text-lg'} font-bold text-center tabular-nums ${
                      allClosed ? 'line-through text-zinc-500' : 'text-white'
                    }`}
                  >
                    {t === 25 ? 'BULL' : t}
                  </div>
                  {m.players.map((p, pIdx) => (
                    <div
                      key={p.id}
                      className={`h-full flex items-center justify-center rounded-md transition-colors duration-300 ${
                        pIdx === m.turnIndex ? 'bg-white/[0.06]' : ''
                      }`}
                    >
                      <CricketMark count={p.marks[t]} dense={denseMarks} />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>

          {/* Turn Strip */}
          <div className="shrink-0 px-3 py-1.5 border-t border-white/[0.08] bg-[#0d0f14]/85 flex items-center justify-between gap-2">
            <DartSlotRow slots={m.currentDarts} compact />
            <span className="text-xs font-bold text-white truncate">
              {activePlayer.teamMembers?.length
                ? getActiveThrowerName(activePlayer)
                : activePlayer.name}
            </span>
          </div>
        </section>

        {/* Bottom Input Area */}
        <LiveKeypadGate
          locked={liveLocked}
          ownerLabel={liveTurnOwnerLabel}
          onOverride={onOverrideLiveTurn}
          className="flex-[0.92] min-h-0 flex flex-col gap-1.5"
        >
          <div className="shrink-0">
            <MultiplierRow
              mult={m.multiplier}
              onSetMult={onSetMultiplier}
              onUndo={onUndo}
              undoDisabled={m.undoStack.length === 0}
              compact={compact}
            />
          </div>
          <div className="flex-1 min-h-0 grid grid-cols-4 auto-rows-fr gap-1.5">
            {[20, 19, 18, 17, 16, 15].map((num) => (
              <motion.button
                key={num}
                type="button"
                whileTap={{ scale: 0.93 }}
                onClick={() => onCricketDart(num)}
                className="surface-key keypad-btn rounded-xl text-white font-display text-2xl sm:text-3xl font-extrabold flex items-center justify-center tabular-nums"
              >
                {num}
              </motion.button>
            ))}
            <motion.button
              type="button"
              whileTap={{ scale: 0.93 }}
              onClick={() => onCricketDart(25)}
              className="keypad-btn rounded-xl bg-rose-950/80 border border-rose-600/60 text-rose-300 font-bold text-sm sm:text-base flex items-center justify-center"
            >
              Bull
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.93 }}
              onClick={() => onCricketDart(0)}
              className="surface-key keypad-btn rounded-xl text-zinc-400 font-bold text-xs sm:text-sm flex items-center justify-center"
            >
              Miss
            </motion.button>
          </div>
        </LiveKeypadGate>
      </div>
    );
  }

  // =========================================================================
  // GOLF — Unified Hole & Standings Card + Full-Height Scoring Deck
  // =========================================================================
  if (match.mode === 'golf') {
    const m = match as GolfMatchState;
    const activePool = getGolfActivePlayers(m);
    const activePlayer = activePool[m.turnIndex] || activePool[0];
    const hole = m.currentHole;
    const isPlayoff1920 = m.playoffMode === '19_20';
    const isSuddenDeath = m.playoffMode === 'sudden_death';
    const dartLabels = { D: 'DBL', T: 'TRP', S: 'SGL', M: 'MISS' };

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-2">
        <section className="flex-1 min-h-0 surface-card rounded-2xl overflow-hidden flex flex-col">
          <div className="shrink-0 px-3.5 py-2.5 bg-white/[0.02] border-b border-white/[0.08] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="text-[11px] font-bold text-amber-400 whitespace-nowrap">
                  {isSuddenDeath ? 'Sudden Death' : isPlayoff1920 ? 'Playoff' : 'Hole'}
                </span>
                <motion.span
                  key={isSuddenDeath ? `sd_${m.suddenDeathRound}` : `h_${hole}`}
                  initial={{ opacity: 0, y: -6, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  className="font-display text-3xl sm:text-4xl font-black text-white leading-none tabular-nums"
                >
                  {isSuddenDeath ? `SD #${m.suddenDeathRound}` : `#${hole}/${isPlayoff1920 ? 20 : 18}`}
                </motion.span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setGolfShowStrip((v) => !v)}
                  className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 text-[10px] font-bold text-zinc-200 whitespace-nowrap"
                >
                  {golfShowStrip ? 'Hide card' : 'Scorecard'}
                </button>
                <div className="text-right leading-tight">
                  <div className="text-xs font-bold accent-text">Par 3</div>
                  <div className="text-[10px] text-zinc-400">
                    {isSuddenDeath ? 'Any target' : `Aim ${hole}`}
                  </div>
                </div>
              </div>
            </div>
            {!isSuddenDeath && <RoundProgressBar current={hole} max={isPlayoff1920 ? 20 : 18} />}
          </div>

          {m.players.length <= 2 ? (
            /* 1–2 Players: Bold Broadcast Split with Gliding Shrink & Zip Highlight */
            <div ref={rosterRef} className="relative flex-1 min-h-0 flex divide-x divide-white/[0.08] bg-[#12151d] overflow-hidden">
              <GlidingTurnOverlay
                containerRef={rosterRef}
                turnKey={`${m.turnIndex}_${activePlayer.id}`}
                lowPower={lowPower}
              />
              {m.players.map((p) => {
                const isContender = activePool.some((ap) => ap.id === p.id);
                const isTurn = isContender && activePool[m.turnIndex]?.id === p.id;
                const completed = p.holes.filter((v) => v !== null).length;
                const diff = p.totalStrokes - completed * 3;
                const totalHoles = isPlayoff1920 ? 20 : 18;
                return (
                  <button
                    key={p.id}
                    data-active-turn={isTurn ? 'true' : undefined}
                    type="button"
                    onClick={() => onOpenStats?.(p.id)}
                    className="flex-1 min-w-0 px-4 py-4 flex flex-col justify-center gap-3 text-left bg-transparent"
                  >
                    <motion.div
                      animate={{
                        scale: m.players.length === 1 ? 1 : isTurn ? 1.045 : 0.95,
                        opacity: !isContender && m.playoffMode !== 'regulation' ? 0.45 : isTurn ? 1 : 0.92,
                      }}
                      transition={TURN_SPRING}
                      style={{ originX: 0 }}
                      className="relative z-20 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                          <span
                            className={`font-black text-white truncate ${
                              m.players.length === 1 ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl'
                            }`}
                          >
                            {p.name}
                          </span>
                        </div>
                        {Boolean(p.handicap) && (
                          <span className="text-xs font-bold text-amber-300 shrink-0 tabular-nums">
                            {p.handicap! > 0 ? `+${p.handicap}` : p.handicap}
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline justify-between gap-2 tabular-nums">
                        <motion.div
                          key={`${p.id}_${p.totalStrokes}`}
                          initial={{ scale: 1.16, y: -3 }}
                          animate={{ scale: 1, y: 0 }}
                          transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                          className={`font-display font-black text-white leading-[0.88] ${
                            m.players.length === 1
                              ? 'text-[88px] sm:text-[104px]'
                              : 'text-[66px] sm:text-[78px]'
                          }`}
                        >
                          {p.totalStrokes}
                        </motion.div>
                        <div
                          className={`font-display font-black leading-none ${
                            m.players.length === 1 ? 'text-4xl sm:text-5xl' : 'text-3xl sm:text-4xl'
                          } ${
                            diff < 0 ? 'accent-text' : diff > 0 ? 'text-rose-400' : 'text-zinc-200'
                          }`}
                        >
                          {completed === 0 ? 'E' : formatGolfRel(diff)}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-semibold text-zinc-200 tabular-nums">
                          <span>{completed}/{totalHoles} holes</span>
                          <span>{diff < 0 ? 'Under par' : diff > 0 ? 'Over par' : 'Even par'}</span>
                        </div>
                        <RoundProgressBar current={completed} max={totalHoles} />
                      </div>
                    </motion.div>
                  </button>
                );
              })}
            </div>
          ) : (
            /* 3+ Players: Fixed-Height Standings + Unclipped Shrink & Zip Highlight */
            <div ref={rosterRef} className="relative flex-1 min-h-0 flex flex-col divide-y divide-white/[0.08] bg-[#12151d] overflow-hidden">
              <GlidingTurnOverlay
                containerRef={rosterRef}
                turnKey={`${m.turnIndex}_${activePlayer.id}`}
                barEdge="left"
                lowPower={lowPower}
              />
              {m.players.map((p) => {
                const isContender = activePool.some((ap) => ap.id === p.id);
                const isTurn = isContender && activePool[m.turnIndex]?.id === p.id;
                const completed = p.holes.filter((v) => v !== null).length;
                const diff = p.totalStrokes - completed * 3;
                const isFew = m.players.length <= 4;
                const isMid = m.players.length <= 6;
                return (
                  <button
                    key={p.id}
                    data-active-turn={isTurn ? 'true' : undefined}
                    type="button"
                    onClick={() => onOpenStats?.(p.id)}
                    className={`flex-1 min-h-0 w-full flex items-center justify-between gap-3 pl-4 pr-4 text-left bg-transparent ${
                      isFew ? 'py-2' : 'py-1'
                    }`}
                  >
                    <motion.div
                      animate={{
                        scale: isTurn ? 1.04 : 0.96,
                        opacity: !isContender && m.playoffMode !== 'regulation' ? 0.45 : isTurn ? 1 : 0.92,
                      }}
                      transition={TURN_SPRING}
                      style={{ originX: 0 }}
                      className={`relative z-20 flex-1 min-w-0 ${isFew ? 'space-y-1' : 'space-y-0.5'}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`${isFew || isTurn ? 'w-2.5 h-2.5' : 'w-2 h-2'} rounded-full shrink-0`}
                          style={{ backgroundColor: p.color }}
                        />
                        <span
                          className={`font-black text-white truncate leading-tight ${
                            isFew ? 'text-lg sm:text-xl' : isMid ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
                          }`}
                        >
                          {p.name}
                        </span>
                        {Boolean(p.handicap) && (
                          <span className="text-[10px] font-bold text-amber-300 shrink-0 tabular-nums">
                            {p.handicap! > 0 ? `+${p.handicap}` : p.handicap}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className={`${isFew ? 'text-xs' : 'text-[10px]'} font-semibold text-zinc-200 tabular-nums shrink-0`}>
                          {completed}/18
                        </span>
                        <div className="flex-1 max-w-[140px]">
                          <RoundProgressBar current={completed} max={isPlayoff1920 ? 20 : 18} />
                        </div>
                      </div>
                    </motion.div>

                    <motion.div
                      animate={{
                        scale: isTurn ? 1.05 : 0.96,
                        opacity: !isContender && m.playoffMode !== 'regulation' ? 0.45 : isTurn ? 1 : 0.92,
                      }}
                      transition={TURN_SPRING}
                      style={{ originX: 1 }}
                      className="relative z-20 shrink-0 flex items-baseline gap-3 tabular-nums"
                    >
                      <motion.div
                        key={`${p.id}_${p.totalStrokes}`}
                        initial={{ scale: 1.16, y: -2 }}
                        animate={{ scale: 1, y: 0 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                        className={`font-display font-black text-white leading-none ${
                          isFew
                            ? 'text-[40px] sm:text-5xl'
                            : isMid
                              ? 'text-3xl sm:text-4xl'
                              : 'text-2xl sm:text-3xl'
                        }`}
                      >
                        {p.totalStrokes}
                      </motion.div>
                      <div
                        className={`font-display font-black text-right ${
                          isFew ? 'text-xl sm:text-2xl min-w-[40px]' : isMid ? 'text-base sm:text-lg min-w-[34px]' : 'text-sm min-w-[28px]'
                        } ${
                          diff < 0 ? 'accent-text' : diff > 0 ? 'text-rose-400' : 'text-zinc-200'
                        }`}
                      >
                        {completed === 0 ? 'E' : formatGolfRel(diff)}
                      </div>
                    </motion.div>
                  </button>
                );
              })}
            </div>
          )}

          <AnimatePresence initial={false}>
            {golfShowStrip && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="shrink-0 overflow-hidden border-t border-white/[0.08] bg-[#0d0f14]/85"
              >
                <div className="p-2 overflow-x-auto no-scrollbar">
              <div className="flex gap-1 min-w-max">
                {(isPlayoff1920 ? NUMBERS_1_TO_20 : NUMBERS_1_TO_18).map((hNum) => {
                  const val = activePlayer.holes[hNum - 1];
                  const isCurr = !isSuddenDeath && hNum === hole;
                  return (
                    <div
                      key={hNum}
                      className={`w-8 rounded-lg border text-center py-1 tabular-nums ${
                        isCurr ? 'border-amber-400 bg-amber-950/60' : 'border-white/[0.08] bg-[#0a0b0e]'
                      }`}
                    >
                      <div className="text-[10px] text-zinc-500">{hNum}</div>
                      <div
                        className={`text-xs font-bold ${
                          val === 1
                            ? 'text-amber-400'
                            : val === 2
                              ? 'accent-text'
                              : val === 3
                                ? 'text-white'
                                : val === 5
                                  ? 'text-rose-400'
                                  : 'text-zinc-700'
                        }`}
                      >
                        {val ?? '-'}
                      </div>
                    </div>
                  );
                })}
              </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Full-Height Golf Input Deck */}
        <LiveKeypadGate
          locked={liveLocked}
          ownerLabel={liveTurnOwnerLabel}
          onOverride={onOverrideLiveTurn}
          className="flex-1 min-h-0 flex flex-col gap-2"
        >
          <div className="shrink-0 surface-card rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                style={{ backgroundColor: activePlayer.color }}
              >
                {getInitials(activePlayer.name)}
              </div>
              <span className="text-xs font-bold text-white truncate">{activePlayer.name}</span>
              {m.inputMode === 'darts' && (
                <DartSlotRow slots={m.currentDarts.map((c) => dartLabels[c])} compact />
              )}
            </div>
            <button
              type="button"
              onClick={onUndo}
              disabled={m.undoStack.length === 0}
              className="px-3 rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 text-xs font-bold disabled:opacity-35 inline-flex items-center gap-1 min-h-[38px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undo
            </button>
          </div>

          {m.inputMode === 'hole' ? (
            <div className="flex-1 min-h-0 grid grid-cols-2 auto-rows-fr gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onGolfHoleResult(1)}
                className="p-4 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 text-zinc-950 text-left flex flex-col justify-between"
              >
                <div className="text-xs font-bold uppercase tracking-wide opacity-80">Double</div>
                <div>
                  <div className="font-display text-4xl font-black leading-none tabular-nums">1 (-2)</div>
                  <div className="text-xs font-semibold opacity-80 mt-1">Hole in one</div>
                </div>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onGolfHoleResult(2)}
                className="p-4 rounded-2xl accent-btn text-left flex flex-col justify-between"
              >
                <div className="text-xs font-bold uppercase tracking-wide opacity-85">Triple</div>
                <div>
                  <div className="font-display text-4xl font-black leading-none tabular-nums">2 (-1)</div>
                  <div className="text-xs font-semibold opacity-85 mt-1">Birdie</div>
                </div>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onGolfHoleResult(3)}
                className="surface-key p-4 rounded-2xl text-white text-left flex flex-col justify-between"
              >
                <div className="text-xs font-bold uppercase tracking-wide text-zinc-400">Single</div>
                <div>
                  <div className="font-display text-4xl font-black leading-none tabular-nums">3 (E)</div>
                  <div className="text-xs text-zinc-400 mt-1">Par</div>
                </div>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onGolfHoleResult(5)}
                className="p-4 rounded-2xl bg-rose-950/85 border border-rose-700/65 text-rose-100 text-left flex flex-col justify-between"
              >
                <div className="text-xs font-bold uppercase tracking-wide text-rose-300">Miss</div>
                <div>
                  <div className="font-display text-4xl font-black leading-none tabular-nums">5 (+2)</div>
                  <div className="text-xs text-rose-300 mt-1">Double bogey</div>
                </div>
              </motion.button>
            </div>
          ) : (
            <div className="flex-1 min-h-0 grid grid-cols-2 auto-rows-fr gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onGolfDart('D')}
                className="keypad-btn rounded-2xl bg-amber-400 text-zinc-950 font-bold p-4 flex flex-col justify-between text-left"
              >
                <span className="text-xs uppercase tracking-wide opacity-80">Double</span>
                <span className="font-display text-3xl font-black">Hole in One</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onGolfDart('T')}
                className="keypad-btn rounded-2xl accent-btn font-bold p-4 flex flex-col justify-between text-left"
              >
                <span className="text-xs uppercase tracking-wide opacity-85">Triple</span>
                <span className="font-display text-3xl font-black">Birdie (2)</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onGolfDart('S')}
                className="surface-key keypad-btn rounded-2xl text-white font-bold p-4 flex flex-col justify-between text-left"
              >
                <span className="text-xs uppercase tracking-wide text-zinc-400">Single</span>
                <span className="font-display text-3xl font-black">Par (3)</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onGolfDart('M')}
                className="keypad-btn rounded-2xl bg-rose-900 text-rose-100 font-bold p-4 flex flex-col justify-between text-left"
              >
                <span className="text-xs uppercase tracking-wide text-rose-300">Miss</span>
                <span className="font-display text-3xl font-black">Double Bogey</span>
              </motion.button>
            </div>
          )}
        </LiveKeypadGate>
      </div>
    );
  }

  // =========================================================================
  // KILLER — Broadcast Spotlight + Balanced Roster + Full-Height Input
  // =========================================================================
  if (match.mode === 'killer') {
    const m = match as KillerMatchState;
    const activePlayer = m.players[m.turnIndex];
    const isCrowdGrid = m.players.length >= 5;

    return (
      <div
        key={!lowPower && shakeKey > 0 ? `kshake_${shakeKey}` : 'killer_wrap'}
        className={`flex-1 min-h-0 flex flex-col gap-2 ${!lowPower && shakeKey > 0 ? 'animate-bust-shake' : ''}`}
      >
        <section className="flex-1 min-h-0 surface-card rounded-2xl overflow-hidden flex flex-col">
          {m.players.length <= 2 ? (
            <div ref={rosterRef} className="relative flex flex-1 min-h-0 divide-x divide-white/[0.08] bg-[#12151d] overflow-hidden">
              <GlidingTurnOverlay
                containerRef={rosterRef}
                turnKey={`${m.turnIndex}_${activePlayer.id}`}
                tone="purple"
                lowPower={lowPower}
              />
              {m.players.map((p, idx) => {
                const isTurn = idx === m.turnIndex;
                const isDead = p.lives <= 0;
                return (
                  <button
                    key={p.id}
                    data-active-turn={isTurn && !isDead ? 'true' : undefined}
                    type="button"
                    onClick={() => onOpenStats?.(p.id)}
                    className={`flex-1 min-w-0 px-4 py-3 flex flex-col justify-center text-left ${
                      isDead ? 'bg-[#111319]/60' : 'bg-transparent'
                    }`}
                  >
                    <motion.div
                      animate={{
                        scale: isDead ? 0.94 : isTurn ? 1.045 : 0.95,
                        opacity: isDead ? 0.42 : isTurn ? 1 : 0.92,
                      }}
                      transition={TURN_SPRING}
                      style={{ originX: 0 }}
                      className="relative z-20"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-white truncate text-lg sm:text-xl">
                          {p.name}
                        </span>
                        <span className="font-display font-black text-amber-300 tabular-nums leading-none text-4xl sm:text-5xl">
                          #{p.targetNum}
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-3">
                        {isDead ? (
                          <span className="inline-flex items-center gap-1 text-sm font-bold text-zinc-400">
                            <Skull className="w-4 h-4" /> Out
                          </span>
                        ) : (
                          <motion.span
                            key={`${p.id}_${p.lives}`}
                            initial={{ scale: 1.2 }}
                            animate={{ scale: 1 }}
                            transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                            className="inline-flex items-center gap-1.5 text-xl sm:text-2xl font-black text-rose-400 tabular-nums"
                          >
                            <Heart className="w-6 h-6 fill-rose-500 text-rose-500" />
                            {p.lives}
                          </motion.span>
                        )}
                        <span className={`text-sm font-bold ${p.isKiller ? 'text-purple-300' : 'text-zinc-300'}`}>
                          {p.isKiller ? 'Killer' : 'Need Dbl'}
                        </span>
                      </div>
                    </motion.div>
                  </button>
                );
              })}
            </div>
          ) : !isCrowdGrid ? (
            /* 3–4 Players: Fixed-Order Vertical Stack with Unclipped Shrink & Zip Highlight */
            <div ref={rosterRef} className="relative flex-1 min-h-0 flex flex-col divide-y divide-white/[0.08] bg-[#12151d] overflow-hidden">
              <GlidingTurnOverlay
                containerRef={rosterRef}
                turnKey={`${m.turnIndex}_${activePlayer.id}`}
                tone="purple"
                barEdge="left"
                lowPower={lowPower}
              />
              {m.players.map((p, idx) => {
                const isTurn = idx === m.turnIndex;
                const isDead = p.lives <= 0;
                return (
                  <button
                    key={p.id}
                    data-active-turn={isTurn && !isDead ? 'true' : undefined}
                    type="button"
                    onClick={() => onOpenStats?.(p.id)}
                    className={`flex-1 min-h-0 w-full px-4 py-2 flex items-center justify-between gap-3 text-left ${
                      isDead ? 'bg-[#111319]/60' : 'bg-transparent'
                    }`}
                  >
                    <motion.div
                      animate={{
                        scale: isDead ? 0.94 : isTurn ? 1.04 : 0.96,
                        opacity: isDead ? 0.42 : isTurn ? 1 : 0.93,
                      }}
                      transition={TURN_SPRING}
                      style={{ originX: 0 }}
                      className="relative z-20 flex-1 min-w-0"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-lg sm:text-xl font-black text-white truncate">
                          {p.name}
                        </span>
                        <span className={`text-xs shrink-0 ${p.isKiller ? 'text-purple-300 font-bold' : 'text-zinc-300'}`}>
                          · {isDead ? 'Out' : p.isKiller ? 'Killer' : 'Need Dbl'}
                        </span>
                      </div>
                      <motion.div
                        key={`${p.id}_${p.lives}`}
                        initial={{ scale: 1.18 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                        className="mt-1 inline-flex items-center gap-1.5 text-sm sm:text-base font-bold text-rose-400 tabular-nums"
                      >
                        {isDead ? (
                          <span className="inline-flex items-center gap-1 text-zinc-400">
                            <Skull className="w-4 h-4" /> Eliminated
                          </span>
                        ) : (
                          <>
                            <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                            {p.lives} lives
                          </>
                        )}
                      </motion.div>
                    </motion.div>
                    <motion.div
                      animate={{
                        scale: isTurn && !isDead ? 1.06 : 0.95,
                        opacity: isDead ? 0.42 : isTurn ? 1 : 0.93,
                      }}
                      transition={TURN_SPRING}
                      style={{ originX: 1 }}
                      className="relative z-20 shrink-0 pl-3 border-l border-white/[0.1]"
                    >
                      <span className="font-display text-4xl sm:text-5xl font-black text-amber-300 tabular-nums leading-none">
                        #{p.targetNum}
                      </span>
                    </motion.div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="relative overflow-hidden flex-[0.82] min-h-[78px]">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.button
                    key={activePlayer.id}
                    type="button"
                    initial={{ opacity: 0, x: 56, scale: 0.92 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: -56, scale: 0.92 }}
                    transition={GLIDE_ZIP_SPRING}
                    onClick={() => onOpenStats?.(activePlayer.id)}
                    className="absolute inset-0 w-full h-full px-4 py-2.5 bg-purple-950/45 shadow-[inset_0_3.5px_0_#c084fc] flex items-center gap-3.5 text-left"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xl sm:text-2xl font-black text-white truncate">
                          {activePlayer.name}
                        </span>
                        <span className={`text-xs shrink-0 ${activePlayer.isKiller ? 'text-purple-300 font-bold' : 'text-zinc-200'}`}>
                          · {activePlayer.isKiller ? 'Killer' : 'Need Double'}
                        </span>
                      </div>
                      <motion.div
                        key={`${activePlayer.id}_${activePlayer.lives}`}
                        initial={{ scale: 1.18 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                        className="mt-1 inline-flex items-center gap-1.5 text-base sm:text-lg font-bold text-rose-400 tabular-nums"
                      >
                        <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                        {activePlayer.lives} lives
                      </motion.div>
                    </div>
                    <div className="shrink-0 pl-3.5 border-l border-white/[0.12]">
                      <span className="font-display text-5xl sm:text-6xl font-black text-amber-300 tabular-nums leading-none">
                        #{activePlayer.targetNum}
                      </span>
                    </div>
                  </motion.button>
                </AnimatePresence>
              </div>
              <div ref={rosterRef} className="relative flex-1 min-h-0 flex flex-wrap gap-px bg-white/[0.08] border-t border-white/[0.08] overflow-hidden">
                <GlidingTurnOverlay
                  containerRef={rosterRef}
                  turnKey={`${m.turnIndex}_${activePlayer.id}`}
                  tone="purple"
                  lowPower={lowPower}
                />
                {m.players.map((p, idx) => {
                  const isTurn = idx === m.turnIndex;
                  const isDead = p.lives <= 0;
                  return (
                    <button
                      key={p.id}
                      data-active-turn={isTurn && !isDead ? 'true' : undefined}
                      type="button"
                      onClick={() => onOpenStats?.(p.id)}
                      className={`${getRosterBasisClass(m.players.length)} ${
                        isDead ? 'bg-[#111319]' : 'bg-[#12151d]'
                      } px-2.5 py-1.5 text-left flex flex-col justify-center min-w-0`}
                    >
                      <motion.div
                        animate={{ scale: isTurn && !isDead ? 1.04 : 0.96, opacity: isDead ? 0.42 : isTurn ? 1 : 0.93 }}
                        transition={TURN_SPRING}
                        style={{ originX: 0 }}
                        className="relative z-20"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-zinc-100 truncate">{p.name}</span>
                          <span className="text-sm font-extrabold text-amber-300 tabular-nums">#{p.targetNum}</span>
                        </div>
                        <div className="flex items-center justify-between mt-0.5 text-[11px]">
                          <span className="text-rose-400 font-bold tabular-nums">
                            {isDead ? 'Out' : `♥ ${p.lives}`}
                          </span>
                          <span className={p.isKiller ? 'text-purple-300 font-bold' : 'text-zinc-300'}>
                            {p.isKiller ? 'K' : 'Dbl'}
                          </span>
                        </div>
                      </motion.div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="shrink-0 px-3 py-1.5 border-t border-white/[0.08] bg-[#0d0f14]/85 flex items-center justify-between gap-2">
            <DartSlotRow slots={m.currentDarts} compact />
            <span className="text-xs font-bold text-white truncate">{activePlayer.name}</span>
          </div>
        </section>

        <LiveKeypadGate
          locked={liveLocked}
          ownerLabel={liveTurnOwnerLabel}
          onOverride={onOverrideLiveTurn}
          className="flex-1 min-h-0 flex flex-col gap-1.5"
        >
          <div className="shrink-0">
            <MultiplierRow
              mult={m.multiplier}
              onSetMult={onSetMultiplier}
              onUndo={onUndo}
              undoDisabled={m.undoStack.length === 0}
              compact={compact}
            />
          </div>
          <div className="flex-1 min-h-0 grid grid-cols-5 auto-rows-fr gap-1.5">
            {NUMBERS_1_TO_20.map((num) => {
              const owner = m.players.find((pl) => pl.targetNum === num && pl.lives > 0);
              return (
                <motion.button
                  key={num}
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={() => onKillerDart(num)}
                  className={`keypad-btn rounded-xl border text-center flex flex-col items-center justify-center px-1 ${
                    owner
                      ? 'surface-key border-purple-500/45 text-white'
                      : 'bg-[#0b0c10]/60 border-white/[0.06] text-zinc-600'
                  }`}
                >
                  <div className="font-display text-xl sm:text-2xl font-extrabold leading-none tabular-nums">
                    {num}
                  </div>
                  <div className="text-[9px] font-semibold truncate w-full mt-1 text-purple-300 leading-none">
                    {owner ? owner.name.split(' ')[0] : '—'}
                  </div>
                </motion.button>
              );
            })}
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => onKillerDart(0)}
            className="shrink-0 surface-key keypad-btn w-full rounded-xl text-zinc-300 font-bold text-xs min-h-[48px]"
          >
            Miss / Other Number
          </motion.button>
        </LiveKeypadGate>
      </div>
    );
  }

  const m = match as ExtraMatchState;
  const activePlayer = m.players[m.turnIndex];

  // =========================================================================
  // CLOCK — Broadcast Target Spotlight + Full-Height Action Buttons
  // =========================================================================
  if (m.mode === 'clock') {
    const targetNum = activePlayer.clockStep <= 20 ? activePlayer.clockStep : 25;
    const targetText = targetNum === 25 ? 'BULL' : String(targetNum);
    const allowSkips = m.clockDoubleTripleSkips !== false;
    const isCrowdGrid = m.players.length >= 5;

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-2">
        <section className="flex-1 min-h-0 surface-card rounded-2xl overflow-hidden flex flex-col">
          {m.players.length <= 2 ? (
            <div ref={rosterRef} className="relative flex-1 min-h-0 flex divide-x divide-white/[0.08] bg-[#12151d] overflow-hidden">
              <GlidingTurnOverlay
                containerRef={rosterRef}
                turnKey={`${m.turnIndex}_${activePlayer.id}`}
                lowPower={lowPower}
              />
              {m.players.map((p, idx) => {
                const isTurn = idx === m.turnIndex;
                return (
                  <button
                    key={p.id}
                    data-active-turn={isTurn ? 'true' : undefined}
                    type="button"
                    onClick={() => onOpenStats?.(p.id)}
                    className="flex-1 min-w-0 px-4 py-3 text-left flex flex-col justify-center bg-transparent"
                  >
                    <motion.div
                      animate={{ scale: isTurn ? 1.045 : 0.95, opacity: isTurn ? 1 : 0.92 }}
                      transition={TURN_SPRING}
                      style={{ originX: 0 }}
                      className="relative z-20 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-black text-white truncate text-lg sm:text-xl">
                          {p.name}
                        </span>
                        {typeof p.handicapStart === 'number' && p.handicapStart > 1 && (
                          <span className="text-[10px] font-bold text-amber-300">#{p.handicapStart}</span>
                        )}
                      </div>
                      <motion.div
                        key={`${p.id}_${p.clockStep}`}
                        initial={{ scale: 1.15, y: -3 }}
                        animate={{ scale: 1, y: 0 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                        className={`font-display font-black tabular-nums leading-none text-6xl sm:text-7xl ${
                          isTurn ? 'accent-text' : 'text-white'
                        }`}
                      >
                        {p.clockStep <= 20 ? p.clockStep : 'BULL'}
                      </motion.div>
                      <RoundProgressBar current={Math.min(p.clockStep, 21) - 1} max={20} />
                    </motion.div>
                  </button>
                );
              })}
            </div>
          ) : !isCrowdGrid ? (
            /* 3–4 Players: Fixed-Order Vertical Stack with Unclipped Shrink & Zip Highlight */
            <div ref={rosterRef} className="relative flex-1 min-h-0 flex flex-col divide-y divide-white/[0.08] bg-[#12151d] overflow-hidden">
              <GlidingTurnOverlay
                containerRef={rosterRef}
                turnKey={`${m.turnIndex}_${activePlayer.id}`}
                barEdge="left"
                lowPower={lowPower}
              />
              {m.players.map((p, idx) => {
                const isTurn = idx === m.turnIndex;
                const pTargetText = p.clockStep <= 20 ? String(p.clockStep) : 'BULL';
                return (
                  <button
                    key={p.id}
                    data-active-turn={isTurn ? 'true' : undefined}
                    type="button"
                    onClick={() => onOpenStats?.(p.id)}
                    className="flex-1 min-h-0 w-full px-4 py-2 flex items-center justify-between gap-3 text-left bg-transparent"
                  >
                    <motion.div
                      animate={{ scale: isTurn ? 1.04 : 0.96, opacity: isTurn ? 1 : 0.93 }}
                      transition={TURN_SPRING}
                      style={{ originX: 0 }}
                      className="relative z-20 flex-1 min-w-0 space-y-1"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-lg sm:text-xl font-black text-white truncate">
                          {p.name}
                        </span>
                        <span className="text-xs font-semibold text-zinc-300 tabular-nums shrink-0">
                          · Step {Math.min(p.clockStep, 21)}/21
                        </span>
                      </div>
                      <div className="max-w-[160px]">
                        <RoundProgressBar current={Math.min(p.clockStep, 21) - 1} max={20} />
                      </div>
                    </motion.div>
                    <motion.div
                      animate={{ scale: isTurn ? 1.06 : 0.95 }}
                      transition={TURN_SPRING}
                      style={{ originX: 1 }}
                      className="relative z-20 shrink-0 pl-3 border-l border-white/[0.1]"
                    >
                      <motion.div
                        key={`${p.id}_${pTargetText}`}
                        initial={{ scale: 1.15, y: -2 }}
                        animate={{ scale: 1, y: 0 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                        className={`font-display text-4xl sm:text-5xl font-black tabular-nums leading-none ${
                          isTurn ? 'accent-text' : 'text-white'
                        }`}
                      >
                        {pTargetText}
                      </motion.div>
                    </motion.div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="relative overflow-hidden flex-[0.82] min-h-[80px]">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.button
                    key={activePlayer.id}
                    type="button"
                    initial={{ opacity: 0, x: 56, scale: 0.92 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: -56, scale: 0.92 }}
                    transition={GLIDE_ZIP_SPRING}
                    onClick={() => onOpenStats?.(activePlayer.id)}
                    style={{
                      background:
                        'radial-gradient(circle at 92% 8%, var(--accent-glow) 0%, transparent 58%), radial-gradient(circle at 6% 94%, var(--accent-glow-2, transparent) 0%, transparent 60%), rgba(21, 24, 34, 0.94)',
                    }}
                    className="absolute inset-0 w-full h-full px-4 py-2.5 shadow-[inset_0_3.5px_0_var(--accent)] text-left flex items-center gap-3.5"
                  >
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div>
                        <div className="text-xl sm:text-2xl font-black text-white truncate leading-tight">
                          {activePlayer.name}
                        </div>
                        <div className="text-[11px] font-semibold text-zinc-200 tabular-nums">
                          Step {Math.min(activePlayer.clockStep, 21)} of 21
                        </div>
                      </div>
                      <RoundProgressBar current={Math.min(activePlayer.clockStep, 21) - 1} max={20} />
                    </div>
                    <div className="shrink-0 pl-3.5 border-l border-white/[0.12]">
                      <motion.div
                        key={`${activePlayer.id}_${targetText}`}
                        initial={{ scale: 1.16, y: -3 }}
                        animate={{ scale: 1, y: 0 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                        className="font-display text-6xl sm:text-7xl font-black accent-text tabular-nums leading-none"
                      >
                        {targetText}
                      </motion.div>
                    </div>
                  </motion.button>
                </AnimatePresence>
              </div>
              <div ref={rosterRef} className="relative flex-1 min-h-0 flex flex-wrap gap-px bg-white/[0.08] border-t border-white/[0.08] overflow-hidden">
                <GlidingTurnOverlay
                  containerRef={rosterRef}
                  turnKey={`${m.turnIndex}_${activePlayer.id}`}
                  lowPower={lowPower}
                />
                {m.players.map((p, idx) => {
                  const isTurn = idx === m.turnIndex;
                  return (
                    <button
                      key={p.id}
                      data-active-turn={isTurn ? 'true' : undefined}
                      type="button"
                      onClick={() => onOpenStats?.(p.id)}
                      className={`${getRosterBasisClass(m.players.length)} bg-[#12151d] px-2.5 py-1.5 text-left flex flex-col justify-center min-w-0`}
                    >
                      <motion.div
                        animate={{ scale: isTurn ? 1.04 : 0.96, opacity: isTurn ? 1 : 0.93 }}
                        transition={TURN_SPRING}
                        style={{ originX: 0 }}
                        className="relative z-20"
                      >
                        <div className="text-xs font-bold text-zinc-100 truncate">{p.name}</div>
                        <div
                          className={`font-display text-[26px] sm:text-3xl font-extrabold tabular-nums leading-none mt-0.5 ${
                            isTurn ? 'accent-text' : 'text-white'
                          }`}
                        >
                          {p.clockStep <= 20 ? p.clockStep : 'BULL'}
                        </div>
                      </motion.div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="shrink-0 px-3.5 py-2 border-t border-white/[0.08] bg-[#0d0f14]/85 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white truncate">
              Aim {targetText}
            </span>
            <DartSlotRow slots={m.currentDarts} compact />
          </div>
        </section>

        <LiveKeypadGate
          locked={liveLocked}
          ownerLabel={liveTurnOwnerLabel}
          onOverride={onOverrideLiveTurn}
          className="flex-1 min-h-0 flex flex-col gap-2"
        >
          {targetNum === 25 ? (
            <div className="flex-1 min-h-0 grid grid-cols-2 gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onExtraDart(25, 1)}
                className="surface-key keypad-btn rounded-2xl text-zinc-100 font-display text-2xl font-black flex items-center justify-center"
              >
                Single Bull
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onExtraDart(25, 2)}
                className="keypad-btn rounded-2xl bg-rose-950/80 border border-rose-600/70 text-rose-200 font-display text-2xl font-black flex items-center justify-center"
              >
                Double Bull
              </motion.button>
            </div>
          ) : (
            <div className="flex-1 min-h-0 grid grid-cols-1 gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onExtraDart(targetNum, 1)}
                className="surface-key keypad-btn rounded-2xl text-white flex items-center justify-between px-5"
              >
                <span className="font-display text-3xl font-black">Single {targetText}</span>
                <span className="font-display text-2xl font-extrabold text-zinc-300 tabular-nums">+1</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onExtraDart(targetNum, 2)}
                className="keypad-btn rounded-2xl accent-soft accent-text flex items-center justify-between px-5"
              >
                <span className="font-display text-3xl font-black">Double {targetText}</span>
                <span className="font-display text-2xl font-extrabold tabular-nums">
                  {allowSkips ? '+2' : '+1'}
                </span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onExtraDart(targetNum, 3)}
                className="keypad-btn rounded-2xl bg-rose-950/75 border border-rose-600/60 text-rose-300 flex items-center justify-between px-5"
              >
                <span className="font-display text-3xl font-black">Triple {targetText}</span>
                <span className="font-display text-2xl font-extrabold tabular-nums">
                  {allowSkips ? '+3' : '+1'}
                </span>
              </motion.button>
            </div>
          )}
          <div className="shrink-0 grid grid-cols-3 gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onExtraDart(0, 1)}
              className="col-span-2 surface-key keypad-btn rounded-xl text-zinc-200 font-bold text-sm min-h-[52px]"
            >
              Miss
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onUndo}
              disabled={m.undoStack.length === 0}
              className="keypad-btn rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-sm disabled:opacity-35 min-h-[52px] inline-flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undo
            </motion.button>
          </div>
        </LiveKeypadGate>
      </div>
    );
  }

  // =========================================================================
  // BOB'S 27 — Unified Header + Balanced Roster + Full-Height Hit/Miss
  // =========================================================================
  if (m.mode === 'bobs27') {
    const targetNum = m.round <= 20 ? m.round : 25;
    const label = targetNum === 25 ? 'D-Bull' : `D${targetNum}`;
    const value = targetNum === 25 ? 50 : targetNum * 2;

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-2">
        <section className="flex-1 min-h-0 surface-card rounded-2xl overflow-hidden flex flex-col">
          <div className="shrink-0 px-3.5 py-2.5 bg-white/[0.02] border-b border-white/[0.08] space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-bold accent-text whitespace-nowrap">
                Round {m.round} / {m.maxRounds}
              </span>
              <motion.span
                key={`bobs_${m.round}`}
                initial={{ opacity: 0, y: -5, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className="font-display text-3xl sm:text-4xl font-black text-white tabular-nums"
              >
                {label} <span className="text-xl text-zinc-400">({value})</span>
              </motion.span>
            </div>
            <RoundProgressBar current={m.round} max={m.maxRounds} />
          </div>
          <div
            ref={rosterRef}
            className={`relative flex-1 min-h-0 flex overflow-hidden ${
              m.players.length <= 2 ? 'divide-x divide-white/[0.08] bg-[#12151d]' : 'flex-wrap gap-px bg-white/[0.08]'
            }`}
          >
            <GlidingTurnOverlay
              containerRef={rosterRef}
              turnKey={`${m.turnIndex}_${activePlayer.id}`}
              lowPower={lowPower}
            />
            {m.players.map((p, idx) => {
              const isTurn = idx === m.turnIndex;
              const scale = getAdaptiveCardScale(m.players.length);
              return (
                <button
                  key={p.id}
                  data-active-turn={isTurn ? 'true' : undefined}
                  type="button"
                  onClick={() => onOpenStats?.(p.id)}
                  className={`px-3.5 py-2.5 text-left flex flex-col justify-center min-w-0 ${
                    m.players.length <= 2
                      ? 'flex-1 bg-transparent'
                      : `${getRosterBasisClass(m.players.length)} bg-[#12151d]`
                  }`}
                >
                  <motion.div
                    animate={{ scale: isTurn ? 1.045 : 0.95, opacity: isTurn ? 1 : 0.93 }}
                    transition={TURN_SPRING}
                    style={{ originX: 0 }}
                    className="relative z-20 flex flex-col gap-1"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`${scale.dot} rounded-sm shrink-0`} style={{ backgroundColor: p.color }} />
                      <span className={`${scale.name} font-black text-white truncate`}>{p.name}</span>
                    </div>
                    <motion.div
                      key={`${p.id}_${p.score}`}
                      initial={{ scale: 1.15, y: -2 }}
                      animate={{ scale: 1, y: 0 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                      className={`font-display ${scale.score} font-black tabular-nums leading-[0.9] ${
                        p.score < 0 ? 'text-rose-400' : isTurn ? 'accent-text' : 'text-white'
                      }`}
                    >
                      {p.score}
                    </motion.div>
                  </motion.div>
                </button>
              );
            })}
          </div>
          <div className="shrink-0 px-3.5 py-2 border-t border-white/[0.08] bg-[#0d0f14]/85 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white truncate">{activePlayer.name}</span>
            <DartSlotRow slots={m.currentDarts} compact />
          </div>
        </section>

        <LiveKeypadGate
          locked={liveLocked}
          ownerLabel={liveTurnOwnerLabel}
          onOverride={onOverrideLiveTurn}
          className="flex-1 min-h-0 flex flex-col gap-2"
        >
          <div className="flex-1 min-h-0 grid grid-cols-1 gap-2">
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => onExtraDart(targetNum, 2)}
              className="rounded-2xl accent-btn flex flex-col items-center justify-center p-4"
            >
              <span className="font-display text-4xl font-black">Hit {label}</span>
              <span className="text-sm font-bold opacity-85 mt-1 tabular-nums">+{value} points</span>
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => onExtraDart(0, 1)}
              className="surface-key rounded-2xl text-zinc-200 flex flex-col items-center justify-center p-4"
            >
              <span className="font-display text-4xl font-black">Miss</span>
              <span className="text-sm text-zinc-400 mt-1 tabular-nums">−{value} if 0/3 darts hit</span>
            </motion.button>
          </div>
          <button
            type="button"
            onClick={onUndo}
            disabled={m.undoStack.length === 0}
            className="shrink-0 w-full rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-sm disabled:opacity-35 min-h-[50px] inline-flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            Undo
          </button>
        </LiveKeypadGate>
      </div>
    );
  }

  // =========================================================================
  // SHANGHAI — Unified Header + Balanced Roster + Bigger Live Score Worm
  // =========================================================================
  if (m.mode === 'shanghai') {
    const targetNum = m.round;
    const scale = getAdaptiveCardScale(m.players.length);

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-2">
        <section className="flex-[1.32] min-h-0 surface-card rounded-2xl overflow-hidden flex flex-col">
          <div className="shrink-0 px-3.5 py-2 bg-white/[0.02] border-b border-white/[0.08] space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-bold accent-text whitespace-nowrap">
                Round {m.round} / {m.maxRounds}
              </span>
              <motion.span
                key={`sh_${m.round}`}
                initial={{ opacity: 0, y: -5, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className="font-display text-3xl sm:text-4xl font-black text-white tabular-nums leading-none"
              >
                Target {targetNum}
              </motion.span>
            </div>
            <RoundProgressBar current={m.round} max={m.maxRounds} />
          </div>
          <div
            ref={rosterRef}
            className={`relative flex-[0.82] min-h-0 flex overflow-hidden ${
              m.players.length <= 2 ? 'divide-x divide-white/[0.08] bg-[#12151d]' : 'flex-wrap gap-px bg-white/[0.08]'
            }`}
          >
            <GlidingTurnOverlay
              containerRef={rosterRef}
              turnKey={`${m.turnIndex}_${activePlayer.id}`}
              lowPower={lowPower}
            />
            {m.players.map((p, idx) => {
              const isTurn = idx === m.turnIndex;
              return (
                <button
                  key={p.id}
                  data-active-turn={isTurn ? 'true' : undefined}
                  type="button"
                  onClick={() => onOpenStats?.(p.id)}
                  className={`px-3.5 py-1.5 text-left flex flex-col justify-center min-w-0 ${
                    m.players.length <= 2
                      ? 'flex-1 bg-transparent'
                      : `${getRosterBasisClass(m.players.length)} bg-[#12151d]`
                  }`}
                >
                  <motion.div
                    animate={{ scale: isTurn ? 1.045 : 0.95, opacity: isTurn ? 1 : 0.93 }}
                    transition={TURN_SPRING}
                    style={{ originX: 0 }}
                    className="relative z-20"
                  >
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`${scale.dot} rounded-sm shrink-0`} style={{ backgroundColor: p.color }} />
                        <span className={`${scale.name} font-black text-white truncate`}>{p.name}</span>
                      </div>
                      {typeof p.handicapStart === 'number' && p.handicapStart !== 0 && (
                        <span className="text-[10px] font-bold text-amber-300 shrink-0 tabular-nums">
                          {p.handicapStart > 0 ? `+${p.handicapStart}` : p.handicapStart}
                        </span>
                      )}
                    </div>
                    <motion.div
                      key={`${p.id}_${p.score}`}
                      initial={{ scale: 1.15, y: -2 }}
                      animate={{ scale: 1, y: 0 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                      className={`font-display ${scale.score} font-black tabular-nums leading-[0.9] mt-0.5 ${
                        isTurn ? 'accent-text' : 'text-white'
                      }`}
                    >
                      {p.score}
                    </motion.div>
                  </motion.div>
                </button>
              );
            })}
          </div>
          <div className="flex-[1.18] min-h-[148px] max-h-[196px] p-1.5 border-t border-white/[0.08] bg-[#0a0c10]/65 flex flex-col">
            <ScoreWormChart series={m.players} title="Live Score Worm" fill compact lowPower={lowPower} />
          </div>
          <div className="shrink-0 px-3.5 py-1.5 border-t border-white/[0.08] bg-[#0d0f14]/85 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white truncate">{activePlayer.name}</span>
            <DartSlotRow slots={m.currentDarts} compact />
          </div>
        </section>

        <LiveKeypadGate
          locked={liveLocked}
          ownerLabel={liveTurnOwnerLabel}
          onOverride={onOverrideLiveTurn}
          className="flex-[0.68] min-h-0 flex flex-col gap-1.5"
        >
          <div className="flex-1 min-h-0 grid grid-cols-2 auto-rows-fr gap-1.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onExtraDart(targetNum, 1)}
              className="surface-key keypad-btn rounded-2xl text-white flex flex-col items-center justify-center p-2"
            >
              <span className="font-display text-2xl sm:text-3xl font-black leading-none">Single</span>
              <span className="text-xs font-bold text-zinc-400 mt-1 tabular-nums">+{targetNum} pts</span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onExtraDart(targetNum, 2)}
              className="keypad-btn rounded-2xl accent-soft accent-text flex flex-col items-center justify-center p-2"
            >
              <span className="font-display text-2xl sm:text-3xl font-black leading-none">Double</span>
              <span className="text-xs font-bold opacity-85 mt-1 tabular-nums">+{targetNum * 2} pts</span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onExtraDart(targetNum, 3)}
              className="keypad-btn rounded-2xl bg-rose-950/75 border border-rose-600/60 text-rose-300 flex flex-col items-center justify-center p-2"
            >
              <span className="font-display text-2xl sm:text-3xl font-black leading-none">Triple</span>
              <span className="text-xs font-bold opacity-85 mt-1 tabular-nums">+{targetNum * 3} pts</span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onExtraDart(0, 1)}
              className="surface-key keypad-btn rounded-2xl text-zinc-300 flex flex-col items-center justify-center p-2"
            >
              <span className="font-display text-2xl sm:text-3xl font-black leading-none">Miss</span>
              <span className="text-xs text-zinc-400 mt-1 tabular-nums">−{targetNum} if 0/3</span>
            </motion.button>
          </div>
          <button
            type="button"
            onClick={onUndo}
            disabled={m.undoStack.length === 0}
            className="shrink-0 w-full rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-sm disabled:opacity-35 min-h-[44px] inline-flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            Undo
          </button>
        </LiveKeypadGate>
      </div>
    );
  }

  // =========================================================================
  // BERMUDA TRIANGLE — Unified Header + Balanced Roster + Bigger Score Worm
  // =========================================================================
  if (m.mode === 'bermuda') {
    const target = m.berTargets[m.round - 1];
    const isAnyDouble = target === 'DOUBLE';
    const isAnyTriple = target === 'TRIPLE';
    const isBull = target === 25;
    const isWideGrid = isAnyDouble || isAnyTriple;
    const targetLabel = isAnyDouble ? 'Any Double' : isAnyTriple ? 'Any Triple' : isBull ? 'Bull' : String(target);
    const scale = getAdaptiveCardScale(m.players.length);

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-2">
        <section className={`${isWideGrid ? 'flex-[1.02]' : 'flex-[1.32]'} min-h-0 surface-card rounded-2xl overflow-hidden flex flex-col`}>
          <div className="shrink-0 px-3.5 py-2 bg-white/[0.02] border-b border-white/[0.08] space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-bold accent-text whitespace-nowrap">
                Round {m.round} / {m.maxRounds}
              </span>
              <motion.span
                key={`ber_${m.round}`}
                initial={{ opacity: 0, y: -5, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className="font-display text-3xl sm:text-4xl font-black text-white leading-none"
              >
                {targetLabel}
              </motion.span>
            </div>
            <RoundProgressBar current={m.round} max={m.maxRounds} />
          </div>
          <div
            ref={rosterRef}
            className={`relative ${isWideGrid ? 'flex-1' : 'flex-[0.82]'} min-h-0 flex overflow-hidden ${
              m.players.length <= 2 ? 'divide-x divide-white/[0.08] bg-[#12151d]' : 'flex-wrap gap-px bg-white/[0.08]'
            }`}
          >
            <GlidingTurnOverlay
              containerRef={rosterRef}
              turnKey={`${m.turnIndex}_${activePlayer.id}`}
              lowPower={lowPower}
            />
            {m.players.map((p, idx) => {
              const isTurn = idx === m.turnIndex;
              return (
                <button
                  key={p.id}
                  data-active-turn={isTurn ? 'true' : undefined}
                  type="button"
                  onClick={() => onOpenStats?.(p.id)}
                  className={`px-3.5 py-1.5 text-left flex flex-col justify-center min-w-0 ${
                    m.players.length <= 2
                      ? 'flex-1 bg-transparent'
                      : `${getRosterBasisClass(m.players.length)} bg-[#12151d]`
                  }`}
                >
                  <motion.div
                    animate={{ scale: isTurn ? 1.045 : 0.95, opacity: isTurn ? 1 : 0.93 }}
                    transition={TURN_SPRING}
                    style={{ originX: 0 }}
                    className="relative z-20"
                  >
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`${scale.dot} rounded-sm shrink-0`} style={{ backgroundColor: p.color }} />
                        <span className={`${scale.name} font-black text-white truncate`}>{p.name}</span>
                      </div>
                      {typeof p.handicapStart === 'number' && p.handicapStart !== 0 && (
                        <span className="text-[10px] font-bold text-amber-300 shrink-0 tabular-nums">
                          +{p.handicapStart}
                        </span>
                      )}
                    </div>
                    <motion.div
                      key={`${p.id}_${p.score}`}
                      initial={{ scale: 1.15, y: -2 }}
                      animate={{ scale: 1, y: 0 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                      className={`font-display ${scale.score} font-black tabular-nums leading-[0.9] mt-0.5 ${
                        isTurn ? 'accent-text' : 'text-white'
                      }`}
                    >
                      {p.score}
                    </motion.div>
                  </motion.div>
                </button>
              );
            })}
          </div>
          <div className={`${isWideGrid ? 'shrink-0 h-[120px] sm:h-[134px]' : 'flex-[1.18] min-h-[148px] max-h-[196px]'} p-1.5 border-t border-white/[0.08] bg-[#0a0c10]/65 flex flex-col`}>
            <ScoreWormChart series={m.players} title="Live Score Worm" fill compact lowPower={lowPower} />
          </div>
          <div className="shrink-0 px-3.5 py-1.5 border-t border-white/[0.08] bg-[#0d0f14]/85 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white truncate">{activePlayer.name}</span>
            <DartSlotRow slots={m.currentDarts} compact />
          </div>
        </section>

        <LiveKeypadGate
          locked={liveLocked}
          ownerLabel={liveTurnOwnerLabel}
          onOverride={onOverrideLiveTurn}
          className={`${isWideGrid ? 'flex-[0.98]' : 'flex-[0.68]'} min-h-0 flex flex-col gap-1.5`}
        >
          {isAnyDouble || isAnyTriple ? (
            <div className="flex-1 min-h-0 flex flex-col gap-1.5">
              <div className="flex-1 min-h-0 grid grid-cols-5 auto-rows-fr gap-1.5">
                {NUMBERS_1_TO_20.map((num) => (
                  <motion.button
                    key={num}
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => onExtraDart(num, isAnyDouble ? 2 : 3)}
                    className={`surface-key keypad-btn rounded-xl font-display text-xl sm:text-2xl font-extrabold flex items-center justify-center tabular-nums ${
                      isAnyDouble ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {isAnyDouble ? 'D' : 'T'}{num}
                  </motion.button>
                ))}
              </div>
              <div className={`shrink-0 grid ${isAnyDouble ? 'grid-cols-2' : 'grid-cols-1'} gap-1.5`}>
                {isAnyDouble && (
                  <button
                    type="button"
                    onClick={() => onExtraDart(25, 2)}
                    className="keypad-btn rounded-xl bg-rose-950/75 border border-rose-600/70 text-rose-200 font-bold text-xs min-h-[48px]"
                  >
                    D-Bull (+50)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onExtraDart(0, 1)}
                  className="surface-key keypad-btn rounded-xl text-zinc-300 font-bold text-xs min-h-[48px]"
                >
                  Miss (0)
                </button>
              </div>
            </div>
          ) : isBull ? (
            <div className="flex-1 min-h-0 grid grid-cols-1 gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onExtraDart(25, 1)}
                className="keypad-btn rounded-2xl accent-soft accent-text flex flex-col items-center justify-center"
              >
                <span className="font-display text-3xl font-black">Outer Bull</span>
                <span className="text-xs font-bold opacity-85 mt-1 tabular-nums">+25 pts</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onExtraDart(25, 2)}
                className="keypad-btn rounded-2xl bg-rose-950/75 border border-rose-600/70 text-rose-200 flex flex-col items-center justify-center"
              >
                <span className="font-display text-3xl font-black">Bullseye</span>
                <span className="text-xs font-bold opacity-85 mt-1 tabular-nums">+50 pts</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onExtraDart(0, 1)}
                className="surface-key keypad-btn rounded-2xl text-zinc-300 font-display text-2xl font-black flex items-center justify-center"
              >
                Miss (Halve 0/3)
              </motion.button>
            </div>
          ) : (
            <div className="flex-1 min-h-0 grid grid-cols-2 auto-rows-fr gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onExtraDart(target as number, 1)}
                className="surface-key keypad-btn rounded-2xl text-white flex flex-col items-center justify-center p-3"
              >
                <span className="font-display text-2xl sm:text-3xl font-black leading-none">Single</span>
                <span className="text-xs font-bold text-zinc-400 mt-1 tabular-nums">+{target} pts</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onExtraDart(target as number, 2)}
                className="keypad-btn rounded-2xl accent-soft accent-text flex flex-col items-center justify-center p-2"
              >
                <span className="font-display text-2xl sm:text-3xl font-black leading-none">Double</span>
                <span className="text-xs font-bold opacity-85 mt-1 tabular-nums">+{(target as number) * 2} pts</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onExtraDart(target as number, 3)}
                className="keypad-btn rounded-2xl bg-rose-950/75 border border-rose-600/60 text-rose-300 flex flex-col items-center justify-center p-2"
              >
                <span className="font-display text-2xl sm:text-3xl font-black leading-none">Triple</span>
                <span className="text-xs font-bold opacity-85 mt-1 tabular-nums">+{(target as number) * 3} pts</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onExtraDart(0, 1)}
                className="surface-key keypad-btn rounded-2xl text-zinc-300 flex flex-col items-center justify-center p-2"
              >
                <span className="font-display text-2xl sm:text-3xl font-black leading-none">Miss</span>
                <span className="text-xs text-zinc-400 mt-1">Halve if 0/3</span>
              </motion.button>
            </div>
          )}
          <button
            type="button"
            onClick={onUndo}
            disabled={m.undoStack.length === 0}
            className="shrink-0 w-full rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-sm disabled:opacity-35 min-h-[44px] inline-flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            Undo
          </button>
        </LiveKeypadGate>
      </div>
    );
  }

  // =========================================================================
  // SCRAM — Head-to-Head Split + 7-Target Strip + Full-Height Input
  // =========================================================================
  const targets = [20, 19, 18, 17, 16, 15, 25];
  const stopper = m.players[m.scramStopperIdx];
  const isStopperTurn = m.turnIndex === m.scramStopperIdx;
  const closedCount = targets.filter((t) => m.scramClosed[t]).length;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2">
      <section className="flex-1 min-h-0 surface-card rounded-2xl overflow-hidden flex flex-col">
        <div className="shrink-0 px-3.5 py-1.5 bg-white/[0.02] border-b border-white/[0.08] flex items-center justify-between text-[11px] font-bold">
          <span className="accent-text tabular-nums">
            Half {m.scramHalf}/2 · {closedCount}/7 Closed
          </span>
          <span className="text-zinc-300 truncate">
            Stopper: <span className="text-amber-300">{stopper.name}</span>
          </span>
        </div>
        <div ref={rosterRef} className="relative flex flex-1 min-h-0 divide-x divide-white/[0.08] bg-[#12151d] overflow-hidden">
          <GlidingTurnOverlay
            containerRef={rosterRef}
            turnKey={`${m.turnIndex}_${activePlayer.id}`}
            lowPower={lowPower}
          />
          {m.players.map((p, idx) => {
            const isTurn = idx === m.turnIndex;
            return (
              <button
                key={p.id}
                data-active-turn={isTurn ? 'true' : undefined}
                type="button"
                onClick={() => onOpenStats?.(p.id)}
                className="flex-1 min-w-0 px-3 py-3 flex flex-col justify-center text-center bg-transparent"
              >
                <motion.div
                  animate={{ scale: isTurn ? 1.05 : 0.94, opacity: isTurn ? 1 : 0.92 }}
                  transition={TURN_SPRING}
                  style={{ originX: 0.5 }}
                  className="relative z-20"
                >
                  <div className={`text-xs font-bold ${idx === m.scramStopperIdx ? 'text-amber-300' : 'accent-text'}`}>
                    {idx === m.scramStopperIdx ? 'Stopper' : 'Scorer'}
                  </div>
                  <div className="font-black text-white truncate mt-0.5 text-lg sm:text-xl">
                    {p.name}
                  </div>
                  <motion.div
                    key={`${p.id}_${p.score}`}
                    initial={{ scale: 1.15, y: -2 }}
                    animate={{ scale: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                    className={`font-display font-black tabular-nums leading-[0.9] mt-1 text-[60px] sm:text-[72px] ${
                      isTurn ? 'accent-text' : 'text-white'
                    }`}
                  >
                    {p.score}
                  </motion.div>
                </motion.div>
              </button>
            );
          })}
        </div>
        <div className="shrink-0 px-2 py-1.5 border-t border-white/[0.08] grid grid-cols-7 gap-1 bg-[#0a0c10]/70">
          {targets.map((t) => {
            const isClosed = Boolean(m.scramClosed[t]);
            return (
              <div
                key={t}
                className={`rounded-lg py-1 text-center border transition-colors ${
                  isClosed
                    ? 'bg-[#0b0c10] border-white/[0.05] text-zinc-600 line-through'
                    : 'accent-soft accent-text border-current/25'
                }`}
              >
                <div className="font-display text-sm font-bold leading-none tabular-nums">
                  {t === 25 ? 'B' : t}
                </div>
              </div>
            );
          })}
        </div>
        <div className="shrink-0 px-3 py-1.5 border-t border-white/[0.08] bg-[#0d0f14]/85 flex items-center justify-between gap-2">
          <DartSlotRow slots={m.currentDarts} compact />
          <span className="text-xs font-bold text-white truncate">{activePlayer.name}</span>
        </div>
      </section>

      <LiveKeypadGate
        locked={liveLocked}
        ownerLabel={liveTurnOwnerLabel}
        onOverride={onOverrideLiveTurn}
        className="flex-1 min-h-0 flex flex-col gap-1.5"
      >
        {!isStopperTurn && (
          <div className="shrink-0">
            <MultiplierRow
              mult={m.multiplier}
              onSetMult={onSetMultiplier}
              onUndo={onUndo}
              undoDisabled={m.undoStack.length === 0}
              compact={compact}
            />
          </div>
        )}
        <div className="flex-1 min-h-0 grid grid-cols-4 auto-rows-fr gap-1.5">
          {[20, 19, 18, 17, 16, 15].map((num) => (
            <motion.button
              key={num}
              type="button"
              whileTap={{ scale: 0.93 }}
              onClick={() => onExtraDart(num)}
              className={`surface-key keypad-btn rounded-xl font-display text-3xl font-black flex items-center justify-center tabular-nums ${
                m.scramClosed[num] ? 'opacity-30 text-zinc-500' : 'text-white'
              }`}
            >
              {num}
            </motion.button>
          ))}
          <motion.button
            type="button"
            whileTap={{ scale: 0.93 }}
            onClick={() => onExtraDart(25)}
            className={`keypad-btn rounded-xl bg-rose-950/75 border border-rose-600/60 text-rose-300 font-display text-2xl font-black flex items-center justify-center ${
              m.scramClosed[25] ? 'opacity-30' : ''
            }`}
          >
            Bull
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.93 }}
            onClick={() => onExtraDart(0, 1)}
            className="surface-key keypad-btn rounded-xl text-zinc-400 font-bold text-sm flex items-center justify-center"
          >
            Miss
          </motion.button>
        </div>
        {isStopperTurn && (
          <button
            type="button"
            onClick={onUndo}
            disabled={m.undoStack.length === 0}
            className="shrink-0 w-full rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-sm disabled:opacity-35 min-h-[48px] inline-flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            Undo
          </button>
        )}
      </LiveKeypadGate>
    </div>
  );
});
