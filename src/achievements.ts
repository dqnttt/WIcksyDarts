import { getBermudaVariantFromHistory, getShanghaiVariantFromHistory, matchHasHandicap } from './engine';
import type { MatchHistoryItem, PlayerProfile } from './types';

export type BadgeCategory =
  | 'all'
  | 'overall'
  | 'x01'
  | 'cricket'
  | 'golf'
  | 'killer'
  | 'clock'
  | 'shanghai'
  | 'bobs27'
  | 'bermuda'
  | 'scram';

export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';

export interface BadgeStatus {
  id: string;
  title: string;
  description: string;
  category: Exclude<BadgeCategory, 'all'>;
  tier: BadgeTier;
  unlocked: boolean;
  progressText: string;
  progressPct: number;
}

interface BadgeDef {
  id: string;
  title: string;
  description: string;
  category: Exclude<BadgeCategory, 'all'>;
  tier: BadgeTier;
  evaluate: (p: PlayerProfile, h: MatchHistoryItem[]) => { current: number; target: number; customText?: string };
}

function countModeGames(p: PlayerProfile, h: MatchHistoryItem[], modes: string[]) {
  return h.filter((m) => modes.includes(m.mode) && m.participantIds.includes(p.id)).length;
}

function countModeWins(p: PlayerProfile, h: MatchHistoryItem[], modes: string[]) {
  return h.filter((m) => modes.includes(m.mode) && m.winnerId === p.id).length;
}

function getBestModeScore(
  p: PlayerProfile,
  h: MatchHistoryItem[],
  mode: string,
  predicate?: (m: MatchHistoryItem) => boolean
): number {
  let best = -Infinity;
  h.forEach((m) => {
    if (m.mode !== mode) return;
    if (predicate && !predicate(m)) return;
    const raw = m.perPlayerStats?.[p.id]?.score;
    if (raw !== undefined && Number.isFinite(Number(raw))) {
      best = Math.max(best, Number(raw));
    }
  });
  return best === -Infinity ? 0 : best;
}

function getBestClockDarts(p: PlayerProfile, h: MatchHistoryItem[]): number | null {
  let best: number | null = null;
  h.forEach((m) => {
    if (m.mode !== 'clock' || m.winnerId !== p.id) return;
    const d = Number(m.perPlayerStats?.[p.id]?.darts ?? m.perPlayerStats?.[p.id]?.dartsThrown ?? 0);
    if (Number.isFinite(d) && d > 0) {
      if (best === null || d < best) best = d;
    }
  });
  return best;
}

function countShanghaiCombos(p: PlayerProfile, h: MatchHistoryItem[]): number {
  let total = 0;
  h.forEach((m) => {
    if (m.mode !== 'shanghai') return;
    const st = m.perPlayerStats?.[p.id];
    if (st?.shanghaiWin || st?.isShanghai || /shanghai/i.test(String(st?.winReason || ''))) {
      total += 1;
    }
  });
  return total;
}

function computeBestWinStreak(p: PlayerProfile, h: MatchHistoryItem[]): number {
  const ordered = [...h]
    .filter((m) => m.participantIds.includes(p.id))
    .sort((a, b) => a.timestamp - b.timestamp);
  let best = 0;
  let curr = 0;
  ordered.forEach((m) => {
    if (m.winnerId === p.id) {
      curr += 1;
      if (curr > best) best = curr;
    } else {
      curr = 0;
    }
  });
  return best;
}

function countDistinctModesPlayed(p: PlayerProfile, h: MatchHistoryItem[]): number {
  const set = new Set<string>();
  h.forEach((m) => {
    if (m.participantIds.includes(p.id)) set.add(m.mode);
  });
  return set.size;
}

function countBigPartyWins(p: PlayerProfile, h: MatchHistoryItem[]): number {
  return h.filter((m) => m.winnerId === p.id && m.participantIds.length >= 4).length;
}

export const BADGE_CATEGORIES: Array<{ id: BadgeCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'overall', label: 'Overall' },
  { id: 'x01', label: 'X01' },
  { id: 'cricket', label: 'Cricket' },
  { id: 'golf', label: 'Golf' },
  { id: 'killer', label: 'Killer' },
  { id: 'clock', label: 'Clock' },
  { id: 'shanghai', label: 'Shanghai' },
  { id: 'bobs27', label: "Bob's 27" },
  { id: 'bermuda', label: 'Bermuda' },
  { id: 'scram', label: 'Scram' },
];

