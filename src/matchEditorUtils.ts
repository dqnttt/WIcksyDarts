import { BERMUDA_EXTENDED_TARGETS, BERMUDA_TARGETS } from './constants';
import { formatGolfRel } from './engine';
import type {
  GameMode,
  HistoryScoreboardRow,
  MatchHistoryItem,
  ScoreWormSeriesItem,
  TurnLogEntry,
  X01LegRecord,
} from './types';

export interface ParsedDart {
  base: number;
  mult: 0 | 1 | 2 | 3;
  points: number;
  label: string;
  isMiss: boolean;
}

export function formatDartLabel(base: number, mult: 1 | 2 | 3): string {
  if (base <= 0) return 'MISS';
  if (base === 25) return mult === 2 ? 'BULL' : '25';
  if (mult === 3) return `T${base}`;
  if (mult === 2) return `D${base}`;
  return String(base);
}

export function parseDartLabel(raw: string): ParsedDart {
  const s = (raw || '').trim().toUpperCase();
  if (!s || s === 'MISS' || s === 'M' || s === '0' || s === '-') {
    return { base: 0, mult: 0, points: 0, label: 'MISS', isMiss: true };
  }
  if (s === 'BULL' || s === 'DBULL' || s === 'D25' || s === 'IBULL' || s === '50') {
    return { base: 25, mult: 2, points: 50, label: 'BULL', isMiss: false };
  }
  if (s === 'SBULL' || s === 'OBULL' || s === 'S25' || s === '25') {
    return { base: 25, mult: 1, points: 25, label: '25', isMiss: false };
  }
  const m = s.match(/^([SDT])(\d{1,2})$/);
  if (m) {
    const mult: 1 | 2 | 3 = m[1] === 'T' ? 3 : m[1] === 'D' ? 2 : 1;
    const base = parseInt(m[2], 10);
    if (base >= 1 && base <= 20) {
      return { base, mult, points: base * mult, label: formatDartLabel(base, mult), isMiss: false };
    }
  }
  const num = parseInt(s, 10);
  if (Number.isFinite(num) && num >= 1 && num <= 20) {
    return { base: num, mult: 1, points: num, label: String(num), isMiss: false };
  }
  return { base: 0, mult: 0, points: 0, label: s, isMiss: true };
}

export interface EditablePlayerSlot {
  slotKey: string;
  origId: string;
  playerId: string;
  name: string;
  color: string;
  scoreText: string;
  stats: Record<string, any>;
}

export interface EditableRoundTurn {
  darts: string[];
  total: number;
  isBust?: boolean;
  isCheckout?: boolean;
  note?: string;
  /** True when user explicitly typed a numeric round total instead of 3 darts */
  manualTotal?: boolean;
  /** True for Bermuda half-score rounds */
  isHalf?: boolean;
}

export interface EditableLegData {
  id: string;
  legNumber: number;
  setNumber: number;
  winnerSlotKey: string;
  /** rounds[roundIdx][slotKey] = EditableRoundTurn */
  rounds: Array<Record<string, EditableRoundTurn>>;
}

export const CRICKET_TARGETS = [20, 19, 18, 17, 16, 15, 25] as const;

export const MODE_STAT_FIELDS: Record<
  GameMode,
  Array<{ key: string; label: string; allowNegative?: boolean; nullable?: boolean; max?: number }>
