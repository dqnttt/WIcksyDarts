import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Award, CalendarCheck, Crown, ChevronRight, Flame, Pencil, Plus, Target, Timer, Trash2, TrendingUp, Trophy } from 'lucide-react';
import { isCamdenClassicMatch } from '../camden';
import { matchHasHandicap } from '../engine';
import {
  buildPracticeHeatmap,
  getDailyCombineSessionTier,
  getPlayerColorPalette,
  isLinkedDailyDoublesClockSession,
  type PracticeKind,
  type PracticeSessionRecord,
} from '../practice';
import type { MatchHistoryItem, PlayerProfile } from '../types';
import { DartboardHeatmap } from './DartboardHeatmap';
import { EditMatchModal } from './EditMatchModal';
import { HandicapBadge } from './HandicapBadge';
import { MatchDetailModal } from './MatchDetailModal';
import { Modal } from './Modal';
import { PracticeDetailModal } from './PracticeDetailModal';

interface HistoryViewProps {
  history: MatchHistoryItem[];
  players: PlayerProfile[];
  initialScope?: 'matches' | 'practice';
  practiceSessions?: PracticeSessionRecord[];
  onDeletePracticeSession?: (id: string) => void;
  onReassignPracticeSession?: (sessionId: string, newPlayer: PlayerProfile) => void;
  onClearPracticeHistory?: () => void;
  isClubMode?: boolean;
  canEditMatch?: (item: MatchHistoryItem) => boolean;
  onEditMatch?: (original: MatchHistoryItem, updated: MatchHistoryItem) => void;
  canDeleteMatch?: (item: MatchHistoryItem) => boolean;
  onDeleteMatch?: (item: MatchHistoryItem) => void;
  deletedCount?: number;
  onOpenTrash?: () => void;
  onClearHistory: () => void;
  onOpenChampionshipHall?: () => void;
  onOpenLogPastCamden?: () => void;
}

