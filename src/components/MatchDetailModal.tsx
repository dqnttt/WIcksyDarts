import React from 'react';
import { Pencil, Scale, Trash2 } from 'lucide-react';
import { getCamdenPlayerTier, isCamdenClassicMatch } from '../camden';
import { isHeatmapMode } from '../constants';
import { formatGolfRel, getHistoryHandicapLabel, matchHasHandicap } from '../engine';
import type { MatchHistoryItem, PlayerProfile } from '../types';
import { DartboardHeatmap } from './DartboardHeatmap';
import { HandicapBadge } from './HandicapBadge';
import { Modal } from './Modal';
import { ScoreWormChart } from './ScoreWormChart';

interface MatchDetailModalProps {
  match: MatchHistoryItem | null;
  players: PlayerProfile[];
  onClose: () => void;
  canEdit?: (item: MatchHistoryItem) => boolean;
  onEdit?: (item: MatchHistoryItem) => void;
  canDelete?: (item: MatchHistoryItem) => boolean;
  onDelete?: (item: MatchHistoryItem) => void;
}

type StatItem = {
  label: string;
  value: string | number;
  highlight?: 'accent' | 'gold' | 'danger' | 'neutral';
};

function deriveRoundStats(
  item: MatchHistoryItem,
  playerId: string,
  ps: Record<string, any>
): {
  rounds: number;
  bestRound: number | null;
  worstRound: number | null;
  avgRound: string;
  halves: number;
} {
  const worm = item.scoreWormSeries?.find((s) => s.id === playerId);
  const hist = worm?.scoreHistory;
  let bestRound: number | null = typeof ps.bestRound === 'number' ? ps.bestRound : null;
  let worstRound: number | null = typeof ps.worstRound === 'number' ? ps.worstRound : null;
  let rounds = Number(ps.roundsPlayed) || 0;
  let halves = Number(ps.halves) || 0;

  if (Array.isArray(hist) && hist.length >= 2) {
    if (!rounds) rounds = hist.length - 1;
    let computedHalves = 0;
    for (let i = 1; i < hist.length; i++) {
      const prev = hist[i - 1];
      const curr = hist[i];
      const delta = curr - prev;
      if (bestRound === null || delta > bestRound) bestRound = delta;
      if (worstRound === null || delta < worstRound) worstRound = delta;
      if (item.mode === 'bermuda' && prev > 0 && curr === Math.ceil(prev / 2) && curr < prev) {
        computedHalves += 1;
      }
    }
    if (!halves && item.mode === 'bermuda') halves = computedHalves;
  }

  const score = Number(ps.score) || 0;
  const avgRound = rounds > 0 ? (score / rounds).toFixed(1) : '0.0';
  return { rounds, bestRound, worstRound, avgRound, halves };
}