> = {
  x01: [
    { key: 'dartsThrown', label: 'Darts' },
    { key: 'totalPointsScored', label: 'Points' },
    { key: 'first9Darts', label: 'First 9 Darts' },
    { key: 'first9Points', label: 'First 9 Pts' },
    { key: 'highestTurn', label: 'High Turn', max: 180 },
    { key: 'bestCheckout', label: 'Best Out', max: 170 },
    { key: 'bestLegDarts', label: 'Best Leg', nullable: true },
    { key: 'busts', label: 'Busts' },
    { key: 'count180', label: '180s' },
    { key: 'count140', label: '140+' },
    { key: 'count100', label: '100+' },
    { key: 'count60', label: '60+' },
    { key: 'checkoutHits', label: 'CO Hits' },
    { key: 'checkoutAttempts', label: 'CO Att' },
  ],
  cricket: [
    { key: 'pointsScored', label: 'Points' },
    { key: 'totalMarks', label: 'Marks' },
    { key: 'roundsPlayed', label: 'Rounds' },
    { key: 'dartsThrown', label: 'Darts' },
    { key: 'targetsClosed', label: 'Closed', max: 7 },
    { key: 'triples', label: 'Triples' },
    { key: 'doubles', label: 'Doubles' },
    { key: 'doubleBulls', label: 'D-Bulls' },
    { key: 'singleBulls', label: 'S-Bulls' },
  ],
  golf: [
    { key: 'totalStrokes', label: 'Strokes' },
    { key: 'holesPlayed', label: 'Holes', max: 36 },
    { key: 'relToPar', label: 'vs Par', allowNegative: true },
    { key: 'holesInOne', label: 'Aces (1)' },
    { key: 'birdies', label: 'Birdies (2)' },
    { key: 'pars', label: 'Pars (3)' },
    { key: 'doubleBogeys', label: 'Dbl Bogeys (5)' },
  ],
  killer: [
    { key: 'kills', label: 'Kills' },
    { key: 'eliminations', label: 'Elims' },
    { key: 'selfHits', label: 'Self Hits' },
    { key: 'livesLeft', label: 'Lives Left', nullable: true },
    { key: 'targetNum', label: 'Target #', max: 20 },
  ],
  clock: [
    { key: 'score', label: 'Score', allowNegative: true },
    { key: 'dartsThrown', label: 'Darts' },
    { key: 'targetHits', label: 'Hits' },
    { key: 'doublesHit', label: 'Doubles' },
    { key: 'triplesHit', label: 'Triples' },
  ],
  shanghai: [
    { key: 'score', label: 'Score', allowNegative: true },
    { key: 'dartsThrown', label: 'Darts' },
    { key: 'roundsPlayed', label: 'Rounds' },
    { key: 'targetHits', label: 'Hits' },
    { key: 'doublesHit', label: 'Doubles' },
    { key: 'triplesHit', label: 'Triples' },
    { key: 'missRounds', label: 'Miss Rnds' },
  ],
  bobs27: [
    { key: 'score', label: 'Score', allowNegative: true },
    { key: 'dartsThrown', label: 'Darts' },
    { key: 'roundsPlayed', label: 'Rounds' },
    { key: 'doublesHit', label: 'Doubles Hit' },
    { key: 'missRounds', label: 'Miss Rnds' },
  ],
  bermuda: [
    { key: 'score', label: 'Score', allowNegative: true },
    { key: 'dartsThrown', label: 'Darts' },
    { key: 'roundsPlayed', label: 'Rounds' },
    { key: 'halves', label: 'Halves' },
  ],
  scram: [
    { key: 'score', label: 'Score', allowNegative: true },
    { key: 'dartsThrown', label: 'Darts' },
    { key: 'roundsPlayed', label: 'Rounds' },
    { key: 'targetsClosed', label: 'Closed' },
  ],
};

export function getExtraRoundLabels(match: MatchHistoryItem, count: number): string[] {
  if (match.mode === 'bermuda') {
    const isExt = match.variant === 'bermuda_extended' || (match.subMode ?? 0) >= 20;
    const targets = isExt ? BERMUDA_EXTENDED_TARGETS : BERMUDA_TARGETS;
    return Array.from({ length: count }, (_, idx) => {
      const t = targets[idx];
      if (t === undefined) return `R${idx + 1}`;
      if (t === 'DOUBLE') return 'DBL';
      if (t === 'TRIPLE') return 'TPL';
      if (t === 25) return 'BULL';
      return String(t);
    });
  }
  if (match.mode === 'shanghai') {
    return Array.from({ length: count }, (_, idx) => `${idx + 1}`);
  }
  if (match.mode === 'bobs27') {
    return Array.from({ length: count }, (_, idx) => (idx < 20 ? `D${idx + 1}` : idx === 20 ? 'BULL' : `R${idx + 1}`));
  }
  if (match.mode === 'scram') {
    return Array.from({ length: count }, (_, idx) => `H${idx + 1}`);
  }
  return Array.from({ length: count }, (_, idx) => `R${idx + 1}`);
}

export function getX01DefaultStartScore(match: MatchHistoryItem): number {
  const fromWorm = match.scoreWormSeries?.[0]?.scoreHistory?.[0];
  if (typeof fromWorm === 'number' && Number.isFinite(fromWorm) && fromWorm > 0) return fromWorm;
  const sub = Number(match.subMode || match.variant);
  if (Number.isFinite(sub) && sub > 0) return sub;
  return 501;
}

