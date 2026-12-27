import type { MatchHistoryItem, PlayerProfile } from './types';

export type CamdenTier = '501' | '251';

export interface CamdenEditionEntry {
  match: MatchHistoryItem;
  year: number;
  winnerId: string;
  winnerName: string;
  winnerColor: string;
  winnerTier: CamdenTier;
  finishDart: string;
  bull25Allowed: boolean;
  isManualEntry: boolean;
  participantCount: number;
}

export interface CamdenTitleLeader {
  playerId: string;
  name: string;
  color: string;
  titles: number;
  years: number[];
}

export function buildCamdenTitle(year: number): string {
  const safeYear = Number.isFinite(year) && year >= 1900 && year <= 2200 ? Math.round(year) : new Date().getFullYear();
  return `The Camden Classic ${safeYear}`;
}

export function isCamdenClassicMatch(item: MatchHistoryItem | null | undefined): boolean {
  if (!item) return false;
  if (item.camdenClassic) return true;
  if (typeof item.title === 'string' && /camden\s+classic/i.test(item.title)) return true;
  const stats = item.perPlayerStats;
  if (stats && typeof stats === 'object') {
    for (const k of Object.keys(stats)) {
      if (stats[k]?.camdenClassic) return true;
    }
  }
  return false;
}

export function getCamdenYear(item: MatchHistoryItem): number {
  if (typeof item.camdenYear === 'number' && Number.isFinite(item.camdenYear)) {
    return item.camdenYear;
  }
  const stats = item.perPlayerStats;
  if (stats && typeof stats === 'object') {
    for (const k of Object.keys(stats)) {
      const yr = Number(stats[k]?.camdenYear);
      if (Number.isFinite(yr) && yr >= 1900 && yr <= 2200) return yr;
    }
  }
  const titleMatch = (item.title || '').match(/\b(19|20|21)\d{2}\b/);
  if (titleMatch) return Number(titleMatch[0]);
  const d = new Date(item.timestamp || Date.now());
  return Number.isFinite(d.getFullYear()) ? d.getFullYear() : new Date().getFullYear();
}

export function getCamdenPlayerTier(item: MatchHistoryItem, playerId: string): CamdenTier {
  const ps = item.perPlayerStats?.[playerId];
  if (ps?.camdenTier === '251' || Number(ps?.camdenStartScore) === 251) return '251';
  if (ps?.camdenTier === '501' || Number(ps?.camdenStartScore) === 501) return '501';
  return '501';
}

export function getCamdenFinishLabel(item: MatchHistoryItem, playerId?: string): string {
  const pid = playerId || item.winnerId;
  const ps = item.perPlayerStats?.[pid];
  if (typeof ps?.camdenFinishDart === 'string' && ps.camdenFinishDart.trim()) {
    return ps.camdenFinishDart.trim();
  }
  return getCamdenPlayerTier(item, pid) === '251' ? 'BULL' : 'Double Out';
}

export function getCamdenEditions(
  history: MatchHistoryItem[],
  players: PlayerProfile[]
): CamdenEditionEntry[] {
  const editions: CamdenEditionEntry[] = [];

  for (const item of history) {
    if (!isCamdenClassicMatch(item)) continue;
    const year = getCamdenYear(item);
    const winnerStats = item.perPlayerStats?.[item.winnerId] || {};
    const livePlayer = players.find((p) => p.id === item.winnerId);
    const winnerColor =
      livePlayer?.color ||
      (typeof winnerStats.camdenColor === 'string' ? winnerStats.camdenColor : '') ||
      '#f59e0b';
    const winnerTier = getCamdenPlayerTier(item, item.winnerId);
    const finishDart = getCamdenFinishLabel(item, item.winnerId);
    const bull25Allowed = Boolean(item.camdenBull25Allowed || winnerStats.camdenBull25Allowed);
    const isManualEntry = Boolean(item.isManualEntry || winnerStats.isManualEntry);
    const participantCount = Math.max(
      Array.isArray(item.participantIds) ? item.participantIds.length : 0,
      Array.isArray(item.scoreboard) ? item.scoreboard.length : 0,
      Object.keys(item.perPlayerStats || {}).length
    );

    editions.push({
      match: item,
      year,
      winnerId: item.winnerId,
      winnerName: item.winnerName,
      winnerColor,
      winnerTier,
      finishDart,
      bull25Allowed,
      isManualEntry,
      participantCount,
    });
  }

  return editions.sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    return (b.match.timestamp || 0) - (a.match.timestamp || 0);
  });
}

export function getCamdenLeaderboard(editions: CamdenEditionEntry[]): CamdenTitleLeader[] {
  const map = new Map<string, CamdenTitleLeader>();

  for (const ed of editions) {
    const key = ed.winnerId || ed.winnerName.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.titles += 1;
      existing.years.push(ed.year);
      if (ed.winnerColor) existing.color = ed.winnerColor;
    } else {
      map.set(key, {
        playerId: ed.winnerId,
        name: ed.winnerName,
        color: ed.winnerColor,
        titles: 1,
        years: [ed.year],
      });
    }
  }

  return Array.from(map.values())
    .map((entry) => ({
      ...entry,
      years: entry.years.sort((a, b) => b - a),
    }))
    .sort((a, b) => b.titles - a.titles || (b.years[0] || 0) - (a.years[0] || 0));
}