export const BADGE_DEFS: BadgeDef[] = [
  // =========================================================================
  // OVERALL (Easy -> Super Hard)
  // =========================================================================
  {
    id: 'first_match',
    title: 'First Throw',
    description: 'Complete your first match',
    category: 'overall',
    tier: 'bronze',
    evaluate: (p) => ({ current: p.gamesPlayed, target: 1 }),
  },
  {
    id: 'first_win',
    title: 'Winner Winner',
    description: 'Win your first match in any mode',
    category: 'overall',
    tier: 'bronze',
    evaluate: (p) => ({ current: p.wins, target: 1 }),
  },
  {
    id: 'matches_10',
    title: 'Getting Warmed Up',
    description: 'Play 10 total matches',
    category: 'overall',
    tier: 'bronze',
    evaluate: (p) => ({ current: p.gamesPlayed, target: 10 }),
  },
  {
    id: 'all_rounder',
    title: 'All-Rounder',
    description: 'Play 5 different game modes',
    category: 'overall',
    tier: 'silver',
    evaluate: (p, h) => ({ current: countDistinctModesPlayed(p, h), target: 5 }),
  },
  {
    id: 'streak_3',
    title: 'Hat Trick',
    description: 'Win 3 matches in a row',
    category: 'overall',
    tier: 'silver',
    evaluate: (p, h) => ({ current: computeBestWinStreak(p, h), target: 3 }),
  },
  {
    id: 'matches_25',
    title: 'Oche Regular',
    description: 'Play 25 total matches',
    category: 'overall',
    tier: 'silver',
    evaluate: (p) => ({ current: p.gamesPlayed, target: 25 }),
  },
  {
    id: 'party_crowd_win',
    title: 'Crowd Pleaser',
    description: 'Win a match with 4+ players',
    category: 'overall',
    tier: 'silver',
    evaluate: (p, h) => ({ current: countBigPartyWins(p, h), target: 1 }),
  },
  {
    id: 'streak_5',
    title: 'Unstoppable',
    description: 'Win 5 matches in a row',
    category: 'overall',
    tier: 'gold',
    evaluate: (p, h) => ({ current: computeBestWinStreak(p, h), target: 5 }),
  },
  {
    id: 'wins_20',
    title: 'House Champion',
    description: 'Earn 20 career victories',
    category: 'overall',
    tier: 'gold',
    evaluate: (p) => ({ current: p.wins, target: 20 }),
  },
  {
    id: 'matches_100',
    title: 'Centurion',
    description: 'Play 100 total matches',
    category: 'overall',
    tier: 'platinum',
    evaluate: (p) => ({ current: p.gamesPlayed, target: 100 }),
  },
  {
    id: 'wins_50',
    title: 'Club Icon',
    description: 'Earn 50 career victories',
    category: 'overall',
    tier: 'platinum',
    evaluate: (p) => ({ current: p.wins, target: 50 }),
  },
  {
    id: 'streak_10',
    title: 'Invincible',
    description: 'Win 10 matches in a row',
    category: 'overall',
    tier: 'diamond',
    evaluate: (p, h) => ({ current: computeBestWinStreak(p, h), target: 10 }),
  },
  {
    id: 'grand_master',
    title: 'Mode Master',
    description: 'Play all 9 game modes',
    category: 'overall',
    tier: 'diamond',
    evaluate: (p, h) => ({ current: countDistinctModesPlayed(p, h), target: 9 }),
  },
  {
    id: 'wins_100',
    title: 'Oche Legend',
    description: 'Reach 100 career victories',
    category: 'overall',
    tier: 'diamond',
    evaluate: (p) => ({ current: p.wins, target: 100 }),
  },

  // =========================================================================
  // X01 (Easy -> Super Hard)
  // =========================================================================
  {
    id: 'x01_first_win',
    title: 'First Checkout',
    description: 'Win your first X01 match',
    category: 'x01',
    tier: 'bronze',
    evaluate: (p) => ({ current: p.stats.x01.overall.wins, target: 1 }),
  },
  {
    id: 'x01_ton',
    title: 'Ton Up',
    description: 'Score 100+ in a single turn',
    category: 'x01',
    tier: 'bronze',
    evaluate: (p) => {
      const total = p.stats.x01.overall.c100 + p.stats.x01.overall.c140 + p.stats.x01.overall.c180;
      return { current: total, target: 1 };
    },
  },
  {
    id: 'x01_co_60',
    title: 'Tidy Finish',
    description: 'Hit a 60+ checkout',
    category: 'x01',
    tier: 'bronze',
    evaluate: (p) => ({
      current: p.stats.x01.overall.bestCheckout,
      target: 60,
      customText: `Best ${p.stats.x01.overall.bestCheckout || 0}/60`,
    }),
  },
  {
    id: 'x01_ton_40',
    title: 'Heavy Scorer',
    description: 'Hit a 140+ visit in X01',
    category: 'x01',
    tier: 'silver',
    evaluate: (p) => {
      const total = p.stats.x01.overall.c140 + p.stats.x01.overall.c180;
      return { current: total, target: 1 };
    },
  },
  {
    id: 'x01_tons_25',
    title: 'Powerhouse',
    description: 'Hit 25 career 100+ visits',
    category: 'x01',
    tier: 'silver',
    evaluate: (p) => {
      const total = p.stats.x01.overall.c100 + p.stats.x01.overall.c140 + p.stats.x01.overall.c180;
      return { current: total, target: 25 };
    },
  },
  {
    id: 'x01_avg_60',
    title: 'League Pace',
    description: 'Maintain a 60+ 3-dart avg (min 3 games)',
    category: 'x01',
    tier: 'silver',
    evaluate: (p) => {
      const avg =
        p.stats.x01.overall.darts > 0
          ? (p.stats.x01.overall.points / p.stats.x01.overall.darts) * 3
          : 0;
      const enough = p.stats.x01.overall.games >= 3;
      return {
        current: enough ? Math.floor(avg) : 0,
        target: 60,
        customText: enough ? `${avg.toFixed(1)} avg` : `${p.stats.x01.overall.games}/3 games`,
      };
    },
  },
  {
    id: 'x01_10_wins',
    title: 'X01 Specialist',
    description: 'Win 10 X01 matches',
    category: 'x01',
    tier: 'silver',
    evaluate: (p) => ({ current: p.stats.x01.overall.wins, target: 10 }),
  },
  {
    id: 'x01_first_180',
    title: 'ONE HUNDRED & 80!',
    description: 'Hit your first maximum 180',
    category: 'x01',
    tier: 'gold',
    evaluate: (p) => ({ current: p.stats.x01.overall.c180, target: 1 }),
  },
  {
    id: 'x01_ton_checkout',
    title: 'Ton-Plus Finish',
    description: 'Hit a 100+ checkout',
    category: 'x01',
    tier: 'gold',
    evaluate: (p) => ({
      current: p.stats.x01.overall.bestCheckout,
      target: 100,
      customText: `Best ${p.stats.x01.overall.bestCheckout || 0}/100`,
    }),
  },
  {
    id: 'x01_fast_leg',
    title: 'Quick Fire',
    description: 'Finish a leg in 21 darts or fewer',
    category: 'x01',
    tier: 'gold',
    evaluate: (p) => {
      const best = p.stats.x01.overall.bestLeg;
      return {
        current: best !== null && best <= 21 ? 1 : 0,
        target: 1,
        customText: best !== null ? `Best ${best} darts` : 'No leg won yet',
      };
    },
  },
  {
    id: 'x01_avg_75',
    title: 'County Standard',
    description: 'Hold a 75+ 3-dart avg (min 5 games)',
    category: 'x01',
    tier: 'platinum',
    evaluate: (p) => {
      const avg =
        p.stats.x01.overall.darts > 0
          ? (p.stats.x01.overall.points / p.stats.x01.overall.darts) * 3
          : 0;
      const enough = p.stats.x01.overall.games >= 5;
      return {
        current: enough ? Math.floor(avg) : 0,
        target: 75,
        customText: enough ? `${avg.toFixed(1)} avg` : `${p.stats.x01.overall.games}/5 games`,
      };
    },
  },
  {
    id: 'x01_18_darter',
    title: '18-Dart Clinic',
    description: 'Finish a leg in 18 darts or fewer',
    category: 'x01',
    tier: 'platinum',
    evaluate: (p) => {
      const best = p.stats.x01.overall.bestLeg;
      return {
        current: best !== null && best <= 18 ? 1 : 0,
        target: 1,
        customText: best !== null ? `Best ${best} darts` : 'No leg won yet',
      };
    },
  },
  {
    id: 'x01_five_180s',
    title: 'Treble 20 Machine',
    description: 'Hit 5 career 180s',
    category: 'x01',
    tier: 'platinum',
    evaluate: (p) => ({ current: p.stats.x01.overall.c180, target: 5 }),
  },
  {
    id: 'x01_big_fish',
    title: 'THE BIG FISH',
    description: 'Check out the maximum 170',
    category: 'x01',
    tier: 'diamond',
    evaluate: (p) => ({
      current: p.stats.x01.overall.bestCheckout,
      target: 170,
      customText: `Best ${p.stats.x01.overall.bestCheckout || 0}/170`,
    }),
  },
  {
    id: 'x01_15_darter',
    title: 'Premier League Leg',
    description: 'Finish a leg in 15 darts or fewer',
    category: 'x01',
    tier: 'diamond',
    evaluate: (p) => {
      const best = p.stats.x01.overall.bestLeg;
      return {
        current: best !== null && best <= 15 ? 1 : 0,
        target: 1,
        customText: best !== null ? `Best ${best} darts` : 'No leg won yet',
      };
    },
  },
  {
    id: 'x01_twenty_180s',
    title: 'Maximum Royalty',
    description: 'Hit 20 career 180s',
    category: 'x01',
    tier: 'diamond',
    evaluate: (p) => ({ current: p.stats.x01.overall.c180, target: 20 }),
  },

  // =========================================================================
  // CRICKET
  // =========================================================================
  {
    id: 'cr_first_win',
    title: 'Cricket Debut',
    description: 'Win a match of Cricket',
    category: 'cricket',
    tier: 'bronze',
    evaluate: (p) => ({ current: p.stats.cricket.wins, target: 1 }),
  },
  {
    id: 'cr_games_5',
    title: 'Tactical Mind',
    description: 'Play 5 Cricket matches',
    category: 'cricket',
    tier: 'bronze',
    evaluate: (p) => ({ current: p.stats.cricket.games, target: 5 }),
  },
  {
    id: 'cr_bull_hunter',
    title: 'Bullseye Tactician',
    description: 'Hit 10 double bulls in Cricket',
    category: 'cricket',
    tier: 'silver',
    evaluate: (p) => ({ current: p.stats.cricket.bulls, target: 10 }),
  },
  {
    id: 'cr_high_points',
    title: 'Point Piler',
    description: 'Finish a Cricket match with 300+ pts',
    category: 'cricket',
    tier: 'silver',
    evaluate: (p) => ({
      current: p.stats.cricket.highPoints,
      target: 300,
      customText: `High ${p.stats.cricket.highPoints}/300`,
    }),
  },
  {
    id: 'cr_triples_25',
    title: 'Triple Threat',
    description: 'Land 25 triples in Cricket',
    category: 'cricket',
    tier: 'gold',
    evaluate: (p) => ({ current: p.stats.cricket.triples, target: 25 }),
  },
  {
    id: 'cr_wins_10',
    title: 'Board Closer',
    description: 'Win 10 Cricket matches',
    category: 'cricket',
    tier: 'platinum',
    evaluate: (p) => ({ current: p.stats.cricket.wins, target: 10 }),
  },
  {
    id: 'cr_triples_100',
    title: 'Bed Wrecking Crew',
    description: 'Land 100 career triples in Cricket',
    category: 'cricket',
    tier: 'diamond',
    evaluate: (p) => ({ current: p.stats.cricket.triples, target: 100 }),
  },
  {
    id: 'cr_high_500',
    title: 'Runaway Score',
    description: 'Finish a Cricket match with 500+ pts',
    category: 'cricket',
    tier: 'diamond',
    evaluate: (p) => ({
      current: p.stats.cricket.highPoints,
      target: 500,
      customText: `High ${p.stats.cricket.highPoints}/500`,
    }),
  },

  // =========================================================================
  // DARTS GOLF
  // =========================================================================
  {
    id: 'golf_first_win',
    title: 'Clubhouse Leader',
    description: 'Win a round of Darts Golf',
    category: 'golf',
    tier: 'bronze',
    evaluate: (p) => ({ current: p.stats.golf.wins, target: 1 }),
  },
  {
    id: 'golf_rounds_5',
    title: 'Weekend Golfer',
    description: 'Complete 5 rounds of Darts Golf',
    category: 'golf',
    tier: 'bronze',
    evaluate: (p) => ({ current: p.stats.golf.rounds, target: 5 }),
  },
  {
    id: 'golf_ace',
    title: 'Ace of Spades',
    description: 'Score a Hole in One (Double)',
    category: 'golf',
    tier: 'silver',
    evaluate: (p) => ({ current: p.stats.golf.aces, target: 1 }),
  },
  {
    id: 'golf_birdies_10',
    title: 'Birdie Hunter',
    description: 'Rack up 10 Birdies across rounds',
    category: 'golf',
    tier: 'silver',
    evaluate: (p) => ({ current: p.stats.golf.birdies, target: 10 }),
  },
  {
    id: 'golf_sub_par',
    title: 'Under Par',
    description: 'Complete 18 holes under 54 strokes',
    category: 'golf',
    tier: 'gold',
    evaluate: (p) => {
      const best = p.stats.golf.bestStrokes;
      return {
        current: best !== null && best < 54 ? 1 : 0,
        target: 1,
        customText: best !== null ? `Best ${best} (par 54)` : 'No round yet',
      };
    },
  },
  {
    id: 'golf_aces_10',
    title: 'Laser Approach',
    description: 'Score 10 career Holes in One',
    category: 'golf',
    tier: 'platinum',
    evaluate: (p) => ({ current: p.stats.golf.aces, target: 10 }),
  },
  {
    id: 'golf_scratch',
    title: 'Tour Pro Card',
    description: 'Finish 18 holes in 40 strokes or fewer',
    category: 'golf',
    tier: 'platinum',
    evaluate: (p) => {
      const best = p.stats.golf.bestStrokes;
      return {
        current: best !== null && best <= 40 ? 1 : 0,
        target: 1,
        customText: best !== null ? `Best ${best} strokes` : 'No round yet',
      };
    },
  },
  {
    id: 'golf_green_jacket',
    title: 'Green Jacket',
    description: 'Finish 18 holes in 32 strokes or fewer',
    category: 'golf',
    tier: 'diamond',
    evaluate: (p) => {
      const best = p.stats.golf.bestStrokes;
      return {
        current: best !== null && best <= 32 ? 1 : 0,
        target: 1,
        customText: best !== null ? `Best ${best} strokes` : 'No round yet',
      };
    },
  },

  // =========================================================================
  // KILLER
  // =========================================================================
  {
    id: 'killer_first_win',
    title: 'Last Standing',
    description: 'Win a game of Killer',
    category: 'killer',
    tier: 'bronze',
    evaluate: (p) => ({ current: p.stats.killer.wins, target: 1 }),
  },
  {
    id: 'killer_first_elim',
    title: 'First Blood',
    description: 'Eliminate your first rival in Killer',
    category: 'killer',
    tier: 'bronze',
    evaluate: (p) => ({ current: p.stats.killer.eliminations, target: 1 }),
  },
  {
    id: 'killer_elims_5',
    title: 'Bounty Hunter',
    description: 'Eliminate 5 players in Killer',
    category: 'killer',
    tier: 'silver',
    evaluate: (p) => ({ current: p.stats.killer.eliminations, target: 5 }),
  },
  {
    id: 'killer_kills_25',
    title: 'Merciless',
    description: 'Take 25 rival lives in Killer',
    category: 'killer',
    tier: 'gold',
    evaluate: (p) => ({ current: p.stats.killer.kills, target: 25 }),
  },
  {
    id: 'killer_wins_10',
    title: 'Apex Predator',
    description: 'Win 10 games of Killer',
    category: 'killer',
    tier: 'platinum',
    evaluate: (p) => ({ current: p.stats.killer.wins, target: 10 }),
  },
  {
    id: 'killer_kills_100',
    title: 'Grim Reaper',
    description: 'Take 100 career rival lives',
    category: 'killer',
    tier: 'diamond',
    evaluate: (p) => ({ current: p.stats.killer.kills, target: 100 }),
  },

  // =========================================================================
  // AROUND THE CLOCK
  // =========================================================================
  {
    id: 'clock_first_game',
    title: 'On the Dial',
    description: 'Finish a match of Around the Clock',
    category: 'clock',
    tier: 'bronze',
    evaluate: (p, h) => ({ current: countModeGames(p, h, ['clock']), target: 1 }),
  },
  {
    id: 'clock_win',
    title: 'Beat the Clock',
    description: 'Win Around the Clock',
    category: 'clock',
    tier: 'bronze',
    evaluate: (p, h) => ({ current: countModeWins(p, h, ['clock']), target: 1 }),
  },
  {
    id: 'clock_wins_5',
    title: 'Steady Hands',
    description: 'Win 5 Around the Clock matches',
    category: 'clock',
    tier: 'silver',
    evaluate: (p, h) => ({ current: countModeWins(p, h, ['clock']), target: 5 }),
  },
  {
    id: 'clock_under_45',
    title: 'Speed Runner',
    description: 'Win Around the Clock in 45 darts or fewer',
    category: 'clock',
    tier: 'gold',
    evaluate: (p, h) => {
      const best = getBestClockDarts(p, h);
      return {
        current: best !== null && best <= 45 ? 1 : 0,
        target: 1,
        customText: best !== null ? `Best ${best} darts` : 'No win yet',
      };
    },
  },
  {
    id: 'clock_under_30',
    title: 'Precision Timer',
    description: 'Win Around the Clock in 30 darts or fewer',
    category: 'clock',
    tier: 'platinum',
    evaluate: (p, h) => {
      const best = getBestClockDarts(p, h);
      return {
        current: best !== null && best <= 30 ? 1 : 0,
        target: 1,
        customText: best !== null ? `Best ${best} darts` : 'No win yet',
      };
    },
  },
  {
    id: 'clock_under_22',
    title: 'Metronome',
    description: 'Win Around the Clock in 22 darts or fewer',
    category: 'clock',
    tier: 'diamond',
    evaluate: (p, h) => {
      const best = getBestClockDarts(p, h);
      return {
        current: best !== null && best <= 22 ? 1 : 0,
        target: 1,
        customText: best !== null ? `Best ${best} darts` : 'No win yet',
      };
    },
  },

  // =========================================================================
  // SHANGHAI (1-7 & 1-20)
  // =========================================================================
  {
    id: 'shanghai_first_game',
    title: 'Board Explorer',
    description: 'Complete a game of Shanghai',
    category: 'shanghai',
    tier: 'bronze',
    evaluate: (p, h) => ({ current: countModeGames(p, h, ['shanghai']), target: 1 }),
  },
  {
    id: 'shanghai_win',
    title: 'Eastern Promise',
    description: 'Win a match of Shanghai (1–7 or 1–20)',
    category: 'shanghai',
    tier: 'silver',
    evaluate: (p, h) => ({ current: countModeWins(p, h, ['shanghai']), target: 1 }),
  },
  {
    id: 'shanghai_20_win',
    title: 'Full Distance',
    description: 'Win a full 1–20 Shanghai match',
    category: 'shanghai',
    tier: 'silver',
    evaluate: (p, h) => ({
      current: h.filter((m) => getShanghaiVariantFromHistory(m) === '20' && m.winnerId === p.id).length,
      target: 1,
    }),
  },
  {
    id: 'shanghai_7_120',
    title: 'Lucky Seven',
    description: 'Score 120+ in Shanghai 1–7',
    category: 'shanghai',
    tier: 'gold',
    evaluate: (p, h) => {
      const best = getBestModeScore(p, h, 'shanghai', (m) => getShanghaiVariantFromHistory(m) === '7');
      return { current: best, target: 120, customText: `Best ${best}/120` };
    },
  },
  {
    id: 'shanghai_combo',
    title: 'SHANGHAI!',
    description: 'Win instantly with a Single, Double & Triple combo',
    category: 'shanghai',
    tier: 'platinum',
    evaluate: (p, h) => ({ current: countShanghaiCombos(p, h), target: 1 }),
  },
  {
    id: 'shanghai_20_500',
    title: 'Dynasty High',
    description: 'Score 500+ in a 1–20 Shanghai match',
    category: 'shanghai',
    tier: 'diamond',
    evaluate: (p, h) => {
      const best = getBestModeScore(p, h, 'shanghai', (m) => getShanghaiVariantFromHistory(m) === '20');
      return { current: best, target: 500, customText: `Best ${best}/500` };
    },
  },

  // =========================================================================
  // BOB'S 27
  // =========================================================================
  {
    id: 'bobs27_first',
    title: 'Double Duty',
    description: "Finish a round of Bob's 27",
    category: 'bobs27',
    tier: 'bronze',
    evaluate: (p, h) => ({ current: countModeGames(p, h, ['bobs27']), target: 1 }),
  },
  {
    id: 'bobs27_win',
    title: "Bob's Favourite",
    description: "Win a game of Bob's 27",
    category: 'bobs27',
    tier: 'silver',
    evaluate: (p, h) => ({ current: countModeWins(p, h, ['bobs27']), target: 1 }),
  },
  {
    id: 'bobs27_pos',
    title: 'Double Survivor',
    description: "Finish Bob's 27 with 100+ points",
    category: 'bobs27',
    tier: 'gold',
    evaluate: (p, h) => {
      const best = getBestModeScore(p, h, 'bobs27');
      return { current: best, target: 100, customText: `High ${best}/100` };
    },
  },
  {
    id: 'bobs27_250',
    title: 'Outer Ring Ace',
    description: "Finish Bob's 27 with 250+ points",
    category: 'bobs27',
    tier: 'platinum',
    evaluate: (p, h) => {
      const best = getBestModeScore(p, h, 'bobs27');
      return { current: best, target: 250, customText: `High ${best}/250` };
    },
  },
  {
    id: 'bobs27_500',
    title: 'Double Vision',
    description: "Finish Bob's 27 with 500+ points",
    category: 'bobs27',
    tier: 'diamond',
    evaluate: (p, h) => {
      const best = getBestModeScore(p, h, 'bobs27');
      return { current: best, target: 500, customText: `High ${best}/500` };
    },
  },

  // =========================================================================
  // BERMUDA TRIANGLE (12-20 & Bull / 1-20 & Bull)
  // =========================================================================
  {
    id: 'bermuda_first',
    title: 'Entered the Mist',
    description: 'Finish a match of Bermuda Triangle',
    category: 'bermuda',
    tier: 'bronze',
    evaluate: (p, h) => ({ current: countModeGames(p, h, ['bermuda']), target: 1 }),
  },
  {
    id: 'bermuda_win',
    title: 'Lost in the Triangle',
    description: 'Win a Bermuda Classic (12–20 & Bull) match',
    category: 'bermuda',
    tier: 'silver',
    evaluate: (p, h) => ({
      current: h.filter((m) => getBermudaVariantFromHistory(m) === 'classic' && m.winnerId === p.id).length,
      target: 1,
    }),
  },
  {
    id: 'bermuda_ext_win',
    title: 'Full Voyage',
    description: 'Win a Bermuda 1–20 & Bull (25-round) match',
    category: 'bermuda',
    tier: 'silver',
    evaluate: (p, h) => ({
      current: h.filter((m) => getBermudaVariantFromHistory(m) === 'extended' && m.winnerId === p.id).length,
      target: 1,
    }),
  },
  {
    id: 'bermuda_350',
    title: 'Survived the Halve',
    description: 'Score 350+ in Bermuda Classic (12–20)',
    category: 'bermuda',
    tier: 'gold',
    evaluate: (p, h) => {
      const best = getBestModeScore(p, h, 'bermuda', (m) => getBermudaVariantFromHistory(m) === 'classic');
      return { current: best, target: 350, customText: `High ${best}/350` };
    },
  },
  {
    id: 'bermuda_ext_500',
    title: 'Sea Captain',
    description: 'Score 500+ in Bermuda 1–20 & Bull',
    category: 'bermuda',
    tier: 'platinum',
    evaluate: (p, h) => {
      const best = getBestModeScore(p, h, 'bermuda', (m) => getBermudaVariantFromHistory(m) === 'extended');
      return { current: best, target: 500, customText: `High ${best}/500` };
    },
  },
  {
    id: 'bermuda_750',
    title: 'Storm Chaser',
    description: 'Score 750+ in any Bermuda Triangle game',
    category: 'bermuda',
    tier: 'diamond',
    evaluate: (p, h) => {
      const best = getBestModeScore(p, h, 'bermuda');
      return { current: best, target: 750, customText: `High ${best}/750` };
    },
  },

  // =========================================================================
  // SCRAM
  // =========================================================================
  {
    id: 'scram_first',
    title: 'Role Swap',
    description: 'Complete a match of Scram',
    category: 'scram',
    tier: 'bronze',
    evaluate: (p, h) => ({ current: countModeGames(p, h, ['scram']), target: 1 }),
  },
  {
    id: 'scram_win',
    title: 'Stopper & Scorer',
    description: 'Win a match of Scram',
    category: 'scram',
    tier: 'silver',
    evaluate: (p, h) => ({ current: countModeWins(p, h, ['scram']), target: 1 }),
  },
  {
    id: 'scram_250',
    title: 'Scoreboard Flooder',
    description: 'Score 250+ points in Scram',
    category: 'scram',
    tier: 'gold',
    evaluate: (p, h) => {
      const best = getBestModeScore(p, h, 'scram');
      return { current: best, target: 250, customText: `High ${best}/250` };
    },
  },
  {
    id: 'scram_wins_5',
    title: 'Gatekeeper',
    description: 'Win 5 Scram matches',
    category: 'scram',
    tier: 'platinum',
    evaluate: (p, h) => ({ current: countModeWins(p, h, ['scram']), target: 5 }),
  },
  {
    id: 'scram_450',
    title: 'Unstoppable Scorer',
    description: 'Score 450+ points in Scram',
    category: 'scram',
    tier: 'diamond',
    evaluate: (p, h) => {
      const best = getBestModeScore(p, h, 'scram');
      return { current: best, target: 450, customText: `High ${best}/450` };
    },
  },
];

