import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Award, CalendarCheck, ChevronRight, Target, Timer, TrendingDown, TrendingUp } from 'lucide-react';
import {
  buildPracticeHeatmap,
  DAILY_PRACTICE_CHECKOUT_MAX_SCORE,
  getDailyCombineTier,
  getDailyPracticeStatus,
  getDaysSinceLastBenchmark,
  getPlayerColorPalette,
  isLinkedDailyDoublesClockSession,
  matchScoringDrillPresetByTitle,
  type PracticeKind,
  type PracticeSessionRecord,
  SCORING_DRILL_PRESETS,
  type ScoringDrillId,
} from '../practice';
import type { PlayerProfile } from '../types';
import { DartboardHeatmap } from './DartboardHeatmap';
import { PracticeDetailModal } from './PracticeDetailModal';

interface PracticeStatsPanelProps {
  players: PlayerProfile[];
  practiceSessions: PracticeSessionRecord[];
  focusRequest?: { token: number; mode: PracticeKind; playerId?: string } | null;
}

type RangeKey = 10 | 25 | 'all';
type ScoringFilter = 'all' | ScoringDrillId;
type DoublesVariant = 'all' | 'std' | 'bull';
type CheckoutFilter = 'all' | '121' | 'catch40';
type MetricKey =
  | 'dp_scoring_3da'
  | 'dp_doubles_darts'
  | 'dp_checkout_pts'
  | 'daily_total'
  | 'daily_shanghai'
  | 'daily_doubles'
  | 'dc_darts'
  | 'dc_first'
  | 'co_pct'
  | 'co_streak'
  | 'co_peak'
  | 'co_c40'
  | 'sc_3da'
  | 'sc_acc';

interface PointItem {
  session: PracticeSessionRecord;
  date: string;
  label: string;
  value: number;
  fmt: string;
}

