import { CHECKOUTS } from './constants';
import type { PreferredDouble } from './types';

export const ALL_DOUBLE_OPTIONS: Array<{ id: PreferredDouble; label: string; value: number | null }> = [
  { id: 'any', label: 'Standard', value: null },
  ...Array.from({ length: 20 }, (_, i) => {
    const n = 20 - i; // D20 down to D1 for quick access to popular finishes first
    return { id: `D${n}` as PreferredDouble, label: `D${n}`, value: n * 2 };
  }),
  { id: 'BULL', label: 'BULL', value: 50 },
];

export const BOGEY_NUMBERS = new Set([169, 168, 166, 165, 163, 162, 159]);

function doubleValue(pref: PreferredDouble): number | null {
  if (pref === 'any') return null;
  if (pref === 'BULL') return 50;
  const n = parseInt(pref.slice(1), 10);
  return Number.isFinite(n) && n >= 1 && n <= 20 ? n * 2 : null;
}

const SINGLE_DART_SCORES: Array<{ label: string; val: number }> = (() => {
  const list: Array<{ label: string; val: number }> = [];
  for (let i = 20; i >= 1; i--) {
    list.push({ label: `S${i}`, val: i });
  }
  list.push({ label: '25', val: 25 });
  for (let i = 20; i >= 1; i--) {
    list.push({ label: `D${i}`, val: i * 2 });
  }
  list.push({ label: 'BULL', val: 50 });
  for (let i = 20; i >= 1; i--) {
    list.push({ label: `T${i}`, val: i * 3 });
  }
  return list;
})();

const HIGH_SETUP_SCORES: Array<{ label: string; val: number }> = (() => {
  const list: Array<{ label: string; val: number }> = [];
  for (let i = 20; i >= 1; i--) {
    list.push({ label: `T${i}`, val: i * 3 });
  }
  list.push({ label: 'BULL', val: 50 });
  for (let i = 20; i >= 1; i--) {
    list.push({ label: `S${i}`, val: i });
  }
  list.push({ label: '25', val: 25 });
  for (let i = 20; i >= 1; i--) {
    list.push({ label: `D${i}`, val: i * 2 });
  }
  return list;
})();

function formatSetupDart(label: string): string {
  return label.startsWith('S') ? label.slice(1) : label;
}

function formatRoute(tokens: string[]): string {
  return tokens.join(', ');
}

function splitStandardRoute(route: string): string[] {
  return route.trim().split(/[\s,]+/).filter(Boolean);
}

function findDoubleOutRoute(
  score: number,
  pref: PreferredDouble,
  dartsLeft: 1 | 2 | 3
): string[] | null {
  const finVal = doubleValue(pref);
  if (!finVal || score < finVal) return null;

  // 1-dart finish directly on preferred double
  if (score === finVal) return [pref];
  if (dartsLeft < 2) return null;

  const rem = score - finVal;

  // 2-dart finish: prefer clean single (e.g. 14 before D7), then double/treble
  const singleHit = SINGLE_DART_SCORES.find((d) => d.val === rem);
  if (singleHit) {
    return [formatSetupDart(singleHit.label), pref];
  }
  if (dartsLeft < 3) return null;

  // 3-dart finish: prefer high treble setups first, then clean singles for the second dart
  for (const d1 of HIGH_SETUP_SCORES) {
    if (d1.val >= rem) continue;
    if (d1.val < 20 && score > 80) continue;
    const rem2 = rem - d1.val;
    const d2 = SINGLE_DART_SCORES.find((d) => d.val === rem2);
    if (d2) {
      return [formatSetupDart(d1.label), formatSetupDart(d2.label), pref];
    }
  }
  return null;
}

function findAnyDoubleOutWithinDarts(score: number, dartsLeft: 1 | 2 | 3): string[] | null {
  if (dartsLeft === 1) {
    if (score === 50) return ['Bull'];
    if (score >= 2 && score <= 40 && score % 2 === 0) return [`D${score / 2}`];
    return null;
  }

  const standard = CHECKOUTS[score] ? splitStandardRoute(CHECKOUTS[score]) : null;
  if (standard && standard.length <= dartsLeft) return standard;

  if (dartsLeft === 2) {
    // Try finishing doubles in realistic order (Bull, D20, D16, D18, D12, D10, D8, etc.)
    const finOrder: Array<{ label: string; val: number }> = [
      { label: 'D20', val: 40 },
      { label: 'D16', val: 32 },
      { label: 'D18', val: 36 },
      { label: 'D12', val: 24 },
      { label: 'D10', val: 20 },
      { label: 'D8', val: 16 },
      { label: 'Bull', val: 50 },
      ...Array.from({ length: 20 }, (_, i) => {
        const n = 20 - i;
        return { label: `D${n}`, val: n * 2 };
      }),
    ];
    for (const fin of finOrder) {
      const rem = score - fin.val;
      if (rem <= 0) continue;
      const setup = SINGLE_DART_SCORES.find((d) => d.val === rem);
      if (setup) return [formatSetupDart(setup.label), fin.label];
    }
    return null;
  }

  return standard;
}