const HistoryMatchRow = memo<{
  item: MatchHistoryItem;
  idx: number;
  showEdit: boolean;
  showDelete: boolean;
  onSelect: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
}>(({ item, idx, showEdit, showDelete, onSelect, onEdit, onDelete }) => {
  const isHandicapped = matchHasHandicap(item);
  return (
  <motion.div
    initial={{ opacity: 0, y: 6 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay: Math.min(0.24, idx * 0.025) }}
    className={`w-full p-4 space-y-2.5 hover:bg-white/[0.02] transition-colors ${
      isHandicapped ? 'border-l-2 border-l-amber-400/70 bg-amber-950/[0.08]' : ''
    }`}
  >
    <button
      type="button"
      onClick={() => onSelect(item.id)}
      className="w-full text-left space-y-2 active:opacity-80 transition-opacity"
    >
      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <span className="font-bold accent-text truncate">{item.title}</span>
          {isHandicapped && <HandicapBadge compact />}
          {Boolean(item.editedAt) && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-sky-950/60 border border-sky-400/40 text-sky-300 text-[10px] font-bold leading-none shrink-0">
              <Pencil className="w-2.5 h-2.5" />
              Edited
            </span>
          )}
        </div>
        <span className="font-mono-stat shrink-0">{item.date}</span>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none truncate">
            {item.winnerName}
          </span>
        </div>
        <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-zinc-400 shrink-0">
          Stats
          <ChevronRight className="w-4 h-4" />
        </span>
      </div>

      {item.scoreboard.length > 0 && (
        <div className="pt-2 hairline-t space-y-1">
          {item.scoreboard.map((row) => {
            const ps = item.perPlayerStats?.[row.playerId] as Record<string, any> | undefined;
            const playerThrows =
              item.mode === 'x01' && !ps?.isManualEntry ? Number(ps?.dartsThrown) || 0 : 0;
            return (
              <div
                key={`${item.id}_${row.playerId}`}
                className="flex items-center justify-between text-xs gap-2"
              >
                <span
                  className={`truncate ${
                    row.playerId === item.winnerId ? 'font-bold text-white' : 'text-zinc-400'
                  }`}
                >
                  {row.name}
                </span>
                <span className="flex items-center gap-1.5 shrink-0 font-mono-stat tabular-nums">
                  {playerThrows > 0 && (
                    <span className="text-[10px] font-semibold text-zinc-500">
                      {playerThrows} thr
                    </span>
                  )}
                  <span
                    className={`font-semibold ${
                      row.playerId === item.winnerId ? 'accent-text' : 'text-zinc-300'
                    }`}
                  >
                    {row.scoreText}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </button>

    {(showEdit || showDelete) && (
      <div className="pt-2 hairline-t flex items-center gap-2">
        {showEdit && (
          <button
            type="button"
            onClick={() => onEdit(item.id)}
            aria-label={`Edit ${item.title}`}
            className="flex-1 py-2 px-3 rounded-xl surface-inset border border-white/[0.1] text-zinc-200 hover:text-white font-bold text-xs min-h-[36px] inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
          >
            <Pencil className="w-3.5 h-3.5 accent-text" />
            Edit
          </button>
        )}
        {showDelete && (
          <button
            type="button"
            onClick={() => onDelete(item.id)}
            aria-label={`Delete ${item.title}`}
            className="flex-1 py-2 px-3 rounded-xl bg-rose-950/45 border border-rose-800/50 text-rose-300 hover:text-rose-200 font-bold text-xs min-h-[36px] inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        )}
      </div>
    )}
  </motion.div>
  );
});

const HistoryPracticeRow = memo<{
  rec: PracticeSessionRecord;
  idx: number;
  color: string;
  onSelect: (id: string) => void;
}>(({ rec, idx, color, onSelect }) => {
  const KindIcon =
    rec.kind === 'daily_practice'
      ? CalendarCheck
      : rec.kind === 'daily_combine'
        ? Award
        : rec.kind === 'checkout'
          ? Target
          : rec.kind === 'doubles_clock'
            ? Timer
            : TrendingUp;
  const kindLabel =
    rec.kind === 'daily_practice'
      ? 'Daily Practice'
      : rec.kind === 'daily_combine'
        ? 'Benchmark'
        : rec.kind === 'checkout'
          ? 'Checkouts'
          : rec.kind === 'doubles_clock'
            ? 'Doubles Clock'
            : 'Scoring';
  const pal = getPlayerColorPalette(color);
  const jdcTier = getDailyCombineSessionTier(rec);

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(0.24, idx * 0.025) }}
      whileTap={{ scale: 0.99 }}
      onClick={() => onSelect(rec.id)}
      style={pal.cardStyle}
      className="w-full text-left p-4 rounded-2xl border space-y-2 transition-transform"
    >
      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: pal.text }}>
            <KindIcon className="w-3.5 h-3.5" />
            {kindLabel}
          </span>
          {jdcTier && (
            <span
              className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase tracking-wide inline-flex items-center gap-1 shrink-0 ${jdcTier.bgClass} ${jdcTier.textClass} ${jdcTier.borderClass}`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0 border border-white/60"
                style={{ backgroundColor: jdcTier.swatchHex }}
              />
              {jdcTier.id} Tier
            </span>
          )}
        </div>
        <span className="font-mono-stat shrink-0">{rec.date}</span>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none truncate">
            {rec.title}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-zinc-300 mt-1 truncate">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: pal.base }}
            />
            <span className="font-bold" style={{ color: pal.text }}>
              {rec.playerName}
            </span>
            <span aria-hidden="true" className="text-zinc-500">·</span>
            <span className="truncate">{rec.secondaryMetric}</span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div
            className="font-display text-2xl font-black tabular-nums leading-none"
            style={{ color: jdcTier ? jdcTier.hex : pal.text }}
          >
            {rec.primaryMetric}
          </div>
          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-zinc-300 mt-1">
            {rec.kind === 'doubles_clock' ? 'Details' : 'Heatmap'}
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>
    </motion.button>
  );
});

const PRACTICE_KIND_FILTERS: Array<{ id: PracticeKind | 'all'; label: string }> = [
  { id: 'all', label: 'All Drills' },
  { id: 'daily_practice', label: 'Daily' },
  { id: 'daily_combine', label: 'Benchmark' },
  { id: 'checkout', label: 'Checkouts' },
  { id: 'doubles_clock', label: 'Dbl Clock' },
  { id: 'scoring', label: 'Scoring' },
];

const HISTORY_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'camden', label: 'Camden Classic' },
  { id: 'x01', label: 'X01' },
  { id: 'cricket', label: 'Cricket' },
  { id: 'golf', label: 'Golf' },
  { id: 'killer', label: 'Killer' },
  { id: 'clock', label: 'Clock' },
  { id: 'shanghai', label: 'Shanghai' },
  { id: 'bobs27', label: "Bob's 27" },
  { id: 'bermuda', label: 'Bermuda' },
  { id: 'scram', label: 'Scram' },
];

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  players,
  initialScope = 'matches',
  practiceSessions = [],
  onDeletePracticeSession,
  onReassignPracticeSession,
  onClearPracticeHistory,
  isClubMode = false,
  canEditMatch,
  onEditMatch,
  canDeleteMatch,
  onDeleteMatch,
  deletedCount = 0,
  onOpenTrash,
  onClearHistory,
  onOpenChampionshipHall,
  onOpenLogPastCamden,
}) => {
  const [scope, setScope] = useState<'matches' | 'practice'>(initialScope);
  const [filter, setFilter] = useState<string>('all');
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [confirmDeleteMatchId, setConfirmDeleteMatchId] = useState<string | null>(null);

  const [practiceKind, setPracticeKind] = useState<PracticeKind | 'all'>('all');
  const [practicePlayerId, setPracticePlayerId] = useState<string | 'all'>('all');
  const [selectedPracticeId, setSelectedPracticeId] = useState<string | null>(null);

  const selected = selectedMatchId
    ? history.find((m) => m.id === selectedMatchId) ?? null
    : null;
  const editingMatch = editingMatchId
    ? history.find((m) => m.id === editingMatchId) ?? null
    : null;
  const pendingDeleteMatch = confirmDeleteMatchId
    ? history.find((m) => m.id === confirmDeleteMatchId) ?? null
    : null;

  const selectedPractice = selectedPracticeId
    ? practiceSessions.find((s) => s.id === selectedPracticeId) ?? null
    : null;

  const handleSelectMatch = useCallback((id: string) => setSelectedMatchId(id), []);
  const handleEditMatchById = useCallback((id: string) => {
    setSelectedMatchId(null);
    setEditingMatchId(id);
  }, []);
  const handleRequestDeleteMatchById = useCallback((id: string) => {
    setSelectedMatchId(null);
    setConfirmDeleteMatchId(id);
  }, []);
  const handleSelectPractice = useCallback((id: string) => setSelectedPracticeId(id), []);

  const playerColorById = useMemo(() => {
    const map = new Map<string, string>();
    players.forEach((p) => map.set(p.id, p.color));
    return map;
  }, [players]);

  useEffect(() => {
    setScope(initialScope);
  }, [initialScope]);

  const filtered = useMemo(
    () =>
      history.filter((item) => {
        if (filter === 'all') return true;
        if (filter === 'camden') return isCamdenClassicMatch(item);
        return item.mode === filter;
      }),
    [history, filter]
  );

  const practicePlayerOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color: string }>();
    players.forEach((p) => map.set(p.id, { id: p.id, name: p.name, color: p.color }));
    practiceSessions.forEach((s) => {
      if (!map.has(s.playerId)) {
        map.set(s.playerId, { id: s.playerId, name: s.playerName, color: s.playerColor });
      }
    });
    return Array.from(map.values());
  }, [players, practiceSessions]);

  const filteredPractice = useMemo(
    () =>
      practiceSessions.filter((s) => {
        if (isLinkedDailyDoublesClockSession(s)) return false;
        if (practiceKind !== 'all' && s.kind !== practiceKind) return false;
        if (practicePlayerId !== 'all' && s.playerId !== practicePlayerId) return false;
        return true;
      }),
    [practiceSessions, practiceKind, practicePlayerId]
  );

  const practiceSummary = useMemo(() => {
    let totalDarts = 0;
    let coHits = 0;
    let coAtt = 0;
    let dcDartsSum = 0;
    let dcRuns = 0;
    let bestDblClock: number | null = null;
    let scPts = 0;
    let scDarts = 0;
    let best3da = 0;
    let bestOut = 0;
    let bestStreak = 0;
    let dailyBest = 0;
    let dailySum = 0;
    let dailyRuns = 0;
    let dpBest3da = 0;
    let dpBestCo = -1;

    filteredPractice.forEach((s) => {
      const hmDarts = s.hitMap?.totalDarts || 0;
      const d = s.details;
      const sessionDarts = d?.dartsThrown ?? hmDarts;
      totalDarts += sessionDarts;

      if (s.kind === 'daily_practice' && d) {
        if (typeof d.stage1Avg3 === 'number') dpBest3da = Math.max(dpBest3da, d.stage1Avg3);
        if (typeof d.stage3Score === 'number') dpBestCo = Math.max(dpBestCo, d.stage3Score);
      } else if (s.kind === 'daily_combine' && d && typeof d.totalPoints === 'number') {
        dailySum += d.totalPoints;
        dailyRuns += 1;
        dailyBest = Math.max(dailyBest, d.totalPoints);
      } else if (s.kind === 'checkout' && d) {
        coHits += d.hits || 0;
        coAtt += d.attempts || 0;
        bestOut = Math.max(bestOut, d.highestOut || 0);
        bestStreak = Math.max(bestStreak, d.bestStreak || 0);
      } else if (s.kind === 'doubles_clock' && sessionDarts > 0) {
        dcDartsSum += sessionDarts;
        dcRuns += 1;
        if (bestDblClock === null || sessionDarts < bestDblClock) {
          bestDblClock = sessionDarts;
        }
      } else if (s.kind === 'scoring' && d) {
        scPts += d.totalPoints || 0;
        scDarts += d.dartsThrown || 0;
        if (typeof d.avg3 === 'number') best3da = Math.max(best3da, d.avg3);
      }
    });

    const coPct = coAtt > 0 ? `${Math.round((coHits / coAtt) * 100)}%` : '—';
    const avgDblClock = dcRuns > 0 ? `${(dcDartsSum / dcRuns).toFixed(1)}d` : '—';
    const scAvg3 = scDarts > 0 ? ((scPts / scDarts) * 3).toFixed(1) : '—';

    return {
      sessions: filteredPractice.length,
      totalDarts,
      coPct,
      coHits,
      coAtt,
      bestDblClock: bestDblClock !== null ? `${bestDblClock}d` : '—',
      avgDblClock,
      scAvg3,
      best3da: best3da > 0 ? best3da.toFixed(1) : '—',
      bestOut,
      bestStreak,
      dailyBest: dailyRuns > 0 ? `${dailyBest}` : '—',
      dailyAvg: dailyRuns > 0 ? `${Math.round(dailySum / dailyRuns)}` : '—',
      dpBest3da: dpBest3da > 0 ? dpBest3da.toFixed(1) : '—',
      dpBestCo: dpBestCo >= 0 ? `${dpBestCo}/30` : '—',
    };
  }, [filteredPractice]);

  const practiceHitMap = useMemo(
    () => buildPracticeHeatmap(practiceSessions, practicePlayerId, practiceKind),
    [practiceSessions, practicePlayerId, practiceKind]
  );

  const activePracticePlayer =
    practicePlayerId === 'all'
      ? null
      : practicePlayerOptions.find((p) => p.id === practicePlayerId) || null;
  const activePracticePlayerLabel = activePracticePlayer?.name || (practicePlayerId === 'all' ? 'All Players' : 'Player');
  const activePracticePalette = activePracticePlayer
    ? getPlayerColorPalette(activePracticePlayer.color)
    : null;

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2 pt-1">
        <div>
          <h1 className="font-display text-5xl font-black uppercase tracking-tight text-white leading-[0.88]">
            History
          </h1>
          <p className="text-xs text-zinc-400 mt-1 font-mono-stat">
            {scope === 'matches'
              ? `${filtered.length} shown · ${history.length} total`
              : `${filteredPractice.length} session${filteredPractice.length === 1 ? '' : 's'} · ${practiceSummary.totalDarts} darts`}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {scope === 'matches' && onOpenTrash && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onOpenTrash}
              aria-label="Open recently deleted"
              className={`px-3 py-2 rounded-xl border font-bold text-xs min-h-[40px] inline-flex items-center gap-1.5 ${
                deletedCount > 0
                  ? 'bg-amber-950/35 border-amber-500/40 text-amber-200'
                  : 'surface-key text-zinc-300 border-transparent'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Bin{deletedCount > 0 ? ` (${deletedCount})` : ''}
            </motion.button>
          )}
          {scope === 'matches' && history.length > 0 && !isClubMode && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onClearHistory}
              className="px-3.5 py-2 rounded-xl bg-rose-950/45 border border-rose-800/50 text-rose-300 font-bold text-xs min-h-[40px] inline-flex items-center gap-1.5"
            >
              Clear
            </motion.button>
          )}
          {scope === 'practice' && practiceSessions.length > 0 && onClearPracticeHistory && !isClubMode && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onClearPracticeHistory}
              className="px-3.5 py-2 rounded-xl bg-rose-950/45 border border-rose-800/50 text-rose-300 font-bold text-xs min-h-[40px] inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </motion.button>
          )}
        </div>
      </div>

      {/* Matches vs Practice Scope Switcher */}
      <div className="grid grid-cols-2 gap-1 surface-inset p-1 rounded-xl">
        {(
          [
            { id: 'matches', label: `Matches (${history.length})`, Icon: Trophy },
            { id: 'practice', label: `Practice (${practiceSessions.length})`, Icon: Flame },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = scope === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setScope(id)}
              className={`relative py-2.5 rounded-lg text-xs font-bold min-h-[42px] inline-flex items-center justify-center gap-1.5 transition-colors ${
                active ? 'text-[var(--accent-contrast)]' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="history-scope-tab"
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                  className="absolute inset-0 rounded-lg accent-btn"
                />
              )}
              <Icon className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10 whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {scope === 'matches' ? (
          <motion.div
            key="history-matches"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {HISTORY_FILTERS.map((f) => {
                const active = filter === f.id;
                return (
                  <motion.button
                    key={f.id}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => setFilter(f.id)}
                    className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap border min-h-[38px] shrink-0 transition-colors ${
                      active
                        ? 'accent-btn border-transparent'
                        : 'surface-card text-zinc-300 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </motion.button>
                );
              })}
            </div>

            {filter === 'camden' && (onOpenChampionshipHall || onOpenLogPastCamden) && (
              <div className="grid grid-cols-2 gap-2">
                {onOpenChampionshipHall && (
                  <button
                    type="button"
                    onClick={onOpenChampionshipHall}
                    className="py-2.5 px-3 rounded-xl bg-amber-950/40 border border-amber-400/40 text-amber-300 font-bold text-xs min-h-[40px] inline-flex items-center justify-center gap-1.5"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    Championship Hall
                  </button>
                )}
                {onOpenLogPastCamden && (
                  <button
                    type="button"
                    onClick={onOpenLogPastCamden}
                    className="py-2.5 px-3 rounded-xl surface-key text-white font-bold text-xs min-h-[40px] inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5 text-amber-300" />
                    Log Past Year
                  </button>
                )}
              </div>
            )}

            {filtered.length === 0 ? (
              <div className="surface-card rounded-2xl p-10 text-center space-y-1">
                <div className="font-display text-2xl font-bold uppercase text-zinc-200">
                  No matches yet
                </div>
                <p className="text-xs text-zinc-500">Finish a game or try another filter above.</p>
              </div>
            ) : (
              <div className="surface-card rounded-2xl divide-y divide-white/[0.07] overflow-hidden">
                {filtered.map((item, idx) => (
                  <HistoryMatchRow
                    key={item.id}
                    item={item}
                    idx={idx}
                    showEdit={Boolean(onEditMatch && (!canEditMatch || canEditMatch(item)))}
                    showDelete={Boolean(onDeleteMatch && (!canDeleteMatch || canDeleteMatch(item)))}
                    onSelect={handleSelectMatch}
                    onEdit={handleEditMatchById}
                    onDelete={handleRequestDeleteMatchById}
                  />
                ))}
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="history-practice"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            {/* Practice Drill Kind Filter */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {PRACTICE_KIND_FILTERS.map((f) => {
                const active = practiceKind === f.id;
                return (
                  <motion.button
                    key={f.id}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => setPracticeKind(f.id)}
                    className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap border min-h-[38px] shrink-0 transition-colors ${
                      active
                        ? 'accent-btn border-transparent'
                        : 'surface-card text-zinc-300 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </motion.button>
                );
              })}
            </div>

            {/* Player Filter Strip */}
            {practicePlayerOptions.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setPracticePlayerId('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap border min-h-[36px] shrink-0 transition-colors ${
                    practicePlayerId === 'all'
                      ? 'accent-soft text-white'
                      : 'surface-inset text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  All Players
                </button>
                {practicePlayerOptions.map((p) => {
                  const active = practicePlayerId === p.id;
                  const pal = getPlayerColorPalette(p.color);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPracticePlayerId(p.id)}
                      style={
                        active
                          ? {
                              backgroundColor: pal.soft,
                              borderColor: pal.border,
                              color: pal.text,
                            }
                          : undefined
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap border min-h-[36px] shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                        active
                          ? ''
                          : 'surface-inset text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      {p.name}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Aggregate Practice KPIs */}
            {filteredPractice.length > 0 && (
              <section
                className="surface-card rounded-2xl p-4 space-y-3"
                style={activePracticePalette ? activePracticePalette.cardStyle : undefined}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2
                    className="font-display text-xl font-extrabold uppercase tracking-tight leading-none text-white"
                    style={activePracticePalette ? { color: activePracticePalette.text } : undefined}
                  >
                    {activePracticePlayerLabel} · Practice Totals
                  </h2>
                  <span className="font-mono-stat text-[11px] text-zinc-400">
                    {practiceSummary.sessions} drill{practiceSummary.sessions === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                  <div className="surface-inset rounded-xl p-2.5">
                    <div className="text-[10px] text-zinc-400">Total Darts</div>
                    <div className="font-display text-2xl font-extrabold text-white mt-0.5">
                      {practiceSummary.totalDarts}
                    </div>
                  </div>
                  {practiceKind === 'daily_practice' ? (
                    <>
                      <div className="surface-inset rounded-xl p-2.5">
                        <div className="text-[10px] text-zinc-400">Best 3DA</div>
                        <div className="font-display text-2xl font-extrabold accent-text mt-0.5">
                          {practiceSummary.dpBest3da}
                        </div>
                      </div>
                      <div className="surface-inset rounded-xl p-2.5">
                        <div className="text-[10px] text-zinc-400">Best CO</div>
                        <div className="font-display text-2xl font-extrabold text-amber-300 mt-0.5">
                          {practiceSummary.dpBestCo}
                        </div>
                      </div>
                    </>
                  ) : practiceKind === 'daily_combine' ? (
                    <>
                      <div className="surface-inset rounded-xl p-2.5">
                        <div className="text-[10px] text-zinc-400">Best Score</div>
                        <div className="font-display text-2xl font-extrabold accent-text mt-0.5">
                          {practiceSummary.dailyBest}
                        </div>
                      </div>
                      <div className="surface-inset rounded-xl p-2.5">
                        <div className="text-[10px] text-zinc-400">Avg Score</div>
                        <div className="font-display text-2xl font-extrabold text-amber-300 mt-0.5">
                          {practiceSummary.dailyAvg}
                        </div>
                      </div>
                    </>
                  ) : practiceKind === 'checkout' ? (
                    <>
                      <div className="surface-inset rounded-xl p-2.5">
                        <div className="text-[10px] text-zinc-400">Out Rate</div>
                        <div className="font-display text-2xl font-extrabold accent-text mt-0.5">
                          {practiceSummary.coPct}
                        </div>
                      </div>
                      <div className="surface-inset rounded-xl p-2.5">
                        <div className="text-[10px] text-zinc-400">High Out</div>
                        <div className="font-display text-2xl font-extrabold text-amber-300 mt-0.5">
                          {practiceSummary.bestOut || '—'}
                        </div>
                      </div>
                    </>
                  ) : practiceKind === 'doubles_clock' ? (
                    <>
                      <div className="surface-inset rounded-xl p-2.5">
                        <div className="text-[10px] text-zinc-400">Best Run</div>
                        <div className="font-display text-2xl font-extrabold accent-text mt-0.5">
                          {practiceSummary.bestDblClock}
                        </div>
                      </div>
                      <div className="surface-inset rounded-xl p-2.5">
                        <div className="text-[10px] text-zinc-400">Avg Run</div>
                        <div className="font-display text-2xl font-extrabold text-amber-300 mt-0.5">
                          {practiceSummary.avgDblClock}
                        </div>
                      </div>
                    </>
                  ) : practiceKind === 'scoring' ? (
                    <>
                      <div className="surface-inset rounded-xl p-2.5">
                        <div className="text-[10px] text-zinc-400">Drill 3DA</div>
                        <div className="font-display text-2xl font-extrabold accent-text mt-0.5">
                          {practiceSummary.scAvg3}
                        </div>
                      </div>
                      <div className="surface-inset rounded-xl p-2.5">
                        <div className="text-[10px] text-zinc-400">Best 3DA</div>
                        <div className="font-display text-2xl font-extrabold text-amber-300 mt-0.5">
                          {practiceSummary.best3da}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="surface-inset rounded-xl p-2.5">
                        <div className="text-[10px] text-zinc-400">Checkout %</div>
                        <div className="font-display text-2xl font-extrabold accent-text mt-0.5">
                          {practiceSummary.coPct}
                        </div>
                      </div>
                      <div className="surface-inset rounded-xl p-2.5">
                        <div className="text-[10px] text-zinc-400">Best Dbl Clock</div>
                        <div className="font-display text-2xl font-extrabold text-amber-300 mt-0.5">
                          {practiceSummary.bestDblClock !== '—'
                            ? practiceSummary.bestDblClock
                            : practiceSummary.scAvg3}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </section>
            )}

            {/* Cumulative Practice Heatmap */}
            {practiceKind !== 'doubles_clock' && practiceHitMap.totalDarts > 0 && (
              <DartboardHeatmap
                hitMap={practiceHitMap}
                title={`${activePracticePlayerLabel} · Practice Heatmap`}
                compact
              />
            )}

            {/* Practice Sessions List */}
            {filteredPractice.length === 0 ? (
              <div className="surface-card rounded-2xl p-10 text-center space-y-1">
                <div className="font-display text-2xl font-bold uppercase text-zinc-200">
                  No practice sessions yet
                </div>
                <p className="text-xs text-zinc-500">
                  Run a Checkout, Doubles Clock, or Scoring drill in Play &rarr; Practice &amp; Drills.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredPractice.map((rec, idx) => (
                  <HistoryPracticeRow
                    key={rec.id}
                    rec={rec}
                    idx={idx}
                    color={playerColorById.get(rec.playerId) || rec.playerColor}
                    onSelect={handleSelectPractice}
                  />
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <MatchDetailModal
        match={selected}
        players={players}
        onClose={() => setSelectedMatchId(null)}
        canEdit={canEditMatch}
        onEdit={onEditMatch ? (item) => handleEditMatchById(item.id) : undefined}
        canDelete={canDeleteMatch}
        onDelete={onDeleteMatch ? (item) => handleRequestDeleteMatchById(item.id) : undefined}
      />
      {onEditMatch && (
        <EditMatchModal
          match={editingMatch}
          players={players}
          onClose={() => setEditingMatchId(null)}
          onSave={onEditMatch}
        />
      )}
      <Modal
        open={Boolean(pendingDeleteMatch)}
        onClose={() => setConfirmDeleteMatchId(null)}
        title="Delete Match?"
        subtitle={
          pendingDeleteMatch
            ? `${pendingDeleteMatch.title} · ${pendingDeleteMatch.date}`
            : undefined
        }
      >
        {pendingDeleteMatch && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-300">
              Move <span className="font-bold text-white">{pendingDeleteMatch.winnerName}</span>&apos;s{' '}
              <span className="font-bold text-white">{pendingDeleteMatch.title}</span> match to{' '}
              <span className="font-bold text-white">Recently Deleted</span>? You can restore it for 30 days before it expires.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteMatchId(null)}
                className="flex-1 py-3 rounded-xl surface-key text-white font-bold text-sm min-h-[46px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingDeleteMatch;
                  setConfirmDeleteMatchId(null);
                  onDeleteMatch?.(target);
                }}
                className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm min-h-[46px] inline-flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            </div>
          </div>
        )}
      </Modal>
      <PracticeDetailModal
        session={selectedPractice}
        players={players}
        onClose={() => setSelectedPracticeId(null)}
        onDelete={onDeletePracticeSession}
        onReassignPlayer={onReassignPracticeSession}
      />
    </div>
  );
};