const MODE_OPTIONS: Array<{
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

export const PracticeStatsPanel: React.FC<PracticeStatsPanelProps> = ({
  players,
  practiceSessions,
  focusRequest = null,
}) => {
  const [playerId, setPlayerId] = useState<string>(players[0]?.id || 'all');
  const [mode, setMode] = useState<PracticeKind>('daily_practice');
  const [range, setRange] = useState<RangeKey>(10);
  const [doublesVariant, setDoublesVariant] = useState<DoublesVariant>('all');
  const [checkoutFilter, setCheckoutFilter] = useState<CheckoutFilter>('all');
  const [scoringFilter, setScoringFilter] = useState<ScoringFilter>('all');
  const [metric, setMetric] = useState<MetricKey>('dp_scoring_3da');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [openedSession, setOpenedSession] = useState<PracticeSessionRecord | null>(null);

  useEffect(() => {
    if (!focusRequest || focusRequest.token <= 0) return;
    setMode(focusRequest.mode);
    if (focusRequest.playerId) setPlayerId(focusRequest.playerId);
    if (focusRequest.mode === 'daily_practice') setMetric('dp_scoring_3da');
    else if (focusRequest.mode === 'daily_combine') setMetric('daily_total');
    else if (focusRequest.mode === 'doubles_clock') setMetric('dc_darts');
    else if (focusRequest.mode === 'checkout') setMetric('co_pct');
    else setMetric('sc_3da');
    setActiveIdx(null);
  }, [focusRequest]);

  const playerOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color: string }>();
    players.forEach((p) => map.set(p.id, { id: p.id, name: p.name, color: p.color }));
    practiceSessions.forEach((s) => {
      if (!map.has(s.playerId)) {
        map.set(s.playerId, { id: s.playerId, name: s.playerName, color: s.playerColor });
      }
    });
    return Array.from(map.values());
  }, [players, practiceSessions]);

  const activePlayer = playerId === 'all' ? null : playerOptions.find((p) => p.id === playerId) || playerOptions[0] || null;
  const effectivePlayerId = activePlayer ? activePlayer.id : 'all';
  const pal = getPlayerColorPalette(activePlayer?.color);
  const accentHex = activePlayer?.color || '#10b981';

  const selectMode = (next: PracticeKind) => {
    setMode(next);
    setActiveIdx(null);
    if (next === 'daily_practice') setMetric('dp_scoring_3da');
    else if (next === 'daily_combine') setMetric('daily_total');
    else if (next === 'doubles_clock') setMetric('dc_darts');
    else if (next === 'checkout') {
      setMetric(
        checkoutFilter === '121'
          ? 'co_peak'
          : checkoutFilter === 'catch40'
            ? 'co_c40'
            : 'co_pct'
      );
    } else setMetric('sc_3da');
  };

  // All matching sessions in chronological order (oldest -> newest)
  const matchingSessions = useMemo(() => {
    const chrono = [...practiceSessions].sort((a, b) => a.timestamp - b.timestamp);
    return chrono.filter((s) => {
      if (effectivePlayerId !== 'all' && s.playerId !== effectivePlayerId) return false;
      if (mode === 'doubles_clock') {
        const isStandaloneDc =
          s.kind === 'doubles_clock' &&
          !(
            isLinkedDailyDoublesClockSession(s) &&
            practiceSessions.some(
              (other) =>
                other.kind === 'daily_practice' &&
                other.playerId === s.playerId &&
                Math.abs(other.timestamp - s.timestamp) < 10_000
            )
          );
        const isDailyWithDc =
          s.kind === 'daily_practice' &&
          typeof s.details?.stage2Darts === 'number' &&
          s.details.stage2Darts > 0;
        if (!isStandaloneDc && !isDailyWithDc) return false;
        if (doublesVariant !== 'all') {
          const incBull = Boolean(s.details?.includeBull);
          if (doublesVariant === 'bull' && !incBull) return false;
          if (doublesVariant === 'std' && incBull) return false;
        }
        return true;
      }
      if (s.kind !== mode) return false;
      if (mode === 'checkout' && checkoutFilter !== 'all') {
        const is121Run = s.details?.drillMode === '121' || typeof s.details?.peakTarget === 'number';
        const isC40Run = s.details?.drillMode === 'catch40' || typeof s.details?.catch40Score === 'number';
        if (checkoutFilter === '121' && !is121Run) return false;
        if (checkoutFilter === 'catch40' && !isC40Run) return false;
      }
      if (mode === 'scoring' && scoringFilter !== 'all') {
        const matched = matchScoringDrillPresetByTitle(s.title);
        if (!matched || matched.id !== scoringFilter) return false;
      }
      return true;
    });
  }, [practiceSessions, effectivePlayerId, mode, doublesVariant, checkoutFilter, scoringFilter]);

  const scopedSessions = useMemo(
    () => (range === 'all' ? matchingSessions : matchingSessions.slice(-range)),
    [matchingSessions, range]
  );

  // Metric metadata
  const metricOptions = useMemo<Array<{ id: MetricKey; label: string; higherBetter: boolean; unit: string }>>(() => {
    if (mode === 'daily_practice') {
      return [
        { id: 'dp_scoring_3da', label: 'Power 3DA', higherBetter: true, unit: '' },
        { id: 'dp_doubles_darts', label: 'Doubles Darts', higherBetter: false, unit: 'd' },
        { id: 'dp_checkout_pts', label: 'Checkout Pts', higherBetter: true, unit: '' },
      ];
    }
    if (mode === 'daily_combine') {
      return [
        { id: 'daily_total', label: 'Total Score', higherBetter: true, unit: '' },
        { id: 'daily_shanghai', label: 'Shanghai Pts', higherBetter: true, unit: '' },
        { id: 'daily_doubles', label: 'Doubles Hit', higherBetter: true, unit: '' },
      ];
    }
    if (mode === 'doubles_clock') {
      return [
        { id: 'dc_darts', label: 'Total Darts', higherBetter: false, unit: 'd' },
        { id: 'dc_first', label: '1-Dart Hits', higherBetter: true, unit: '' },
      ];
    }
    if (mode === 'checkout') {
      if (checkoutFilter === '121') {
        return [
          { id: 'co_peak', label: 'Peak Target', higherBetter: true, unit: '' },
          { id: 'co_pct', label: 'Checkout %', higherBetter: true, unit: '%' },
        ];
      }
      if (checkoutFilter === 'catch40') {
        return [
          { id: 'co_c40', label: 'Catch 40 Pts', higherBetter: true, unit: '' },
          { id: 'co_pct', label: 'Clear %', higherBetter: true, unit: '%' },
        ];
      }
      return [
        { id: 'co_pct', label: 'Checkout %', higherBetter: true, unit: '%' },
        { id: 'co_streak', label: 'Best Streak', higherBetter: true, unit: '' },
      ];
    }
    return [
      { id: 'sc_3da', label: '3-Dart Avg', higherBetter: true, unit: '' },
      { id: 'sc_acc', label: 'Accuracy %', higherBetter: true, unit: '%' },
    ];
  }, [mode, checkoutFilter]);

  const metricMeta = metricOptions.find((m) => m.id === metric) || metricOptions[0];

  const points = useMemo<PointItem[]>(() => {
    const out: PointItem[] = [];
    for (const s of scopedSessions) {
      const d = s.details;
      if (!d) continue;
      const dateShort = s.date.split(',')[0] || s.date;
      if (metricMeta.id === 'dp_scoring_3da' && typeof d.stage1Avg3 === 'number') {
        out.push({
          session: s,
          date: dateShort,
          label: `${d.stage1Target ?? 20}s · ${d.stage1Points ?? 0} pts (${d.stage1TreblePct ?? 0}% T) · ${s.playerName}`,
          value: Number(d.stage1Avg3.toFixed(1)),
          fmt: d.stage1Avg3.toFixed(1),
        });
      } else if (metricMeta.id === 'dp_doubles_darts' && typeof d.stage2Darts === 'number' && d.stage2Darts > 0) {
        out.push({
          session: s,
          date: dateShort,
          label: `${d.includeBull ? 'D1–D20 + Bull' : 'D1–D20'} · ${d.stage2FirstHits ?? 0} 1-dart · ${s.playerName}`,
          value: d.stage2Darts,
          fmt: `${d.stage2Darts}d`,
        });
      } else if (metricMeta.id === 'dp_checkout_pts' && typeof d.stage3Score === 'number') {
        out.push({
          session: s,
          date: dateShort,
          label: `${d.stage3Cleared ?? 0}/10 cleared (${d.stage3Mode === 'random' ? '41–100' : 'Std'}) · ${s.playerName}`,
          value: d.stage3Score,
          fmt: `${d.stage3Score}/${DAILY_PRACTICE_CHECKOUT_MAX_SCORE}`,
        });
      } else if (metricMeta.id === 'daily_total' && typeof d.totalPoints === 'number') {
        const tierId = d.combineTier ?? getDailyCombineTier(d.totalPoints).id;
        out.push({
          session: s,
          date: dateShort,
          label: `${tierId} Tier · ${s.playerName}`,
          value: d.totalPoints,
          fmt: `${d.totalPoints}`,
        });
      } else if (metricMeta.id === 'daily_shanghai') {
        const shSum = (d.shanghai1Score ?? 0) + (d.shanghai2Score ?? 0);
        out.push({
          session: s,
          date: dateShort,
          label: `S1 ${d.shanghai1Score ?? 0} + S2 ${d.shanghai2Score ?? 0} · ${s.playerName}`,
          value: shSum,
          fmt: `${shSum}`,
        });
      } else if (metricMeta.id === 'daily_doubles' && typeof d.doublesHit === 'number') {
        out.push({
          session: s,
          date: dateShort,
          label: `${d.doublesHit}/21 doubles${d.bullHit ? ' + Bull' : ''} · ${s.playerName}`,
          value: d.doublesHit,
          fmt: `${d.doublesHit}/21`,
        });
      } else if (metricMeta.id === 'dc_darts') {
        const dcDarts = s.kind === 'daily_practice' ? d.stage2Darts : d.dartsThrown;
        if (typeof dcDarts === 'number' && dcDarts > 0) {
          out.push({
            session: s,
            date: dateShort,
            label:
              s.kind === 'daily_practice'
                ? `Daily Doubles (${d.includeBull ? 'D1–D20 + Bull' : 'D1–D20'}) · ${s.playerName}`
                : `${s.title} · ${s.playerName}`,
            value: dcDarts,
            fmt: `${dcDarts}d`,
          });
        }
      } else if (metricMeta.id === 'dc_first') {
        const dcFirst = s.kind === 'daily_practice' ? d.stage2FirstHits : d.firstDartHits;
        if (typeof dcFirst === 'number') {
          out.push({
            session: s,
            date: dateShort,
            label:
              s.kind === 'daily_practice'
                ? `Daily Doubles (${d.includeBull ? 'D1–D20 + Bull' : 'D1–D20'}) · ${s.playerName}`
                : `${s.title} · ${s.playerName}`,
            value: dcFirst,
            fmt: `${dcFirst}`,
          });
        }
      } else if (metricMeta.id === 'co_peak' && typeof d.peakTarget === 'number') {
        out.push({
          session: s,
          date: dateShort,
          label: `${s.title} · ${s.playerName}`,
          value: d.peakTarget,
          fmt: `${d.peakTarget}`,
        });
      } else if (metricMeta.id === 'co_c40' && typeof d.catch40Score === 'number') {
        out.push({
          session: s,
          date: dateShort,
          label: `${s.title} · ${s.playerName}`,
          value: d.catch40Score,
          fmt: `${d.catch40Score}/120`,
        });
      } else if (
        metricMeta.id === 'co_pct' &&
        typeof d.attempts === 'number' &&
        d.attempts > 0 &&
        typeof d.hits === 'number'
      ) {
        const pct = Math.round((d.hits / d.attempts) * 100);
        out.push({
          session: s,
          date: dateShort,
          label: `${d.hits}/${d.attempts} outs · ${s.playerName}`,
          value: pct,
          fmt: `${pct}%`,
        });
      } else if (metricMeta.id === 'co_streak' && typeof d.bestStreak === 'number') {
        out.push({
          session: s,
          date: dateShort,
          label: `${s.title} · ${s.playerName}`,
          value: d.bestStreak,
          fmt: `${d.bestStreak}`,
        });
      } else if (metricMeta.id === 'sc_3da' && typeof d.avg3 === 'number' && d.avg3 > 0) {
        out.push({
          session: s,
          date: dateShort,
          label: `${s.title} · ${s.playerName}`,
          value: Number(d.avg3.toFixed(1)),
          fmt: d.avg3.toFixed(1),
        });
      } else if (metricMeta.id === 'sc_acc' && typeof d.accuracyPct === 'number') {
        out.push({
          session: s,
          date: dateShort,
          label: `${s.title} · ${s.playerName}`,
          value: d.accuracyPct,
          fmt: `${d.accuracyPct}%`,
        });
      }
    }
    return out;
  }, [scopedSessions, metricMeta.id]);

  // Mode-specific lifetime/filtered stats
  const modeStats = useMemo(() => {
    let totalDarts = 0;
    let bestDcStd: number | null = null;
    let bestDcBull: number | null = null;
    let firstHitsSum = 0;
    let firstHitsCount = 0;
    let coHits = 0;
    let coAtt = 0;
    let coHighOut = 0;
    let coBestStreak = 0;
    let coBusts = 0;
    let scPts = 0;
    let scDarts = 0;
    let scBest3da = 0;
    let scBestAcc: number | null = null;
    let scAccSum = 0;
    let scAccCount = 0;
    let sc180 = 0;
    let sc140 = 0;
    let sc100 = 0;
    let scHighTurn = 0;
    let dailyBest = 0;
    let dailySum = 0;
    let dailyCount = 0;
    let dailyDblSum = 0;
    let dpBest3da = 0;
    let dpBestDc: number | null = null;
    let dpBestCo = -1;
    let dpCount = 0;

    for (const s of matchingSessions) {
      const d = s.details;
      if (!d) continue;
      totalDarts +=
        mode === 'doubles_clock' && s.kind === 'daily_practice'
          ? d.stage2Darts || 0
          : d.dartsThrown || 0;
      if (mode === 'daily_practice') {
        dpCount += 1;
        if (typeof d.stage1Avg3 === 'number') dpBest3da = Math.max(dpBest3da, d.stage1Avg3);
        if (typeof d.stage2Darts === 'number' && d.stage2Darts > 0) {
          if (dpBestDc === null || d.stage2Darts < dpBestDc) dpBestDc = d.stage2Darts;
        }
        if (typeof d.stage3Score === 'number') dpBestCo = Math.max(dpBestCo, d.stage3Score);
      } else if (mode === 'daily_combine') {
        if (typeof d.totalPoints === 'number') {
          dailySum += d.totalPoints;
          dailyCount += 1;
          dailyBest = Math.max(dailyBest, d.totalPoints);
        }
        if (typeof d.doublesHit === 'number') {
          dailyDblSum += d.doublesHit;
        }
      } else if (mode === 'doubles_clock') {
        const dcDarts = s.kind === 'daily_practice' ? d.stage2Darts : d.dartsThrown;
        const dcFirst = s.kind === 'daily_practice' ? d.stage2FirstHits : d.firstDartHits;
        if (typeof dcDarts === 'number' && dcDarts > 0) {
          if (d.includeBull) {
            if (bestDcBull === null || dcDarts < bestDcBull) bestDcBull = dcDarts;
          } else if (bestDcStd === null || dcDarts < bestDcStd) {
            bestDcStd = dcDarts;
          }
        }
        if (typeof dcFirst === 'number') {
          firstHitsSum += dcFirst;
          firstHitsCount += 1;
        }
      } else if (mode === 'checkout') {
        coHits += d.hits || 0;
        coAtt += d.attempts || 0;
        coHighOut = Math.max(coHighOut, d.highestOut || 0);
        coBestStreak = Math.max(coBestStreak, d.bestStreak || 0);
        coBusts += d.busts || 0;
      } else {
        scPts += d.totalPoints || 0;
        scDarts += d.dartsThrown || 0;
        if (typeof d.avg3 === 'number') scBest3da = Math.max(scBest3da, d.avg3);
        if (typeof d.accuracyPct === 'number') {
          scAccSum += d.accuracyPct;
          scAccCount += 1;
          if (scBestAcc === null || d.accuracyPct > scBestAcc) scBestAcc = d.accuracyPct;
        }
        sc180 += d.c180 || 0;
        sc140 += d.c140 || 0;
        sc100 += d.c100 || 0;
        scHighTurn = Math.max(scHighTurn, d.highTurn || 0);
      }
    }

    const daysSinceBench =
      effectivePlayerId !== 'all'
        ? getDaysSinceLastBenchmark(practiceSessions, effectivePlayerId)
        : null;

    return {
      sessions: matchingSessions.length,
      totalDarts,
      bestDcStd: bestDcStd !== null ? `${bestDcStd}d` : '—',
      bestDcBull: bestDcBull !== null ? `${bestDcBull}d` : '—',
      avgFirstHits: firstHitsCount > 0 ? (firstHitsSum / firstHitsCount).toFixed(1) : '—',
      coOutsText: `${coHits}/${coAtt}`,
      coPct: coAtt > 0 ? `${Math.round((coHits / coAtt) * 100)}%` : '—',
      coHighOut: coHighOut > 0 ? `${coHighOut}` : '—',
      coBestStreak: coBestStreak > 0 ? `${coBestStreak}` : '—',
      coBusts: `${coBusts}`,
      scAvg3: scDarts > 0 ? ((scPts / scDarts) * 3).toFixed(1) : '—',
      scBest3da: scBest3da > 0 ? scBest3da.toFixed(1) : '—',
      scAvgAcc: scAccCount > 0 ? `${Math.round(scAccSum / scAccCount)}%` : '—',
      scBestAcc: scBestAcc !== null ? `${scBestAcc}%` : '—',
      scTons: `${sc100 + sc140 + sc180}`,
      sc180: `${sc180}`,
      scHighTurn: scHighTurn > 0 ? `${scHighTurn}` : '—',
      dailyBest,
      dailyBestLabel: dailyCount > 0 ? `${dailyBest}` : '—',
      dailyTierMeta: dailyCount > 0 ? getDailyCombineTier(dailyBest) : null,
      dailyTierLabel: dailyCount > 0 ? getDailyCombineTier(dailyBest).id : '—',
      dailyAvgLabel: dailyCount > 0 ? `${Math.round(dailySum / dailyCount)}` : '—',
      dailyAvgDbl: dailyCount > 0 ? `${(dailyDblSum / dailyCount).toFixed(1)}/21` : '—',
      daysSinceBenchLabel:
        daysSinceBench === null ? '—' : daysSinceBench === 0 ? 'Today' : `${daysSinceBench}d ago`,
      dpBest3daLabel: dpCount > 0 && dpBest3da > 0 ? dpBest3da.toFixed(1) : '—',
      dpBestDcLabel: dpBestDc !== null ? `${dpBestDc}d` : '—',
      dpBestCoLabel: dpBestCo >= 0 ? `${dpBestCo}/${DAILY_PRACTICE_CHECKOUT_MAX_SCORE}` : '—',
      dpStreak:
        effectivePlayerId !== 'all'
          ? getDailyPracticeStatus(practiceSessions, effectivePlayerId).streakDays
          : 0,
    };
  }, [matchingSessions, mode, effectivePlayerId, practiceSessions]);

  const summary = useMemo(() => {
    if (points.length === 0) return null;
    const vals = points.map((p) => p.value);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const best = metricMeta.higherBetter ? Math.max(...vals) : Math.min(...vals);
    let delta: number | null = null;
    if (points.length >= 2) {
      const mid = Math.max(1, Math.floor(points.length / 2));
      const earlyAvg = vals.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
      const lateAvg = vals.slice(mid).reduce((a, b) => a + b, 0) / (vals.length - mid);
      delta = lateAvg - earlyAvg;
    }
    const isDecimal = metricMeta.id === 'sc_3da' || metricMeta.id === 'dp_scoring_3da';
    return {
      avg: `${isDecimal ? avg.toFixed(1) : Math.round(avg)}${metricMeta.unit}`,
      best: `${isDecimal ? best.toFixed(1) : Math.round(best)}${metricMeta.unit}`,
      delta,
    };
  }, [points, metricMeta]);

  const chart = useMemo(() => {
    const W = 340;
    const H = 152;
    const padX = 28;
    const padY = 18;
    if (points.length === 0) {
      return { W, H, padX, padY, coords: [] as Array<{ x: number; y: number }>, linePath: '', areaPath: '', min: 0, max: 100 };
    }
    const vals = points.map((p) => p.value);
    let min = Math.min(...vals);
    let max = Math.max(...vals);
    if (min === max) {
      min = Math.max(0, min - 5);
      max = max + 5;
    } else {
      const pad = (max - min) * 0.14;
      min = Math.max(0, min - pad);
      max = max + pad;
    }
    const spanX = W - padX * 2;
    const spanY = H - padY * 2;
    const coords = points.map((pt, idx) => {
      const x = points.length === 1 ? W / 2 : padX + (idx / (points.length - 1)) * spanX;
      const y = H - padY - ((pt.value - min) / Math.max(0.001, max - min)) * spanY;
      return { x, y };
    });
    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
    const baseLineY = H - padY;
    const areaPath =
      coords.length > 1
        ? `${linePath} L ${coords[coords.length - 1].x} ${baseLineY} L ${coords[0].x} ${baseLineY} Z`
        : '';
    return { W, H, padX, padY, coords, linePath, areaPath, min, max };
  }, [points]);

  const practiceHitMap = useMemo(
    () => buildPracticeHeatmap(matchingSessions, effectivePlayerId, mode),
    [matchingSessions, effectivePlayerId, mode]
  );

  const activePoint =
    activeIdx !== null && points[activeIdx] ? points[activeIdx] : points[points.length - 1] ?? null;

  const isImproving =
    summary?.delta !== null &&
    summary?.delta !== undefined &&
    Math.abs(summary.delta) >= 0.05 &&
    (metricMeta.higherBetter ? summary.delta > 0 : summary.delta < 0);

  return (
    <div className="space-y-4">
      {/* Player & Mode Controls */}
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                setPlayerId('all');
                setActiveIdx(null);
              }}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold min-h-[34px] transition-colors ${
                effectivePlayerId === 'all'
                  ? 'accent-soft text-white border-current/40'
                  : 'surface-inset text-zinc-400'
              }`}
            >
              All
            </button>
            {playerOptions.map((p) => {
              const active = effectivePlayerId === p.id;
              const pPal = getPlayerColorPalette(p.color);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPlayerId(p.id);
                    setActiveIdx(null);
                  }}
                  style={
                    active
                      ? { backgroundColor: pPal.soft, borderColor: pPal.border, color: pPal.text }
                      : undefined
                  }
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold min-h-[34px] inline-flex items-center gap-1.5 transition-colors ${
                    active ? '' : 'surface-inset text-zinc-400'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                  {p.name}
                </button>
              );
            })}
          </div>
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#0d0d10] border border-white/[0.1] shrink-0">
            {([10, 25, 'all'] as const).map((r) => (
              <button
                key={String(r)}
                type="button"
                onClick={() => {
                  setRange(r);
                  setActiveIdx(null);
                }}
                className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors ${
                  range === r ? 'accent-soft accent-text' : 'text-zinc-400'
                }`}
              >
                {r === 'all' ? 'All' : r}
              </button>
            ))}
          </div>
        </div>

        {/* Practice Mode Switcher */}
        <div className="grid grid-cols-5 gap-1 surface-inset p-1 rounded-xl">
          {MODE_OPTIONS.map(({ id, label, Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectMode(id)}
                className={`py-2 px-0.5 rounded-lg text-[10px] font-bold min-h-[46px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'accent-btn' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap leading-none">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Sub-filter per practice mode */}
        {mode === 'doubles_clock' && (
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'all', label: 'All Runs' },
                { id: 'std', label: 'D1–D20' },
                { id: 'bull', label: 'D1–D20 + Bull' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setDoublesVariant(opt.id);
                  setActiveIdx(null);
                }}
                className={`py-1.5 rounded-lg border text-[11px] font-bold min-h-[34px] transition-colors ${
                  doublesVariant === opt.id
                    ? 'accent-soft accent-text border-current/40'
                    : 'surface-inset text-zinc-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {mode === 'checkout' && (
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'all', label: 'All Checkouts', nextMetric: 'co_pct' as MetricKey },
                { id: '121', label: '121 Ladder', nextMetric: 'co_peak' as MetricKey },
                { id: 'catch40', label: 'Catch 40', nextMetric: 'co_c40' as MetricKey },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setCheckoutFilter(opt.id);
                  setMetric(opt.nextMetric);
                  setActiveIdx(null);
                }}
                className={`py-1.5 rounded-lg border text-[11px] font-bold min-h-[34px] transition-colors ${
                  checkoutFilter === opt.id
                    ? 'accent-soft accent-text border-current/40'
                    : 'surface-inset text-zinc-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {mode === 'scoring' && (
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => {
                setScoringFilter('all');
                setActiveIdx(null);
              }}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 min-h-[34px] transition-colors ${
                scoringFilter === 'all'
                  ? 'accent-soft accent-text border-current/40'
                  : 'surface-inset text-zinc-400'
              }`}
            >
              All Drills
            </button>
            {SCORING_DRILL_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setScoringFilter(preset.id);
                  setActiveIdx(null);
                }}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 min-h-[34px] transition-colors ${
                  scoringFilter === preset.id
                    ? 'accent-soft accent-text border-current/40'
                    : 'surface-inset text-zinc-400'
                }`}
              >
                {preset.shortLabel}
              </button>
            ))}
          </div>
        )}

        {/* Metric Toggle */}
        <div className={`grid gap-1.5 ${metricOptions.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {metricOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setMetric(opt.id);
                setActiveIdx(null);
              }}
              className={`py-2 px-2 rounded-lg border text-xs font-bold min-h-[36px] transition-colors ${
                metricMeta.id === opt.id
                  ? 'accent-soft accent-text border-current/40'
                  : 'surface-inset text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mode KPI Summary Card */}
      <section className="surface-card rounded-2xl p-4 space-y-3" style={activePlayer ? pal.cardStyle : undefined}>
        <div className="flex items-center justify-between gap-2 pb-2 hairline-b">
          <h3 className="font-display text-xl font-extrabold uppercase tracking-tight text-white leading-none">
            {activePlayer ? activePlayer.name : 'All Players'} ·{' '}
            {mode === 'daily_practice'
              ? 'Daily Practice'
              : mode === 'daily_combine'
                ? 'JDC Benchmark Test'
                : mode === 'doubles_clock'
                  ? 'Doubles Clock'
                  : mode === 'checkout'
                    ? 'Checkout Practice'
                    : scoringFilter === 'all'
                      ? 'Scoring Drills'
                      : SCORING_DRILL_PRESETS.find((p) => p.id === scoringFilter)?.shortLabel}
          </h3>
          <span className="font-mono-stat text-[11px] text-zinc-400">
            {modeStats.sessions} run{modeStats.sessions === 1 ? '' : 's'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
          {mode === 'daily_practice' ? (
            <>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Best Power 3DA</div>
                <div className="font-mono-stat text-base font-bold mt-0.5" style={{ color: pal.text }}>
                  {modeStats.dpBest3daLabel}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Best Doubles</div>
                <div className="font-mono-stat text-base font-bold text-sky-300 mt-0.5">
                  {modeStats.dpBestDcLabel}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Best Checkouts</div>
                <div className="font-mono-stat text-base font-bold text-amber-300 mt-0.5">
                  {modeStats.dpBestCoLabel}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Streak</div>
                <div className="font-mono-stat text-base font-bold text-amber-300 mt-0.5">
                  {effectivePlayerId !== 'all' ? `${modeStats.dpStreak}d` : '—'}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Runs</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">
                  {modeStats.sessions}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Total Darts</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">
                  {modeStats.totalDarts}
                </div>
              </div>
            </>
          ) : mode === 'daily_combine' ? (
            <>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Best Score</div>
                <div className="font-mono-stat text-base font-bold mt-0.5" style={{ color: pal.text }}>
                  {modeStats.dailyBestLabel}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Best Tier</div>
                <div className="mt-1 flex items-center gap-1.5">
                  {modeStats.dailyTierMeta ? (
                    <>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/60"
                        style={{ backgroundColor: modeStats.dailyTierMeta.swatchHex }}
                      />
                      <span
                        className="font-mono-stat text-base font-bold leading-none"
                        style={{ color: modeStats.dailyTierMeta.hex }}
                      >
                        {modeStats.dailyTierMeta.id}
                      </span>
                    </>
                  ) : (
                    <span className="font-mono-stat text-base font-bold text-zinc-400">—</span>
                  )}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Avg Score</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">
                  {modeStats.dailyAvgLabel}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Avg Doubles</div>
                <div className="font-mono-stat text-base font-bold text-sky-300 mt-0.5">
                  {modeStats.dailyAvgDbl}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Last Test</div>
                <div className="font-mono-stat text-base font-bold text-amber-300 mt-0.5">
                  {effectivePlayerId !== 'all' ? modeStats.daysSinceBenchLabel : '—'}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Total Darts</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">
                  {modeStats.totalDarts}
                </div>
              </div>
            </>
          ) : mode === 'doubles_clock' ? (
            <>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Best D1–D20</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">{modeStats.bestDcStd}</div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Best w/ Bull</div>
                <div className="font-mono-stat text-base font-bold text-amber-300 mt-0.5">{modeStats.bestDcBull}</div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Avg 1-Dart Hits</div>
                <div className="font-mono-stat text-base font-bold mt-0.5" style={{ color: pal.text }}>
                  {modeStats.avgFirstHits}
                </div>
              </div>
            </>
          ) : mode === 'checkout' ? (
            <>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Checkout %</div>
                <div className="font-mono-stat text-base font-bold mt-0.5" style={{ color: pal.text }}>
                  {modeStats.coPct}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Outs Hit</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">{modeStats.coOutsText}</div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">High Out</div>
                <div className="font-mono-stat text-base font-bold text-amber-300 mt-0.5">{modeStats.coHighOut}</div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Best Streak</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">{modeStats.coBestStreak}</div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Total Darts</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">{modeStats.totalDarts}</div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Busts</div>
                <div className="font-mono-stat text-base font-bold text-rose-300 mt-0.5">{modeStats.coBusts}</div>
              </div>
            </>
          ) : (
            <>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Avg 3DA</div>
                <div className="font-mono-stat text-base font-bold mt-0.5" style={{ color: pal.text }}>
                  {modeStats.scAvg3}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Best 3DA</div>
                <div className="font-mono-stat text-base font-bold text-amber-300 mt-0.5">{modeStats.scBest3da}</div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Best Visit</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">{modeStats.scHighTurn}</div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Avg Accuracy</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">{modeStats.scAvgAcc}</div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">Best Accuracy</div>
                <div className="font-mono-stat text-base font-bold text-amber-300 mt-0.5">{modeStats.scBestAcc}</div>
              </div>
              <div className="surface-inset rounded-xl p-2.5">
                <div className="text-[10px] text-zinc-400">100+ / 180</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">
                  {modeStats.scTons} / {modeStats.sc180}
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Progression Chart */}
      {points.length === 0 ? (
        <div className="surface-card rounded-2xl p-8 text-center text-xs text-zinc-400">
          Complete a few sessions in this practice mode to see progression charts.
        </div>
      ) : (
        <motion.div
          key={`${effectivePlayerId}_${mode}_${doublesVariant}_${scoringFilter}_${metricMeta.id}_${range}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="surface-card rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-zinc-400">{metricMeta.label} Progression</div>
              <div
                className="font-display text-3xl font-black tabular-nums leading-none mt-0.5"
                style={{ color: pal.text }}
              >
                {activePoint?.fmt}
              </div>
              <div className="text-[10px] text-zinc-400 mt-1 truncate max-w-[210px]">
                {activePoint?.label}
              </div>
            </div>
            {summary && (
              <div className="text-right space-y-1 shrink-0">
                {summary.delta !== null && (
                  <div
                    className={`inline-flex items-center gap-1 text-xs font-bold font-mono-stat ${
                      isImproving
                        ? 'text-emerald-400'
                        : Math.abs(summary.delta) < 0.05
                          ? 'text-zinc-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {isImproving ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" />
                    )}
                    {summary.delta > 0 ? '+' : ''}
                    {metricMeta.id === 'sc_3da' || metricMeta.id === 'dp_scoring_3da'
                      ? summary.delta.toFixed(1)
                      : Math.round(summary.delta)}
                    {metricMeta.unit}
                  </div>
                )}
                <div className="text-[10px] text-zinc-400 font-mono-stat">
                  Avg <span className="text-zinc-200 font-bold">{summary.avg}</span> · Best{' '}
                  <span className="text-amber-300 font-bold">{summary.best}</span>
                </div>
              </div>
            )}
          </div>

          <svg
            viewBox={`0 0 ${chart.W} ${chart.H}`}
            className="w-full h-40 overflow-visible"
            role="img"
            aria-label={`${metricMeta.label} practice trend chart`}
          >
            <defs>
              <linearGradient id="practiceTrendGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={accentHex} stopOpacity="0.32" />
                <stop offset="100%" stopColor={accentHex} stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, 0.5, 1].map((t) => {
              const y = chart.H - chart.padY - t * (chart.H - chart.padY * 2);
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
                    {Math.round(val)}
                  </text>
                </g>
              );
            })}

            {chart.areaPath && <path d={chart.areaPath} fill="url(#practiceTrendGrad)" />}
            {chart.linePath && (
              <path
                d={chart.linePath}
                fill="none"
                stroke={accentHex}
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {chart.coords.map((c, idx) => {
              const isSelected = activeIdx === idx || (activeIdx === null && idx === chart.coords.length - 1);
              return (
                <g key={idx} onClick={() => setActiveIdx(idx)} className="cursor-pointer">
                  <circle cx={c.x} cy={c.y} r="10" fill="transparent" />
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={isSelected ? 5 : 3}
                    fill={isSelected ? '#ffffff' : accentHex}
                    stroke={accentHex}
                    strokeWidth="2"
                  />
                </g>
              );
            })}
          </svg>

          <div className="flex items-center justify-between text-[10px] text-zinc-500 font-mono-stat pt-1 hairline-t">
            <span>{points[0].date}</span>
            {activePoint ? (
              <button
                type="button"
                onClick={() => setOpenedSession(activePoint.session)}
                className="font-sans font-bold accent-text inline-flex items-center gap-0.5"
              >
                Open Session
                <ChevronRight className="w-3 h-3" />
              </button>
            ) : (
              <span>{points.length} sessions</span>
            )}
            <span>{points[points.length - 1].date}</span>
          </div>
        </motion.div>
      )}

      {/* Heatmap for Daily Combine, Checkout & Scoring drills */}
      {mode !== 'doubles_clock' && practiceHitMap.totalDarts > 0 && (
        <DartboardHeatmap
          hitMap={practiceHitMap}
          title={`${activePlayer ? activePlayer.name : 'All Players'} · ${
            mode === 'daily_practice'
              ? 'Daily Practice'
              : mode === 'daily_combine'
                ? 'JDC Benchmark'
                : mode === 'checkout'
                  ? 'Checkout'
                  : 'Scoring'
          } Heatmap`}
          compact
        />
      )}

      <PracticeDetailModal
        session={openedSession}
        players={players}
        onClose={() => setOpenedSession(null)}
      />
    </div>
  );
};
