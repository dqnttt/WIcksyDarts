import {
  ALL_MODE_META,
  BERMUDA_EXTENDED_TARGETS,
  BERMUDA_TARGETS,
  BOARD_SECTORS,
  CHECKOUTS,
  CPU_DIFFICULTIES,
  HEATMAP_MODES,
  isHeatmapMode,
} from './constants';
import { createEmptyHitMap, createEmptyStats, ensurePlayerSchema } from './storage';
import { pickCpuX01Dart } from './cpu';
import type {
  CpuDifficultyId,
  ExtraMatchState,
  GolfMatchPlayer,
  GolfMatchState,
  HeatmapFilterMode,
  HitMap,
  MatchHistoryItem,
  MatchSetup,
  MatchState,
  PlayerProfile,
  PlayerStats,
  TournamentPlayer,
  TournamentSlot,
  TournamentState,
  X01MatchPlayer,
} from './types';

export function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || '?'
  );
}

export function formatGolfRel(diff: number): string {
  if (diff === 0) return 'E';
  return diff > 0 ? `+${diff}` : `${diff}`;
}

export function getModeDisplayLabel(filterKey: string): string {
  if (filterKey === 'all') return 'All Modes';
  if (filterKey === 'x01_all') return 'All X01';
  if (filterKey.startsWith('x01_')) return `X01 ${filterKey.replace('x01_', '')}`;
  if (filterKey === 'cricket') return 'Cricket';
  if (filterKey === 'golf') return 'Darts Golf';
  if (filterKey === 'killer') return 'Killer';
  if (filterKey === 'shanghai') return 'Shanghai (All)';
  if (filterKey === 'shanghai_7') return 'Shanghai 1–7';
  if (filterKey === 'shanghai_20') return 'Shanghai 1–20';
  if (filterKey === 'bermuda') return 'Bermuda (All)';
  if (filterKey === 'bermuda_classic') return 'Bermuda 12–20 & Bull';
  if (filterKey === 'bermuda_extended') return 'Bermuda 1–20 & Bull';
  if (filterKey === 'clock') return 'Around the Clock';
  if (filterKey === 'bobs27') return "Bob's 27";
  if (filterKey === 'scram') return 'Scram';
  if (filterKey === 'practice') return 'Practice Modes';
  return filterKey;
}

export function getShanghaiVariantFromHistory(h: MatchHistoryItem): '7' | '20' | null {
  if (h.mode !== 'shanghai') return null;
  if (h.variant === 'shanghai_20' || h.subMode === 20) return '20';
  if (h.variant === 'shanghai_7' || h.subMode === 7) return '7';
  if (/1[–-]20/.test(h.title || '')) return '20';
  if (/1[–-]7/.test(h.title || '')) return '7';
  const maxRoundsPlayed = Math.max(
    0,
    ...Object.values(h.perPlayerStats || {}).map((ps) =>
      typeof ps?.roundsPlayed === 'number' ? ps.roundsPlayed : 0
    )
  );
  if (maxRoundsPlayed > 7) return '20';
  return '7';
}

export function getBermudaVariantFromHistory(h: MatchHistoryItem): 'classic' | 'extended' | null {
  if (h.mode !== 'bermuda') return null;
  if (h.variant === 'bermuda_extended' || h.subMode === 25 || h.subMode === 20) return 'extended';
  if (h.variant === 'bermuda_classic' || h.subMode === 12) return 'classic';
  if (/1[–-]20/.test(h.title || '')) return 'extended';
  const maxRoundsPlayed = Math.max(
    0,
    ...Object.values(h.perPlayerStats || {}).map((ps) =>
      typeof ps?.roundsPlayed === 'number' ? ps.roundsPlayed : 0
    )
  );
  if (maxRoundsPlayed > 12) return 'extended';
  return 'classic';
}

export function getSavedGameLabel(m: MatchState): string {
  if (m.mode === 'x01') {
    if (m.camdenClassic) {
      return `The Camden Classic ${m.camdenYear || new Date().getFullYear()}`;
    }
    return `${m.startScore} ${m.doubleOut ? 'Double Out' : 'Straight Out'}`;
  }
  if (m.mode === 'cricket') return 'Cricket';
  if (m.mode === 'golf') return `Darts Golf · Hole ${m.currentHole}`;
  if (m.mode === 'killer') return 'Killer';
  return ALL_MODE_META[m.mode].label;
}

