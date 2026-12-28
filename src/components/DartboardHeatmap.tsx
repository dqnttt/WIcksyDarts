import React, { useEffect, useId, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Trash2 } from 'lucide-react';
import { BOARD_SECTORS, HEATMAP_MODES } from '../constants';
import { getHeatmapModeLabel, getPlayerHeatmap, getSectorPolarPoint } from '../engine';
import type { HeatmapFilterMode, HitMap, PlayerStats } from '../types';

interface DartboardHeatmapProps {
  hitMap?: HitMap | null | undefined;
  stats?: PlayerStats | null | undefined;
  playerName?: string;
  initialMode?: HeatmapFilterMode;
  title?: string;
  compact?: boolean;
  onClear?: () => void;
  onClearMode?: (mode: HeatmapFilterMode) => void;
}

const MODE_FILTER_OPTIONS: Array<{ id: HeatmapFilterMode; label: string }> = [
  { id: 'x01', label: 'X01' },
  { id: 'all', label: 'All' },
  ...HEATMAP_MODES.filter((m) => m.id !== 'x01').map((m) => ({
    id: m.id as HeatmapFilterMode,
    label: m.shortLabel,
  })),
];

const CX = 130;
const CY = 130;

const R_DBULL = 9;
const R_SBULL = 19;
const R_INNER_SINGLE = 57;
const R_TRIPLE = 69.5;
const R_OUTER_SINGLE = 95;
const R_DOUBLE = 107.5;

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

/** Precomputed donut ring path for Outer Bull so heat never leaks into Inner Bull */
const OUTER_BULL_RING_PATH = [
  `M ${CX} ${CY - R_SBULL}`,
  `A ${R_SBULL} ${R_SBULL} 0 1 0 ${CX} ${CY + R_SBULL}`,
  `A ${R_SBULL} ${R_SBULL} 0 1 0 ${CX} ${CY - R_SBULL}`,
  'Z',
  `M ${CX} ${CY - R_DBULL}`,
  `A ${R_DBULL} ${R_DBULL} 0 1 1 ${CX} ${CY + R_DBULL}`,
  `A ${R_DBULL} ${R_DBULL} 0 1 1 ${CX} ${CY - R_DBULL}`,
  'Z',
].join(' ');

const INNER_BULL_PATH = `M ${CX} ${CY - R_DBULL} A ${R_DBULL} ${R_DBULL} 0 1 0 ${CX} ${CY + R_DBULL} A ${R_DBULL} ${R_DBULL} 0 1 0 ${CX} ${CY - R_DBULL} Z`;

interface SectorGeometry {
  sec: number;
  even: boolean;
  baseSingle: string;
  baseRing: string;
  innerSinglePath: string;
  triplePath: string;
  outerSinglePath: string;
  doublePath: string;
  innerSingleCenter: { x: number; y: number };
  tripleCenter: { x: number; y: number };
  outerSingleCenter: { x: number; y: number };
  doubleCenter: { x: number; y: number };
  labelX: string;
  labelY: string;
  wireX1: string;
  wireY1: string;
  wireX2: string;
  wireY2: string;
}

const SECTOR_GEOMETRY: SectorGeometry[] = BOARD_SECTORS.map((sec, idx) => {
  const aMid = idx * 18;
  const aStart = aMid - 9;
  const aEnd = aMid + 9;
  const even = idx % 2 === 0;
  const labelPos = polarToXY(115, aMid);
  const wireIn = polarToXY(R_SBULL, aStart);
  const wireOut = polarToXY(R_DOUBLE, aStart);
  return {
    sec,
    even,
    baseSingle: even ? '#0e131d' : '#182030',
    baseRing: even ? '#132a22' : '#311419',
    innerSinglePath: wedgePath(R_SBULL, R_INNER_SINGLE, aStart, aEnd),
    triplePath: wedgePath(R_INNER_SINGLE, R_TRIPLE, aStart, aEnd),
    outerSinglePath: wedgePath(R_TRIPLE, R_OUTER_SINGLE, aStart, aEnd),
    doublePath: wedgePath(R_OUTER_SINGLE, R_DOUBLE, aStart, aEnd),
    innerSingleCenter: polarToXY((R_SBULL + R_INNER_SINGLE) / 2, aMid),
    tripleCenter: polarToXY((R_INNER_SINGLE + R_TRIPLE) / 2, aMid),
    outerSingleCenter: polarToXY((R_TRIPLE + R_OUTER_SINGLE) / 2, aMid),
    doubleCenter: polarToXY((R_OUTER_SINGLE + R_DOUBLE) / 2, aMid),
    labelX: labelPos.x.toFixed(1),
    labelY: labelPos.y.toFixed(1),
    wireX1: wireIn.x.toFixed(2),
    wireY1: wireIn.y.toFixed(2),
    wireX2: wireOut.x.toFixed(2),
    wireY2: wireOut.y.toFixed(2),
  };
});

