import type { CSSProperties } from 'react';
import { BOARD_SECTORS } from './constants';
import { mergeHitMaps } from './engine';
import { createEmptyHitMap } from './storage';
import type { HitMap, PreferredDouble } from './types';

export type PracticeKind = 'checkout' | 'doubles_clock' | 'scoring';
export type CheckoutRangeId = '41-100' | '101-170' | 'all' | 'custom' | '121' | 'catch40';
export type ScoringDrillId =
  | '100at20'
  | '50at19'
  | '50atbull'
  | '99at201918'
  | 'sprint30'
  | 'custom';

export interface DoubleOption {
  token: string;
  label: string;
  base: number;
  mult: 2;
}

export interface ScoringDrillPreset {
  id: ScoringDrillId;
  label: string;
  shortLabel: string;
  desc: string;
  totalDarts: number;
  targets: number[]; // length 1 for fixed target, 3 for 99@20/19/18, empty for open X01 sprint
}

export interface PracticeCheckoutAttemptLog {
  target: number;
  hit: boolean;
  darts: number;
  labels: string[];
  points?: number;
}

export interface PracticeSessionDetails {
  dartsThrown: number;
  totalPoints?: number;
  // Checkout stats
  drillMode?: CheckoutRangeId;
  attempts?: number;
  hits?: number;
  bestStreak?: number;
  highestOut?: number;
  peakTarget?: number;
  catch40Score?: number;
  catch40Cleared?: number;
  avgDartsPerOut?: string;
  busts?: number;
  completedTargets?: PracticeCheckoutAttemptLog[];
  // Doubles & Doubles Clock stats
  perTarget?: Array<{ token: string; hits: number; darts: number }>;
  inputStyle?: 'quick' | 'dart';
  includeBull?: boolean;
  firstDartHits?: number;
  avgDartsPerDouble?: string;
  worstDouble?: { token: string; darts: number } | null;
  // Scoring drill stats
  avg3?: number;
  accuracyPct?: number;
  targetHits?: number;
  triples?: number;
  doubles?: number;
  innerBulls?: number;
  outerBulls?: number;
  adjacentMisses?: number;
  highTurn?: number;
  c180?: number;
  c140?: number;
  c100?: number;
  c60?: number;
  turnScores?: number[];
}

export interface PracticeSessionRecord {
  id: string;
  timestamp: number;
  date: string;
  playerId: string;
  playerName: string;
  playerColor: string;
  kind: PracticeKind;
  title: string;
  primaryMetric: string;
  secondaryMetric: string;
  summary: string;
  hitMap?: HitMap;
  details?: PracticeSessionDetails;
}

export interface PlayerPracticeBests {
  bestCheckoutStreak: number;
  highestCheckoutHit: number;
  best121Peak: number;
  bestCatch40Score: number;
  bestDoublesClockDarts: number | null; // D1-D20 (lower is better)
  bestDoublesClockBullDarts: number | null; // D1-D20 + Bull (lower is better)
  bestScoring3DA: Partial<Record<ScoringDrillId, number>>;
  bestScoringAccuracy: Partial<Record<ScoringDrillId, number>>;
  totalSessions: number;
}

export interface CheckoutPracticeSnapshot {
  targetStart: number;
  remaining: number;
  dartsInAttempt: number;
  visitDarts: Array<{ label: string; score: number }>;
  attemptLabels: string[];
  attempts: number;
  hits: number;
  streak: number;
  bestStreak: number;
  highestOut: number;
  peakTarget?: number;
  catch40Score?: number;
  finished?: boolean;
  totalDartsOnHits: number;
  totalDarts: number;
  busts: number;
  completedTargets: PracticeCheckoutAttemptLog[];
  hitMap: HitMap;
}

export interface DoublesClockSnapshot {
  targetIdx: number;
  triesOnTarget: number;
  totalDarts: number;
  perTarget: Array<{ token: string; hits: number; darts: number }>;
  hitMap: HitMap;
  finished: boolean;
}

export interface ScoringDrillSnapshot {
  dartsThrown: number;
  totalPoints: number;
  targetHits: number;
  innerBulls: number;
  outerBulls: number;
  triplesOnTarget: number;
  doublesOnTarget: number;
  adjacentMisses: number;
  c180: number;
  c140: number;
  c100: number;
  c60: number;
  highTurn: number;
  visitDarts: Array<{ label: string; score: number }>;
  turnScores: number[];
  hitMap: HitMap;
  finished: boolean;
}