export function getSectorPolarPoint(sectorNum: number, mult = 1, jitterSeed = 0.5): { x: number; y: number } {
  const cx = 120;
  const cy = 120;
  const hash = Math.sin(jitterSeed * 999.13 + sectorNum * 31.7 + mult * 13.3);
  const normRand = hash - Math.floor(hash);

  if (sectorNum === 0) {
    const angleDeg = normRand * 360;
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    const r = 103 + ((normRand * 7) % 8);
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  if (sectorNum === 25) {
    const angleDeg = normRand * 360;
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    const r = mult === 2 ? 1.5 + normRand * 4.5 : 9.5 + normRand * 6.5;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  const idx = BOARD_SECTORS.indexOf(sectorNum as (typeof BOARD_SECTORS)[number]);
  const baseCenterDeg = idx >= 0 ? idx * 18 : 0;
  const angleDeg = baseCenterDeg + (normRand - 0.5) * 10;
  const rad = ((angleDeg - 90) * Math.PI) / 180;

  let r = 78;
  if (mult === 3) r = 56 + normRand * 8;
  else if (mult === 2) r = 92 + normRand * 8;
  else r = normRand < 0.5 ? 23 + normRand * 26 : 70 + normRand * 16;

  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

export function recordDartToHitMap(hitMap: HitMap | null, sectorNum: number, mult = 1): HitMap | null {
  if (!hitMap) return hitMap;
  const hitsByKey = { ...hitMap.hitsByKey };
  let key = 'MISS';
  if (sectorNum === 0) key = 'MISS';
  else if (sectorNum === 25) key = mult === 2 ? 'DBULL' : 'SBULL';
  else {
    const prefix = mult === 3 ? 'T' : mult === 2 ? 'D' : 'S';
    key = `${prefix}${sectorNum}`;
  }
  hitsByKey[key] = (hitsByKey[key] || 0) + 1;
  return {
    totalDarts: (hitMap.totalDarts || 0) + 1,
    hitsByKey,
  };
}

export function mergeHitMaps(target: HitMap, source: HitMap | null | undefined): HitMap {
  if (!source || !source.hitsByKey) return target;
  const mergedKeys = { ...target.hitsByKey };
  Object.entries(source.hitsByKey).forEach(([k, cnt]) => {
    mergedKeys[k] = (mergedKeys[k] || 0) + cnt;
  });
  return {
    totalDarts: (target.totalDarts || 0) + (source.totalDarts || 0),
    hitsByKey: mergedKeys,
  };
}

export function getPlayerHeatmap(
  stats: PlayerStats | null | undefined,
  mode: HeatmapFilterMode
): HitMap {
  if (!stats) return createEmptyHitMap();
  if (mode === 'x01') {
    return stats.heatmap ?? createEmptyHitMap();
  }
  if (mode === 'all') {
    let combined = mergeHitMaps(createEmptyHitMap(), stats.heatmap);
    const byMode = stats.heatmapsByMode;
    if (byMode && typeof byMode === 'object') {
      for (const m of HEATMAP_MODES) {
        if (m.id === 'x01') continue;
        combined = mergeHitMaps(combined, byMode[m.id]);
      }
    }
    return combined;
  }
  return stats.heatmapsByMode?.[mode] ?? createEmptyHitMap();
}

export function getHeatmapModeLabel(mode: HeatmapFilterMode): string {
  if (mode === 'all') return 'All Modes';
  return HEATMAP_MODES.find((m) => m.id === mode)?.label ?? mode.toUpperCase();
}

export function getGolfActivePlayers(m: GolfMatchState): GolfMatchPlayer[] {
  if (m.contenderIds.length > 0) {
    const list = m.players.filter((p) => m.contenderIds.includes(p.id));
    if (list.length > 0) return list;
  }
  return m.players;
}

export function createCpuPlayerObject(difficultyKey: CpuDifficultyId = 'medium') {
  const prof = CPU_DIFFICULTIES[difficultyKey] || CPU_DIFFICULTIES.medium;
  return {
    id: `cpu_bot_${prof.id}`,
    name: `CPU (${prof.label})`,
    color: '#38bdf8',
    isCpu: true,
    cpuDifficulty: prof.id,
  };
}

export function pickCpuDartForX01(
  player: X01MatchPlayer,
  doubleOut: boolean,
  doubleIn: boolean
): { base: number; mult: 1 | 2 | 3 } {
  return pickCpuX01Dart(player, doubleOut, doubleIn);
}

export function getActiveThrowerName(p: {
  name: string;
  teamMembers?: Array<{ name: string }>;
  activeMemberIdx?: number;
}): string {
  if (p.teamMembers && p.teamMembers.length > 0) {
    return p.teamMembers[p.activeMemberIdx ?? 0]?.name ?? p.name;
  }
  return p.name;
}

export function createMatchState(
  setup: MatchSetup,
  allPlayers: PlayerProfile[],
  overridePlayerIds?: string[]
): MatchState | { error: string } {
  const mode = setup.mode;
  const selectedIds = overridePlayerIds ?? setup.selectedPlayerIds;

  const rawPlayers: Array<{
    id: string;
    name: string;
    color: string;
    preferredDouble: PlayerProfile['preferredDouble'];
    isCpu: boolean;
    cpuDifficulty?: CpuDifficultyId;
    hitMap: HitMap | null;
  }> = selectedIds
    .map((id) => allPlayers.find((p) => p.id === id))
    .filter((p): p is PlayerProfile => Boolean(p))
    .map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      preferredDouble: p.preferredDouble ?? 'any',
      isCpu: false,
      hitMap: isHeatmapMode(mode) ? createEmptyHitMap() : null,
    }));

  if (setup.cpuEnabled && !overridePlayerIds) {
    rawPlayers.push({
      ...createCpuPlayerObject(setup.cpuDifficulty),
      preferredDouble: 'any',
      hitMap: isHeatmapMode(mode) ? createEmptyHitMap() : null,
    });
  }

  if (rawPlayers.length === 0) {
    return { error: 'Select at least 1 player or enable the CPU opponent.' };
  }
  if (mode === 'killer' && rawPlayers.length < 2) {
    return { error: 'Killer requires at least 2 players.' };
  }

  const canUseTeams =
    Boolean(setup.teamMode) &&
    !setup.camdenClassic &&
    !overridePlayerIds &&
    (mode === 'x01' || mode === 'cricket') &&
    rawPlayers.length >= 4;

  let players: Array<{
    id: string;
    name: string;
    color: string;
    preferredDouble: 'any' | (typeof rawPlayers)[number]['preferredDouble'];
    isCpu: boolean;
    cpuDifficulty?: CpuDifficultyId;
    hitMap: HitMap | null;
    teamId?: 0 | 1;
    teamMembers?: Array<{
      id: string;
      name: string;
      color: string;
      isCpu: boolean;
      hitMap: HitMap | null;
    }>;
    activeMemberIdx?: number;
  }> = rawPlayers;

  if (canUseTeams) {
    const assignments = setup.teamAssignments ?? {};
    const team0: typeof rawPlayers = [];
    const team1: typeof rawPlayers = [];
    rawPlayers.forEach((p, idx) => {
      const assigned = assignments[p.id];
      if (assigned === 0) team0.push(p);
      else if (assigned === 1) team1.push(p);
      else if (idx % 2 === 0) team0.push(p);
      else team1.push(p);
    });
    if (team0.length === 0 || team1.length === 0) {
      return { error: 'Assign at least 1 player to each team for 2v2 mode.' };
    }
    const name0 = setup.teamNames?.[0]?.trim() || `${team0.map((p) => p.name.split(' ')[0]).join(' & ')}`;
    const name1 = setup.teamNames?.[1]?.trim() || `${team1.map((p) => p.name.split(' ')[0]).join(' & ')}`;
    players = [
      {
        id: 'team_0',
        name: name0,
        color: team0[0].color,
        preferredDouble: team0[0].preferredDouble,
        isCpu: team0.every((p) => p.isCpu),
        cpuDifficulty: team0.find((m) => m.isCpu)?.cpuDifficulty,
        hitMap: createEmptyHitMap(),
        teamId: 0,
        teamMembers: team0.map((m) => ({
          id: m.id,
          name: m.name,
          color: m.color,
          isCpu: m.isCpu,
          cpuDifficulty: m.cpuDifficulty,
          hitMap: createEmptyHitMap(),
        })),
        activeMemberIdx: 0,
      },
      {
        id: 'team_1',
        name: name1,
        color: team1[0].color,
        preferredDouble: team1[0].preferredDouble,
        isCpu: team1.every((p) => p.isCpu),
        cpuDifficulty: team1.find((m) => m.isCpu)?.cpuDifficulty,
        hitMap: createEmptyHitMap(),
        teamId: 1,
        teamMembers: team1.map((m) => ({
          id: m.id,
          name: m.name,
          color: m.color,
          isCpu: m.isCpu,
          cpuDifficulty: m.cpuDifficulty,
          hitMap: createEmptyHitMap(),
        })),
        activeMemberIdx: 0,
      },
    ];
  }

  const saveId = `sg_${Date.now()}`;

  if (mode === 'x01') {
    const isCamden = Boolean(setup.camdenClassic);
    const camdenYear =
      typeof setup.camdenYear === 'number' && Number.isFinite(setup.camdenYear)
        ? Math.round(setup.camdenYear)
        : new Date().getFullYear();
    const x01Hcp = !canUseTeams && !overridePlayerIds && !isCamden ? setup.x01Handicaps ?? {} : {};
    const camdenTiers = isCamden ? setup.camdenTiers ?? {} : {};
    const matchPlayers = players.map((p) => {
      const tier: '501' | '251' =
        (camdenTiers[p.id] ?? (p.isCpu ? camdenTiers.cpu : undefined)) === '251' ? '251' : '501';
      const customStart = x01Hcp[p.id] ?? (p.isCpu ? x01Hcp.cpu : undefined);
      const pStart = isCamden
        ? tier === '251'
          ? 251
          : 501
        : typeof customStart === 'number' && Number.isFinite(customStart) && customStart >= 41 && customStart <= 1001
          ? Math.round(customStart)
          : setup.x01Score;
      return {
        ...p,
        startScore: pStart,
        legsWon: 0,
        setsWon: 0,
        score: pStart,
        opened: isCamden ? true : !setup.doubleIn,
        dartsThrown: 0,
        legDartsThrown: 0,
        totalPointsScored: 0,
        first9Darts: 0,
        first9Points: 0,
        checkoutAttempts: 0,
        busts: 0,
        c180: 0,
        c140: 0,
        c100: 0,
        c60: 0,
        lastTurnScore: null,
        bestTurn: 0,
        scoreHistory: [pStart],
        ...(isCamden
          ? {
              camdenTier: tier,
              camdenBullUnlocked: false,
              camdenBullDarts: 0,
            }
          : {}),
      };
    });
    return {
      mode: 'x01',
      _saveId: saveId,
      _finished: false,
      startScore: isCamden ? 501 : setup.x01Score,
      doubleOut: isCamden ? true : setup.doubleOut,
      doubleIn: isCamden ? false : setup.doubleIn,
      legsToWin: isCamden ? 1 : setup.legsToWin || 1,
      setsToWin: isCamden ? 1 : setup.setsToWin || 1,
      currentSet: 1,
      currentLeg: 1,
      turnIndex: 0,
      multiplier: 1,
      currentDarts: [],
      turnStartScore: matchPlayers[0].score,
      turnStartOpened: matchPlayers[0].opened,
      undoStack: [],
      players: matchPlayers,
      teamMode: canUseTeams,
      currentLegTurns: [],
      legHistory: [],
      ...(isCamden
        ? {
            camdenClassic: true,
            camdenYear,
            camdenBull25Allowed: Boolean(setup.camdenBull25Allowed),
          }
        : {}),
    };
  }

  if (mode === 'cricket') {
    const cricketHcp = !canUseTeams && !overridePlayerIds ? setup.cricketHandicaps ?? {} : {};
    return {
      mode: 'cricket',
      _saveId: saveId,
      _finished: false,
      targets: [20, 19, 18, 17, 16, 15, 25],
      turnIndex: 0,
      multiplier: 1,
      currentDarts: [],
      undoStack: [],
      teamMode: canUseTeams,
      turnHistory: [],
      players: players.map((p) => {
        const rawSm = cricketHcp[p.id] ?? (p.isCpu ? cricketHcp.cpu : undefined);
        const sm = Math.max(0, Math.min(2, Math.floor(rawSm ?? 0)));
        return {
          ...p,
          startingMarks: sm,
          points: 0,
          rounds: 0,
          darts: 0,
          totalMarks: 0,
          triples: 0,
          doubles: 0,
          bulls: 0,
          singleBulls: 0,
          marks: { 20: sm, 19: sm, 18: sm, 17: sm, 16: sm, 15: sm, 25: sm },
        };
      }),
    };
  }

  if (mode === 'golf') {
    const golfHcp = !overridePlayerIds ? setup.golfHandicaps ?? {} : {};
    return {
      mode: 'golf',
      _saveId: saveId,
      _finished: false,
      inputMode: 'hole',
      currentHole: 1,
      maxHoles: 18,
      playoffMode: 'regulation',
      suddenDeathRound: 0,
      contenderIds: [],
      turnIndex: 0,
      currentDarts: [],
      undoStack: [],
      players: players.map((p) => {
        const rawHcp = golfHcp[p.id] ?? (p.isCpu ? golfHcp.cpu : undefined);
        const hcp =
          typeof rawHcp === 'number' && Number.isFinite(rawHcp)
            ? Math.max(-12, Math.min(12, Math.round(rawHcp)))
            : 0;
        return {
          ...p,
          holes: Array(20).fill(null),
          totalStrokes: hcp,
          playoffStrokes: 0,
          suddenDeathStrokes: 0,
          handicap: hcp,
        };
      }),
    };
  }

  if (mode === 'killer') {
    const pool = Array.from({ length: 20 }, (_, i) => i + 1);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const baseLives = setup.killerLives || 3;
    const killerHcp = !overridePlayerIds ? setup.killerHandicaps ?? {} : {};
    return {
      mode: 'killer',
      _saveId: saveId,
      _finished: false,
      startLives: baseLives,
      turnIndex: 0,
      multiplier: 1,
      currentDarts: [],
      undoStack: [],
      turnHistory: [],
      players: players.map((p, idx) => {
        const custom = killerHcp[p.id] ?? (p.isCpu ? killerHcp.cpu : undefined);
        const pLives =
          typeof custom === 'number' && Number.isFinite(custom) && custom >= 1 && custom <= 10
            ? Math.round(custom)
            : baseLives;
        return {
          ...p,
          targetNum: pool[idx % pool.length],
          lives: pLives,
          startLives: pLives,
          isKiller: false,
          kills: 0,
          selfHits: 0,
          eliminations: 0,
        };
      }),
    };
  }

  const bermudaVariant = setup.bermudaVariant === 'extended' ? 'extended' : 'classic';
  const bermudaTargets =
    bermudaVariant === 'extended' ? BERMUDA_EXTENDED_TARGETS : BERMUDA_TARGETS;

  const maxRounds =
    mode === 'shanghai'
      ? setup.shanghaiMaxRounds || 7
      : mode === 'bobs27'
        ? 21
        : mode === 'bermuda'
          ? bermudaTargets.length
          : mode === 'scram'
            ? 2
            : 99;

  const extraHcpMap = !overridePlayerIds
    ? mode === 'clock'
      ? setup.clockHandicaps ?? {}
      : mode === 'shanghai'
        ? setup.shanghaiHandicaps ?? {}
        : mode === 'bobs27'
          ? setup.bobs27Handicaps ?? {}
          : mode === 'bermuda'
            ? setup.bermudaHandicaps ?? {}
            : setup.scramHandicaps ?? {}
    : {};

  const extraState: ExtraMatchState = {
    mode,
    _saveId: saveId,
    _finished: false,
    round: 1,
    maxRounds,
    turnIndex: 0,
    multiplier: 1,
    currentDarts: [],
    turnMults: [],
    undoStack: [],
    turnHistory: [],
    clockBullDoubleOnly: Boolean(setup.clockBullDoubleOnly),
    clockDoubleTripleSkips: setup.clockDoubleTripleSkips !== false,
    clockContinueOnThree: Boolean(setup.clockContinueOnThree),
    clockBonusTurn: false,
    berTargets: [...bermudaTargets],
    bermudaVariant,
    scramStopperIdx: 0,
    scramHalf: 1,
    scramClosed: { 15: false, 16: false, 17: false, 18: false, 19: false, 20: false, 25: false },
    players: players.map((p) => {
      const rawHcp = extraHcpMap[p.id] ?? (p.isCpu ? extraHcpMap.cpu : undefined);
      if (mode === 'clock') {
        const startStep =
          typeof rawHcp === 'number' && Number.isFinite(rawHcp)
            ? Math.max(1, Math.min(15, Math.round(rawHcp)))
            : 1;
        return {
          ...p,
          score: 0,
          clockStep: startStep,
          dartsThrown: 0,
          scoreHistory: [0],
          handicapStart: startStep,
        };
      }
      if (mode === 'bobs27') {
        const startScore =
          typeof rawHcp === 'number' && Number.isFinite(rawHcp)
            ? Math.max(1, Math.min(150, Math.round(rawHcp)))
            : 27;
        return {
          ...p,
          score: startScore,
          clockStep: 1,
          dartsThrown: 0,
          scoreHistory: [startScore],
          handicapStart: startScore,
        };
      }
      const minPts = mode === 'shanghai' ? -20 : 0;
      const startScore =
        typeof rawHcp === 'number' && Number.isFinite(rawHcp)
          ? Math.max(minPts, Math.min(200, Math.round(rawHcp)))
          : 0;
      return {
        ...p,
        score: startScore,
        clockStep: 1,
        dartsThrown: 0,
        scoreHistory: [startScore],
        handicapStart: startScore,
      };
    }),
  };
  return extraState;
}

