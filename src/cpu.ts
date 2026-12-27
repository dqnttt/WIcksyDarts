import { BOARD_SECTORS, CHECKOUTS } from './constants';
import type {
  CpuDifficultyId,
  CricketMatchState,
  ExtraMatchState,
  GameMode,
  KillerMatchState,
  X01MatchPlayer,
} from './types';

export interface CpuShot {
  base: number;
  mult: 1 | 2 | 3;
}

export interface CpuProfile {
  id: CpuDifficultyId;
  label: string;
  archetype: string;
  tagline: string;
  /** Horizontal scatter standard deviation in mm on a regulation dartboard */
  sigmaH: number;
  /** Vertical scatter standard deviation in mm (slightly larger like real throwers) */
  sigmaV: number;
  /** 0..1 tactical/checkout knowledge factor */
  tacticalIq: number;
  /** Extra wobble multiplier under high-pressure single-dart moments */
  pressureWobble: number;
  /** Delay between simulated CPU throws in ms */
  throwDelayMs: number;
  /** Calibrated representative averages shown in UI per mode */
  x01Avg: number;
  cricketMpr: number;
  doublePct: number;
  golfRel: string;
  clockDarts: number;
  shanghai7Avg: number;
  bobs27Avg: number;
  bermudaAvg: number;
  scramAvg: number;
}

export const CPU_PROFILES: Record<CpuDifficultyId, CpuProfile> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    archetype: 'Pub Player',
    tagline: 'Wide scatter · Aims safe singles · Basic finishes',
    sigmaH: 29,
    sigmaV: 40,
    tacticalIq: 0.2,
    pressureWobble: 1.15,
    throwDelayMs: 880,
    x01Avg: 38,
    cricketMpr: 1.4,
    doublePct: 5,
    golfRel: '+5',
    clockDarts: 88,
    shanghai7Avg: 32,
    bobs27Avg: 5,
    bermudaAvg: 80,
    scramAvg: 110,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    archetype: 'League',
    tagline: 'Solid grouping · Knows simple outs · Points when behind',
    sigmaH: 16.5,
    sigmaV: 23,
    tacticalIq: 0.55,
    pressureWobble: 1.1,
    throwDelayMs: 780,
    x01Avg: 55,
    cricketMpr: 2.1,
    doublePct: 13,
    golfRel: '-3',
    clockDarts: 41,
    shanghai7Avg: 64,
    bobs27Avg: 29,
    bermudaAvg: 247,
    scramAvg: 195,
  },
  club: {
    id: 'club',
    label: 'Club',
    archetype: 'Club Ace',
    tagline: 'Steady trebles · Reliable outs · Smart cover shots',
    sigmaH: 12.7,
    sigmaV: 17.6,
    tacticalIq: 0.7,
    pressureWobble: 1.07,
    throwDelayMs: 740,
    x01Avg: 68,
    cricketMpr: 2.7,
    doublePct: 18,
    golfRel: '-12',
    clockDarts: 30,
    shanghai7Avg: 83,
    bobs27Avg: 77,
    bermudaAvg: 359,
    scramAvg: 252,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    archetype: 'County',
    tagline: 'Tight trebles · Full checkouts · Smart mode tactics',
    sigmaH: 9.8,
    sigmaV: 13.5,
    tacticalIq: 0.84,
    pressureWobble: 1.05,
    throwDelayMs: 700,
    x01Avg: 80,
    cricketMpr: 3.3,
    doublePct: 27,
    golfRel: '-20',
    clockDarts: 23,
    shanghai7Avg: 100,
    bobs27Avg: 189,
    bermudaAvg: 559,
    scramAvg: 310,
  },
  pro: {
    id: 'pro',
    label: 'Pro',
    archetype: 'Tour Pro',
    tagline: 'Laser grouping · Optimal routes · Ice-cold finishing',
    sigmaH: 6.1,
    sigmaV: 8.1,
    tacticalIq: 0.99,
    pressureWobble: 1.0,
    throwDelayMs: 640,
    x01Avg: 104,
    cricketMpr: 4.4,
    doublePct: 44,
    golfRel: '-29',
    clockDarts: 15,
    shanghai7Avg: 133,
    bobs27Avg: 553,
    bermudaAvg: 938,
    scramAvg: 440,
  },
};

export function getCpuProfile(difficulty?: CpuDifficultyId): CpuProfile {
  return CPU_PROFILES[difficulty ?? 'medium'] ?? CPU_PROFILES.medium;
}