export function getPlayerStartScore(
  match: MatchHistoryItem,
  slot: EditablePlayerSlot
): number {
  const worm = match.scoreWormSeries?.find((s) => s.id === slot.origId);
  const w0 = worm?.scoreHistory?.[0];
  if (typeof w0 === 'number' && Number.isFinite(w0) && w0 > 0) return w0;
  const camdenStart = slot.stats?.camdenStartScore;
  if (typeof camdenStart === 'number' && Number.isFinite(camdenStart) && camdenStart > 0) {
    return camdenStart;
  }
  return getX01DefaultStartScore(match);
}

/** Groups a flat TurnLogEntry[] into sequential rounds keyed by slotKey */
export function groupTurnsIntoRounds(
  turns: TurnLogEntry[],
  slots: EditablePlayerSlot[]
): Array<Record<string, EditableRoundTurn>> {
  if (!turns || turns.length === 0 || slots.length === 0) return [];
  const slotByOrigId = new Map(slots.map((s) => [s.origId, s.slotKey]));
  const rounds: Array<Record<string, EditableRoundTurn>> = [];

  for (const t of turns) {
    const slotKey = slotByOrigId.get(t.playerId) || slots.find((s) => s.name === t.playerName)?.slotKey;
    if (!slotKey) continue;

    // Put turn in the first existing round that doesn't yet have this player, else start a new round
    let targetRound = rounds[rounds.length - 1];
    if (!targetRound || targetRound[slotKey]) {
      targetRound = {};
      rounds.push(targetRound);
    }
    targetRound[slotKey] = {
      darts: Array.isArray(t.darts) ? [...t.darts].slice(0, 3) : [],
      total: typeof t.total === 'number' && Number.isFinite(t.total) ? t.total : 0,
      ...(t.isBust ? { isBust: true } : {}),
      ...(t.isCheckout ? { isCheckout: true } : {}),
      ...(t.note ? { note: t.note } : {}),
      ...(Array.isArray(t.darts) && t.darts.length === 0 ? { manualTotal: true } : {}),
    };
  }
  return rounds;
}

/** Derives editable rounds from scoreWormSeries deltas for existing matches without turnHistory */
export function deriveRoundsFromWorm(
  match: MatchHistoryItem,
  slots: EditablePlayerSlot[],
  mode: 'x01' | 'extra'
): Array<Record<string, EditableRoundTurn>> {
  const series = match.scoreWormSeries;
  if (!Array.isArray(series) || series.length === 0) return [];
  let maxRounds = 0;
  const bySlot = new Map<string, number[]>();
  slots.forEach((slot) => {
    const found =
      series.find((s) => s.id && s.id === slot.origId) ||
      series.find((s) => s.name === slot.name);
    if (found && Array.isArray(found.scoreHistory) && found.scoreHistory.length >= 2) {
      bySlot.set(slot.slotKey, found.scoreHistory);
      maxRounds = Math.max(maxRounds, found.scoreHistory.length - 1);
    }
  });
  if (maxRounds === 0) return [];

  const rounds: Array<Record<string, EditableRoundTurn>> = [];
  for (let r = 0; r < maxRounds; r++) {
    const row: Record<string, EditableRoundTurn> = {};
    slots.forEach((slot) => {
      const hist = bySlot.get(slot.slotKey);
      if (!hist || r + 1 >= hist.length) return;
      const prev = hist[r] ?? 0;
      const cur = hist[r + 1] ?? prev;
      const delta = mode === 'x01' ? prev - cur : cur - prev;
      row[slot.slotKey] = {
        darts: [],
        total: mode === 'x01' ? Math.max(0, delta) : delta,
        manualTotal: true,
        ...(mode === 'x01' && cur === 0 ? { isCheckout: true } : {}),
        ...(mode === 'x01' && delta === 0 && prev > 0 ? { isBust: false } : {}),
        ...(match.mode === 'bermuda' && prev > 0 && cur === Math.floor(prev / 2)
          ? { isHalf: true }
          : {}),
      };
    });
    rounds.push(row);
  }
  return rounds;
}