export interface SavedPracticeEntry {
  id: string;
  label: string;
  progressLabel: string;
  playerId: string;
  playerName: string;
  playerColor: string;
  savedAt: string;
  timestamp: number;
  config: ActivePracticeConfig;
  checkoutState?: CheckoutPracticeSnapshot;
  doublesClockState?: DoublesClockSnapshot;
  doublesClockInputStyle?: 'quick' | 'dart';
  scoringState?: ScoringDrillSnapshot;
  scoringPadStyle?: 'quick' | 'keypad' | 'board';
}

export interface PracticeStore {
  sessions: PracticeSessionRecord[];
  bestsByPlayer: Record<string, PlayerPracticeBests>;
  savedPractices?: SavedPracticeEntry[];
}

export interface ActivePracticeConfig {
  kind: PracticeKind;
  playerId: string;
  // Checkout Practice
  checkoutRange: CheckoutRangeId;
  checkoutCustomTarget: number;
  checkoutDartsPerAttempt: 3 | 6 | 0; // 0 = unlimited
  // Doubles Around the Clock
  doublesClockIncludeBull: boolean;
  // Scoring Drills
  scoringDrill: ScoringDrillId;
  scoringCustomTarget?: number; // 1–20 or 25 (Bull)
  scoringCustomDarts?: 51 | 99;
}

export const PRACTICE_STORAGE_KEY = 'wicksy_practice_v1';
export const ACTIVE_PRACTICE_STORAGE_KEY = 'wicksy_active_practice_v1';

export function getPracticeConfigLabel(config: ActivePracticeConfig): string {
  if (config.kind === 'checkout') {
    if (config.checkoutRange === '121') return '121 Checkout Ladder';
    if (config.checkoutRange === 'catch40') return 'Catch 40 (61–100)';
    return `Checkout Practice (${
      config.checkoutRange === 'custom' ? config.checkoutCustomTarget : config.checkoutRange
    })`;
  }
  if (config.kind === 'doubles_clock') {
    return config.doublesClockIncludeBull ? 'Doubles Clock (D1–D20 + Bull)' : 'Doubles Clock (D1–D20)';
  }
  return resolveScoringDrillPreset(config).label;
}

export const BOGEY_CHECKOUTS = new Set([159, 162, 163, 165, 166, 168, 169]);

export function isValidCheckoutTarget(score: number): boolean {
  if (!Number.isInteger(score)) return false;
  if (score < 2 || score > 170) return false;
  return !BOGEY_CHECKOUTS.has(score);
}

export function step121Target(current: number, hit: boolean): number {
  if (hit) {
    let next = current + 1;
    while (next <= 170 && BOGEY_CHECKOUTS.has(next)) {
      next += 1;
    }
    return next > 170 ? 170 : next;
  }
  let next = current - 1;
  while (next > 121 && BOGEY_CHECKOUTS.has(next)) {
    next -= 1;
  }
  return Math.max(121, next);
}

export function getCatch40Points(darts: number, hit: boolean): number {
  if (!hit) return 0;
  if (darts <= 2) return 3;
  if (darts === 3) return 2;
  return 1;
}

export function pickRandomCheckoutTarget(range: CheckoutRangeId, prev?: number): number {
  if (range === '121') return 121;
  if (range === 'catch40') return 61;
  let min = 41;
  let max = 170;
  if (range === '41-100') {
    min = 41;
    max = 100;
  } else if (range === '101-170') {
    min = 101;
    max = 170;
  }
  const pool: number[] = [];
  for (let s = min; s <= max; s++) {
    if (!BOGEY_CHECKOUTS.has(s) && s !== prev) pool.push(s);
  }
  if (pool.length === 0) return prev ?? 40;
  return pool[Math.floor(Math.random() * pool.length)];
}

export const KEY_DOUBLE_TOKENS = ['D20', 'D16', 'D10', 'D8', 'D12', 'D18', 'D4', 'BULL'] as const;

export const ALL_DOUBLE_TOKENS: string[] = [
  ...Array.from({ length: 20 }, (_, i) => `D${i + 1}`),
  'BULL',
];