export function createTournament(setup: MatchSetup, allPlayers: PlayerProfile[]): TournamentState | { error: string } {
  const entrants: TournamentPlayer[] = setup.selectedPlayerIds
    .map((id) => allPlayers.find((p) => p.id === id))
    .filter((p): p is PlayerProfile => Boolean(p))
    .map((p) => ({ id: p.id, name: p.name, color: p.color }));

  if (entrants.length < 2) {
    return { error: 'Select at least 2 players to generate a bracket.' };
  }

  for (let i = entrants.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [entrants[i], entrants[j]] = [entrants[j], entrants[i]];
  }

  const firstRound: TournamentSlot[] = [];
  for (let i = 0; i < entrants.length; i += 2) {
    const p1 = entrants[i];
    const p2 = entrants[i + 1] || null;
    firstRound.push({
      id: `r0_m${firstRound.length}`,
      p1,
      p2,
      winner: p2 ? null : p1,
      bye: !p2,
    });
  }

  return {
    mode: setup.mode,
    x01Score: setup.x01Score,
    doubleOut: setup.doubleOut,
    doubleIn: setup.doubleIn,
    rounds: [firstRound],
    currentRoundIdx: 0,
    activeMatchId: null,
    champion: null,
  };
}

export function advanceTournamentWithWinner(
  t: TournamentState,
  winner: TournamentPlayer
): TournamentState {
  if (!t.activeMatchId || t.champion) return t;
  const rounds = t.rounds.map((r) => r.map((slot) => ({ ...slot })));
  const currentRound = rounds[t.currentRoundIdx];
  const slot = currentRound.find((m) => m.id === t.activeMatchId);
  if (slot) {
    slot.winner = { id: winner.id, name: winner.name, color: winner.color };
  }

  let nextRoundIdx = t.currentRoundIdx;
  let champion: TournamentPlayer | null = null;

  if (currentRound.every((m) => Boolean(m.winner))) {
    const winners = currentRound.map((m) => m.winner!);
    if (winners.length === 1) {
      champion = winners[0];
    } else {
      const nextRound: TournamentSlot[] = [];
      for (let i = 0; i < winners.length; i += 2) {
        const w1 = winners[i];
        const w2 = winners[i + 1] || null;
        nextRound.push({
          id: `r${rounds.length}_m${nextRound.length}`,
          p1: w1,
          p2: w2,
          winner: w2 ? null : w1,
          bye: !w2,
        });
      }
      rounds.push(nextRound);
      nextRoundIdx = rounds.length - 1;
    }
  }

  return {
    ...t,
    rounds,
    currentRoundIdx: nextRoundIdx,
    activeMatchId: null,
    champion,
  };
}

