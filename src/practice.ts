import type { CSSProperties } from 'react';
import { BOARD_SECTORS } from './constants';
import { mergeHitMaps } from './engine';
import { createEmptyHitMap } from './storage';
import type { HitMap, PreferredDouble } from './types';

export type PracticeKind = 'daily_practice' | 'daily_combine' | 'checkout' | 'doubles_clock' | 'scoring';
export type DailyCombineTierId =
  | 'White'
  | 'Purple'
  | 'Yellow'
  | 'Green'
  | 'Blue'
  | 'Red'
  | 'Black'
  | 'Gold';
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
  // Daily Combine (JDC 57-dart Benchmark Test) stats
  combineTier?: DailyCombineTierId;
  shanghai1Score?: number;
  doublesScore?: number;
  shanghai2Score?: number;
  doublesHit?: number;
  bullHit?: number;
  shanghaisHit?: number;
  // Daily Practice (3-stage routine) stats
  stage1Target?: 20 | 19;
  stage1Points?: number;
  stage1Avg3?: number;
  stage1Trebles?: number;
  stage1TreblePct?: number;
  stage2Darts?: number;
  stage2FirstHits?: number;
  stage3Mode?: 'standard' | 'random';
  stage3Score?: number;
  stage3Cleared?: number;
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
  bestDailyCombineScore: number | null;
  bestDailyCombineTier: DailyCombineTierId | null;
  bestDailyPracticeScoring3DA: number | null;
  bestDailyPracticeCheckoutScore: number | null;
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

export interface DailyCombineDartLog {
  base: number;
  mult: 0 | 1 | 2 | 3;
  points: number;
}

export interface DailyCombineSnapshot {
  dartsThrown: number; // 0..57
  shanghai1Score: number;
  doublesScore: number;
  shanghai2Score: number;
  totalScore: number;
  doublesHit: number;
  bullHit: number;
  shanghaisHit: number;
  visitMults: Array<0 | 1 | 2 | 3>; // resets every 3 darts in Shanghai blocks
  perTarget: Array<{ token: string; hits: number; darts: number }>; // 21 doubles + bull
  turnScores: number[]; // 12 Shanghai visit scores
  lastShanghaiBonusAt: number | null; // dartIndex where bonus fired
  hitMap: HitMap;
  finished: boolean;
}

export interface DailyPracticeSnapshot {
  stage: 1 | 2 | 3;
  // Stage 1: Power Scoring (30 darts at 20 or 19)
  s1Target: 20 | 19;
  s1DartsThrown: number; // 0..30
  s1Points: number;
  s1Trebles: number;
  s1Doubles: number;
  s1Singles: number;
  s1Misses: number;
  s1VisitDarts: Array<{ mult: 0 | 1 | 2 | 3; points: number }>;
  s1TurnScores: number[];
  // Stage 2: Doubles Clock (reuses exact DoublesClockSnapshot)
  s2IncludeBull: boolean;
  s2State: DoublesClockSnapshot;
  // Stage 3: Checkout Ladder (10 targets, 3 darts each)
  s3Mode: 'standard' | 'random';
  s3Targets: number[];
  s3TargetIdx: number; // 0..9
  s3Remaining: number;
  s3DartsInAttempt: number; // 0..2
  s3VisitDarts: Array<{ label: string; score: number }>;
  s3Score: number; // 0..30
  s3Cleared: number; // 0..10
  s3TotalDarts: number;
  s3CompletedTargets: PracticeCheckoutAttemptLog[];
  // Shared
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
  dailyCombineState?: DailyCombineSnapshot;
  dailyPracticeState?: DailyPracticeSnapshot;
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
  // Daily Practice Mode (3-stage routine)
  dailyPracticeTarget?: 20 | 19;
  dailyPracticeIncludeBull?: boolean;
  dailyPracticeCheckoutMode?: 'standard' | 'random';
}

export const PRACTICE_STORAGE_KEY = 'wicksy_practice_v1';
export const ACTIVE_PRACTICE_STORAGE_KEY = 'wicksy_active_practice_v1';