export function parseDoubleToken(token: string): DoubleOption {
  if (token === 'BULL') {
    return { token: 'BULL', label: 'Bull', base: 25, mult: 2 };
  }
  const num = Math.max(1, Math.min(20, Number(token.replace(/^D/i, '')) || 20));
  return { token: `D${num}`, label: `D${num}`, base: num, mult: 2 };
}

export function getDoublesClockPool(includeBull: boolean): DoubleOption[] {
  const tokens = includeBull
    ? ALL_DOUBLE_TOKENS
    : Array.from({ length: 20 }, (_, i) => `D${i + 1}`);
  return tokens.map(parseDoubleToken);
}

export const SCORING_DRILL_PRESETS: ScoringDrillPreset[] = [
  {
    id: '100at20',
    label: '99 Darts at 20',
    shortLabel: '99 @ 20',
    desc: 'Classic benchmark: 99 darts (33 turns) chasing 20s, trebles & 3DA',
    totalDarts: 99,
    targets: [20],
  },
  {
    id: '50at19',
    label: '51 Darts at 19',
    shortLabel: '51 @ 19',
    desc: '17 turns of cover-shot consistency & T19 grouping',
    totalDarts: 51,
    targets: [19],
  },
  {
    id: '50atbull',
    label: '51 Darts at Bull',
    shortLabel: '51 @ Bull',
    desc: '17 turns of outer 25 & inner bullseye accuracy',
    totalDarts: 51,
    targets: [25],
  },
  {
    id: '99at201918',
    label: '99 Darts at 20 · 19 · 18',
    shortLabel: '99 · 20/19/18',
    desc: '33 darts each at 20, 19, and 18 in one session',
    totalDarts: 99,
    targets: [20, 19, 18],
  },
  {
    id: 'sprint30',
    label: '10-Visit Scoring Sprint',
    shortLabel: '30-Dart Sprint',
    desc: '30 darts open scoring to post your highest 3-dart average',
    totalDarts: 30,
    targets: [],
  },
  {
    id: 'custom',
    label: 'Custom Target Drill',
    shortLabel: 'Custom',
    desc: 'Pick any number (1–20 or Bull) with 51 or 99 darts',
    totalDarts: 99,
    targets: [20],
  },
];

export function getAdjacentBoardNumbers(target: number): [number, number] {
  const idx = BOARD_SECTORS.indexOf(target as (typeof BOARD_SECTORS)[number]);
  if (idx === -1) return [5, 1];
  const ccw = BOARD_SECTORS[(idx - 1 + BOARD_SECTORS.length) % BOARD_SECTORS.length];
  const cw = BOARD_SECTORS[(idx + 1) % BOARD_SECTORS.length];
  // Display visually left-to-right as seen face-on on a standard dartboard
  return idx >= 5 && idx <= 14 ? [cw, ccw] : [ccw, cw];
}

export function resolveScoringDrillPreset(
  config: Pick<ActivePracticeConfig, 'scoringDrill' | 'scoringCustomTarget' | 'scoringCustomDarts'>
): ScoringDrillPreset {
  if (config.scoringDrill !== 'custom') {
    return getScoringDrillPreset(config.scoringDrill);
  }
  const rawTarget = config.scoringCustomTarget;
  const target =
    rawTarget === 25 || (typeof rawTarget === 'number' && rawTarget >= 1 && rawTarget <= 20)
      ? rawTarget
      : 20;
  const darts: 51 | 99 = config.scoringCustomDarts === 51 ? 51 : 99;
  const turns = darts / 3;
  const targetName = target === 25 ? 'Bull' : String(target);
  return {
    id: 'custom',
    label: `${darts} Darts at ${targetName}`,
    shortLabel: `${darts} @ ${targetName}`,
    desc:
      target === 25
        ? `${turns} turns of outer 25 & inner bullseye accuracy`
        : `${turns} turns chasing ${targetName}s, trebles & adjacent drift`,
    totalDarts: darts,
    targets: [target],
  };
}

const LEGACY_SCORING_DRILL_TITLES: Record<string, ScoringDrillId> = {
  '100 Darts at 20': '100at20',
  '50 Darts at 19': '50at19',
  '50 Darts at Bull': '50atbull',
};

