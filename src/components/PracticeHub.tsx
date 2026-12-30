import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  CalendarCheck,
  ChevronRight,
  Flame,
  Play,
  Smartphone,
  Target,
  Timer,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { SoundFX } from '../audio';
import {
  type ActivePracticeConfig,
  type CheckoutRangeId,
  createEmptyPracticeBests,
  DAILY_PRACTICE_CHECKOUT_MAX_SCORE,
  DAILY_PRACTICE_STANDARD_CHECKOUTS,
  getAdjacentBoardNumbers,
  getDailyCombineSessionTier,
  getDailyCombineStatus,
  getDailyCombineTier,
  getDailyPracticeStatus,
  getDaysSinceLastBenchmark,
  getNextDailyCombineTier,
  getPlayerColorPalette,
  isLinkedDailyDoublesClockSession,
  isValidCheckoutTarget,
  type PracticeKind,
  type PracticeStore,
  SCORING_DRILL_PRESETS,
  type ScoringDrillId,
} from '../practice';
import type { PlayerProfile } from '../types';
import { PracticeDetailModal } from './PracticeDetailModal';

interface PracticeHubProps {
  players: PlayerProfile[];
  practiceStore: PracticeStore;
  defaultPlayerId?: string;
  onSetDefaultPlayer?: (playerId: string) => void;
  onStartPractice: (config: ActivePracticeConfig) => void;
  onResumeSavedPractice?: (id: string) => void;
  onDeleteSavedPractice?: (id: string) => void;
  onDeleteSession?: (id: string) => void;
  onReassignSession?: (sessionId: string, newPlayer: PlayerProfile) => void;
  onOpenPracticeHistory?: () => void;
  onOpenDailyTrends?: (playerId: string, mode?: PracticeKind) => void;
}

const PRACTICE_TABS: Array<{
  id: PracticeKind;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'daily_practice', label: 'Daily', Icon: CalendarCheck },
  { id: 'daily_combine', label: 'Bench', Icon: Award },
  { id: 'doubles_clock', label: 'Doubles', Icon: Timer },
  { id: 'checkout', label: 'Outs', Icon: Target },
  { id: 'scoring', label: 'Scoring', Icon: TrendingUp },
];

