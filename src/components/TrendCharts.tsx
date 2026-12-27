import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { formatGolfRel } from '../engine';
import type { MatchHistoryItem, PlayerProfile } from '../types';

interface TrendChartsProps {
  players: PlayerProfile[];
  history: MatchHistoryItem[];
}

type TrendMetricKey = 'x01_avg' | 'x01_co' | 'cricket_mpr' | 'golf_score';
type TrendRange = 10 | 25 | 'all';

interface TrendPoint {
  date: string;
  label: string;
  value: number;
  fmt: string;
}

const METRICS: Array<{
  id: TrendMetricKey;
  label: string;
  higherBetter: boolean;
  unit: string;
}> = [
  { id: 'x01_avg', label: 'X01 3-Dart Avg', higherBetter: true, unit: '' },
  { id: 'x01_co', label: 'X01 Checkout %', higherBetter: true, unit: '%' },
  { id: 'cricket_mpr', label: 'Cricket MPR', higherBetter: true, unit: '' },
  { id: 'golf_score', label: 'Golf 18H Score', higherBetter: false, unit: '' },
];

export const TrendCharts: React.FC<TrendChartsProps> = ({ players, history }) => {
  const [playerId, setPlayerId] = useState<string>(players[0]?.id || '');
  const [metric, setMetric] = useState<TrendMetricKey>('x01_avg');
  const [range, setRange] = useState<TrendRange>(10);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const selectedPlayer = players.find((p) => p.id === playerId) || players[0];
  const metricMeta = METRICS.find((m) => m.id === metric) || METRICS[0];

  const points = useMemo<TrendPoint[]>(() => {
    if (!selectedPlayer) return [];
    const chronological = [...history].reverse();
    const out: TrendPoint[] = [];

    for (const h of chronological) {
      if (!Array.isArray(h.participantIds) || !h.participantIds.includes(selectedPlayer.id)) continue;
      const ps = h.perPlayerStats?.[selectedPlayer.id];
      if (!ps) continue;

      if (metric === 'x01_avg' && h.mode === 'x01' && ps.dartsThrown > 0) {
        const val = (ps.totalPointsScored / ps.dartsThrown) * 3;
        out.push({
          date: h.date.split(',')[0] || h.date,
          label: `${h.title} (${h.date})`,
          value: Number(val.toFixed(1)),
          fmt: val.toFixed(1),
        });
      } else if (metric === 'x01_co' && h.mode === 'x01' && ps.checkoutAttempts > 0) {
        const val = (ps.checkoutHits / ps.checkoutAttempts) * 100;
        out.push({
          date: h.date.split(',')[0] || h.date,
          label: `${ps.checkoutHits}/${ps.checkoutAttempts} · ${h.title}`,
          value: Math.round(val),
          fmt: `${Math.round(val)}%`,
        });
      } else if (metric === 'cricket_mpr' && h.mode === 'cricket' && ps.roundsPlayed > 0) {
        const val = ps.totalMarks / ps.roundsPlayed;
        out.push({
          date: h.date.split(',')[0] || h.date,
          label: `${h.title} (${h.date})`,
          value: Number(val.toFixed(2)),
          fmt: val.toFixed(2),
        });
      } else if (metric === 'golf_score' && h.mode === 'golf' && ps.totalStrokes > 0) {
        out.push({
          date: h.date.split(',')[0] || h.date,
          label: `${ps.totalStrokes} (${formatGolfRel(ps.totalStrokes - 54)}) · ${h.date}`,
          value: ps.totalStrokes,
          fmt: `${ps.totalStrokes}`,
        });
      }
    }

    if (range === 'all') return out;
    return out.slice(-range);
  }, [history, selectedPlayer, metric, range]);

  const summary = useMemo(() => {
    if (points.length === 0) return null;
    const vals = points.map((pt) => pt.value);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const best = metricMeta.higherBetter ? Math.max(...vals) : Math.min(...vals);
    let delta: number | null = null;
    if (points.length >= 4) {
      const mid = Math.floor(points.length / 2);
      const earlyAvg = vals.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
      const lateAvg = vals.slice(mid).reduce((a, b) => a + b, 0) / (vals.length - mid);
      delta = lateAvg - earlyAvg;
    }
    return {
      avg: metric === 'cricket_mpr' ? avg.toFixed(2) : avg.toFixed(1),
      best: metric === 'cricket_mpr' ? best.toFixed(2) : metric === 'x01_co' ? `${Math.round(best)}%` : best.toFixed(metric === 'golf_score' ? 0 : 1),
      delta,
    };
  }, [points, metric, metricMeta]);

  const chart = useMemo(() => {
    const W = 320;
    const H = 150;
    const padX = 28;
    const padY = 18;
    const vals = points.map((p) => p.value);
    const rawMin = vals.length ? Math.min(...vals) : 0;
    const rawMax = vals.length ? Math.max(...vals) : 100;
    const span = Math.max(metric === 'cricket_mpr' ? 0.5 : 5, rawMax - rawMin);
    const min = Math.max(0, rawMin - span * 0.15);
    const max = rawMax + span * 0.15;

    const coords = points.map((p, i) => {
      const x =
        points.length === 1
          ? W / 2
          : padX + (i / (points.length - 1)) * (W - padX * 2);
      const norm = (p.value - min) / Math.max(0.0001, max - min);
      const y = H - padY - norm * (H - padY * 2);
      return { x, y, pt: p };
    });

    const linePath = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath =
      coords.length > 1
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${H - padY} L ${coords[0].x.toFixed(1)} ${H - padY} Z`
        : '';

    return { W, H, padX, padY, min, max, coords, linePath, areaPath };
  }, [points, metric]);

  const activePoint =
    activeIdx !== null && chart.coords[activeIdx]
      ? chart.coords[activeIdx].pt
      : chart.coords[chart.coords.length - 1]?.pt ?? null;

  const isImproving =
    summary?.delta !== null && summary?.delta !== undefined
      ? metricMeta.higherBetter
        ? summary.delta > 0.05
        : summary.delta < -0.05
      : false;

  return (
    <div className="space-y-3.5">
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <select
            aria-label="Select player for trends"
            value={selectedPlayer?.id || ''}
            onChange={(e) => {
              setPlayerId(e.target.value);
              setActiveIdx(null);
            }}
            className="w-full px-3 py-2.5 rounded-xl bg-[#0d0d10] border border-white/12 text-xs font-bold text-white min-h-[42px]"
          >
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-1 surface-inset p-1 rounded-xl">
            {([10, 25, 'all'] as TrendRange[]).map((r) => (
              <button
                key={String(r)}
                type="button"
                onClick={() => {
                  setRange(r);
                  setActiveIdx(null);
                }}
                className={`rounded-lg text-[11px] font-bold min-h-[34px] transition-colors ${
                  range === r ? 'accent-btn' : 'text-zinc-400'
                }`}
              >
                {r === 'all' ? 'All' : r}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {METRICS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMetric(m.id);
                setActiveIdx(null);
              }}
              className={`py-2 px-2.5 rounded-lg border text-xs font-bold min-h-[38px] text-left transition-colors ${
                metric === m.id
                  ? 'accent-soft accent-text border-current'
                  : 'surface-inset text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {points.length === 0 ? (
        <div className="surface-card rounded-2xl p-8 text-center text-xs text-zinc-400">
          Play a few {metricMeta.label.split(' ')[0]} matches with {selectedPlayer?.name} to unlock trend lines.
        </div>
      ) : (
        <motion.div
          key={`${selectedPlayer?.id}_${metric}_${range}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="surface-card rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold text-zinc-400">{metricMeta.label}</div>
              <div className="font-display text-3xl font-black text-white tabular-nums leading-none mt-0.5">
                {activePoint?.fmt}
                {metricMeta.unit && !activePoint?.fmt.endsWith(metricMeta.unit) ? metricMeta.unit : ''}
              </div>
              <div className="text-[10px] text-zinc-400 mt-1 truncate max-w-[200px]">
                {activePoint?.label}
              </div>
            </div>
            {summary && (
              <div className="text-right space-y-1">
                {summary.delta !== null && (
                  <div
                    className={`inline-flex items-center gap-1 text-xs font-bold font-mono-stat ${
                      isImproving ? 'text-emerald-400' : Math.abs(summary.delta) < 0.05 ? 'text-zinc-400' : 'text-rose-400'
                    }`}
                  >
                    {isImproving ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" />
                    )}
                    {summary.delta > 0 ? '+' : ''}
                    {metric === 'cricket_mpr' ? summary.delta.toFixed(2) : summary.delta.toFixed(1)}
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
            aria-label={`${metricMeta.label} trend chart`}
          >
            <defs>
              <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={selectedPlayer?.color || '#10b981'} stopOpacity="0.32" />
                <stop offset="100%" stopColor={selectedPlayer?.color || '#10b981'} stopOpacity="0" />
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
                    {metric === 'cricket_mpr' ? val.toFixed(1) : Math.round(val)}
                  </text>
                </g>
              );
            })}

            {chart.areaPath && <path d={chart.areaPath} fill="url(#trendGrad)" />}
            {chart.linePath && (
              <path
                d={chart.linePath}
                fill="none"
                stroke={selectedPlayer?.color || '#10b981'}
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {chart.coords.map((c, idx) => {
              const isSelected = activeIdx === idx || (activeIdx === null && idx === chart.coords.length - 1);
              return (
                <g
                  key={idx}
                  onClick={() => setActiveIdx(idx)}
                  className="cursor-pointer"
                >
                  <circle cx={c.x} cy={c.y} r="10" fill="transparent" />
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={isSelected ? 5 : 3}
                    fill={isSelected ? '#ffffff' : selectedPlayer?.color || '#10b981'}
                    stroke={selectedPlayer?.color || '#10b981'}
                    strokeWidth="2"
                  />
                </g>
              );
            })}
          </svg>

          <div className="flex justify-between text-[10px] text-zinc-500 font-mono-stat pt-1 hairline-t">
            <span>{points[0].date}</span>
            <span>{points.length} matches</span>
            <span>{points[points.length - 1].date}</span>
          </div>
        </motion.div>
      )}
    </div>
  );
};