export function getPracticeConfigLabel(config: ActivePracticeConfig): string {
  if (config.kind === 'daily_practice') {
    const t = config.dailyPracticeTarget === 19 ? 19 : 20;
    return `Daily Practice (Power ${t})`;
  }
  if (config.kind === 'daily_combine') {
    return 'JDC Benchmark Test';
  }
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

export interface DailyCombineTierMeta {
  id: DailyCombineTierId;
  min: number;
  max: number | null;
  hex: string;
  swatchHex: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}

export const DAILY_COMBINE_TOTAL_DARTS = 57;
export const DAILY_COMBINE_MAX_SCORE = 3380;

export const DAILY_COMBINE_TIERS: DailyCombineTierMeta[] = [
  { id: 'White', min: 0, max: 149, hex: '#f4f4f5', swatchHex: '#f4f4f5', bgClass: 'bg-zinc-100/20', textClass: 'text-white', borderClass: 'border-zinc-200/75' },
  { id: 'Purple', min: 150, max: 299, hex: '#c084fc', swatchHex: '#a855f7', bgClass: 'bg-purple-500/25', textClass: 'text-purple-200', borderClass: 'border-purple-400/75' },
  { id: 'Yellow', min: 300, max: 449, hex: '#facc15', swatchHex: '#eab308', bgClass: 'bg-yellow-400/25', textClass: 'text-yellow-200', borderClass: 'border-yellow-300/75' },
  { id: 'Green', min: 450, max: 599, hex: '#34d399', swatchHex: '#10b981', bgClass: 'bg-emerald-500/25', textClass: 'text-emerald-200', borderClass: 'border-emerald-400/75' },
  { id: 'Blue', min: 600, max: 699, hex: '#38bdf8', swatchHex: '#0ea5e9', bgClass: 'bg-sky-500/25', textClass: 'text-sky-200', borderClass: 'border-sky-400/75' },
  { id: 'Red', min: 700, max: 849, hex: '#fb7185', swatchHex: '#f43f5e', bgClass: 'bg-rose-500/25', textClass: 'text-rose-200', borderClass: 'border-rose-400/75' },
  { id: 'Black', min: 850, max: 1249, hex: '#e4e4e7', swatchHex: '#09090b', bgClass: 'bg-zinc-950/95', textClass: 'text-white', borderClass: 'border-zinc-300/75' },
  { id: 'Gold', min: 1250, max: null, hex: '#fbbf24', swatchHex: '#f59e0b', bgClass: 'bg-amber-400/25', textClass: 'text-amber-200', borderClass: 'border-amber-300/80' },
];

export type DailyCombineDartSpec =
  | {
      dartIndex: number;
      stage: 1 | 3;
      stageLabel: 'Shanghai 10–15' | 'Shanghai 15–20';
      targetNumber: number;
      token: string;
      visitDart: 1 | 2 | 3;
      visitIndex: number; // 0..5 within stage
    }
  | {
      dartIndex: number;
      stage: 2;
      stageLabel: 'Doubles D1–D20 + Bull';
      targetNumber: number; // 1..20 or 25
      token: string; // 'D1'..'D20' | 'BULL'
      doubleIdx: number; // 0..20
    };

export const DAILY_COMBINE_TARGETS: DailyCombineDartSpec[] = (() => {
  const list: DailyCombineDartSpec[] = [];
  let idx = 0;
  // Stage 1: Shanghai 10–15 (18 darts)
  for (let v = 0; v < 6; v++) {
    const num = 10 + v;
    for (let d = 1; d <= 3; d++) {
      list.push({
        dartIndex: idx++,
        stage: 1,
        stageLabel: 'Shanghai 10–15',
        targetNumber: num,
        token: String(num),
        visitDart: d as 1 | 2 | 3,
        visitIndex: v,
      });
    }
  }
  // Stage 2: Doubles D1–D20 + Bull (21 darts)
  for (let i = 0; i < 20; i++) {
    list.push({
      dartIndex: idx++,
      stage: 2,
      stageLabel: 'Doubles D1–D20 + Bull',
      targetNumber: i + 1,
      token: `D${i + 1}`,
      doubleIdx: i,
    });
  }
  list.push({
    dartIndex: idx++,
    stage: 2,
    stageLabel: 'Doubles D1–D20 + Bull',
    targetNumber: 25,
    token: 'BULL',
    doubleIdx: 20,
  });
  // Stage 3: Shanghai 15–20 (18 darts)
  for (let v = 0; v < 6; v++) {
    const num = 15 + v;
    for (let d = 1; d <= 3; d++) {
      list.push({
        dartIndex: idx++,
        stage: 3,
        stageLabel: 'Shanghai 15–20',
        targetNumber: num,
        token: String(num),
        visitDart: d as 1 | 2 | 3,
        visitIndex: v,
      });
    }
  }
  return list;
})();

export function getDailyCombineTier(score: number): DailyCombineTierMeta {
  for (let i = DAILY_COMBINE_TIERS.length - 1; i >= 0; i--) {
    if (score >= DAILY_COMBINE_TIERS[i].min) return DAILY_COMBINE_TIERS[i];
  }
  return DAILY_COMBINE_TIERS[0];
}

export function getDailyCombineSessionTier(session: PracticeSessionRecord): DailyCombineTierMeta | null {
  if (session.kind !== 'daily_combine') return null;
  const id = session.details?.combineTier;
  if (id) {
    const byId = DAILY_COMBINE_TIERS.find((t) => t.id === id);
    if (byId) return byId;
  }
  if (typeof session.details?.totalPoints === 'number') {
    return getDailyCombineTier(session.details.totalPoints);
  }
  const parsed = Number.parseInt(session.primaryMetric, 10);
  return Number.isFinite(parsed) ? getDailyCombineTier(parsed) : DAILY_COMBINE_TIERS[0];
}

export function isLinkedDailyDoublesClockSession(session: PracticeSessionRecord): boolean {
  return (
    session.kind === 'doubles_clock' &&
    Boolean(
      session.summary?.includes('(Daily Practice)') ||
        session.secondaryMetric?.endsWith('· Daily')
    )
  );
}

export function getNextDailyCombineTier(score: number): {
  current: DailyCombineTierMeta;
  next: DailyCombineTierMeta | null;
  pointsNeeded: number;
  progressPct: number;
} {
  const current = getDailyCombineTier(score);
  const idx = DAILY_COMBINE_TIERS.findIndex((t) => t.id === current.id);
  const next = idx < DAILY_COMBINE_TIERS.length - 1 ? DAILY_COMBINE_TIERS[idx + 1] : null;
  if (!next) {
    return { current, next: null, pointsNeeded: 0, progressPct: 100 };
  }
  const span = Math.max(1, next.min - current.min);
  const progressPct = Math.max(0, Math.min(100, Math.round(((score - current.min) / span) * 100)));
  return {
    current,
    next,
    pointsNeeded: Math.max(0, next.min - score),
    progressPct,
  };
}

export function createEmptyDailyCombineSnapshot(): DailyCombineSnapshot {
  return {
    dartsThrown: 0,
    shanghai1Score: 0,
    doublesScore: 0,
    shanghai2Score: 0,
    totalScore: 0,
    doublesHit: 0,
    bullHit: 0,
    shanghaisHit: 0,
    visitMults: [],
    perTarget: ALL_DOUBLE_TOKENS.map((token) => ({ token, hits: 0, darts: 0 })),
    turnScores: [],
    lastShanghaiBonusAt: null,
    hitMap: createEmptyHitMap(),
    finished: false,
  };
}

function toLocalDayKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDailyCombineStatus(
  sessions: PracticeSessionRecord[],
  playerId: string
): {
  doneToday: boolean;
  todayScore: number | null;
  todayCount: number;
  streakDays: number;
  lastSession: PracticeSessionRecord | null;
  prevSession: PracticeSessionRecord | null;
  deltaFromPrev: number | null;
  totalRuns: number;
} {
  const runs = sessions
    .filter((s) => s.kind === 'daily_combine' && s.playerId === playerId)
    .sort((a, b) => b.timestamp - a.timestamp);

  const daySet = new Set<string>();
  const todayKey = toLocalDayKey(Date.now());
  let todayScore: number | null = null;
  let todayCount = 0;

  for (const s of runs) {
    const key = toLocalDayKey(s.timestamp);
    daySet.add(key);
    if (key === todayKey) {
      todayCount += 1;
      const pts = s.details?.totalPoints;
      if (typeof pts === 'number' && (todayScore === null || pts > todayScore)) {
        todayScore = pts;
      }
    }
  }

  let streakDays = 0;
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  if (!daySet.has(toLocalDayKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (daySet.has(toLocalDayKey(cursor.getTime()))) {
    streakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const lastSession = runs[0] ?? null;
  const prevSession = runs[1] ?? null;
  const lastPts = lastSession?.details?.totalPoints;
  const prevPts = prevSession?.details?.totalPoints;
  const deltaFromPrev =
    typeof lastPts === 'number' && typeof prevPts === 'number' ? lastPts - prevPts : null;

  return {
    doneToday: todayCount > 0,
    todayScore,
    todayCount,
    streakDays,
    lastSession,
    prevSession,
    deltaFromPrev,
    totalRuns: runs.length,
  };
}

export function getDaysSinceLastBenchmark(
  sessions: PracticeSessionRecord[],
  playerId: string
): number | null {
  const runs = sessions
    .filter((s) => s.kind === 'daily_combine' && s.playerId === playerId)
    .sort((a, b) => b.timestamp - a.timestamp);
  if (runs.length === 0) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const last = new Date(runs[0].timestamp);
  last.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((now.getTime() - last.getTime()) / (1000 * 60 * 60 * 24)));
}

export const DAILY_PRACTICE_POWER_DARTS = 30;
export const DAILY_PRACTICE_CHECKOUT_MAX_SCORE = 30;
export const DAILY_PRACTICE_STANDARD_CHECKOUTS: number[] = [
  40, 32, 36, 50, 61, 64, 72, 81, 90, 100,
];

export function generateDailyPracticeCheckoutTargets(mode: 'standard' | 'random'): number[] {
  if (mode === 'standard') {
    return [...DAILY_PRACTICE_STANDARD_CHECKOUTS];
  }
  const pool: number[] = [];
  for (let n = 41; n <= 100; n++) {
    if (!BOGEY_CHECKOUTS.has(n)) pool.push(n);
  }
  const picked: number[] = [];
  while (picked.length < 10 && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

export function getDailyPracticeCheckoutPoints(darts: number, hit: boolean): number {
  if (!hit) return 0;
  if (darts <= 2) return 3;
  if (darts === 3) return 2;
  return 0;
}

export function createEmptyDailyPracticeSnapshot(
  s1Target: 20 | 19,
  s2IncludeBull: boolean,
  s3Mode: 'standard' | 'random'
): DailyPracticeSnapshot {
  const dcPool = getDoublesClockPool(s2IncludeBull);
  const s3Targets = generateDailyPracticeCheckoutTargets(s3Mode);
  return {
    stage: 1,
    s1Target,
    s1DartsThrown: 0,
    s1Points: 0,
    s1Trebles: 0,
    s1Doubles: 0,
    s1Singles: 0,
    s1Misses: 0,
    s1VisitDarts: [],
    s1TurnScores: [],
    s2IncludeBull,
    s2State: {
      targetIdx: 0,
      triesOnTarget: 0,
      totalDarts: 0,
      perTarget: dcPool.map((d) => ({ token: d.token, hits: 0, darts: 0 })),
      hitMap: createEmptyHitMap(),
      finished: false,
    },
    s3Mode,
    s3Targets,
    s3TargetIdx: 0,
    s3Remaining: s3Targets[0] ?? 40,
    s3DartsInAttempt: 0,
    s3VisitDarts: [],
    s3Score: 0,
    s3Cleared: 0,
    s3TotalDarts: 0,
    s3CompletedTargets: [],
    hitMap: createEmptyHitMap(),
    finished: false,
  };
}

export function getDailyPracticeStatus(
  sessions: PracticeSessionRecord[],
  playerId: string
): {
  doneToday: boolean;
  todayCount: number;
  streakDays: number;
  lastSession: PracticeSessionRecord | null;
  totalRuns: number;
} {
  const runs = sessions
    .filter((s) => s.kind === 'daily_practice' && s.playerId === playerId)
    .sort((a, b) => b.timestamp - a.timestamp);

  const daySet = new Set<string>();
  const todayKey = toLocalDayKey(Date.now());
  let todayCount = 0;

  for (const s of runs) {
    const key = toLocalDayKey(s.timestamp);
    daySet.add(key);
    if (key === todayKey) todayCount += 1;
  }

  let streakDays = 0;
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  if (!daySet.has(toLocalDayKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (daySet.has(toLocalDayKey(cursor.getTime()))) {
    streakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return {
    doneToday: todayCount > 0,
    todayCount,
    streakDays,
    lastSession: runs[0] ?? null,
    totalRuns: runs.length,
  };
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
  return (
    kind === 'daily_practice' ||
    kind === 'daily_combine' ||
    kind === 'checkout' ||
    kind === 'doubles_clock' ||
    kind === 'scoring'
  );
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
    bestDailyCombineScore: null,
    bestDailyCombineTier: null,
    bestDailyPracticeScoring3DA: null,
    bestDailyPracticeCheckoutScore: null,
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
      } else if (s.kind === 'daily_combine' && typeof d.totalPoints === 'number') {
        if (
          existing.bestDailyCombineScore === null ||
          d.totalPoints > existing.bestDailyCombineScore
        ) {
          existing.bestDailyCombineScore = d.totalPoints;
          existing.bestDailyCombineTier = d.combineTier ?? getDailyCombineTier(d.totalPoints).id;
        }
      } else if (s.kind === 'daily_practice') {
        if (
          typeof d.stage1Avg3 === 'number' &&
          (existing.bestDailyPracticeScoring3DA === null ||
            d.stage1Avg3 > existing.bestDailyPracticeScoring3DA)
        ) {
          existing.bestDailyPracticeScoring3DA = d.stage1Avg3;
        }
        if (typeof d.stage2Darts === 'number' && d.stage2Darts > 0) {
          if (d.includeBull) {
            if (
              existing.bestDoublesClockBullDarts === null ||
              d.stage2Darts < existing.bestDoublesClockBullDarts
            ) {
              existing.bestDoublesClockBullDarts = d.stage2Darts;
            }
          } else if (
            existing.bestDoublesClockDarts === null ||
            d.stage2Darts < existing.bestDoublesClockDarts
          ) {
            existing.bestDoublesClockDarts = d.stage2Darts;
          }
        }
        if (
          typeof d.stage3Score === 'number' &&
          (existing.bestDailyPracticeCheckoutScore === null ||
            d.stage3Score > existing.bestDailyPracticeCheckoutScore)
        ) {
          existing.bestDailyPracticeCheckoutScore = d.stage3Score;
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
    bestDailyCombineScore:
      typeof bestPatch.bestDailyCombineScore === 'number'
        ? existing.bestDailyCombineScore === null
          ? bestPatch.bestDailyCombineScore
          : Math.max(existing.bestDailyCombineScore, bestPatch.bestDailyCombineScore)
        : existing.bestDailyCombineScore,
    bestDailyCombineTier:
      typeof bestPatch.bestDailyCombineScore === 'number' &&
      (existing.bestDailyCombineScore === null ||
        bestPatch.bestDailyCombineScore >= existing.bestDailyCombineScore)
        ? bestPatch.bestDailyCombineTier ?? getDailyCombineTier(bestPatch.bestDailyCombineScore).id
        : existing.bestDailyCombineTier,
    bestDailyPracticeScoring3DA:
      typeof bestPatch.bestDailyPracticeScoring3DA === 'number'
        ? existing.bestDailyPracticeScoring3DA === null
          ? bestPatch.bestDailyPracticeScoring3DA
          : Math.max(existing.bestDailyPracticeScoring3DA, bestPatch.bestDailyPracticeScoring3DA)
        : existing.bestDailyPracticeScoring3DA,
    bestDailyPracticeCheckoutScore:
      typeof bestPatch.bestDailyPracticeCheckoutScore === 'number'
        ? existing.bestDailyPracticeCheckoutScore === null
          ? bestPatch.bestDailyPracticeCheckoutScore
          : Math.max(existing.bestDailyPracticeCheckoutScore, bestPatch.bestDailyPracticeCheckoutScore)
        : existing.bestDailyPracticeCheckoutScore,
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

