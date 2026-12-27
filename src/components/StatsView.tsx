import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeftRight, Bot, ChevronDown, Crown, Flame, RotateCcw, TrendingUp } from 'lucide-react';
import { X01_VARIANTS } from '../constants';
import {
  buildVirtualHeadToHeadPlayer,
  buildVirtualPlayerFromHistory,
  computeHeadToHeadRecord,
  extractPlayerMetricsForMode,
  getInitials,
  getModeDisplayLabel,
  matchHasCpu,
} from '../engine';
import type { HeatmapFilterMode, MatchHistoryItem, PlayerProfile } from '../types';
import type { PlayerPracticeBests, PracticeSessionRecord } from '../practice';
import { ChampionshipHall } from './ChampionshipHall';
import { DartboardHeatmap } from './DartboardHeatmap';
import { PracticeStatsPanel } from './PracticeStatsPanel';
import { RecordsWall } from './RecordsWall';
import { TrendCharts } from './TrendCharts';

interface StatsViewProps {
  players: PlayerProfile[];
  history: MatchHistoryItem[];
  practiceSessions?: PracticeSessionRecord[];
  practiceBestsByPlayer?: Record<string, PlayerPracticeBests>;
  isClubMode?: boolean;
  openHallToken?: number;
  onLogPastCamden?: () => void;
  canDeleteMatch?: (item: MatchHistoryItem) => boolean;
  onDeleteMatch?: (item: MatchHistoryItem) => void;
  onResetAllStats: () => void;
  onClearPlayerHeatmap: (playerId: string, mode: HeatmapFilterMode) => void;
}

const PRIMARY_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'x01_all', label: 'All X01' },
  { id: 'x01_301', label: '301' },
  { id: 'x01_501', label: '501' },
  { id: 'golf', label: 'Golf' },
  { id: 'shanghai', label: 'Shanghai' },
  { id: 'bermuda', label: 'Bermuda' },
];

const DROPDOWN_X01_FILTERS = X01_VARIANTS.filter((v) => v !== 301 && v !== 501).map((v) => ({
  id: `x01_${v}`,
  label: `${v}`,
}));

const DROPDOWN_MODE_FILTERS = [
  { id: 'cricket', label: 'Cricket' },
  { id: 'killer', label: 'Killer' },
  { id: 'clock', label: 'Around the Clock' },
  { id: 'shanghai_7', label: 'Shanghai 1–7' },
  { id: 'shanghai_20', label: 'Shanghai 1–20' },
  { id: 'bermuda_classic', label: 'Bermuda 12–20 & Bull' },
  { id: 'bermuda_extended', label: 'Bermuda 1–20 & Bull' },
  { id: 'bobs27', label: "Bob's 27" },
  { id: 'scram', label: 'Scram' },
];

const ALL_DROPDOWN_FILTERS = [...DROPDOWN_X01_FILTERS, ...DROPDOWN_MODE_FILTERS];