export interface StatMetric {
  key: string;
  label: string;
  raw: number;
  fmt: string;
  higherBetter: boolean;
}

export interface ExtraModeBreakdown {
  games: number;
  wins: number;
  highScore: number | null;
  lowScore: number | null;
  avgScore: number | null;
  bestDarts: number | null;
  avgDarts: number | null;
  totalDarts: number;
}

export function computeExtraModeStats(
  history: MatchHistoryItem[],
  playerId: string,
  mode: 'shanghai' | 'bermuda' | 'clock' | 'bobs27' | 'scram',
  variantFilter?: 'shanghai_7' | 'shanghai_20' | 'bermuda_classic' | 'bermuda_extended'
): ExtraModeBreakdown {
  let games = 0;
  let wins = 0;
  let highScore: number | null = null;
  let lowScore: number | null = null;
  let scoreSum = 0;
  let scoreCount = 0;
  let bestDarts: number | null = null;
  let totalDarts = 0;
  let dartMatches = 0;

  history.forEach((h) => {
    if (matchHasHandicap(h)) return;
    if (h.mode !== mode) return;
    if (variantFilter === 'shanghai_7' && getShanghaiVariantFromHistory(h) !== '7') return;
    if (variantFilter === 'shanghai_20' && getShanghaiVariantFromHistory(h) !== '20') return;
    if (variantFilter === 'bermuda_classic' && getBermudaVariantFromHistory(h) !== 'classic') return;
    if (variantFilter === 'bermuda_extended' && getBermudaVariantFromHistory(h) !== 'extended') return;
    if (!Array.isArray(h.participantIds) || !h.participantIds.includes(playerId)) return;
    const ps = h.perPlayerStats?.[playerId];
    games += 1;
    const won = h.winnerId === playerId || Boolean(ps?.won);
    if (won) wins += 1;

    if (ps && typeof ps.score === 'number' && Number.isFinite(ps.score)) {
      scoreSum += ps.score;
      scoreCount += 1;
      highScore = highScore === null ? ps.score : Math.max(highScore, ps.score);
      lowScore = lowScore === null ? ps.score : Math.min(lowScore, ps.score);
    }

    if (ps && typeof ps.dartsThrown === 'number' && ps.dartsThrown > 0) {
      totalDarts += ps.dartsThrown;
      dartMatches += 1;
      if (won || mode !== 'clock') {
        bestDarts = bestDarts === null ? ps.dartsThrown : Math.min(bestDarts, ps.dartsThrown);
      }
    }
  });

  return {
    games,
    wins,
    highScore,
    lowScore,
    avgScore: scoreCount > 0 ? scoreSum / scoreCount : null,
    bestDarts,
    avgDarts: dartMatches > 0 ? totalDarts / dartMatches : null,
    totalDarts,
  };
}