export const PracticeHub: React.FC<PracticeHubProps> = ({
  players,
  practiceStore,
  defaultPlayerId,
  onSetDefaultPlayer,
  onStartPractice,
  onResumeSavedPractice,
  onDeleteSavedPractice,
  onDeleteSession,
  onReassignSession,
  onOpenPracticeHistory,
  onOpenDailyTrends,
}) => {
  const [kind, setKind] = useState<PracticeKind>('daily_practice');
  const [playerId, setPlayerId] = useState<string>(() => {
    if (defaultPlayerId && players.some((p) => p.id === defaultPlayerId)) {
      return defaultPlayerId;
    }
    return players[0]?.id || '';
  });
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  useEffect(() => {
    if (defaultPlayerId && players.some((p) => p.id === defaultPlayerId)) {
      setPlayerId(defaultPlayerId);
    }
  }, [defaultPlayerId, players]);

  const selectedSession = selectedSessionId
    ? practiceStore.sessions.find((s) => s.id === selectedSessionId) ?? null
    : null;

  // Daily Practice 3-stage options
  const [dailyPracticeTarget, setDailyPracticeTarget] = useState<20 | 19>(20);
  const [dailyPracticeIncludeBull, setDailyPracticeIncludeBull] = useState<boolean>(false);
  const [dailyPracticeCheckoutMode, setDailyPracticeCheckoutMode] = useState<'standard' | 'random'>('standard');

  // Checkout options
  const [checkoutRange, setCheckoutRange] = useState<CheckoutRangeId>('41-100');
  const [checkoutCustomInput, setCheckoutCustomInput] = useState<string>('81');
  const [checkoutDartsPerAttempt, setCheckoutDartsPerAttempt] = useState<3 | 6 | 0>(3);

  // Doubles Around the Clock options
  const [doublesClockIncludeBull, setDoublesClockIncludeBull] = useState<boolean>(false);

  // Scoring drill options
  const [scoringDrill, setScoringDrill] = useState<ScoringDrillId>('100at20');
  const [scoringCustomTarget, setScoringCustomTarget] = useState<number>(20);
  const [scoringCustomDarts, setScoringCustomDarts] = useState<51 | 99>(99);

  const activePlayer =
    players.find((p) => p.id === playerId) ||
    (defaultPlayerId ? players.find((p) => p.id === defaultPlayerId) : undefined) ||
    players[0];
  const effectivePlayerId = activePlayer?.id || '';
  const isDefaultPhonePlayer = Boolean(
    effectivePlayerId && defaultPlayerId && effectivePlayerId === defaultPlayerId
  );
  const bests =
    (effectivePlayerId && practiceStore.bestsByPlayer[effectivePlayerId]) ||
    createEmptyPracticeBests();

  const parsedCustom = Number(checkoutCustomInput);
  const customValid = isValidCheckoutTarget(parsedCustom);

  const savedPractices = practiceStore.savedPractices ?? [];
  const recentForPlayer = practiceStore.sessions
    .filter((s) => !isLinkedDailyDoublesClockSession(s))
    .slice(0, 6);
  const dailyPracticeStatus = getDailyPracticeStatus(practiceStore.sessions, effectivePlayerId);
  const dailyStatus = getDailyCombineStatus(practiceStore.sessions, effectivePlayerId);
  const daysSinceBenchmark = getDaysSinceLastBenchmark(practiceStore.sessions, effectivePlayerId);
  const bestDailyScore = bests.bestDailyCombineScore;
  const dailyTierInfo = getNextDailyCombineTier(bestDailyScore ?? 0);
  const lastDailyTier =
    typeof dailyStatus.lastSession?.details?.totalPoints === 'number'
      ? getDailyCombineTier(dailyStatus.lastSession.details.totalPoints)
      : null;

  const handleLaunch = () => {
    if (!effectivePlayerId) return;
    if (kind === 'checkout' && checkoutRange === 'custom' && !customValid) return;
    SoundFX.tap();
    onStartPractice({
      kind,
      playerId: effectivePlayerId,
      checkoutRange,
      checkoutCustomTarget: customValid ? parsedCustom : 81,
      checkoutDartsPerAttempt,
      doublesClockIncludeBull,
      scoringDrill,
      scoringCustomTarget,
      scoringCustomDarts,
      dailyPracticeTarget,
      dailyPracticeIncludeBull,
      dailyPracticeCheckoutMode,
    });
  };

  return (
    <div className="space-y-4">
      {/* Saved In-Progress Practice Sessions */}
      {savedPractices.length > 0 && onResumeSavedPractice && (
        <section className="surface-card rounded-2xl p-4 space-y-2.5 border-amber-500/35">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-extrabold uppercase tracking-tight text-amber-300 leading-none">
              Saved Practice
            </h2>
            <span className="font-mono-stat text-xs text-zinc-400">{savedPractices.length}</span>
          </div>
          <div className="divide-y divide-white/[0.07]">
            {savedPractices.map((sp) => (
              <motion.div
                key={sp.id}
                layout
                className="flex items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{sp.label}</div>
                  <div className="text-xs text-zinc-400 truncate mt-0.5 flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-sm shrink-0 inline-block"
                      style={{ backgroundColor: sp.playerColor }}
                    />
                    <span className="truncate">
                      {sp.playerName} · {sp.progressLabel} · {sp.savedAt}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onResumeSavedPractice(sp.id)}
                    className="px-3.5 py-2 rounded-lg accent-btn font-bold text-xs min-h-[40px]"
                  >
                    Resume
                  </button>
                  {onDeleteSavedPractice && (
                    <button
                      type="button"
                      onClick={() => onDeleteSavedPractice(sp.id)}
                      aria-label={`Delete ${sp.label}`}
                      className="min-w-[40px] min-h-[40px] rounded-lg surface-key text-zinc-400 hover:text-rose-300 flex items-center justify-center active:scale-90 transition-transform"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {/* Player Selector Strip */}
      <section className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none">
            Practicing As
          </h2>
          {activePlayer && (
            <span className="text-xs text-zinc-400">
              Pref double:{' '}
              <span className="font-bold accent-text">
                {activePlayer.preferredDouble === 'any' ? 'Standard' : activePlayer.preferredDouble}
              </span>
            </span>
          )}
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {players.map((p) => {
            const selected = p.id === effectivePlayerId;
            const isMine = Boolean(defaultPlayerId && p.id === defaultPlayerId);
            return (
              <motion.button
                key={p.id}
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  SoundFX.tap();
                  setPlayerId(p.id);
                }}
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 shrink-0 min-h-[42px] transition-colors ${
                  selected
                    ? 'accent-soft text-white'
                    : 'surface-inset text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: p.color }}
                />
                <span className="whitespace-nowrap">{p.name}</span>
                {isMine && <Smartphone className="w-3 h-3 accent-text shrink-0" aria-label="This phone" />}
              </motion.button>
            );
          })}
        </div>

        {onSetDefaultPlayer && activePlayer && (
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-zinc-400 inline-flex items-center gap-1.5 min-w-0 truncate">
              <Smartphone className="w-3.5 h-3.5 accent-text shrink-0" />
              {isDefaultPhonePlayer
                ? `${activePlayer.name} is always selected first on this phone`
                : 'Make this player default on this phone?'}
            </span>
            {!isDefaultPhonePlayer && (
              <button
                type="button"
                onClick={() => {
                  SoundFX.tap();
                  onSetDefaultPlayer(activePlayer.id);
                }}
                className="px-2.5 py-1 rounded-lg surface-key text-[11px] font-bold accent-text shrink-0 whitespace-nowrap min-h-[32px]"
              >
                Set as Mine
              </button>
            )}
          </div>
        )}

        {/* Personal Bests Row */}
        <div className="grid grid-cols-3 divide-x divide-white/[0.08] pt-3 hairline-t text-center tabular-nums">
          <div className="px-1">
            <div className="text-[10px] text-zinc-400 truncate">Dbl Clock</div>
            <div className="font-display text-2xl font-extrabold text-sky-300 leading-tight mt-0.5">
              {bests.bestDoublesClockDarts
                ? `${bests.bestDoublesClockDarts}d`
                : bests.bestDoublesClockBullDarts
                  ? `${bests.bestDoublesClockBullDarts}d`
                  : '—'}
            </div>
          </div>
          <div className="px-1">
            <div className="text-[10px] text-zinc-400 truncate">CO Streak</div>
            <div className="font-display text-2xl font-extrabold text-amber-300 leading-tight mt-0.5">
              {bests.bestCheckoutStreak}
            </div>
          </div>
          <div className="px-1">
            <div className="text-[10px] text-zinc-400 truncate">99@20</div>
            <div className="font-display text-2xl font-extrabold text-white leading-tight mt-0.5">
              {bests.bestScoring3DA['100at20']
                ? bests.bestScoring3DA['100at20'].toFixed(1)
                : '—'}
            </div>
          </div>
        </div>
      </section>

      {/* Practice Mode Selector */}
      <div className="grid grid-cols-5 gap-1 surface-inset p-1 rounded-xl">
        {PRACTICE_TABS.map(({ id, label, Icon }) => {
          const active = kind === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                SoundFX.tap();
                setKind(id);
              }}
              className={`relative py-2 px-0.5 rounded-lg text-[10px] font-bold min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors whitespace-nowrap ${
                active ? 'text-[var(--accent-contrast)]' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="practice-kind-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                  className="absolute inset-0 rounded-lg accent-btn"
                />
              )}
              <Icon className="w-3.5 h-3.5 relative z-10 shrink-0" />
              <span className="relative z-10 leading-none">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Mode Configuration Card */}
      <AnimatePresence mode="wait">
        {kind === 'daily_practice' && (
          <motion.section
            key="cfg-daily-practice"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="surface-card rounded-2xl p-4 space-y-3.5"
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${
                      dailyPracticeStatus.doneToday
                        ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
                        : 'accent-soft border-current/35 accent-text'
                    }`}
                  >
                    {dailyPracticeStatus.doneToday ? 'Done Today' : 'Ready Today'}
                  </span>
                  {dailyPracticeStatus.streakDays > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 font-mono-stat">
                      <Flame className="w-3.5 h-3.5" />
                      {dailyPracticeStatus.streakDays}d streak
                    </span>
                  )}
                </div>
                <h3 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none mt-2">
                  Daily Practice Mode
                </h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  Three focused stages every day: Power Scoring, Doubles Clock, and Checkout Ladder.
                </p>
              </div>
              {(bests.bestDailyPracticeScoring3DA !== null || bests.bestDailyPracticeCheckoutScore !== null) && (
                <div className="text-right shrink-0 tabular-nums space-y-0.5">
                  <div className="text-[10px] text-zinc-400">Personal Bests</div>
                  <div className="font-mono-stat text-xs font-bold text-white">
                    {bests.bestDailyPracticeScoring3DA !== null
                      ? `${bests.bestDailyPracticeScoring3DA.toFixed(1)} 3DA`
                      : '— 3DA'}
                  </div>
                  <div className="font-mono-stat text-xs font-bold text-amber-300">
                    {bests.bestDailyPracticeCheckoutScore !== null
                      ? `${bests.bestDailyPracticeCheckoutScore}/${DAILY_PRACTICE_CHECKOUT_MAX_SCORE} CO`
                      : `—/${DAILY_PRACTICE_CHECKOUT_MAX_SCORE} CO`}
                  </div>
                </div>
              )}
            </div>

            {/* Stage 1 Target */}
            <div className="surface-inset rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-white">1. Power Scoring · 30 Darts</div>
                  <div className="text-[11px] text-zinc-400">10 visits at one target · S=1× D=2× T=3×</div>
                </div>
                <div className="inline-flex p-0.5 rounded-lg bg-[#0d0d10] border border-white/[0.08] shrink-0">
                  {([20, 19] as const).map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        SoundFX.tap();
                        setDailyPracticeTarget(num);
                      }}
                      className={`px-3 py-1.5 rounded-md font-mono-stat text-xs font-bold min-h-[34px] transition-colors ${
                        dailyPracticeTarget === num ? 'accent-btn' : 'text-zinc-400'
                      }`}
                    >
                      {num}s
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Stage 2 Doubles Clock */}
            <div className="surface-inset rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">2. Doubles Clock</div>
                  <div className="text-[11px] text-zinc-400">Counts toward Doubles Clock records &amp; stats</div>
                </div>
                <div className="inline-flex p-0.5 rounded-lg bg-[#0d0d10] border border-white/[0.08] shrink-0">
                  {(
                    [
                      { val: false, label: 'D1–20' },
                      { val: true, label: '+Bull' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={String(opt.val)}
                      type="button"
                      onClick={() => {
                        SoundFX.tap();
                        setDailyPracticeIncludeBull(opt.val);
                      }}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-bold min-h-[34px] transition-colors ${
                        dailyPracticeIncludeBull === opt.val ? 'accent-btn' : 'text-zinc-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Stage 3 Checkout Ladder */}
            <div className="surface-inset rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">3. Checkout Ladder · 30 Darts</div>
                  <div className="text-[11px] text-zinc-400">3d/target · ≤2d = 3 pts, 3d = 2 pts (max 30)</div>
                </div>
                <div className="inline-flex p-0.5 rounded-lg bg-[#0d0d10] border border-white/[0.08] shrink-0">
                  {(
                    [
                      { val: 'standard' as const, label: 'Std 10' },
                      { val: 'random' as const, label: '41–100' },
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => {
                        SoundFX.tap();
                        setDailyPracticeCheckoutMode(opt.val);
                      }}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-bold min-h-[34px] transition-colors ${
                        dailyPracticeCheckoutMode === opt.val ? 'accent-btn' : 'text-zinc-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="text-[10px] text-zinc-500 font-mono-stat pt-1 hairline-t">
                {dailyPracticeCheckoutMode === 'standard'
                  ? `Targets: ${DAILY_PRACTICE_STANDARD_CHECKOUTS.join(', ')}`
                  : '10 random checkout numbers between 41 and 100 each run'}
              </div>
            </div>

            {/* Direct Shortcut to Trends */}
            {onOpenDailyTrends && (
              <button
                type="button"
                onClick={() => {
                  SoundFX.tap();
                  onOpenDailyTrends(effectivePlayerId, 'daily_practice');
                }}
                className="w-full py-2.5 px-3 rounded-xl surface-key text-xs font-bold accent-text min-h-[42px] inline-flex items-center justify-between gap-2 active:scale-[0.98] transition-transform"
              >
                <span className="inline-flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 shrink-0" />
                  See Improvement &amp; Trends
                </span>
                <span className="inline-flex items-center gap-0.5 text-[11px] text-zinc-400 font-mono-stat">
                  {dailyPracticeStatus.totalRuns} run{dailyPracticeStatus.totalRuns === 1 ? '' : 's'}
                  <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </button>
            )}
          </motion.section>
        )}

        {kind === 'daily_combine' && (
          <motion.section
            key="cfg-daily-combine"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="surface-card rounded-2xl p-4 space-y-3.5"
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md border bg-amber-500/15 border-amber-400/45 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                    Benchmark Test
                  </span>
                  <span className="text-[11px] font-semibold text-zinc-400 font-mono-stat">
                    {daysSinceBenchmark === null || daysSinceBenchmark >= 7
                      ? 'Due for weekly check-in'
                      : daysSinceBenchmark === 0
                        ? 'Tested today'
                        : `Last tested ${daysSinceBenchmark}d ago`}
                  </span>
                </div>
                <h3 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none mt-2">
                  JDC Benchmark Test
                </h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  A 57-dart progress test meant to be played about once a week to measure overall improvement across color tiers.
                </p>
              </div>
              {bestDailyScore !== null && (
                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-[10px] text-zinc-400">Best Tier</div>
                  <div className="mt-1 flex justify-end">
                    <span
                      className={`px-2.5 py-0.5 rounded-md border text-xs font-extrabold uppercase tracking-wide inline-flex items-center gap-1.5 ${dailyTierInfo.current.bgClass} ${dailyTierInfo.current.textClass} ${dailyTierInfo.current.borderClass}`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/60"
                        style={{ backgroundColor: dailyTierInfo.current.swatchHex }}
                      />
                      {dailyTierInfo.current.id}
                    </span>
                  </div>
                  <div className="font-mono-stat text-[11px] text-zinc-300 mt-1">{bestDailyScore} pts</div>
                </div>
              )}
            </div>

            {/* 3-Block Breakdown */}
            <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Block 1 · 18d</div>
                <div className="text-xs font-bold text-white mt-0.5">Shanghai 10–15</div>
                <div className="text-[10px] text-zinc-500 mt-0.5">S+D+T = +100</div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Block 2 · 21d</div>
                <div className="text-xs font-bold text-amber-300 mt-0.5">D1–D20 + Bull</div>
                <div className="text-[10px] text-zinc-500 mt-0.5">50 / 100 pts</div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Block 3 · 18d</div>
                <div className="text-xs font-bold accent-text mt-0.5">Shanghai 15–20</div>
                <div className="text-[10px] text-zinc-500 mt-0.5">S+D+T = +100</div>
              </div>
            </div>

            {/* Tier Progress Bar */}
            <div className="surface-inset rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] tabular-nums">
                <span className="font-semibold text-zinc-300">
                  {bestDailyScore !== null ? (
                    <>
                      Current Best:{' '}
                      <span className="font-bold" style={{ color: dailyTierInfo.current.hex }}>
                        {dailyTierInfo.current.id} ({bestDailyScore} pts)
                      </span>
                    </>
                  ) : (
                    'Complete your first benchmark to earn a tier'
                  )}
                </span>
                <span className="text-zinc-400 font-mono-stat">
                  {dailyTierInfo.next
                    ? `+${dailyTierInfo.pointsNeeded} to ${dailyTierInfo.next.id}`
                    : 'Max Tier'}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${bestDailyScore !== null ? dailyTierInfo.progressPct : 0}%`,
                    backgroundColor: dailyTierInfo.current.hex,
                  }}
                />
              </div>
              {dailyStatus.lastSession && (
                <div className="flex items-center justify-between text-[11px] pt-1 hairline-t tabular-nums">
                  <span className="text-zinc-400 inline-flex items-center gap-1.5 flex-wrap">
                    <span>
                      Last test:{' '}
                      <span className="font-bold text-white">
                        {dailyStatus.lastSession.details?.totalPoints ?? 0} pts
                      </span>
                    </span>
                    {lastDailyTier && (
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wide inline-flex items-center gap-1 ${lastDailyTier.bgClass} ${lastDailyTier.textClass} ${lastDailyTier.borderClass}`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0 border border-white/60"
                          style={{ backgroundColor: lastDailyTier.swatchHex }}
                        />
                        {lastDailyTier.id}
                      </span>
                    )}
                  </span>
                  {dailyStatus.deltaFromPrev !== null && (
                    <span
                      className={`inline-flex items-center gap-0.5 font-mono-stat font-bold ${
                        dailyStatus.deltaFromPrev > 0
                          ? 'text-emerald-400'
                          : dailyStatus.deltaFromPrev < 0
                            ? 'text-rose-400'
                            : 'text-zinc-400'
                      }`}
                    >
                      {dailyStatus.deltaFromPrev > 0 ? (
                        <TrendingUp className="w-3 h-3" />
                      ) : dailyStatus.deltaFromPrev < 0 ? (
                        <TrendingDown className="w-3 h-3" />
                      ) : null}
                      {dailyStatus.deltaFromPrev > 0 ? '+' : ''}
                      {dailyStatus.deltaFromPrev} vs prev
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Direct Shortcut to Benchmark Trends */}
            {onOpenDailyTrends && (
              <button
                type="button"
                onClick={() => {
                  SoundFX.tap();
                  onOpenDailyTrends(effectivePlayerId, 'daily_combine');
                }}
                className="w-full py-2.5 px-3 rounded-xl surface-key text-xs font-bold accent-text min-h-[42px] inline-flex items-center justify-between gap-2 active:scale-[0.98] transition-transform"
              >
                <span className="inline-flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 shrink-0" />
                  See Benchmark Trends
                </span>
                <span className="inline-flex items-center gap-0.5 text-[11px] text-zinc-400 font-mono-stat">
                  {dailyStatus.totalRuns} test{dailyStatus.totalRuns === 1 ? '' : 's'}
                  <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </button>
            )}
          </motion.section>
        )}

        {kind === 'checkout' && (
          <motion.section
            key="cfg-checkout"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="surface-card rounded-2xl p-4 space-y-3.5"
          >
            <div>
              <h3 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none">
                Checkout Practice
              </h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Practice finishing under pressure using your preferred finishing double routes.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-zinc-400">Target range</div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: '41-100', label: '41–100', desc: '2-dart & double outs' },
                    { id: '101-170', label: '101–170', desc: 'Big ton+ finishes' },
                    { id: 'all', label: '41–170', desc: 'Full random mix' },
                    { id: 'custom', label: 'Custom', desc: 'Drill one exact out' },
                  ] as const
                ).map((r) => {
                  const active = checkoutRange === r.id;
                  return (
                    <motion.button
                      key={r.id}
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        SoundFX.tap();
                        setCheckoutRange(r.id);
                      }}
                      className={`p-3 rounded-xl border text-left min-h-[58px] transition-colors ${
                        active ? 'accent-soft text-white' : 'surface-inset text-zinc-400'
                      }`}
                    >
                      <div className={`text-sm font-bold ${active ? 'accent-text' : 'text-white'}`}>
                        {r.label}
                      </div>
                      <div className="text-[11px] opacity-80">{r.desc}</div>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5 pt-1 hairline-t">
              <div className="text-xs font-semibold text-amber-300 pt-2">Pressure Drills</div>
              <div className="grid grid-cols-1 gap-2">
                {(
                  [
                    {
                      id: '121' as const,
                      label: '121 Ladder',
                      desc: '9 darts · Hit to climb +1, miss drops -1 (floor 121)',
                      pbLabel: 'PB Peak',
                      pbValue: bests.best121Peak > 0 ? String(bests.best121Peak) : '—',
                    },
                    {
                      id: 'catch40' as const,
                      label: 'Catch 40 (61–100)',
                      desc: '6 darts per out · +3 pts (2d), +2 pts (3d), +1 pt (4–6d)',
                      pbLabel: 'PB Score',
                      pbValue: bests.bestCatch40Score > 0 ? `${bests.bestCatch40Score}/120` : '—',
                    },
                  ]
                ).map((d) => {
                  const active = checkoutRange === d.id;
                  return (
                    <motion.button
                      key={d.id}
                      type="button"
                      whileTap={{ scale: 0.975 }}
                      onClick={() => {
                        SoundFX.tap();
                        setCheckoutRange(d.id);
                      }}
                      className={`w-full p-3 rounded-xl border text-left min-h-[58px] transition-colors flex items-center justify-between gap-3 ${
                        active ? 'accent-soft text-white' : 'surface-inset text-zinc-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className={`text-sm font-bold ${active ? 'accent-text' : 'text-white'}`}>
                          {d.label}
                        </div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">{d.desc}</div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-[10px] text-zinc-500">{d.pbLabel}</div>
                        <div className="font-mono-stat text-sm font-bold text-amber-300">
                          {d.pbValue}
                        </div>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {checkoutRange === 'custom' && (
              <div className="space-y-1.5">
                <label htmlFor="custom-out-input" className="text-xs font-semibold text-zinc-400">
                  Target checkout (2–170)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="custom-out-input"
                    type="number"
                    min={2}
                    max={170}
                    value={checkoutCustomInput}
                    onChange={(e) => setCheckoutCustomInput(e.target.value)}
                    className="w-28 bg-[#0d0d10] border border-white/12 rounded-xl px-3 py-2.5 text-base font-bold font-mono-stat text-white min-h-[44px]"
                  />
                  <span className={`text-xs ${customValid ? 'text-zinc-400' : 'text-rose-400 font-semibold'}`}>
                    {customValid ? 'Valid finish' : 'No 3-dart checkout on this number'}
                  </span>
                </div>
              </div>
            )}

            {checkoutRange === '121' || checkoutRange === 'catch40' ? (
              <div className="pt-2 hairline-t text-[11px] text-zinc-400 flex items-center justify-between gap-2">
                <span>Attempt Budget</span>
                <span className="font-bold text-white">
                  {checkoutRange === '121' ? '9 Darts (3 Visits) · Bogeys Skipped' : '6 Darts (2 Visits) · 40 Targets'}
                </span>
              </div>
            ) : (
              <div className="space-y-1.5 pt-1 hairline-t">
                <div className="text-xs font-semibold text-zinc-400 pt-2">Darts per target</div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { val: 3, label: '3 Darts' },
                      { val: 6, label: '6 Darts' },
                      { val: 0, label: 'Until Out' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setCheckoutDartsPerAttempt(opt.val)}
                      className={`py-2.5 rounded-xl border text-xs font-bold min-h-[44px] transition-colors ${
                        checkoutDartsPerAttempt === opt.val
                          ? 'accent-btn border-transparent'
                          : 'surface-inset text-zinc-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </motion.section>
        )}

        {kind === 'doubles_clock' && (
          <motion.section
            key="cfg-doubles-clock"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="surface-card rounded-2xl p-4 space-y-3.5"
          >
            <div>
              <h3 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none">
                Doubles Around the Clock
              </h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Unlimited darts to hit D1 through D20 in order. Lower total darts is better—tracks exact tries per double.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-zinc-400">Finishing Bullseye</div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      val: false,
                      label: 'D1–D20 Only',
                      desc: '20 doubles · Classic run',
                    },
                    {
                      val: true,
                      label: 'D1–D20 + Bull',
                      desc: '21 targets · End on 50',
                    },
                  ] as const
                ).map((opt) => {
                  const active = doublesClockIncludeBull === opt.val;
                  return (
                    <motion.button
                      key={String(opt.val)}
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => setDoublesClockIncludeBull(opt.val)}
                      className={`p-3 rounded-xl border text-left min-h-[58px] transition-colors ${
                        active ? 'accent-soft text-white' : 'surface-inset text-zinc-400'
                      }`}
                    >
                      <div className={`text-sm font-bold ${active ? 'accent-text' : 'text-white'}`}>
                        {opt.label}
                      </div>
                      <div className="text-[11px] opacity-80">{opt.desc}</div>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 hairline-t text-center tabular-nums">
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Best D1–D20</div>
                <div className="font-mono-stat text-base font-bold accent-text mt-0.5">
                  {bests.bestDoublesClockDarts ? `${bests.bestDoublesClockDarts} darts` : '—'}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Best D1–D20 + Bull</div>
                <div className="font-mono-stat text-base font-bold text-amber-300 mt-0.5">
                  {bests.bestDoublesClockBullDarts
                    ? `${bests.bestDoublesClockBullDarts} darts`
                    : '—'}
                </div>
              </div>
            </div>
          </motion.section>
        )}

        {kind === 'scoring' && (
          <motion.section
            key="cfg-scoring"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="surface-card rounded-2xl p-4 space-y-3"
          >
            <div>
              <h3 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none">
                Scoring Drills
              </h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Measure grouping, treble rate, and 3-dart average on classic practice benchmarks.
              </p>
            </div>

            <div className="space-y-2">
              {SCORING_DRILL_PRESETS.map((preset) => {
                const active = scoringDrill === preset.id;
                const pb = bests.bestScoring3DA[preset.id];
                const [adjLeft, adjRight] = getAdjacentBoardNumbers(scoringCustomTarget);
                return (
                  <div key={preset.id} className="space-y-2">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => setScoringDrill(preset.id)}
                      className={`w-full p-3.5 rounded-xl border text-left min-h-[60px] transition-colors flex items-center justify-between gap-3 ${
                        active ? 'accent-soft text-white' : 'surface-inset text-zinc-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className={`text-sm font-bold ${active ? 'accent-text' : 'text-white'}`}>
                          {preset.label}
                        </div>
                        <div className="text-xs text-zinc-400 mt-0.5">{preset.desc}</div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-[10px] text-zinc-500">PB Avg</div>
                        <div className="font-mono-stat text-sm font-bold text-white">
                          {pb ? pb.toFixed(1) : '—'}
                        </div>
                      </div>
                    </motion.button>

                    <AnimatePresence initial={false}>
                      {preset.id === 'custom' && active && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          className="overflow-hidden"
                        >
                          <div className="surface-inset rounded-xl p-3 space-y-3 border border-white/[0.08]">
                            {/* Dart count choice */}
                            <div className="space-y-1.5">
                              <div className="text-xs font-semibold text-zinc-400">
                                Number of Darts
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                {([51, 99] as const).map((cnt) => {
                                  const selected = scoringCustomDarts === cnt;
                                  return (
                                    <button
                                      key={cnt}
                                      type="button"
                                      onClick={() => {
                                        SoundFX.tap();
                                        setScoringCustomDarts(cnt);
                                      }}
                                      className={`py-2.5 rounded-xl border font-bold text-xs min-h-[46px] transition-colors ${
                                        selected
                                          ? 'accent-soft accent-text border-current/40'
                                          : 'surface-key text-zinc-300'
                                      }`}
                                    >
                                      {cnt} Darts ({cnt / 3} turns)
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Target number selector */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-zinc-400">Target Number</span>
                                <span className="text-[11px] accent-text font-semibold tabular-nums">
                                  {scoringCustomTarget === 25
                                    ? 'Outer 25 & Inner 50'
                                    : `Sides: ${adjLeft} & ${adjRight}`}
                                </span>
                              </div>
                              <div className="grid grid-cols-5 gap-1.5">
                                {Array.from({ length: 20 }, (_, i) => i + 1).map((num) => {
                                  const selected = scoringCustomTarget === num;
                                  return (
                                    <button
                                      key={num}
                                      type="button"
                                      onClick={() => {
                                        SoundFX.tap();
                                        setScoringCustomTarget(num);
                                      }}
                                      className={`py-2 rounded-lg border font-display text-xl font-bold tabular-nums min-h-[40px] transition-colors ${
                                        selected
                                          ? 'accent-btn border-transparent'
                                          : 'surface-key text-white'
                                      }`}
                                    >
                                      {num}
                                    </button>
                                  );
                                })}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  SoundFX.tap();
                                  setScoringCustomTarget(25);
                                }}
                                className={`w-full py-2 rounded-lg border text-xs font-bold min-h-[40px] transition-colors ${
                                  scoringCustomTarget === 25
                                    ? 'bg-rose-600 text-white border-rose-400'
                                    : 'bg-rose-950/60 border-rose-700/50 text-rose-200'
                                }`}
                              >
                                Bull (25 / 50)
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Primary Launch Button */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        disabled={kind === 'checkout' && checkoutRange === 'custom' && !customValid}
        onClick={handleLaunch}
        className="w-full py-3.5 rounded-xl accent-btn font-display text-[28px] font-black uppercase tracking-tight leading-none min-h-[56px] inline-flex items-center justify-center gap-2 disabled:opacity-40"
      >
        <Play className="w-5 h-5 fill-current" />
        Start{' '}
        {kind === 'daily_practice'
          ? 'Daily Practice'
          : kind === 'daily_combine'
            ? 'Benchmark Test'
            : kind === 'checkout'
              ? checkoutRange === '121'
                ? '121 Ladder'
                : checkoutRange === 'catch40'
                  ? 'Catch 40'
                  : 'Checkout Practice'
              : kind === 'doubles_clock'
                ? 'Doubles Clock'
                : 'Scoring Drill'}
      </motion.button>

      {/* Recent Practice Sessions */}
      {recentForPlayer.length > 0 && (
        <section className="surface-card rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-xl font-extrabold uppercase tracking-tight text-white leading-none inline-flex items-center gap-1.5">
              <Flame className="w-4 h-4 accent-text" />
              Recent Practice
            </h3>
            {onOpenPracticeHistory ? (
              <button
                type="button"
                onClick={() => {
                  SoundFX.tap();
                  onOpenPracticeHistory();
                }}
                className="text-xs font-bold accent-text inline-flex items-center gap-0.5 min-h-[32px] px-1 active:opacity-75"
              >
                Full History &amp; Heatmaps
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span className="font-mono-stat text-xs text-zinc-400">
                {practiceStore.sessions.length} logged
              </span>
            )}
          </div>
          <div className="space-y-2">
            {recentForPlayer.map((rec, idx) => {
              const playerColor =
                players.find((p) => p.id === rec.playerId)?.color || rec.playerColor;
              const pal = getPlayerColorPalette(playerColor);
              const jdcTier = getDailyCombineSessionTier(rec);
              return (
                <motion.button
                  key={rec.id}
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.03, duration: 0.18 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => {
                    SoundFX.tap();
                    setSelectedSessionId(rec.id);
                  }}
                  style={pal.cardStyle}
                  className="w-full text-left px-3.5 py-2.5 border flex items-center justify-between gap-3 transition-transform rounded-xl"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-white truncate">{rec.title}</span>
                      {jdcTier && (
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase tracking-wide inline-flex items-center gap-1 shrink-0 ${jdcTier.bgClass} ${jdcTier.textClass} ${jdcTier.borderClass}`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0 border border-white/60"
                            style={{ backgroundColor: jdcTier.swatchHex }}
                          />
                          {jdcTier.id}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-300 truncate mt-0.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: pal.base }}
                      />
                      <span className="font-bold shrink-0" style={{ color: pal.text }}>
                        {rec.playerName}
                      </span>
                      <span aria-hidden="true" className="text-zinc-500">·</span>
                      <span className="truncate">
                        {rec.secondaryMetric} · {rec.date}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div
                      className="font-display text-2xl font-extrabold tabular-nums leading-none"
                      style={{ color: jdcTier ? jdcTier.hex : pal.text }}
                    >
                      {rec.primaryMetric}
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-400" />
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>
      )}

      <PracticeDetailModal
        session={selectedSession}
        players={players}
        onClose={() => setSelectedSessionId(null)}
        onDelete={onDeleteSession}
        onReassignPlayer={onReassignSession}
      />
    </div>
  );
};