function buildModeStats(
  item: MatchHistoryItem,
  pid: string,
  ps: Record<string, any>
): {
  primary: StatItem[];
  secondary: StatItem[];
  tonBands?: Array<{ label: string; count: number; color: string }>;
  golfHoles?: Array<number | null>;
} {
  if (item.mode === 'x01') {
    const darts = Number(ps.dartsThrown) || 0;
    const pts = Number(ps.totalPointsScored) || 0;
    const avg3 = darts > 0 ? ((pts / darts) * 3).toFixed(1) : '0.0';
    const f9Darts = Number(ps.first9Darts) || 0;
    const f9Pts = Number(ps.first9Points) || 0;
    const f9Avg = f9Darts > 0 ? ((f9Pts / f9Darts) * 3).toFixed(1) : '—';
    const coAtt = Number(ps.checkoutAttempts) || 0;
    const coHits = Number(ps.checkoutHits) || 0;
    const coPct = coAtt > 0 ? `${Math.round((coHits / coAtt) * 100)}%` : '—';
    const c180 = Number(ps.count180) || 0;
    const c140 = Number(ps.count140) || 0;
    const c100 = Number(ps.count100) || 0;
    const c60 = Number(ps.count60) || 0;

    const secondary: StatItem[] = [
      { label: 'Checkout %', value: coAtt > 0 ? `${coPct} (${coHits}/${coAtt})` : '—' },
      { label: 'Best Leg', value: ps.bestLegDarts ? `${ps.bestLegDarts} darts` : '—' },
      {
        label: 'Busts',
        value: ps.busts || 0,
        highlight: (ps.busts || 0) > 0 ? 'danger' : 'neutral',
      },
    ];
    if (isCamdenClassicMatch(item)) {
      const tier = getCamdenPlayerTier(item, pid);
      secondary.push({
        label: 'Camden Tier',
        value: tier === '251' ? '251 · S→BULL' : '501 · DO',
        highlight: tier === '251' ? 'gold' : 'accent',
      });
      if (ps.camdenSingleOutDart) {
        secondary.push({ label: 'Single Out', value: ps.camdenSingleOutDart });
      }
      if (Number(ps.camdenBullDarts) > 0) {
        secondary.push({
          label: 'Bull Darts',
          value: Number(ps.camdenBullDarts),
          highlight: 'gold',
        });
      }
      if (ps.camdenFinishDart) {
        secondary.push({
          label: 'Finish',
          value: ps.camdenFinishDart,
          highlight: 'gold',
        });
      }
    }

    return {
      primary: [
        { label: '3-Dart Avg', value: darts > 0 ? avg3 : '—', highlight: 'accent' },
        { label: 'First 9 Avg', value: f9Avg, highlight: 'accent' },
        { label: 'High Turn', value: ps.highestTurn || '—', highlight: 'gold' },
        {
          label: 'Best Out',
          value: ps.bestCheckout || '—',
          highlight: ps.bestCheckout >= 100 ? 'gold' : 'neutral',
        },
        { label: 'Darts', value: ps.isManualEntry ? '—' : darts },
        { label: 'Points', value: ps.isManualEntry ? '—' : pts },
      ],
      secondary,
      tonBands: ps.isManualEntry
        ? undefined
        : [
            { label: '180s', count: c180, color: 'bg-amber-400' },
            { label: '140+', count: c140, color: 'bg-emerald-400' },
            { label: '100+', count: c100, color: 'bg-sky-400' },
            { label: '60+', count: c60, color: 'bg-zinc-400' },
          ],
    };
  }

  if (item.mode === 'cricket') {
    const rounds = Number(ps.roundsPlayed) || 0;
    const marks = Number(ps.totalMarks) || 0;
    const mpr = rounds > 0 ? (marks / rounds).toFixed(2) : '0.00';
    const darts = Number(ps.dartsThrown) || rounds * 3;
    const closed = typeof ps.targetsClosed === 'number' ? `${ps.targetsClosed}/7` : '—';
    const dBulls = Number(ps.doubleBulls) || 0;
    const sBulls = Number(ps.singleBulls) || 0;

    return {
      primary: [
        { label: 'MPR', value: mpr, highlight: 'accent' },
        { label: 'Points', value: ps.pointsScored || 0, highlight: 'gold' },
        { label: 'Marks', value: marks },
        { label: 'Rounds', value: rounds },
        { label: 'Darts', value: darts },
        { label: 'Closed', value: closed },
      ],
      secondary: [
        { label: 'Triples', value: ps.triples || 0 },
        { label: 'Doubles', value: ps.doubles || 0 },
        { label: 'D-Bulls / S-Bulls', value: `${dBulls} / ${sBulls}` },
      ],
    };
  }

  if (item.mode === 'golf') {
    const strokes = Number(ps.totalStrokes) || 0;
    const holes = Number(ps.holesPlayed) || 18;
    const rel = typeof ps.relToPar === 'number' ? ps.relToPar : strokes - 54;
    const avgHole = holes > 0 ? (strokes / holes).toFixed(2) : '0.00';
    const extra: StatItem[] = [
      { label: 'Pars (3)', value: ps.pars || 0 },
      {
        label: 'Dbl Bogeys (5)',
        value: ps.doubleBogeys || 0,
        highlight: (ps.doubleBogeys || 0) > 0 ? 'danger' : 'neutral',
      },
    ];
    if ((ps.playoffStrokes || 0) > 0 || (ps.suddenDeathStrokes || 0) > 0) {
      extra.push({
        label: 'Playoff',
        value: (ps.playoffStrokes || 0) + (ps.suddenDeathStrokes || 0),
        highlight: 'gold',
      });
    } else {
      extra.push({ label: 'Holes', value: holes });
    }

    return {
      primary: [
        { label: 'Strokes', value: strokes, highlight: 'accent' },
        {
          label: 'vs Par',
          value: formatGolfRel(rel),
          highlight: rel < 0 ? 'accent' : rel > 0 ? 'danger' : 'neutral',
        },
        { label: 'Avg / Hole', value: avgHole },
        {
          label: 'Aces (1)',
          value: ps.holesInOne || 0,
          highlight: (ps.holesInOne || 0) > 0 ? 'gold' : 'neutral',
        },
        {
          label: 'Birdies (2)',
          value: ps.birdies || 0,
          highlight: (ps.birdies || 0) > 0 ? 'accent' : 'neutral',
        },
        { label: 'Pars (3)', value: ps.pars || 0 },
      ],
      secondary: extra.filter((s) => s.label !== 'Pars (3)'),
      golfHoles: Array.isArray(ps.holes) ? ps.holes : undefined,
    };
  }

  if (item.mode === 'killer') {
    const startLives = Number(ps.startLives) || 0;
    const livesLeft = typeof ps.livesLeft === 'number' ? ps.livesLeft : null;
    const status =
      ps.won === 1
        ? 'Winner'
        : livesLeft !== null && livesLeft === 0
          ? 'Eliminated'
          : ps.wasKiller
            ? 'Killer'
            : 'Survivor';

    return {
      primary: [
        { label: 'Kills', value: ps.kills || 0, highlight: 'accent' },
        {
          label: 'Elims',
          value: ps.eliminations || 0,
          highlight: (ps.eliminations || 0) > 0 ? 'gold' : 'neutral',
        },
        {
          label: 'Self Hits',
          value: ps.selfHits || 0,
          highlight: (ps.selfHits || 0) > 0 ? 'danger' : 'neutral',
        },
        { label: 'Target #', value: ps.targetNum ? `#${ps.targetNum}` : '—' },
        {
          label: 'Lives Left',
          value:
            livesLeft !== null
              ? startLives > 0
                ? `${livesLeft}/${startLives}`
                : livesLeft
              : '—',
        },
        {
          label: 'Status',
          value: status,
          highlight: ps.won === 1 ? 'gold' : status === 'Eliminated' ? 'danger' : 'neutral',
        },
      ],
      secondary: [],
    };
  }

  if (item.mode === 'clock') {
    const darts = Number(ps.dartsThrown) || 0;
    const hits = Number(ps.targetHits) || 0;
    const hitRate = darts > 0 && hits > 0 ? `${Math.round((hits / darts) * 100)}%` : '—';
    const avgPerHit = hits > 0 ? (darts / hits).toFixed(1) : '—';
    const step = typeof ps.clockStep === 'number' ? ps.clockStep : null;
    const reached =
      ps.won === 1
        ? 'Cleared'
        : step !== null
          ? step <= 20
            ? `#${step}`
            : 'BULL'
          : '—';

    return {
      primary: [
        { label: 'Score', value: ps.score ?? 0, highlight: 'accent' },
        { label: 'Darts', value: darts },
        { label: 'Reached', value: reached, highlight: ps.won === 1 ? 'gold' : 'neutral' },
        { label: 'Hits', value: hits || '—' },
        { label: 'Hit Rate', value: hitRate },
        { label: 'Darts / Hit', value: avgPerHit },
      ],
      secondary: [
        { label: 'Doubles', value: ps.doublesHit || 0 },
        { label: 'Triples', value: ps.triplesHit || 0 },
        {
          label: 'Rules',
          value:
            typeof ps.clockDoubleTripleSkips === 'boolean'
              ? `${ps.clockDoubleTripleSkips ? 'Skips On' : 'No Skips'} · ${ps.clockBullDoubleOnly ? 'D-Bull' : 'Any Bull'}${ps.clockContinueOnThree ? ' · Hot Hand' : ''}`
              : 'Standard',
        },
      ],
    };
  }

  if (item.mode === 'shanghai') {
    const darts = Number(ps.dartsThrown) || 0;
    const derived = deriveRoundStats(item, pid, ps);
    const hits = Number(ps.targetHits) || 0;

    return {
      primary: [
        { label: 'Score', value: ps.score ?? 0, highlight: 'accent' },
        { label: 'Darts', value: darts },
        { label: 'Rounds', value: derived.rounds || '—' },
        { label: 'Avg / Round', value: derived.rounds > 0 ? derived.avgRound : '—' },
        {
          label: 'Best Round',
          value:
            derived.bestRound !== null
              ? derived.bestRound > 0
                ? `+${derived.bestRound}`
                : derived.bestRound
              : '—',
          highlight: (derived.bestRound || 0) > 0 ? 'gold' : 'neutral',
        },
        {
          label: 'Worst Round',
          value:
            derived.worstRound !== null
              ? derived.worstRound > 0
                ? `+${derived.worstRound}`
                : derived.worstRound
              : '—',
          highlight: (derived.worstRound || 0) < 0 ? 'danger' : 'neutral',
        },
      ],
      secondary: [
        {
          label: 'Hits (D/T)',
          value: hits > 0 ? `${hits} (${ps.doublesHit || 0}D/${ps.triplesHit || 0}T)` : '—',
        },
        {
          label: 'Miss Rounds',
          value: ps.missRounds || 0,
          highlight: (ps.missRounds || 0) > 0 ? 'danger' : 'neutral',
        },
        {
          label: 'Finish',
          value: ps.shanghaiWin ? 'Shanghai!' : ps.won === 1 ? 'Points Win' : '—',
          highlight: ps.shanghaiWin ? 'gold' : 'neutral',
        },
      ],
    };
  }

  if (item.mode === 'bobs27') {
    const score = Number(ps.score) || 0;
    const net = score - 27;
    const darts = Number(ps.dartsThrown) || 0;
    const dblHits = Number(ps.doublesHit) || 0;
    const dblPct = darts > 0 && dblHits > 0 ? `${Math.round((dblHits / darts) * 100)}%` : '—';

    return {
      primary: [
        { label: 'Score', value: score, highlight: score < 0 ? 'danger' : 'accent' },
        {
          label: 'Net vs 27',
          value: net >= 0 ? `+${net}` : net,
          highlight: net > 0 ? 'gold' : net < 0 ? 'danger' : 'neutral',
        },
        { label: 'Darts', value: darts },
        { label: 'Doubles Hit', value: dblHits || '—' },
        { label: 'Double %', value: dblPct },
        {
          label: 'Miss Rounds',
          value: ps.missRounds || 0,
          highlight: (ps.missRounds || 0) > 0 ? 'danger' : 'neutral',
        },
      ],
      secondary: [{ label: 'Rounds', value: ps.roundsPlayed || Math.ceil(darts / 3) || '—' }],
    };
  }

  if (item.mode === 'bermuda') {
    const darts = Number(ps.dartsThrown) || 0;
    const derived = deriveRoundStats(item, pid, ps);

    return {
      primary: [
        { label: 'Score', value: ps.score ?? 0, highlight: 'accent' },
        { label: 'Darts', value: darts },
        { label: 'Rounds', value: derived.rounds || '—' },
        { label: 'Avg / Round', value: derived.rounds > 0 ? derived.avgRound : '—' },
        {
          label: 'Best Round',
          value:
            derived.bestRound !== null
              ? derived.bestRound > 0
                ? `+${derived.bestRound}`
                : derived.bestRound
              : '—',
          highlight: (derived.bestRound || 0) > 0 ? 'gold' : 'neutral',
        },
        {
          label: 'Halves',
          value: derived.halves,
          highlight: derived.halves > 0 ? 'danger' : 'neutral',
        },
      ],
      secondary: [
        {
          label: 'Worst Round',
          value:
            derived.worstRound !== null
              ? derived.worstRound > 0
                ? `+${derived.worstRound}`
                : derived.worstRound
              : '—',
          highlight: (derived.worstRound || 0) < 0 ? 'danger' : 'neutral',
        },
        { label: 'Doubles', value: ps.doublesHit || 0 },
        { label: 'Triples', value: ps.triplesHit || 0 },
      ],
    };
  }

  // Scram
  const score = Number(ps.score) || 0;
  const darts = Number(ps.dartsThrown) || 0;
  const avgDart = darts > 0 ? (score / darts).toFixed(1) : '0.0';
  return {
    primary: [
      { label: 'Score', value: score, highlight: 'accent' },
      { label: 'Darts', value: darts },
      { label: 'Avg / Dart', value: avgDart },
      {
        label: 'Closed',
        value: typeof ps.targetsClosed === 'number' ? `${ps.targetsClosed}/7` : '—',
      },
      {
        label: 'Result',
        value: ps.won === 1 ? 'Winner' : 'Runner-up',
        highlight: ps.won === 1 ? 'gold' : 'neutral',
      },
      { label: 'Halves', value: ps.roundsPlayed || 2 },
    ],
    secondary: [],
  };
}