export function initEditableLegs(
  match: MatchHistoryItem,
  slots: EditablePlayerSlot[]
): EditableLegData[] {
  if (Array.isArray(match.legHistory) && match.legHistory.length > 0) {
    return match.legHistory.map((leg, idx) => {
      const winSlot =
        slots.find((s) => s.origId === leg.winnerId) ||
        slots.find((s) => s.name === leg.winnerName) ||
        slots[0];
      return {
        id: `leg_${idx}_${leg.setNumber}_${leg.legNumber}`,
        legNumber: leg.legNumber || idx + 1,
        setNumber: leg.setNumber || 1,
        winnerSlotKey: winSlot?.slotKey || '',
        rounds: groupTurnsIntoRounds(leg.turns || [], slots),
      };
    });
  }

  const derived = deriveRoundsFromWorm(match, slots, 'x01');
  if (derived.length > 0) {
    const winSlot = slots.find((s) => s.origId === match.winnerId) || slots[0];
    return [
      {
        id: 'leg_0_1_1',
        legNumber: 1,
        setNumber: 1,
        winnerSlotKey: winSlot?.slotKey || '',
        rounds: derived,
      },
    ];
  }

  return [];
}

export function initEditableRounds(
  match: MatchHistoryItem,
  slots: EditablePlayerSlot[]
): Array<Record<string, EditableRoundTurn>> {
  if (Array.isArray(match.turnHistory) && match.turnHistory.length > 0) {
    return groupTurnsIntoRounds(match.turnHistory, slots);
  }
  if (match.mode === 'shanghai' || match.mode === 'bermuda' || match.mode === 'bobs27') {
    return deriveRoundsFromWorm(match, slots, 'extra');
  }
  return [];
}

export interface ComputedX01Result {
  perSlotStats: Record<string, any>;
  runningRemainingByLeg: Array<Array<Record<string, number>>>;
  finalRemaining: Record<string, number>;
  legWinners: string[];
  scoreboard: HistoryScoreboardRow[];
  scoreWormSeries: ScoreWormSeriesItem[];
  legHistory: X01LegRecord[];
  autoWinnerSlotKey: string;
}

