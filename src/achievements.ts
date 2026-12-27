import type { MatchHistoryItem, PlayerProfile } from './types';

export type BadgeCategory = 'all' | 'overall' | 'x01' | 'cricket' | 'golf' | 'killer' | 'party';
export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'diamond';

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

function getBestModeScore(p: PlayerProfile, h: MatchHistoryItem[], mode: string): number {
  let best = -Infinity;
  h.forEach((m) => {
    if (m.mode === mode && m.perPlayerStats?.[p.id]?.score !== undefined) {
      best = Math.max(best, Number(m.perPlayerStats[p.id].score));
    }
  });
  return best === -Infinity ? 0 : best;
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

export const BADGE_CATEGORIES: Array<{ id: BadgeCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'overall', label: 'Overall' },
  { id: 'x01', label: 'X01' },
  { id: 'cricket', label: 'Cricket' },
  { id: 'golf', label: 'Golf' },
  { id: 'killer', label: 'Killer' },
  { id: 'party', label: 'Party' },
];

export const BADGE_DEFS: BadgeDef[] = [
  // OVERALL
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
    id: 'streak_3',
    title: 'Hat Trick',
    description: 'Win 3 matches in a row',
    category: 'overall',
    tier: 'silver',
    evaluate: (p, h) => ({ current: computeBestWinStreak(p, h), target: 3 }),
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
    id: 'matches_25',
    title: 'Oche Regular',
    description: 'Play 25 total matches',
    category: 'overall',
    tier: 'silver',
    evaluate: (p) => ({ current: p.gamesPlayed, target: 25 }),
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
    id: 'all_rounder',
    title: 'All-Rounder',
    description: 'Play 5 different game modes',
    category: 'overall',
    tier: 'silver',
    evaluate: (p, h) => ({ current: countDistinctModesPlayed(p, h), target: 5 }),
  },
  {
    id: 'grand_master',
    title: 'Mode Master',
    description: 'Play all 9 game modes',
    category: 'overall',
    tier: 'diamond',
    evaluate: (p, h) => ({ current: countDistinctModesPlayed(p, h), target: 9 }),
  },

  // X01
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
    id: 'x01_first_180',
    title: 'ONE HUNDRED & 80!',
    description: 'Hit your first maximum 180',
    category: 'x01',
    tier: 'gold',
    evaluate: (p) => ({ current: p.stats.x01.overall.c180, target: 1 }),
  },
  {
    id: 'x01_five_180s',
    title: 'Treble 20 Machine',
    description: 'Hit 5 career 180s',
    category: 'x01',
    tier: 'diamond',
    evaluate: (p) => ({ current: p.stats.x01.overall.c180, target: 5 }),
  },
  {
    id: 'x01_ton_checkout',
    title: 'Big Fish Hunter',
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
    id: 'x01_10_wins',
    title: 'X01 Specialist',
    description: 'Win 10 X01 matches',
    category: 'x01',
    tier: 'silver',
    evaluate: (p) => ({ current: p.stats.x01.overall.wins, target: 10 }),
  },

  // CRICKET
  {
    id: 'cr_first_win',
    title: 'Cricket Debut',
    description: 'Win a match of Cricket',
    category: 'cricket',
    tier: 'bronze',
    evaluate: (p) => ({ current: p.stats.cricket.wins, target: 1 }),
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
    id: 'cr_triples_25',
    title: 'Triple Threat',
    description: 'Land 25 triples in Cricket',
    category: 'cricket',
    tier: 'gold',
    evaluate: (p) => ({ current: p.stats.cricket.triples, target: 25 }),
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

  // DARTS GOLF
  {
    id: 'golf_first_win',
    title: 'Clubhouse Leader',
    description: 'Win a round of Darts Golf',
    category: 'golf',
    tier: 'bronze',
    evaluate: (p) => ({ current: p.stats.golf.wins, target: 1 }),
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
    id: 'golf_scratch',
    title: 'Tour Pro Card',
    description: 'Finish 18 holes in 40 strokes or fewer',
    category: 'golf',
    tier: 'diamond',
    evaluate: (p) => {
      const best = p.stats.golf.bestStrokes;
      return {
        current: best !== null && best <= 40 ? 1 : 0,
        target: 1,
        customText: best !== null ? `Best ${best} strokes` : 'No round yet',
      };
    },
  },

  // KILLER
  {
    id: 'killer_first_win',
    title: 'Last Standing',
    description: 'Win a game of Killer',
    category: 'killer',
    tier: 'bronze',
    evaluate: (p) => ({ current: p.stats.killer.wins, target: 1 }),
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

  // PARTY & EXTRA MODES
  {
    id: 'clock_win',
    title: 'Beat the Clock',
    description: 'Win Round the Clock',
    category: 'party',
    tier: 'bronze',
    evaluate: (p, h) => ({ current: countModeWins(p, h, ['clock']), target: 1 }),
  },
  {
    id: 'shanghai_win',
    title: 'Eastern Promise',
    description: 'Win a match of Shanghai',
    category: 'party',
    tier: 'silver',
    evaluate: (p, h) => ({ current: countModeWins(p, h, ['shanghai']), target: 1 }),
  },
  {
    id: 'bobs27_pos',
    title: 'Double Survivor',
    description: "Finish Bob's 27 with 100+ points",
    category: 'party',
    tier: 'gold',
    evaluate: (p, h) => {
      const best = getBestModeScore(p, h, 'bobs27');
      return {
        current: best,
        target: 100,
        customText: best > 0 ? `High ${best}/100` : 'Not achieved',
      };
    },
  },
  {
    id: 'bermuda_win',
    title: 'Lost in the Triangle',
    description: 'Win a match of Bermuda Triangle',
    category: 'party',
    tier: 'silver',
    evaluate: (p, h) => ({ current: countModeWins(p, h, ['bermuda']), target: 1 }),
  },
  {
    id: 'scram_win',
    title: 'Stopper & Scorer',
    description: 'Win a match of Scram',
    category: 'party',
    tier: 'silver',
    evaluate: (p, h) => ({ current: countModeWins(p, h, ['scram']), target: 1 }),
  },
  {
    id: 'party_5_games',
    title: 'Party Starter',
    description: 'Play 5 matches in extra/party modes',
    category: 'party',
    tier: 'bronze',
    evaluate: (p, h) => ({
      current: countModeGames(p, h, ['clock', 'shanghai', 'bobs27', 'bermuda', 'scram']),
      target: 5,
    }),
  },
];

export function evaluatePlayerBadges(
  player: PlayerProfile,
  history: MatchHistoryItem[]
): BadgeStatus[] {
  return BADGE_DEFS.map((def) => {
    const res = def.evaluate(player, history);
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
