import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronRight, Flame, Trophy } from 'lucide-react';
import { SoundFX } from '../audio';
import { X01_VARIANTS } from '../constants';
import {
  formatGolfRel,
  getBermudaVariantFromHistory,
  getModeDisplayLabel,
  getShanghaiVariantFromHistory,
  matchHasHandicap,
} from '../engine';
import {
  SCORING_DRILL_PRESETS,
  matchScoringDrillPresetByTitle,
  type PlayerPracticeBests,
  type PracticeSessionRecord,
  type ScoringDrillId,
} from '../practice';
import type { MatchHistoryItem, PlayerProfile } from '../types';
import { MatchDetailModal } from './MatchDetailModal';
import { PracticeDetailModal } from './PracticeDetailModal';

interface RecordsWallProps {
  players: PlayerProfile[];
  history: MatchHistoryItem[];
  practiceSessions?: PracticeSessionRecord[];
  practiceBestsByPlayer?: Record<string, PlayerPracticeBests>;
  gameFilter?: string;
}

interface RecordCard {
  id: string;
  title: string;
  value: string;
  holderName: string;
  holderColor: string;
  detail: string;
  match?: MatchHistoryItem;
  practiceSession?: PracticeSessionRecord;
}

interface RecordSection {
  id: string;
  title: string;
  cards: RecordCard[];
}

interface HolderEntry {
  value: number;
  name: string;
  color: string;
  detail: string;
  match?: MatchHistoryItem;
  practiceSession?: PracticeSessionRecord;
}

function getX01VariantFromHistory(h: MatchHistoryItem): number | null {
  if (h.mode !== 'x01') return null;
  if (typeof h.subMode === 'number' && Number.isFinite(h.subMode) && h.subMode > 0) {
    return h.subMode;
  }
  const parsed = Number(h.variant);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  return null;
}

function isCpuParticipant(pid: string, validIds: Set<string>, name?: string): boolean {
  const lowerId = pid.toLowerCase();
  if (lowerId.startsWith('cpu') || lowerId.startsWith('bot_')) return true;
  if (name && /^cpu\b/i.test(name.trim())) return true;
  return !validIds.has(pid);
}

function computeStreaks(
  items: MatchHistoryItem[],
  validIds: Set<string>
): { pid: string; count: number } | null {
  const streaks = new Map<string, { cur: number; best: number }>();
  const chronological = [...items].reverse();
  chronological.forEach((h) => {
    h.participantIds?.forEach((pid) => {
      if (isCpuParticipant(pid, validIds)) return;
      const entry = streaks.get(pid) ?? { cur: 0, best: 0 };
      if (h.winnerId === pid) {
        entry.cur += 1;
        if (entry.cur > entry.best) entry.best = entry.cur;
      } else {
        entry.cur = 0;
      }
      streaks.set(pid, entry);
    });
  });

  let best: { pid: string; count: number } | null = null;
  streaks.forEach((v, pid) => {
    if (v.best >= 2 && (!best || v.best > best.count)) {
      best = { pid, count: v.best };
    }
  });
  return best;
}

