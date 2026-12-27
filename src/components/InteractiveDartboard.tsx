import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RotateCcw } from 'lucide-react';
import { BOARD_SECTORS } from '../constants';

interface InteractiveDartboardProps {
  onThrow: (baseNum: number, mult: 1 | 2 | 3) => void;
  onUndo?: () => void;
  undoDisabled?: boolean;
  highlightTarget?: { sec: number; mult: 1 | 2 | 3 } | null;
  activeTargetsOnly?: number[];
  sizeClass?: string;
  compact?: boolean;
}

const CX = 150;
const CY = 150;

// Slightly widened double/treble rings for comfortable thumb accuracy on Android phones
const R_DBULL = 13.5;
const R_SBULL = 27;
const R_INNER_SINGLE = 61;
const R_TRIPLE = 81;
const R_OUTER_SINGLE = 105;
const R_DOUBLE = 124;

function polarToXY(r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: CX + r * Math.cos(rad), y: CY + r * Math.sin(rad) };
}

function wedgePath(rIn: number, rOut: number, aStart: number, aEnd: number) {
  const p1 = polarToXY(rOut, aStart);
  const p2 = polarToXY(rOut, aEnd);
  const p3 = polarToXY(rIn, aEnd);
  const p4 = polarToXY(rIn, aStart);
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${rOut} ${rOut} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)} A ${rIn} ${rIn} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)} Z`;
}

function formatHitLabel(base: number, mult: 1 | 2 | 3) {
  if (base === 0) return 'MISS';
  if (base === 25) return mult === 2 ? 'BULL' : '25';
  return `${mult === 3 ? 'T' : mult === 2 ? 'D' : ''}${base}`;
}

export const InteractiveDartboard: React.FC<InteractiveDartboardProps> = ({
  onThrow,
  onUndo,
  undoDisabled = false,
  highlightTarget = null,
  activeTargetsOnly,
  sizeClass = 'w-full max-w-[330px]',
  compact = false,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const rippleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ripple, setRipple] = useState<{
    id: number;
    x: number;
    y: number;
    label: string;
    tone: 'normal' | 'hot' | 'miss';
  } | null>(null);

  useEffect(() => {
    return () => {
      if (rippleTimerRef.current) clearTimeout(rippleTimerRef.current);
    };
  }, []);

  const triggerRipple = (x: number, y: number, base: number, mult: 1 | 2 | 3) => {
    if (rippleTimerRef.current) clearTimeout(rippleTimerRef.current);
    const label = formatHitLabel(base, mult);
    setRipple({
      id: Date.now() + Math.floor(Math.random() * 1000),
      x,
      y,
      label,
      tone: base === 0 ? 'miss' : mult >= 2 || (base === 25 && mult === 2) ? 'hot' : 'normal',
    });
    rippleTimerRef.current = setTimeout(() => {
      setRipple(null);
    }, 850);
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 300;
    const y = ((e.clientY - rect.top) / rect.height) * 300;
    const dx = x - CX;
    const dy = y - CY;
    const r = Math.hypot(dx, dy);

    let base = 0;
    let mult: 1 | 2 | 3 = 1;

    if (r <= R_DBULL) {
      base = 25;
      mult = 2;
    } else if (r <= R_SBULL) {
      base = 25;
      mult = 1;
    } else if (r <= R_DOUBLE) {
      // Angle clockwise starting from 12 o'clock (sector 20)
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      deg = ((deg % 360) + 360) % 360;
      const idx = Math.floor(((deg + 9) % 360) / 18);
      base = BOARD_SECTORS[idx];
      if (r >= R_INNER_SINGLE && r <= R_TRIPLE) mult = 3;
      else if (r >= R_OUTER_SINGLE && r <= R_DOUBLE) mult = 2;
      else mult = 1;
    } else {
      base = 0;
      mult = 1;
    }

    triggerRipple(x, y, base, mult);
    onThrow(base, mult);
  };

  const isSectorDimmed = (sec: number) =>
    Array.isArray(activeTargetsOnly) && !activeTargetsOnly.includes(sec);

  return (
    <div className={`w-full ${compact ? 'space-y-1.5' : 'space-y-2.5'} flex flex-col items-center`}>
      <div className={`relative ${sizeClass} aspect-square touch-manipulation select-none`}>
        <svg
          ref={svgRef}
          viewBox="0 0 300 300"
          onPointerDown={handleSvgPointerDown}
          className="w-full h-full drop-shadow-[0_14px_30px_rgba(0,0,0,0.65)] cursor-crosshair"
          aria-label="Interactive dartboard"
        >
          {/* Outer Miss Surround */}
          <circle cx={CX} cy={CY} r="147" fill="#070b12" stroke="#334155" strokeWidth="1.2" />
          <circle cx={CX} cy={CY} r="143" fill="#0a0f19" />

          {/* Sisal Sectors */}
          {BOARD_SECTORS.map((sec, idx) => {
            const aStart = idx * 18 - 9;
            const aEnd = idx * 18 + 9;
            const even = idx % 2 === 0;
            const dimmed = isSectorDimmed(sec);
            const singleFill = even ? '#101622' : '#1b2434';
            const ringFill = even ? '#14532d' : '#7f1d1d';
            const labelPos = polarToXY(136, idx * 18);

            const hiS = highlightTarget?.sec === sec && highlightTarget.mult === 1;
            const hiT = highlightTarget?.sec === sec && highlightTarget.mult === 3;
            const hiD = highlightTarget?.sec === sec && highlightTarget.mult === 2;

            return (
              <g key={sec} opacity={dimmed ? 0.34 : 1}>
                <path
                  d={wedgePath(R_SBULL, R_INNER_SINGLE, aStart, aEnd)}
                  fill={hiS ? '#f59e0b' : singleFill}
                  fillOpacity={hiS ? 0.55 : 1}
                  stroke="#475569"
                  strokeWidth="0.6"
                />
                <path
                  d={wedgePath(R_INNER_SINGLE, R_TRIPLE, aStart, aEnd)}
                  fill={hiT ? '#fbbf24' : ringFill}
                  stroke={hiT ? '#fef08a' : '#64748b'}
                  strokeWidth={hiT ? 1.5 : 0.65}
                />
                <path
                  d={wedgePath(R_TRIPLE, R_OUTER_SINGLE, aStart, aEnd)}
                  fill={hiS ? '#f59e0b' : singleFill}
                  fillOpacity={hiS ? 0.55 : 1}
                  stroke="#475569"
                  strokeWidth="0.6"
                />
                <path
                  d={wedgePath(R_OUTER_SINGLE, R_DOUBLE, aStart, aEnd)}
                  fill={hiD ? '#fbbf24' : ringFill}
                  stroke={hiD ? '#fef08a' : '#64748b'}
                  strokeWidth={hiD ? 1.5 : 0.65}
                />
                <text
                  x={labelPos.x.toFixed(1)}
                  y={labelPos.y.toFixed(1)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={highlightTarget?.sec === sec ? '#fef08a' : '#cbd5e1'}
                  fontSize="10"
                  fontWeight={highlightTarget?.sec === sec ? '800' : '700'}
                  fontFamily="'DM Sans', sans-serif"
                  pointerEvents="none"
                >
                  {sec}
                </text>
              </g>
            );
          })}

          {/* Outer Bull (25) */}
          <circle
            cx={CX}
            cy={CY}
            r={R_SBULL}
            fill={highlightTarget?.sec === 25 && highlightTarget.mult === 1 ? '#fbbf24' : '#15803d'}
            stroke="#94a3b8"
            strokeWidth="0.9"
            opacity={isSectorDimmed(25) ? 0.35 : 1}
          />
          {/* Inner Bull (50) */}
          <circle
            cx={CX}
            cy={CY}
            r={R_DBULL}
            fill={highlightTarget?.sec === 25 && highlightTarget.mult === 2 ? '#fbbf24' : '#b91c1c'}
            stroke="#f8fafc"
            strokeWidth="0.9"
            opacity={isSectorDimmed(25) ? 0.35 : 1}
          />

          {/* Tap Ripple Effect */}
          <AnimatePresence>
            {ripple && (
              <g key={ripple.id} pointerEvents="none">
                <motion.circle
                  cx={ripple.x}
                  cy={ripple.y}
                  initial={{ r: 3, opacity: 0.95 }}
                  animate={{ r: 22, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  fill="none"
                  stroke={
                    ripple.tone === 'hot'
                      ? '#fbbf24'
                      : ripple.tone === 'miss'
                        ? '#94a3b8'
                        : '#34d399'
                  }
                  strokeWidth="2.5"
                />
                <motion.circle
                  cx={ripple.x}
                  cy={ripple.y}
                  r="4"
                  initial={{ scale: 1, opacity: 1 }}
                  animate={{ scale: 0, opacity: 0 }}
                  transition={{ duration: 0.35 }}
                  fill="#ffffff"
                />
              </g>
            )}
          </AnimatePresence>
        </svg>

        {/* Floating Hit Confirmation Callout */}
        <AnimatePresence>
          {ripple && (
            <motion.div
              key={ripple.id}
              initial={{ opacity: 0, scale: 0.7, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85, y: -8 }}
              transition={{ duration: 0.25 }}
              className="pointer-events-none absolute top-2 left-2 px-2.5 py-1 rounded-xl bg-[#0d0d10]/90 border border-white/[0.12] text-xs font-extrabold tabular-nums shadow-lg"
            >
              <span
                className={
                  ripple.tone === 'hot'
                    ? 'text-amber-300'
                    : ripple.tone === 'miss'
                      ? 'text-zinc-400'
                      : 'accent-text'
                }
              >
                {ripple.label}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Quick Miss & Undo Row */}
      <div className={`grid ${onUndo ? 'grid-cols-3' : 'grid-cols-1'} gap-1.5 w-full`}>
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={() => onThrow(0, 1)}
          className={`${onUndo ? 'col-span-2' : ''} surface-key rounded-xl text-zinc-200 font-bold text-xs ${
            compact ? 'py-2 min-h-[38px]' : 'py-2.5 min-h-[44px]'
          }`}
        >
          {compact ? 'Miss' : 'Miss (Outside Board)'}
        </motion.button>
        {onUndo && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onUndo}
            disabled={undoDisabled}
            className={`rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-xs disabled:opacity-35 inline-flex items-center justify-center gap-1 ${
              compact ? 'py-2 min-h-[38px]' : 'py-2.5 min-h-[44px]'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Undo
          </motion.button>
        )}
      </div>
    </div>
  );
};
