import type { CpuDifficultyId, GameMode, HeatmapMode, ThemeId } from './types';

export const STORAGE_KEYS = {
  PLAYERS: 'darts_pro_players_v2',
  HISTORY: 'darts_pro_history_v2',
  SETTINGS: 'darts_pro_settings_v2',
  SAVED_GAMES: 'darts_pro_saved_games_v1',
  ACTIVE_MATCH: 'darts_pro_active_match_v1',
} as const;

export const IDB_CONFIG = {
  name: 'DartsProPersistentVault',
  version: 1,
  store: 'kv_store',
} as const;

export const X01_VARIANTS = [101, 201, 301, 401, 501, 601, 701, 801, 901, 1001] as const;

export const BOARD_SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5] as const;

export const BERMUDA_TARGETS: Array<number | 'DOUBLE' | 'TRIPLE'> = [
  12, 13, 14, 'DOUBLE', 15, 16, 17, 'TRIPLE', 18, 19, 20, 25,
];

export const BERMUDA_EXTENDED_TARGETS: Array<number | 'DOUBLE' | 'TRIPLE'> = [
  1, 2, 3, 4, 5, 'DOUBLE',
  6, 7, 8, 9, 10, 'TRIPLE',
  11, 12, 13, 14, 'DOUBLE',
  15, 16, 17, 'TRIPLE',
  18, 19, 20, 25,
];

export const AVATAR_COLORS = [
  '#10b981',
  '#22c55e',
  '#84cc16',
  '#14b8a6',
  '#06b6d4',
  '#0ea5e9',
  '#3b82f6',
  '#6366f1',
  '#8b5cf6',
  '#a855f7',
  '#d946ef',
  '#ec4899',
  '#f43f5e',
  '#ef4444',
  '#dc2626',
  '#f97316',
  '#fb923c',
  '#f59e0b',
  '#eab308',
  '#facc15',
  '#b45309',
  '#94a3b8',
  '#64748b',
  '#f8fafc',
] as const;

export const THEMES: Array<{ id: ThemeId; label: string; swatch: string; isGradient?: boolean }> = [
  { id: 'emerald', label: 'Emerald', swatch: '#10b981' },
  { id: 'lime', label: 'Lime', swatch: '#84cc16' },
  { id: 'teal', label: 'Teal', swatch: '#14b8a6' },
  { id: 'cyan', label: 'Cyan', swatch: '#06b6d4' },
  { id: 'sky', label: 'Sky', swatch: '#0ea5e9' },
  { id: 'cobalt', label: 'Cobalt', swatch: '#3b82f6' },
  { id: 'indigo', label: 'Indigo', swatch: '#6366f1' },
  { id: 'violet', label: 'Violet', swatch: '#8b5cf6' },
  { id: 'fuchsia', label: 'Fuchsia', swatch: '#d946ef' },
  { id: 'rose', label: 'Rose', swatch: '#f43f5e' },
  { id: 'crimson', label: 'Crimson', swatch: '#ef4444' },
  { id: 'coral', label: 'Coral', swatch: '#f97316' },
  { id: 'amber', label: 'Amber', swatch: '#f59e0b' },
  { id: 'gold', label: 'Gold', swatch: '#eab308' },
  { id: 'copper', label: 'Copper', swatch: '#d97706' },
  { id: 'slate', label: 'Silver', swatch: '#94a3b8' },
  { id: 'grad_sunset', label: 'Sunset', swatch: 'linear-gradient(135deg, #f59e0b, #f43f5e)', isGradient: true },
  { id: 'grad_aurora', label: 'Aurora', swatch: 'linear-gradient(135deg, #10b981, #06b6d4, #6366f1)', isGradient: true },
  { id: 'grad_electric', label: 'Electric', swatch: 'linear-gradient(135deg, #06b6d4, #3b82f6, #8b5cf6)', isGradient: true },
  { id: 'grad_synth', label: 'Synth', swatch: 'linear-gradient(135deg, #8b5cf6, #ec4899)', isGradient: true },
  { id: 'grad_inferno', label: 'Inferno', swatch: 'linear-gradient(135deg, #ef4444, #f97316, #facc15)', isGradient: true },
  { id: 'grad_mint', label: 'Neon Mint', swatch: 'linear-gradient(135deg, #84cc16, #14b8a6)', isGradient: true },
  { id: 'grad_royal', label: 'Royal Gold', swatch: 'linear-gradient(135deg, #facc15, #f97316)', isGradient: true },
  { id: 'grad_twilight', label: 'Twilight', swatch: 'linear-gradient(135deg, #6366f1, #d946ef, #f43f5e)', isGradient: true },
];

