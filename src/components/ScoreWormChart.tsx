import React from 'react';
import { motion } from 'framer-motion';
import type { ScoreWormSeriesItem } from '../types';

interface ScoreWormChartProps {
  series: ScoreWormSeriesItem[];
  title?: string;
  showTable?: boolean;
  roundPrefix?: string;
  compact?: boolean;
  fill?: boolean;
  lowPower?: boolean;
}

export const ScoreWormChart: React.FC<ScoreWormChartProps> = React.memo(({
  series,
  title = 'Score Worm',
  showTable = false,
  roundPrefix = 'R',
  compact = false,
  fill = false,
  lowPower = false,
}) => {
  const plotWrapRef = React.useRef<HTMLDivElement | null>(null);
  const [fillBox, setFillBox] = React.useState<{ w: number; h: number }>({ w: 360, h: 120 });

  React.useEffect(() => {
    if (!fill) return;
    const el = plotWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let rafId: number | null = null;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(200, Math.round(rect.width));
      const h = Math.max(76, Math.round(rect.height));
      setFillBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        update();
      });
    };
    update();
    const ro = new ResizeObserver(scheduleUpdate);
    ro.observe(el);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [fill]);

  const width = fill ? fillBox.w : 360;
  const height = fill ? fillBox.h : compact ? 92 : 136;
  const padL = compact && !fill ? 28 : 30;
  const padR = 12;
  const padT = fill ? 10 : compact ? 8 : 12;
  const padB = fill ? 17 : compact ? 16 : 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const chartData = React.useMemo(() => {
    const cleanSeries = series
      .map((s) => ({
        name: s.name || 'Player',
        color: s.color || '#10b981',
        history: Array.isArray(s.scoreHistory) && s.scoreHistory.length > 0 ? s.scoreHistory : [0],
      }))
      .filter((s) => s.history.length > 0);
    if (cleanSeries.length === 0) return null;

    let maxLen = 2;
    let minVal = 0;
    let maxVal = 10;
    for (let i = 0; i < cleanSeries.length; i++) {
      const h = cleanSeries[i].history;
      if (h.length > maxLen) maxLen = h.length;
      for (let j = 0; j < h.length; j++) {
        if (h[j] < minVal) minVal = h[j];
        if (h[j] > maxVal) maxVal = h[j];
      }
    }
    const span = Math.max(1, maxVal - minVal);
    const xFor = (i: number) => padL + (i / (maxLen - 1)) * plotW;
    const yFor = (v: number) => padT + (1 - (v - minVal) / span) * plotH;
    const zeroY = yFor(0);

    const seriesPaths = cleanSeries.map((s) => ({
      ...s,
      pathD: s.history
        .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(v).toFixed(1)}`)
        .join(' '),
      points: s.history.map((v, i) => ({ x: xFor(i), y: yFor(v), idx: i })),
    }));

    return { cleanSeries, seriesPaths, maxLen, minVal, span, zeroY, xFor };
  }, [series, padL, padT, plotW, plotH]);

  if (!chartData) return null;
  const { cleanSeries, seriesPaths, maxLen, minVal, span, zeroY, xFor } = chartData;

  return (
    <div
      className={`bg-[#0d0d10]/75 border border-white/[0.08] ${
        fill
          ? 'h-full min-h-0 flex flex-col rounded-xl p-2 gap-1'
          : compact
            ? 'rounded-xl p-2 space-y-1'
            : 'rounded-2xl p-3 space-y-2'
      }`}
    >
      <div className="shrink-0 flex items-center justify-between gap-2 min-w-0">
        <span className={`${compact && !fill ? 'text-[10px]' : 'text-[11px]'} font-bold text-zinc-200 shrink-0`}>
          {title}
        </span>
        <div className={`flex items-center ${compact || fill ? 'gap-2.5 overflow-x-auto no-scrollbar' : 'flex-wrap gap-2.5'}`}>
          {cleanSeries.map((s) => (
            <span
              key={s.name}
              className={`inline-flex items-center gap-1.5 text-zinc-300 shrink-0 ${
                compact && !fill ? 'text-[10px]' : 'text-[11px] font-medium'
              }`}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
              <span className={`truncate ${fill ? 'max-w-[82px]' : compact ? 'max-w-[64px]' : 'max-w-[96px]'}`}>
                {s.name}
              </span>
            </span>
          ))}
        </div>
      </div>

      <div
        ref={plotWrapRef}
        className={fill ? 'flex-1 min-h-0 w-full flex' : 'w-full'}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio={fill ? 'none' : undefined}
          className={`w-full rounded-lg bg-[#070b13] border border-white/[0.08] ${
            fill ? 'h-full block' : compact ? 'max-h-[82px]' : 'h-auto rounded-xl'
          }`}
          aria-label={title}
        >
          {[0, 0.5, 1].map((t) => {
            const val = Math.round(minVal + t * span);
            const y = padT + (1 - t) * plotH;
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#1e293b"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <text x={padL - 5} y={y + 3} textAnchor="end" fill="#64748b" fontSize={compact ? '8.5' : '9'} fontWeight="600">
                  {val}
                </text>
              </g>
            );
          })}

        <line x1={padL} y1={zeroY} x2={width - padR} y2={zeroY} stroke="#475569" strokeWidth="1" />

        {Array.from({ length: maxLen }, (_, i) => {
          if (maxLen > 12 && i > 0 && i < maxLen - 1 && i % 2 !== 0) return null;
          return (
            <text
              key={i}
              x={xFor(i)}
              y={height - (compact ? 4 : 6)}
              textAnchor="middle"
              fill="#64748b"
              fontSize={compact ? '7.5' : '8'}
              fontWeight="600"
            >
              {i === 0 ? 'Start' : `${roundPrefix}${i}`}
            </text>
          );
        })}

        {seriesPaths.map((s) => (
            <g key={s.name}>
              {lowPower ? (
                <path
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  d={s.pathD}
                />
              ) : (
                <motion.path
                  initial={{ pathLength: 0, opacity: 0.4 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  d={s.pathD}
                />
              )}
              {s.points.map((pt) => (
                <circle
                  key={`${s.name}_${pt.idx}`}
                  cx={pt.x}
                  cy={pt.y}
                  r="2.4"
                  fill={s.color}
                  stroke="#070b13"
                  strokeWidth="1"
                />
              ))}
            </g>
          ))}
        </svg>
      </div>

      {showTable && maxLen > 1 && (
        <div className="overflow-x-auto pt-1">
          <table className="w-full text-xs tabular-nums">
            <thead>
              <tr className="border-b border-white/[0.08] text-zinc-400">
                <th className="text-left py-1.5 pr-2 font-medium">Round</th>
                {cleanSeries.map((s) => (
                  <th key={s.name} className="text-center py-1.5 px-1.5 font-medium truncate max-w-[90px]">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: maxLen - 1 }, (_, rIdx) => {
                const roundNum = rIdx + 1;
                return (
                  <tr key={roundNum} className="border-b border-white/[0.08] last:border-none">
                    <td className="py-1.5 pr-2 font-semibold text-zinc-400">
                      {roundPrefix}
                      {roundNum}
                    </td>
                    {cleanSeries.map((s) => {
                      const curr = s.history[roundNum];
                      const prev = s.history[roundNum - 1] ?? 0;
                      if (curr === undefined) {
                        return (
                          <td key={s.name} className="py-1.5 px-1.5 text-center text-zinc-600">
                            —
                          </td>
                        );
                      }
                      const delta = curr - prev;
                      return (
                        <td key={s.name} className="py-1.5 px-1.5 text-center font-semibold text-zinc-200">
                          {curr}{' '}
                          <span
                            className={`text-[11px] font-medium ${
                              delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-rose-400' : 'text-zinc-500'
                            }`}
                          >
                            ({delta >= 0 ? `+${delta}` : delta})
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
});