function statColorClass(highlight?: StatItem['highlight']): string {
  if (highlight === 'gold') return 'text-amber-300';
  if (highlight === 'danger') return 'text-rose-400';
  if (highlight === 'neutral') return 'text-white';
  return 'accent-text';
}

export const MatchDetailModal: React.FC<MatchDetailModalProps> = ({
  match,
  players,
  onClose,
  canEdit,
  onEdit,
  canDelete,
  onDelete,
}) => (
  <Modal
    open={Boolean(match)}
    onClose={onClose}
    title={match?.winnerName}
    subtitle={match ? `${match.title} · ${match.date}` : undefined}
  >
    {match && (
      <div className="space-y-4">
        {matchHasHandicap(match) && (
          <div className="rounded-xl bg-amber-950/45 border border-amber-400/40 px-3 py-2.5 flex items-center gap-2.5">
            <Scale className="w-4 h-4 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-amber-300 leading-tight">
                Handicapped Match
              </div>
              <div className="text-[11px] text-amber-200/80 leading-tight mt-0.5">
                Excluded from records, badges &amp; career stats
              </div>
            </div>
          </div>
        )}
        {Boolean(match.editedAt) && (
          <div className="rounded-xl bg-sky-950/40 border border-sky-400/35 px-3 py-2 flex items-center gap-2.5">
            <Pencil className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-sky-300 leading-tight">
                Edited Match{match.editCount && match.editCount > 1 ? ` · ${match.editCount}×` : ''}
              </div>
              <div className="text-[11px] text-sky-200/75 leading-tight mt-0.5 font-mono-stat">
                Updated{' '}
                {new Date(match.editedAt!).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            </div>
          </div>
        )}
        <p className="text-xs text-zinc-300">{match.summary}</p>

        {((onEdit && (!canEdit || canEdit(match))) ||
          (onDelete && (!canDelete || canDelete(match)))) && (
          <div className="flex gap-2">
            {onEdit && (!canEdit || canEdit(match)) && (
              <button
                type="button"
                onClick={() => onEdit(match)}
                className="flex-1 py-2.5 px-3.5 rounded-xl accent-soft border text-white font-bold text-xs min-h-[40px] inline-flex items-center justify-center gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Match
              </button>
            )}
            {onDelete && (!canDelete || canDelete(match)) && (
              <button
                type="button"
                onClick={() => {
                  const target = match;
                  onClose();
                  onDelete(target);
                }}
                className="flex-1 py-2.5 px-3.5 rounded-xl bg-rose-950/50 border border-rose-800/50 text-rose-300 font-bold text-xs min-h-[40px] inline-flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Match
              </button>
            )}
          </div>
        )}

        {match.scoreboard.length > 0 && (
          <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
            {match.scoreboard.map((row, idx) => {
              const ps = match.perPlayerStats?.[row.playerId] as Record<string, any> | undefined;
              const playerThrows =
                match.mode === 'x01' && !ps?.isManualEntry ? Number(ps?.dartsThrown) || 0 : 0;
              return (
                <div
                  key={row.playerId}
                  className="flex items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono-stat text-zinc-500 font-bold">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span
                      className={`font-bold truncate ${
                        row.playerId === match.winnerId ? 'text-white' : 'text-zinc-300'
                      }`}
                    >
                      {row.name}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`font-mono-stat font-bold block ${
                        row.playerId === match.winnerId ? 'accent-text' : 'text-zinc-400'
                      }`}
                    >
                      {row.scoreText}
                    </span>
                    {playerThrows > 0 && (
                      <span className="font-mono-stat text-[10px] font-semibold text-zinc-400 block tabular-nums">
                        {playerThrows} throws
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {match.scoreWormSeries && match.scoreWormSeries.length > 0 && (
          <ScoreWormChart
            series={match.scoreWormSeries}
            title={
              match.mode === 'x01' ? 'Remaining Score Worm' : `${match.title} Score Worm`
            }
            showTable
            roundPrefix={match.mode === 'x01' ? 'T' : 'R'}
          />
        )}

        <div className="space-y-3">
          {Object.keys(match.perPlayerStats || {}).map((pid) => {
            const ps = match.perPlayerStats[pid] || {};
            const pObj = players.find((p) => p.id === pid);
            const pName =
              pObj?.name || match.scoreboard.find((r) => r.playerId === pid)?.name || 'Player';
            const pColor = pObj?.color;
            const isWinner = pid === match.winnerId;

            const stats = buildModeStats(match, pid, ps);
            const maxTon = stats.tonBands
              ? Math.max(1, ...stats.tonBands.map((b) => b.count))
              : 1;

            const matchHeatmap = ps.heatmap || match.playerHeatmaps?.[pid];
            const hasHeatmap =
              isHeatmapMode(match.mode) && matchHeatmap && (matchHeatmap.totalDarts || 0) > 0;

            return (
              <div key={pid} className="surface-inset rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {pColor && (
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: pColor }}
                      />
                    )}
                    <span className="font-display text-xl font-extrabold uppercase tracking-tight text-white truncate">
                      {pName}
                    </span>
                    {(() => {
                      const hcpLabel = getHistoryHandicapLabel(match, pid);
                      return hcpLabel ? <HandicapBadge compact label={hcpLabel} /> : null;
                    })()}
                  </div>
                  {isWinner && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 shrink-0">
                      Winner
                    </span>
                  )}
                </div>

                {/* Primary KPI Grid */}
                <div className="grid grid-cols-3 gap-x-2 gap-y-2.5">
                  {stats.primary.map((item) => (
                    <div key={item.label}>
                      <div className="text-[10px] text-zinc-400">{item.label}</div>
                      <div
                        className={`font-mono-stat text-base font-bold leading-tight mt-0.5 ${statColorClass(item.highlight)}`}
                      >
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Secondary Metrics Strip */}
                {stats.secondary.length > 0 && (
                  <div className="pt-2.5 hairline-t grid grid-cols-3 gap-x-2 gap-y-2">
                    {stats.secondary.map((item) => (
                      <div key={item.label}>
                        <div className="text-[10px] text-zinc-500">{item.label}</div>
                        <div
                          className={`font-mono-stat text-xs font-bold leading-tight mt-0.5 ${statColorClass(item.highlight ?? 'neutral')}`}
                        >
                          {item.value}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* X01 Ton-Band Distribution Bars */}
                {stats.tonBands && (
                  <div className="pt-2.5 hairline-t space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Scoring Bands
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {stats.tonBands.map((band) => {
                        const pct = Math.round((band.count / maxTon) * 100);
                        return (
                          <div key={band.label} className="space-y-1">
                            <div className="flex items-baseline justify-between text-[10px]">
                              <span className="text-zinc-400 font-semibold">{band.label}</span>
                              <span className="font-mono-stat text-white font-bold">
                                {band.count}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${band.color}`}
                                style={{ width: band.count > 0 ? `${Math.max(12, pct)}%` : '0%' }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Darts Golf Hole-by-Hole Mini Scorecard */}
                {stats.golfHoles && stats.golfHoles.length > 0 && (
                  <div className="pt-2.5 hairline-t space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Hole-by-Hole Card
                    </div>
                    <div className="grid grid-cols-9 gap-1">
                      {stats.golfHoles.map((st, idx) => {
                        const tone =
                          st === 1
                            ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                            : st === 2
                              ? 'bg-emerald-500/18 border-emerald-400/45 text-emerald-300'
                              : st === 5
                                ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                                : 'bg-white/[0.04] border-white/[0.08] text-zinc-200';
                        return (
                          <div
                            key={idx}
                            className={`rounded-md border py-1 text-center ${tone}`}
                          >
                            <div className="text-[8px] opacity-65 leading-none">{idx + 1}</div>
                            <div className="font-mono-stat text-[11px] font-bold leading-tight mt-0.5">
                              {st ?? '—'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {hasHeatmap && (
                  <div className="pt-2 hairline-t">
                    <DartboardHeatmap
                      hitMap={matchHeatmap}
                      title={`${pName} · Match Heatmap`}
                      compact
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-xl surface-key text-white font-bold text-sm min-h-[46px]"
          >
            Close
          </button>
        </div>
      </div>
    )}
  </Modal>
);