export const CPU_DIFFICULTIES: Record<
  CpuDifficultyId,
  {
    id: CpuDifficultyId;
    label: string;
    archetype: string;
    tagline: string;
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
> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    archetype: 'Pub Player',
    tagline: 'Wide scatter · Aims safe singles · Basic finishes',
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

export const EXTRA_MODES: Array<{ id: Exclude<GameMode, 'x01' | 'cricket' | 'golf' | 'killer'>; label: string; desc: string }> = [
  { id: 'clock', label: 'Around the Clock', desc: '1-20 & Bull in order' },
  { id: 'shanghai', label: 'Shanghai', desc: 'Target rounds + S/D/T combo' },
  { id: 'bobs27', label: "Bob's 27", desc: 'Doubles D1-D20 & Bull ladder' },
  { id: 'bermuda', label: 'Bermuda Triangle', desc: 'Halve-it target sequence' },
  { id: 'scram', label: 'Scram', desc: 'Stopper closes vs scorer builds' },
];

export const HEATMAP_MODES: Array<{ id: HeatmapMode; label: string; shortLabel: string }> = [
  { id: 'x01', label: 'X01', shortLabel: 'X01' },
  { id: 'cricket', label: 'Cricket', shortLabel: 'Cricket' },
  { id: 'killer', label: 'Killer', shortLabel: 'Killer' },
  { id: 'clock', label: 'Around the Clock', shortLabel: 'Clock' },
  { id: 'shanghai', label: 'Shanghai', shortLabel: 'Shanghai' },
  { id: 'bobs27', label: "Bob's 27", shortLabel: "Bob's 27" },
  { id: 'bermuda', label: 'Bermuda Triangle', shortLabel: 'Bermuda' },
  { id: 'scram', label: 'Scram', shortLabel: 'Scram' },
];

export function isHeatmapMode(mode: GameMode): mode is HeatmapMode {
  return mode !== 'golf';
}

export const ALL_MODE_META: Record<GameMode, { label: string; desc: string; rules: string }> = {
  x01: {
    label: 'X01',
    desc: '101-1001 countdown',
    rules:
      'Start on your chosen score (such as 501) and count down to zero. With Double Out enabled, your final dart must land on a Double or Bullseye. Going below zero, leaving 1, or finishing without a double busts your turn.',
  },
  golf: {
    label: 'Darts Golf',
    desc: '18 holes + playoff',
    rules:
      'Play 18 Par 3 holes aiming at numbers 1 through 18. Double is 1 stroke (-2), Triple is 2 (-1), Single is 3 (Par), and Miss is 5 (+2). Lowest total wins; ties go to playoff holes 19-20, then Sudden Death.',
  },
  cricket: {
    label: 'Cricket',
    desc: '20-15 & Bull',
    rules:
      'Close 20 down to 15 and Bull by hitting each 3 times (Single = 1, Double = 2, Triple = 3). Extra hits on a closed number score points while opponents remain open. First to close all with equal or highest points wins.',
  },
  killer: {
    label: 'Killer',
    desc: 'Party elimination',
    rules:
      'Each player gets a target number (1-20) and starting lives. Hit your own Double to become Killer, then hit rivals numbers to remove their lives. Last player standing wins.',
  },
  clock: {
    label: 'Around the Clock',
    desc: '1-20 & Bull in order',
    rules:
      'Hit 1 through 20 and finish on Bull in sequence. Toggle Double/Triple skips on or off in setup. First player to clear Bull wins.',
  },
  shanghai: {
    label: 'Shanghai',
    desc: 'Target rounds + S/D/T combo',
    rules:
      'Target numbers 1 through 7 (or 20) in order. Missing all 3 darts subtracts the round number (minimum 0). Hit a Single, Double, and Triple of the target in one turn for an instant Shanghai win.',
  },
  bobs27: {
    label: "Bob's 27",
    desc: 'Doubles D1-D20 & Bull ladder',
    rules:
      'Start on 27 and throw 3 darts at each double from D1 to D20 and Bull. Each hit adds its value; missing all 3 subtracts that double value (minimum 0). Highest score wins.',
  },
  bermuda: {
    label: 'Bermuda Triangle',
    desc: 'Halve-it target sequence',
    rules:
      'Follow the sequence 12, 13, 14, any Double, 15, 16, 17, any Triple, 18, 19, 20, Bull. Hits add points, while missing all 3 darts halves your score (rounded up).',
  },
  scram: {
    label: 'Scram',
    desc: 'Stopper closes vs scorer builds',
    rules:
      'The Stopper closes 15-20 and Bull (1 hit closes each) while the Scorer racks up points on open targets. Halfway through, roles swap and the second Scorer tries to beat the first total.',
  },
};

export const CHECKOUTS: Record<number, string> = {
  170: 'T20 T20 Bull', 167: 'T20 T19 Bull', 164: 'T20 T18 Bull', 161: 'T20 T17 Bull',
  160: 'T20 T20 D20', 158: 'T20 T20 D19', 157: 'T20 T19 D20', 156: 'T20 T20 D18',
  155: 'T20 T19 D19', 154: 'T20 T18 D20', 153: 'T20 T19 D18', 152: 'T20 T20 D16',
  151: 'T20 T17 D20', 150: 'T20 T18 D18', 149: 'T20 T19 D16', 148: 'T20 T20 D14',
  147: 'T20 T17 D18', 146: 'T20 T18 D16', 145: 'T20 T15 D20', 144: 'T20 T20 D12',
  143: 'T20 T17 D16', 142: 'T20 T14 D20', 141: 'T20 T19 D12', 140: 'T20 T20 D10',
  139: 'T20 T13 D20', 138: 'T20 T18 D12', 137: 'T20 T19 D10', 136: 'T20 T20 D8',
  135: 'Bull T15 D20', 134: 'T20 T14 D16', 133: 'T20 T19 D8', 132: 'Bull Bull D16',
  131: 'T20 T13 D16', 130: 'T20 T18 D8', 129: 'T19 T16 D12', 128: 'T18 T14 D16',
  127: 'T20 T17 D8', 126: 'T19 T19 D6', 125: 'Bull T15 D15', 124: 'T20 T16 D8',
  123: 'T19 T16 D9', 122: 'T18 T18 D7', 121: 'T20 T11 D14', 120: 'T20 20 D20',
  119: 'T19 T12 D13', 118: 'T20 18 D20', 117: 'T20 17 D20', 116: 'T20 16 D20',
  115: 'T20 15 D20', 114: 'T20 14 D20', 113: 'T20 13 D20', 112: 'T20 12 D20',
  111: 'T20 19 D16', 110: 'T20 10 D20', 109: 'T20 9 D20', 108: 'T20 16 D16',
  107: 'T19 10 D20', 106: 'T20 6 D20', 105: 'T20 13 D16', 104: 'T18 10 D20',
  103: 'T20 3 D20', 102: 'T20 10 D16', 101: 'T17 10 D20', 100: 'T20 D20',
  99: 'T19 10 D16', 98: 'T20 D19', 97: 'T19 D20', 96: 'T20 D18',
  95: 'T19 D19', 94: 'T18 D20', 93: 'T19 D18', 92: 'T20 D16',
  91: 'T17 D20', 90: 'T18 D18', 89: 'T19 D16', 88: 'T16 D20',
  87: 'T17 D18', 86: 'T18 D16', 85: 'T15 D20', 84: 'T20 D12',
  83: 'T17 D16', 82: 'Bull D16', 81: 'T19 D12', 80: 'T20 D10',
  79: 'T13 D20', 78: 'T18 D12', 77: 'T19 D10', 76: 'T20 D8',
  75: 'T17 D12', 74: 'T14 D16', 73: 'T19 D8', 72: 'T16 D12',
  71: 'T13 D16', 70: 'T18 D8', 69: 'T19 D6', 68: 'T20 D4',
  67: 'T17 D8', 66: 'T10 D18', 65: '25 D20', 64: 'T16 D8',
  63: 'T13 D12', 62: 'T10 D16', 61: '25 D18', 60: '20 D20',
  59: '19 D20', 58: '18 D20', 57: '17 D20', 56: '16 D20',
  55: '15 D20', 54: '14 D20', 53: '13 D20', 52: '12 D20',
  51: '11 D20', 50: 'Bull', 49: '9 D20', 48: '16 D16',
  47: '15 D16', 46: '6 D20', 45: '13 D16', 44: '12 D16',
  43: '3 D20', 42: '10 D16', 41: '9 D16', 40: 'D20',
  39: '7 D16', 38: 'D19', 37: '5 D16', 36: 'D18',
  35: '3 D16', 34: 'D17', 33: '1 D16', 32: 'D16',
  31: '15 D8', 30: 'D15', 29: '13 D8', 28: 'D14',
  27: '11 D8', 26: 'D13', 25: '9 D8', 24: 'D12',
  23: '7 D8', 22: 'D11', 21: '5 D8', 20: 'D10',
  19: '3 D8', 18: 'D9', 17: '1 D8', 16: 'D8',
  15: '7 D4', 14: 'D7', 13: '5 D4', 12: 'D6',
  11: '3 D4', 10: 'D5', 9: '1 D4', 8: 'D4',
  7: '3 D2', 6: 'D3', 5: '1 D2', 4: 'D2',
  3: '1 D1', 2: 'D1',
};