export function extractPlayerMetricsForMode(
  player: PlayerProfile,
  filterKey: string,
  history: MatchHistoryItem[] = []
): StatMetric[] {
  const safe = ensurePlayerSchema(player);
  const s = safe.stats;

  if (filterKey === 'all') {
    const x = s.x01.overall;
    const c = s.cricket;
    const g = s.golf;
    const k = s.killer;
    const e = s.extraModes;
    const modeGames = x.games + c.games + g.rounds + k.games + e.games;
    const modeWins = x.wins + c.wins + g.wins + k.wins + e.wins;
    const totalGames = Math.max(safe.gamesPlayed || 0, modeGames);
    const totalWins = Math.max(safe.wins || 0, modeWins);
    const winPct = totalGames > 0 ? (totalWins / totalGames) * 100 : 0;
    const x01Avg = x.darts > 0 ? (x.points / x.darts) * 3 : 0;
    const mpr = c.rounds > 0 ? c.totalMarks / c.rounds : 0;
    const golfAvg = g.rounds > 0 ? g.totalStrokes / g.rounds : null;

    return [
      { key: 'games', label: 'Total Matches', raw: totalGames, fmt: `${totalGames}`, higherBetter: true },
      { key: 'wins', label: 'Total Wins', raw: totalWins, fmt: `${totalWins}`, higherBetter: true },
      { key: 'winPct', label: 'Win %', raw: winPct, fmt: `${winPct.toFixed(0)}%`, higherBetter: true },
      { key: 'x01Avg', label: 'X01 3-Dart Avg', raw: x01Avg, fmt: x01Avg.toFixed(1), higherBetter: true },
      { key: 'c180', label: 'Career 180s', raw: x.c180, fmt: `${x.c180}`, higherBetter: true },
      { key: 'bestCo', label: 'Best Checkout', raw: x.bestCheckout, fmt: x.bestCheckout > 0 ? `${x.bestCheckout}` : '-', higherBetter: true },
      { key: 'mpr', label: 'Cricket MPR', raw: mpr, fmt: mpr.toFixed(2), higherBetter: true },
      {
        key: 'bestGolf',
        label: 'Best Golf',
        raw: g.bestStrokes !== null ? g.bestStrokes : 999,
        fmt: g.bestStrokes !== null ? `${g.bestStrokes} (${formatGolfRel(g.bestStrokes - 54)})` : '-',
        higherBetter: false,
      },
      {
        key: 'golfAvg',
        label: 'Avg Golf',
        raw: golfAvg !== null ? golfAvg : 999,
        fmt: golfAvg !== null ? golfAvg.toFixed(1) : '-',
        higherBetter: false,
      },
      { key: 'killerKills', label: 'Killer Kills', raw: k.kills, fmt: `${k.kills}`, higherBetter: true },
    ];
  }

  if (filterKey === 'x01_all' || filterKey.startsWith('x01_')) {
    const b = filterKey === 'x01_all' ? s.x01.overall : s.x01.variants[Number(filterKey.replace('x01_', ''))];
    const winPct = b.games > 0 ? (b.wins / b.games) * 100 : 0;
    const avg3 = b.darts > 0 ? (b.points / b.darts) * 3 : 0;
    const f9Avg = b.first9Darts > 0 ? (b.first9Points / b.first9Darts) * 3 : 0;
    const coPct = b.checkoutAttempts > 0 ? (b.checkoutHits / b.checkoutAttempts) * 100 : 0;

    return [
      { key: 'games', label: 'Games Played', raw: b.games, fmt: `${b.games}`, higherBetter: true },
      { key: 'wins', label: 'Wins', raw: b.wins, fmt: `${b.wins}`, higherBetter: true },
      { key: 'winPct', label: 'Win %', raw: winPct, fmt: `${winPct.toFixed(0)}%`, higherBetter: true },
      { key: 'avg3', label: '3-Dart Avg', raw: avg3, fmt: avg3.toFixed(1), higherBetter: true },
      { key: 'f9Avg', label: 'First 9 Avg', raw: f9Avg, fmt: f9Avg.toFixed(1), higherBetter: true },
      { key: 'highTurn', label: 'Highest Turn', raw: b.highTurn, fmt: `${b.highTurn}`, higherBetter: true },
      { key: 'bestCo', label: 'Best Checkout', raw: b.bestCheckout, fmt: b.bestCheckout > 0 ? `${b.bestCheckout}` : '-', higherBetter: true },
      {
        key: 'coPct',
        label: 'Checkout %',
        raw: coPct,
        fmt: b.checkoutAttempts > 0 ? `${coPct.toFixed(0)}% (${b.checkoutHits}/${b.checkoutAttempts})` : '-',
        higherBetter: true,
      },
      {
        key: 'bestLeg',
        label: 'Best Leg',
        raw: b.bestLeg !== null ? b.bestLeg : 999,
        fmt: b.bestLeg !== null ? `${b.bestLeg} darts` : '-',
        higherBetter: false,
      },
      { key: 'c180', label: '180s', raw: b.c180, fmt: `${b.c180}`, higherBetter: true },
      { key: 'c140', label: '140+', raw: b.c140, fmt: `${b.c140}`, higherBetter: true },
      { key: 'c100', label: '100+', raw: b.c100, fmt: `${b.c100}`, higherBetter: true },
      { key: 'c60', label: '60+', raw: b.c60, fmt: `${b.c60}`, higherBetter: true },
      { key: 'busts', label: 'Busts', raw: b.busts, fmt: `${b.busts}`, higherBetter: false },
    ];
  }

  if (filterKey === 'cricket') {
    const c = s.cricket;
    const winPct = c.games > 0 ? (c.wins / c.games) * 100 : 0;
    const mpr = c.rounds > 0 ? c.totalMarks / c.rounds : 0;
    const avgPts = c.games > 0 ? c.totalPoints / c.games : 0;
    return [
      { key: 'games', label: 'Games Played', raw: c.games, fmt: `${c.games}`, higherBetter: true },
      { key: 'wins', label: 'Wins', raw: c.wins, fmt: `${c.wins}`, higherBetter: true },
      { key: 'winPct', label: 'Win %', raw: winPct, fmt: `${winPct.toFixed(0)}%`, higherBetter: true },
      { key: 'mpr', label: 'MPR', raw: mpr, fmt: mpr.toFixed(2), higherBetter: true },
      { key: 'totalMarks', label: 'Total Marks', raw: c.totalMarks, fmt: `${c.totalMarks}`, higherBetter: true },
      { key: 'triples', label: 'Triples', raw: c.triples, fmt: `${c.triples}`, higherBetter: true },
      { key: 'doubles', label: 'Doubles', raw: c.doubles, fmt: `${c.doubles}`, higherBetter: true },
      { key: 'bulls', label: 'Double Bulls', raw: c.bulls, fmt: `${c.bulls}`, higherBetter: true },
      { key: 'singleBulls', label: 'Single Bulls', raw: c.singleBulls, fmt: `${c.singleBulls}`, higherBetter: true },
      { key: 'highPts', label: 'High Points', raw: c.highPoints, fmt: `${c.highPoints}`, higherBetter: true },
      { key: 'avgPts', label: 'Avg Points', raw: avgPts, fmt: avgPts.toFixed(0), higherBetter: true },
    ];
  }

  if (filterKey === 'golf') {
    const g = s.golf;
    const winPct = g.rounds > 0 ? (g.wins / g.rounds) * 100 : 0;
    const avgRound = g.rounds > 0 ? g.totalStrokes / g.rounds : null;
    const underParPct = g.totalHoles > 0 ? ((g.aces + g.birdies) / g.totalHoles) * 100 : 0;
    return [
      { key: 'rounds', label: 'Rounds', raw: g.rounds, fmt: `${g.rounds}`, higherBetter: true },
      { key: 'wins', label: 'Wins', raw: g.wins, fmt: `${g.wins}`, higherBetter: true },
      { key: 'winPct', label: 'Win %', raw: winPct, fmt: `${winPct.toFixed(0)}%`, higherBetter: true },
      {
        key: 'bestStrokes',
        label: 'Best 18H',
        raw: g.bestStrokes !== null ? g.bestStrokes : 999,
        fmt: g.bestStrokes !== null ? `${g.bestStrokes} (${formatGolfRel(g.bestStrokes - 54)})` : '-',
        higherBetter: false,
      },
      {
        key: 'avgRound',
        label: 'Avg 18H',
        raw: avgRound !== null ? avgRound : 999,
        fmt: avgRound !== null ? `${avgRound.toFixed(1)}` : '-',
        higherBetter: false,
      },
      { key: 'underParPct', label: 'Birdie+ %', raw: underParPct, fmt: `${underParPct.toFixed(1)}%`, higherBetter: true },
      { key: 'aces', label: 'Aces (Dbl)', raw: g.aces, fmt: `${g.aces}`, higherBetter: true },
      { key: 'birdies', label: 'Birdies (Trp)', raw: g.birdies, fmt: `${g.birdies}`, higherBetter: true },
      { key: 'pars', label: 'Pars (Sgl)', raw: g.pars, fmt: `${g.pars}`, higherBetter: true },
      { key: 'bogeys', label: 'Dbl Bogeys', raw: g.doubleBogeys, fmt: `${g.doubleBogeys}`, higherBetter: false },
      { key: 'holes', label: 'Holes Played', raw: g.totalHoles, fmt: `${g.totalHoles}`, higherBetter: true },
    ];
  }

  if (filterKey === 'killer') {
    const k = s.killer;
    const winPct = k.games > 0 ? (k.wins / k.games) * 100 : 0;
    return [
      { key: 'games', label: 'Games Played', raw: k.games, fmt: `${k.games}`, higherBetter: true },
      { key: 'wins', label: 'Wins', raw: k.wins, fmt: `${k.wins}`, higherBetter: true },
      { key: 'winPct', label: 'Win %', raw: winPct, fmt: `${winPct.toFixed(0)}%`, higherBetter: true },
      { key: 'kills', label: 'Kills', raw: k.kills, fmt: `${k.kills}`, higherBetter: true },
      { key: 'elims', label: 'Eliminations', raw: k.eliminations, fmt: `${k.eliminations}`, higherBetter: true },
      { key: 'selfHits', label: 'Self Hits', raw: k.selfHits, fmt: `${k.selfHits}`, higherBetter: false },
    ];
  }

  if (
    filterKey === 'shanghai' ||
    filterKey === 'shanghai_7' ||
    filterKey === 'shanghai_20' ||
    filterKey === 'bermuda' ||
    filterKey === 'bermuda_classic' ||
    filterKey === 'bermuda_extended' ||
    filterKey === 'clock' ||
    filterKey === 'bobs27' ||
    filterKey === 'scram'
  ) {
    const baseMode =
      filterKey === 'shanghai_7' || filterKey === 'shanghai_20'
        ? 'shanghai'
        : filterKey === 'bermuda_classic' || filterKey === 'bermuda_extended'
          ? 'bermuda'
          : filterKey;
    const variantFilter =
      filterKey === 'shanghai_7' ||
      filterKey === 'shanghai_20' ||
      filterKey === 'bermuda_classic' ||
      filterKey === 'bermuda_extended'
        ? filterKey
        : undefined;
    const e = computeExtraModeStats(history, safe.id, baseMode, variantFilter);
    const winPct = e.games > 0 ? (e.wins / e.games) * 100 : 0;

    if (filterKey === 'clock') {
      return [
        { key: 'games', label: 'Games Played', raw: e.games, fmt: `${e.games}`, higherBetter: true },
        { key: 'wins', label: 'Wins', raw: e.wins, fmt: `${e.wins}`, higherBetter: true },
        { key: 'winPct', label: 'Win %', raw: winPct, fmt: `${winPct.toFixed(0)}%`, higherBetter: true },
        {
          key: 'bestDarts',
          label: 'Best Finish',
          raw: e.bestDarts !== null ? e.bestDarts : 9999,
          fmt: e.bestDarts !== null ? `${e.bestDarts}d` : '-',
          higherBetter: false,
        },
        {
          key: 'avgDarts',
          label: 'Avg Darts',
          raw: e.avgDarts !== null ? e.avgDarts : 9999,
          fmt: e.avgDarts !== null ? e.avgDarts.toFixed(1) : '-',
          higherBetter: false,
        },
        { key: 'totalDarts', label: 'Total Darts', raw: e.totalDarts, fmt: `${e.totalDarts}`, higherBetter: true },
      ];
    }

    return [
      { key: 'games', label: 'Games Played', raw: e.games, fmt: `${e.games}`, higherBetter: true },
      { key: 'wins', label: 'Wins', raw: e.wins, fmt: `${e.wins}`, higherBetter: true },
      { key: 'winPct', label: 'Win %', raw: winPct, fmt: `${winPct.toFixed(0)}%`, higherBetter: true },
      {
        key: 'highScore',
        label: 'High Score',
        raw: e.highScore !== null ? e.highScore : -9999,
        fmt: e.highScore !== null ? `${e.highScore}` : '-',
        higherBetter: true,
      },
      {
        key: 'avgScore',
        label: 'Avg Score',
        raw: e.avgScore !== null ? e.avgScore : -9999,
        fmt: e.avgScore !== null ? e.avgScore.toFixed(1) : '-',
        higherBetter: true,
      },
      {
        key: 'lowScore',
        label: 'Low Score',
        raw: e.lowScore !== null ? e.lowScore : -9999,
        fmt: e.lowScore !== null ? `${e.lowScore}` : '-',
        higherBetter: true,
      },
      {
        key: 'avgDarts',
        label: 'Avg Darts',
        raw: e.avgDarts !== null ? e.avgDarts : 9999,
        fmt: e.avgDarts !== null ? e.avgDarts.toFixed(1) : '-',
        higherBetter: false,
      },
    ];
  }

  return [];
}