export function matchScoringDrillPresetByTitle(title: string): ScoringDrillPreset | undefined {
  const exact = SCORING_DRILL_PRESETS.find((p) => p.label === title);
  if (exact) return exact;
  const legacyId = LEGACY_SCORING_DRILL_TITLES[title];
  if (legacyId) return SCORING_DRILL_PRESETS.find((p) => p.id === legacyId);
  if (/^(51|99) Darts at ([1-9]|1[0-9]|20|Bull)$/.test(title)) {
    return SCORING_DRILL_PRESETS.find((p) => p.id === 'custom');
  }
  return undefined;
}

export function getScoringDrillPreset(id: ScoringDrillId): ScoringDrillPreset {
  return SCORING_DRILL_PRESETS.find((d) => d.id === id) ?? SCORING_DRILL_PRESETS[0];
}

export function isActivePracticeKind(kind: unknown): kind is PracticeKind {
  return kind === 'checkout' || kind === 'doubles_clock' || kind === 'scoring';
}

export function createEmptyPracticeBests(): PlayerPracticeBests {
  return {
    bestCheckoutStreak: 0,
    highestCheckoutHit: 0,
    best121Peak: 0,
    bestCatch40Score: 0,
    bestDoublesClockDarts: null,
    bestDoublesClockBullDarts: null,
    bestScoring3DA: {},
    bestScoringAccuracy: {},
    totalSessions: 0,
  };
}

export function computePracticeBestsFromSessions(
  sessions: PracticeSessionRecord[]
): Record<string, PlayerPracticeBests> {
  const bestsByPlayer: Record<string, PlayerPracticeBests> = {};

  for (const s of sessions) {
    if (!isActivePracticeKind(s.kind)) continue;
    const pid = s.playerId;
    if (!pid) continue;
    const existing = bestsByPlayer[pid] ?? createEmptyPracticeBests();
    existing.totalSessions += 1;

    const d = s.details;
    if (d) {
      if (s.kind === 'checkout') {
        if (typeof d.bestStreak === 'number' && d.bestStreak > existing.bestCheckoutStreak) {
          existing.bestCheckoutStreak = d.bestStreak;
        }
        if (typeof d.highestOut === 'number' && d.highestOut > existing.highestCheckoutHit) {
          existing.highestCheckoutHit = d.highestOut;
        }
        if (typeof d.peakTarget === 'number' && d.peakTarget > existing.best121Peak) {
          existing.best121Peak = d.peakTarget;
        }
        if (typeof d.catch40Score === 'number' && d.catch40Score > existing.bestCatch40Score) {
          existing.bestCatch40Score = d.catch40Score;
        }
      } else if (s.kind === 'doubles_clock' && d.dartsThrown > 0) {
        if (d.includeBull) {
          if (
            existing.bestDoublesClockBullDarts === null ||
            d.dartsThrown < existing.bestDoublesClockBullDarts
          ) {
            existing.bestDoublesClockBullDarts = d.dartsThrown;
          }
        } else if (
          existing.bestDoublesClockDarts === null ||
          d.dartsThrown < existing.bestDoublesClockDarts
        ) {
          existing.bestDoublesClockDarts = d.dartsThrown;
        }
      } else if (s.kind === 'scoring') {
        const matched = matchScoringDrillPresetByTitle(s.title);
        if (matched) {
          if (typeof d.avg3 === 'number' && d.avg3 > 0) {
            existing.bestScoring3DA[matched.id] = Math.max(
              existing.bestScoring3DA[matched.id] || 0,
              d.avg3
            );
          }
          if (typeof d.accuracyPct === 'number' && d.accuracyPct > 0) {
            existing.bestScoringAccuracy[matched.id] = Math.max(
              existing.bestScoringAccuracy[matched.id] || 0,
              d.accuracyPct
            );
          }
        }
      }
    }

    bestsByPlayer[pid] = existing;
  }

  return bestsByPlayer;
}

export function loadPracticeStore(): PracticeStore {
  try {
    const raw = window.localStorage.getItem(PRACTICE_STORAGE_KEY);
    if (!raw) return { sessions: [], bestsByPlayer: {}, savedPractices: [] };
    const parsed = JSON.parse(raw) as Partial<PracticeStore>;
    const sessions = Array.isArray(parsed.sessions)
      ? parsed.sessions.filter((s) => s && isActivePracticeKind(s.kind))
      : [];
    const savedPractices = Array.isArray(parsed.savedPractices)
      ? parsed.savedPractices.filter((sp) => sp && sp.config && isActivePracticeKind(sp.config.kind))
      : [];
    return {
      sessions,
      bestsByPlayer: computePracticeBestsFromSessions(sessions),
      savedPractices,
    };
  } catch {
    return { sessions: [], bestsByPlayer: {}, savedPractices: [] };
  }
}