export function getCpuBadgeForMode(difficulty: CpuDifficultyId, mode: GameMode): string {
  const p = getCpuProfile(difficulty);
  switch (mode) {
    case 'x01':
      return `~${p.x01Avg} avg`;
    case 'cricket':
      return `~${p.cricketMpr.toFixed(1)} MPR`;
    case 'golf':
      return `${p.golfRel} par`;
    case 'killer':
      return `~${p.doublePct}% D`;
    case 'clock':
      return `~${p.clockDarts} d`;
    case 'shanghai':
      return `~${p.shanghai7Avg} pt`;
    case 'bobs27':
      return `~${p.doublePct}% D`;
    case 'bermuda':
      return `~${p.bermudaAvg} pt`;
    case 'scram':
      return `~${p.scramAvg} pt`;
  }
}

// Regulation dartboard dimensions in millimetres (origin at center of Bull)
const INNER_BULL_R = 6.35;
const OUTER_BULL_R = 15.9;
const TRIPLE_INNER_R = 99;
const TRIPLE_OUTER_R = 107;
const DOUBLE_INNER_R = 162;
const DOUBLE_OUTER_R = 170;

const TRIPLE_CENTER_R = (TRIPLE_INNER_R + TRIPLE_OUTER_R) / 2; // 103 mm
const DOUBLE_CENTER_R = (DOUBLE_INNER_R + DOUBLE_OUTER_R) / 2; // 166 mm
const SINGLE_CENTER_R = (TRIPLE_OUTER_R + DOUBLE_INNER_R) / 2; // 134.5 mm

const CRICKET_TARGET_SET = new Set([20, 19, 18, 17, 16, 15, 25]);
const SCRAM_TARGETS = [20, 19, 18, 17, 16, 15, 25] as const;