export function computeX01FromLegs(
  match: MatchHistoryItem,
  slots: EditablePlayerSlot[],
  legs: EditableLegData[]
): ComputedX01Result {
  const agg: Record<string, any> = {};
  slots.forEach((s) => {
    agg[s.slotKey] = {
      dartsThrown: 0,
      totalPointsScored: 0,
      first9Darts: 0,
      first9Points: 0,
      highestTurn: 0,
      bestCheckout: 0,
      bestLegDarts: 0,
      checkoutHits: 0,
      checkoutAttempts: s.stats?.checkoutAttempts || 0,
      busts: 0,
      count180: 0,
      count140: 0,
      count100: 0,
      count60: 0,
      legsWon: 0,
      lastRem: getPlayerStartScore(match, s),
    };
  });

  const runningRemainingByLeg: Array<Array<Record<string, number>>> = [];
  const legWinners: string[] = [];
  const outLegHistory: X01LegRecord[] = [];
  let lastWorm: ScoreWormSeriesItem[] = [];

  legs.forEach((leg, legIdx) => {
    const rem: Record<string, number> = {};
    const legDarts: Record<string, number> = {};
    const legTurns: TurnLogEntry[] = [];
    const legWorm: Record<string, number[]> = {};
    let legWinnerKey = leg.winnerSlotKey;
    let legCheckout = 0;
    let legCheckoutLabel = '';
    let legWinDarts = 0;

    slots.forEach((s) => {
      const start = getPlayerStartScore(match, s);
      rem[s.slotKey] = start;
      legDarts[s.slotKey] = 0;
      legWorm[s.slotKey] = [start];
    });

    const legRunning: Array<Record<string, number>> = [];

    leg.rounds.forEach((round) => {
      slots.forEach((s) => {
        const turn = round[s.slotKey];
        if (!turn) return;
        const a = agg[s.slotKey];
        const dartCount = turn.darts.length > 0 ? turn.darts.length : 3;
        const rawScore = turn.manualTotal
          ? Math.max(0, Math.min(180, Math.round(turn.total)))
          : turn.darts.length > 0
            ? turn.darts.reduce((sum, dl) => sum + parseDartLabel(dl).points, 0)
            : Math.max(0, Math.min(180, Math.round(turn.total)));
        const isBust = Boolean(turn.isBust) || rawScore > rem[s.slotKey];
        const applied = isBust ? 0 : rawScore;
        const nextRem = isBust ? rem[s.slotKey] : Math.max(0, rem[s.slotKey] - applied);
        const isCheckout = !isBust && (Boolean(turn.isCheckout) || (rem[s.slotKey] > 0 && nextRem === 0));

        a.dartsThrown += dartCount;
        legDarts[s.slotKey] += dartCount;
        a.totalPointsScored += applied;
        if (legDarts[s.slotKey] <= 9) {
          a.first9Darts += dartCount;
          a.first9Points += applied;
        }
        if (isBust) {
          a.busts += 1;
        } else {
          if (applied > a.highestTurn) a.highestTurn = applied;
          if (applied === 180) a.count180 += 1;
          else if (applied >= 140) a.count140 += 1;
          else if (applied >= 100) a.count100 += 1;
          else if (applied >= 60) a.count60 += 1;
        }

        rem[s.slotKey] = nextRem;
        legWorm[s.slotKey].push(nextRem);

        if (isCheckout) {
          legWinnerKey = s.slotKey;
          legCheckout = applied;
          legCheckoutLabel =
            turn.darts.length > 0 ? turn.darts[turn.darts.length - 1] : `${applied} out`;
          legWinDarts = legDarts[s.slotKey];
          if (applied > a.bestCheckout) a.bestCheckout = applied;
          a.bestLegDarts =
            a.bestLegDarts === 0 ? legWinDarts : Math.min(a.bestLegDarts, legWinDarts);
        }

        legTurns.push({
          playerId: s.playerId,
          playerName: s.name,
          playerColor: s.color,
          darts: [...turn.darts],
          total: applied,
          remaining: nextRem,
          ...(isBust ? { isBust: true } : {}),
          ...(isCheckout ? { isCheckout: true } : {}),
          ...(turn.note ? { note: turn.note } : {}),
        });
      });

      legRunning.push({ ...rem });
    });

    runningRemainingByLeg.push(legRunning);
    if (legWinnerKey && agg[legWinnerKey]) {
      agg[legWinnerKey].legsWon += 1;
      agg[legWinnerKey].checkoutHits += 1;
    }
    legWinners.push(legWinnerKey || slots[0]?.slotKey || '');

    const winSlot = slots.find((s) => s.slotKey === legWinnerKey) || slots[0];
    outLegHistory.push({
      legNumber: leg.legNumber || legIdx + 1,
      setNumber: leg.setNumber || 1,
      winnerId: winSlot?.playerId || '',
      winnerName: winSlot?.name || 'Player',
      winnerColor: winSlot?.color || '#10b981',
      darts: legWinDarts || (winSlot ? legDarts[winSlot.slotKey] : 0),
      checkout: legCheckout,
      checkoutLabel: legCheckoutLabel,
      turns: legTurns,
    });

    if (legIdx === legs.length - 1) {
      slots.forEach((s) => {
        agg[s.slotKey].lastRem = rem[s.slotKey];
      });
      lastWorm = slots.map((s) => ({
        id: s.playerId,
        name: s.name,
        color: s.color,
        scoreHistory: legWorm[s.slotKey],
      }));
    }
  });

  const sortedSlots = [...slots].sort((a, b) => {
    const aa = agg[a.slotKey];
    const ab = agg[b.slotKey];
    if (ab.legsWon !== aa.legsWon) return ab.legsWon - aa.legsWon;
    return aa.lastRem - ab.lastRem;
  });
  const autoWinnerSlotKey = sortedSlots[0]?.slotKey || slots[0]?.slotKey || '';

  const perSlotStats: Record<string, any> = {};
  const finalRemaining: Record<string, number> = {};
  slots.forEach((s) => {
    const a = agg[s.slotKey];
    finalRemaining[s.slotKey] = a.lastRem;
    perSlotStats[s.slotKey] = {
      ...s.stats,
      dartsThrown: a.dartsThrown,
      totalPointsScored: a.totalPointsScored,
      first9Darts: a.first9Darts,
      first9Points: a.first9Points,
      highestTurn: a.highestTurn,
      bestCheckout: a.bestCheckout,
      bestLegDarts: a.bestLegDarts,
      checkoutHits: a.checkoutHits,
      checkoutAttempts: Math.max(a.checkoutAttempts || 0, a.checkoutHits),
      busts: a.busts,
      count180: a.count180,
      count140: a.count140,
      count100: a.count100,
      count60: a.count60,
    };
  });

  const isMultiLeg = legs.length > 1;
  const scoreboard: HistoryScoreboardRow[] = sortedSlots.map((s) => {
    const a = agg[s.slotKey];
    const isW = s.slotKey === autoWinnerSlotKey;
    return {
      playerId: s.playerId,
      name: s.name,
      scoreText: isW
        ? `Winner${a.bestCheckout > 0 ? ` (${a.bestCheckout} out)` : ''}${isMultiLeg ? ` · ${a.legsWon}L` : ''}`
        : `${a.lastRem} left${isMultiLeg ? ` (${a.legsWon}L)` : ''}`,
    };
  });

  return {
    perSlotStats,
    runningRemainingByLeg,
    finalRemaining,
    legWinners,
    scoreboard,
    scoreWormSeries: lastWorm,
    legHistory: outLegHistory,
    autoWinnerSlotKey,
  };
}

