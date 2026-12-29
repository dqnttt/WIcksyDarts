import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { TrendingDown, TrendingUp, Users } from 'lucide-react';
import {
  formatGolfRel,
  getBermudaVariantFromHistory,
  getShanghaiVariantFromHistory,
} from '../engine';
import type { GameMode, MatchHistoryItem, PlayerProfile } from '../types';

interface TrendChartsProps {
  players: PlayerProfile[];
  history: MatchHistoryItem[];
}

type TrendRange = 10 | 25 | 'all';
type XAlignMode = 'match' | 'date';

interface TrendPoint {
  timestamp: number;
  date: string;
  label: string;
  value: number;
  fmt: string;
}

interface MetricDef {
  id: string;
  label: string;
  shortLabel: string;
  higherBetter: boolean;
  decimals: number;
  unit: string;
  minSpan: number;
  allowNegative?: boolean;
  extract: (match: MatchHistoryItem, playerId: string, ps: Record<string, any>) => {
    value: number;
    fmt: string;
    label: string;
  } | null;
}

interface ModeDef {
  id: GameMode;
  label: string;
  metrics: MetricDef[];
}

function getX01VariantFromHistory(h: MatchHistoryItem): number | null {
  if (h.mode !== 'x01') return null;
  if (typeof h.subMode === 'number' && Number.isFinite(h.subMode) && h.subMode > 0) {
    return h.subMode;
  }
  const parsed = Number(h.variant);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  return null;
}

function deriveRoundStats(
  item: MatchHistoryItem,
  playerId: string,
  ps: Record<string, any>
): {
  rounds: number;
  bestRound: number | null;
  halves: number;
} {
  const worm = item.scoreWormSeries?.find((s) => s.id === playerId);
  const hist = worm?.scoreHistory;
  let bestRound: number | null = typeof ps.bestRound === 'number' ? ps.bestRound : null;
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
      if (item.mode === 'bermuda' && prev > 0 && curr === Math.ceil(prev / 2) && curr < prev) {
        computedHalves += 1;
      }
    }
    if (!halves && item.mode === 'bermuda') halves = computedHalves;
  }

  return { rounds, bestRound, halves };
}

function formatMetricVal(val: number, metric: MetricDef): string {
  const numStr =
    metric.decimals === 0
      ? String(Math.round(val))
      : val.toFixed(metric.decimals);
  return metric.unit ? `${numStr}${metric.unit}` : numStr;
}

function formatDeltaVal(delta: number, metric: MetricDef): string {
  const decimals = metric.decimals === 2 ? 2 : 1;
  const numStr =
    decimals === 1 && Number.isInteger(Number(delta.toFixed(1)))
      ? String(Math.round(delta))
      : delta.toFixed(decimals);
  const sign = delta > 0 ? '+' : '';
  return `${sign}${numStr}${metric.unit}`;
}

function shortDate(dateStr: string): string {
  return dateStr.split(',')[0] || dateStr;
}

