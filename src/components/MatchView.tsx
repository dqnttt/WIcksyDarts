import React from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Grid3x3, Heart, RotateCcw, Skull, Target } from 'lucide-react';
import { getSmartCheckout, parseTargetToken } from '../checkouts';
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
  ScoringInputMode,
  X01MatchState,
} from '../types';
import { InteractiveDartboard } from './InteractiveDartboard';
import { ScoreWormChart } from './ScoreWormChart';

interface MatchViewProps {
  match: MatchState;
  shakeKey: number;
  inputMode: ScoringInputMode;
  compact?: boolean;
  playerPreferredDoubles: Record<string, PreferredDouble>;
  onSetInputMode: (mode: ScoringInputMode) => void;
  onSetMultiplier: (mult: 1 | 2 | 3) => void;
  onUndo: () => void;
  onX01Dart: (baseNum: number, forcedMult?: 1 | 2 | 3) => void;
  onCricketDart: (target: number, forcedMult?: 1 | 2 | 3) => void;
  onGolfHoleResult: (strokes: number) => void;
  onGolfDart: (code: 'D' | 'T' | 'S' | 'M') => void;
  onKillerDart: (num: number, forcedMult?: 1 | 2 | 3) => void;
  onExtraDart: (num: number, forcedMult?: 1 | 2 | 3) => void;
  onOpenStats?: (focusPlayerId?: string) => void;
}

const CricketMark: React.FC<{ count: number; compact?: boolean }> = ({ count, compact = false }) => {
  if (count === 0) return <span className="text-zinc-700 font-bold">·</span>;
  if (count === 1) {
    return (
      <motion.svg
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} text-amber-400 mx-auto`}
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
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} text-sky-400 mx-auto`}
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
      className={`${compact ? 'w-[18px] h-[18px]' : 'w-6 h-6'} accent-text mx-auto`}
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
};

const DartSlotRow: React.FC<{ slots: Array<string | undefined>; compact?: boolean }> = ({
  slots,
  compact = false,
}) => (
  <div className="flex gap-1">
    {[0, 1, 2].map((i) => {
      const val = slots[i];
      return (
        <motion.div
          key={`${i}_${val ?? 'empty'}`}
          initial={val ? { scale: 0.65, y: -4, opacity: 0 } : false}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 520, damping: 24 }}
          className={`${compact ? 'w-10 h-7' : 'w-11 sm:w-12 h-8'} rounded-lg border flex items-center justify-center font-mono-stat text-[11px] font-bold whitespace-nowrap ${
            val
              ? 'accent-soft accent-text'
              : 'bg-[#0d0d10]/80 border-white/[0.08] text-zinc-600'
          }`}
        >
          {val || '·'}
        </motion.div>
      );
    })}
  </div>
);

const MultiplierRow: React.FC<{
  mult: 1 | 2 | 3;
  onSetMult: (m: 1 | 2 | 3) => void;
  onUndo?: () => void;
  undoDisabled?: boolean;
  compact?: boolean;
}> = ({ mult, onSetMult, onUndo, undoDisabled, compact = false }) => (
  <div className={`grid ${onUndo ? 'grid-cols-4' : 'grid-cols-3'} gap-1.5`}>
    <motion.button
      type="button"
      whileTap={{ scale: 0.93 }}
      onClick={() => onSetMult(1)}
      className={`rounded-xl font-bold text-xs border transition-colors ${
        compact ? 'py-1.5 min-h-[36px]' : 'py-2 min-h-[40px] sm:min-h-[44px]'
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
      whileTap={{ scale: 0.93 }}
      onClick={() => onSetMult(2)}
      className={`rounded-xl font-bold text-xs border transition-colors ${
        compact ? 'py-1.5 min-h-[36px]' : 'py-2 min-h-[40px] sm:min-h-[44px]'
      } ${
        mult === 2 ? 'accent-btn border-transparent' : 'surface-key accent-text'
      }`}
    >
      Double
    </motion.button>
    <motion.button
      type="button"
      whileTap={{ scale: 0.93 }}
      onClick={() => onSetMult(3)}
      className={`rounded-xl font-bold text-xs border transition-colors ${
        compact ? 'py-1.5 min-h-[36px]' : 'py-2 min-h-[40px] sm:min-h-[44px]'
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
        whileTap={{ scale: 0.93 }}
        onClick={onUndo}
        disabled={undoDisabled}
        className={`rounded-xl font-bold text-xs bg-amber-950/55 border border-amber-700/55 text-amber-300 disabled:opacity-35 inline-flex items-center justify-center gap-1 ${
          compact ? 'py-1.5 min-h-[36px]' : 'py-2 min-h-[40px] sm:min-h-[44px]'
        }`}
      >
        <RotateCcw className="w-3.5 h-3.5" />
        Undo
      </motion.button>
    )}
  </div>
);