const SECTOR_GEOM_BY_NUM = new Map<number, SectorGeometry>(
  SECTOR_GEOMETRY.map((g) => [g.sec, g])
);

function parseHitKey(key: string): { sec: number; mult: 1 | 2 | 3 } {
  if (key === 'DBULL') return { sec: 25, mult: 2 };
  if (key === 'SBULL') return { sec: 25, mult: 1 };
  if (key === 'MISS') return { sec: 0, mult: 1 };
  const mult: 1 | 2 | 3 = key.startsWith('T') ? 3 : key.startsWith('D') ? 2 : 1;
  const sec = parseInt(key.slice(1), 10) || 0;
  return { sec, mult };
}

function formatZoneLabel(key: string): string {
  if (key === 'DBULL') return 'BULL';
  if (key === 'SBULL') return '25';
  if (key === 'MISS') return 'MISS';
  return key;
}

/** Smooth continuous thermal color ramp: teal -> emerald -> yellow -> orange -> crimson */
function thermalRgb(ratio: number): string {
  const t = Math.max(0, Math.min(1, ratio));
  if (t < 0.28) {
    const p = t / 0.28;
    return `rgb(${Math.round(14 + p * 2)}, ${Math.round(165 + p * 20)}, ${Math.round(233 - p * 104)})`;
  }
  if (t < 0.56) {
    const p = (t - 0.28) / 0.28;
    return `rgb(${Math.round(16 + p * 234)}, ${Math.round(185 + p * 19)}, ${Math.round(129 - p * 108)})`;
  }
  if (t < 0.82) {
    const p = (t - 0.56) / 0.26;
    return `rgb(${Math.round(250 - p * 1)}, ${Math.round(204 - p * 89)}, ${Math.round(21 + p * 1)})`;
  }
  const p = (t - 0.82) / 0.18;
  return `rgb(${Math.round(249 - p * 10)}, ${Math.round(115 - p * 47)}, ${Math.round(22 + p * 46)})`;
}

/** Hotter inner core highlight color for precision thermal depth inside a single wedge */
function thermalCoreColor(ratio: number): string {
  if (ratio >= 0.82) return '#fef08a';
  if (ratio >= 0.55) return '#fed7aa';
  if (ratio >= 0.28) return '#d9f99d';
  return '#a5f3fc';
}

function scaleBoardPoint(pt: { x: number; y: number }) {
  return {
    x: CX + (pt.x - 120) * 1.05,
    y: CY + (pt.y - 120) * 1.05,
  };
}

interface PreciseThermalZone {
  id: string;
  zone: string;
  path: string;
  cx: number;
  cy: number;
  gradR: number;
  edgeColor: string;
  coreColor: string;
  ratio: number;
  evenOdd?: boolean;
}