export interface ComputedCricketResult {
  marksByRound: Array<Record<string, Record<number, number>>>;
  pointsByRound: Array<Record<string, number>>;
  finalMarks: Record<string, Record<number, number>>;
  finalPoints: Record<string, number>;
  perSlotStats: Record<string, any>;
  scoreboard: HistoryScoreboardRow[];
  turnHistory: TurnLogEntry[];
  autoWinnerSlotKey: string;
}

export function computeCricketFromRounds(
  slots: EditablePlayerSlot[],
  rounds: Array<Record<string, EditableRoundTurn>>
): ComputedCricketResult {
  const marks: Record<string, Record<number, number>> = {};
  const points: Record<string, number> = {};
  const counts: Record<
    string,
    { rounds: number; darts: number; totalMarks: number; triples: number; doubles: number; bulls: number; singleBulls: number }
  > = {};

  slots.forEach((s) => {
    marks[s.slotKey] = { 20: 0, 19: 0, 18: 0, 17: 0, 16: 0, 15: 0, 25: 0 };
    points[s.slotKey] = 0;
    counts[s.slotKey] = {
      rounds: 0,
      darts: 0,
      totalMarks: 0,
      triples: 0,
      doubles: 0,
      bulls: 0,
      singleBulls: 0,
    };
  });

  const marksByRound: Array<Record<string, Record<number, number>>> = [];
  const pointsByRound: Array<Record<string, number>> = [];
  const turnHistory: TurnLogEntry[] = [];

  rounds.forEach((round) => {
    slots.forEach((s) => {
      const turn = round[s.slotKey];
      if (!turn) return;
      const c = counts[s.slotKey];
      c.rounds += 1;
      let turnPts = 0;
      const darts = turn.darts.slice(0, 3);
      c.darts += darts.length > 0 ? darts.length : 3;

      if (turn.manualTotal && darts.length === 0) {
        turnPts = Math.max(0, Math.round(turn.total));
        points[s.slotKey] += turnPts;
      } else {
        darts.forEach((dl) => {
          const d = parseDartLabel(dl);
          if (d.isMiss || !CRICKET_TARGETS.includes(d.base as any)) return;
          const mHit = d.mult;
          c.totalMarks += mHit;
          if (d.base === 25) {
            if (mHit === 2) c.bulls += 1;
            else c.singleBulls += 1;
          } else {
            if (mHit === 3) c.triples += 1;
            else if (mHit === 2) c.doubles += 1;
          }
          const prev = marks[s.slotKey][d.base] || 0;
          const overflow = Math.max(0, prev + mHit - 3) - Math.max(0, prev - 3);
          marks[s.slotKey][d.base] = prev + mHit;
          const oppsOpen = slots.some(
            (opp) => opp.slotKey !== s.slotKey && (marks[opp.slotKey][d.base] || 0) < 3
          );
          if (overflow > 0 && oppsOpen) {
            const add = overflow * d.base;
            points[s.slotKey] += add;
            turnPts += add;
          }
        });
      }

      turnHistory.push({
        playerId: s.playerId,
        playerName: s.name,
        playerColor: s.color,
        darts,
        total: turnPts,
        ...(turn.note ? { note: turn.note } : {}),
      });
    });

    const snapMarks: Record<string, Record<number, number>> = {};
    slots.forEach((s) => {
      snapMarks[s.slotKey] = { ...marks[s.slotKey] };
    });
    marksByRound.push(snapMarks);
    pointsByRound.push({ ...points });
  });

  const sorted = [...slots].sort((a, b) => {
    const ca = CRICKET_TARGETS.filter((t) => (marks[a.slotKey][t] || 0) >= 3).length;
    const cb = CRICKET_TARGETS.filter((t) => (marks[b.slotKey][t] || 0) >= 3).length;
    if (points[b.slotKey] !== points[a.slotKey]) return points[b.slotKey] - points[a.slotKey];
    return cb - ca;
  });
  const autoWinnerSlotKey = sorted[0]?.slotKey || slots[0]?.slotKey || '';

  const perSlotStats: Record<string, any> = {};
  slots.forEach((s) => {
    const c = counts[s.slotKey];
    perSlotStats[s.slotKey] = {
      ...s.stats,
      roundsPlayed: c.rounds,
      dartsThrown: c.darts,
      totalMarks: c.totalMarks,
      triples: c.triples,
      doubles: c.doubles,
      doubleBulls: c.bulls,
      singleBulls: c.singleBulls,
      pointsScored: points[s.slotKey],
      targetsClosed: CRICKET_TARGETS.filter((t) => (marks[s.slotKey][t] || 0) >= 3).length,
      marks: { ...marks[s.slotKey] },
    };
  });

  const scoreboard: HistoryScoreboardRow[] = sorted.map((s) => ({
    playerId: s.playerId,
    name: s.name,
    scoreText: `${points[s.slotKey]} pts`,
  }));

  return {
    marksByRound,
    pointsByRound,
    finalMarks: marks,
    finalPoints: points,
    perSlotStats,
    scoreboard,
    turnHistory,
    autoWinnerSlotKey,
  };
}

