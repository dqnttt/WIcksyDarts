import { buildCamdenTitle } from './camden';
import { formatGolfRel } from './engine';
import type { LiveWinnerSummary } from './liveRooms';
import type {
  CricketMatchState,
  ExtraMatchState,
  GolfMatchState,
  HistoryScoreboardRow,
  KillerMatchState,
  MatchState,
  PlayerProfile,
  X01MatchState,
} from './types';

export interface RemoteFinishSavePayload {
  extraStatsFn: ((dbP: PlayerProfile, mp: MatchState['players'][number]) => void) | null;
  perPlayerStatsMap: Record<string, any>;
  scoreboardRows: HistoryScoreboardRow[];
  scoreWormSeries?: Array<{ id?: string; name: string; color: string; scoreHistory: number[] }>;
}

export function buildRemoteFinishSavePayload(
  finishedMatch: MatchState,
  winnerSummary: LiveWinnerSummary
): RemoteFinishSavePayload {
  const winnerId = winnerSummary.winnerId;

  if (finishedMatch.mode === 'x01') {
    const next = finishedMatch as X01MatchState;
    const winner = next.players.find((pl) => pl.id === winnerId) || next.players[0];
    const lastLeg = next.legHistory?.[next.legHistory.length - 1];
    const isCamden = Boolean(next.camdenClassic);
    const camdenYr = next.camdenYear || new Date().getFullYear();
    const winLabel = winner?.camdenFinishDart || lastLeg?.checkoutLabel || '';
    const wonLegDarts = lastLeg?.darts ?? winner?.legDartsThrown ?? 0;
    const turnTotal = lastLeg?.checkout ?? winner?.lastTurnScore ?? 0;
    const wonViaBullHunt = Boolean(isCamden && winner?.camdenTier === '251');
    const legsNeeded = next.legsToWin || 1;
    const setsNeeded = next.setsToWin || 1;
    const formatTag =
      legsNeeded > 1 || setsNeeded > 1 ? ` · ${winner.setsWon}S / ${winner.legsWon}L` : '';

    const perPlayerStatsMap: Record<string, any> = {};
    const scoreboardRows: HistoryScoreboardRow[] = [...next.players]
      .sort((a, b) => {
        if (a.id === winner.id) return -1;
        if (b.id === winner.id) return 1;
        return b.setsWon - a.setsWon || b.legsWon - a.legsWon || a.score - b.score;
      })
      .map((mp) => {
        const mpTier = mp.camdenTier === '251' ? '251' : '501';
        if (isCamden) {
          return {
            playerId: mp.id,
            name: mp.name,
            scoreText:
              mp.id === winner.id
                ? `Champion (${mpTier} · ${winLabel || buildCamdenTitle(camdenYr)})`
                : mp.camdenBullUnlocked
                  ? `Bull Hunt (${mpTier})`
                  : `${mp.score} left (${mpTier})`,
          };
        }
        return {
          playerId: mp.id,
          name: mp.name,
          scoreText:
            mp.id === winner.id
              ? `Winner (${turnTotal} out)${formatTag}`
              : `${mp.score} left${legsNeeded > 1 || setsNeeded > 1 ? ` (${mp.setsWon}S/${mp.legsWon}L)` : ''}`,
        };
      });

    next.players.forEach((mp) => {
      const isW = mp.id === winner.id;
      perPlayerStatsMap[mp.id] = {
        played: 1,
        won: isW ? 1 : 0,
        dartsThrown: mp.dartsThrown,
        totalPointsScored: mp.totalPointsScored,
        first9Darts: mp.first9Darts,
        first9Points: mp.first9Points,
        highestTurn: mp.bestTurn,
        bestCheckout: isW ? (wonViaBullHunt ? mp.camdenSingleOutScore || 0 : turnTotal) : 0,
        checkoutAttempts: mp.checkoutAttempts,
        checkoutHits: isW ? 1 : 0,
        bestLegDarts: isW ? wonLegDarts : 0,
        count180: mp.c180,
        count140: mp.c140,
        count100: mp.c100,
        count60: mp.c60,
        busts: mp.busts,
        ...(isCamden
          ? {
              camdenClassic: true,
              camdenYear: camdenYr,
              camdenTier: mp.camdenTier || '501',
              camdenStartScore: mp.startScore ?? (mp.camdenTier === '251' ? 251 : 501),
              camdenColor: mp.color,
              camdenBull25Allowed: Boolean(next.camdenBull25Allowed),
              camdenBullUnlocked: Boolean(mp.camdenBullUnlocked),
              camdenBullDarts: mp.camdenBullDarts || 0,
              camdenSingleOutDart: mp.camdenSingleOutDart || '',
              camdenFinishDart: isW ? winLabel : '',
            }
          : {}),
        ...(mp.hitMap ? { heatmap: JSON.parse(JSON.stringify(mp.hitMap)) } : {}),
      };
    });

    const scoreWormSeries = next.players.map((pl) => ({
      id: pl.id,
      name: pl.name,
      color: pl.color,
      scoreHistory: [...pl.scoreHistory],
    }));

    return {
      extraStatsFn: (dbP, mpRaw) => {
        const mp = mpRaw as X01MatchState['players'][number];
        const isW = mp.id === winner.id;
        const variantKey = isCamden ? (mp.camdenTier === '251' ? 251 : 501) : next.startScore;
        const buckets = [dbP.stats.x01.overall, dbP.stats.x01.variants[variantKey]];
        buckets.forEach((b) => {
          if (!b) return;
          b.games += 1;
          if (isW) b.wins += 1;
          b.darts += mp.dartsThrown;
          b.points += mp.totalPointsScored;
          b.first9Darts += mp.first9Darts;
          b.first9Points += mp.first9Points;
          b.highTurn = Math.max(b.highTurn, mp.bestTurn);
          b.checkoutAttempts += mp.checkoutAttempts;
          if (isW) {
            b.checkoutHits += 1;
            const recordedOut = wonViaBullHunt ? mp.camdenSingleOutScore || 0 : turnTotal;
            b.bestCheckout = Math.max(b.bestCheckout, recordedOut);
            b.bestLeg = b.bestLeg === null ? wonLegDarts : Math.min(b.bestLeg, wonLegDarts);
          }
          b.c180 += mp.c180;
          b.c140 += mp.c140;
          b.c100 += mp.c100;
          b.c60 += mp.c60;
          b.busts += mp.busts;
        });
        if (mp.bestTurn > (dbP.highScore || 0)) dbP.highScore = mp.bestTurn;
        dbP.count180s = dbP.stats.x01.overall.c180;
        const recordedOut = wonViaBullHunt ? mp.camdenSingleOutScore || 0 : turnTotal;
        if (isW && recordedOut > (dbP.bestCheckout || 0)) dbP.bestCheckout = recordedOut;
      },
      perPlayerStatsMap,
      scoreboardRows,
      scoreWormSeries,
    };
  }

  if (finishedMatch.mode === 'cricket') {
    const next = finishedMatch as CricketMatchState;
    const perPlayerStatsMap: Record<string, any> = {};
    const scoreboardRows: HistoryScoreboardRow[] = [...next.players]
      .sort((a, b) => b.points - a.points)
      .map((mp) => ({
        playerId: mp.id,
        name: mp.name,
        scoreText: `${mp.points} pts`,
      }));
    next.players.forEach((mp) => {
      perPlayerStatsMap[mp.id] = {
        played: 1,
        won: mp.id === winnerId ? 1 : 0,
        roundsPlayed: mp.rounds,
        totalMarks: mp.totalMarks,
        triples: mp.triples,
        doubles: mp.doubles,
        doubleBulls: mp.bulls,
        singleBulls: mp.singleBulls,
        pointsScored: mp.points,
        dartsThrown: mp.darts,
        targetsClosed: next.targets.filter((t) => mp.marks[t] >= 3).length,
      };
    });
    return {
      extraStatsFn: (dbP, mpRaw) => {
        const mp = mpRaw as CricketMatchState['players'][number];
        const c = dbP.stats.cricket;
        c.games += 1;
        if (mp.id === winnerId) c.wins += 1;
        c.rounds += mp.rounds;
        c.darts += mp.darts;
        c.totalMarks += mp.totalMarks;
        c.triples += mp.triples;
        c.doubles += mp.doubles;
        c.bulls += mp.bulls;
        c.singleBulls += mp.singleBulls;
        c.highPoints = Math.max(c.highPoints, mp.points);
        c.totalPoints += mp.points;
      },
      perPlayerStatsMap,
      scoreboardRows,
    };
  }

  if (finishedMatch.mode === 'golf') {
    const next = finishedMatch as GolfMatchState;
    const sorted = [...next.players].sort((a, b) => a.totalStrokes - b.totalStrokes);
    const perPlayerStatsMap: Record<string, any> = {};
    const scoreboardRows: HistoryScoreboardRow[] = sorted.map((mp) => ({
      playerId: mp.id,
      name: mp.name,
      scoreText: `${mp.totalStrokes} (${formatGolfRel(mp.totalStrokes - 54)})`,
    }));
    next.players.forEach((mp) => {
      let aces = 0;
      let birdies = 0;
      let pars = 0;
      let doubleBogeys = 0;
      let holesPlayed = 0;
      mp.holes.forEach((st) => {
        if (st !== null) {
          holesPlayed++;
          if (st === 1) aces++;
          else if (st === 2) birdies++;
          else if (st === 3) pars++;
          else if (st === 5) doubleBogeys++;
        }
      });
      const playedCount = Math.max(18, holesPlayed);
      perPlayerStatsMap[mp.id] = {
        played: 1,
        won: mp.id === winnerId ? 1 : 0,
        totalStrokes: mp.totalStrokes,
        relToPar: mp.totalStrokes - 54,
        holesPlayed: playedCount,
        playoffStrokes: mp.playoffStrokes || 0,
        suddenDeathStrokes: mp.suddenDeathStrokes || 0,
        holes: mp.holes.slice(0, playedCount),
        holesInOne: aces,
        birdies,
        pars,
        doubleBogeys,
      };
    });
    return {
      extraStatsFn: (dbP, mpRaw) => {
        const mp = mpRaw as GolfMatchState['players'][number];
        const g = dbP.stats.golf;
        const ps = perPlayerStatsMap[mp.id];
        g.rounds += 1;
        if (mp.id === winnerId) g.wins += 1;
        g.totalHoles += ps.holesPlayed;
        g.totalStrokes += mp.totalStrokes;
        if (g.bestStrokes === null || mp.totalStrokes < g.bestStrokes) {
          g.bestStrokes = mp.totalStrokes;
        }
        g.aces += ps.holesInOne;
        g.birdies += ps.birdies;
        g.pars += ps.pars;
        g.doubleBogeys += ps.doubleBogeys;
        if (dbP.bestGolf === null || mp.totalStrokes < dbP.bestGolf) {
          dbP.bestGolf = mp.totalStrokes;
        }
      },
      perPlayerStatsMap,
      scoreboardRows,
    };
  }

  if (finishedMatch.mode === 'killer') {
    const next = finishedMatch as KillerMatchState;
    const perPlayerStatsMap: Record<string, any> = {};
    const scoreboardRows: HistoryScoreboardRow[] = [...next.players]
      .sort((a, b) => b.lives - a.lives || b.kills - a.kills)
      .map((mp) => ({
        playerId: mp.id,
        name: mp.name,
        scoreText:
          mp.lives > 0
            ? `${mp.lives} ${mp.lives === 1 ? 'life' : 'lives'} · ${mp.kills} kills`
            : `Out · ${mp.kills} kills`,
      }));
    next.players.forEach((mp) => {
      perPlayerStatsMap[mp.id] = {
        played: 1,
        won: mp.id === winnerId ? 1 : 0,
        kills: mp.kills,
        selfHits: mp.selfHits,
        eliminations: mp.eliminations,
        targetNum: mp.targetNum,
        livesLeft: mp.lives,
        startLives: next.startLives,
        wasKiller: mp.isKiller,
      };
    });
    return {
      extraStatsFn: (dbP, mpRaw) => {
        const mp = mpRaw as KillerMatchState['players'][number];
        const k = dbP.stats.killer;
        k.games += 1;
        if (mp.id === winnerId) k.wins += 1;
        k.kills += mp.kills;
        k.selfHits += mp.selfHits;
        k.eliminations += mp.eliminations;
      },
      perPlayerStatsMap,
      scoreboardRows,
    };
  }

  const next = finishedMatch as ExtraMatchState;
  const sorted = [...next.players].sort((a, b) => b.score - a.score);
  const perPlayerStatsMap: Record<string, any> = {};
  const scoreboardRows: HistoryScoreboardRow[] = sorted.map((mp) => ({
    playerId: mp.id,
    name: mp.name,
    scoreText: `${mp.score} pts`,
  }));
  next.players.forEach((mp) => {
    const hist = Array.isArray(mp.scoreHistory) ? mp.scoreHistory : [];
    let bestRound: number | null = null;
    let worstRound: number | null = null;
    if (hist.length >= 2) {
      for (let i = 1; i < hist.length; i++) {
        const delta = hist[i] - hist[i - 1];
        if (bestRound === null || delta > bestRound) bestRound = delta;
        if (worstRound === null || delta < worstRound) worstRound = delta;
      }
    }
    perPlayerStatsMap[mp.id] = {
      played: 1,
      won: mp.id === winnerId ? 1 : 0,
      score: mp.score,
      dartsThrown: mp.dartsThrown,
      roundsPlayed:
        next.mode === 'shanghai' || next.mode === 'bermuda'
          ? Math.max(1, hist.length - 1 || next.round)
          : next.mode === 'scram'
            ? next.scramHalf
            : next.round,
      ...(next.mode === 'clock'
        ? {
            clockStep: mp.clockStep,
            clockDoubleTripleSkips: next.clockDoubleTripleSkips !== false,
            clockBullDoubleOnly: Boolean(next.clockBullDoubleOnly),
          }
        : {}),
      targetHits: mp.targetHits || 0,
      doublesHit: mp.doublesHit || 0,
      triplesHit: mp.triplesHit || 0,
      missRounds: mp.missRounds || 0,
      halves: mp.halves || 0,
      shanghaiWin: Boolean(mp.shanghaiWin),
      targetsClosed: mp.targetsClosed || 0,
      bestRound,
      worstRound,
    };
  });
  const scoreWormSeries =
    next.mode === 'shanghai' || next.mode === 'bermuda'
      ? next.players.map((pl) => ({
          id: pl.id,
          name: pl.name,
          color: pl.color,
          scoreHistory: [...pl.scoreHistory],
        }))
      : undefined;

  return {
    extraStatsFn: (dbP, mp) => {
      dbP.stats.extraModes.games += 1;
      if (mp.id === winnerId) dbP.stats.extraModes.wins += 1;
    },
    perPlayerStatsMap,
    scoreboardRows,
    scoreWormSeries,
  };
}