const InputSwitchChip: React.FC<{
  inputMode: ScoringInputMode;
  onSelect: (mode: ScoringInputMode) => void;
}> = ({ inputMode, onSelect }) => (
  <div className="inline-flex items-center p-0.5 rounded-lg bg-[#0d0d10] border border-white/[0.1] shrink-0">
    {(
      [
        { id: 'keypad', label: 'Keys', Icon: Grid3x3 },
        { id: 'dartboard', label: 'Board', Icon: Target },
      ] as const
    ).map(({ id, label, Icon }) => {
      const active = inputMode === id;
      return (
        <button
          key={id}
          type="button"
          onClick={() => onSelect(id)}
          className={`relative px-2 py-1 rounded-md text-[10px] font-bold inline-flex items-center gap-1 transition-colors ${
            active ? 'accent-text' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {active && (
            <motion.span
              layoutId="input-mode-pill"
              transition={{ type: 'spring', stiffness: 460, damping: 32 }}
              className="absolute inset-0 rounded-md accent-soft border border-current/25"
            />
          )}
          <Icon className="w-3 h-3 relative z-10" />
          <span className="relative z-10">{label}</span>
        </button>
      );
    })}
  </div>
);

export const MatchView: React.FC<MatchViewProps> = ({
  match,
  shakeKey,
  inputMode,
  compact = false,
  playerPreferredDoubles,
  onSetInputMode,
  onSetMultiplier,
  onUndo,
  onX01Dart,
  onCricketDart,
  onGolfHoleResult,
  onGolfDart,
  onKillerDart,
  onExtraDart,
  onOpenStats,
}) => {
  const [golfShowStrip, setGolfShowStrip] = React.useState(false);

  if (match.mode === 'x01') {
    const m = match as X01MatchState;
    const isCamden = Boolean(m.camdenClassic);
    const activePlayer = m.players[m.turnIndex];
    const activeIsCamden251 = isCamden && activePlayer.camdenTier === '251';
    const activeBullHunt = activeIsCamden251 && Boolean(activePlayer.camdenBullUnlocked);
    const effectiveDoubleOut = activeIsCamden251 ? false : m.doubleOut;
    const activePrefDouble: PreferredDouble =
      playerPreferredDoubles[activePlayer.id] ?? activePlayer.preferredDouble ?? 'any';
    const smart = activeBullHunt
      ? { primary: m.camdenBull25Allowed ? '25 or BULL to Win!' : 'BULL (50) to Win!', alternative: null, isBogey: false, usedPreferred: false, targetToken: 'BULL' }
      : activePlayer.opened
        ? getSmartCheckout(activePlayer.score, effectiveDoubleOut, activePrefDouble)
        : { primary: null, alternative: null, isBogey: false, usedPreferred: false, targetToken: null };
    const boardHighlight = activeBullHunt
      ? { sec: 25, mult: m.camdenBull25Allowed ? (1 as const) : (2 as const) }
      : parseTargetToken(smart.targetToken);
    const turnSum = m.currentDarts.reduce((acc, d) => acc + d.score, 0);
    const hasLegsOrSets = m.legsToWin > 1 || m.setsToWin > 1;

    const x01GridCols =
      m.players.length === 1
        ? 'grid-cols-1'
        : compact && (m.players.length === 3 || m.players.length >= 5)
          ? 'grid-cols-3'
          : 'grid-cols-2';
    const x01DenseCards = compact && m.players.length >= 3;

    return (
      <div
        key={shakeKey > 0 ? `shake_${shakeKey}` : 'x01_wrap'}
        className={`flex-1 flex flex-col ${compact ? 'gap-1.5' : 'gap-2 pb-1'} ${
          shakeKey > 0 ? 'animate-bust-shake' : ''
        }`}
      >
        <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
          {isCamden ? (
            <div className="flex items-center justify-between text-[11px] font-bold px-1">
              <span className="text-amber-300 uppercase tracking-wider">
                The Camden Classic {m.camdenYear || new Date().getFullYear()}
              </span>
              <span className="text-zinc-400">
                {m.camdenBull25Allowed ? '25/Bull Finishes' : 'Bull (50) Finishes'}
              </span>
            </div>
          ) : hasLegsOrSets ? (
            <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-400 px-1 tabular-nums">
              <span className="accent-text">
                Set {m.currentSet} · Leg {m.currentLeg}
              </span>
              <span>
                FT {m.legsToWin}L / {m.setsToWin}S
              </span>
            </div>
          ) : null}

          {/* Player Scoreboard */}
          <div className={`grid ${x01GridCols} ${compact ? 'gap-1.5' : 'gap-2'}`}>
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
                <motion.div
                  key={p.id}
                  layout
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenStats?.(p.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenStats?.(p.id);
                    }
                  }}
                  animate={{ scale: isTurn ? 1 : 0.985, opacity: isTurn ? 1 : 0.72 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  className={`${
                    x01DenseCards ? 'p-1.5 sm:p-2' : compact ? 'p-2' : 'p-2.5 sm:p-3'
                  } rounded-xl cursor-pointer active:scale-[0.98] transition-transform ${
                    isTurn
                      ? isPBullHunt
                        ? 'surface-card border border-amber-400/70 bg-amber-950/20'
                        : 'surface-card-active'
                      : 'surface-card'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="text-xs font-bold text-white truncate">{p.name}</span>
                      {isTeam && (
                        <span className="text-[9px] font-bold text-sky-300 shrink-0">2v2</span>
                      )}
                    </div>
                    {isCamden ? (
                      <span
                        className={`text-[9px] font-bold tabular-nums shrink-0 ${
                          isP251 ? 'text-amber-300' : 'accent-text'
                        }`}
                      >
                        {isPBullHunt ? 'BULL HUNT' : isP251 ? '251 S→B' : '501 DO'}
                      </span>
                    ) : hasLegsOrSets ? (
                      <span className="text-[10px] font-bold text-amber-300 tabular-nums shrink-0">
                        S{p.setsWon}·L{p.legsWon}
                      </span>
                    ) : isHandicap ? (
                      <span className="text-[9px] font-bold text-amber-300 tabular-nums shrink-0">
                        Hcp {p.startScore}
                      </span>
                    ) : null}
                  </div>
                  {isTeam && (!compact || isTurn) && (
                    <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                      {isTurn ? `Throwing: ${getActiveThrowerName(p)}` : p.teamMembers?.map((tm) => tm.name).join(' · ')}
                    </div>
                  )}
                  <div className={`flex items-end justify-between gap-1 ${x01DenseCards ? 'mt-0.5' : 'mt-1'}`}>
                    <motion.div
                      key={`${p.id}_${isPBullHunt ? 'BULL' : p.score}`}
                      initial={{ scale: 1.18, y: -3 }}
                      animate={{ scale: 1, y: 0 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                      className={`font-display ${
                        x01DenseCards
                          ? 'text-[30px] sm:text-4xl'
                          : compact
                            ? 'text-[34px] sm:text-4xl'
                            : 'text-4xl sm:text-5xl'
                      } font-extrabold leading-none tabular-nums ${
                        isPBullHunt ? 'text-amber-300' : 'text-white'
                      }`}
                    >
                      {isPBullHunt ? 'BULL' : p.score}
                    </motion.div>
                    <div className={`text-right ${x01DenseCards ? 'text-[9px]' : 'text-[10px]'} leading-tight tabular-nums`}>
                      <div className="text-zinc-400">
                        {isPBullHunt ? (
                          <>
                            Tries <span className="font-bold text-amber-300">{p.camdenBullDarts || 0}</span>
                          </>
                        ) : (
                          <>
                            Avg <span className="font-bold text-zinc-200">{avg}</span>
                          </>
                        )}
                      </div>
                      {!x01DenseCards && (
                        <div className="text-zinc-500 mt-0.5">
                          {isPBullHunt
                            ? `Sgl ${p.camdenSingleOutDart || 'Done'}`
                            : p.lastTurnScore !== null
                              ? `Last ${p.lastTurnScore}`
                              : p.opened
                                ? isP251
                                  ? 'Single Out'
                                  : 'Open'
                                : 'Need Dbl'}
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Turn Strip + Smart Checkout Hint */}
          <div
            className={`surface-card rounded-2xl ${
              compact ? 'px-2.5 py-1.5 space-y-1' : 'px-3 py-2 sm:px-4 sm:py-2.5 space-y-1.5'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <DartSlotRow slots={m.currentDarts.map((d) => d.label)} compact={compact} />
              <div
                className={`surface-inset rounded-xl text-center shrink-0 border border-white/[0.06] ${
                  compact ? 'px-2.5 py-0.5 min-w-[54px]' : 'px-3 py-1 min-w-[64px]'
                }`}
              >
                <div className="text-[9px] font-semibold uppercase tracking-wide text-zinc-400 leading-none">
                  {activeBullHunt ? 'Target' : 'Turn'}
                </div>
                <motion.div
                  key={activeBullHunt ? 'bull' : turnSum}
                  initial={{ scale: 1.2 }}
                  animate={{ scale: 1 }}
                  className={`font-display ${
                    compact ? 'text-lg leading-tight' : 'text-xl sm:text-2xl leading-tight mt-0.5'
                  } font-extrabold tabular-nums ${
                    activeBullHunt ? 'text-amber-300' : 'accent-text'
                  }`}
                >
                  {activeBullHunt ? 'BULL' : turnSum}
                </motion.div>
              </div>
            </div>
            <div className={`flex items-center justify-between gap-2 ${compact ? 'pt-1' : 'pt-1.5'} border-t border-white/[0.08]`}>
              <div className="min-w-0 flex-1">
                {activeBullHunt ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-bold text-amber-300 shrink-0">
                      Bull Hunt
                    </span>
                    <span className="text-xs font-extrabold text-white tracking-wide truncate">
                      {smart.primary}
                    </span>
                  </div>
                ) : smart.isBogey ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-400 shrink-0">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Bogey
                    </span>
                    <span className="text-[11px] font-semibold text-rose-200 truncate">
                      No 3-dart finish
                    </span>
                  </div>
                ) : smart.primary ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-bold text-amber-400 shrink-0">
                      {activeIsCamden251
                        ? 'Single Out'
                        : smart.usedPreferred && activePrefDouble !== 'any'
                          ? `${getActiveThrowerName(activePlayer).split(' ')[0]} · ${activePrefDouble}`
                          : 'Checkout'}
                    </span>
                    <span className="text-xs font-extrabold text-white tracking-wide truncate">
                      {smart.primary}
                    </span>
                  </div>
                ) : (
                  <span className="text-[11px] text-zinc-500">
                    {activePlayer.opened
                      ? activeIsCamden251
                        ? '251 Single Out → then Bull'
                        : isCamden
                          ? '501 Double Out to win'
                          : 'Scoring turn'
                      : 'Double in required'}
                  </span>
                )}
              </div>
              <InputSwitchChip inputMode={inputMode} onSelect={onSetInputMode} />
            </div>
          </div>
        </div>

        {/* Lower Thumb-Zone Input: Interactive Dartboard OR Classic Tactile Keypad */}
        {inputMode === 'dartboard' ? (
          <div className={compact ? '' : 'pt-1'}>
            <InteractiveDartboard
              onThrow={(base, mult) => onX01Dart(base, mult)}
              onUndo={onUndo}
              undoDisabled={m.undoStack.length === 0}
              highlightTarget={boardHighlight}
              compact={compact}
              sizeClass={
                compact
                  ? m.players.length >= 4
                    ? 'w-full max-w-[min(100%,38dvh,275px)]'
                    : 'w-full max-w-[min(100%,44dvh,315px)]'
                  : 'w-full max-w-[330px]'
              }
            />
          </div>
        ) : (
          <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
            <MultiplierRow
              mult={m.multiplier}
              onSetMult={onSetMultiplier}
              onUndo={onUndo}
              undoDisabled={m.undoStack.length === 0}
              compact={compact}
            />
            <div className={`grid grid-cols-5 ${compact ? 'gap-1' : 'gap-1.5'}`}>
              {Array.from({ length: 20 }, (_, i) => i + 1).map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => onX01Dart(num)}
                  className={`surface-key keypad-btn rounded-xl font-display font-bold tabular-nums flex items-center justify-center ${
                    compact
                      ? 'py-1 text-xl min-h-[38px]'
                      : 'py-1.5 sm:py-2 text-[22px] sm:text-2xl min-h-[42px] sm:min-h-[46px]'
                  } ${activeBullHunt ? 'text-zinc-400 opacity-75' : 'text-white'}`}
                >
                  {num}
                </button>
              ))}
            </div>
            <div className={`grid grid-cols-3 ${compact ? 'gap-1' : 'gap-1.5'}`}>
              <button
                type="button"
                onClick={() => onX01Dart(0, 1)}
                className={`surface-key keypad-btn px-1.5 rounded-xl text-zinc-300 font-bold text-[11px] sm:text-xs whitespace-nowrap ${
                  compact ? 'py-1.5 min-h-[38px]' : 'py-2 sm:py-2.5 min-h-[42px] sm:min-h-[46px]'
                }`}
              >
                Miss (0)
              </button>
              <button
                type="button"
                onClick={() => onX01Dart(25, 1)}
                className={`keypad-btn px-1.5 rounded-xl font-bold text-[11px] sm:text-xs whitespace-nowrap ${
                  compact ? 'py-1.5 min-h-[38px]' : 'py-2 sm:py-2.5 min-h-[42px] sm:min-h-[46px]'
                } ${
                  activeBullHunt && m.camdenBull25Allowed
                    ? 'bg-amber-400 border border-amber-200 text-zinc-950 shadow-lg shadow-amber-500/25'
                    : 'bg-emerald-950/75 border border-emerald-600/55 text-emerald-300'
                }`}
              >
                Outer Bull
              </button>
              <button
                type="button"
                onClick={() => onX01Dart(25, 2)}
                className={`keypad-btn px-1.5 rounded-xl font-bold text-[11px] sm:text-xs whitespace-nowrap ${
                  compact ? 'py-1.5 min-h-[38px]' : 'py-2 sm:py-2.5 min-h-[42px] sm:min-h-[46px]'
                } ${
                  activeBullHunt
                    ? 'bg-amber-400 border border-amber-200 text-zinc-950 shadow-lg shadow-amber-500/25'
                    : 'bg-rose-950/80 border border-rose-600/65 text-rose-300'
                }`}
              >
                Bullseye (50)
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (match.mode === 'cricket') {
    const m = match as CricketMatchState;
    return (
      <div className={`flex-1 flex flex-col ${compact ? 'gap-1.5' : 'gap-2 pb-1'}`}>
        <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
          <div
            className="grid gap-1.5"
            style={{ gridTemplateColumns: `repeat(${Math.min(m.players.length, 4)}, minmax(0, 1fr))` }}
          >
            {m.players.map((p, idx) => {
              const isTurn = idx === m.turnIndex;
              const isTeam = Boolean(p.teamMembers?.length);
              const hasHcp = typeof p.startingMarks === 'number' && p.startingMarks > 0;
              return (
                <div
                  key={p.id}
                  onClick={() => onOpenStats?.(p.id)}
                  className={`${compact ? 'p-1.5 rounded-xl' : 'p-2 sm:p-2.5 rounded-2xl'} text-center cursor-pointer active:scale-[0.98] transition-transform ${
                    isTurn ? 'surface-card-active' : 'surface-card opacity-75'
                  }`}
                >
                  <div className="text-[11px] font-bold text-white truncate">
                    {p.name}
                    {isTeam && <span className="ml-1 text-[9px] text-sky-300">2v2</span>}
                  </div>
                  {isTeam && (!compact || isTurn) && (
                    <div className="text-[9px] text-zinc-400 truncate">
                      {isTurn ? getActiveThrowerName(p) : p.teamMembers?.map((tm) => tm.name.split(' ')[0]).join('/')}
                    </div>
                  )}
                  {!isTeam && hasHcp && (
                    <div className="text-[9px] font-bold text-amber-300">+{p.startingMarks} mark</div>
                  )}
                  <motion.div
                    key={p.points}
                    initial={{ scale: 1.2 }}
                    animate={{ scale: 1 }}
                    className={`font-display ${compact ? 'text-xl' : 'text-2xl sm:text-3xl'} font-extrabold accent-text tabular-nums leading-none mt-0.5`}
                  >
                    {p.points}
                  </motion.div>
                </div>
              );
            })}
          </div>

          <div className="surface-card rounded-2xl overflow-hidden">
            {m.targets.map((t) => {
              const allClosed = m.players.every((pl) => pl.marks[t] >= 3);
              return (
                <div
                  key={t}
                  className={`grid items-center border-b border-white/[0.08] last:border-none ${
                    compact ? 'py-0.5 px-2' : 'py-1 px-2.5'
                  } ${allClosed ? 'opacity-35 bg-[#0d0d10]/60' : ''}`}
                  style={{ gridTemplateColumns: `48px repeat(${m.players.length}, minmax(0, 1fr))` }}
                >
                  <div
                    className={`font-display ${
                      compact ? 'text-base leading-tight' : 'text-lg sm:text-xl'
                    } font-bold text-center tabular-nums ${
                      allClosed ? 'line-through text-zinc-500' : 'text-white'
                    }`}
                  >
                    {t === 25 ? 'BULL' : t}
                  </div>
                  {m.players.map((p, pIdx) => (
                    <div
                      key={p.id}
                      className={`${compact ? 'py-0' : 'py-0.5'} rounded-lg ${pIdx === m.turnIndex ? 'bg-white/[0.04]' : ''}`}
                    >
                      <CricketMark count={p.marks[t]} compact={compact} />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>

        <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
          <div className={`surface-card rounded-2xl ${compact ? 'px-2.5 py-1' : 'px-3 py-1.5'} flex items-center justify-between gap-2`}>
            <span className="text-xs font-bold text-white truncate">
              {m.players[m.turnIndex].teamMembers?.length
                ? `${m.players[m.turnIndex].name} · ${getActiveThrowerName(m.players[m.turnIndex])}`
                : m.players[m.turnIndex].name}
            </span>
            <div className="flex items-center gap-1.5">
              <InputSwitchChip inputMode={inputMode} onSelect={onSetInputMode} />
              <DartSlotRow slots={m.currentDarts} compact={compact} />
            </div>
          </div>

          {inputMode === 'dartboard' ? (
            <InteractiveDartboard
              activeTargetsOnly={[20, 19, 18, 17, 16, 15, 25]}
              onThrow={(base, mult) => {
                if (base >= 15 || base === 25 || base === 0) onCricketDart(base, mult);
                else onCricketDart(0, 1);
              }}
              onUndo={onUndo}
              undoDisabled={m.undoStack.length === 0}
              compact={compact}
              sizeClass={compact ? 'w-full max-w-[min(100%,35dvh,245px)]' : 'w-full max-w-[290px]'}
            />
          ) : (
            <>
              <MultiplierRow
                mult={m.multiplier}
                onSetMult={onSetMultiplier}
                onUndo={onUndo}
                undoDisabled={m.undoStack.length === 0}
                compact={compact}
              />

              <div className={`grid grid-cols-4 ${compact ? 'gap-1' : 'gap-1.5'}`}>
                {[20, 19, 18, 17, 16, 15].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => onCricketDart(num)}
                    className={`surface-key keypad-btn rounded-xl text-white font-display font-bold tabular-nums ${
                      compact ? 'py-2 text-xl min-h-[40px]' : 'py-2.5 sm:py-3 text-2xl min-h-[46px] sm:min-h-[52px]'
                    }`}
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onCricketDart(25)}
                  className={`keypad-btn rounded-xl bg-rose-950/80 border border-rose-600/60 text-rose-300 font-bold text-sm ${
                    compact ? 'py-2 min-h-[40px]' : 'py-2.5 sm:py-3 min-h-[46px] sm:min-h-[52px]'
                  }`}
                >
                  Bull
                </button>
                <button
                  type="button"
                  onClick={() => onCricketDart(0)}
                  className={`surface-key keypad-btn rounded-xl text-zinc-400 font-bold text-xs ${
                    compact ? 'py-2 min-h-[40px]' : 'py-2.5 sm:py-3 min-h-[46px] sm:min-h-[52px]'
                  }`}
                >
                  Miss
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  if (match.mode === 'golf') {
    const m = match as GolfMatchState;
    const activePool = getGolfActivePlayers(m);
    const activePlayer = activePool[m.turnIndex] || activePool[0];
    const hole = m.currentHole;
    const isPlayoff1920 = m.playoffMode === '19_20';
    const isSuddenDeath = m.playoffMode === 'sudden_death';
    const dartLabels = { D: 'DBL', T: 'TRP', S: 'SGL', M: 'MISS' };

    return (
      <div className={`flex-1 flex flex-col ${compact ? 'gap-2 pb-1' : 'gap-3 pb-3'}`}>
        <div className={compact ? 'space-y-1.5' : 'space-y-2.5'}>
          <div className={`surface-card-active rounded-2xl ${compact ? 'px-3 py-2' : 'p-3.5'} flex items-center justify-between gap-2`}>
            <div className={compact ? 'flex items-baseline gap-2 min-w-0' : ''}>
              <div className="text-[11px] font-bold text-amber-400 whitespace-nowrap">
                {isSuddenDeath ? 'Sudden Death' : isPlayoff1920 ? 'Playoff' : compact ? 'Hole' : 'Current Hole'}
              </div>
              <div className={`font-display ${compact ? 'text-3xl' : 'text-4xl mt-0.5'} font-extrabold text-white leading-none tabular-nums`}>
                {isSuddenDeath ? `SD #${m.suddenDeathRound}` : `#${hole}/${isPlayoff1920 ? 20 : 18}`}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {compact && (
                <button
                  type="button"
                  onClick={() => setGolfShowStrip((v) => !v)}
                  className="px-2 py-1 rounded-lg bg-white/10 border border-white/10 text-[10px] font-bold text-zinc-200 whitespace-nowrap"
                >
                  {golfShowStrip ? 'Hide' : 'Card'}
                </button>
              )}
              <div className="text-right">
                <div className="text-xs font-bold accent-text leading-none">Par 3</div>
                <div className="text-[11px] text-zinc-300 mt-0.5 leading-none">
                  {isSuddenDeath ? 'Any target' : `Aim ${hole}`}
                </div>
              </div>
            </div>
          </div>

          <div className="surface-card rounded-2xl overflow-hidden">
            {m.players.map((p) => {
              const isContender = activePool.some((ap) => ap.id === p.id);
              const isTurn = isContender && activePool[m.turnIndex]?.id === p.id;
              const completed = p.holes.filter((v) => v !== null).length;
              const diff = p.totalStrokes - completed * 3;
              return (
                <div
                  key={p.id}
                  onClick={() => onOpenStats?.(p.id)}
                  className={`grid grid-cols-12 items-center ${
                    compact ? 'px-3 py-1.5' : 'px-3.5 py-2.5'
                  } border-b border-white/[0.08] last:border-none cursor-pointer ${
                    isTurn ? 'bg-white/[0.06]' : !isContender && m.playoffMode !== 'regulation' ? 'opacity-40' : ''
                  }`}
                >
                  <div className="col-span-6 flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                    <span className="text-xs font-bold text-white truncate">{p.name}</span>
                    {Boolean(p.handicap) && (
                      <span className="text-[9px] font-bold text-amber-300 shrink-0 tabular-nums">
                        {p.handicap! > 0 ? `+${p.handicap}` : p.handicap}
                      </span>
                    )}
                  </div>
                  <div className="col-span-2 text-center text-[11px] text-zinc-400 tabular-nums">
                    {completed}/18
                  </div>
                  <div className={`col-span-2 text-center font-display ${compact ? 'text-lg' : 'text-xl'} font-bold text-white tabular-nums`}>
                    {p.totalStrokes}
                  </div>
                  <div
                    className={`col-span-2 text-right text-xs font-bold tabular-nums ${
                      diff < 0 ? 'accent-text' : diff > 0 ? 'text-rose-400' : 'text-zinc-300'
                    }`}
                  >
                    {completed === 0 ? 'E' : formatGolfRel(diff)}
                  </div>
                </div>
              );
            })}
          </div>

          {(!compact || golfShowStrip) && (
            <div className="surface-card rounded-2xl p-2 overflow-x-auto no-scrollbar">
              <div className="flex gap-1 min-w-max">
                {Array.from({ length: isPlayoff1920 ? 20 : 18 }, (_, i) => i + 1).map((hNum) => {
                  const val = activePlayer.holes[hNum - 1];
                  const isCurr = !isSuddenDeath && hNum === hole;
                  return (
                    <div
                      key={hNum}
                      className={`w-8 rounded-lg border text-center py-1 tabular-nums ${
                        isCurr
                          ? 'border-amber-400 bg-amber-950/60'
                          : 'border-white/[0.08] bg-[#0d0d10]/65'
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
          )}
        </div>

        <div className={`surface-card rounded-2xl ${compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                style={{ backgroundColor: activePlayer.color }}
              >
                {getInitials(activePlayer.name)}
              </div>
              <span className="text-xs font-bold text-white truncate">{activePlayer.name}</span>
            </div>
            <button
              type="button"
              onClick={onUndo}
              disabled={m.undoStack.length === 0}
              className={`px-3 rounded-lg bg-[#22222a] text-amber-300 text-xs font-bold disabled:opacity-35 inline-flex items-center gap-1 ${
                compact ? 'py-1 min-h-[32px]' : 'py-1.5 min-h-[36px]'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undo
            </button>
          </div>

          {m.inputMode === 'hole' ? (
            <div className={`grid grid-cols-2 ${compact ? 'gap-1.5' : 'gap-2'}`}>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => onGolfHoleResult(1)}
                className={`${compact ? 'p-2.5 rounded-xl min-h-[56px]' : 'p-3.5 rounded-2xl min-h-[74px]'} bg-gradient-to-b from-amber-300 to-amber-500 text-zinc-950 text-left`}
              >
                <div className="flex justify-between items-baseline">
                  <span className="text-xs font-bold">Double</span>
                  <span className="font-display text-2xl font-extrabold tabular-nums">1 (-2)</span>
                </div>
                <div className="text-[11px] font-semibold opacity-85">Hole in one</div>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => onGolfHoleResult(2)}
                className={`${compact ? 'p-2.5 rounded-xl min-h-[56px]' : 'p-3.5 rounded-2xl min-h-[74px]'} accent-btn text-left`}
              >
                <div className="flex justify-between items-baseline">
                  <span className="text-xs font-bold">Triple</span>
                  <span className="font-display text-2xl font-extrabold tabular-nums">2 (-1)</span>
                </div>
                <div className="text-[11px] font-semibold opacity-85">Birdie</div>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => onGolfHoleResult(3)}
                className={`surface-key ${compact ? 'p-2.5 rounded-xl min-h-[56px]' : 'p-3.5 rounded-2xl min-h-[74px]'} text-white text-left`}
              >
                <div className="flex justify-between items-baseline">
                  <span className="text-xs font-bold">Single</span>
                  <span className="font-display text-2xl font-extrabold tabular-nums">3 (E)</span>
                </div>
                <div className="text-[11px] text-zinc-300">Par</div>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => onGolfHoleResult(5)}
                className={`${compact ? 'p-2.5 rounded-xl min-h-[56px]' : 'p-3.5 rounded-2xl min-h-[74px]'} bg-rose-950/85 border border-rose-700/65 text-rose-100 text-left`}
              >
                <div className="flex justify-between items-baseline">
                  <span className="text-xs font-bold">Miss</span>
                  <span className="font-display text-2xl font-extrabold tabular-nums">5 (+2)</span>
                </div>
                <div className="text-[11px] text-rose-300">Double bogey</div>
              </motion.button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-zinc-400">Best of 3 darts</span>
                <DartSlotRow slots={m.currentDarts.map((c) => dartLabels[c])} compact={compact} />
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => onGolfDart('D')}
                  className={`keypad-btn rounded-xl bg-amber-400 text-zinc-950 font-bold text-xs ${compact ? 'py-2.5 min-h-[48px]' : 'py-3.5 min-h-[58px]'}`}
                >
                  DBL<br />Ace (1)
                </button>
                <button
                  type="button"
                  onClick={() => onGolfDart('T')}
                  className={`keypad-btn rounded-xl accent-btn font-bold text-xs ${compact ? 'py-2.5 min-h-[48px]' : 'py-3.5 min-h-[58px]'}`}
                >
                  TRP<br />Birdie (2)
                </button>
                <button
                  type="button"
                  onClick={() => onGolfDart('S')}
                  className={`surface-key keypad-btn rounded-xl text-white font-bold text-xs ${compact ? 'py-2.5 min-h-[48px]' : 'py-3.5 min-h-[58px]'}`}
                >
                  SGL<br />Par (3)
                </button>
                <button
                  type="button"
                  onClick={() => onGolfDart('M')}
                  className={`keypad-btn rounded-xl bg-rose-900 text-rose-100 font-bold text-xs ${compact ? 'py-2.5 min-h-[48px]' : 'py-3.5 min-h-[58px]'}`}
                >
                  MISS<br />Bogey (5)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (match.mode === 'killer') {
    const m = match as KillerMatchState;
    const activePlayer = m.players[m.turnIndex];

    const killerCols = compact && m.players.length >= 5 ? 'grid-cols-3' : 'grid-cols-2';
    return (
      <div
        key={shakeKey > 0 ? `kshake_${shakeKey}` : 'killer_wrap'}
        className={`flex-1 flex flex-col ${compact ? 'gap-1.5' : 'gap-3 pb-3'} ${
          shakeKey > 0 ? 'animate-bust-shake' : ''
        }`}
      >
        <div className={compact ? 'space-y-1.5' : 'space-y-2.5'}>
          <div className={`grid ${killerCols} ${compact ? 'gap-1.5' : 'gap-2'}`}>
            {m.players.map((p, idx) => {
              const isTurn = idx === m.turnIndex;
              const isDead = p.lives <= 0;
              return (
                <motion.div
                  key={p.id}
                  onClick={() => onOpenStats?.(p.id)}
                  animate={{ scale: isTurn && !isDead ? 1 : 0.97, opacity: isDead ? 0.4 : 1 }}
                  className={`${compact ? 'p-2 rounded-xl' : 'p-3 rounded-2xl'} border cursor-pointer ${
                    isDead
                      ? 'bg-[#0d0d10]/60 border-white/[0.08]'
                      : isTurn
                        ? 'bg-purple-950/50 border-purple-400 shadow-lg shadow-purple-950/50'
                        : 'surface-card'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-white truncate">{p.name}</span>
                    <span className={`font-display ${compact ? 'text-lg' : 'text-xl'} font-bold text-amber-300 tabular-nums`}>
                      #{p.targetNum}
                    </span>
                  </div>
                  <div className={`flex items-center justify-between ${compact ? 'mt-0.5' : 'mt-1.5'}`}>
                    {isDead ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-zinc-400">
                        <Skull className="w-3.5 h-3.5" /> Out
                      </span>
                    ) : (
                      <motion.span
                        key={p.lives}
                        initial={{ scale: 1.3 }}
                        animate={{ scale: 1 }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-rose-400 tabular-nums"
                      >
                        <Heart className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} fill-rose-500 text-rose-500`} />
                        {p.lives}
                      </motion.span>
                    )}
                    <span
                      className={`text-[10px] font-bold ${
                        p.isKiller ? 'text-purple-300' : 'text-zinc-400'
                      }`}
                    >
                      {p.isKiller
                        ? 'Killer'
                        : typeof p.startLives === 'number' && p.startLives !== m.startLives
                          ? `Hcp ${p.startLives}L`
                          : compact
                            ? 'Dbl'
                            : 'Need Dbl'}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>

          <div className={`surface-card rounded-2xl ${compact ? 'px-2.5 py-1.5' : 'px-3.5 py-2'} flex items-center justify-between gap-2`}>
            <span className="text-xs font-bold text-white truncate">
              {activePlayer.name} · #{activePlayer.targetNum}
            </span>
            <div className="flex items-center gap-1.5">
              <InputSwitchChip inputMode={inputMode} onSelect={onSetInputMode} />
              <DartSlotRow slots={m.currentDarts} compact={compact} />
            </div>
          </div>
        </div>

        {inputMode === 'dartboard' ? (
          <InteractiveDartboard
            activeTargetsOnly={m.players.filter((pl) => pl.lives > 0).map((pl) => pl.targetNum)}
            highlightTarget={
              !activePlayer.isKiller ? { sec: activePlayer.targetNum, mult: 2 } : null
            }
            onThrow={(base, mult) => onKillerDart(base, mult)}
            onUndo={onUndo}
            undoDisabled={m.undoStack.length === 0}
            compact={compact}
            sizeClass={
              compact
                ? m.players.length >= 5
                  ? 'w-full max-w-[min(100%,38dvh,265px)]'
                  : 'w-full max-w-[min(100%,42dvh,295px)]'
                : 'w-full max-w-[330px]'
            }
          />
        ) : (
          <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
            <MultiplierRow
              mult={m.multiplier}
              onSetMult={onSetMultiplier}
              onUndo={onUndo}
              undoDisabled={m.undoStack.length === 0}
              compact={compact}
            />
            <div className={`grid grid-cols-5 ${compact ? 'gap-1' : 'gap-1.5'}`}>
              {Array.from({ length: 20 }, (_, i) => i + 1).map((num) => {
                const owner = m.players.find((pl) => pl.targetNum === num && pl.lives > 0);
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => onKillerDart(num)}
                    className={`keypad-btn rounded-xl border text-center ${
                      compact ? 'py-1 min-h-[40px]' : 'py-2 min-h-[50px]'
                    } ${
                      owner
                        ? 'surface-key border-purple-500/45 text-white'
                        : 'bg-[#0d0d10]/60 border-white/[0.08] text-zinc-600'
                    }`}
                  >
                    <div className={`font-display ${compact ? 'text-lg' : 'text-xl'} font-bold leading-none tabular-nums`}>
                      {num}
                    </div>
                    <div className="text-[9px] font-semibold truncate px-0.5 mt-0.5 text-purple-300 leading-none">
                      {owner ? owner.name.split(' ')[0] : '—'}
                    </div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => onKillerDart(0)}
              className={`surface-key keypad-btn w-full rounded-xl text-zinc-300 font-bold text-xs ${
                compact ? 'py-2 min-h-[38px]' : 'py-3 min-h-[46px]'
              }`}
            >
              Miss / Other Number
            </button>
          </div>
        )}
      </div>
    );
  }

  const m = match as ExtraMatchState;
  const activePlayer = m.players[m.turnIndex];

  if (m.mode === 'clock') {
    const targetNum = activePlayer.clockStep <= 20 ? activePlayer.clockStep : 25;
    const targetText = targetNum === 25 ? 'BULL' : String(targetNum);
    const extraCols = compact && m.players.length >= 5 ? 'grid-cols-3' : 'grid-cols-2';
    return (
      <div className={`flex-1 flex flex-col ${compact ? 'gap-1.5' : 'gap-3 pb-3'}`}>
        <div className={compact ? 'space-y-1.5' : 'space-y-2.5'}>
          <div className={`grid ${extraCols} ${compact ? 'gap-1.5' : 'gap-2'}`}>
            {m.players.map((p, idx) => (
              <div
                key={p.id}
                onClick={() => onOpenStats?.(p.id)}
                className={`${compact ? 'p-2 rounded-xl' : 'p-3.5 rounded-2xl'} cursor-pointer ${idx === m.turnIndex ? 'surface-card-active' : 'surface-card opacity-75'}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-white truncate">{p.name}</span>
                  {typeof p.handicapStart === 'number' && p.handicapStart > 1 && (
                    <span className="text-[9px] font-bold text-amber-300 shrink-0">Hcp #{p.handicapStart}</span>
                  )}
                </div>
                <div className={`font-display ${compact ? 'text-3xl leading-none mt-1' : 'text-4xl mt-1'} font-extrabold accent-text tabular-nums`}>
                  {p.clockStep <= 20 ? p.clockStep : 'BULL'}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className={`surface-card rounded-2xl ${compact ? 'p-3 space-y-2' : 'p-4 space-y-3'}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-white truncate">
              {activePlayer.name} · {targetText}
            </span>
            <DartSlotRow slots={m.currentDarts} compact={compact} />
          </div>
          {targetNum === 25 ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onExtraDart(25, 1)}
                className={`surface-key keypad-btn rounded-xl text-zinc-200 font-bold text-sm ${compact ? 'py-3.5 min-h-[54px]' : 'py-5 min-h-[68px]'}`}
              >
                Single Bull
              </button>
              <button
                type="button"
                onClick={() => onExtraDart(25, 2)}
                className={`keypad-btn rounded-xl bg-rose-950/80 border border-rose-600/70 text-rose-200 font-bold text-sm ${compact ? 'py-3.5 min-h-[54px]' : 'py-5 min-h-[68px]'}`}
              >
                Double Bull
              </button>
            </div>
          ) : (
            (() => {
              const allowSkips = m.clockDoubleTripleSkips !== false;
              return (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onExtraDart(targetNum, 1)}
                    className={`surface-key keypad-btn rounded-xl text-white font-bold text-sm ${compact ? 'py-3.5 min-h-[54px]' : 'py-5 min-h-[68px]'}`}
                  >
                    Single (+1)
                  </button>
                  <button
                    type="button"
                    onClick={() => onExtraDart(targetNum, 2)}
                    className={`keypad-btn rounded-xl accent-soft accent-text font-bold text-sm ${compact ? 'py-3.5 min-h-[54px]' : 'py-5 min-h-[68px]'}`}
                  >
                    Double ({allowSkips ? '+2' : '+1'})
                  </button>
                  <button
                    type="button"
                    onClick={() => onExtraDart(targetNum, 3)}
                    className={`keypad-btn rounded-xl bg-rose-950/75 border border-rose-600/60 text-rose-300 font-bold text-sm ${compact ? 'py-3.5 min-h-[54px]' : 'py-5 min-h-[68px]'}`}
                  >
                    Triple ({allowSkips ? '+3' : '+1'})
                  </button>
                </div>
              );
            })()
          )}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onExtraDart(0, 1)}
              className={`col-span-2 surface-key keypad-btn rounded-xl text-zinc-300 font-bold text-xs ${compact ? 'py-2 min-h-[40px]' : 'py-3 min-h-[46px]'}`}
            >
              Miss
            </button>
            <button
              type="button"
              onClick={onUndo}
              disabled={m.undoStack.length === 0}
              className={`keypad-btn rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-xs disabled:opacity-35 ${compact ? 'py-2 min-h-[40px]' : 'py-3 min-h-[46px]'}`}
            >
              Undo
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (m.mode === 'bobs27') {
    const targetNum = m.round <= 20 ? m.round : 25;
    const label = targetNum === 25 ? 'D-Bull' : `D${targetNum}`;
    const value = targetNum === 25 ? 50 : targetNum * 2;
    const extraCols = compact && m.players.length >= 5 ? 'grid-cols-3' : 'grid-cols-2';
    return (
      <div className={`flex-1 flex flex-col ${compact ? 'gap-1.5' : 'gap-3 pb-3'}`}>
        <div className={compact ? 'space-y-1.5' : 'space-y-2.5'}>
          <div className={`surface-card-active rounded-2xl ${compact ? 'px-3 py-2 flex items-center justify-between gap-2' : 'p-3.5'}`}>
            <div className="text-[11px] font-bold accent-text whitespace-nowrap">Round {m.round} / {m.maxRounds}</div>
            <div className={`font-display ${compact ? 'text-2xl leading-none' : 'text-3xl'} font-extrabold text-white`}>Target {label} ({value})</div>
          </div>
          <div className={`grid ${extraCols} ${compact ? 'gap-1.5' : 'gap-2'}`}>
            {m.players.map((p, idx) => (
              <div key={p.id} onClick={() => onOpenStats?.(p.id)} className={`${compact ? 'p-2 rounded-xl' : 'p-3.5 rounded-2xl'} cursor-pointer ${idx === m.turnIndex ? 'surface-card-active' : 'surface-card opacity-75'}`}>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-white truncate">{p.name}</span>
                  {typeof p.handicapStart === 'number' && p.handicapStart !== 27 && (
                    <span className="text-[9px] font-bold text-amber-300 shrink-0">S{p.handicapStart}</span>
                  )}
                </div>
                <div className={`font-display ${compact ? 'text-3xl leading-none mt-1' : 'text-4xl mt-0.5'} font-extrabold tabular-nums ${p.score < 0 ? 'text-rose-400' : 'accent-text'}`}>
                  {p.score}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className={`surface-card rounded-2xl ${compact ? 'p-3 space-y-2' : 'p-4 space-y-3'}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-white truncate">{activePlayer.name}</span>
            <DartSlotRow slots={m.currentDarts} compact={compact} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <motion.button whileTap={{ scale: 0.94 }} type="button" onClick={() => onExtraDart(targetNum, 2)} className={`${compact ? 'py-4 min-h-[62px]' : 'py-6 min-h-[82px]'} rounded-2xl accent-btn font-bold text-sm`}>
              Hit {label} (+{value})
            </motion.button>
            <motion.button whileTap={{ scale: 0.94 }} type="button" onClick={() => onExtraDart(0, 1)} className={`surface-key ${compact ? 'py-4 min-h-[62px]' : 'py-6 min-h-[82px]'} rounded-2xl text-zinc-300 font-bold text-sm`}>
              Miss (-{value} if 0/3)
            </motion.button>
          </div>
          <button type="button" onClick={onUndo} disabled={m.undoStack.length === 0} className={`w-full rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-xs disabled:opacity-35 ${compact ? 'py-2 min-h-[40px]' : 'py-3 min-h-[46px]'}`}>
            Undo
          </button>
        </div>
      </div>
    );
  }

  if (m.mode === 'shanghai') {
    const targetNum = m.round;
    const extraCols = compact && m.players.length >= 5 ? 'grid-cols-3' : 'grid-cols-2';
    return (
      <div className={`flex-1 flex flex-col ${compact ? 'gap-1.5' : 'gap-3 pb-3'}`}>
        <div className={compact ? 'space-y-1.5' : 'space-y-2.5'}>
          <div className={`surface-card-active rounded-2xl ${compact ? 'px-3 py-2 flex items-center justify-between gap-2' : 'p-3.5'}`}>
            <div className="text-[11px] font-bold accent-text whitespace-nowrap">Round {m.round} / {m.maxRounds}</div>
            <div className={`font-display ${compact ? 'text-2xl leading-none' : 'text-3xl'} font-extrabold text-white`}>Target {targetNum}</div>
          </div>
          <div className={`grid ${extraCols} ${compact ? 'gap-1.5' : 'gap-2'}`}>
            {m.players.map((p, idx) => (
              <div key={p.id} onClick={() => onOpenStats?.(p.id)} className={`${compact ? 'p-2 rounded-xl' : 'p-3 rounded-2xl'} cursor-pointer ${idx === m.turnIndex ? 'surface-card-active' : 'surface-card opacity-75'}`}>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-white truncate">{p.name}</span>
                  {typeof p.handicapStart === 'number' && p.handicapStart !== 0 && (
                    <span className="text-[9px] font-bold text-amber-300 shrink-0">
                      {p.handicapStart > 0 ? `+${p.handicapStart}` : p.handicapStart}
                    </span>
                  )}
                </div>
                <div className={`font-display ${compact ? 'text-2xl leading-none mt-1' : 'text-3xl'} font-extrabold accent-text tabular-nums`}>{p.score} pts</div>
              </div>
            ))}
          </div>
          {!compact && <ScoreWormChart series={m.players} title="Live Score Worm" />}
        </div>
        <div className={`surface-card rounded-2xl ${compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white truncate">{activePlayer.name}</span>
            <DartSlotRow slots={m.currentDarts} compact={compact} />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" onClick={() => onExtraDart(targetNum, 1)} className={`surface-key keypad-btn rounded-xl text-white font-bold text-sm ${compact ? 'py-3 min-h-[48px]' : 'py-4 min-h-[60px]'}`}>Single (+{targetNum})</button>
            <button type="button" onClick={() => onExtraDart(targetNum, 2)} className={`keypad-btn rounded-xl accent-soft accent-text font-bold text-sm ${compact ? 'py-3 min-h-[48px]' : 'py-4 min-h-[60px]'}`}>Double (+{targetNum * 2})</button>
            <button type="button" onClick={() => onExtraDart(targetNum, 3)} className={`keypad-btn rounded-xl bg-rose-950/75 border border-rose-600/60 text-rose-300 font-bold text-sm ${compact ? 'py-3 min-h-[48px]' : 'py-4 min-h-[60px]'}`}>Triple (+{targetNum * 3})</button>
            <button type="button" onClick={() => onExtraDart(0, 1)} className={`surface-key keypad-btn rounded-xl text-zinc-300 font-bold text-sm ${compact ? 'py-3 min-h-[48px]' : 'py-4 min-h-[60px]'}`}>Miss (-{targetNum} 0/3)</button>
          </div>
          <button type="button" onClick={onUndo} disabled={m.undoStack.length === 0} className={`w-full rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-xs disabled:opacity-35 ${compact ? 'py-2 min-h-[38px]' : 'py-2.5 min-h-[42px]'}`}>Undo</button>
        </div>
      </div>
    );
  }

  if (m.mode === 'bermuda') {
    const target = m.berTargets[m.round - 1];
    const isAnyDouble = target === 'DOUBLE';
    const isAnyTriple = target === 'TRIPLE';
    const isBull = target === 25;
    const targetLabel = isAnyDouble ? 'Any Double' : isAnyTriple ? 'Any Triple' : isBull ? 'Bull' : String(target);
    const extraCols = compact && m.players.length >= 5 ? 'grid-cols-3' : 'grid-cols-2';
    return (
      <div className={`flex-1 flex flex-col ${compact ? 'gap-1.5' : 'gap-3 pb-3'}`}>
        <div className={compact ? 'space-y-1.5' : 'space-y-2.5'}>
          <div className={`surface-card-active rounded-2xl ${compact ? 'px-3 py-2 flex items-center justify-between gap-2' : 'p-3.5'}`}>
            <div className="text-[11px] font-bold accent-text whitespace-nowrap">Round {m.round} / {m.maxRounds}</div>
            <div className={`font-display ${compact ? 'text-2xl leading-none' : 'text-3xl'} font-extrabold text-white`}>{targetLabel}</div>
          </div>
          <div className={`grid ${extraCols} ${compact ? 'gap-1.5' : 'gap-2'}`}>
            {m.players.map((p, idx) => (
              <div key={p.id} onClick={() => onOpenStats?.(p.id)} className={`${compact ? 'p-2 rounded-xl' : 'p-3 rounded-2xl'} cursor-pointer ${idx === m.turnIndex ? 'surface-card-active' : 'surface-card opacity-75'}`}>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-white truncate">{p.name}</span>
                  {typeof p.handicapStart === 'number' && p.handicapStart !== 0 && (
                    <span className="text-[9px] font-bold text-amber-300 shrink-0">
                      +{p.handicapStart}
                    </span>
                  )}
                </div>
                <div className={`font-display ${compact ? 'text-2xl leading-none mt-1' : 'text-3xl'} font-extrabold accent-text tabular-nums`}>{p.score} pts</div>
              </div>
            ))}
          </div>
          {!compact && <ScoreWormChart series={m.players} title="Live Score Worm" />}
        </div>
        <div className={`surface-card rounded-2xl ${compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white truncate">{activePlayer.name}</span>
            <DartSlotRow slots={m.currentDarts} compact={compact} />
          </div>
          {isAnyDouble || isAnyTriple ? (
            <div className="space-y-1.5">
              <div className="grid grid-cols-5 gap-1">
                {Array.from({ length: 20 }, (_, i) => i + 1).map((num) => (
                  <button key={num} type="button" onClick={() => onExtraDart(num, isAnyDouble ? 2 : 3)} className={`surface-key keypad-btn rounded-lg font-bold text-xs ${compact ? 'py-1.5 min-h-[34px]' : 'py-2 min-h-[40px]'} ${isAnyDouble ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {isAnyDouble ? 'D' : 'T'}{num}
                  </button>
                ))}
              </div>
              <div className={`grid ${isAnyDouble ? 'grid-cols-2' : 'grid-cols-1'} gap-1.5`}>
                {isAnyDouble && (
                  <button type="button" onClick={() => onExtraDart(25, 2)} className={`keypad-btn rounded-xl bg-rose-950/75 border border-rose-600/70 text-rose-200 font-bold text-xs ${compact ? 'py-2 min-h-[38px]' : 'py-2.5 min-h-[44px]'}`}>D-Bull (+50)</button>
                )}
                <button type="button" onClick={() => onExtraDart(0, 1)} className={`surface-key keypad-btn rounded-xl text-zinc-300 font-bold text-xs ${compact ? 'py-2 min-h-[38px]' : 'py-2.5 min-h-[44px]'}`}>Miss (0)</button>
              </div>
            </div>
          ) : isBull ? (
            <div className="grid grid-cols-3 gap-1.5">
              <button type="button" onClick={() => onExtraDart(25, 1)} className={`keypad-btn rounded-xl accent-soft accent-text font-bold text-xs ${compact ? 'py-3 min-h-[48px]' : 'py-4 min-h-[60px]'}`}>Bull (+25)</button>
              <button type="button" onClick={() => onExtraDart(25, 2)} className={`keypad-btn rounded-xl bg-rose-950/75 border border-rose-600/70 text-rose-200 font-bold text-xs ${compact ? 'py-3 min-h-[48px]' : 'py-4 min-h-[60px]'}`}>D-Bull (+50)</button>
              <button type="button" onClick={() => onExtraDart(0, 1)} className={`surface-key keypad-btn rounded-xl text-zinc-300 font-bold text-xs ${compact ? 'py-3 min-h-[48px]' : 'py-4 min-h-[60px]'}`}>Miss</button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" onClick={() => onExtraDart(target as number, 1)} className={`surface-key keypad-btn rounded-xl text-white font-bold text-sm ${compact ? 'py-3 min-h-[48px]' : 'py-4 min-h-[58px]'}`}>Single (+{target})</button>
              <button type="button" onClick={() => onExtraDart(target as number, 2)} className={`keypad-btn rounded-xl accent-soft accent-text font-bold text-sm ${compact ? 'py-3 min-h-[48px]' : 'py-4 min-h-[58px]'}`}>Double (+{(target as number) * 2})</button>
              <button type="button" onClick={() => onExtraDart(target as number, 3)} className={`keypad-btn rounded-xl bg-rose-950/75 border border-rose-600/60 text-rose-300 font-bold text-sm ${compact ? 'py-3 min-h-[48px]' : 'py-4 min-h-[58px]'}`}>Triple (+{(target as number) * 3})</button>
              <button type="button" onClick={() => onExtraDart(0, 1)} className={`surface-key keypad-btn rounded-xl text-zinc-300 font-bold text-sm ${compact ? 'py-3 min-h-[48px]' : 'py-4 min-h-[58px]'}`}>Miss (Halve 0/3)</button>
            </div>
          )}
          <button type="button" onClick={onUndo} disabled={m.undoStack.length === 0} className={`w-full rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-xs disabled:opacity-35 ${compact ? 'py-2 min-h-[38px]' : 'py-2.5 min-h-[42px]'}`}>Undo</button>
        </div>
      </div>
    );
  }

  // Scram
  const targets = [20, 19, 18, 17, 16, 15, 25];
  const stopper = m.players[m.scramStopperIdx];
  const isStopperTurn = m.turnIndex === m.scramStopperIdx;
  const closedCount = targets.filter((t) => m.scramClosed[t]).length;

  return (
    <div className={`flex-1 flex flex-col ${compact ? 'gap-1.5' : 'gap-3 pb-3'}`}>
      <div className={compact ? 'space-y-1.5' : 'space-y-2.5'}>
        <div className={`surface-card-active rounded-2xl ${compact ? 'px-3 py-2 flex items-center justify-between gap-2' : 'p-3'}`}>
          <div className="text-[11px] font-bold accent-text whitespace-nowrap">Half {m.scramHalf}/2 · {closedCount}/7 Closed</div>
          <div className="text-xs sm:text-sm font-bold text-white truncate">Stopper: <span className="text-amber-300">{stopper.name}</span></div>
        </div>
        <div className={`grid grid-cols-2 ${compact ? 'gap-1.5' : 'gap-2'}`}>
          {m.players.map((p, idx) => (
            <div key={p.id} onClick={() => onOpenStats?.(p.id)} className={`${compact ? 'p-2 rounded-xl' : 'p-3 rounded-2xl'} text-center cursor-pointer ${idx === m.turnIndex ? 'surface-card-active' : 'surface-card opacity-75'}`}>
              <div className={`text-[10px] font-bold ${idx === m.scramStopperIdx ? 'text-amber-300' : 'accent-text'}`}>
                {idx === m.scramStopperIdx ? 'Stopper' : 'Scorer'}
              </div>
              <div className="text-xs font-bold text-white truncate">
                {p.name}
                {typeof p.handicapStart === 'number' && p.handicapStart !== 0 && (
                  <span className="ml-1 text-[9px] font-bold text-amber-300">+{p.handicapStart}</span>
                )}
              </div>
              <div className={`font-display ${compact ? 'text-2xl leading-none mt-0.5' : 'text-3xl'} font-extrabold text-white tabular-nums`}>{p.score}</div>
            </div>
          ))}
        </div>
        {compact ? (
          <div className="surface-card rounded-xl p-1.5 grid grid-cols-7 gap-1">
            {targets.map((t) => {
              const isClosed = Boolean(m.scramClosed[t]);
              return (
                <div
                  key={t}
                  className={`rounded-lg py-1 text-center border ${
                    isClosed
                      ? 'bg-[#0d0d10]/70 border-white/[0.05] text-zinc-600 line-through'
                      : 'accent-soft accent-text border-current/25'
                  }`}
                >
                  <div className="font-display text-base font-bold leading-none tabular-nums">
                    {t === 25 ? 'B' : t}
                  </div>
                  <div className="text-[8px] font-bold uppercase mt-0.5 leading-none">
                    {isClosed ? 'Off' : 'Open'}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="surface-card rounded-2xl overflow-hidden">
            {targets.map((t) => {
              const isClosed = Boolean(m.scramClosed[t]);
              return (
                <div key={t} className={`flex items-center justify-between px-3.5 py-1.5 border-b border-white/[0.08] last:border-none ${isClosed ? 'opacity-40' : ''}`}>
                  <span className={`font-display text-lg font-bold ${isClosed ? 'line-through text-zinc-500' : 'text-white'}`}>{t === 25 ? 'BULL' : t}</span>
                  <span className={`text-[11px] font-bold ${isClosed ? 'text-rose-400' : 'accent-text'}`}>{isClosed ? 'Closed' : 'Open'}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
        <div className={`surface-card rounded-2xl ${compact ? 'px-2.5 py-1.5' : 'px-3.5 py-2'} flex items-center justify-between gap-2`}>
          <span className="text-xs font-bold text-white truncate">{activePlayer.name}</span>
          <div className="flex items-center gap-1.5">
            <InputSwitchChip inputMode={inputMode} onSelect={onSetInputMode} />
            <DartSlotRow slots={m.currentDarts} compact={compact} />
          </div>
        </div>
        {inputMode === 'dartboard' ? (
          <InteractiveDartboard
            activeTargetsOnly={targets.filter((t) => !m.scramClosed[t])}
            onThrow={(base, mult) => {
              if (base >= 15 || base === 25 || base === 0) onExtraDart(base, mult);
              else onExtraDart(0, 1);
            }}
            onUndo={onUndo}
            undoDisabled={m.undoStack.length === 0}
            compact={compact}
            sizeClass={compact ? 'w-full max-w-[min(100%,39dvh,270px)]' : 'w-full max-w-[290px]'}
          />
        ) : (
          <>
            {!isStopperTurn && <MultiplierRow mult={m.multiplier} onSetMult={onSetMultiplier} onUndo={onUndo} undoDisabled={m.undoStack.length === 0} compact={compact} />}
            <div className={`grid grid-cols-4 ${compact ? 'gap-1' : 'gap-1.5'}`}>
              {[20, 19, 18, 17, 16, 15].map((num) => (
                <button key={num} type="button" onClick={() => onExtraDart(num)} className={`surface-key keypad-btn rounded-xl font-display text-2xl font-bold ${compact ? 'py-2 min-h-[44px]' : 'py-3 min-h-[52px]'} ${m.scramClosed[num] ? 'opacity-35 text-zinc-500' : 'text-white'}`}>
                  {num}
                </button>
              ))}
              <button type="button" onClick={() => onExtraDart(25)} className={`keypad-btn rounded-xl bg-rose-950/75 border border-rose-600/60 text-rose-300 font-bold text-sm ${compact ? 'py-2 min-h-[44px]' : 'py-3 min-h-[52px]'} ${m.scramClosed[25] ? 'opacity-35' : ''}`}>Bull</button>
              <button type="button" onClick={() => onExtraDart(0, 1)} className={`surface-key keypad-btn rounded-xl text-zinc-400 font-bold text-xs ${compact ? 'py-2 min-h-[44px]' : 'py-3 min-h-[52px]'}`}>Miss</button>
            </div>
            {isStopperTurn && (
              <button type="button" onClick={onUndo} disabled={m.undoStack.length === 0} className={`w-full rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-xs disabled:opacity-35 ${compact ? 'py-2 min-h-[38px]' : 'py-2.5 min-h-[42px]'}`}>Undo</button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
