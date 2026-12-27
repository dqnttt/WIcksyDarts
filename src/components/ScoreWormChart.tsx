import React from 'react';
import { motion } from 'framer-motion';
import type { ScoreWormSeriesItem } from '../types';

interface ScoreWormChartProps {
  series: ScoreWormSeriesItem[];
  title?: string;
  showTable?: boolean;
  roundPrefix?: string;
}

export const ScoreWormChart: React.FC<ScoreWormChartProps> = ({
  series,
  title = 'Score Worm',
  showTable = false,
  roundPrefix = 'R',
}) => {
  const cleanSeries = series
    .map((s) => ({
      name: s.name || 'Player',
      color: s.color || '#10b981',
      history: Array.isArray(s.scoreHistory) && s.scoreHistory.length > 0 ? s.scoreHistory : [0],
    }))
    .filter((s) => s.history.length > 0);

  if (cleanSeries.length === 0) return null;

  const maxLen = Math.max(2, ...cleanSeries.map((s) => s.history.length));
  const allVals = cleanSeries.flatMap((s) => s.history);
  const minVal = Math.min(0, ...allVals);
  const maxVal = Math.max(10, ...allVals);
  const span = Math.max(1, maxVal - minVal);

  const width = 360;
  const height = 136;
  const padL = 32;
  const padR = 10;
  const padT = 12;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xFor = (i: number) => padL + (i / (maxLen - 1)) * plotW;
  const yFor = (v: number) => padT + (1 - (v - minVal) / span) * plotH;
  const zeroY = yFor(0);

  return (
    <div className="bg-[#0d0d10]/75 border border-white/[0.08] rounded-2xl p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-zinc-200">{title}</span>
        <div className="flex flex-wrap items-center gap-2.5">
          {cleanSeries.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
              <span className="truncate max-w-[96px]">{s.name}</span>
            </span>
          ))}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto rounded-xl bg-[#070b13] border border-white/[0.08]"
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
              <text x={padL - 5} y={y + 3} textAnchor="end" fill="#64748b" fontSize="8.5" fontWeight="600">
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
              y={height - 6}
              textAnchor="middle"
              fill="#64748b"
              fontSize="8"
              fontWeight="600"
            >
              {i === 0 ? 'Start' : `${roundPrefix}${i}`}
            </text>
          );
        })}

        {cleanSeries.map((s) => {
          const pathD = s.history
            .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(v).toFixed(1)}`)
            .join(' ');
          return (
            <g key={s.name}>
              <motion.path
                initial={{ pathLength: 0, opacity: 0.4 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                fill="none"
                stroke={s.color}
                strokeWidth="2.4"
                strokeLinejoin="round"
                strokeLinecap="round"
                d={pathD}
              />
              {s.history.map((v, i) => (
                <circle
                  key={`${s.name}_${i}`}
                  cx={xFor(i)}
                  cy={yFor(v)}
                  r="2.4"
                  fill={s.color}
                  stroke="#070b13"
                  strokeWidth="1"
                />
              ))}
            </g>
          );
        })}
      </svg>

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
};