export interface ComputedGolfResult {
  perSlotStats: Record<string, any>;
  runningByHole: Array<Record<string, number>>;
  finalStrokes: Record<string, number>;
  scoreboard: HistoryScoreboardRow[];
  scoreWormSeries: ScoreWormSeriesItem[];
  autoWinnerSlotKey: string;
}

export function computeGolfFromSlots(slots: EditablePlayerSlot[]): ComputedGolfResult {
  let maxHoles = 18;
  slots.forEach((s) => {
    if (Array.isArray(s.stats?.holes) && s.stats.holes.length > maxHoles) {
      maxHoles = s.stats.holes.length;
    }
  });
  const runningByHole: Array<Record<string, number>> = [];
  const totals: Record<string, number> = {};
  slots.forEach((s) => {
    totals[s.slotKey] = 0;
  });

  for (let h = 0; h < maxHoles; h++) {
    slots.forEach((s) => {
      const val = Array.isArray(s.stats?.holes) ? s.stats.holes[h] : null;
      if (typeof val === 'number' && Number.isFinite(val)) {
        totals[s.slotKey] += val;
      }
    });
    runningByHole.push({ ...totals });
  }

  const perSlotStats: Record<string, any> = {};
  const finalStrokes: Record<string, number> = {};
  const worm: ScoreWormSeriesItem[] = [];

  slots.forEach((s) => {
    const holes: Array<number | null> = Array.isArray(s.stats?.holes)
      ? s.stats.holes.slice(0, maxHoles)
      : Array(18).fill(null);
    let totalStrokes = 0;
    let played = 0;
    let aces = 0;
    let birdies = 0;
    let pars = 0;
    let doubleBogeys = 0;
    const hist: number[] = [0];
    holes.forEach((st) => {
      if (typeof st === 'number' && Number.isFinite(st)) {
        totalStrokes += st;
        played += 1;
        if (st === 1) aces += 1;
        else if (st === 2) birdies += 1;
        else if (st === 3) pars += 1;
        else if (st >= 5) doubleBogeys += 1;
      }
      hist.push(totalStrokes);
    });
    const holesPlayed = played || 18;
    const relToPar = totalStrokes - holesPlayed * 3;
    finalStrokes[s.slotKey] = totalStrokes;
    perSlotStats[s.slotKey] = {
      ...s.stats,
      holes,
      totalStrokes,
      holesPlayed,
      relToPar,
      holesInOne: aces,
      birdies,
      pars,
      doubleBogeys,
    };
    worm.push({
      id: s.playerId,
      name: s.name,
      color: s.color,
      scoreHistory: hist,
    });
  });

  const sorted = [...slots].sort((a, b) => finalStrokes[a.slotKey] - finalStrokes[b.slotKey]);
  const autoWinnerSlotKey = sorted[0]?.slotKey || slots[0]?.slotKey || '';
  const scoreboard: HistoryScoreboardRow[] = sorted.map((s) => {
    const ps = perSlotStats[s.slotKey];
    return {
      playerId: s.playerId,
      name: s.name,
      scoreText: `${ps.totalStrokes} (${formatGolfRel(ps.relToPar)})`,
    };
  });

  return {
    perSlotStats,
    runningByHole,
    finalStrokes,
    scoreboard,
    scoreWormSeries: worm,
    autoWinnerSlotKey,
  };
}