export function persistPracticeStore(store: PracticeStore): void {
  try {
    window.localStorage.setItem(PRACTICE_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage errors
  }
}

export function loadActivePracticeDraft(): SavedPracticeEntry | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_PRACTICE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedPracticeEntry | null;
    if (!parsed || !parsed.config || !parsed.id || !isActivePracticeKind(parsed.config.kind)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function persistActivePracticeDraft(draft: SavedPracticeEntry | null): void {
  try {
    if (!draft) {
      window.localStorage.removeItem(ACTIVE_PRACTICE_STORAGE_KEY);
    } else {
      window.localStorage.setItem(ACTIVE_PRACTICE_STORAGE_KEY, JSON.stringify(draft));
    }
  } catch {
    // ignore storage errors
  }
}

export function savePracticeProgressToStore(
  prev: PracticeStore,
  entry: SavedPracticeEntry
): PracticeStore {
  const currentSaved = Array.isArray(prev.savedPractices) ? prev.savedPractices : [];
  const nextSaved = [entry, ...currentSaved.filter((s) => s.id !== entry.id)].slice(0, 20);
  const next: PracticeStore = {
    ...prev,
    savedPractices: nextSaved,
  };
  persistPracticeStore(next);
  return next;
}

export function deleteSavedPracticeFromStore(
  prev: PracticeStore,
  saveId: string
): PracticeStore {
  const currentSaved = Array.isArray(prev.savedPractices) ? prev.savedPractices : [];
  const next: PracticeStore = {
    ...prev,
    savedPractices: currentSaved.filter((s) => s.id !== saveId),
  };
  persistPracticeStore(next);
  return next;
}

export function recordPracticeSession(
  prev: PracticeStore,
  record: PracticeSessionRecord,
  bestPatch: Partial<PlayerPracticeBests> & {
    scoringDrillId?: ScoringDrillId;
    scoring3DA?: number;
    scoringAccuracy?: number;
  },
  completedSaveId?: string
): PracticeStore {
  const existing = prev.bestsByPlayer[record.playerId] ?? createEmptyPracticeBests();
  const minPositive = (a: number | null | undefined, b: number | null | undefined): number | null => {
    const validA = typeof a === 'number' && a > 0 ? a : null;
    const validB = typeof b === 'number' && b > 0 ? b : null;
    if (validA !== null && validB !== null) return Math.min(validA, validB);
    return validA ?? validB;
  };

  const nextBest: PlayerPracticeBests = {
    bestCheckoutStreak: Math.max(
      existing.bestCheckoutStreak || 0,
      bestPatch.bestCheckoutStreak ?? 0
    ),
    highestCheckoutHit: Math.max(
      existing.highestCheckoutHit || 0,
      bestPatch.highestCheckoutHit ?? 0
    ),
    best121Peak: Math.max(
      existing.best121Peak || 0,
      bestPatch.best121Peak ?? 0
    ),
    bestCatch40Score: Math.max(
      existing.bestCatch40Score || 0,
      bestPatch.bestCatch40Score ?? 0
    ),
    bestDoublesClockDarts: minPositive(
      existing.bestDoublesClockDarts,
      bestPatch.bestDoublesClockDarts
    ),
    bestDoublesClockBullDarts: minPositive(
      existing.bestDoublesClockBullDarts,
      bestPatch.bestDoublesClockBullDarts
    ),
    bestScoring3DA: { ...(existing.bestScoring3DA || {}) },
    bestScoringAccuracy: { ...(existing.bestScoringAccuracy || {}) },
    totalSessions: (existing.totalSessions || 0) + 1,
  };

  if (bestPatch.scoringDrillId) {
    if (typeof bestPatch.scoring3DA === 'number') {
      nextBest.bestScoring3DA[bestPatch.scoringDrillId] = Math.max(
        nextBest.bestScoring3DA[bestPatch.scoringDrillId] || 0,
        bestPatch.scoring3DA
      );
    }
    if (typeof bestPatch.scoringAccuracy === 'number') {
      nextBest.bestScoringAccuracy[bestPatch.scoringDrillId] = Math.max(
        nextBest.bestScoringAccuracy[bestPatch.scoringDrillId] || 0,
        bestPatch.scoringAccuracy
      );
    }
  }

  const currentSaved = Array.isArray(prev.savedPractices) ? prev.savedPractices : [];
  const next: PracticeStore = {
    sessions: [record, ...prev.sessions].slice(0, 200),
    bestsByPlayer: {
      ...prev.bestsByPlayer,
      [record.playerId]: nextBest,
    },
    savedPractices: completedSaveId
      ? currentSaved.filter((s) => s.id !== completedSaveId)
      : currentSaved,
  };
  persistPracticeStore(next);
  return next;
}

export function reassignPracticeSessionPlayer(
  prev: PracticeStore,
  sessionId: string,
  newPlayer: { id: string; name: string; color: string }
): PracticeStore {
  const sessions = prev.sessions.map((s) =>
    s.id === sessionId
      ? {
          ...s,
          playerId: newPlayer.id,
          playerName: newPlayer.name,
          playerColor: newPlayer.color,
        }
      : s
  );
  const next: PracticeStore = {
    ...prev,
    sessions,
    bestsByPlayer: computePracticeBestsFromSessions(sessions),
  };
  persistPracticeStore(next);
  return next;
}

export function deletePracticeSessionFromStore(
  prev: PracticeStore,
  sessionId: string
): PracticeStore {
  const sessions = prev.sessions.filter((s) => s.id !== sessionId);
  const next: PracticeStore = {
    ...prev,
    sessions,
    bestsByPlayer: computePracticeBestsFromSessions(sessions),
  };
  persistPracticeStore(next);
  return next;
}

export function clearPracticeHistoryFromStore(): PracticeStore {
  const next: PracticeStore = {
    sessions: [],
    bestsByPlayer: {},
    savedPractices: [],
  };
  persistPracticeStore(next);
  return next;
}

export function buildPracticeHeatmap(
  sessions: PracticeSessionRecord[],
  playerId: string | 'all' = 'all',
  kind: PracticeKind | 'all' = 'all'
): HitMap {
  let acc = createEmptyHitMap();
  for (const s of sessions) {
    if (s.kind === 'doubles_clock') continue;
    if (playerId !== 'all' && s.playerId !== playerId) continue;
    if (kind !== 'all' && s.kind !== kind) continue;
    if (s.hitMap && s.hitMap.totalDarts > 0) {
      acc = mergeHitMaps(acc, s.hitMap);
    }
  }
  return acc;
}

export function getSuggestedCheckoutTarget(
  score: number,
  prefDouble: PreferredDouble
): string {
  if (score === 50) return 'BULL';
  if (score <= 40 && score % 2 === 0) return `D${score / 2}`;
  if (prefDouble !== 'any') return prefDouble;
  return 'D20';
}

function parseHexRgb(hex?: string): [number, number, number] {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [16, 185, 129];
}

export function getPlayerColorPalette(hex?: string) {
  const [r, g, b] = parseHexRgb(hex);
  const tr = Math.round(r + (255 - r) * 0.24);
  const tg = Math.round(g + (255 - g) * 0.24);
  const tb = Math.round(b + (255 - b) * 0.24);
  const base = `rgb(${r}, ${g}, ${b})`;
  const text = `rgb(${tr}, ${tg}, ${tb})`;
  const soft = `rgba(${r}, ${g}, ${b}, 0.16)`;
  const border = `rgba(${r}, ${g}, ${b}, 0.42)`;
  const glow = `rgba(${r}, ${g}, ${b}, 0.22)`;
  const wash = `linear-gradient(135deg, rgba(${r}, ${g}, ${b}, 0.18) 0%, rgba(19, 19, 23, 0.96) 62%, #131317 100%)`;

  return {
    base,
    text,
    soft,
    border,
    glow,
    wash,
    cardStyle: {
      background: wash,
      borderColor: border,
      borderLeftWidth: '4px',
      borderLeftColor: base,
    } as CSSProperties,
    cssVars: {
      '--accent': base,
      '--accent-hover': text,
      '--accent-text': text,
      '--accent-soft': soft,
      '--accent-border': border,
      '--accent-glow': glow,
      '--accent-glow-strong': `rgba(${r}, ${g}, ${b}, 0.4)`,
    } as CSSProperties,
  };
}

