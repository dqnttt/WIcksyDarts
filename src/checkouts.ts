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
    list.push({ label: `T${i}`, val: i * 3 });
  }
  list.push({ label: 'BULL', val: 50 });
  for (let i = 20; i >= 1; i--) {
    list.push({ label: `D${i}`, val: i * 2 });
  }
  list.push({ label: '25', val: 25 });
  for (let i = 20; i >= 1; i--) {
    list.push({ label: `S${i}`, val: i });
  }
  return list;
})();

function formatSetupDart(label: string): string {
  return label.startsWith('S') ? label.slice(1) : label;
}

function findPreferredRoute(score: number, pref: PreferredDouble): string | null {
  const finVal = doubleValue(pref);
  if (!finVal || score < finVal) return null;

  // 1-dart finish directly on preferred double
  if (score === finVal) return pref;

  const rem = score - finVal;

  // 2-dart finish: prefer a single dart leaving preferred double
  const singleHit = SINGLE_DART_SCORES.find((d) => d.val === rem);
  if (singleHit) {
    return `${formatSetupDart(singleHit.label)} ${pref}`;
  }

  // 3-dart finish: prefer high treble setups first for realistic routes
  for (const d1 of SINGLE_DART_SCORES) {
    if (d1.val >= rem) continue;
    if (d1.val < 20 && score > 80) continue;
    const rem2 = rem - d1.val;
    const d2 = SINGLE_DART_SCORES.find((d) => d.val === rem2);
    if (d2) {
      return `${formatSetupDart(d1.label)} ${formatSetupDart(d2.label)} ${pref}`;
    }
  }
  return null;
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
  preferredDouble: PreferredDouble = 'any'
): SmartCheckoutResult {
  if (!doubleOut) {
    if (score <= 180 && score >= 1) {
      return {
        primary: score <= 60 ? `${score}` : `Finish on ${score}`,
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

  if (BOGEY_NUMBERS.has(score)) {
    return {
      primary: null,
      alternative: null,
      isBogey: true,
      usedPreferred: false,
      targetToken: null,
    };
  }

  const standard = CHECKOUTS[score] ?? null;
  if (preferredDouble === 'any') {
    return {
      primary: standard,
      alternative: null,
      isBogey: false,
      usedPreferred: false,
      targetToken: standard ? standard.split(' ')[0] : null,
    };
  }

  // Keep standard route if it already finishes on the player's favorite double
  if (standard && standard.trim().endsWith(preferredDouble)) {
    return {
      primary: standard,
      alternative: null,
      isBogey: false,
      usedPreferred: true,
      targetToken: standard.split(' ')[0],
    };
  }

  const custom = findPreferredRoute(score, preferredDouble);
  if (custom) {
    const alt = standard && standard !== custom ? standard : null;
    return {
      primary: custom,
      alternative: alt,
      isBogey: false,
      usedPreferred: true,
      targetToken: custom.split(' ')[0],
    };
  }

  return {
    primary: standard,
    alternative: null,
    isBogey: false,
    usedPreferred: false,
    targetToken: standard ? standard.split(' ')[0] : null,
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