export interface ComputedExtraResult {
  runningByRound: Array<Record<string, number>>;
  finalScores: Record<string, number>;
  perSlotStats: Record<string, any>;
  scoreboard: HistoryScoreboardRow[];
  scoreWormSeries: ScoreWormSeriesItem[];
  turnHistory: TurnLogEntry[];
  autoWinnerSlotKey: string;
}

export function computeExtraFromRounds(
  match: MatchHistoryItem,
  slots: EditablePlayerSlot[],
  rounds: Array<Record<string, EditableRoundTurn>>
): ComputedExtraResult {
  const startVal = match.mode === 'bobs27' ? 27 : 0;
  const scores: Record<string, number> = {};
  const wormHist: Record<string, number[]> = {};
  const counters: Record<
    string,
    {
      darts: number;
      rounds: number;
      halves: number;
      missRounds: number;
      doubles: number;
      triples: number;
      bestRound: number | null;
      worstRound: number | null;
    }
  > = {};

  slots.forEach((s) => {
    scores[s.slotKey] = startVal;
    wormHist[s.slotKey] = [startVal];
    counters[s.slotKey] = {
      darts: 0,
      rounds: 0,
      halves: 0,
      missRounds: 0,
      doubles: 0,
      triples: 0,
      bestRound: null,
      worstRound: null,
    };
  });

  const runningByRound: Array<Record<string, number>> = [];
  const turnHistory: TurnLogEntry[] = [];
  const roundLabels = getExtraRoundLabels(match, rounds.length);

  rounds.forEach((round, rIdx) => {
    slots.forEach((s) => {
      const turn = round[s.slotKey];
      if (!turn) return;
      const c = counters[s.slotKey];
      c.rounds += 1;
      const darts = turn.darts.slice(0, 3);
      c.darts += darts.length > 0 ? darts.length : 3;

      let delta = 0;
      if (match.mode === 'bermuda' && turn.isHalf) {
        const nextScore = Math.floor(scores[s.slotKey] / 2);
        delta = nextScore - scores[s.slotKey];
        scores[s.slotKey] = nextScore;
        c.halves += 1;
        c.missRounds += 1;
      } else {
        delta = Math.round(turn.total);
        scores[s.slotKey] += delta;
        if (delta === 0) c.missRounds += 1;
      }

      if (c.bestRound === null || delta > c.bestRound) c.bestRound = delta;
      if (c.worstRound === null || delta < c.worstRound) c.worstRound = delta;

      darts.forEach((dl) => {
        const d = parseDartLabel(dl);
        if (d.mult === 2) c.doubles += 1;
        else if (d.mult === 3) c.triples += 1;
      });

      wormHist[s.slotKey].push(scores[s.slotKey]);
      turnHistory.push({
        playerId: s.playerId,
        playerName: s.name,
        playerColor: s.color,
        darts,
        total: delta,
        note: turn.note || `${roundLabels[rIdx] || `Rd ${rIdx + 1}`}`,
      });
    });
    runningByRound.push({ ...scores });
  });

  const sorted = [...slots].sort((a, b) => scores[b.slotKey] - scores[a.slotKey]);
  const autoWinnerSlotKey = sorted[0]?.slotKey || slots[0]?.slotKey || '';

  const perSlotStats: Record<string, any> = {};
  slots.forEach((s) => {
    const c = counters[s.slotKey];
    perSlotStats[s.slotKey] = {
      ...s.stats,
      score: scores[s.slotKey],
      dartsThrown: c.darts,
      roundsPlayed: c.rounds,
      halves: match.mode === 'bermuda' ? c.halves : s.stats?.halves || 0,
      missRounds: c.missRounds,
      doublesHit: c.doubles || s.stats?.doublesHit || 0,
      triplesHit: c.triples || s.stats?.triplesHit || 0,
      bestRound: c.bestRound,
      worstRound: c.worstRound,
    };
  });

  const scoreboard: HistoryScoreboardRow[] = sorted.map((s) => ({
    playerId: s.playerId,
    name: s.name,
    scoreText: `${scores[s.slotKey]} pts`,
  }));

  const scoreWormSeries: ScoreWormSeriesItem[] = slots.map((s) => ({
    id: s.playerId,
    name: s.name,
    color: s.color,
    scoreHistory: wormHist[s.slotKey],
  }));

  return {
    runningByRound,
    finalScores: scores,
    perSlotStats,
    scoreboard,
    scoreWormSeries,
    turnHistory,
    autoWinnerSlotKey,
  };
}