const MODE_DEFS: ModeDef[] = [
  {
    id: 'x01',
    label: 'X01',
    metrics: [
      {
        id: 'x01_avg',
        label: '3-Dart Avg',
        shortLabel: '3-Dart Avg',
        higherBetter: true,
        decimals: 1,
        unit: '',
        minSpan: 10,
        extract: (h, _pid, ps) => {
          if (ps.isManualEntry || !(Number(ps.dartsThrown) > 0)) return null;
          const val = (Number(ps.totalPointsScored) / Number(ps.dartsThrown)) * 3;
          return {
            value: Number(val.toFixed(1)),
            fmt: val.toFixed(1),
            label: `${h.title}`,
          };
        },
      },
      {
        id: 'x01_f9',
        label: 'First 9 Avg',
        shortLabel: 'First 9',
        higherBetter: true,
        decimals: 1,
        unit: '',
        minSpan: 10,
        extract: (h, _pid, ps) => {
          const d = Number(ps.first9Darts) || 0;
          if (ps.isManualEntry || d <= 0) return null;
          const val = ((Number(ps.first9Points) || 0) / d) * 3;
          return {
            value: Number(val.toFixed(1)),
            fmt: val.toFixed(1),
            label: `First 9 · ${h.title}`,
          };
        },
      },
      {
        id: 'x01_co',
        label: 'Checkout %',
        shortLabel: 'Checkout %',
        higherBetter: true,
        decimals: 0,
        unit: '%',
        minSpan: 15,
        extract: (h, _pid, ps) => {
          const att = Number(ps.checkoutAttempts) || 0;
          if (att <= 0) return null;
          const hits = Number(ps.checkoutHits) || 0;
          const val = Math.round((hits / att) * 100);
          return {
            value: val,
            fmt: `${val}%`,
            label: `${hits}/${att} · ${h.title}`,
          };
        },
      },
      {
        id: 'x01_high',
        label: 'High Turn',
        shortLabel: 'High Turn',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 20,
        extract: (h, _pid, ps) => {
          const val = Number(ps.highestTurn) || 0;
          if (ps.isManualEntry || val <= 0) return null;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
      {
        id: 'x01_best_co',
        label: 'Best Out',
        shortLabel: 'Best Out',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 20,
        extract: (h, _pid, ps) => {
          const val = Number(ps.bestCheckout) || 0;
          if (val <= 0) return null;
          return { value: val, fmt: String(val), label: `CO ${val} · ${h.title}` };
        },
      },
      {
        id: 'x01_best_leg',
        label: 'Best Leg',
        shortLabel: 'Best Leg',
        higherBetter: false,
        decimals: 0,
        unit: 'd',
        minSpan: 6,
        extract: (h, _pid, ps) => {
          const val = Number(ps.bestLegDarts) || 0;
          if (val <= 0) return null;
          return { value: val, fmt: `${val}d`, label: `${val} darts · ${h.title}` };
        },
      },
      {
        id: 'x01_180',
        label: '180s',
        shortLabel: '180s',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 2,
        extract: (h, _pid, ps) => {
          if (ps.isManualEntry) return null;
          const val = Number(ps.count180) || 0;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
      {
        id: 'x01_busts',
        label: 'Busts',
        shortLabel: 'Busts',
        higherBetter: false,
        decimals: 0,
        unit: '',
        minSpan: 2,
        extract: (h, _pid, ps) => {
          if (ps.isManualEntry) return null;
          const val = Number(ps.busts) || 0;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
    ],
  },
  {
    id: 'cricket',
    label: 'Cricket',
    metrics: [
      {
        id: 'cricket_mpr',
        label: 'MPR',
        shortLabel: 'MPR',
        higherBetter: true,
        decimals: 2,
        unit: '',
        minSpan: 0.6,
        extract: (h, _pid, ps) => {
          const r = Number(ps.roundsPlayed) || 0;
          if (r <= 0) return null;
          const val = (Number(ps.totalMarks) || 0) / r;
          return { value: Number(val.toFixed(2)), fmt: val.toFixed(2), label: h.title };
        },
      },
      {
        id: 'cricket_pts',
        label: 'Points',
        shortLabel: 'Points',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 40,
        extract: (h, _pid, ps) => {
          const val = Number(ps.pointsScored) || 0;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
      {
        id: 'cricket_marks',
        label: 'Total Marks',
        shortLabel: 'Marks',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 8,
        extract: (h, _pid, ps) => {
          const val = Number(ps.totalMarks) || 0;
          if (val <= 0 && !(Number(ps.roundsPlayed) > 0)) return null;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
      {
        id: 'cricket_triples',
        label: 'Triples',
        shortLabel: 'Triples',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 3,
        extract: (h, _pid, ps) => {
          const val = Number(ps.triples) || 0;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
      {
        id: 'cricket_dbulls',
        label: 'D-Bulls',
        shortLabel: 'D-Bulls',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 2,
        extract: (h, _pid, ps) => {
          const val = Number(ps.doubleBulls) || 0;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
    ],
  },
  {
    id: 'golf',
    label: 'Golf',
    metrics: [
      {
        id: 'golf_score',
        label: '18H Strokes',
        shortLabel: 'Strokes',
        higherBetter: false,
        decimals: 0,
        unit: '',
        minSpan: 8,
        extract: (h, _pid, ps) => {
          const strokes = Number(ps.totalStrokes) || 0;
          if (strokes <= 0) return null;
          const rel = typeof ps.relToPar === 'number' ? ps.relToPar : strokes - 54;
          return {
            value: strokes,
            fmt: String(strokes),
            label: `${strokes} (${formatGolfRel(rel)}) · ${h.title}`,
          };
        },
      },
      {
        id: 'golf_under',
        label: 'Aces + Birdies',
        shortLabel: 'Birdies+',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 3,
        extract: (h, _pid, ps) => {
          const aces = Number(ps.holesInOne) || 0;
          const birdies = Number(ps.birdies) || 0;
          const val = aces + birdies;
          return { value: val, fmt: String(val), label: `${aces}A / ${birdies}B · ${h.title}` };
        },
      },
      {
        id: 'golf_aces',
        label: 'Aces (1)',
        shortLabel: 'Aces',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 2,
        extract: (h, _pid, ps) => {
          const val = Number(ps.holesInOne) || 0;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
      {
        id: 'golf_birdies',
        label: 'Birdies (2)',
        shortLabel: 'Birdies',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 3,
        extract: (h, _pid, ps) => {
          const val = Number(ps.birdies) || 0;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
      {
        id: 'golf_dbl_bogeys',
        label: 'Dbl Bogeys (5)',
        shortLabel: '5s (Dbl)',
        higherBetter: false,
        decimals: 0,
        unit: '',
        minSpan: 3,
        extract: (h, _pid, ps) => {
          const val = Number(ps.doubleBogeys) || 0;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
    ],
  },
  {
    id: 'killer',
    label: 'Killer',
    metrics: [
      {
        id: 'killer_kills',
        label: 'Kills',
        shortLabel: 'Kills',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 3,
        extract: (h, _pid, ps) => {
          const val = Number(ps.kills) || 0;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
      {
        id: 'killer_elims',
        label: 'Eliminations',
        shortLabel: 'Elims',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 2,
        extract: (h, _pid, ps) => {
          const val = Number(ps.eliminations) || 0;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
      {
        id: 'killer_self',
        label: 'Self Hits',
        shortLabel: 'Self Hits',
        higherBetter: false,
        decimals: 0,
        unit: '',
        minSpan: 2,
        extract: (h, _pid, ps) => {
          const val = Number(ps.selfHits) || 0;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
      {
        id: 'killer_lives',
        label: 'Lives Left',
        shortLabel: 'Lives Left',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 3,
        extract: (h, _pid, ps) => {
          if (typeof ps.livesLeft !== 'number') return null;
          return { value: ps.livesLeft, fmt: String(ps.livesLeft), label: h.title };
        },
      },
    ],
  },
  {
    id: 'clock',
    label: 'Clock',
    metrics: [
      {
        id: 'clock_win_darts',
        label: 'Winning Darts',
        shortLabel: 'Win Darts',
        higherBetter: false,
        decimals: 0,
        unit: 'd',
        minSpan: 12,
        extract: (h, _pid, ps) => {
          const d = Number(ps.dartsThrown) || 0;
          if (ps.won !== 1 || d <= 0) return null;
          return { value: d, fmt: `${d}d`, label: `Cleared in ${d} · ${h.title}` };
        },
      },
      {
        id: 'clock_hit_rate',
        label: 'Hit Rate %',
        shortLabel: 'Hit Rate',
        higherBetter: true,
        decimals: 0,
        unit: '%',
        minSpan: 15,
        extract: (h, _pid, ps) => {
          const d = Number(ps.dartsThrown) || 0;
          const hits = Number(ps.targetHits) || 0;
          if (d <= 0 || hits <= 0) return null;
          const val = Math.round((hits / d) * 100);
          return { value: val, fmt: `${val}%`, label: `${hits}/${d} hits · ${h.title}` };
        },
      },
      {
        id: 'clock_darts_hit',
        label: 'Darts / Hit',
        shortLabel: 'Darts/Hit',
        higherBetter: false,
        decimals: 1,
        unit: '',
        minSpan: 1.5,
        extract: (h, _pid, ps) => {
          const d = Number(ps.dartsThrown) || 0;
          const hits = Number(ps.targetHits) || 0;
          if (d <= 0 || hits <= 0) return null;
          const val = d / hits;
          return { value: Number(val.toFixed(1)), fmt: val.toFixed(1), label: h.title };
        },
      },
      {
        id: 'clock_dt',
        label: 'Doubles + Triples',
        shortLabel: 'Dbl + Trp',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 3,
        extract: (h, _pid, ps) => {
          const d = Number(ps.doublesHit) || 0;
          const t = Number(ps.triplesHit) || 0;
          const val = d + t;
          return { value: val, fmt: String(val), label: `${d}D / ${t}T · ${h.title}` };
        },
      },
    ],
  },
  {
    id: 'shanghai',
    label: 'Shanghai',
    metrics: [
      {
        id: 'shanghai_score',
        label: 'Score',
        shortLabel: 'Score',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 40,
        extract: (h, _pid, ps) => {
          if (typeof ps.score !== 'number') return null;
          return { value: ps.score, fmt: String(ps.score), label: h.title };
        },
      },
      {
        id: 'shanghai_avg_rnd',
        label: 'Avg / Round',
        shortLabel: 'Avg/Rnd',
        higherBetter: true,
        decimals: 1,
        unit: '',
        minSpan: 6,
        extract: (h, pid, ps) => {
          const { rounds } = deriveRoundStats(h, pid, ps);
          if (rounds <= 0 || typeof ps.score !== 'number') return null;
          const val = ps.score / rounds;
          return { value: Number(val.toFixed(1)), fmt: val.toFixed(1), label: `${rounds}r · ${h.title}` };
        },
      },
      {
        id: 'shanghai_best_rnd',
        label: 'Best Round',
        shortLabel: 'Best Rnd',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 15,
        extract: (h, pid, ps) => {
          const { bestRound } = deriveRoundStats(h, pid, ps);
          if (bestRound === null) return null;
          return { value: bestRound, fmt: String(bestRound), label: h.title };
        },
      },
      {
        id: 'shanghai_hit_rate',
        label: 'Hit Rate %',
        shortLabel: 'Hit Rate',
        higherBetter: true,
        decimals: 0,
        unit: '%',
        minSpan: 15,
        extract: (h, _pid, ps) => {
          const d = Number(ps.dartsThrown) || 0;
          const hits = Number(ps.targetHits) || 0;
          if (d <= 0 || (hits <= 0 && !('targetHits' in ps))) return null;
          const val = Math.round((hits / d) * 100);
          return { value: val, fmt: `${val}%`, label: `${hits}/${d} · ${h.title}` };
        },
      },
      {
        id: 'shanghai_misses',
        label: 'Miss Rounds',
        shortLabel: 'Miss Rnds',
        higherBetter: false,
        decimals: 0,
        unit: '',
        minSpan: 2,
        extract: (h, _pid, ps) => {
          if (!('missRounds' in ps) && !('dartsThrown' in ps)) return null;
          const val = Number(ps.missRounds) || 0;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
    ],
  },
  {
    id: 'bobs27',
    label: "Bob's 27",
    metrics: [
      {
        id: 'bobs_score',
        label: 'Final Score',
        shortLabel: 'Score',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 40,
        allowNegative: true,
        extract: (h, _pid, ps) => {
          if (typeof ps.score !== 'number') return null;
          return { value: ps.score, fmt: String(ps.score), label: h.title };
        },
      },
      {
        id: 'bobs_dbl_pct',
        label: 'Double %',
        shortLabel: 'Double %',
        higherBetter: true,
        decimals: 0,
        unit: '%',
        minSpan: 10,
        extract: (h, _pid, ps) => {
          const d = Number(ps.dartsThrown) || 0;
          if (d <= 0) return null;
          const hits = Number(ps.doublesHit) || 0;
          const val = Math.round((hits / d) * 100);
          return { value: val, fmt: `${val}%`, label: `${hits}/${d} doubles · ${h.title}` };
        },
      },
      {
        id: 'bobs_dbl_hits',
        label: 'Doubles Hit',
        shortLabel: 'Doubles',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 4,
        extract: (h, _pid, ps) => {
          const val = Number(ps.doublesHit) || 0;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
      {
        id: 'bobs_misses',
        label: 'Miss Rounds',
        shortLabel: 'Miss Rnds',
        higherBetter: false,
        decimals: 0,
        unit: '',
        minSpan: 4,
        extract: (h, _pid, ps) => {
          const val = Number(ps.missRounds) || 0;
          return { value: val, fmt: String(val), label: h.title };
        },
      },
    ],
  },
  {
    id: 'bermuda',
    label: 'Bermuda',
    metrics: [
      {
        id: 'bermuda_score',
        label: 'Final Score',
        shortLabel: 'Score',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 60,
        extract: (h, _pid, ps) => {
          if (typeof ps.score !== 'number') return null;
          return { value: ps.score, fmt: String(ps.score), label: h.title };
        },
      },
      {
        id: 'bermuda_avg_rnd',
        label: 'Avg / Round',
        shortLabel: 'Avg/Rnd',
        higherBetter: true,
        decimals: 1,
        unit: '',
        minSpan: 10,
        extract: (h, pid, ps) => {
          const { rounds } = deriveRoundStats(h, pid, ps);
          if (rounds <= 0 || typeof ps.score !== 'number') return null;
          const val = ps.score / rounds;
          return { value: Number(val.toFixed(1)), fmt: val.toFixed(1), label: `${rounds}r · ${h.title}` };
        },
      },
      {
        id: 'bermuda_best_rnd',
        label: 'Best Round',
        shortLabel: 'Best Rnd',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 20,
        extract: (h, pid, ps) => {
          const { bestRound } = deriveRoundStats(h, pid, ps);
          if (bestRound === null) return null;
          return { value: bestRound, fmt: String(bestRound), label: h.title };
        },
      },
      {
        id: 'bermuda_halves',
        label: 'Halves',
        shortLabel: 'Halves',
        higherBetter: false,
        decimals: 0,
        unit: '',
        minSpan: 2,
        extract: (h, pid, ps) => {
          const { halves } = deriveRoundStats(h, pid, ps);
          return { value: halves, fmt: String(halves), label: h.title };
        },
      },
      {
        id: 'bermuda_dt',
        label: 'Doubles + Triples',
        shortLabel: 'Dbl + Trp',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 3,
        extract: (h, _pid, ps) => {
          const d = Number(ps.doublesHit) || 0;
          const t = Number(ps.triplesHit) || 0;
          const val = d + t;
          return { value: val, fmt: String(val), label: `${d}D / ${t}T · ${h.title}` };
        },
      },
    ],
  },
  {
    id: 'scram',
    label: 'Scram',
    metrics: [
      {
        id: 'scram_score',
        label: 'Final Score',
        shortLabel: 'Score',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 60,
        extract: (h, _pid, ps) => {
          if (typeof ps.score !== 'number') return null;
          return { value: ps.score, fmt: String(ps.score), label: h.title };
        },
      },
      {
        id: 'scram_avg_dart',
        label: 'Avg / Dart',
        shortLabel: 'Avg/Dart',
        higherBetter: true,
        decimals: 1,
        unit: '',
        minSpan: 5,
        extract: (h, _pid, ps) => {
          const d = Number(ps.dartsThrown) || 0;
          if (d <= 0 || typeof ps.score !== 'number') return null;
          const val = ps.score / d;
          return { value: Number(val.toFixed(1)), fmt: val.toFixed(1), label: `${d}d · ${h.title}` };
        },
      },
      {
        id: 'scram_closed',
        label: 'Targets Closed',
        shortLabel: 'Closed',
        higherBetter: true,
        decimals: 0,
        unit: '',
        minSpan: 2,
        extract: (h, _pid, ps) => {
          if (typeof ps.targetsClosed !== 'number') return null;
          return { value: ps.targetsClosed, fmt: `${ps.targetsClosed}/7`, label: h.title };
        },
      },
    ],
  },
];

interface PlayerSeries {
  player: PlayerProfile;
  points: TrendPoint[];
  avg: number | null;
  best: number | null;
  delta: number | null;
}

export const TrendCharts: React.FC<TrendChartsProps> = ({ players, history }) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    players[0] ? [players[0].id] : []
  );
  const [modeId, setModeId] = useState<GameMode>('x01');
  const [variantFilter, setVariantFilter] = useState<string>('all');
  const [metricId, setMetricId] = useState<string>('x01_avg');
  const [range, setRange] = useState<TrendRange>(10);
  const [xAlign, setXAlign] = useState<XAlignMode>('match');
  const [activeSlot, setActiveSlot] = useState<number | null>(null);

  // Filter selected players in exact Players tab order
  const selectedPlayers = useMemo(() => {
    const picked = players.filter((p) => selectedIds.includes(p.id));
    if (picked.length > 0) return picked;
    return players[0] ? [players[0]] : [];
  }, [players, selectedIds]);

  const modeDef = MODE_DEFS.find((m) => m.id === modeId) || MODE_DEFS[0];
  const metricDef =
    modeDef.metrics.find((m) => m.id === metricId) || modeDef.metrics[0];

  // Available variant pills for modes where variants aren't directly comparable
  const variantOptions = useMemo<Array<{ id: string; label: string }>>(() => {
    if (modeId === 'x01') {
      const nums = new Set<number>();
      for (const h of history) {
        if (h.mode !== 'x01') continue;
        const v = getX01VariantFromHistory(h);
        if (v) nums.add(v);
      }
      const sorted = Array.from(nums).sort((a, b) => a - b);
      if (sorted.length <= 1) return [];
      return [
        { id: 'all', label: 'All' },
        ...sorted.map((n) => ({ id: String(n), label: String(n) })),
      ];
    }
    if (modeId === 'shanghai') {
      const has7 = history.some((h) => getShanghaiVariantFromHistory(h) === '7');
      const has20 = history.some((h) => getShanghaiVariantFromHistory(h) === '20');
      if (!has7 || !has20) return [];
      return [
        { id: 'all', label: 'All' },
        { id: '7', label: '1–7' },
        { id: '20', label: '1–20' },
      ];
    }
    if (modeId === 'bermuda') {
      const hasClassic = history.some((h) => getBermudaVariantFromHistory(h) === 'classic');
      const hasExt = history.some((h) => getBermudaVariantFromHistory(h) === 'extended');
      if (!hasClassic || !hasExt) return [];
      return [
        { id: 'all', label: 'All' },
        { id: 'classic', label: '12–20 & Bull' },
        { id: 'extended', label: '1–20 & Bull' },
      ];
    }
    return [];
  }, [history, modeId]);

  const effectiveVariant = variantOptions.some((v) => v.id === variantFilter)
    ? variantFilter
    : 'all';

  // Build per-player match count badge for each mode so users immediately see where data lives
  const modeMatchCounts = useMemo(() => {
    const counts: Partial<Record<GameMode, number>> = {};
    const selSet = new Set(selectedPlayers.map((p) => p.id));
    for (const h of history) {
      if (!Array.isArray(h.participantIds)) continue;
      if (!h.participantIds.some((pid) => selSet.has(pid))) continue;
      counts[h.mode] = (counts[h.mode] || 0) + 1;
    }
    return counts;
  }, [history, selectedPlayers]);

  // Build chronological series per selected player
  const seriesList = useMemo<PlayerSeries[]>(() => {
    const chronological = [...history].reverse().filter((h) => {
      if (h.mode !== modeId) return false;
      if (effectiveVariant === 'all') return true;
      if (modeId === 'x01') return String(getX01VariantFromHistory(h)) === effectiveVariant;
      if (modeId === 'shanghai') return getShanghaiVariantFromHistory(h) === effectiveVariant;
      if (modeId === 'bermuda') return getBermudaVariantFromHistory(h) === effectiveVariant;
      return true;
    });

    return selectedPlayers.map((player) => {
      const allPts: TrendPoint[] = [];
      for (const h of chronological) {
        if (!Array.isArray(h.participantIds) || !h.participantIds.includes(player.id)) continue;
        const ps = h.perPlayerStats?.[player.id];
        if (!ps) continue;
        const extracted = metricDef.extract(h, player.id, ps);
        if (!extracted) continue;
        allPts.push({
          timestamp: Number(h.timestamp) || 0,
          date: shortDate(h.date),
          label: extracted.label,
          value: extracted.value,
          fmt: extracted.fmt,
        });
      }

      const points = range === 'all' ? allPts : allPts.slice(-range);
      if (points.length === 0) {
        return { player, points, avg: null, best: null, delta: null };
      }
      const vals = points.map((pt) => pt.value);
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      const best = metricDef.higherBetter ? Math.max(...vals) : Math.min(...vals);
      let delta: number | null = null;
      if (points.length >= 4) {
        const mid = Math.floor(points.length / 2);
        const earlyAvg = vals.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
        const lateAvg = vals.slice(mid).reduce((a, b) => a + b, 0) / (vals.length - mid);
        delta = lateAvg - earlyAvg;
      }
      return { player, points, avg, best, delta };
    });
  }, [history, modeId, effectiveVariant, selectedPlayers, metricDef, range]);

  const activeSeries = seriesList.filter((s) => s.points.length > 0);
  const isComparing = selectedPlayers.length >= 2;
  const maxLen = activeSeries.reduce((m, s) => Math.max(m, s.points.length), 0);

  // Best overall performer across compared players (by average)
  const leaderPlayerId = useMemo(() => {
    if (activeSeries.length < 2) return null;
    let bestSeries = activeSeries[0];
    for (const s of activeSeries.slice(1)) {
      if (s.avg === null) continue;
      if (bestSeries.avg === null) {
        bestSeries = s;
      } else if (metricDef.higherBetter ? s.avg > bestSeries.avg : s.avg < bestSeries.avg) {
        bestSeries = s;
      }
    }
    return bestSeries.avg !== null ? bestSeries.player.id : null;
  }, [activeSeries, metricDef.higherBetter]);

  // Compute chart geometry
  const chart = useMemo(() => {
    const W = 340;
    const H = 165;
    const padX = 32;
    const padY = 18;

    const allPoints = activeSeries.flatMap((s) => s.points);
    const vals = allPoints.map((p) => p.value);
    const rawMin = vals.length ? Math.min(...vals) : 0;
    const rawMax = vals.length ? Math.max(...vals) : 100;
    const span = Math.max(metricDef.minSpan, rawMax - rawMin);
    const min = metricDef.allowNegative
      ? rawMin - span * 0.15
      : Math.max(0, rawMin - span * 0.15);
    const max = rawMax + span * 0.15;

    const useDateAxis = isComparing && xAlign === 'date';
    const timestamps = allPoints.map((p) => p.timestamp).filter((t) => t > 0);
    const minTs = timestamps.length ? Math.min(...timestamps) : 0;
    const maxTs = timestamps.length ? Math.max(...timestamps) : 1;
    const tsSpan = Math.max(1, maxTs - minTs);

    const slotCount = maxLen;
    const plotW = W - padX * 2;
    const plotH = H - padY * 2;

    const toY = (v: number) => H - padY - ((v - min) / Math.max(0.0001, max - min)) * plotH;

    // Build shared sorted date slots for 'date' alignment
    const uniqueTimestamps = useDateAxis
      ? Array.from(new Set(allPoints.map((p) => p.timestamp))).sort((a, b) => a - b)
      : [];

    const lines = activeSeries.map((s) => {
      const coords = s.points.map((pt, i) => {
        let x: number;
        if (useDateAxis) {
          x =
            timestamps.length <= 1 || maxTs === minTs
              ? W / 2
              : padX + ((pt.timestamp - minTs) / tsSpan) * plotW;
        } else {
          x =
            slotCount <= 1
              ? W / 2
              : padX + (i / (slotCount - 1)) * plotW;
        }
        return { x, y: toY(pt.value), pt, slotIdx: i };
      });
      const linePath = coords
        .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
        .join(' ');
      const areaPath =
        coords.length > 1 && activeSeries.length === 1
          ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${H - padY} L ${coords[0].x.toFixed(1)} ${H - padY} Z`
          : '';
      return { series: s, coords, linePath, areaPath };
    });

    const zeroY = min < 0 && max > 0 ? toY(0) : null;

    return { W, H, padX, padY, plotW, plotH, min, max, zeroY, lines, useDateAxis, uniqueTimestamps, slotCount };
  }, [activeSeries, metricDef, isComparing, xAlign, maxLen]);

  // Active inspection values
  const inspected = useMemo(() => {
    if (activeSeries.length === 0) return null;
    if (chart.useDateAxis) {
      const tsList = chart.uniqueTimestamps;
      if (tsList.length === 0) return null;
      const idx =
        activeSlot !== null && activeSlot >= 0 && activeSlot < tsList.length
          ? activeSlot
          : tsList.length - 1;
      const ts = tsList[idx];
      const entries = chart.lines
        .map((l) => {
          const match = l.coords.find((c) => c.pt.timestamp === ts);
          return match ? { player: l.series.player, pt: match.pt, x: match.x } : null;
        })
        .filter((e): e is { player: PlayerProfile; pt: TrendPoint; x: number } => Boolean(e));
      const sampleDate = entries[0]?.pt.date || '';
      return {
        heading: sampleDate,
        crosshairX: entries[0]?.x ?? null,
        entries,
      };
    }

    const idx =
      activeSlot !== null && activeSlot >= 0 && activeSlot < maxLen
        ? activeSlot
        : maxLen - 1;
    const entries = chart.lines
      .map((l) => {
        const match = l.coords[idx];
        return match ? { player: l.series.player, pt: match.pt, x: match.x } : null;
      })
      .filter((e): e is { player: PlayerProfile; pt: TrendPoint; x: number } => Boolean(e));
    return {
      heading:
        isComparing
          ? `Match #${idx + 1}`
          : entries[0]?.pt.label
            ? `${entries[0].pt.label} · ${entries[0].pt.date}`
            : `Match #${idx + 1}`,
      crosshairX: entries[0]?.x ?? null,
      entries,
    };
  }, [activeSeries.length, chart, activeSlot, maxLen, isComparing]);

  const handleTogglePlayer = (pid: string) => {
    setActiveSlot(null);
    setSelectedIds((prev) => {
      const currentValid = players
        .filter((p) => prev.includes(p.id))
        .map((p) => p.id);
      const base = currentValid.length > 0 ? currentValid : players[0] ? [players[0].id] : [];
      if (base.includes(pid)) {
        if (base.length <= 1) return base;
        return base.filter((id) => id !== pid);
      }
      return [...base, pid];
    });
  };

  const handleSelectAllOrSolo = () => {
    setActiveSlot(null);
    if (selectedPlayers.length >= players.length && players[0]) {
      setSelectedIds([players[0].id]);
    } else {
      setSelectedIds(players.map((p) => p.id));
    }
  };

  const handleModeChange = (nextMode: GameMode) => {
    setModeId(nextMode);
    setVariantFilter('all');
    setActiveSlot(null);
    const nextDef = MODE_DEFS.find((m) => m.id === nextMode) || MODE_DEFS[0];
    setMetricId(nextDef.metrics[0].id);
  };

  const xAxisStartLabel = useMemo(() => {
    if (activeSeries.length === 0) return '';
    if (chart.useDateAxis) {
      const earliest = activeSeries
        .flatMap((s) => s.points)
        .sort((a, b) => a.timestamp - b.timestamp)[0];
      return earliest?.date || '';
    }
    return isComparing ? 'Match 1' : activeSeries[0].points[0]?.date || '';
  }, [activeSeries, chart.useDateAxis, isComparing]);

  const xAxisEndLabel = useMemo(() => {
    if (activeSeries.length === 0) return '';
    if (chart.useDateAxis) {
      const all = activeSeries.flatMap((s) => s.points).sort((a, b) => a.timestamp - b.timestamp);
      return all[all.length - 1]?.date || '';
    }
    return isComparing
      ? `Match ${maxLen}`
      : activeSeries[0].points[activeSeries[0].points.length - 1]?.date || '';
  }, [activeSeries, chart.useDateAxis, isComparing, maxLen]);

  return (
    <div className="space-y-3.5">
      {/* Controls Card */}
      <div className="surface-card rounded-2xl p-4 space-y-3.5">
        {/* Players Compare Strip */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-zinc-400 inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Compare Players ({selectedPlayers.length}/{players.length})
            </span>
            {players.length > 1 && (
              <button
                type="button"
                onClick={handleSelectAllOrSolo}
                className="text-[11px] font-bold accent-text hover:underline"
              >
                {selectedPlayers.length >= players.length ? 'Solo' : 'All'}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {players.map((p) => {
              const active = selectedPlayers.some((sp) => sp.id === p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleTogglePlayer(p.id)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 min-h-[34px] transition-colors ${
                    active
                      ? 'bg-white/[0.1] text-white border-white/25'
                      : 'surface-inset text-zinc-500 border-transparent hover:text-zinc-300'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 transition-opacity"
                    style={{ backgroundColor: p.color, opacity: active ? 1 : 0.35 }}
                  />
                  <span className="truncate max-w-[110px]">{p.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* All 9 Game Modes Selector */}
        <div className="space-y-2 pt-2.5 hairline-t">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-zinc-400">Game Mode</span>
            <span className="text-[10px] text-zinc-500 font-mono-stat">
              {modeMatchCounts[modeId] || 0} played
            </span>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {MODE_DEFS.map((m) => {
              const active = m.id === modeId;
              const count = modeMatchCounts[m.id] || 0;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModeChange(m.id)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 min-h-[34px] transition-colors inline-flex items-center gap-1.5 ${
                    active
                      ? 'accent-btn border-transparent'
                      : count > 0
                        ? 'surface-inset text-zinc-300 border-white/[0.08] hover:text-white'
                        : 'surface-inset text-zinc-600 border-transparent hover:text-zinc-400'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Variant Filter (X01 / Shanghai / Bermuda when multiple variants exist) */}
        {variantOptions.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {variantOptions.map((v) => {
              const active = effectiveVariant === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setVariantFilter(v.id);
                    setActiveSlot(null);
                  }}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-bold min-h-[30px] transition-colors ${
                    active
                      ? 'accent-soft accent-text border-current/45'
                      : 'bg-white/[0.03] text-zinc-400 border-white/[0.08] hover:text-zinc-200'
                  }`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Mode-Specific Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-2.5 hairline-t">
          {modeDef.metrics.map((m) => {
            const active = m.id === metricDef.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMetricId(m.id);
                  setActiveSlot(null);
                }}
                className={`py-2 px-2.5 rounded-lg border text-xs font-bold min-h-[38px] text-left transition-colors flex items-center justify-between gap-1 ${
                  active
                    ? 'accent-soft accent-text border-current/50'
                    : 'surface-inset text-zinc-400 border-transparent hover:text-zinc-200'
                }`}
              >
                <span className="truncate">{m.shortLabel}</span>
                <span className="text-[10px] opacity-60 shrink-0">
                  {m.higherBetter ? '↑' : '↓'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chart Card */}
      {activeSeries.length === 0 ? (
        <div className="surface-card rounded-2xl p-8 text-center space-y-1.5">
          <div className="text-sm font-bold text-zinc-200">No {modeDef.label} trend data yet</div>
          <p className="text-xs text-zinc-500">
            Play {modeDef.label} matches with{' '}
            {selectedPlayers.map((p) => p.name).join(', ')} to track {metricDef.label}.
          </p>
        </div>
      ) : (
        <motion.div
          key={`${modeId}_${effectiveVariant}_${metricDef.id}_${range}_${xAlign}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="surface-card rounded-2xl p-4 space-y-3"
        >
          {/* Header: Active Readout + Range / Align */}
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-zinc-400">
                {modeDef.label} · {metricDef.label}
                {effectiveVariant !== 'all'
                  ? ` · ${variantOptions.find((v) => v.id === effectiveVariant)?.label || effectiveVariant}`
                  : ''}
              </div>
              {inspected && inspected.entries.length === 1 && !isComparing ? (
                <>
                  <div className="font-display text-3xl font-black text-white tabular-nums leading-none mt-0.5">
                    {inspected.entries[0].pt.fmt}
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-1 truncate max-w-[200px]">
                    {inspected.heading}
                  </div>
                </>
              ) : (
                <div className="text-[11px] text-zinc-300 font-mono-stat mt-1">
                  {inspected?.heading || 'Tap a point to inspect'}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isComparing && (
                <div className="flex surface-inset p-0.5 rounded-lg">
                  {(['match', 'date'] as XAlignMode[]).map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => {
                        setXAlign(a);
                        setActiveSlot(null);
                      }}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold min-h-[28px] transition-colors ${
                        xAlign === a ? 'bg-white/[0.14] text-white' : 'text-zinc-500'
                      }`}
                    >
                      {a === 'match' ? 'By #' : 'Date'}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex surface-inset p-0.5 rounded-lg">
                {([10, 25, 'all'] as TrendRange[]).map((r) => (
                  <button
                    key={String(r)}
                    type="button"
                    onClick={() => {
                      setRange(r);
                      setActiveSlot(null);
                    }}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold min-h-[28px] transition-colors ${
                      range === r ? 'accent-btn' : 'text-zinc-400'
                    }`}
                  >
                    {r === 'all' ? 'All' : r}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Multi-Player Live Inspected Values Strip */}
          {isComparing && inspected && inspected.entries.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {inspected.entries.map((e) => (
                <div
                  key={e.player.id}
                  className="surface-inset rounded-lg px-2 py-1 inline-flex items-center gap-1.5 text-[11px] font-mono-stat"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: e.player.color }}
                  />
                  <span className="text-zinc-300 font-semibold truncate max-w-[85px]">
                    {e.player.name}
                  </span>
                  <span className="text-white font-bold tabular-nums">{e.pt.fmt}</span>
                </div>
              ))}
            </div>
          )}

          {/* SVG Chart */}
          <svg
            viewBox={`0 0 ${chart.W} ${chart.H}`}
            className="w-full h-44 overflow-visible touch-manipulation"
            role="img"
            aria-label={`${modeDef.label} ${metricDef.label} trend chart`}
          >
            {activeSeries.length === 1 && (
              <defs>
                <linearGradient id={`trendGrad_${modeId}_${metricDef.id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={activeSeries[0].player.color || '#10b981'}
                    stopOpacity="0.3"
                  />
                  <stop
                    offset="100%"
                    stopColor={activeSeries[0].player.color || '#10b981'}
                    stopOpacity="0"
                  />
                </linearGradient>
              </defs>
            )}

            {/* Y Grid Lines */}
            {[0, 0.5, 1].map((t) => {
              const y = chart.H - chart.padY - t * chart.plotH;
              const val = chart.min + t * (chart.max - chart.min);
              return (
                <g key={t}>
                  <line
                    x1={chart.padX}
                    y1={y}
                    x2={chart.W - chart.padX}
                    y2={y}
                    stroke="rgba(255,255,255,0.08)"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={chart.padX - 6}
                    y={y + 3}
                    textAnchor="end"
                    fontSize="9"
                    fill="#71717a"
                    fontFamily="ui-monospace, monospace"
                  >
                    {metricDef.decimals === 2
                      ? val.toFixed(1)
                      : metricDef.decimals === 1
                        ? val.toFixed(1)
                        : Math.round(val)}
                  </text>
                </g>
              );
            })}

            {/* Zero baseline for metrics that can go negative (e.g. Bob's 27) */}
            {chart.zeroY !== null && (
              <line
                x1={chart.padX}
                y1={chart.zeroY}
                x2={chart.W - chart.padX}
                y2={chart.zeroY}
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1"
              />
            )}

            {/* Active Crosshair */}
            {inspected?.crosshairX !== null && inspected?.crosshairX !== undefined && (
              <line
                x1={inspected.crosshairX}
                y1={chart.padY - 4}
                x2={inspected.crosshairX}
                y2={chart.H - chart.padY}
                stroke="rgba(255,255,255,0.25)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
            )}

            {/* Series Area + Lines */}
            {chart.lines.map((l) => (
              <g key={l.series.player.id}>
                {l.areaPath && (
                  <path d={l.areaPath} fill={`url(#trendGrad_${modeId}_${metricDef.id})`} />
                )}
                {l.linePath && (
                  <path
                    d={l.linePath}
                    fill="none"
                    stroke={l.series.player.color}
                    strokeWidth={activeSeries.length > 1 ? 2.2 : 2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    strokeOpacity={0.95}
                  />
                )}
              </g>
            ))}

            {/* Points */}
            {chart.lines.map((l) =>
              l.coords.map((c, idx) => {
                const isSelected = chart.useDateAxis
                  ? inspected?.entries.some(
                      (e) =>
                        e.player.id === l.series.player.id &&
                        e.pt.timestamp === c.pt.timestamp
                    )
                  : activeSlot === idx ||
                    (activeSlot === null && idx === maxLen - 1);
                return (
                  <g
                    key={`${l.series.player.id}_${idx}`}
                    onClick={() => {
                      if (chart.useDateAxis) {
                        const tsIdx = chart.uniqueTimestamps.indexOf(c.pt.timestamp);
                        setActiveSlot(tsIdx >= 0 ? tsIdx : null);
                      } else {
                        setActiveSlot(idx);
                      }
                    }}
                    className="cursor-pointer"
                  >
                    <circle cx={c.x} cy={c.y} r="10" fill="transparent" />
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={isSelected ? 4.8 : activeSeries.length > 1 ? 2.6 : 3}
                      fill={isSelected ? '#ffffff' : l.series.player.color}
                      stroke={l.series.player.color}
                      strokeWidth="2"
                    />
                  </g>
                );
              })
            )}

            {/* Vertical Tap Strips for easy mobile scrubbing in By # mode */}
            {!chart.useDateAxis &&
              maxLen > 1 &&
              Array.from({ length: maxLen }).map((_, i) => {
                const stripW = chart.plotW / Math.max(1, maxLen - 1);
                const x = chart.padX + i * stripW - stripW / 2;
                return (
                  <rect
                    key={`strip_${i}`}
                    x={Math.max(chart.padX - 8, x)}
                    y={0}
                    width={stripW}
                    height={chart.H}
                    fill="transparent"
                    className="cursor-pointer"
                    onClick={() => setActiveSlot(i)}
                  />
                );
              })}
          </svg>

          <div className="flex justify-between text-[10px] text-zinc-500 font-mono-stat pt-1 hairline-t">
            <span>{xAxisStartLabel}</span>
            <span>
              {activeSeries.length === 1
                ? `${activeSeries[0].points.length} ${activeSeries[0].points.length === 1 ? 'match' : 'matches'}`
                : `${activeSeries.length} players`}
            </span>
            <span>{xAxisEndLabel}</span>
          </div>

          {/* Per-Player Summary Legend Cards */}
          <div className="space-y-1.5 pt-2 hairline-t">
            {seriesList.map((s) => {
              const hasData = s.points.length > 0;
              const isLeader = leaderPlayerId === s.player.id;
              const isFlat = s.delta !== null && Math.abs(s.delta) < (metricDef.decimals === 2 ? 0.03 : 0.1);
              const isImproving =
                s.delta !== null && !isFlat
                  ? metricDef.higherBetter
                    ? s.delta > 0
                    : s.delta < 0
                  : false;

              return (
                <div
                  key={s.player.id}
                  className={`rounded-xl px-3 py-2 flex items-center justify-between gap-2 ${
                    hasData ? 'surface-inset' : 'bg-white/[0.02] opacity-55'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-6 rounded-sm shrink-0"
                      style={{ backgroundColor: s.player.color }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white truncate">
                          {s.player.name}
                        </span>
                        {isLeader && (
                          <span className="text-[9px] font-bold uppercase tracking-wider text-amber-300 shrink-0">
                            Lead
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-zinc-500 font-mono-stat">
                        {hasData
                          ? `${s.points.length}g · Best ${s.best !== null ? formatMetricVal(s.best, metricDef) : '—'}`
                          : `No ${modeDef.label} data`}
                      </div>
                    </div>
                  </div>

                  {hasData && (
                    <div className="flex items-center gap-3 shrink-0 font-mono-stat">
                      <div className="text-right">
                        <div className="text-[9px] uppercase text-zinc-500 leading-none">Avg</div>
                        <div className="text-sm font-bold text-white tabular-nums mt-0.5 leading-none">
                          {s.avg !== null ? formatMetricVal(s.avg, metricDef) : '—'}
                        </div>
                      </div>
                      {s.delta !== null && (
                        <div
                          className={`inline-flex items-center gap-0.5 text-[11px] font-bold min-w-[46px] justify-end ${
                            isFlat
                              ? 'text-zinc-500'
                              : isImproving
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                          }`}
                        >
                          {isFlat ? null : isImproving ? (
                            <TrendingUp className="w-3 h-3 shrink-0" />
                          ) : (
                            <TrendingDown className="w-3 h-3 shrink-0" />
                          )}
                          <span>{formatDeltaVal(s.delta, metricDef)}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </motion.div>
      )}
    </div>
  );
};