export function computeHeadToHeadRecord(
  history: MatchHistoryItem[],
  playerA: PlayerProfile,
  playerB: PlayerProfile,
  filterKey: string
): { aWins: number; bWins: number; totalMeetings: number } {
  let aWins = 0;
  let bWins = 0;
  let totalMeetings = 0;

  history.forEach((h) => {
    if (matchHasHandicap(h)) return;
    if (!Array.isArray(h.participantIds)) return;
    if (!h.participantIds.includes(playerA.id) || !h.participantIds.includes(playerB.id)) return;

    if (filterKey === 'x01_all' && h.mode !== 'x01') return;
    if (filterKey.startsWith('x01_') && filterKey !== 'x01_all') {
      const targetScore = Number(filterKey.replace('x01_', ''));
      if (h.mode !== 'x01' || Number(h.variant || h.subMode) !== targetScore) return;
    }
    if (filterKey === 'cricket' && h.mode !== 'cricket') return;
    if (filterKey === 'golf' && h.mode !== 'golf') return;
    if (filterKey === 'killer' && h.mode !== 'killer') return;
    if (filterKey === 'shanghai' && h.mode !== 'shanghai') return;
    if (filterKey === 'shanghai_7' && getShanghaiVariantFromHistory(h) !== '7') return;
    if (filterKey === 'shanghai_20' && getShanghaiVariantFromHistory(h) !== '20') return;
    if (filterKey === 'bermuda' && h.mode !== 'bermuda') return;
    if (filterKey === 'bermuda_classic' && getBermudaVariantFromHistory(h) !== 'classic') return;
    if (filterKey === 'bermuda_extended' && getBermudaVariantFromHistory(h) !== 'extended') return;
    if (filterKey === 'clock' && h.mode !== 'clock') return;
    if (filterKey === 'bobs27' && h.mode !== 'bobs27') return;
    if (filterKey === 'scram' && h.mode !== 'scram') return;

    totalMeetings++;
    if (h.winnerId === playerA.id) aWins++;
    else if (h.winnerId === playerB.id) bWins++;
  });

  return { aWins, bWins, totalMeetings };
}