export const RecordsWall: React.FC<RecordsWallProps> = ({
  players,
  history,
  practiceSessions = [],
  practiceBestsByPlayer = {},
  gameFilter = 'all',
}) => {
  const [selectedMatch, setSelectedMatch] = useState<MatchHistoryItem | null>(null);
  const [selectedPractice, setSelectedPractice] = useState<PracticeSessionRecord | null>(null);

  const eligibleHistory = useMemo(
    () => history.filter((h) => !matchHasHandicap(h)),
    [history]
  );
  const excludedHandicapCount = history.length - eligibleHistory.length;

  const sections = useMemo<RecordSection[]>(() => {
    const byId = new Map(players.map((p) => [p.id, p]));
    const validIds = new Set(players.map((p) => p.id));
    const colorOf = (id: string, fallback?: string) => byId.get(id)?.color ?? fallback ?? '#10b981';
    const nameOf = (id: string, fallback?: string) => byId.get(id)?.name ?? fallback ?? 'Unknown';

    const result: RecordSection[] = [];

    // Discover all X01 variants present in career stats or history
    const x01VariantSet = new Set<number>(X01_VARIANTS);
    players.forEach((p) => {
      Object.keys(p.stats.x01.variants || {}).forEach((k) => {
        const num = Number(k);
        if (Number.isFinite(num) && num > 0) x01VariantSet.add(num);
      });
    });
    eligibleHistory.forEach((h) => {
      const v = getX01VariantFromHistory(h);
      if (v) x01VariantSet.add(v);
    });
    const sortedX01Variants = Array.from(x01VariantSet).sort((a, b) => a - b);

    // 1. Separate X01 records per variant (e.g. 101, 301, 501, 701, 1001)
    sortedX01Variants.forEach((variant) => {
      const filterId = `x01_${variant}`;
      if (gameFilter !== 'all' && gameFilter !== 'x01_all' && gameFilter !== filterId) {
        return;
      }

      const b: {
        fastestLeg: HolderEntry | null;
        bestCo: HolderEntry | null;
        bestAvg: HolderEntry | null;
        highTurn: HolderEntry | null;
        most180: HolderEntry | null;
        comeback: HolderEntry | null;
      } = {
        fastestLeg: null,
        bestCo: null,
        bestAvg: null,
        highTurn: null,
        most180: null,
        comeback: null,
      };

      // Seed from this player's exact variant bucket (never from overall!)
      players.forEach((p) => {
        const bucket = p.stats.x01.variants?.[variant];
        if (!bucket) return;
        if (bucket.bestLeg !== null && (!b.fastestLeg || bucket.bestLeg < b.fastestLeg.value)) {
          b.fastestLeg = {
            value: bucket.bestLeg,
            name: p.name,
            color: p.color,
            detail: `${variant} career best`,
          };
        }
        if (bucket.bestCheckout > 0 && (!b.bestCo || bucket.bestCheckout > b.bestCo.value)) {
          b.bestCo = {
            value: bucket.bestCheckout,
            name: p.name,
            color: p.color,
            detail: `${variant} career best`,
          };
        }
        if (bucket.highTurn > 0 && (!b.highTurn || bucket.highTurn > b.highTurn.value)) {
          b.highTurn = {
            value: bucket.highTurn,
            name: p.name,
            color: p.color,
            detail: `${variant} highest visit`,
          };
        }
      });

      const variantHistory = eligibleHistory.filter((h) => getX01VariantFromHistory(h) === variant);
      variantHistory.forEach((h) => {
        const dateTag = h.date.split(',')[0] || h.date;
        const detail = `${h.title} · ${dateTag}`;

        // Biggest comeback within this exact variant (human winners only)
        if (
          !isCpuParticipant(h.winnerId, validIds, h.winnerName) &&
          Array.isArray(h.scoreWormSeries) &&
          h.scoreWormSeries.length >= 2
        ) {
          const winSeries = h.scoreWormSeries.find(
            (s) => s.id === h.winnerId || s.name === h.winnerName
          );
          if (winSeries && winSeries.scoreHistory.length >= 2) {
            const minLen = Math.min(...h.scoreWormSeries.map((s) => s.scoreHistory.length));
            let maxDeficit = 0;
            for (let t = 0; t < minLen; t++) {
              const wRem = winSeries.scoreHistory[t];
              for (const opp of h.scoreWormSeries) {
                if (opp === winSeries) continue;
                const deficit = wRem - opp.scoreHistory[t];
                if (deficit > maxDeficit) maxDeficit = deficit;
              }
            }
            if (maxDeficit >= 80 && (!b.comeback || maxDeficit > b.comeback.value)) {
              b.comeback = {
                value: maxDeficit,
                name: h.winnerName,
                color: colorOf(h.winnerId),
                detail,
                match: h,
              };
            }
          }
        }

        Object.entries(h.perPlayerStats || {}).forEach(([pid, ps]) => {
          if (!ps) return;
          const pName = byId.get(pid)?.name ?? (h.winnerId === pid ? h.winnerName : nameOf(pid));
          if (isCpuParticipant(pid, validIds, pName)) return;
          const pColor = colorOf(pid);

          if (ps.won && ps.bestLegDarts > 0 && (!b.fastestLeg || ps.bestLegDarts <= b.fastestLeg.value)) {
            b.fastestLeg = { value: ps.bestLegDarts, name: pName, color: pColor, detail, match: h };
          }
          if (ps.bestCheckout > 0 && (!b.bestCo || ps.bestCheckout >= b.bestCo.value)) {
            b.bestCo = { value: ps.bestCheckout, name: pName, color: pColor, detail, match: h };
          }
          if (ps.highestTurn > 0 && (!b.highTurn || ps.highestTurn >= b.highTurn.value)) {
            b.highTurn = { value: ps.highestTurn, name: pName, color: pColor, detail, match: h };
          }
          if (ps.dartsThrown >= 9) {
            const avg = (ps.totalPointsScored / ps.dartsThrown) * 3;
            if (!b.bestAvg || avg > b.bestAvg.value) {
              b.bestAvg = { value: avg, name: pName, color: pColor, detail, match: h };
            }
          }
          if (ps.count180 > 0 && (!b.most180 || ps.count180 > b.most180.value)) {
            b.most180 = { value: ps.count180, name: pName, color: pColor, detail, match: h };
          }
        });
      });

      const streak = computeStreaks(variantHistory, validIds);
      const cards: RecordCard[] = [];
      if (b.fastestLeg) {
        cards.push({
          id: `${filterId}_fast_leg`,
          title: 'Fastest Leg',
          value: `${b.fastestLeg.value} darts`,
          holderName: b.fastestLeg.name,
          holderColor: b.fastestLeg.color,
          detail: b.fastestLeg.detail,
          match: b.fastestLeg.match,
        });
      }
      if (b.bestCo) {
        cards.push({
          id: `${filterId}_best_co`,
          title: 'Highest Checkout',
          value: `${b.bestCo.value}`,
          holderName: b.bestCo.name,
          holderColor: b.bestCo.color,
          detail: b.bestCo.detail,
          match: b.bestCo.match,
        });
      }
      if (b.bestAvg) {
        cards.push({
          id: `${filterId}_best_avg`,
          title: 'Best Match Avg',
          value: b.bestAvg.value.toFixed(1),
          holderName: b.bestAvg.name,
          holderColor: b.bestAvg.color,
          detail: b.bestAvg.detail,
          match: b.bestAvg.match,
        });
      }
      if (b.highTurn) {
        cards.push({
          id: `${filterId}_high_turn`,
          title: 'Highest Visit',
          value: `${b.highTurn.value}`,
          holderName: b.highTurn.name,
          holderColor: b.highTurn.color,
          detail: b.highTurn.detail,
          match: b.highTurn.match,
        });
      }
      if (b.most180) {
        cards.push({
          id: `${filterId}_most_180`,
          title: 'Most 180s (Match)',
          value: `${b.most180.value}`,
          holderName: b.most180.name,
          holderColor: b.most180.color,
          detail: b.most180.detail,
          match: b.most180.match,
        });
      }
      if (b.comeback) {
        cards.push({
          id: `${filterId}_comeback`,
          title: 'Biggest Comeback',
          value: `-${b.comeback.value} pts`,
          holderName: b.comeback.name,
          holderColor: b.comeback.color,
          detail: b.comeback.detail,
          match: b.comeback.match,
        });
      }
      if (streak) {
        cards.push({
          id: `${filterId}_streak`,
          title: 'Win Streak',
          value: `${streak.count} wins`,
          holderName: nameOf(streak.pid),
          holderColor: colorOf(streak.pid),
          detail: `${variant} consecutive wins`,
        });
      }

      if (cards.length > 0) {
        result.push({ id: filterId, title: `X01 · ${variant}`, cards });
      }
    });

    // 2. Cricket
    if (gameFilter === 'all' || gameFilter === 'cricket') {
      const b: {
        mpr: HolderEntry | null;
        pts: HolderEntry | null;
        triples: HolderEntry | null;
        bulls: HolderEntry | null;
      } = { mpr: null, pts: null, triples: null, bulls: null };

      players.forEach((p) => {
        if (p.stats.cricket.highPoints > 0 && (!b.pts || p.stats.cricket.highPoints > b.pts.value)) {
          b.pts = { value: p.stats.cricket.highPoints, name: p.name, color: p.color, detail: 'Career best' };
        }
      });

      const crHistory = eligibleHistory.filter((h) => h.mode === 'cricket');
      crHistory.forEach((h) => {
        const dateTag = h.date.split(',')[0] || h.date;
        Object.entries(h.perPlayerStats || {}).forEach(([pid, ps]) => {
          if (!ps) return;
          const pName = byId.get(pid)?.name ?? (h.winnerId === pid ? h.winnerName : nameOf(pid));
          if (isCpuParticipant(pid, validIds, pName)) return;
          const pColor = colorOf(pid);
          if (ps.roundsPlayed >= 3) {
            const mpr = ps.totalMarks / ps.roundsPlayed;
            if (!b.mpr || mpr > b.mpr.value) {
              b.mpr = { value: mpr, name: pName, color: pColor, detail: dateTag, match: h };
            }
          }
          if (ps.pointsScored > 0 && (!b.pts || ps.pointsScored >= b.pts.value)) {
            b.pts = { value: ps.pointsScored, name: pName, color: pColor, detail: dateTag, match: h };
          }
          if (ps.triples > 0 && (!b.triples || ps.triples > b.triples.value)) {
            b.triples = { value: ps.triples, name: pName, color: pColor, detail: dateTag, match: h };
          }
          if (ps.doubleBulls > 0 && (!b.bulls || ps.doubleBulls > b.bulls.value)) {
            b.bulls = { value: ps.doubleBulls, name: pName, color: pColor, detail: dateTag, match: h };
          }
        });
      });

      const streak = computeStreaks(crHistory, validIds);
      const cards: RecordCard[] = [];
      if (b.mpr) cards.push({ id: 'cr_mpr', title: 'Best Match MPR', value: b.mpr.value.toFixed(2), holderName: b.mpr.name, holderColor: b.mpr.color, detail: b.mpr.detail, match: b.mpr.match });
      if (b.pts) cards.push({ id: 'cr_pts', title: 'Highest Points', value: `${b.pts.value}`, holderName: b.pts.name, holderColor: b.pts.color, detail: b.pts.detail, match: b.pts.match });
      if (b.triples) cards.push({ id: 'cr_trp', title: 'Most Triples (Match)', value: `${b.triples.value}`, holderName: b.triples.name, holderColor: b.triples.color, detail: b.triples.detail, match: b.triples.match });
      if (b.bulls) cards.push({ id: 'cr_bull', title: 'Most Bullseyes (Match)', value: `${b.bulls.value}`, holderName: b.bulls.name, holderColor: b.bulls.color, detail: b.bulls.detail, match: b.bulls.match });
      if (streak) cards.push({ id: 'cr_streak', title: 'Win Streak', value: `${streak.count} wins`, holderName: nameOf(streak.pid), holderColor: colorOf(streak.pid), detail: 'Consecutive wins' });
      if (cards.length > 0) result.push({ id: 'cricket', title: 'Cricket', cards });
    }

    // 3. Darts Golf
    if (gameFilter === 'all' || gameFilter === 'golf') {
      const b: {
        bestRound: HolderEntry | null;
        aces: HolderEntry | null;
        birdies: HolderEntry | null;
      } = { bestRound: null, aces: null, birdies: null };

      players.forEach((p) => {
        if (p.stats.golf.bestStrokes !== null && (!b.bestRound || p.stats.golf.bestStrokes < b.bestRound.value)) {
          b.bestRound = {
            value: p.stats.golf.bestStrokes,
            name: p.name,
            color: p.color,
            detail: `${formatGolfRel(p.stats.golf.bestStrokes - 54)} par`,
          };
        }
      });

      const golfHistory = eligibleHistory.filter((h) => h.mode === 'golf');
      golfHistory.forEach((h) => {
        const dateTag = h.date.split(',')[0] || h.date;
        Object.entries(h.perPlayerStats || {}).forEach(([pid, ps]) => {
          if (!ps) return;
          const pName = byId.get(pid)?.name ?? (h.winnerId === pid ? h.winnerName : nameOf(pid));
          if (isCpuParticipant(pid, validIds, pName)) return;
          const pColor = colorOf(pid);
          if (ps.totalStrokes > 0 && (!b.bestRound || ps.totalStrokes <= b.bestRound.value)) {
            b.bestRound = {
              value: ps.totalStrokes,
              name: pName,
              color: pColor,
              detail: `${formatGolfRel(ps.totalStrokes - 54)} · ${dateTag}`,
              match: h,
            };
          }
          if (ps.holesInOne > 0 && (!b.aces || ps.holesInOne > b.aces.value)) {
            b.aces = { value: ps.holesInOne, name: pName, color: pColor, detail: dateTag, match: h };
          }
          if (ps.birdies > 0 && (!b.birdies || ps.birdies > b.birdies.value)) {
            b.birdies = { value: ps.birdies, name: pName, color: pColor, detail: dateTag, match: h };
          }
        });
      });

      const streak = computeStreaks(golfHistory, validIds);
      const cards: RecordCard[] = [];
      if (b.bestRound) cards.push({ id: 'golf_best', title: 'Best 18H Round', value: `${b.bestRound.value}`, holderName: b.bestRound.name, holderColor: b.bestRound.color, detail: b.bestRound.detail, match: b.bestRound.match });
      if (b.aces) cards.push({ id: 'golf_aces', title: 'Most Aces (Round)', value: `${b.aces.value}`, holderName: b.aces.name, holderColor: b.aces.color, detail: b.aces.detail, match: b.aces.match });
      if (b.birdies) cards.push({ id: 'golf_birdies', title: 'Most Birdies (Round)', value: `${b.birdies.value}`, holderName: b.birdies.name, holderColor: b.birdies.color, detail: b.birdies.detail, match: b.birdies.match });
      if (streak) cards.push({ id: 'golf_streak', title: 'Win Streak', value: `${streak.count} wins`, holderName: nameOf(streak.pid), holderColor: colorOf(streak.pid), detail: 'Consecutive wins' });
      if (cards.length > 0) result.push({ id: 'golf', title: 'Darts Golf', cards });
    }

    // 4. Killer
    if (gameFilter === 'all' || gameFilter === 'killer') {
      const b: { kills: HolderEntry | null; elims: HolderEntry | null } = { kills: null, elims: null };
      const kHistory = eligibleHistory.filter((h) => h.mode === 'killer');
      kHistory.forEach((h) => {
        const dateTag = h.date.split(',')[0] || h.date;
        Object.entries(h.perPlayerStats || {}).forEach(([pid, ps]) => {
          if (!ps) return;
          const pName = byId.get(pid)?.name ?? (h.winnerId === pid ? h.winnerName : nameOf(pid));
          if (isCpuParticipant(pid, validIds, pName)) return;
          const pColor = colorOf(pid);
          if (ps.kills > 0 && (!b.kills || ps.kills > b.kills.value)) {
            b.kills = { value: ps.kills, name: pName, color: pColor, detail: dateTag, match: h };
          }
          if (ps.eliminations > 0 && (!b.elims || ps.eliminations > b.elims.value)) {
            b.elims = { value: ps.eliminations, name: pName, color: pColor, detail: dateTag, match: h };
          }
        });
      });
      const streak = computeStreaks(kHistory, validIds);
      const cards: RecordCard[] = [];
      if (b.kills) cards.push({ id: 'killer_kills', title: 'Most Kills (Match)', value: `${b.kills.value}`, holderName: b.kills.name, holderColor: b.kills.color, detail: b.kills.detail, match: b.kills.match });
      if (b.elims) cards.push({ id: 'killer_elims', title: 'Most Eliminations', value: `${b.elims.value}`, holderName: b.elims.name, holderColor: b.elims.color, detail: b.elims.detail, match: b.elims.match });
      if (streak) cards.push({ id: 'killer_streak', title: 'Win Streak', value: `${streak.count} wins`, holderName: nameOf(streak.pid), holderColor: colorOf(streak.pid), detail: 'Consecutive wins' });
      if (cards.length > 0) result.push({ id: 'killer', title: 'Killer', cards });
    }

    // 5. Individual Party & Practice Modes (variants kept separate so scores stay apples-to-apples)
    const extraModes: Array<{
      id:
        | 'shanghai_7'
        | 'shanghai_20'
        | 'clock'
        | 'bobs27'
        | 'bermuda_classic'
        | 'bermuda_extended'
        | 'scram';
      parentId?: 'shanghai' | 'bermuda';
      title: string;
      metricLabel: string;
      modeType: 'high_score' | 'low_darts';
      matchFn: (h: MatchHistoryItem) => boolean;
    }> = [
      {
        id: 'shanghai_7',
        parentId: 'shanghai',
        title: 'Shanghai · 1–7',
        metricLabel: 'Highest Score',
        modeType: 'high_score',
        matchFn: (h) => getShanghaiVariantFromHistory(h) === '7',
      },
      {
        id: 'shanghai_20',
        parentId: 'shanghai',
        title: 'Shanghai · 1–20',
        metricLabel: 'Highest Score',
        modeType: 'high_score',
        matchFn: (h) => getShanghaiVariantFromHistory(h) === '20',
      },
      {
        id: 'clock',
        title: 'Around the Clock',
        metricLabel: 'Fastest Finish',
        modeType: 'low_darts',
        matchFn: (h) => h.mode === 'clock',
      },
      {
        id: 'bobs27',
        title: "Bob's 27",
        metricLabel: 'Highest Score',
        modeType: 'high_score',
        matchFn: (h) => h.mode === 'bobs27',
      },
      {
        id: 'bermuda_classic',
        parentId: 'bermuda',
        title: 'Bermuda · 12–20 & Bull',
        metricLabel: 'Highest Score',
        modeType: 'high_score',
        matchFn: (h) => getBermudaVariantFromHistory(h) === 'classic',
      },
      {
        id: 'bermuda_extended',
        parentId: 'bermuda',
        title: 'Bermuda · 1–20 & Bull',
        metricLabel: 'Highest Score',
        modeType: 'high_score',
        matchFn: (h) => getBermudaVariantFromHistory(h) === 'extended',
      },
      {
        id: 'scram',
        title: 'Scram',
        metricLabel: 'Highest Score',
        modeType: 'high_score',
        matchFn: (h) => h.mode === 'scram',
      },
    ];

    extraModes.forEach((em) => {
      if (gameFilter !== 'all' && gameFilter !== em.id && gameFilter !== em.parentId) return;
      const modeHist = eligibleHistory.filter(em.matchFn);
      let top: HolderEntry | null = null;

      modeHist.forEach((h) => {
        const dateTag = h.date.split(',')[0] || h.date;
        Object.entries(h.perPlayerStats || {}).forEach(([pid, ps]) => {
          if (!ps) return;
          const pName = byId.get(pid)?.name ?? (h.winnerId === pid ? h.winnerName : nameOf(pid));
          if (isCpuParticipant(pid, validIds, pName)) return;
          const pColor = colorOf(pid);
          if (em.modeType === 'low_darts') {
            if (ps.won && ps.dartsThrown > 0 && (!top || ps.dartsThrown < top.value)) {
              top = { value: ps.dartsThrown, name: pName, color: pColor, detail: dateTag, match: h };
            }
          } else if (typeof ps.score === 'number' && (!top || ps.score > top.value)) {
            top = { value: ps.score, name: pName, color: pColor, detail: dateTag, match: h };
          }
        });
      });

      const streak = computeStreaks(modeHist, validIds);
      const cards: RecordCard[] = [];
      const topEntry = top as HolderEntry | null;
      if (topEntry) {
        cards.push({
          id: `${em.id}_top`,
          title: em.metricLabel,
          value: em.modeType === 'low_darts' ? `${topEntry.value} darts` : `${topEntry.value}`,
          holderName: topEntry.name,
          holderColor: topEntry.color,
          detail: topEntry.detail,
          match: topEntry.match,
        });
      }
      if (streak) {
        cards.push({
          id: `${em.id}_streak`,
          title: 'Win Streak',
          value: `${streak.count} wins`,
          holderName: nameOf(streak.pid),
          holderColor: colorOf(streak.pid),
          detail: 'Consecutive wins',
        });
      }
      if (cards.length > 0) result.push({ id: em.id, title: em.title, cards });
    });

    // 6. Practice Modes (Doubles Clock, Checkouts & Scoring Drills)
    if (gameFilter === 'all' || gameFilter === 'practice') {
      const dblClockMin: {
        std: HolderEntry | null;
        bull: HolderEntry | null;
        firstDarts: HolderEntry | null;
      } = { std: null, bull: null, firstDarts: null };

      const coScoring: {
        coStreak: HolderEntry | null;
        coHigh: HolderEntry | null;
        coPct: HolderEntry | null;
        scHighTurn: HolderEntry | null;
        drillAvg: Partial<Record<ScoringDrillId, HolderEntry>>;
        drillAcc: Partial<Record<ScoringDrillId, HolderEntry>>;
      } = { coStreak: null, coHigh: null, coPct: null, scHighTurn: null, drillAvg: {}, drillAcc: {} };

      Object.entries(practiceBestsByPlayer).forEach(([pid, best]) => {
        if (!best) return;
        const pName = nameOf(pid);
        const pColor = colorOf(pid);

        if (
          typeof best.bestDoublesClockDarts === 'number' &&
          best.bestDoublesClockDarts > 0 &&
          (!dblClockMin.std || best.bestDoublesClockDarts < dblClockMin.std.value)
        ) {
          dblClockMin.std = {
            value: best.bestDoublesClockDarts,
            name: pName,
            color: pColor,
            detail: 'D1–D20 personal best',
          };
        }
        if (
          typeof best.bestDoublesClockBullDarts === 'number' &&
          best.bestDoublesClockBullDarts > 0 &&
          (!dblClockMin.bull || best.bestDoublesClockBullDarts < dblClockMin.bull.value)
        ) {
          dblClockMin.bull = {
            value: best.bestDoublesClockBullDarts,
            name: pName,
            color: pColor,
            detail: 'D1–D20 + Bull best',
          };
        }
        if (
          best.bestCheckoutStreak > 0 &&
          (!coScoring.coStreak || best.bestCheckoutStreak > coScoring.coStreak.value)
        ) {
          coScoring.coStreak = {
            value: best.bestCheckoutStreak,
            name: pName,
            color: pColor,
            detail: 'Checkout Practice best',
          };
        }
        if (
          best.highestCheckoutHit > 0 &&
          (!coScoring.coHigh || best.highestCheckoutHit > coScoring.coHigh.value)
        ) {
          coScoring.coHigh = {
            value: best.highestCheckoutHit,
            name: pName,
            color: pColor,
            detail: 'Checkout Practice best',
          };
        }
        SCORING_DRILL_PRESETS.forEach((preset) => {
          const val = best.bestScoring3DA?.[preset.id];
          if (typeof val === 'number' && val > 0) {
            const cur = coScoring.drillAvg[preset.id];
            if (!cur || val > cur.value) {
              coScoring.drillAvg[preset.id] = {
                value: val,
                name: pName,
                color: pColor,
                detail: preset.label,
              };
            }
          }
          const accVal = best.bestScoringAccuracy?.[preset.id];
          if (typeof accVal === 'number' && accVal > 0) {
            const curAcc = coScoring.drillAcc[preset.id];
            if (!curAcc || accVal > curAcc.value) {
              coScoring.drillAcc[preset.id] = {
                value: accVal,
                name: pName,
                color: pColor,
                detail: preset.label,
              };
            }
          }
        });
      });

      practiceSessions.forEach((s) => {
        const pName = nameOf(s.playerId, s.playerName);
        const pColor = colorOf(s.playerId, s.playerColor);
        const dateTag = s.date || new Date(s.timestamp).toLocaleDateString();
        const d = s.details;

        if (s.kind === 'doubles_clock' && d && d.dartsThrown > 0) {
          if (d.includeBull) {
            if (!dblClockMin.bull || d.dartsThrown <= dblClockMin.bull.value) {
              dblClockMin.bull = {
                value: d.dartsThrown,
                name: pName,
                color: pColor,
                detail: `D1–D20 + Bull · ${dateTag}`,
                practiceSession: s,
              };
            }
          } else if (!dblClockMin.std || d.dartsThrown <= dblClockMin.std.value) {
            dblClockMin.std = {
              value: d.dartsThrown,
              name: pName,
              color: pColor,
              detail: `D1–D20 · ${dateTag}`,
              practiceSession: s,
            };
          }
          if (
            typeof d.firstDartHits === 'number' &&
            d.firstDartHits > 0 &&
            (!dblClockMin.firstDarts || d.firstDartHits > dblClockMin.firstDarts.value)
          ) {
            dblClockMin.firstDarts = {
              value: d.firstDartHits,
              name: pName,
              color: pColor,
              detail: `${s.title} · ${dateTag}`,
              practiceSession: s,
            };
          }
        } else if (s.kind === 'checkout' && d) {
          if (
            typeof d.bestStreak === 'number' &&
            d.bestStreak > 0 &&
            (!coScoring.coStreak || d.bestStreak >= coScoring.coStreak.value)
          ) {
            coScoring.coStreak = {
              value: d.bestStreak,
              name: pName,
              color: pColor,
              detail: `${s.title} · ${dateTag}`,
              practiceSession: s,
            };
          }
          if (
            typeof d.highestOut === 'number' &&
            d.highestOut > 0 &&
            (!coScoring.coHigh || d.highestOut >= coScoring.coHigh.value)
          ) {
            coScoring.coHigh = {
              value: d.highestOut,
              name: pName,
              color: pColor,
              detail: `${s.title} · ${dateTag}`,
              practiceSession: s,
            };
          }
          if (typeof d.attempts === 'number' && d.attempts >= 5 && typeof d.hits === 'number') {
            const pct = Math.round((d.hits / d.attempts) * 100);
            if (pct > 0 && (!coScoring.coPct || pct > coScoring.coPct.value)) {
              coScoring.coPct = {
                value: pct,
                name: pName,
                color: pColor,
                detail: `${d.hits}/${d.attempts} outs · ${dateTag}`,
                practiceSession: s,
              };
            }
          }
        } else if (s.kind === 'scoring' && d) {
          if (
            typeof d.highTurn === 'number' &&
            d.highTurn > 0 &&
            (!coScoring.scHighTurn || d.highTurn > coScoring.scHighTurn.value)
          ) {
            coScoring.scHighTurn = {
              value: d.highTurn,
              name: pName,
              color: pColor,
              detail: `${s.title} · ${dateTag}`,
              practiceSession: s,
            };
          }
          const matchedPreset = matchScoringDrillPresetByTitle(s.title);
          if (matchedPreset && typeof d.avg3 === 'number' && d.avg3 > 0) {
            const cur = coScoring.drillAvg[matchedPreset.id];
            if (!cur || d.avg3 >= cur.value) {
              coScoring.drillAvg[matchedPreset.id] = {
                value: d.avg3,
                name: pName,
                color: pColor,
                detail: `${d.totalPoints ?? 0} pts · ${dateTag}`,
                practiceSession: s,
              };
            }
          }
          if (matchedPreset && typeof d.accuracyPct === 'number' && d.accuracyPct > 0) {
            const curAcc = coScoring.drillAcc[matchedPreset.id];
            if (!curAcc || d.accuracyPct >= curAcc.value) {
              coScoring.drillAcc[matchedPreset.id] = {
                value: d.accuracyPct,
                name: pName,
                color: pColor,
                detail: `${d.targetHits ?? 0}/${d.dartsThrown} on target · ${dateTag}`,
                practiceSession: s,
              };
            }
          }
        }
      });

      const dcCards: RecordCard[] = [];
      if (dblClockMin.std) {
        dcCards.push({
          id: 'prac_dc_std',
          title: 'Fastest D1–D20',
          value: `${dblClockMin.std.value} darts`,
          holderName: dblClockMin.std.name,
          holderColor: dblClockMin.std.color,
          detail: dblClockMin.std.detail,
          practiceSession: dblClockMin.std.practiceSession,
        });
      }
      if (dblClockMin.bull) {
        dcCards.push({
          id: 'prac_dc_bull',
          title: 'Fastest D1–D20 + Bull',
          value: `${dblClockMin.bull.value} darts`,
          holderName: dblClockMin.bull.name,
          holderColor: dblClockMin.bull.color,
          detail: dblClockMin.bull.detail,
          practiceSession: dblClockMin.bull.practiceSession,
        });
      }
      if (dblClockMin.firstDarts) {
        dcCards.push({
          id: 'prac_dc_first',
          title: 'Most 1-Dart Hits',
          value: `${dblClockMin.firstDarts.value}`,
          holderName: dblClockMin.firstDarts.name,
          holderColor: dblClockMin.firstDarts.color,
          detail: dblClockMin.firstDarts.detail,
          practiceSession: dblClockMin.firstDarts.practiceSession,
        });
      }
      if (dcCards.length > 0) {
        result.push({ id: 'practice_doubles', title: 'Practice · Doubles Clock', cards: dcCards });
      }

      const csCards: RecordCard[] = [];
      if (coScoring.coStreak) {
        csCards.push({
          id: 'prac_co_streak',
          title: 'Best Checkout Streak',
          value: `${coScoring.coStreak.value}`,
          holderName: coScoring.coStreak.name,
          holderColor: coScoring.coStreak.color,
          detail: coScoring.coStreak.detail,
          practiceSession: coScoring.coStreak.practiceSession,
        });
      }
      if (coScoring.coHigh) {
        csCards.push({
          id: 'prac_co_high',
          title: 'Highest Practice Out',
          value: `${coScoring.coHigh.value}`,
          holderName: coScoring.coHigh.name,
          holderColor: coScoring.coHigh.color,
          detail: coScoring.coHigh.detail,
          practiceSession: coScoring.coHigh.practiceSession,
        });
      }
      if (coScoring.coPct) {
        csCards.push({
          id: 'prac_co_pct',
          title: 'Best Checkout %',
          value: `${coScoring.coPct.value}%`,
          holderName: coScoring.coPct.name,
          holderColor: coScoring.coPct.color,
          detail: coScoring.coPct.detail,
          practiceSession: coScoring.coPct.practiceSession,
        });
      }
      if (coScoring.scHighTurn) {
        csCards.push({
          id: 'prac_sc_highturn',
          title: 'Highest Practice Visit',
          value: `${coScoring.scHighTurn.value}`,
          holderName: coScoring.scHighTurn.name,
          holderColor: coScoring.scHighTurn.color,
          detail: coScoring.scHighTurn.detail,
          practiceSession: coScoring.scHighTurn.practiceSession,
        });
      }
      SCORING_DRILL_PRESETS.forEach((preset) => {
        const entry = coScoring.drillAvg[preset.id];
        if (entry) {
          csCards.push({
            id: `prac_drill_${preset.id}`,
            title: `${preset.shortLabel} (3DA)`,
            value: entry.value.toFixed(1),
            holderName: entry.name,
            holderColor: entry.color,
            detail: entry.detail,
            practiceSession: entry.practiceSession,
          });
        }
        const accEntry = coScoring.drillAcc[preset.id];
        if (accEntry) {
          csCards.push({
            id: `prac_drill_acc_${preset.id}`,
            title: `${preset.shortLabel} (Accuracy)`,
            value: `${accEntry.value}%`,
            holderName: accEntry.name,
            holderColor: accEntry.color,
            detail: accEntry.detail,
            practiceSession: accEntry.practiceSession,
          });
        }
      });
      if (csCards.length > 0) {
        result.push({ id: 'practice_scoring', title: 'Practice · Checkouts & Drills', cards: csCards });
      }
    }

    // 7. Overall club win streak (only on 'all' view)
    if (gameFilter === 'all') {
      const clubStreak = computeStreaks(eligibleHistory, validIds);
      if (clubStreak) {
        result.unshift({
          id: 'club',
          title: 'Overall Club',
          cards: [
            {
              id: 'club_streak',
              title: 'Longest Win Streak',
              value: `${clubStreak.count} wins`,
              holderName: nameOf(clubStreak.pid),
              holderColor: colorOf(clubStreak.pid),
              detail: 'Across all game modes',
            },
          ],
        });
      }
    }

    return result;
  }, [players, eligibleHistory, practiceSessions, practiceBestsByPlayer, gameFilter]);

  const totalRecords = sections.reduce((sum, s) => sum + s.cards.length, 0);

  if (sections.length === 0) {
    return (
      <div className="surface-card rounded-2xl p-8 text-center text-xs text-zinc-400">
        {gameFilter === 'all'
          ? 'Play a few matches to start claiming spots on the club records wall.'
          : gameFilter === 'practice'
            ? 'Complete practice drills to start claiming spots on the practice records wall.'
            : `No records yet for ${getModeDisplayLabel(gameFilter)}. Play a match to claim the first spot!`}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="surface-card rounded-2xl p-3.5 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-bold text-white">
              {gameFilter === 'all'
                ? 'Records by Game Mode'
                : `${getModeDisplayLabel(gameFilter)} Records`}
            </span>
          </div>
          <span className="font-mono-stat text-[11px] text-zinc-400 inline-flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 accent-text" />
            {totalRecords} held
          </span>
        </div>
        {excludedHandicapCount > 0 && (
          <div className="text-[11px] text-amber-300/85">
            {excludedHandicapCount} handicapped {excludedHandicapCount === 1 ? 'match' : 'matches'} excluded from records
          </div>
        )}
      </div>

      {sections.map((section) => (
        <section key={section.id} className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="font-display text-xl font-extrabold uppercase tracking-tight text-white leading-none">
              {section.title}
            </h3>
            <span className="font-mono-stat text-[10px] text-zinc-500">
              {section.cards.length} {section.cards.length === 1 ? 'record' : 'records'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {section.cards.map((rec, i) => {
              const isClickable = Boolean(rec.match || rec.practiceSession);
              const handleOpen = () => {
                if (!isClickable) return;
                SoundFX.tap();
                if (rec.match) setSelectedMatch(rec.match);
                else if (rec.practiceSession) setSelectedPractice(rec.practiceSession);
              };
              return (
                <motion.button
                  key={rec.id}
                  type="button"
                  disabled={!isClickable}
                  onClick={handleOpen}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i * 0.025, 0.2) }}
                  whileTap={isClickable ? { scale: 0.97 } : undefined}
                  className={`surface-card rounded-2xl p-3.5 space-y-2 flex flex-col justify-between text-left transition-colors ${
                    isClickable
                      ? 'cursor-pointer hover:border-white/25 active:bg-white/[0.04]'
                      : 'cursor-default'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-1">
                      <div className="text-[11px] font-semibold text-zinc-400 leading-snug">
                        {rec.title}
                      </div>
                      {isClickable && (
                        <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0 mt-0.5" />
                      )}
                    </div>
                    <div className="font-display text-3xl font-black text-white tabular-nums leading-none mt-1.5">
                      {rec.value}
                    </div>
                  </div>
                  <div className="pt-2 hairline-t space-y-0.5 w-full">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-sm shrink-0"
                        style={{ backgroundColor: rec.holderColor }}
                      />
                      <span className="text-[11px] font-bold text-white truncate">
                        {rec.holderName}
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-500 truncate">{rec.detail}</div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>
      ))}

      <MatchDetailModal
        match={selectedMatch}
        players={players}
        onClose={() => setSelectedMatch(null)}
      />

      <PracticeDetailModal
        session={selectedPractice}
        players={players}
        onClose={() => setSelectedPractice(null)}
      />
    </div>
  );
};