export const StatsView: React.FC<StatsViewProps> = ({
  players,
  history,
  practiceSessions = [],
  practiceBestsByPlayer = {},
  isClubMode = false,
  openHallToken = 0,
  onLogPastCamden,
  canDeleteMatch,
  onDeleteMatch,
  onResetAllStats,
  onClearPlayerHeatmap,
}) => {
  const [viewMode, setViewMode] = useState<'breakdown' | 'trends' | 'records' | 'compare' | 'hall'>('breakdown');
  const [trendScope, setTrendScope] = useState<'matches' | 'practice'>('matches');
  const [gameFilter, setGameFilter] = useState<string>('all');

  useEffect(() => {
    if (openHallToken > 0) setViewMode('hall');
  }, [openHallToken]);
  const [compareScope, setCompareScope] = useState<'overall' | 'h2h'>('overall');
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [compareAId, setCompareAId] = useState<string>(players[0]?.id || '');
  const [compareBId, setCompareBId] = useState<string>(players[1]?.id || players[0]?.id || '');
  const [moreOpen, setMoreOpen] = useState(false);
  const [includeCpu, setIncludeCpu] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('wicksy_stats_include_cpu');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const moreRef = useRef<HTMLDivElement | null>(null);

  const toggleIncludeCpu = () => {
    setIncludeCpu((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('wicksy_stats_include_cpu', String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [moreOpen]);

  const cpuMatchCount = useMemo(
    () => history.filter((h) => matchHasCpu(h)).length,
    [history]
  );

  const nonCpuMatchCount = history.length - cpuMatchCount;

  const effectiveHistory = useMemo(
    () => (includeCpu ? history : history.filter((h) => !matchHasCpu(h))),
    [history, includeCpu]
  );

  const effectivePlayers = useMemo(
    () =>
      includeCpu
        ? players
        : players.map((p) => buildVirtualPlayerFromHistory(p, effectiveHistory)),
    [players, includeCpu, effectiveHistory]
  );

  const activeDropdownItem = ALL_DROPDOWN_FILTERS.find((f) => f.id === gameFilter) ?? null;

  const visiblePlayers = useMemo(
    () => effectivePlayers.filter((p) => !hiddenIds.includes(p.id)),
    [effectivePlayers, hiddenIds]
  );

  const pA = effectivePlayers.find((p) => p.id === compareAId) || effectivePlayers[0];
  const pB = effectivePlayers.find((p) => p.id === compareBId) || effectivePlayers[1] || effectivePlayers[0];

  const showHeatmaps = gameFilter !== 'golf';
  const defaultHeatmapMode: HeatmapFilterMode =
    gameFilter === 'cricket' ||
    gameFilter === 'killer' ||
    gameFilter === 'clock' ||
    gameFilter === 'shanghai' ||
    gameFilter === 'bobs27' ||
    gameFilter === 'bermuda' ||
    gameFilter === 'scram'
      ? gameFilter
      : gameFilter.startsWith('shanghai_')
        ? 'shanghai'
        : gameFilter.startsWith('bermuda_')
          ? 'bermuda'
          : 'x01';

  const togglePlayer = (id: string) => {
    setHiddenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const quickCompare = (playerId: string) => {
    setCompareAId(playerId);
    const other = players.find((p) => p.id !== playerId);
    if (other) setCompareBId(other.id);
    setViewMode('compare');
  };

  const h2hData = useMemo(() => {
    if (!pA || !pB) return null;
    const h2h = computeHeadToHeadRecord(effectiveHistory, pA, pB, gameFilter);
    const sharedHistory = effectiveHistory.filter(
      (h) =>
        Array.isArray(h.participantIds) &&
        h.participantIds.includes(pA.id) &&
        h.participantIds.includes(pB.id)
    );
    const targetA =
      compareScope === 'h2h' ? buildVirtualHeadToHeadPlayer(effectiveHistory, pA, pB.id) : pA;
    const targetB =
      compareScope === 'h2h' ? buildVirtualHeadToHeadPlayer(effectiveHistory, pB, pA.id) : pB;
    const scopedHistory = compareScope === 'h2h' ? sharedHistory : effectiveHistory;
    const metricsA = extractPlayerMetricsForMode(targetA, gameFilter, scopedHistory);
    const metricsB = extractPlayerMetricsForMode(targetB, gameFilter, scopedHistory);

    let aLeads = 0;
    let bLeads = 0;
    metricsA.forEach((mA, idx) => {
      const mB = metricsB[idx];
      const validA = mA.fmt !== '-' && mA.raw !== 999;
      const validB = mB.fmt !== '-' && mB.raw !== 999;
      if (!validA && !validB) return;
      if (validA && !validB) {
        aLeads++;
        return;
      }
      if (!validA && validB) {
        bLeads++;
        return;
      }
      if (mA.raw === mB.raw) return;
      if (mA.higherBetter ? mA.raw > mB.raw : mA.raw < mB.raw) aLeads++;
      else bLeads++;
    });

    return { h2h, metricsA, metricsB, aLeads, bLeads };
  }, [effectiveHistory, pA, pB, gameFilter, compareScope]);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2 pt-1">
        <div>
          <h1 className="font-display text-5xl font-black uppercase tracking-tight text-white leading-[0.88]">
            {viewMode === 'compare'
              ? 'Compare'
              : viewMode === 'trends'
                ? 'Trends'
                : viewMode === 'records'
                  ? 'Records'
                  : viewMode === 'hall'
                    ? 'Hall'
                    : 'Statistics'}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            {viewMode === 'compare'
              ? 'Head-to-head & career'
              : viewMode === 'trends'
                ? 'Progress over your last 10, 25 or all matches'
                : viewMode === 'records'
                  ? 'All-time highs, streaks & comebacks'
                  : viewMode === 'hall'
                    ? 'The Camden Classic past champions & history'
                    : 'Every mode, averages & heatmaps'}
          </p>
        </div>
        {!isClubMode && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={onResetAllStats}
            aria-label="Reset stats"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-rose-950/45 border border-rose-800/50 text-rose-300 flex items-center justify-center"
          >
            <RotateCcw className="w-4 h-4" />
          </motion.button>
        )}
      </div>

      {/* Section Switcher */}
      <div className="grid grid-cols-5 gap-1 surface-inset p-1 rounded-xl">
        {(
          [
            { id: 'breakdown', label: 'Stats', Icon: null },
            { id: 'trends', label: 'Trends', Icon: TrendingUp },
            { id: 'records', label: 'Records', Icon: Flame },
            { id: 'compare', label: 'H2H', Icon: ArrowLeftRight },
            { id: 'hall', label: 'Hall', Icon: Crown },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = viewMode === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setViewMode(id);
                if (id === 'compare' && gameFilter === 'practice') {
                  setGameFilter('all');
                }
              }}
              className={`relative py-2 rounded-lg text-[11px] font-bold min-h-[38px] inline-flex items-center justify-center gap-0.5 transition-colors ${
                active
                  ? id === 'hall'
                    ? 'text-zinc-950'
                    : 'text-[var(--accent-contrast)]'
                  : id === 'hall'
                    ? 'text-amber-300/90 hover:text-amber-200'
                    : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="stats-subtab-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                  className={`absolute inset-0 rounded-lg ${id === 'hall' ? 'bg-amber-400' : 'accent-btn'}`}
                />
              )}
              {Icon && <Icon className="w-3 h-3 relative z-10 shrink-0" />}
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      {/* CPU Match Filter: Every Match Total vs Without CPU (hidden on Records, Hall & Practice views) */}
      {viewMode !== 'records' && viewMode !== 'hall' && !(viewMode === 'breakdown' && gameFilter === 'practice') && !(viewMode === 'trends' && trendScope === 'practice') && (
      <div className="surface-card rounded-xl p-2.5 space-y-2">
        <div className="grid grid-cols-2 gap-1 surface-inset p-1 rounded-lg">
          <button
            type="button"
            onClick={() => {
              if (!includeCpu) toggleIncludeCpu();
            }}
            aria-pressed={includeCpu}
            className={`relative py-2 px-2 rounded-md text-xs font-bold min-h-[38px] inline-flex items-center justify-center gap-1.5 transition-colors ${
              includeCpu ? 'text-[var(--accent-contrast)]' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {includeCpu && (
              <motion.span
                layoutId="stats-cpu-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                className="absolute inset-0 rounded-md accent-btn"
              />
            )}
            <span className="relative z-10">All Matches</span>
            <span className="font-mono-stat text-[11px] opacity-85 relative z-10">({history.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (includeCpu) toggleIncludeCpu();
            }}
            aria-pressed={!includeCpu}
            className={`relative py-2 px-2 rounded-md text-xs font-bold min-h-[38px] inline-flex items-center justify-center gap-1.5 transition-colors ${
              !includeCpu ? 'text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {!includeCpu && (
              <motion.span
                layoutId="stats-cpu-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                className="absolute inset-0 rounded-md bg-sky-400"
              />
            )}
            <Bot className="w-3.5 h-3.5 shrink-0 relative z-10" />
            <span className="relative z-10">No CPU</span>
            <span className="font-mono-stat text-[11px] opacity-85 relative z-10">({nonCpuMatchCount})</span>
          </button>
        </div>
        <div className="text-[11px] text-zinc-400 px-1 flex items-center justify-between gap-2">
          <span>
            {includeCpu
              ? 'Includes every match played (CPU + human)'
              : cpuMatchCount > 0
                ? `Hiding ${cpuMatchCount} match${cpuMatchCount === 1 ? '' : 'es'} played with CPU`
                : 'Showing only matches without CPU bots'}
          </span>
        </div>
      </div>
      )}

      {/* Mode Filter Bar + Dropdown Menu (used by Stats, Records & H2H) */}
      {(viewMode === 'breakdown' || viewMode === 'records' || viewMode === 'compare') && (
      <div className="space-y-2 relative" ref={moreRef}>
        <div className="flex flex-wrap gap-1.5 items-center">
          {PRIMARY_FILTERS.map((f) => {
            const active = gameFilter === f.id;
            return (
              <motion.button
                key={f.id}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  setGameFilter(f.id);
                  setMoreOpen(false);
                }}
                className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap border min-h-[38px] transition-colors ${
                  active
                    ? 'accent-btn border-transparent'
                    : 'surface-card text-zinc-300 hover:text-white'
                }`}
              >
                {f.label}
              </motion.button>
            );
          })}
          {(viewMode === 'records' || viewMode === 'breakdown') && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                setGameFilter('practice');
                setMoreOpen(false);
              }}
              className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap border min-h-[38px] transition-colors ${
                gameFilter === 'practice'
                  ? 'accent-btn border-transparent'
                  : 'surface-card text-zinc-300 hover:text-white'
              }`}
            >
              Practice
            </motion.button>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap border min-h-[38px] inline-flex items-center gap-1 transition-colors ${
              activeDropdownItem
                ? 'accent-btn border-transparent'
                : moreOpen
                  ? 'bg-[#1f1f26] text-white border-white/20'
                  : 'surface-card text-zinc-300 hover:text-white'
            }`}
          >
            <span>{activeDropdownItem ? activeDropdownItem.label : 'More'}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`}
            />
          </motion.button>
        </div>

        <AnimatePresence>
          {moreOpen && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="absolute left-0 right-0 z-20 rounded-xl bg-[#16161b]/98 backdrop-blur-xl border border-white/12 shadow-2xl p-3 space-y-3"
            >
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-zinc-400 px-0.5">
                  Other Modes
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {DROPDOWN_MODE_FILTERS.map((f) => {
                    const active = gameFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setGameFilter(f.id);
                          setMoreOpen(false);
                        }}
                        className={`px-3 py-2 rounded-lg text-xs font-bold border text-left transition-colors min-h-[38px] ${
                          active
                            ? 'accent-soft accent-text border-current'
                            : 'surface-inset text-zinc-200 hover:border-white/20'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5 pt-2.5 hairline-t">
                <div className="text-[11px] font-semibold text-zinc-400 px-0.5">
                  More X01 Variants
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {DROPDOWN_X01_FILTERS.map((f) => {
                    const active = gameFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setGameFilter(f.id);
                          setMoreOpen(false);
                        }}
                        className={`py-2 rounded-lg text-xs font-bold border text-center font-mono-stat transition-colors min-h-[36px] ${
                          active
                            ? 'accent-soft accent-text border-current'
                            : 'surface-inset text-zinc-300 hover:border-white/20'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={viewMode}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        >
      {viewMode === 'trends' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-1 surface-inset p-1 rounded-xl">
            {(
              [
                { id: 'matches', label: 'Match Trends' },
                { id: 'practice', label: 'Practice Trends' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTrendScope(opt.id)}
                className={`py-2 rounded-lg text-xs font-bold min-h-[38px] transition-colors ${
                  trendScope === opt.id ? 'accent-btn' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {trendScope === 'matches' ? (
            <TrendCharts players={effectivePlayers} history={effectiveHistory} />
          ) : (
            <PracticeStatsPanel players={players} practiceSessions={practiceSessions} />
          )}
        </div>
      ) : viewMode === 'hall' ? (
        <ChampionshipHall
          history={history}
          players={players}
          onLogPastGame={() => onLogPastCamden?.()}
          canDeleteMatch={canDeleteMatch}
          onDeleteMatch={onDeleteMatch}
        />
      ) : viewMode === 'records' ? (
        <RecordsWall
          players={players}
          history={history}
          practiceSessions={practiceSessions}
          practiceBestsByPlayer={practiceBestsByPlayer}
          gameFilter={gameFilter}
        />
      ) : viewMode === 'breakdown' && gameFilter === 'practice' ? (
        <PracticeStatsPanel players={players} practiceSessions={practiceSessions} />
      ) : viewMode === 'breakdown' ? (
        <div className="space-y-4">
          {/* Player Filter Strip */}
          <div className="surface-card rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono-stat text-zinc-400">
                {visiblePlayers.length}/{players.length} visible
              </span>
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setHiddenIds([])} className="font-bold accent-text">
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setHiddenIds(players.map((p) => p.id))}
                  className="font-bold text-zinc-400 hover:text-zinc-200"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {players.map((p) => {
                const isOn = !hiddenIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePlayer(p.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold min-h-[36px] transition-colors ${
                      isOn
                        ? 'bg-[#1b1b22] accent-border-solid text-white'
                        : 'surface-inset text-zinc-500 opacity-65'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: p.color }} />
                    <span>{p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {visiblePlayers.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center text-xs text-zinc-400">
              Toggle a player above to view {getModeDisplayLabel(gameFilter)} stats.
            </div>
          ) : (
            <div className="space-y-4">
              {visiblePlayers.map((p, idx) => {
                const metrics = extractPlayerMetricsForMode(p, gameFilter, effectiveHistory);
                return (
                  <motion.div
                    key={p.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.04 }}
                    className="surface-card rounded-2xl p-4 space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2.5 hairline-b">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center font-display text-lg font-black text-white shrink-0"
                          style={{ backgroundColor: p.color }}
                        >
                          {getInitials(p.name)}
                        </div>
                        <div className="min-w-0">
                          <h2 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none truncate">
                            {p.name}
                          </h2>
                          <div className="text-[11px] accent-text mt-0.5">
                            {getModeDisplayLabel(gameFilter)}
                          </div>
                        </div>
                      </div>
                      {players.length > 1 && (
                        <button
                          type="button"
                          onClick={() => quickCompare(p.id)}
                          className="px-3 py-1.5 rounded-lg surface-key text-xs font-bold text-zinc-200 min-h-[36px]"
                        >
                          Compare
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-x-2 gap-y-3">
                      {metrics.map((m) => (
                        <div key={m.key} className="space-y-0.5">
                          <div className="text-[11px] text-zinc-400 truncate">{m.label}</div>
                          <div className="font-mono-stat text-xl font-bold text-white leading-tight">
                            {m.fmt}
                          </div>
                        </div>
                      ))}
                    </div>

                    {showHeatmaps && (
                      <div className="pt-2 hairline-t">
                        <DartboardHeatmap
                          stats={p.stats}
                          playerName={p.name}
                          initialMode={defaultHeatmapMode}
                          compact
                          onClearMode={(mode) => onClearPlayerHeatmap(p.id, mode)}
                        />
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      ) : players.length < 2 || !h2hData ? (
        <div className="surface-card rounded-2xl p-8 text-center text-xs text-zinc-400">
          Add at least 2 players to compare head-to-head stats.
        </div>
      ) : (
        <div className="space-y-3.5">
          <div className="surface-card rounded-2xl p-4 space-y-3.5">
            <div className="grid grid-cols-11 gap-1.5 items-center">
              <div className="col-span-5">
                <select
                  aria-label="Player 1"
                  value={pA.id}
                  onChange={(e) => setCompareAId(e.target.value)}
                  className="w-full px-2.5 py-2.5 rounded-lg bg-[#0d0d10] border border-white/12 text-xs font-bold text-white min-h-[44px]"
                >
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-1 text-center font-display text-lg font-black text-zinc-500">
                VS
              </div>
              <div className="col-span-5">
                <select
                  aria-label="Player 2"
                  value={pB.id}
                  onChange={(e) => setCompareBId(e.target.value)}
                  className="w-full px-2.5 py-2.5 rounded-lg bg-[#0d0d10] border border-white/12 text-xs font-bold text-white min-h-[44px]"
                >
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1 surface-inset p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setCompareScope('overall')}
                className={`py-2 rounded-lg text-xs font-bold min-h-[38px] transition-colors ${
                  compareScope === 'overall' ? 'accent-btn' : 'text-zinc-400'
                }`}
              >
                Overall Career
              </button>
              <button
                type="button"
                onClick={() => setCompareScope('h2h')}
                className={`py-2 rounded-lg text-xs font-bold min-h-[38px] transition-colors ${
                  compareScope === 'h2h' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400'
                }`}
              >
                Head-to-Head
              </button>
            </div>

            <div className="pt-2 hairline-t flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center font-display text-lg font-black text-white"
                  style={{ backgroundColor: pA.color }}
                >
                  {getInitials(pA.name)}
                </div>
                <div className="font-display text-5xl font-black text-white leading-none tabular-nums">
                  {h2hData.h2h.aWins}
                </div>
              </div>
              <div className="text-center text-xs">
                <div className="font-bold text-amber-400 font-mono-stat">
                  {h2hData.h2h.totalMeetings} shared
                </div>
                <div className="text-zinc-400 font-mono-stat mt-0.5">
                  Edge {h2hData.aLeads}-{h2hData.bLeads}
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="font-display text-5xl font-black text-white leading-none tabular-nums">
                  {h2hData.h2h.bWins}
                </div>
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center font-display text-lg font-black text-white"
                  style={{ backgroundColor: pB.color }}
                >
                  {getInitials(pB.name)}
                </div>
              </div>
            </div>
          </div>

          {compareScope === 'h2h' && h2hData.h2h.totalMeetings === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center text-xs text-zinc-400">
              No shared {getModeDisplayLabel(gameFilter)} matches yet.
            </div>
          ) : (
            <div className="surface-card rounded-2xl px-4 py-2 divide-y divide-white/[0.06]">
              {h2hData.metricsA.map((mA, idx) => {
                const mB = h2hData.metricsB[idx];
                const validA = mA.fmt !== '-' && mA.raw !== 999;
                const validB = mB.fmt !== '-' && mB.raw !== 999;
                let aWins = false;
                let bWins = false;
                if (validA && !validB) aWins = true;
                else if (!validA && validB) bWins = true;
                else if (validA && validB && mA.raw !== mB.raw) {
                  aWins = mA.higherBetter ? mA.raw > mB.raw : mA.raw < mB.raw;
                  bWins = !aWins;
                }
                let pctA = 50;
                if (validA && validB && (mA.raw > 0 || mB.raw > 0)) {
                  if (mA.higherBetter) {
                    const sum = mA.raw + mB.raw;
                    pctA = sum > 0 ? Math.max(12, Math.min(88, (mA.raw / sum) * 100)) : 50;
                  } else if (mA.raw === 0) {
                    pctA = 85;
                  } else if (mB.raw === 0) {
                    pctA = 15;
                  } else {
                    const invA = 1 / Math.max(1, mA.raw);
                    const invB = 1 / Math.max(1, mB.raw);
                    pctA = Math.max(12, Math.min(88, (invA / (invA + invB)) * 100));
                  }
                } else if (validA && !validB) {
                  pctA = 85;
                } else if (!validA && validB) {
                  pctA = 15;
                }

                return (
                  <div key={mA.key} className="py-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-mono-stat font-bold ${aWins ? 'accent-text' : 'text-zinc-300'}`}>
                        {mA.fmt}
                      </span>
                      <span className="text-[11px] text-zinc-400 font-medium">{mA.label}</span>
                      <span className={`font-mono-stat font-bold ${bWins ? 'accent-text' : 'text-zinc-300'}`}>
                        {mB.fmt}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden flex gap-0.5">
                      <motion.div
                        initial={{ width: '50%' }}
                        animate={{ width: `${pctA}%` }}
                        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full"
                        style={{ backgroundColor: aWins ? pA.color : '#3f3f46' }}
                      />
                      <motion.div
                        initial={{ width: '50%' }}
                        animate={{ width: `${100 - pctA}%` }}
                        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full"
                        style={{ backgroundColor: bWins ? pB.color : '#3f3f46' }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