function isCpuIdOrName(id?: string, name?: string): boolean {
  const lowerId = (id ?? '').toLowerCase();
  if (lowerId.startsWith('cpu') || lowerId.startsWith('bot_')) return true;
  if (name && /^cpu\b/i.test(name.trim())) return true;
  return false;
}

export function matchHasCpu(h: MatchHistoryItem): boolean {
  if (h.hasCpu === true) return true;
  if (isCpuIdOrName(h.winnerId, h.winnerName)) return true;
  if (Array.isArray(h.participantIds) && h.participantIds.some((id) => isCpuIdOrName(id))) {
    return true;
  }
  if (Array.isArray(h.scoreboard) && h.scoreboard.some((row) => isCpuIdOrName(row.playerId, row.name))) {
    return true;
  }
  if (h.perPlayerStats && Object.keys(h.perPlayerStats).some((id) => isCpuIdOrName(id))) {
    return true;
  }
  return false;
}

export function isMatchHandicapped(m: MatchState | null | undefined): boolean {
  if (!m || !Array.isArray(m.players)) return false;
  if (m.mode === 'x01') {
    if (m.camdenClassic) return false;
    return m.players.some(
      (p) => typeof p.startScore === 'number' && p.startScore !== m.startScore
    );
  }
  if (m.mode === 'cricket') {
    return m.players.some(
      (p) => typeof p.startingMarks === 'number' && p.startingMarks > 0
    );
  }
  if (m.mode === 'golf') {
    return m.players.some(
      (p) => typeof p.handicap === 'number' && p.handicap !== 0
    );
  }
  if (m.mode === 'killer') {
    return m.players.some(
      (p) => typeof p.startLives === 'number' && p.startLives !== m.startLives
    );
  }
  const baseStart = m.mode === 'clock' ? 1 : m.mode === 'bobs27' ? 27 : 0;
  return m.players.some(
    (p) => typeof p.handicapStart === 'number' && p.handicapStart !== baseStart
  );
}

export function matchHasHandicap(h: MatchHistoryItem | null | undefined): boolean {
  if (!h) return false;
  if (h.hasHandicap === true) return true;
  if (h.hasHandicap === false) return false;

  const statsList = Object.values(h.perPlayerStats || {}).filter(
    (ps): ps is Record<string, any> => Boolean(ps && typeof ps === 'object')
  );
  // Camden Classic uses intentional 501/251 tiers, not handicaps
  if (h.camdenClassic || statsList.some((ps) => ps.camdenClassic)) {
    return false;
  }

  if (h.mode === 'x01') {
    const baseStart = Number(h.subMode || h.variant);
    const startScores = statsList
      .map((ps) => (typeof ps.startScore === 'number' && Number.isFinite(ps.startScore) ? ps.startScore : null))
      .filter((n): n is number => n !== null);
    if (startScores.length > 0) {
      if (Number.isFinite(baseStart) && baseStart > 0 && startScores.some((s) => s !== baseStart)) {
        return true;
      }
      if (new Set(startScores).size > 1) return true;
    }
    if (Array.isArray(h.scoreWormSeries) && h.scoreWormSeries.length > 0) {
      const wormStarts = h.scoreWormSeries
        .map((s) => (Array.isArray(s.scoreHistory) && typeof s.scoreHistory[0] === 'number' ? s.scoreHistory[0] : null))
        .filter((n): n is number => n !== null);
      if (wormStarts.length > 0) {
        if (Number.isFinite(baseStart) && baseStart > 0 && wormStarts.some((s) => s !== baseStart)) {
          return true;
        }
        if (new Set(wormStarts).size > 1) return true;
      }
    }
    return false;
  }

  if (h.mode === 'cricket') {
    return statsList.some((ps) => typeof ps.startingMarks === 'number' && ps.startingMarks > 0);
  }

  if (h.mode === 'golf') {
    return statsList.some((ps) => typeof ps.handicap === 'number' && ps.handicap !== 0);
  }

  if (h.mode === 'killer') {
    const startLivesList = statsList
      .map((ps) => (typeof ps.startLives === 'number' && Number.isFinite(ps.startLives) ? ps.startLives : null))
      .filter((n): n is number => n !== null);
    return new Set(startLivesList).size > 1;
  }

  const baseStart = h.mode === 'clock' ? 1 : h.mode === 'bobs27' ? 27 : 0;
  if (statsList.some((ps) => typeof ps.handicapStart === 'number' && ps.handicapStart !== baseStart)) {
    return true;
  }
  if ((h.mode === 'shanghai' || h.mode === 'bermuda') && Array.isArray(h.scoreWormSeries)) {
    return h.scoreWormSeries.some(
      (s) => Array.isArray(s.scoreHistory) && typeof s.scoreHistory[0] === 'number' && s.scoreHistory[0] !== 0
    );
  }
  return false;
}

export function getHistoryHandicapLabel(h: MatchHistoryItem, playerId: string): string | null {
  const ps = h.perPlayerStats?.[playerId];
  if (!ps || typeof ps !== 'object') return null;
  if (h.mode === 'x01') {
    const baseStart = Number(h.subMode || h.variant);
    if (typeof ps.startScore === 'number' && Number.isFinite(baseStart) && baseStart > 0 && ps.startScore !== baseStart) {
      return `Start ${ps.startScore}`;
    }
  } else if (h.mode === 'cricket') {
    if (typeof ps.startingMarks === 'number' && ps.startingMarks > 0) {
      return `+${ps.startingMarks} mark${ps.startingMarks === 1 ? '' : 's'}`;
    }
  } else if (h.mode === 'golf') {
    if (typeof ps.handicap === 'number' && ps.handicap !== 0) {
      return `${ps.handicap > 0 ? '+' : ''}${ps.handicap} hcp`;
    }
  } else if (h.mode === 'killer') {
    if (typeof ps.startLives === 'number' && ps.startLives > 0) {
      const livesList = Object.values(h.perPlayerStats || {})
        .map((x: any) => (typeof x?.startLives === 'number' ? x.startLives : null))
        .filter((n): n is number => n !== null);
      if (new Set(livesList).size > 1) {
        return `${ps.startLives} lives`;
      }
    }
  } else if (h.mode === 'clock') {
    if (typeof ps.handicapStart === 'number' && ps.handicapStart !== 1) {
      return `Start #${ps.handicapStart}`;
    }
  } else if (h.mode === 'bobs27') {
    if (typeof ps.handicapStart === 'number' && ps.handicapStart !== 27) {
      return `Start ${ps.handicapStart}`;
    }
  } else if (typeof ps.handicapStart === 'number' && ps.handicapStart !== 0) {
    return `${ps.handicapStart > 0 ? '+' : ''}${ps.handicapStart} start`;
  }
  return null;
}