function gaussianRandom(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function sectorAngle(num: number): number {
  const idx = BOARD_SECTORS.indexOf(num as (typeof BOARD_SECTORS)[number]);
  if (idx < 0) return Math.PI / 2;
  // 20 sits at +90° (12 o'clock), going clockwise
  return Math.PI / 2 - idx * (Math.PI / 10);
}

function targetCoords(base: number, mult: 1 | 2 | 3): [number, number] {
  if (base === 25) return [0, 0];
  if (base <= 0) return [0, DOUBLE_OUTER_R + 25];
  const r = mult === 3 ? TRIPLE_CENTER_R : mult === 2 ? DOUBLE_CENTER_R : SINGLE_CENTER_R;
  const angle = sectorAngle(base);
  return [r * Math.cos(angle), r * Math.sin(angle)];
}

function hitFromCoords(x: number, y: number): CpuShot {
  const r = Math.hypot(x, y);
  if (r <= INNER_BULL_R) return { base: 25, mult: 2 };
  if (r <= OUTER_BULL_R) return { base: 25, mult: 1 };
  if (r > DOUBLE_OUTER_R) return { base: 0, mult: 1 };

  let cw = (Math.PI / 2 - Math.atan2(y, x)) % (2 * Math.PI);
  if (cw < 0) cw += 2 * Math.PI;
  const idx = Math.floor((cw + Math.PI / 20) / (Math.PI / 10)) % 20;
  const base = BOARD_SECTORS[idx];
  const mult: 1 | 2 | 3 =
    r >= TRIPLE_INNER_R && r <= TRIPLE_OUTER_R
      ? 3
      : r >= DOUBLE_INNER_R && r <= DOUBLE_OUTER_R
        ? 2
        : 1;
  return { base, mult };
}

/** Simulates a physical dart thrown at (aimBase, aimMult) using 2D Gaussian scatter. */
export function throwPhysicalDart(
  aimBase: number,
  aimMult: 1 | 2 | 3,
  profile: CpuProfile,
  pressure = false
): CpuShot {
  const wobble = pressure ? profile.pressureWobble : 1.0;
  const [tx, ty] = targetCoords(aimBase, aimMult);
  const x = tx + gaussianRandom() * profile.sigmaH * wobble;
  const y = ty + gaussianRandom() * profile.sigmaV * wobble;
  return hitFromCoords(x, y);
}

function parseCheckoutToken(token: string): CpuShot | null {
  const clean = token.trim();
  if (!clean) return null;
  if (clean === 'Bull' || clean === 'DBull' || clean === 'BULL') return { base: 25, mult: 2 };
  if (clean === '25') return { base: 25, mult: 1 };
  if (clean.startsWith('T')) {
    const n = Number(clean.slice(1));
    return Number.isFinite(n) && n >= 1 && n <= 20 ? { base: n, mult: 3 } : null;
  }
  if (clean.startsWith('D')) {
    const n = Number(clean.slice(1));
    return Number.isFinite(n) && n >= 1 && n <= 20 ? { base: n, mult: 2 } : null;
  }
  const n = Number(clean);
  return Number.isFinite(n) && n >= 1 && n <= 20 ? { base: n, mult: 1 } : null;
}

/** Pick an aim target for X01, then simulate the actual physical dart throw. */
export function pickCpuX01Dart(
  player: X01MatchPlayer,
  doubleOut: boolean,
  doubleIn: boolean,
  difficulty?: CpuDifficultyId
): CpuShot {
  const profile = getCpuProfile(difficulty ?? player.cpuDifficulty);
  const rem = player.score;

  // Double-in opening: aim at D20 (or D16 for smarter players)
  if (!player.opened && doubleIn) {
    const openDouble = profile.tacticalIq >= 0.7 && Math.random() < 0.35 ? 16 : 20;
    return throwPhysicalDart(openDouble, 2, profile, false);
  }

  // Straight-out finishing logic
  if (!doubleOut) {
    if (rem <= 20) return throwPhysicalDart(rem, 1, profile, true);
    if (rem === 25) return throwPhysicalDart(25, 1, profile, false);
    if (rem <= 40 && rem % 2 === 0 && profile.tacticalIq >= 0.4) {
      return throwPhysicalDart(rem / 2, 2, profile, true);
    }
    if (rem <= 60 && rem % 3 === 0 && profile.tacticalIq >= 0.65) {
      return throwPhysicalDart(rem / 3, 3, profile, true);
    }
    if (rem <= 60) {
      return throwPhysicalDart(Math.min(20, rem - 20 > 0 ? 20 : rem), 1, profile, false);
    }
    return throwPhysicalDart(20, 3, profile, false);
  }

  // Double-out checkout zone (2..170)
  if (rem <= 40 && rem % 2 === 0) {
    return throwPhysicalDart(rem / 2, 2, profile, true);
  }
  if (rem === 50) {
    return throwPhysicalDart(25, 2, profile, true);
  }

  // Smart checkout routing scaled by tactical IQ
  const route = CHECKOUTS[rem];
  if (route) {
    const useOptimal =
      rem <= 40 ||
      (rem <= 60 && profile.tacticalIq >= 0.35) ||
      (rem <= 100 && Math.random() < profile.tacticalIq) ||
      (rem <= 170 && Math.random() < profile.tacticalIq * 0.9);
    if (useOptimal) {
      const first = parseCheckoutToken(route.split(' ')[0]);
      if (first) {
        const isFinishingAttempt = first.mult === 2 && first.base * 2 === rem;
        return throwPhysicalDart(first.base, first.mult, profile, isFinishingAttempt);
      }
    }
  }

  // Odd score below 40: Easy/Medium still try to chip an odd single to leave an even double
  if (rem < 40 && rem % 2 === 1) {
    const preferredLeaves = [32, 24, 16, 8, 4, 2];
    const leave = preferredLeaves.find((l) => l < rem) ?? 2;
    const needed = rem - leave;
    if (needed >= 1 && needed <= 20) {
      return throwPhysicalDart(needed, 1, profile, false);
    }
  }

  // Bogey / high setup: smart players avoid landing on 169/168/166/165/163/162/159
  if (rem > 170 && rem <= 230 && profile.tacticalIq >= 0.65) {
    const cover = rem === 229 || rem === 226 || rem === 225 || rem === 222 || rem === 219 ? 19 : 20;
    return throwPhysicalDart(cover, 3, profile, false);
  }

  // Standard scoring: mostly T20, with occasional T19/T18 switch for Hard/Pro
  const r = Math.random();
  if (profile.tacticalIq >= 0.75) {
    if (r < 0.74) return throwPhysicalDart(20, 3, profile, false);
    if (r < 0.93) return throwPhysicalDart(19, 3, profile, false);
    return throwPhysicalDart(18, 3, profile, false);
  }
  if (profile.tacticalIq >= 0.45 && r < 0.14) {
    return throwPhysicalDart(19, 3, profile, false);
  }
  return throwPhysicalDart(20, 3, profile, false);
}

/** Pick an aim target for Cricket with real close-vs-point strategy. */
export function pickCpuCricketDart(
  match: CricketMatchState,
  player: CricketMatchState['players'][number],
  difficulty?: CpuDifficultyId
): CpuShot {
  const profile = getCpuProfile(difficulty ?? player.cpuDifficulty);
  const opps = match.players.filter((pl) => pl.id !== player.id);
  const myPts = player.points;
  const maxOppPts = opps.length > 0 ? Math.max(...opps.map((o) => o.points)) : 0;
  const behind = maxOppPts > myPts;

  const openForMe = match.targets.filter((t) => player.marks[t] < 3);
  const scoringForMe = match.targets.filter(
    (t) => player.marks[t] >= 3 && opps.some((o) => o.marks[t] < 3)
  );
  // Targets an opponent already closed that we still haven't closed (danger!)
  const oppWeapon = match.targets.find(
    (t) => player.marks[t] < 3 && opps.some((o) => o.marks[t] >= 3)
  );

  let aimBase = 20;
  if (openForMe.length === 0) {
    aimBase = scoringForMe[0] ?? 20;
  } else if (behind && scoringForMe.length > 0 && Math.random() < 0.45 + profile.tacticalIq * 0.45) {
    // Point on highest open scoring number when trailing
    aimBase = scoringForMe[0];
  } else if (oppWeapon && profile.tacticalIq >= 0.5 && Math.random() < profile.tacticalIq * 0.85) {
    // Shut down opponent's live scoring number
    aimBase = oppWeapon;
  } else {
    // Close highest value open number (20 -> 15 -> Bull)
    aimBase = openForMe[0];
  }

  // Easy sometimes aims fat single on closing numbers instead of risking treble wire
  const aimMult: 1 | 2 | 3 =
    aimBase === 25
      ? profile.tacticalIq >= 0.65
        ? 2
        : 1
      : profile.tacticalIq >= 0.35
        ? 3
        : 1;

  const hit = throwPhysicalDart(aimBase, aimMult, profile, false);
  // Only cricket numbers (20-15, Bull) exist in Cricket state; non-cricket scatter counts as MISS
  if (!CRICKET_TARGET_SET.has(hit.base)) {
    return { base: 0, mult: 1 };
  }
  return hit;
}

/** Pick a single dart code ('D' | 'T' | 'S' | 'M') for Darts Golf based on hole & darts thrown. */
export function pickCpuGolfDart(
  holeNum: number,
  currentDarts: Array<'D' | 'T' | 'S' | 'M'>,
  difficulty?: CpuDifficultyId
): 'D' | 'T' | 'S' | 'M' {
  const profile = getCpuProfile(difficulty);
  // Holes 19+ wrap nicely onto 1..20 targets
  const targetNum = ((holeNum - 1) % 20) + 1;
  const hasAce = currentDarts.includes('D');
  const hasBirdie = currentDarts.includes('T');
  const hasPar = currentDarts.includes('S');
  const dartIndex = currentDarts.length; // 0, 1, 2

  let aimMult: 1 | 2 | 3 = 1;
  if (hasAce) {
    // Already locked in Ace — throw casually
    aimMult = 2;
  } else if (profile.id === 'pro') {
    aimMult = 2; // Always hunt Ace
  } else if (profile.id === 'hard') {
    // Hunt Ace on darts 1 & 2 (or anytime Par+ is secured), protect Par on dart 3 if blanked
    aimMult = dartIndex === 2 && !hasBirdie && !hasPar ? 1 : 2;
  } else if (profile.id === 'club') {
    // Hunt Ace once Par+ is banked or on dart 1; chase Birdie on dart 2; protect Par on dart 3
    if (hasBirdie || hasPar) aimMult = 2;
    else if (dartIndex === 2) aimMult = 1;
    else aimMult = dartIndex === 0 ? 2 : 3;
  } else if (profile.id === 'medium') {
    // Go for Birdie early, lock Par on dart 3 if blanked, hunt Ace only if Birdie already banked
    if (hasBirdie) aimMult = 2;
    else if (dartIndex === 2 && !hasPar) aimMult = 1;
    else aimMult = 3;
  } else {
    // Easy aims at the fat single to try to make Par
    aimMult = hasPar ? 3 : 1;
  }

  const hit = throwPhysicalDart(targetNum, aimMult, profile, dartIndex === 2 && !hasPar);
  if (hit.base !== targetNum) return 'M';
  if (hit.mult === 2) return 'D';
  if (hit.mult === 3) return 'T';
  return 'S';
}

/** Simulate a full 3-dart Golf hole for 'hole' input mode using the exact same throw physics. */
export function pickCpuGolfHoleStrokes(holeNum: number, difficulty?: CpuDifficultyId): number {
  const darts: Array<'D' | 'T' | 'S' | 'M'> = [];
  const strokeMap = { D: 1, T: 2, S: 3, M: 5 } as const;
  for (let i = 0; i < 3; i++) {
    const code = pickCpuGolfDart(holeNum, darts, difficulty);
    darts.push(code);
    if (code === 'D') return 1;
  }
  return Math.min(...darts.map((c) => strokeMap[c]));
}

/** Pick a physical dart for Killer — includes realistic accidental self-hits on own number! */
export function pickCpuKillerDart(
  match: KillerMatchState,
  player: KillerMatchState['players'][number],
  difficulty?: CpuDifficultyId
): CpuShot {
  const profile = getCpuProfile(difficulty ?? player.cpuDifficulty);
  if (!player.isKiller) {
    // Must hit own Double to become Killer
    return throwPhysicalDart(player.targetNum, 2, profile, true);
  }

  const rivals = match.players.filter((pl) => pl.id !== player.id && pl.lives > 0);
  if (rivals.length === 0) return { base: 0, mult: 1 };

  let targetRival = rivals[0];
  if (profile.tacticalIq >= 0.7) {
    // Smartly prioritize active Killers or rivals closest to elimination
    targetRival = [...rivals].sort((a, b) => {
      if (a.isKiller !== b.isKiller) return a.isKiller ? -1 : 1;
      return a.lives - b.lives;
    })[0];
  } else if (profile.tacticalIq >= 0.4) {
    targetRival = [...rivals].sort((a, b) => a.lives - b.lives)[0];
  } else {
    targetRival = rivals[Math.floor(Math.random() * rivals.length)];
  }

  // Aim at triple for max damage (Easy aims fat single/double)
  const aimMult: 1 | 2 | 3 =
    profile.tacticalIq >= 0.5 ? 3 : profile.tacticalIq >= 0.3 ? 2 : 1;
  return throwPhysicalDart(targetRival.targetNum, aimMult, profile, false);
}

/** Pick a physical dart for Around the Clock. */
export function pickCpuClockDart(
  match: ExtraMatchState,
  player: ExtraMatchState['players'][number],
  difficulty?: CpuDifficultyId
): CpuShot {
  const profile = getCpuProfile(difficulty ?? player.cpuDifficulty);
  const wanted = player.clockStep <= 20 ? player.clockStep : 25;
  if (wanted === 25) {
    return throwPhysicalDart(25, 2, profile, Boolean(match.clockBullDoubleOnly));
  }
  const allowSkips = match.clockDoubleTripleSkips !== false;
  let aimMult: 1 | 2 | 3 = 1;
  if (allowSkips) {
    if (profile.id === 'pro') {
      aimMult = wanted <= 18 ? 3 : 2;
    } else if (profile.id === 'hard') {
      aimMult = wanted <= 17 ? 3 : 1;
    } else if (profile.id === 'club') {
      aimMult = wanted <= 14 ? 3 : 1;
    } else if (profile.id === 'medium' && wanted <= 12 && Math.random() < 0.35) {
      aimMult = 3;
    }
  }
  return throwPhysicalDart(wanted, aimMult, profile, false);
}

/** Pick a physical dart for Shanghai — smarter bots chase the S+D+T instant-win combo! */
export function pickCpuShanghaiDart(
  match: ExtraMatchState,
  player: ExtraMatchState['players'][number],
  difficulty?: CpuDifficultyId
): CpuShot {
  const profile = getCpuProfile(difficulty ?? player.cpuDifficulty);
  const target = Math.min(20, Math.max(1, match.round));
  const mults = match.turnMults ?? [];
  const dartIndex = match.currentDarts.length; // 0, 1, 2
  const hitsThisTurn = mults.length;

  let aimMult: 1 | 2 | 3 = 1;
  if (profile.tacticalIq >= 0.75) {
    // Actively hunt the missing legs of the Shanghai (T -> D -> S)
    if (!mults.includes(3)) aimMult = 3;
    else if (!mults.includes(2)) aimMult = 2;
    else aimMult = 1;
  } else if (profile.tacticalIq >= 0.45) {
    // Protect against miss-round penalty on dart 3; otherwise chase treble
    aimMult = dartIndex === 2 && hitsThisTurn === 0 ? 1 : 3;
  } else {
    // Easy aims at the fat single to avoid missing the round
    aimMult = 1;
  }

  return throwPhysicalDart(target, aimMult, profile, dartIndex === 2 && hitsThisTurn === 0);
}

/** Pick a physical dart for Bob's 27 — strictly aimed at the required Double. */
export function pickCpuBobs27Dart(
  match: ExtraMatchState,
  player: ExtraMatchState['players'][number],
  difficulty?: CpuDifficultyId
): CpuShot {
  const profile = getCpuProfile(difficulty ?? player.cpuDifficulty);
  const wanted = match.round <= 20 ? match.round : 25;
  const hitThisRound = match.currentDarts.some((d) => d.startsWith('D'));
  const pressure = match.currentDarts.length === 2 && !hitThisRound;
  return throwPhysicalDart(wanted, 2, profile, pressure);
}

/** Pick a physical dart for Bermuda Triangle — protects against halve-it penalty! */
export function pickCpuBermudaDart(
  match: ExtraMatchState,
  player: ExtraMatchState['players'][number],
  difficulty?: CpuDifficultyId
): CpuShot {
  const profile = getCpuProfile(difficulty ?? player.cpuDifficulty);
  const target = match.berTargets[match.round - 1];
  const dartIndex = match.currentDarts.length;
  const hasScoredThisRound = (match.turnPoints ?? 0) > 0;
  const dangerOfHalving = dartIndex === 2 && !hasScoredThisRound && player.score > 0;

  if (target === 'DOUBLE') {
    // D16 & D20 are favourite doubles; D11/D6 have friendlier horizontal angle for vertical scatter
    const dbl = profile.tacticalIq >= 0.6 ? (Math.random() < 0.55 ? 20 : 16) : 20;
    return throwPhysicalDart(dbl, 2, profile, dangerOfHalving);
  }
  if (target === 'TRIPLE') {
    const trp = profile.tacticalIq >= 0.6 ? (Math.random() < 0.7 ? 20 : 19) : 20;
    return throwPhysicalDart(trp, 3, profile, dangerOfHalving);
  }
  if (target === 25) {
    const aimM: 1 | 2 =
      dangerOfHalving || profile.tacticalIq < 0.7 ? 1 : 2;
    return throwPhysicalDart(25, aimM, profile, dangerOfHalving);
  }

  // Number target: play safe fat single on last dart if score would be halved!
  let aimMult: 1 | 2 | 3 = 1;
  if (dangerOfHalving) {
    aimMult = 1;
  } else if (profile.tacticalIq >= 0.75) {
    aimMult = 3;
  } else if (profile.tacticalIq >= 0.45) {
    aimMult = dartIndex === 0 ? 3 : 1;
  } else {
    aimMult = 1;
  }
  return throwPhysicalDart(target, aimMult, profile, dangerOfHalving);
}

/** Pick a physical dart for Scram — Stopper shuts down high targets; Scorer racks up points. */
export function pickCpuScramDart(
  match: ExtraMatchState,
  player: ExtraMatchState['players'][number],
  difficulty?: CpuDifficultyId
): CpuShot {
  const profile = getCpuProfile(difficulty ?? player.cpuDifficulty);
  const openNums = SCRAM_TARGETS.filter((n) => !match.scramClosed[n]);
  if (openNums.length === 0) return { base: 0, mult: 1 };

  const isStopper = match.turnIndex === match.scramStopperIdx;
  if (isStopper) {
    // 1 hit closes any number — always aim at the fat Single!
    const pick =
      profile.tacticalIq >= 0.5
        ? openNums[0] // highest value first (20 -> 19 -> 18 -> 17 -> 16 -> 15 -> Bull)
        : openNums[Math.floor(Math.random() * Math.min(openNums.length, 3))];
    return throwPhysicalDart(pick, 1, profile, false);
  }

  // Scorer: hammer highest open target treble (Pro/Hard) or fat single (Easy)
  const pick =
    profile.tacticalIq >= 0.45
      ? openNums[0]
      : openNums[Math.floor(Math.random() * Math.min(openNums.length, 4))];
  const aimMult: 1 | 2 | 3 =
    pick === 25
      ? profile.tacticalIq >= 0.75
        ? 2
        : 1
      : profile.tacticalIq >= 0.5
        ? 3
        : 1;
  return throwPhysicalDart(pick, aimMult, profile, false);
}