export const DartboardHeatmap: React.FC<DartboardHeatmapProps> = React.memo(({
  hitMap,
  stats,
  playerName,
  initialMode = 'x01',
  title = 'X01 Dartboard Heatmap',
  compact = false,
  onClear,
  onClearMode,
}) => {
  const uid = useId().replace(/:/g, '');
  const [viewMode, setViewMode] = useState<'thermal' | 'pins'>('thermal');
  const [selectedMode, setSelectedMode] = useState<HeatmapFilterMode>(initialMode);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setSelectedMode(initialMode);
    setSelectedKey(null);
    setConfirmClear(false);
  }, [initialMode]);

  const activeModeLabel = getHeatmapModeLabel(selectedMode);
  const resolvedTitle = stats
    ? playerName
      ? `${playerName} · ${activeModeLabel} Heatmap`
      : `${activeModeLabel} Heatmap`
    : title;

  const safeMap: HitMap = useMemo(() => {
    if (stats) return getPlayerHeatmap(stats, selectedMode);
    return hitMap ?? { totalDarts: 0, hitsByKey: {} };
  }, [stats, selectedMode, hitMap]);

  const totalDarts = safeMap.totalDarts || 0;

  useEffect(() => {
    if (totalDarts === 0) {
      setConfirmClear(false);
      setSelectedKey(null);
    }
  }, [totalDarts]);

  const modeHasData = useMemo(() => {
    if (!stats) return null;
    const map: Record<HeatmapFilterMode, number> = {
      all: getPlayerHeatmap(stats, 'all').totalDarts || 0,
      x01: stats.heatmap?.totalDarts || 0,
      cricket: stats.heatmapsByMode?.cricket?.totalDarts || 0,
      killer: stats.heatmapsByMode?.killer?.totalDarts || 0,
      clock: stats.heatmapsByMode?.clock?.totalDarts || 0,
      shanghai: stats.heatmapsByMode?.shanghai?.totalDarts || 0,
      bobs27: stats.heatmapsByMode?.bobs27?.totalDarts || 0,
      bermuda: stats.heatmapsByMode?.bermuda?.totalDarts || 0,
      scram: stats.heatmapsByMode?.scram?.totalDarts || 0,
    };
    return map;
  }, [stats]);

  const handleClearAction = onClearMode
    ? () => onClearMode(selectedMode)
    : onClear;

  const { entries, maxCount, topZones, thermalZones, pinMarkers } = useMemo(() => {
    const rawEntries = Object.entries(safeMap.hitsByKey || {}).filter(([, cnt]) => cnt > 0);
    const max = Math.max(1, ...rawEntries.map(([, c]) => c));
    const sorted = [...rawEntries].sort((a, b) => b[1] - a[1]).slice(0, 4);

    const zones: PreciseThermalZone[] = [];
    const pins: Array<{
      x: number;
      y: number;
      isHot: boolean;
      color: string;
      key: string;
      zone: string;
    }> = [];

    let markerIndex = 1;
    rawEntries.forEach(([zone, count]) => {
      const { sec, mult } = parseHitKey(zone);
      if (sec === 0) return;

      const ratio = count / max;
      const edgeColor = thermalRgb(ratio);
      const coreColor = thermalCoreColor(ratio);

      if (zone === 'DBULL') {
        zones.push({
          id: `tz_dbull`,
          zone,
          path: INNER_BULL_PATH,
          cx: CX,
          cy: CY,
          gradR: R_DBULL * 1.15,
          edgeColor,
          coreColor,
          ratio,
        });
      } else if (zone === 'SBULL') {
        zones.push({
          id: `tz_sbull`,
          zone,
          path: OUTER_BULL_RING_PATH,
          cx: CX,
          cy: CY,
          gradR: R_SBULL * 1.05,
          edgeColor,
          coreColor,
          ratio,
          evenOdd: true,
        });
      } else {
        const geom = SECTOR_GEOM_BY_NUM.get(sec);
        if (geom) {
          if (mult === 3) {
            zones.push({
              id: `tz_${zone}`,
              zone,
              path: geom.triplePath,
              cx: geom.tripleCenter.x,
              cy: geom.tripleCenter.y,
              gradR: 13,
              edgeColor,
              coreColor,
              ratio,
            });
          } else if (mult === 2) {
            zones.push({
              id: `tz_${zone}`,
              zone,
              path: geom.doublePath,
              cx: geom.doubleCenter.x,
              cy: geom.doubleCenter.y,
              gradR: 17,
              edgeColor,
              coreColor,
              ratio,
            });
          } else {
            // Single hits fill both exact inner & outer single segments independently — never crossing Triple/Double wires
            zones.push({
              id: `tz_${zone}_in`,
              zone,
              path: geom.innerSinglePath,
              cx: geom.innerSingleCenter.x,
              cy: geom.innerSingleCenter.y,
              gradR: 22,
              edgeColor,
              coreColor,
              ratio,
            });
            zones.push({
              id: `tz_${zone}_out`,
              zone,
              path: geom.outerSinglePath,
              cx: geom.outerSingleCenter.x,
              cy: geom.outerSingleCenter.y,
              gradR: 20,
              edgeColor,
              coreColor,
              ratio,
            });
          }
        }
      }

      const capped = Math.min(count, 36);
      for (let c = 0; c < capped; c++) {
        const pt = scaleBoardPoint(getSectorPolarPoint(sec, mult, markerIndex * 0.371 + c * 0.193));
        pins.push({
          x: pt.x,
          y: pt.y,
          isHot: ratio >= 0.78 && max > 1,
          color: ratio >= 0.85 ? '#fef08a' : ratio >= 0.5 ? '#fdba74' : '#e2e8f0',
          key: `${zone}_${c}`,
          zone,
        });
        markerIndex++;
      }
    });

    return {
      entries: rawEntries,
      maxCount: max,
      topZones: sorted,
      thermalZones: zones,
      pinMarkers: pins,
    };
  }, [safeMap.hitsByKey]);

  const pinTintStyle = (zone: string) => {
    const cnt = safeMap.hitsByKey?.[zone] || 0;
    if (!cnt) return null;
    const ratio = cnt / maxCount;
    const isDimmed = selectedKey !== null && selectedKey !== zone;
    return {
      fill: thermalRgb(ratio),
      opacity: isDimmed ? 0.1 : 0.18 + ratio * 0.38,
    };
  };

  const missCount = safeMap.hitsByKey?.MISS || 0;

  return (
    <div className="bg-[#0d0d10]/85 border border-white/[0.08] rounded-2xl p-3.5 space-y-3">
      {/* Header + Mode Switcher */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-zinc-100 truncate">{resolvedTitle}</div>
          <div className="text-[11px] font-semibold accent-text tabular-nums">
            {totalDarts} dart{totalDarts === 1 ? '' : 's'}
            {missCount > 0 ? ` · ${missCount} miss` : ''}
          </div>
        </div>

        <div className="flex bg-[#0d0d10]/90 border border-white/[0.08] rounded-xl p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('thermal')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${
              viewMode === 'thermal'
                ? 'accent-soft border accent-text'
                : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
            }`}
          >
            Thermal
          </button>
          <button
            type="button"
            onClick={() => setViewMode('pins')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${
              viewMode === 'pins'
                ? 'accent-soft border accent-text'
                : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
            }`}
          >
            Darts
          </button>
        </div>
      </div>

      {/* Per-Mode Heatmap Toggle Bar (defaulting to X01) */}
      {stats && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {MODE_FILTER_OPTIONS.map((opt) => {
            const active = selectedMode === opt.id;
            const count = modeHasData?.[opt.id] ?? 0;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setSelectedMode(opt.id);
                  setSelectedKey(null);
                  setConfirmClear(false);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 border min-h-[34px] transition-colors ${
                  active
                    ? 'accent-soft accent-text border-current'
                    : count > 0
                      ? 'bg-[#16161b] border-white/[0.1] text-zinc-200 hover:text-white'
                      : 'bg-[#0d0d10]/70 border-white/[0.06] text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Dartboard SVG */}
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="flex items-center justify-center relative"
      >
        <svg
          viewBox="0 0 260 260"
          className={`${compact ? 'w-48 h-48' : 'w-60 h-60'} max-w-full drop-shadow-[0_14px_30px_rgba(0,0,0,0.65)]`}
          aria-label={resolvedTitle}
        >
          <defs>
            <radialGradient id={`rim_${uid}`} cx="50%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="55%" stopColor="#18181d" />
              <stop offset="100%" stopColor="#05070d" />
            </radialGradient>
            <radialGradient id={`boardVignette_${uid}`} cx="50%" cy="50%" r="55%">
              <stop offset="68%" stopColor="#000000" stopOpacity="0" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.4" />
            </radialGradient>

            {/* Exact per-zone radial thermal gradients — mathematically clipped strictly inside each segment */}
            {thermalZones.map((tz) => (
              <radialGradient
                key={`g_${tz.id}`}
                id={`grad_${uid}_${tz.id}`}
                gradientUnits="userSpaceOnUse"
                cx={tz.cx.toFixed(2)}
                cy={tz.cy.toFixed(2)}
                r={tz.gradR.toFixed(2)}
              >
                <stop
                  offset="0%"
                  stopColor={tz.coreColor}
                  stopOpacity={0.62 + tz.ratio * 0.34}
                />
                <stop
                  offset="48%"
                  stopColor={tz.edgeColor}
                  stopOpacity={0.55 + tz.ratio * 0.4}
                />
                <stop
                  offset="100%"
                  stopColor={tz.edgeColor}
                  stopOpacity={0.34 + tz.ratio * 0.42}
                />
              </radialGradient>
            ))}
          </defs>

          {/* Outer Beveled Cabinet Ring */}
          <circle
            cx={CX}
            cy={CY}
            r="127"
            fill={`url(#rim_${uid})`}
            stroke="#475569"
            strokeWidth="0.9"
            strokeOpacity="0.55"
          />
          <circle cx={CX} cy={CY} r="123.5" fill="#070b12" stroke="#1e293b" strokeWidth="0.8" />
          <circle cx={CX} cy={CY} r="122" fill="#090d16" />

          {/* Base Sisal Board Sectors */}
          {SECTOR_GEOMETRY.map((g) => {
            const { sec, baseSingle, baseRing } = g;
            const sPin = viewMode === 'pins' ? pinTintStyle(`S${sec}`) : null;
            const tPin = viewMode === 'pins' ? pinTintStyle(`T${sec}`) : null;
            const dPin = viewMode === 'pins' ? pinTintStyle(`D${sec}`) : null;

            const isLabelHot =
              selectedKey === `S${sec}` ||
              selectedKey === `T${sec}` ||
              selectedKey === `D${sec}` ||
              (selectedKey === null &&
                topZones.length > 0 &&
                (topZones[0][0] === `S${sec}` ||
                  topZones[0][0] === `T${sec}` ||
                  topZones[0][0] === `D${sec}`));

            return (
              <g key={sec}>
                <path d={g.innerSinglePath} fill={baseSingle} />
                {sPin && (
                  <path
                    d={g.innerSinglePath}
                    fill={sPin.fill}
                    fillOpacity={sPin.opacity}
                  />
                )}

                <path d={g.triplePath} fill={baseRing} />
                {tPin && (
                  <path
                    d={g.triplePath}
                    fill={tPin.fill}
                    fillOpacity={tPin.opacity}
                  />
                )}

                <path d={g.outerSinglePath} fill={baseSingle} />
                {sPin && (
                  <path
                    d={g.outerSinglePath}
                    fill={sPin.fill}
                    fillOpacity={sPin.opacity}
                  />
                )}

                <path d={g.doublePath} fill={baseRing} />
                {dPin && (
                  <path
                    d={g.doublePath}
                    fill={dPin.fill}
                    fillOpacity={dPin.opacity}
                  />
                )}

                <text
                  x={g.labelX}
                  y={g.labelY}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={isLabelHot ? '#fef08a' : '#94a3b8'}
                  fontSize="8.8"
                  fontWeight={isLabelHot ? '800' : '700'}
                  fontFamily="'Barlow Condensed', sans-serif"
                  letterSpacing="0.02em"
                >
                  {sec}
                </text>
              </g>
            );
          })}

          {/* Base Outer Bull (25 donut) & Inner Bull (50 circle) */}
          <path d={OUTER_BULL_RING_PATH} fill="#133326" fillRule="evenodd" />
          {viewMode === 'pins' && pinTintStyle('SBULL') && (
            <path
              d={OUTER_BULL_RING_PATH}
              fillRule="evenodd"
              fill={pinTintStyle('SBULL')!.fill}
              fillOpacity={pinTintStyle('SBULL')!.opacity}
            />
          )}
          <circle cx={CX} cy={CY} r={R_DBULL} fill="#47161e" />
          {viewMode === 'pins' && pinTintStyle('DBULL') && (
            <circle
              cx={CX}
              cy={CY}
              r={R_DBULL}
              fill={pinTintStyle('DBULL')!.fill}
              fillOpacity={pinTintStyle('DBULL')!.opacity}
            />
          )}

          {/* Razor-Precise Per-Segment Thermal Layer — ZERO bleed across any wire */}
          {viewMode === 'thermal' &&
            thermalZones.map((tz) => {
              const dim = selectedKey !== null && selectedKey !== tz.zone;
              return (
                <path
                  key={tz.id}
                  d={tz.path}
                  fillRule={tz.evenOdd ? 'evenodd' : undefined}
                  fill={`url(#grad_${uid}_${tz.id})`}
                  opacity={dim ? 0.14 : 1}
                  className="transition-opacity duration-200"
                />
              );
            })}

          {/* Crisp Steel Spider Wire Overlay */}
          <g fill="none" stroke="#090d16" strokeWidth="1.25" pointerEvents="none">
            <circle cx={CX} cy={CY} r={R_DOUBLE} />
            <circle cx={CX} cy={CY} r={R_OUTER_SINGLE} />
            <circle cx={CX} cy={CY} r={R_TRIPLE} />
            <circle cx={CX} cy={CY} r={R_INNER_SINGLE} />
            <circle cx={CX} cy={CY} r={R_SBULL} />
            <circle cx={CX} cy={CY} r={R_DBULL} />
            {SECTOR_GEOMETRY.map((g) => (
              <line
                key={`ws_${g.sec}`}
                x1={g.wireX1}
                y1={g.wireY1}
                x2={g.wireX2}
                y2={g.wireY2}
              />
            ))}
          </g>
          <g fill="none" stroke="#e2e8f0" strokeOpacity="0.42" strokeWidth="0.55" pointerEvents="none">
            <circle cx={CX} cy={CY} r={R_DOUBLE} strokeOpacity="0.58" strokeWidth="0.7" />
            <circle cx={CX} cy={CY} r={R_OUTER_SINGLE} />
            <circle cx={CX} cy={CY} r={R_TRIPLE} />
            <circle cx={CX} cy={CY} r={R_INNER_SINGLE} />
            <circle cx={CX} cy={CY} r={R_SBULL} strokeOpacity="0.5" />
            <circle cx={CX} cy={CY} r={R_DBULL} strokeOpacity="0.65" />
            {SECTOR_GEOMETRY.map((g) => (
              <line
                key={`wh_${g.sec}`}
                x1={g.wireX1}
                y1={g.wireY1}
                x2={g.wireX2}
                y2={g.wireY2}
              />
            ))}
          </g>

          {/* Subtle Inner Edge Depth Vignette */}
          <circle cx={CX} cy={CY} r={R_DOUBLE} fill={`url(#boardVignette_${uid})`} pointerEvents="none" />

          {/* Precision Dart Impact Pin Layer */}
          {viewMode === 'pins' &&
            pinMarkers.map((m, idx) => {
              const dim = selectedKey !== null && selectedKey !== m.zone;
              return (
                <g key={m.key} opacity={dim ? 0.14 : 1} className="transition-opacity duration-200">
                  {m.isHot && (
                    <circle
                      cx={m.x.toFixed(1)}
                      cy={m.y.toFixed(1)}
                      r="4.8"
                      fill="#fbbf24"
                      opacity="0.24"
                    />
                  )}
                  <motion.circle
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 0.96 }}
                    transition={{ delay: Math.min(0.32, idx * 0.012), duration: 0.18 }}
                    cx={m.x.toFixed(1)}
                    cy={m.y.toFixed(1)}
                    r={m.isHot ? 3 : 2.3}
                    fill={m.color}
                    stroke="#090d16"
                    strokeWidth="0.9"
                  />
                </g>
              );
            })}

          {/* Selected Zone Crisp Outline */}
          {selectedKey && (() => {
            const { sec, mult } = parseHitKey(selectedKey);
            if (sec === 25) {
              return mult === 2 ? (
                <circle
                  cx={CX}
                  cy={CY}
                  r={R_DBULL}
                  fill="none"
                  stroke="#fef08a"
                  strokeWidth="1.8"
                />
              ) : (
                <path
                  d={OUTER_BULL_RING_PATH}
                  fill="none"
                  fillRule="evenodd"
                  stroke="#fef08a"
                  strokeWidth="1.6"
                />
              );
            }
            const geom = SECTOR_GEOM_BY_NUM.get(sec);
            if (!geom) return null;
            if (mult === 3) {
              return (
                <path
                  d={geom.triplePath}
                  fill="none"
                  stroke="#fef08a"
                  strokeWidth="1.8"
                />
              );
            }
            if (mult === 2) {
              return (
                <path
                  d={geom.doublePath}
                  fill="none"
                  stroke="#fef08a"
                  strokeWidth="1.8"
                />
              );
            }
            return (
              <g fill="none" stroke="#fef08a" strokeWidth="1.6">
                <path d={geom.innerSinglePath} />
                <path d={geom.outerSinglePath} />
              </g>
            );
          })()}

          {entries.length === 0 && (
            <text
              x={CX}
              y={CY + 44}
              textAnchor="middle"
              fill="#64748b"
              fontSize="8.5"
              fontWeight="600"
            >
              Play {stats ? activeModeLabel : 'to'} populate heatmap
            </text>
          )}
        </svg>
      </motion.div>

      {/* Thermal Gradient Scale */}
      <div className="flex items-center gap-2.5 pt-1">
        <span className="text-[10px] font-semibold text-zinc-400">Cold</span>
        <div
          className="h-1.5 flex-1 rounded-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(14,165,233,0.45) 0%, #10b981 30%, #facc15 60%, #f97316 82%, #ef4444 100%)',
          }}
        />
        <span className="text-[10px] font-semibold text-amber-300">Peak</span>
      </div>

      {/* Top Hotspot Readouts */}
      {topZones.length > 0 ? (
        <div className="grid grid-cols-4 gap-1.5 pt-1">
          {topZones.map(([zone, count]) => {
            const pct = totalDarts > 0 ? Math.round((count / totalDarts) * 100) : 0;
            const ratio = count / maxCount;
            const isSelected = selectedKey === zone;
            return (
              <button
                key={zone}
                type="button"
                onClick={() => setSelectedKey((prev) => (prev === zone ? null : zone))}
                className={`rounded-xl px-2 py-1.5 border text-center transition-all ${
                  isSelected
                    ? 'bg-amber-500/15 border-amber-400/70'
                    : 'bg-[#16161b]/75 border-white/[0.08] hover:border-white/[0.12]'
                }`}
              >
                <div className="flex items-center justify-center gap-1">
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: thermalRgb(ratio) }}
                  />
                  <span className="text-[11px] font-bold text-white tabular-nums">
                    {formatZoneLabel(zone)}
                  </span>
                </div>
                <div className="text-[10px] text-zinc-400 font-semibold tabular-nums mt-0.5">
                  {count} · {pct}%
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="text-center text-[11px] text-zinc-500 pt-1">
          {stats ? `No ${activeModeLabel} hits recorded yet` : 'No hits recorded yet'}
        </div>
      )}

      {/* Clear Individual Heatmap Control */}
      {handleClearAction && totalDarts > 0 && (
        <div className="pt-2 hairline-t flex items-center justify-end gap-2">
          {confirmClear ? (
            <>
              <span className="text-[11px] text-rose-300 font-semibold mr-auto">
                {stats
                  ? selectedMode === 'all'
                    ? 'Clear all heatmaps?'
                    : `Clear ${activeModeLabel} heatmap?`
                  : 'Clear this heatmap?'}
              </span>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-1.5 rounded-lg bg-[#1c1c22] border border-white/[0.1] text-zinc-300 text-xs font-bold min-h-[36px] whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  setSelectedKey(null);
                  handleClearAction();
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold min-h-[36px] whitespace-nowrap"
              >
                Confirm
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="px-3 py-1.5 rounded-lg bg-rose-950/45 border border-rose-800/50 text-rose-300 hover:text-rose-200 text-xs font-bold min-h-[36px] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              {stats
                ? selectedMode === 'all'
                  ? 'Clear All Heatmaps'
                  : `Clear ${MODE_FILTER_OPTIONS.find((m) => m.id === selectedMode)?.label ?? 'Heatmap'}`
                : 'Clear Heatmap'}
            </button>
          )}
        </div>
      )}
    </div>
  );
});