function accumulateMatchIntoVirtualPlayer(
  virtual: PlayerProfile,
  h: MatchHistoryItem,
  playerId: string
): void {
  const ps = h.perPlayerStats?.[playerId];
  if (!ps) return;

  const played = ps.played || 1;
  const won = ps.won || 0;
  virtual.gamesPlayed += played;
  virtual.wins += won;

  const matchMap = h.playerHeatmaps?.[playerId] ?? ps.heatmap;
  if (matchMap && matchMap.totalDarts > 0) {
    if (h.mode === 'x01') {
      virtual.stats.heatmap = mergeHitMaps(virtual.stats.heatmap, matchMap);
    } else if (isHeatmapMode(h.mode)) {
      if (!virtual.stats.heatmapsByMode) virtual.stats.heatmapsByMode = {};
      virtual.stats.heatmapsByMode[h.mode] = mergeHitMaps(
        virtual.stats.heatmapsByMode[h.mode] ?? createEmptyHitMap(),
        matchMap
      );
    }
  }

  if (h.mode === 'x01') {
    const variantNum = Number(h.variant || h.subMode);
    const buckets = [virtual.stats.x01.overall];
    if (virtual.stats.x01.variants[variantNum]) buckets.push(virtual.stats.x01.variants[variantNum]);
    buckets.forEach((b) => {
      b.games += played;
      b.wins += won;
      b.darts += ps.dartsThrown || 0;
      b.points += ps.totalPointsScored || 0;
      b.first9Darts += ps.first9Darts || 0;
      b.first9Points += ps.first9Points || 0;
      b.highTurn = Math.max(b.highTurn, ps.highestTurn || 0);
      b.bestCheckout = Math.max(b.bestCheckout, ps.bestCheckout || 0);
      b.checkoutAttempts += ps.checkoutAttempts || 0;
      b.checkoutHits += ps.checkoutHits || 0;
      if (ps.won && ps.bestLegDarts > 0) {
        b.bestLeg = b.bestLeg === null ? ps.bestLegDarts : Math.min(b.bestLeg, ps.bestLegDarts);
      }
      b.c180 += ps.count180 || 0;
      b.c140 += ps.count140 || 0;
      b.c100 += ps.count100 || 0;
      b.c60 += ps.count60 || 0;
      b.busts += ps.busts || 0;
    });
    virtual.highScore = Math.max(virtual.highScore, ps.highestTurn || 0);
    virtual.count180s += ps.count180 || 0;
    virtual.bestCheckout = Math.max(virtual.bestCheckout, ps.bestCheckout || 0);
  } else if (h.mode === 'cricket') {
    const c = virtual.stats.cricket;
    c.games += played;
    c.wins += won;
    c.rounds += ps.roundsPlayed || 0;
    c.darts += (ps.roundsPlayed || 0) * 3;
    c.totalMarks += ps.totalMarks || 0;
    c.triples += ps.triples || 0;
    c.doubles += ps.doubles || 0;
    c.bulls += ps.doubleBulls || 0;
    c.singleBulls += ps.singleBulls || 0;
    c.highPoints = Math.max(c.highPoints, ps.pointsScored || 0);
    c.totalPoints += ps.pointsScored || 0;
  } else if (h.mode === 'golf') {
    const g = virtual.stats.golf;
    g.rounds += played;
    g.wins += won;
    g.totalHoles += ps.holesPlayed || 18;
    g.totalStrokes += ps.totalStrokes || 0;
    if (ps.totalStrokes > 0) {
      g.bestStrokes = g.bestStrokes === null ? ps.totalStrokes : Math.min(g.bestStrokes, ps.totalStrokes);
      virtual.bestGolf =
        virtual.bestGolf === null ? ps.totalStrokes : Math.min(virtual.bestGolf, ps.totalStrokes);
    }
    g.aces += ps.holesInOne || 0;
    g.birdies += ps.birdies || 0;
    g.pars += ps.pars || 0;
    g.doubleBogeys += ps.doubleBogeys || 0;
  } else if (h.mode === 'killer') {
    const k = virtual.stats.killer;
    k.games += played;
    k.wins += won;
    k.kills += ps.kills || 0;
    k.selfHits += ps.selfHits || 0;
    k.eliminations += ps.eliminations || 0;
  } else {
    const e = virtual.stats.extraModes;
    e.games += played;
    e.wins += won;
  }
}

export function buildVirtualPlayerFromHistory(
  basePlayer: PlayerProfile,
  history: MatchHistoryItem[]
): PlayerProfile {
  const virtual: PlayerProfile = {
    id: basePlayer.id,
    name: basePlayer.name,
    color: basePlayer.color,
    preferredDouble: basePlayer.preferredDouble ?? 'any',
    gamesPlayed: 0,
    wins: 0,
    highScore: 0,
    count180s: 0,
    bestCheckout: 0,
    bestGolf: null,
    stats: createEmptyStats(),
  };

  history.forEach((h) => {
    if (matchHasHandicap(h)) return;
    if (!Array.isArray(h.participantIds) || !h.participantIds.includes(basePlayer.id)) return;
    accumulateMatchIntoVirtualPlayer(virtual, h, basePlayer.id);
  });

  return virtual;
}

export function buildAllVirtualPlayersFromHistory(
  basePlayers: PlayerProfile[],
  history: MatchHistoryItem[]
): PlayerProfile[] {
  const virtuals = basePlayers.map((bp) => ({
    id: bp.id,
    name: bp.name,
    color: bp.color,
    preferredDouble: bp.preferredDouble ?? 'any',
    gamesPlayed: 0,
    wins: 0,
    highScore: 0,
    count180s: 0,
    bestCheckout: 0,
    bestGolf: null,
    stats: createEmptyStats(),
  }));
  const byId = new Map<string, PlayerProfile>();
  for (let i = 0; i < virtuals.length; i++) {
    byId.set(virtuals[i].id, virtuals[i]);
  }
  for (let i = 0; i < history.length; i++) {
    const h = history[i];
    if (matchHasHandicap(h)) continue;
    const pids = h.participantIds;
    if (!Array.isArray(pids)) continue;
    for (let j = 0; j < pids.length; j++) {
      const pid = pids[j];
      const v = byId.get(pid);
      if (v) accumulateMatchIntoVirtualPlayer(v, h, pid);
    }
  }
  return virtuals;
}

export function buildVirtualHeadToHeadPlayer(
  history: MatchHistoryItem[],
  basePlayer: PlayerProfile,
  opponentId: string
): PlayerProfile {
  const virtual: PlayerProfile = {
    id: basePlayer.id,
    name: basePlayer.name,
    color: basePlayer.color,
    preferredDouble: basePlayer.preferredDouble ?? 'any',
    gamesPlayed: 0,
    wins: 0,
    highScore: 0,
    count180s: 0,
    bestCheckout: 0,
    bestGolf: null,
    stats: createEmptyStats(),
  };

  history.forEach((h) => {
    if (matchHasHandicap(h)) return;
    if (!Array.isArray(h.participantIds)) return;
    if (!h.participantIds.includes(basePlayer.id) || !h.participantIds.includes(opponentId)) return;
    accumulateMatchIntoVirtualPlayer(virtual, h, basePlayer.id);
  });

  return virtual;
}