export function evaluatePlayerBadges(
  player: PlayerProfile,
  history: MatchHistoryItem[]
): BadgeStatus[] {
  const eligibleHistory = history.filter((m) => !matchHasHandicap(m));
  return BADGE_DEFS.map((def) => {
    const res = def.evaluate(player, eligibleHistory);
    const unlocked = res.current >= res.target;
    const progressPct = Math.min(100, Math.max(0, Math.round((res.current / Math.max(1, res.target)) * 100)));
    return {
      id: def.id,
      title: def.title,
      description: def.description,
      category: def.category,
      tier: def.tier,
      unlocked,
      progressText: res.customText ?? `${Math.min(res.current, res.target)}/${res.target}`,
      progressPct,
    };
  });
}

export function getUnlockedBadgeCount(player: PlayerProfile, history: MatchHistoryItem[]): {
  unlocked: number;
  total: number;
} {
  const list = evaluatePlayerBadges(player, history);
  return {
    unlocked: list.filter((b) => b.unlocked).length,
    total: list.length,
  };
}

export function getNewlyUnlockedBadges(
  beforePlayer: PlayerProfile,
  afterPlayer: PlayerProfile,
  beforeHistory: MatchHistoryItem[],
  afterHistory: MatchHistoryItem[]
): BadgeStatus[] {
  const prevUnlocked = new Set(
    evaluatePlayerBadges(beforePlayer, beforeHistory)
      .filter((b) => b.unlocked)
      .map((b) => b.id)
  );
  return evaluatePlayerBadges(afterPlayer, afterHistory).filter(
    (b) => b.unlocked && !prevUnlocked.has(b.id)
  );
}