export interface SmartCheckoutResult {
  primary: string | null;
  alternative: string | null;
  isBogey: boolean;
  usedPreferred: boolean;
  targetToken: string | null;
}

export function getSmartCheckout(
  score: number,
  doubleOut: boolean,
  preferredDouble: PreferredDouble = 'any',
  dartsLeft: 1 | 2 | 3 = 3
): SmartCheckoutResult {
  if (!doubleOut) {
    if (score >= 1 && score <= dartsLeft * 60) {
      const exactSingle = SINGLE_DART_SCORES.find((d) => d.val === score);
      if (dartsLeft === 1 && !exactSingle) {
        return { primary: null, alternative: null, isBogey: false, usedPreferred: false, targetToken: null };
      }
      if (exactSingle) {
        const tok = formatSetupDart(exactSingle.label);
        return {
          primary: tok,
          alternative: null,
          isBogey: false,
          usedPreferred: false,
          targetToken: tok,
        };
      }
      return {
        primary: `Finish on ${score}`,
        alternative: null,
        isBogey: false,
        usedPreferred: false,
        targetToken: null,
      };
    }
    return { primary: null, alternative: null, isBogey: false, usedPreferred: false, targetToken: null };
  }

  if (score > 170 || score < 2) {
    return { primary: null, alternative: null, isBogey: false, usedPreferred: false, targetToken: null };
  }

  if (dartsLeft === 3 && BOGEY_NUMBERS.has(score)) {
    return {
      primary: null,
      alternative: null,
      isBogey: true,
      usedPreferred: false,
      targetToken: null,
    };
  }

  // Strictly enforce max reachable finish for remaining darts
  if (dartsLeft === 1 && (score > 50 || (score > 40 && score !== 50) || (score <= 40 && score % 2 !== 0))) {
    return { primary: null, alternative: null, isBogey: false, usedPreferred: false, targetToken: null };
  }
  if (dartsLeft === 2 && score > 110) {
    return { primary: null, alternative: null, isBogey: false, usedPreferred: false, targetToken: null };
  }

  const standardTokens = findAnyDoubleOutWithinDarts(score, dartsLeft);
  if (!standardTokens) {
    return { primary: null, alternative: null, isBogey: false, usedPreferred: false, targetToken: null };
  }

  const standardText = formatRoute(standardTokens);
  if (preferredDouble === 'any') {
    return {
      primary: standardText,
      alternative: null,
      isBogey: false,
      usedPreferred: false,
      targetToken: standardTokens[0] ?? null,
    };
  }

  // Keep standard route if it already finishes on the player's favorite double
  const stdLast = (standardTokens[standardTokens.length - 1] || '').toUpperCase();
  if (stdLast === preferredDouble.toUpperCase()) {
    return {
      primary: standardText,
      alternative: null,
      isBogey: false,
      usedPreferred: true,
      targetToken: standardTokens[0] ?? null,
    };
  }

  const customTokens = findDoubleOutRoute(score, preferredDouble, dartsLeft);
  if (customTokens && customTokens.length <= dartsLeft) {
    const customText = formatRoute(customTokens);
    const alt = standardText !== customText ? standardText : null;
    return {
      primary: customText,
      alternative: alt,
      isBogey: false,
      usedPreferred: true,
      targetToken: customTokens[0] ?? null,
    };
  }

  return {
    primary: standardText,
    alternative: null,
    isBogey: false,
    usedPreferred: false,
    targetToken: standardTokens[0] ?? null,
  };
}

/** Parse a checkout route token like "T20", "D16", "BULL", "25", or "16" for board highlighting */
export function parseTargetToken(token: string | null): { sec: number; mult: 1 | 2 | 3 } | null {
  if (!token) return null;
  const t = token.toUpperCase();
  if (t === 'BULL') return { sec: 25, mult: 2 };
  if (t === '25') return { sec: 25, mult: 1 };
  if (t.startsWith('T')) {
    const n = parseInt(t.slice(1), 10);
    return n >= 1 && n <= 20 ? { sec: n, mult: 3 } : null;
  }
  if (t.startsWith('D')) {
    const n = parseInt(t.slice(1), 10);
    return n >= 1 && n <= 20 ? { sec: n, mult: 2 } : null;
  }
  const n = parseInt(t, 10);
  return n >= 1 && n <= 20 ? { sec: n, mult: 1 } : null;
}
