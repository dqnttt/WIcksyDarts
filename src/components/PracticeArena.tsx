import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  FastForward,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import { SoundFX, VoiceCaller } from '../audio';
import { getSmartCheckout } from '../checkouts';
import { recordDartToHitMap } from '../engine';
import {
  type ActivePracticeConfig,
  type CheckoutPracticeSnapshot,
  type DoublesClockSnapshot,
  getAdjacentBoardNumbers,
  getCatch40Points,
  getDoublesClockPool,
  getPracticeConfigLabel,
  matchScoringDrillPresetByTitle,
  pickRandomCheckoutTarget,
  type PracticeCheckoutAttemptLog,
  type PracticeSessionRecord,
  resolveScoringDrillPreset,
  type SavedPracticeEntry,
  type ScoringDrillSnapshot,
  step121Target,
} from '../practice';
import { createEmptyHitMap } from '../storage';
import type { HitMap, PlayerProfile } from '../types';
import { DartboardHeatmap } from './DartboardHeatmap';

interface PracticeArenaProps {
  saveId: string;
  config: ActivePracticeConfig;
  player: PlayerProfile;
  initialSave?: SavedPracticeEntry | null;
  onTriggerBurst: (headline: string, subtitle?: string, tone?: 'gold' | 'accent' | 'danger') => void;
  onCompleteSession: (
    record: PracticeSessionRecord,
    bestPatch: {
      bestCheckoutStreak?: number;
      highestCheckoutHit?: number;
      best121Peak?: number;
      bestCatch40Score?: number;
      bestDoublesClockDarts?: number | null;
      bestDoublesClockBullDarts?: number | null;
      scoringDrillId?: ActivePracticeConfig['scoringDrill'];
      scoring3DA?: number;
      scoringAccuracy?: number;
    }
  ) => void;
  onStateChange?: (draft: SavedPracticeEntry | null) => void;
  onUndoLastComplete?: (sessionId: string) => void;
  onExit: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

function formatDartCode(base: number, mult: 1 | 2 | 3): string {
  if (base === 0) return 'MISS';
  if (base === 25) return mult === 2 ? 'BULL' : '25';
  return `${mult === 3 ? 'T' : mult === 2 ? 'D' : ''}${base}`;
}

export const PracticeArena: React.FC<PracticeArenaProps> = ({
  saveId,
  config,
  player,
  initialSave = null,
  onTriggerBurst,
  onCompleteSession,
  onStateChange,
  onUndoLastComplete,
  onExit,
  onNotify,
}) => {
  // Shared input multiplier for keypad mode
  const [mult, setMult] = useState<1 | 2 | 3>(1);
  const [shakeKey, setShakeKey] = useState(0);
  const [sessionSaved, setSessionSaved] = useState(false);
  const lastSavedSessionIdRef = useRef<string | null>(null);

  // =========================================================================
  // 1. CHECKOUT PRACTICE STATE (including 121 Ladder & Catch 40)
  // =========================================================================
  const is121 = config.checkoutRange === '121';
  const isCatch40 = config.checkoutRange === 'catch40';
  const effectiveMaxDarts: number = is121 ? 9 : isCatch40 ? 6 : config.checkoutDartsPerAttempt;

  const initialCoTarget = is121
    ? 121
    : isCatch40
      ? 61
      : config.checkoutRange === 'custom'
        ? config.checkoutCustomTarget
        : pickRandomCheckoutTarget(config.checkoutRange);

  const [coState, setCoState] = useState<CheckoutPracticeSnapshot>(() => {
    if (initialSave?.checkoutState && config.kind === 'checkout') {
      return initialSave.checkoutState;
    }
    return {
      targetStart: initialCoTarget,
      remaining: initialCoTarget,
      dartsInAttempt: 0,
      visitDarts: [],
      attemptLabels: [],
      attempts: 0,
      hits: 0,
      streak: 0,
      bestStreak: 0,
      highestOut: 0,
      peakTarget: is121 ? 121 : undefined,
      catch40Score: isCatch40 ? 0 : undefined,
      finished: false,
      totalDartsOnHits: 0,
      totalDarts: 0,
      busts: 0,
      completedTargets: [],
      hitMap: createEmptyHitMap(),
    };
  });
  const [coUndo, setCoUndo] = useState<CheckoutPracticeSnapshot[]>([]);

  const finalizeCatch40 = (snap: CheckoutPracticeSnapshot) => {
    if (sessionSaved) return;
    const score = snap.catch40Score ?? 0;
    const avgDarts = snap.hits > 0 ? (snap.totalDartsOnHits / snap.hits).toFixed(1) : '—';
    const sessionId = `prac_${Date.now()}`;
    lastSavedSessionIdRef.current = sessionId;
    setSessionSaved(true);
    onCompleteSession(
      {
        id: sessionId,
        timestamp: Date.now(),
        date: new Date().toLocaleDateString(),
        playerId: player.id,
        playerName: player.name,
        playerColor: player.color,
        kind: 'checkout',
        title: 'Catch 40 (61–100)',
        primaryMetric: `${score}/120`,
        secondaryMetric: `${snap.hits}/${snap.attempts} cleared · Avg ${avgDarts}d`,
        summary: `Catch 40: ${score}/120 pts (${snap.hits}/40 outs)`,
        hitMap: snap.hitMap,
        details: {
          drillMode: 'catch40',
          dartsThrown: snap.totalDarts,
          attempts: snap.attempts,
          hits: snap.hits,
          bestStreak: snap.bestStreak,
          highestOut: snap.highestOut,
          catch40Score: score,
          catch40Cleared: snap.hits,
          avgDartsPerOut: avgDarts,
          busts: snap.busts,
          completedTargets: snap.completedTargets,
        },
      },
      {
        bestCheckoutStreak: snap.bestStreak,
        highestCheckoutHit: snap.highestOut,
        bestCatch40Score: score,
      }
    );
  };

  const getNextCheckoutTarget = (prevTarget: number, hit: boolean): number => {
    if (is121) return step121Target(prevTarget, hit);
    if (isCatch40) return Math.min(100, prevTarget + 1);
    if (config.checkoutRange === 'custom') return config.checkoutCustomTarget;
    return pickRandomCheckoutTarget(config.checkoutRange, prevTarget);
  };

  const handleCheckoutDart = (base: number, forcedMult?: 1 | 2 | 3) => {
    if (coState.finished) return;
    const rawM = forcedMult ?? (base === 0 ? 1 : mult);
    const m: 1 | 2 | 3 = base === 25 && rawM === 3 ? 2 : rawM;
    const pts = base * m;
    const isDoubleFinish = m === 2;
    const label = formatDartCode(base, m);

    SoundFX.dartThud(
      base === 0 ? 'miss' : base === 25 ? (m === 2 ? 'innerBull' : 'outerBull') : m === 3 ? 'triple' : m === 2 ? 'double' : 'single'
    );
    setMult(1);
    setCoUndo((prev) => [...prev.slice(-29), coState]);

    const nextHitMap = recordDartToHitMap(coState.hitMap, base, m) ?? coState.hitMap;
    const nextTotalDarts = coState.totalDarts + 1;
    const nextRem = coState.remaining - pts;
    const nextDartsInAttempt = coState.dartsInAttempt + 1;
    const nextVisit = [...coState.visitDarts, { label, score: pts }];
    const nextAttemptLabels = [...coState.attemptLabels, label];

    // Checked out!
    if (nextRem === 0 && isDoubleFinish) {
      const nextStreak = coState.streak + 1;
      const nextBestStreak = Math.max(coState.bestStreak, nextStreak);
      const nextHighest = Math.max(coState.highestOut, coState.targetStart);
      const nextTarget = getNextCheckoutTarget(coState.targetStart, true);
      const earnedPts = isCatch40 ? getCatch40Points(nextDartsInAttempt, true) : undefined;
      const nextCatch40Score = isCatch40 ? (coState.catch40Score ?? 0) + (earnedPts ?? 0) : undefined;
      const nextPeakTarget = is121
        ? Math.max(coState.peakTarget ?? 121, coState.targetStart, nextTarget)
        : coState.peakTarget;
      const catch40Done = isCatch40 && coState.targetStart >= 100;

      if (catch40Done) {
        SoundFX.win();
        VoiceCaller.announceCallout('Game shot, and the match!', 'high', 'match_won');
        onTriggerBurst('CATCH 40 COMPLETE!', `${nextCatch40Score}/120 pts`, 'gold');
      } else if (isCatch40) {
        SoundFX.crowdCheer(earnedPts === 3 ? 'max' : 'big');
        VoiceCaller.announceCallout('Game shot!', 'high', 'leg_won');
        onTriggerBurst(
          `${coState.targetStart} · +${earnedPts} PT${earnedPts === 1 ? '' : 'S'}!`,
          `${nextDartsInAttempt} dart${nextDartsInAttempt === 1 ? '' : 's'} · ${nextCatch40Score}/120`,
          earnedPts === 3 ? 'gold' : 'accent'
        );
      } else if (is121) {
        const newPeak = (nextPeakTarget ?? 121) > (coState.peakTarget ?? 121);
        SoundFX.crowdCheer(coState.targetStart >= 140 || newPeak ? 'max' : 'big');
        VoiceCaller.announceCallout('Game shot!', 'high', 'leg_won');
        onTriggerBurst(
          `${coState.targetStart} OUT!`,
          nextTarget > coState.targetStart ? `Climb to ${nextTarget} · Peak ${nextPeakTarget}` : `170 Cap Held!`,
          newPeak || coState.targetStart >= 140 ? 'gold' : 'accent'
        );
      } else {
        SoundFX.crowdCheer(coState.targetStart >= 100 ? 'max' : 'big');
        VoiceCaller.announceCallout('Game shot!', 'high', 'leg_won');
        onTriggerBurst(
          `${coState.targetStart} OUT!`,
          `${nextDartsInAttempt} dart${nextDartsInAttempt === 1 ? '' : 's'} · Streak ${nextStreak}`,
          'gold'
        );
      }

      const nextLog: PracticeCheckoutAttemptLog = {
        target: coState.targetStart,
        hit: true,
        darts: nextDartsInAttempt,
        labels: nextAttemptLabels,
        ...(typeof earnedPts === 'number' ? { points: earnedPts } : {}),
      };

      const nextSnap: CheckoutPracticeSnapshot = {
        targetStart: catch40Done ? coState.targetStart : nextTarget,
        remaining: catch40Done ? 0 : nextTarget,
        dartsInAttempt: 0,
        visitDarts: [],
        attemptLabels: [],
        attempts: coState.attempts + 1,
        hits: coState.hits + 1,
        streak: nextStreak,
        bestStreak: nextBestStreak,
        highestOut: nextHighest,
        peakTarget: nextPeakTarget,
        catch40Score: nextCatch40Score,
        finished: catch40Done,
        totalDartsOnHits: coState.totalDartsOnHits + nextDartsInAttempt,
        totalDarts: nextTotalDarts,
        busts: coState.busts,
        completedTargets: [...coState.completedTargets, nextLog],
        hitMap: nextHitMap,
      };
      setCoState(nextSnap);
      if (catch40Done) {
        finalizeCatch40(nextSnap);
      }
      return;
    }

    // Bust!
    if (nextRem < 0 || nextRem === 1 || (nextRem === 0 && !isDoubleFinish)) {
      setShakeKey((k) => k + 1);
      VoiceCaller.announceCallout('Bust!', 'normal', 'bust');

      // Check whether this attempt still has another visit remaining
      const nextVisitStartDartIdx =
        effectiveMaxDarts === 0
          ? nextDartsInAttempt
          : nextDartsInAttempt <= 3
            ? 3
            : nextDartsInAttempt <= 6
              ? 6
              : 9;
      const hasVisitRemaining =
        effectiveMaxDarts === 0 || nextVisitStartDartIdx < effectiveMaxDarts;

      if (hasVisitRemaining) {
        const visitPts = coState.visitDarts.reduce((s, d) => s + d.score, 0);
        const restoredRem = coState.remaining + visitPts;
        setCoState({
          ...coState,
          remaining: restoredRem,
          dartsInAttempt: nextVisitStartDartIdx,
          visitDarts: [],
          attemptLabels: nextAttemptLabels,
          totalDarts: nextTotalDarts,
          busts: coState.busts + 1,
          hitMap: nextHitMap,
        });
        onNotify(`Bust! Back to ${restoredRem}`, true);
        return;
      }

      // Final visit busted: fail this attempt and move to next target
      const nextTarget = getNextCheckoutTarget(coState.targetStart, false);
      const catch40Done = isCatch40 && coState.targetStart >= 100;
      const nextLog: PracticeCheckoutAttemptLog = {
        target: coState.targetStart,
        hit: false,
        darts: nextDartsInAttempt,
        labels: nextAttemptLabels,
        ...(isCatch40 ? { points: 0 } : {}),
      };
      const nextSnap: CheckoutPracticeSnapshot = {
        ...coState,
        targetStart: catch40Done ? coState.targetStart : nextTarget,
        remaining: catch40Done ? 0 : nextTarget,
        dartsInAttempt: 0,
        visitDarts: [],
        attemptLabels: [],
        attempts: coState.attempts + 1,
        streak: 0,
        finished: catch40Done,
        totalDarts: nextTotalDarts,
        busts: coState.busts + 1,
        completedTargets: [...coState.completedTargets, nextLog],
        hitMap: nextHitMap,
      };
      setCoState(nextSnap);
      if (catch40Done) {
        SoundFX.crowdCheer('big');
        onTriggerBurst('CATCH 40 COMPLETE!', `${nextSnap.catch40Score ?? 0}/120 pts`, 'gold');
        finalizeCatch40(nextSnap);
      } else {
        onNotify(
          is121 && nextTarget < coState.targetStart
            ? `Missed ${coState.targetStart} · Back to ${nextTarget}`
            : `Missed ${coState.targetStart} (Bust)`,
          true
        );
      }
      return;
    }

    // Check if attempt dart budget exhausted
    if (effectiveMaxDarts > 0 && nextDartsInAttempt >= effectiveMaxDarts) {
      const nextTarget = getNextCheckoutTarget(coState.targetStart, false);
      const catch40Done = isCatch40 && coState.targetStart >= 100;
      const nextLog: PracticeCheckoutAttemptLog = {
        target: coState.targetStart,
        hit: false,
        darts: nextDartsInAttempt,
        labels: nextAttemptLabels,
        ...(isCatch40 ? { points: 0 } : {}),
      };
      const nextSnap: CheckoutPracticeSnapshot = {
        ...coState,
        targetStart: catch40Done ? coState.targetStart : nextTarget,
        remaining: catch40Done ? 0 : nextTarget,
        dartsInAttempt: 0,
        visitDarts: [],
        attemptLabels: [],
        attempts: coState.attempts + 1,
        streak: 0,
        finished: catch40Done,
        totalDarts: nextTotalDarts,
        completedTargets: [...coState.completedTargets, nextLog],
        hitMap: nextHitMap,
      };
      setCoState(nextSnap);
      if (catch40Done) {
        SoundFX.crowdCheer('big');
        onTriggerBurst('CATCH 40 COMPLETE!', `${nextSnap.catch40Score ?? 0}/120 pts`, 'gold');
        finalizeCatch40(nextSnap);
      } else {
        onNotify(
          is121 && nextTarget < coState.targetStart
            ? `Left ${nextRem} on ${coState.targetStart} · Drop to ${nextTarget}`
            : `Left ${nextRem} on ${coState.targetStart}`
        );
      }
      return;
    }

    // Still throwing within attempt
    const wrappedVisit = nextVisit.length === 3 ? [] : nextVisit;
    setCoState({
      ...coState,
      remaining: nextRem,
      dartsInAttempt: nextDartsInAttempt,
      visitDarts: wrappedVisit,
      attemptLabels: nextAttemptLabels,
      totalDarts: nextTotalDarts,
      hitMap: nextHitMap,
    });
  };

  const handleCheckoutSkip = () => {
    if (coState.finished) return;
    SoundFX.tap();
    setCoUndo((prev) => [...prev.slice(-29), coState]);
    const nextTarget = getNextCheckoutTarget(coState.targetStart, false);
    const catch40Done = isCatch40 && coState.targetStart >= 100;
    const nextLog: PracticeCheckoutAttemptLog = {
      target: coState.targetStart,
      hit: false,
      darts: coState.dartsInAttempt,
      labels: coState.attemptLabels,
      ...(isCatch40 ? { points: 0 } : {}),
    };
    const nextSnap: CheckoutPracticeSnapshot = {
      ...coState,
      targetStart: catch40Done ? coState.targetStart : nextTarget,
      remaining: catch40Done ? 0 : nextTarget,
      dartsInAttempt: 0,
      visitDarts: [],
      attemptLabels: [],
      attempts: coState.attempts + 1,
      streak: 0,
      finished: catch40Done,
      completedTargets: [...coState.completedTargets, nextLog],
    };
    setCoState(nextSnap);
    if (catch40Done) {
      onTriggerBurst('CATCH 40 COMPLETE!', `${nextSnap.catch40Score ?? 0}/120 pts`, 'gold');
      finalizeCatch40(nextSnap);
    }
  };

  const handleCheckoutFinishAndSave = () => {
    if (coState.attempts === 0 && coState.hits === 0 && coState.totalDarts === 0) {
      onExit();
      return;
    }
    const pct = coState.attempts > 0 ? Math.round((coState.hits / coState.attempts) * 100) : 0;
    const avgDarts =
      coState.hits > 0 ? (coState.totalDartsOnHits / coState.hits).toFixed(1) : '—';
    const peak121 = is121 ? Math.max(121, coState.peakTarget ?? 121) : undefined;
    const c40Score = isCatch40 ? coState.catch40Score ?? 0 : undefined;

    onCompleteSession(
      {
        id: `prac_${Date.now()}`,
        timestamp: Date.now(),
        date: new Date().toLocaleDateString(),
        playerId: player.id,
        playerName: player.name,
        playerColor: player.color,
        kind: 'checkout',
        title: getPracticeConfigLabel(config),
        primaryMetric: is121
          ? `Peak ${peak121}`
          : isCatch40
            ? `${c40Score}/120`
            : `${pct}%`,
        secondaryMetric: is121
          ? `${coState.hits}/${coState.attempts} outs · High ${coState.highestOut || '—'} · Avg ${avgDarts}d`
          : isCatch40
            ? `${coState.hits}/${coState.attempts} cleared · Avg ${avgDarts}d`
            : `${coState.hits}/${coState.attempts} · Best streak ${coState.bestStreak} · Avg ${avgDarts}d`,
        summary: is121
          ? `121 Ladder Peak ${peak121}`
          : isCatch40
            ? `Catch 40: ${c40Score}/120 pts`
            : `${coState.hits}/${coState.attempts} outs hit`,
        hitMap: coState.hitMap,
        details: {
          drillMode: config.checkoutRange,
          dartsThrown: coState.totalDarts,
          attempts: coState.attempts,
          hits: coState.hits,
          bestStreak: coState.bestStreak,
          highestOut: coState.highestOut,
          ...(typeof peak121 === 'number' ? { peakTarget: peak121 } : {}),
          ...(typeof c40Score === 'number' ? { catch40Score: c40Score, catch40Cleared: coState.hits } : {}),
          avgDartsPerOut: avgDarts,
          busts: coState.busts,
          completedTargets: coState.completedTargets,
        },
      },
      {
        bestCheckoutStreak: coState.bestStreak,
        highestCheckoutHit: coState.highestOut,
        ...(typeof peak121 === 'number' ? { best121Peak: peak121 } : {}),
        ...(typeof c40Score === 'number' ? { bestCatch40Score: c40Score } : {}),
      }
    );
    onNotify(is121 ? '121 Ladder saved' : isCatch40 ? 'Catch 40 saved' : 'Checkout practice saved');
    onExit();
  };

  // =========================================================================
  // 2. DOUBLES AROUND THE CLOCK STATE (D1-D20, optional Bull, unlimited darts)
  // =========================================================================
  const dcPool = useMemo(
    () => getDoublesClockPool(config.doublesClockIncludeBull),
    [config.doublesClockIncludeBull]
  );

  const [dcState, setDcState] = useState<DoublesClockSnapshot>(() => {
    if (initialSave?.doublesClockState && config.kind === 'doubles_clock') {
      return initialSave.doublesClockState;
    }
    return {
      targetIdx: 0,
      triesOnTarget: 0,
      totalDarts: 0,
      perTarget: dcPool.map((d) => ({ token: d.token, hits: 0, darts: 0 })),
      hitMap: createEmptyHitMap(),
      finished: false,
    };
  });
  const [dcUndo, setDcUndo] = useState<DoublesClockSnapshot[]>([]);

  const finalizeDoublesClock = (snap: DoublesClockSnapshot) => {
    if (sessionSaved) return;
    const total = snap.totalDarts;
    const count = Math.max(1, dcPool.length);
    const avgPer = (total / count).toFixed(1);
    const firstDartHits = snap.perTarget.filter((r) => r.hits > 0 && r.darts === 1).length;
    let worst: { token: string; darts: number } | null = null;
    for (const row of snap.perTarget) {
      if (!worst || row.darts > worst.darts) {
        worst = { token: row.token, darts: row.darts };
      }
    }
    const sessionId = `prac_${Date.now()}`;
    lastSavedSessionIdRef.current = sessionId;
    setSessionSaved(true);
    onCompleteSession(
      {
        id: sessionId,
        timestamp: Date.now(),
        date: new Date().toLocaleDateString(),
        playerId: player.id,
        playerName: player.name,
        playerColor: player.color,
        kind: 'doubles_clock',
        title: config.doublesClockIncludeBull
          ? 'Doubles Clock (D1–D20 + Bull)'
          : 'Doubles Clock (D1–D20)',
        primaryMetric: `${total} darts`,
        secondaryMetric: `${avgPer} avg/dbl · ${firstDartHits} first-dart`,
        summary: `Cleared in ${total} darts`,
        hitMap: snap.hitMap,
        details: {
          dartsThrown: total,
          perTarget: snap.perTarget,
          inputStyle: 'quick',
          includeBull: config.doublesClockIncludeBull,
          firstDartHits,
          avgDartsPerDouble: avgPer,
          worstDouble: worst,
        },
      },
      config.doublesClockIncludeBull
        ? { bestDoublesClockBullDarts: total }
        : { bestDoublesClockDarts: total }
    );
  };

  const handleDoublesClockMiss = (missCount: 1 | 3) => {
    if (dcState.finished) return;
    setDcUndo((prev) => [...prev.slice(-29), dcState]);
    SoundFX.dartThud('miss');
    let nextHitMap = dcState.hitMap;
    for (let i = 0; i < missCount; i++) {
      nextHitMap = recordDartToHitMap(nextHitMap, 0, 1) ?? nextHitMap;
    }
    const perTarget = dcState.perTarget.map((row, idx) =>
      idx === dcState.targetIdx ? { ...row, darts: row.darts + missCount } : row
    );
    setDcState({
      ...dcState,
      triesOnTarget: dcState.triesOnTarget + missCount,
      totalDarts: dcState.totalDarts + missCount,
      perTarget,
      hitMap: nextHitMap,
    });
  };

  const handleDoublesClockHit = () => {
    if (dcState.finished) return;
    const currentOpt = dcPool[dcState.targetIdx];
    if (!currentOpt) return;
    setDcUndo((prev) => [...prev.slice(-29), dcState]);

    const triesThisTarget = dcState.triesOnTarget + 1;
    const nextTotal = dcState.totalDarts + 1;
    const nextHitMap = recordDartToHitMap(dcState.hitMap, currentOpt.base, 2) ?? dcState.hitMap;
    const perTarget = dcState.perTarget.map((row, idx) =>
      idx === dcState.targetIdx ? { ...row, hits: 1, darts: row.darts + 1 } : row
    );
    const nextIdx = dcState.targetIdx + 1;
    const finished = nextIdx >= dcPool.length;

    if (finished) {
      SoundFX.win();
      VoiceCaller.announceCallout('Game shot!', 'high', 'leg_won');
      onTriggerBurst(`${nextTotal} DARTS!`, 'All Doubles Cleared', 'gold');
    } else {
      SoundFX.dartThud(currentOpt.token === 'BULL' ? 'innerBull' : 'double');
      if (triesThisTarget === 1) {
        onTriggerBurst(`${currentOpt.label} 1ST DART!`, `On to ${dcPool[nextIdx].label}`, 'accent');
      }
    }

    const nextSnap: DoublesClockSnapshot = {
      targetIdx: finished ? dcState.targetIdx : nextIdx,
      triesOnTarget: 0,
      totalDarts: nextTotal,
      perTarget,
      hitMap: nextHitMap,
      finished,
    };
    setDcState(nextSnap);
    if (finished) finalizeDoublesClock(nextSnap);
  };

  // =========================================================================
  // 3. SCORING DRILLS STATE
  // =========================================================================
  const drillPreset = resolveScoringDrillPreset(config);

  const [scState, setScState] = useState<ScoringDrillSnapshot>(() => {
    if (initialSave?.scoringState && config.kind === 'scoring') {
      return initialSave.scoringState;
    }
    return {
      dartsThrown: 0,
      totalPoints: 0,
      targetHits: 0,
      innerBulls: 0,
      outerBulls: 0,
      triplesOnTarget: 0,
      doublesOnTarget: 0,
      adjacentMisses: 0,
      c180: 0,
      c140: 0,
      c100: 0,
      c60: 0,
      highTurn: 0,
      visitDarts: [],
      turnScores: [],
      hitMap: createEmptyHitMap(),
      finished: false,
    };
  });
  const [scUndo, setScUndo] = useState<ScoringDrillSnapshot[]>([]);
  const [openQuickTarget, setOpenQuickTarget] = useState<20 | 19 | 18 | 25>(20);

  useEffect(() => {
    if (!onStateChange) return;
    const savedAt = new Date().toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const baseMeta = {
      id: saveId,
      label: getPracticeConfigLabel(config),
      playerId: player.id,
      playerName: player.name,
      playerColor: player.color,
      savedAt,
      timestamp: Date.now(),
      config,
    };

    if (config.kind === 'checkout') {
      if (coState.finished || (coState.totalDarts === 0 && coState.attempts === 0)) {
        onStateChange(null);
        return;
      }
      onStateChange({
        ...baseMeta,
        progressLabel: is121
          ? `Target ${coState.remaining} · Peak ${coState.peakTarget ?? 121}`
          : isCatch40
            ? `${coState.targetStart}/100 · ${coState.catch40Score ?? 0}/120 pts`
            : `Target ${coState.remaining} · ${coState.hits}/${coState.attempts} outs`,
        checkoutState: coState,
      });
      return;
    }

    if (config.kind === 'doubles_clock') {
      if (dcState.finished || dcState.totalDarts === 0) {
        onStateChange(null);
        return;
      }
      const curTok = dcPool[dcState.targetIdx]?.label ?? 'Done';
      onStateChange({
        ...baseMeta,
        progressLabel: `On ${curTok} (${dcState.targetIdx + 1}/${dcPool.length}) · ${dcState.totalDarts} darts`,
        doublesClockState: dcState,
        doublesClockInputStyle: 'quick',
      });
      return;
    }

    if (scState.finished || scState.dartsThrown === 0) {
      onStateChange(null);
      return;
    }
    const avg3 = scState.dartsThrown > 0 ? ((scState.totalPoints / scState.dartsThrown) * 3).toFixed(1) : '0.0';
    onStateChange({
      ...baseMeta,
      progressLabel: `${scState.dartsThrown}/${drillPreset.totalDarts} darts · ${avg3} 3DA`,
      scoringState: scState,
      scoringPadStyle: 'quick',
    });
  }, [
    saveId,
    config,
    player.id,
    player.name,
    player.color,
    coState,
    dcState,
    dcPool,
    scState,
    drillPreset.totalDarts,
    onStateChange,
  ]);

  const getCurrentDrillTarget = (dartIndex: number): number | null => {
    if (drillPreset.targets.length === 0) return null; // open sprint
    if (drillPreset.targets.length === 1) return drillPreset.targets[0];
    const block = Math.floor(drillPreset.totalDarts / drillPreset.targets.length);
    const idx = Math.min(drillPreset.targets.length - 1, Math.floor(dartIndex / block));
    return drillPreset.targets[idx];
  };

  const activeDrillTarget = getCurrentDrillTarget(scState.dartsThrown);

  const finalizeScoringDrill = (snap: ScoringDrillSnapshot) => {
    if (sessionSaved) return;
    const avg3 = snap.dartsThrown > 0 ? (snap.totalPoints / snap.dartsThrown) * 3 : 0;
    const acc =
      snap.dartsThrown > 0 ? Math.round((snap.targetHits / snap.dartsThrown) * 100) : 0;
    const sessionId = `prac_${Date.now()}`;
    lastSavedSessionIdRef.current = sessionId;
    setSessionSaved(true);
    onCompleteSession(
      {
        id: sessionId,
        timestamp: Date.now(),
        date: new Date().toLocaleDateString(),
        playerId: player.id,
        playerName: player.name,
        playerColor: player.color,
        kind: 'scoring',
        title: drillPreset.label,
        primaryMetric: `${avg3.toFixed(1)} 3DA`,
        secondaryMetric:
          drillPreset.targets.length > 0
            ? `${acc}% on target · ${snap.totalPoints} pts`
            : `${snap.totalPoints} pts · Best ${snap.highTurn}`,
        summary: `${avg3.toFixed(1)} 3DA (${snap.totalPoints} pts)`,
        hitMap: snap.hitMap,
        details: {
          dartsThrown: snap.dartsThrown,
          totalPoints: snap.totalPoints,
          avg3: Number(avg3.toFixed(1)),
          accuracyPct: drillPreset.targets.length > 0 ? acc : undefined,
          targetHits: snap.targetHits,
          triples: snap.triplesOnTarget,
          doubles: snap.doublesOnTarget,
          innerBulls: snap.innerBulls,
          outerBulls: snap.outerBulls,
          adjacentMisses: snap.adjacentMisses,
          highTurn: snap.highTurn,
          c180: snap.c180,
          c140: snap.c140,
          c100: snap.c100,
          c60: snap.c60,
          turnScores: snap.turnScores,
        },
      },
      {
        scoringDrillId: matchScoringDrillPresetByTitle(drillPreset.label)?.id ?? drillPreset.id,
        scoring3DA: Number(avg3.toFixed(1)),
        scoringAccuracy: drillPreset.targets.length > 0 ? acc : undefined,
      }
    );
  };

  const handleScoringDart = (base: number, forcedMult?: 1 | 2 | 3) => {
    if (scState.finished) return;
    const rawM = forcedMult ?? (base === 0 ? 1 : mult);
    const m: 1 | 2 | 3 = base === 25 && rawM === 3 ? 2 : rawM;
    setMult(1);
    const pts = base === 25 ? (m === 2 ? 50 : 25) : base * m;
    const label = formatDartCode(base, m);

    SoundFX.dartThud(
      base === 0 ? 'miss' : base === 25 ? (m === 2 ? 'innerBull' : 'outerBull') : m === 3 ? 'triple' : m === 2 ? 'double' : 'single'
    );
    setScUndo((prev) => [...prev.slice(-29), scState]);

    const nextHitMap = recordDartToHitMap(scState.hitMap, base, m) ?? scState.hitMap;
    const curTarget = getCurrentDrillTarget(scState.dartsThrown);
    const nextDartsThrown = scState.dartsThrown + 1;
    const nextVisit = [...scState.visitDarts, { label, score: pts }];

    const hitTarget = curTarget !== null ? base === curTarget : pts >= 20;
    const isAdjacent =
      curTarget !== null && curTarget !== 25
        ? getAdjacentBoardNumbers(curTarget).includes(base)
        : false;

    let c180 = scState.c180;
    let c140 = scState.c140;
    let c100 = scState.c100;
    let c60 = scState.c60;
    let highTurn = scState.highTurn;
    let turnScores = scState.turnScores;

    const visitComplete = nextVisit.length === 3 || nextDartsThrown >= drillPreset.totalDarts;
    if (visitComplete) {
      const turnTotal = nextVisit.reduce((s, d) => s + d.score, 0);
      turnScores = [...scState.turnScores, turnTotal];
      if (turnTotal > highTurn) highTurn = turnTotal;
      if (nextVisit.length === 3) {
        if (turnTotal === 180) {
          c180++;
          SoundFX.crowdCheer('max');
          onTriggerBurst('180!', drillPreset.shortLabel, 'gold');
        } else if (turnTotal >= 140) {
          c140++;
          SoundFX.crowdCheer('big');
          onTriggerBurst(`${turnTotal}!`, 'Massive visit', 'gold');
        } else if (turnTotal >= 100) {
          c100++;
          SoundFX.crowdCheer('small');
          onTriggerBurst(`${turnTotal}!`, 'Ton+', 'accent');
        } else if (turnTotal >= 60) {
          c60++;
        }
        VoiceCaller.announceScore(turnTotal);
      }
    }

    const finished = nextDartsThrown >= drillPreset.totalDarts;
    const nextTargetAfter = getCurrentDrillTarget(nextDartsThrown);
    if (!finished && curTarget !== null && nextTargetAfter !== null && curTarget !== nextTargetAfter) {
      onNotify(`Target complete! Now aim at ${nextTargetAfter}`);
    }

    const nextSnap: ScoringDrillSnapshot = {
      dartsThrown: nextDartsThrown,
      totalPoints: scState.totalPoints + pts,
      targetHits: scState.targetHits + (hitTarget ? 1 : 0),
      innerBulls: scState.innerBulls + (base === 25 && m === 2 ? 1 : 0),
      outerBulls: scState.outerBulls + (base === 25 && m === 1 ? 1 : 0),
      triplesOnTarget:
        scState.triplesOnTarget + (curTarget && base === curTarget && m === 3 ? 1 : m === 3 && !curTarget ? 1 : 0),
      doublesOnTarget:
        scState.doublesOnTarget + (curTarget && base === curTarget && m === 2 ? 1 : m === 2 && !curTarget ? 1 : 0),
      adjacentMisses: scState.adjacentMisses + (isAdjacent ? 1 : 0),
      c180,
      c140,
      c100,
      c60,
      highTurn,
      visitDarts: visitComplete ? [] : nextVisit,
      turnScores,
      hitMap: nextHitMap,
      finished,
    };
    setScState(nextSnap);
    if (finished) {
      SoundFX.crowdCheer('big');
      finalizeScoringDrill(nextSnap);
    }
  };

  // =========================================================================
  // RENDER: CHECKOUT PRACTICE (including 121 Ladder & Catch 40)
  // =========================================================================
  if (config.kind === 'checkout') {
    const avgDarts = coState.hits > 0 ? (coState.totalDartsOnHits / coState.hits).toFixed(1) : '—';

    if (isCatch40 && coState.finished) {
      const pts3 = coState.completedTargets.filter((t) => t.points === 3).length;
      const pts2 = coState.completedTargets.filter((t) => t.points === 2).length;
      const pts1 = coState.completedTargets.filter((t) => t.points === 1).length;
      const score = coState.catch40Score ?? 0;

      return (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4 pb-4"
        >
          <div className="surface-card-active rounded-2xl p-5 text-center space-y-2">
            <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
            <h2 className="font-display text-4xl font-black uppercase tracking-tight text-white leading-none">
              Catch 40 Complete
            </h2>
            <div className="font-display text-6xl font-black accent-text tabular-nums leading-none">
              {score}
              <span className="text-2xl text-zinc-400 font-bold"> / 120</span>
            </div>
            <div className="text-xs font-semibold text-zinc-300 tabular-nums">
              {coState.hits}/40 targets cleared · Avg {avgDarts} darts/out · Saved for {player.name}
            </div>
          </div>

          <div className="surface-card rounded-2xl p-4 grid grid-cols-3 gap-2 text-center tabular-nums">
            <div className="surface-inset rounded-xl p-2.5">
              <div className="text-[11px] text-zinc-400">3 Pts (2d)</div>
              <div className="font-display text-2xl font-extrabold text-amber-300 mt-0.5">{pts3}</div>
            </div>
            <div className="surface-inset rounded-xl p-2.5">
              <div className="text-[11px] text-zinc-400">2 Pts (3d)</div>
              <div className="font-display text-2xl font-extrabold accent-text mt-0.5">{pts2}</div>
            </div>
            <div className="surface-inset rounded-xl p-2.5">
              <div className="text-[11px] text-zinc-400">1 Pt (4–6d)</div>
              <div className="font-display text-2xl font-extrabold text-sky-300 mt-0.5">{pts1}</div>
            </div>
          </div>

          <div className="surface-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span className="font-bold">61–100 Scorecard</span>
              <span className="font-mono-stat">{coState.totalDarts} darts thrown</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {coState.completedTargets.map((row) => (
                <div
                  key={row.target}
                  className={`rounded-xl border p-2 text-center tabular-nums ${
                    row.points === 3
                      ? 'bg-amber-950/50 border-amber-400/60'
                      : row.points === 2
                        ? 'accent-soft border-current/35'
                        : row.points === 1
                          ? 'bg-sky-950/40 border-sky-500/40'
                          : 'surface-inset text-zinc-500 opacity-75'
                  }`}
                >
                  <div className="text-[11px] font-bold text-white">{row.target}</div>
                  <div
                    className={`font-mono-stat text-xs font-black mt-0.5 ${
                      row.points === 3
                        ? 'text-amber-300'
                        : row.points === 2
                          ? 'accent-text'
                          : row.points === 1
                            ? 'text-sky-300'
                            : 'text-rose-400'
                    }`}
                  >
                    {row.points ? `+${row.points}` : '0'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={coUndo.length === 0}
              onClick={() => {
                const prev = coUndo[coUndo.length - 1];
                if (!prev) return;
                SoundFX.tap();
                VoiceCaller.clear();
                setCoUndo((u) => u.slice(0, -1));
                setCoState({ ...prev, finished: false });
                setSessionSaved(false);
                if (lastSavedSessionIdRef.current) {
                  onUndoLastComplete?.(lastSavedSessionIdRef.current);
                  lastSavedSessionIdRef.current = null;
                }
              }}
              className="py-3.5 px-2 rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-sm min-h-[48px] disabled:opacity-35 inline-flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              Go Back
            </button>
            <button
              type="button"
              onClick={onExit}
              className="py-3.5 px-2 rounded-xl accent-btn font-bold text-sm min-h-[48px]"
            >
              Practice Hub
            </button>
          </div>
        </motion.div>
      );
    }

    const practiceDartsLeft: 1 | 2 | 3 = (
      effectiveMaxDarts > 0
        ? Math.max(1, Math.min(3 - coState.visitDarts.length, effectiveMaxDarts - coState.dartsInAttempt))
        : Math.max(1, 3 - coState.visitDarts.length)
    ) as 1 | 2 | 3;
    const smart = getSmartCheckout(coState.remaining, true, player.preferredDouble, practiceDartsLeft);
    const coPct = coState.attempts > 0 ? Math.round((coState.hits / coState.attempts) * 100) : 0;
    const currentVisitNum = Math.floor(coState.dartsInAttempt / 3) + 1;
    const totalVisitsInAttempt = effectiveMaxDarts > 0 ? Math.ceil(effectiveMaxDarts / 3) : null;

    return (
      <div
        key={shakeKey > 0 ? `cosk_${shakeKey}` : 'co_wrap'}
        className={`flex-1 flex flex-col gap-2 pb-1 ${shakeKey > 0 ? 'animate-bust-shake' : ''}`}
      >
        <div className="surface-card-active rounded-2xl p-3 sm:p-3.5 space-y-2">
          <div className="flex items-start justify-between gap-2.5">
            <div>
              <div className="text-[11px] font-semibold text-zinc-400">
                {isCatch40
                  ? `Target ${coState.targetStart}/100 · Visit ${currentVisitNum}/2 · Dart ${coState.dartsInAttempt + 1}/6`
                  : is121
                    ? `121 Ladder · Visit ${currentVisitNum}/3 · Dart ${coState.dartsInAttempt + 1}/9`
                    : `Attempt #${coState.attempts + 1} · ${
                        effectiveMaxDarts === 0
                          ? `Dart ${coState.dartsInAttempt + 1}`
                          : `Dart ${coState.dartsInAttempt + 1} of ${effectiveMaxDarts}${
                              totalVisitsInAttempt && totalVisitsInAttempt > 1 ? ` (V${currentVisitNum})` : ''
                            }`
                      }`}
              </div>
              <motion.div
                key={coState.remaining}
                initial={{ scale: 1.15, opacity: 0.7 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                className="font-display text-5xl sm:text-6xl font-black text-white leading-none tabular-nums mt-0.5"
              >
                {coState.remaining}
              </motion.div>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-[11px] text-zinc-400">{player.name}</div>
              {is121 ? (
                <>
                  <div className="font-display text-xl sm:text-2xl font-extrabold text-amber-300 leading-tight mt-0.5">
                    Peak {coState.peakTarget ?? 121}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-zinc-400 mt-0.5">
                    {coState.hits}/{coState.attempts} outs · Streak {coState.streak}
                  </div>
                </>
              ) : isCatch40 ? (
                <>
                  <div className="font-display text-xl sm:text-2xl font-extrabold text-amber-300 leading-tight mt-0.5">
                    {coState.catch40Score ?? 0}/120 pts
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-zinc-400 mt-0.5">
                    {coState.hits}/{coState.attempts} cleared · Avg {avgDarts}d
                  </div>
                </>
              ) : (
                <>
                  <div className="font-display text-xl sm:text-2xl font-extrabold accent-text leading-tight mt-0.5">
                    {coState.hits}/{coState.attempts} ({coPct}%)
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-zinc-400 mt-0.5">
                    Streak {coState.streak} · Best {coState.bestStreak} · Avg {avgDarts}d
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Route Hint */}
          <div className="pt-2.5 hairline-t flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wide text-amber-400">
                {smart.usedPreferred && player.preferredDouble !== 'any'
                  ? `Route · ${player.preferredDouble}`
                  : 'Recommended Route'}
              </div>
              <div className="text-base font-extrabold text-white tracking-wide truncate mt-0.5">
                {smart.primary || 'Check route'}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCheckoutSkip}
                className="px-2.5 py-1.5 rounded-lg surface-key text-zinc-200 text-xs font-bold inline-flex items-center gap-1 min-h-[34px]"
              >
                <FastForward className="w-3.5 h-3.5" />
                Skip
              </button>
              <button
                type="button"
                onClick={handleCheckoutFinishAndSave}
                className="px-2.5 py-1.5 rounded-lg accent-btn text-xs font-bold min-h-[34px]"
              >
                Finish
              </button>
            </div>
          </div>

          {/* Current Darts */}
          <div className="pt-2 hairline-t flex items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {[0, 1, 2].map((i) => {
                const v = coState.visitDarts[i]?.label;
                return (
                  <motion.div
                    key={`${i}_${v ?? 'empty'}`}
                    initial={v ? { scale: 0.65, y: -4, opacity: 0 } : false}
                    animate={{ scale: 1, y: 0, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                    className={`w-12 h-8 rounded-lg border flex items-center justify-center font-mono-stat text-[11px] font-bold ${
                      v
                        ? 'accent-soft accent-text'
                        : 'bg-[#0d0d10]/80 border-white/[0.08] text-zinc-600'
                    }`}
                  >
                    {v || '·'}
                  </motion.div>
                );
              })}
            </div>
            <div className="text-[11px] font-semibold text-zinc-400 tabular-nums">
              {practiceDartsLeft} {practiceDartsLeft === 1 ? 'dart' : 'darts'} left
            </div>
          </div>
        </div>

        {/* Input */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-4 gap-1.5">
            {([1, 2, 3] as const).map((mVal) => (
              <button
                key={mVal}
                type="button"
                onClick={() => setMult(mVal)}
                className={`py-2 rounded-xl font-bold text-xs min-h-[40px] sm:min-h-[44px] border transition-colors ${
                  mult === mVal
                    ? mVal === 1
                      ? 'bg-zinc-100 text-zinc-950 border-white'
                      : mVal === 2
                        ? 'accent-btn border-transparent'
                        : 'bg-rose-500 text-white border-rose-300'
                    : 'surface-key text-zinc-300'
                }`}
              >
                {mVal === 1 ? 'Single' : mVal === 2 ? 'Double' : 'Triple'}
              </button>
            ))}
            <button
              type="button"
              disabled={coUndo.length === 0}
              onClick={() => {
                const prev = coUndo[coUndo.length - 1];
                if (!prev) return;
                setCoUndo((u) => u.slice(0, -1));
                setCoState(prev);
              }}
              className="py-2 rounded-xl font-bold text-xs min-h-[40px] sm:min-h-[44px] bg-amber-950/55 border border-amber-700/55 text-amber-300 disabled:opacity-35 inline-flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undo
            </button>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: 20 }, (_, i) => i + 1).map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => handleCheckoutDart(num)}
                className="surface-key keypad-btn py-2 rounded-xl text-white font-display text-[22px] sm:text-2xl font-bold tabular-nums min-h-[42px] sm:min-h-[46px] flex items-center justify-center"
              >
                {num}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => handleCheckoutDart(0, 1)}
              className="surface-key keypad-btn px-1.5 py-2 rounded-xl text-zinc-300 font-bold text-[11px] sm:text-xs min-h-[42px] sm:min-h-[46px] whitespace-nowrap"
            >
              Miss (0)
            </button>
            <button
              type="button"
              onClick={() => handleCheckoutDart(25, 1)}
              className="keypad-btn px-1.5 py-2 rounded-xl bg-emerald-950/75 border border-emerald-600/55 text-emerald-300 font-bold text-[11px] sm:text-xs min-h-[42px] sm:min-h-[46px] whitespace-nowrap"
            >
              Outer (25)
            </button>
            <button
              type="button"
              onClick={() => handleCheckoutDart(25, 2)}
              className="keypad-btn px-1.5 py-2 rounded-xl bg-rose-950/80 border border-rose-600/65 text-rose-300 font-bold text-[11px] sm:text-xs min-h-[42px] sm:min-h-[46px] whitespace-nowrap"
            >
              Bull (50)
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // RENDER: DOUBLES AROUND THE CLOCK
  // =========================================================================
  if (config.kind === 'doubles_clock') {
    const activeTarget = dcPool[dcState.targetIdx] || dcPool[0];
    const completedCount = dcState.perTarget.filter((r) => r.hits > 0).length;

    if (dcState.finished) {
      const avgPer = (dcState.totalDarts / Math.max(1, dcPool.length)).toFixed(1);
      const firstDartHits = dcState.perTarget.filter((r) => r.hits > 0 && r.darts === 1).length;
      const worstRow = dcState.perTarget.reduce(
        (max, r) => (r.darts > max.darts ? r : max),
        dcState.perTarget[0]
      );

      return (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4 pb-4"
        >
          <div className="surface-card-active rounded-2xl p-5 text-center space-y-2">
            <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
            <h2 className="font-display text-4xl font-black uppercase tracking-tight text-white leading-none">
              All Doubles Cleared
            </h2>
            <div className="font-display text-6xl font-black accent-text tabular-nums leading-none">
              {dcState.totalDarts}
            </div>
            <div className="text-xs font-semibold text-zinc-300 tabular-nums">
              Total Darts · Saved to {player.name}&apos;s practice records
            </div>
          </div>

          <div className="surface-card rounded-2xl p-4 grid grid-cols-3 gap-2 text-center tabular-nums">
            <div className="surface-inset rounded-xl p-2.5">
              <div className="text-[11px] text-zinc-400">Avg / Double</div>
              <div className="font-display text-2xl font-extrabold text-white mt-0.5">{avgPer}</div>
            </div>
            <div className="surface-inset rounded-xl p-2.5">
              <div className="text-[11px] text-zinc-400">1-Dart Hits</div>
              <div className="font-display text-2xl font-extrabold text-amber-300 mt-0.5">
                {firstDartHits}
              </div>
            </div>
            <div className="surface-inset rounded-xl p-2.5">
              <div className="text-[11px] text-zinc-400">Most Tries</div>
              <div className="font-display text-2xl font-extrabold text-rose-300 mt-0.5">
                {worstRow ? `${worstRow.token} (${worstRow.darts})` : '—'}
              </div>
            </div>
          </div>

          <div className="surface-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span className="font-bold">Tries Per Double</span>
              <span className="font-mono-stat">
                {config.doublesClockIncludeBull ? 'D1–D20 + Bull' : 'D1–D20'}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {dcState.perTarget.map((row) => (
                <div
                  key={row.token}
                  className={`rounded-xl border p-2 text-center tabular-nums ${
                    row.darts === 1
                      ? 'bg-amber-950/50 border-amber-400/60'
                      : row.darts <= 3
                        ? 'accent-soft border-current/30'
                        : 'surface-inset text-zinc-300'
                  }`}
                >
                  <div className="text-[11px] font-bold text-white">{row.token}</div>
                  <div
                    className={`font-mono-stat text-sm font-black mt-0.5 ${
                      row.darts === 1
                        ? 'text-amber-300'
                        : row.darts <= 3
                          ? 'accent-text'
                          : 'text-zinc-300'
                    }`}
                  >
                    {row.darts}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={dcUndo.length === 0}
              onClick={() => {
                const prev = dcUndo[dcUndo.length - 1];
                if (!prev) return;
                SoundFX.tap();
                VoiceCaller.clear();
                setDcUndo((u) => u.slice(0, -1));
                setDcState({ ...prev, finished: false });
                setSessionSaved(false);
                if (lastSavedSessionIdRef.current) {
                  onUndoLastComplete?.(lastSavedSessionIdRef.current);
                  lastSavedSessionIdRef.current = null;
                }
              }}
              className="py-3.5 px-2 rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-sm min-h-[48px] disabled:opacity-35 inline-flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              Go Back
            </button>
            <button
              type="button"
              onClick={onExit}
              className="py-3.5 px-2 rounded-xl accent-btn font-bold text-sm min-h-[48px]"
            >
              Practice Hub
            </button>
          </div>
        </motion.div>
      );
    }

    return (
      <div className="flex-1 flex flex-col gap-2 pb-1">
        <div className="surface-card-active rounded-2xl p-3 sm:p-3.5 space-y-2">
          <div className="flex items-start justify-between gap-2.5">
            <div>
              <div className="text-[11px] font-semibold text-zinc-400">
                Target {dcState.targetIdx + 1} of {dcPool.length} · Try #{dcState.triesOnTarget + 1}
              </div>
              <motion.div
                key={`${dcState.targetIdx}_${activeTarget.token}`}
                initial={{ scale: 1.16, opacity: 0.7 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 440, damping: 24 }}
                className="font-display text-5xl sm:text-6xl font-black text-white leading-none tabular-nums mt-0.5"
              >
                {activeTarget.label}
              </motion.div>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-[11px] text-zinc-400">Total Darts</div>
              <div className="font-display text-3xl sm:text-4xl font-extrabold accent-text leading-tight mt-0.5">
                {dcState.totalDarts}
              </div>
              <div className="text-[10px] sm:text-[11px] text-zinc-400 mt-0.5">
                {completedCount}/{dcPool.length} cleared
              </div>
            </div>
          </div>

          <div className="pt-2.5 hairline-t flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-zinc-400">
              {dcState.triesOnTarget} {dcState.triesOnTarget === 1 ? 'try' : 'tries'} on {activeTarget.token}
            </div>
            <button
              type="button"
              disabled={dcUndo.length === 0}
              onClick={() => {
                const prev = dcUndo[dcUndo.length - 1];
                if (!prev) return;
                setDcUndo((u) => u.slice(0, -1));
                setDcState(prev);
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-950/55 border border-amber-700/55 text-amber-300 text-xs font-bold disabled:opacity-35 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undo
            </button>
          </div>
        </div>

        {/* Live Progress Strip (D1-D20 + Bull) */}
        <div className="surface-card rounded-2xl p-2.5 overflow-x-auto no-scrollbar">
          <div className="flex gap-1.5 min-w-max">
            {dcState.perTarget.map((row, idx) => {
              const isCur = idx === dcState.targetIdx;
              const done = row.hits > 0;
              return (
                <div
                  key={row.token}
                  className={`w-11 rounded-xl border py-1.5 text-center tabular-nums transition-colors ${
                    isCur
                      ? 'border-amber-400 bg-amber-950/50'
                      : done
                        ? 'accent-soft border-current/25'
                        : 'surface-inset border-white/[0.08]'
                  }`}
                >
                  <div className="text-[11px] font-bold text-white">{row.token}</div>
                  <div className="text-[10px] font-mono-stat text-zinc-400">
                    {done ? `${row.darts}d` : isCur && row.darts > 0 ? `${row.darts}d` : '·'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Doubles Clock Input */}
        <div className="space-y-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={handleDoublesClockHit}
            className="w-full p-4 rounded-2xl accent-btn text-left min-h-[82px] sm:min-h-[92px] flex items-center justify-between gap-3"
          >
            <div>
              <div className="font-display text-3xl sm:text-4xl font-black uppercase leading-none">
                Hit {activeTarget.label}!
              </div>
              <div className="text-xs opacity-90 mt-1">
                Locks in {dcState.triesOnTarget + 1}{' '}
                {dcState.triesOnTarget + 1 === 1 ? 'dart' : 'darts'} &amp; advances
              </div>
            </div>
            <CheckCircle2 className="w-8 h-8 shrink-0" />
          </motion.button>

          <div className="grid grid-cols-2 gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => handleDoublesClockMiss(1)}
              className="p-3.5 rounded-2xl surface-key text-white text-left min-h-[70px] sm:min-h-[78px]"
            >
              <div className="font-display text-2xl sm:text-3xl font-black leading-none">Miss (1)</div>
              <div className="text-[11px] sm:text-xs text-zinc-400 mt-1">+1 dart on {activeTarget.token}</div>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => handleDoublesClockMiss(3)}
              className="p-3.5 rounded-2xl bg-rose-950/80 border border-rose-700/60 text-rose-100 text-left min-h-[70px] sm:min-h-[78px]"
            >
              <div className="font-display text-2xl sm:text-3xl font-black leading-none">Miss 3</div>
              <div className="text-[11px] sm:text-xs text-rose-300 mt-1">Full missed turn (+3)</div>
            </motion.button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // RENDER: SCORING DRILLS
  // =========================================================================
  const live3da = scState.dartsThrown > 0 ? ((scState.totalPoints / scState.dartsThrown) * 3).toFixed(1) : '0.0';
  const liveAcc =
    scState.dartsThrown > 0 ? Math.round((scState.targetHits / scState.dartsThrown) * 100) : 0;

  if (scState.finished) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-4 pb-4"
      >
        <div className="surface-card-active rounded-2xl p-5 text-center space-y-2">
          <CheckCircle2 className="w-10 h-10 accent-text mx-auto" />
          <h2 className="font-display text-4xl font-black uppercase tracking-tight text-white leading-none">
            {drillPreset.shortLabel} Complete
          </h2>
          <div className="font-display text-6xl font-black accent-text tabular-nums leading-none">
            {live3da}
          </div>
          <div className="text-xs font-semibold text-zinc-300">
            3-Dart Avg · {scState.totalPoints} pts across {scState.dartsThrown} darts
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 grid grid-cols-3 gap-2 text-center tabular-nums">
          <div className="surface-inset rounded-xl p-2.5">
            <div className="text-[11px] text-zinc-400">
              {drillPreset.targets.length > 0 ? 'Target %' : 'High Turn'}
            </div>
            <div className="font-display text-2xl font-extrabold text-white mt-0.5">
              {drillPreset.targets.length > 0 ? `${liveAcc}%` : scState.highTurn}
            </div>
          </div>
          <div className="surface-inset rounded-xl p-2.5">
            <div className="text-[11px] text-zinc-400">
              {activeDrillTarget === 25 ? 'Inner Bulls' : 'Trebles'}
            </div>
            <div className="font-display text-2xl font-extrabold text-amber-300 mt-0.5">
              {activeDrillTarget === 25 ? scState.innerBulls : scState.triplesOnTarget}
            </div>
          </div>
          <div className="surface-inset rounded-xl p-2.5">
            <div className="text-[11px] text-zinc-400">100+ / 180</div>
            <div className="font-display text-2xl font-extrabold accent-text mt-0.5">
              {scState.c100 + scState.c140 + scState.c180} / {scState.c180}
            </div>
          </div>
        </div>

        {scState.hitMap && scState.hitMap.totalDarts > 0 && (
          <DartboardHeatmap
            hitMap={scState.hitMap}
            title={`${player.name} · Session Heatmap`}
            compact
          />
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={scUndo.length === 0}
            onClick={() => {
              const prev = scUndo[scUndo.length - 1];
              if (!prev) return;
              SoundFX.tap();
              VoiceCaller.clear();
              setScUndo((u) => u.slice(0, -1));
              setScState({ ...prev, finished: false });
              setSessionSaved(false);
              if (lastSavedSessionIdRef.current) {
                onUndoLastComplete?.(lastSavedSessionIdRef.current);
                lastSavedSessionIdRef.current = null;
              }
            }}
            className="py-3.5 px-2 rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-sm min-h-[48px] disabled:opacity-35 inline-flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            Go Back
          </button>
          <button
            type="button"
            onClick={onExit}
            className="py-3.5 px-2 rounded-xl accent-btn font-bold text-sm min-h-[48px]"
          >
            Practice Hub
          </button>
        </div>
      </motion.div>
    );
  }

  const targetNum = activeDrillTarget;
  const activeQuickTarget = targetNum ?? openQuickTarget;
  const adjNumbers =
    activeQuickTarget === 25 ? [] : getAdjacentBoardNumbers(activeQuickTarget);

  return (
    <div className="flex-1 flex flex-col gap-2 pb-1">
      <div className="surface-card-active rounded-2xl p-3 sm:p-3.5 space-y-2">
        <div className="flex items-start justify-between gap-2.5">
          <div>
            <div className="text-[11px] font-semibold text-zinc-400">
              {drillPreset.shortLabel} · {drillPreset.totalDarts - scState.dartsThrown} darts left
            </div>
            <div className="font-display text-4xl sm:text-5xl font-black text-white leading-none tabular-nums mt-0.5">
              {targetNum === 25 ? 'BULL' : targetNum ? `Target ${targetNum}` : 'Open Score'}
            </div>
          </div>
          <div className="text-right tabular-nums">
            <div className="text-[11px] text-zinc-400">Live 3DA</div>
            <div className="font-display text-3xl font-extrabold accent-text leading-tight mt-0.5">
              {live3da}
            </div>
            <div className="text-[10px] sm:text-[11px] text-zinc-400">
              {scState.totalPoints} pts
              {drillPreset.targets.length > 0 ? ` · ${liveAcc}%` : ''}
            </div>
          </div>
        </div>

        {/* Inline target switcher for open scoring sprint */}
        {targetNum === null && (
          <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[#0d0d10] border border-white/[0.1]">
            {([20, 19, 18, 25] as const).map((t) => {
              const active = openQuickTarget === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setOpenQuickTarget(t)}
                  className={`py-1 rounded-md text-[11px] font-bold transition-colors ${
                    active ? 'accent-soft accent-text' : 'text-zinc-400'
                  }`}
                >
                  {t === 25 ? 'Bull' : t}
                </button>
              );
            })}
          </div>
        )}

        {/* Mini telemetry strip */}
        <div className="grid grid-cols-4 gap-1.5 pt-1.5 hairline-t text-center tabular-nums">
          <div>
            <div className="text-[10px] text-zinc-500">180s</div>
            <div className="text-sm font-bold text-amber-300 leading-tight">{scState.c180}</div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-500">140+</div>
            <div className="text-sm font-bold accent-text leading-tight">{scState.c140}</div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-500">100+</div>
            <div className="text-sm font-bold text-sky-300 leading-tight">{scState.c100}</div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-500">
              {targetNum === 25 ? '50s' : targetNum ? 'Trebles' : 'Best'}
            </div>
            <div className="text-sm font-bold text-white leading-tight">
              {targetNum === 25
                ? scState.innerBulls
                : targetNum
                  ? scState.triplesOnTarget
                  : scState.highTurn}
            </div>
          </div>
        </div>

        {/* Current Visit + Undo */}
        <div className="pt-1.5 hairline-t flex items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {[0, 1, 2].map((i) => {
              const v = scState.visitDarts[i]?.label;
              return (
                <div
                  key={i}
                  className={`w-12 h-7 sm:h-8 rounded-lg border flex items-center justify-center font-mono-stat text-[11px] font-bold ${
                    v
                      ? 'accent-soft accent-text'
                      : 'bg-[#0d0d10]/80 border-white/[0.08] text-zinc-600'
                  }`}
                >
                  {v || '·'}
                </div>
              );
            })}
          </div>
          <button
            type="button"
            disabled={scUndo.length === 0}
            onClick={() => {
              const prev = scUndo[scUndo.length - 1];
              if (!prev) return;
              setScUndo((u) => u.slice(0, -1));
              setScState(prev);
            }}
            className="px-3 py-1.5 rounded-lg bg-amber-950/55 border border-amber-700/55 text-amber-300 text-xs font-bold disabled:opacity-35 inline-flex items-center gap-1 min-h-[32px]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Undo
          </button>
        </div>
      </div>

      {/* Scoring Drill Quick Input Only */}
      {activeQuickTarget === 25 ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => handleScoringDart(25, 2)}
              className="p-4 rounded-2xl bg-rose-950/85 border border-rose-600/65 text-rose-100 text-left min-h-[82px] sm:min-h-[92px]"
            >
              <div className="font-display text-3xl font-black leading-none">Bull (50)</div>
              <div className="text-xs text-rose-300 mt-1">Inner bullseye</div>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => handleScoringDart(25, 1)}
              className="p-4 rounded-2xl accent-btn text-left min-h-[82px] sm:min-h-[92px]"
            >
              <div className="font-display text-3xl font-black leading-none">Outer (25)</div>
              <div className="text-xs opacity-85 mt-1">25 ring</div>
            </motion.button>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => handleScoringDart(0, 1)}
            className="w-full p-3.5 rounded-2xl surface-key text-zinc-300 font-bold text-sm min-h-[56px] sm:min-h-[62px]"
          >
            Miss Target (0)
          </motion.button>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => handleScoringDart(activeQuickTarget, 3)}
              className="p-3 sm:p-3.5 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 text-zinc-950 text-left min-h-[60px] sm:min-h-[68px]"
            >
              <div className="font-display text-2xl sm:text-3xl font-black leading-none">
                T{activeQuickTarget} ({activeQuickTarget * 3})
              </div>
              <div className="text-[11px] font-semibold opacity-85 mt-0.5">Triple</div>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => handleScoringDart(activeQuickTarget, 2)}
              className="p-3 sm:p-3.5 rounded-2xl accent-btn text-left min-h-[60px] sm:min-h-[68px]"
            >
              <div className="font-display text-2xl sm:text-3xl font-black leading-none">
                D{activeQuickTarget} ({activeQuickTarget * 2})
              </div>
              <div className="text-[11px] font-semibold opacity-85 mt-0.5">Double</div>
            </motion.button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => handleScoringDart(activeQuickTarget, 1)}
              className="p-3 sm:p-3.5 rounded-2xl surface-key text-white text-left min-h-[54px] sm:min-h-[62px]"
            >
              <div className="font-display text-2xl sm:text-3xl font-black leading-none">
                S{activeQuickTarget} ({activeQuickTarget})
              </div>
              <div className="text-[11px] text-zinc-400 mt-0.5">Single bed</div>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => handleScoringDart(0, 1)}
              className="p-3 sm:p-3.5 rounded-2xl bg-rose-950/75 border border-rose-700/60 text-rose-100 text-left min-h-[54px] sm:min-h-[62px]"
            >
              <div className="font-display text-2xl sm:text-3xl font-black leading-none">Miss (0)</div>
              <div className="text-[11px] text-rose-300 mt-0.5">Off target</div>
            </motion.button>
          </div>
          {adjNumbers.map((adj) => (
            <div key={adj} className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => handleScoringDart(adj, 1)}
                className="py-2 rounded-xl surface-inset text-zinc-200 text-xs font-bold min-h-[46px] sm:min-h-[50px] active:scale-[0.97] transition-transform"
              >
                S{adj} ({adj})
              </button>
              <button
                type="button"
                onClick={() => handleScoringDart(adj, 2)}
                className="py-2 rounded-xl surface-inset border border-white/[0.12] accent-text text-xs font-bold min-h-[46px] sm:min-h-[50px] active:scale-[0.97] transition-transform"
              >
                D{adj} ({adj * 2})
              </button>
              <button
                type="button"
                onClick={() => handleScoringDart(adj, 3)}
                className="py-2 rounded-xl bg-amber-950/45 border border-amber-700/45 text-amber-300 text-xs font-bold min-h-[46px] sm:min-h-[50px] active:scale-[0.97] transition-transform"
              >
                T{adj} ({adj * 3})
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
