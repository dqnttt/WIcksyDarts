import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Delete,
  Heart,
  Plus,
  Save,
  Skull,
  SlidersHorizontal,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { formatGolfRel, getInitials, matchHasHandicap } from '../engine';
import { HandicapBadge } from './HandicapBadge';
import {
  CRICKET_TARGETS,
  MODE_STAT_FIELDS,
  computeCricketFromRounds,
  computeExtraFromRounds,
  computeGolfFromSlots,
  computeX01FromLegs,
  formatDartLabel,
  getExtraRoundLabels,
  getPlayerStartScore,
  initEditableLegs,
  initEditableRounds,
  parseDartLabel,
  type EditableLegData,
  type EditablePlayerSlot,
  type EditableRoundTurn,
} from '../matchEditorUtils';
import type {
  HitMap,
  MatchHistoryItem,
  PlayerProfile,
  ScoreWormSeriesItem,
} from '../types';

interface EditMatchModalProps {
  match: MatchHistoryItem | null;
  players: PlayerProfile[];
  onClose: () => void;
  onSave: (original: MatchHistoryItem, updated: MatchHistoryItem) => void;
}

const NUMBERS_1_TO_20 = Array.from({ length: 20 }, (_, i) => i + 1);

function toDateInputValue(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateFromInput(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map((v) => parseInt(v, 10));
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function parseIntOrFallback(raw: string, allowNegative = false, max?: number): number {
  const parsed = parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return 0;
  let val = allowNegative ? parsed : Math.max(0, parsed);
  if (typeof max === 'number') val = Math.min(max, val);
  return val;
}

const CricketMarkSvg: React.FC<{ count: number }> = ({ count }) => {
  if (count <= 0) return <span className="text-zinc-700 font-bold text-sm leading-none">·</span>;
  if (count === 1) {
    return (
      <svg className="w-4 h-4 text-amber-400 mx-auto" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3.2">
        <line x1="18" y1="6" x2="6" y2="18" strokeLinecap="round" />
      </svg>
    );
  }
  if (count === 2) {
    return (
      <svg className="w-4 h-4 text-sky-400 mx-auto" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3.2">
        <line x1="18" y1="6" x2="6" y2="18" strokeLinecap="round" />
        <line x1="6" y1="6" x2="18" y2="18" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className="w-[18px] h-[18px] accent-text mx-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
      <circle cx="12" cy="12" r="9" />
      <line x1="16" y1="8" x2="8" y2="16" strokeLinecap="round" />
      <line x1="8" y1="8" x2="16" y2="16" strokeLinecap="round" />
    </svg>
  );
};

export const EditMatchModal: React.FC<EditMatchModalProps> = ({
  match,
  players,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [dateIso, setDateIso] = useState('');
  const [summary, setSummary] = useState('');
  const [hasCpu, setHasCpu] = useState(false);
  const [hasHandicap, setHasHandicap] = useState(false);
  const [slots, setSlots] = useState<EditablePlayerSlot[]>([]);
  const [legs, setLegs] = useState<EditableLegData[]>([]);
  const [rounds, setRounds] = useState<Array<Record<string, EditableRoundTurn>>>([]);
  const [activeView, setActiveView] = useState<'board' | 'info'>('board');
  const [activeLegIdx, setActiveLegIdx] = useState(0);
  const [activeRoundIdx, setActiveRoundIdx] = useState(0);
  const [activeSlotKey, setActiveSlotKey] = useState('');
  const [mult, setMult] = useState<1 | 2 | 3>(1);
  const [winnerOverrideSlotKey, setWinnerOverrideSlotKey] = useState<string | null>(null);
  const [manualStatOverrides, setManualStatOverrides] = useState<
    Record<string, Record<string, number | null>>
  >({});
  const [golfScorecardOpen, setGolfScorecardOpen] = useState(false);
  const [x01QuickScoreOpen, setX01QuickScoreOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Tracks whether the user actively edited rounds/holes so we know when to overwrite stats/worm
  const [roundsEdited, setRoundsEdited] = useState(false);
  const [cricketDirectMarksEdited, setCricketDirectMarksEdited] = useState(false);
  const [killerDirectEdited, setKillerDirectEdited] = useState(false);

  const pillStripRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!match) return;
    setTitle(match.title || '');
    setDateLabel(match.date || '');
    setDateIso(toDateInputValue(match.timestamp));
    setSummary(match.summary || '');
    setHasCpu(Boolean(match.hasCpu));
    setHasHandicap(matchHasHandicap(match));
    setErrorMsg('');
    setActiveView('board');
    setActiveLegIdx(0);
    setActiveRoundIdx(0);
    setMult(1);
    setGolfScorecardOpen(false);
    setX01QuickScoreOpen(false);
    setManualStatOverrides({});
    setRoundsEdited(false);
    setCricketDirectMarksEdited(false);
    setKillerDirectEdited(false);
    setWinnerOverrideSlotKey(null);

    const sourceIds =
      Array.isArray(match.scoreboard) && match.scoreboard.length > 0
        ? match.scoreboard.map((r) => r.playerId)
        : Array.isArray(match.participantIds)
          ? match.participantIds
          : [];

    const nextSlots: EditablePlayerSlot[] = sourceIds.map((pid, idx) => {
      const sb = match.scoreboard?.find((r) => r.playerId === pid);
      const prof = players.find((p) => p.id === pid);
      const worm = match.scoreWormSeries?.find((s) => s.id === pid);
      const rawStats = match.perPlayerStats?.[pid];
      const clonedStats: Record<string, any> =
        rawStats && typeof rawStats === 'object'
          ? {
              ...rawStats,
              ...(Array.isArray(rawStats.holes) ? { holes: [...rawStats.holes] } : {}),
              ...(rawStats.marks && typeof rawStats.marks === 'object'
                ? { marks: { ...rawStats.marks } }
                : {}),
            }
          : {};

      if (match.mode === 'golf') {
        const holes: Array<number | null> = Array.isArray(clonedStats.holes)
          ? [...clonedStats.holes]
          : Array(18).fill(null);
        while (holes.length < 18) holes.push(null);
        clonedStats.holes = holes;
      }

      if (match.mode === 'cricket' && (!clonedStats.marks || typeof clonedStats.marks !== 'object')) {
        clonedStats.marks = { 20: 0, 19: 0, 18: 0, 17: 0, 16: 0, 15: 0, 25: 0 };
      }

      return {
        slotKey: `slot_${idx}_${pid}`,
        origId: pid,
        playerId: pid,
        name: sb?.name || prof?.name || 'Player',
        color: prof?.color || worm?.color || ['#10b981', '#f43f5e', '#38bdf8', '#f59e0b', '#a855f7', '#22d3ee'][idx % 6],
        scoreText: sb?.scoreText ?? '',
        stats: clonedStats,
      };
    });

    setSlots(nextSlots);
    setActiveSlotKey(nextSlots[0]?.slotKey || '');

    if (match.mode === 'x01') {
      const initLegs = initEditableLegs(match, nextSlots);
      setLegs(initLegs);
      setRounds([]);
      if (initLegs.length > 0) {
        setActiveLegIdx(0);
        setActiveRoundIdx(0);
      }
    } else if (match.mode === 'golf') {
      setLegs([]);
      setRounds([]);
      setActiveRoundIdx(0);
    } else {
      setLegs([]);
      const initRds = initEditableRounds(match, nextSlots);
      setRounds(initRds);
      setActiveRoundIdx(0);
    }
  }, [match, players]);

  // Keep body scroll locked while fullscreen editor is open
  useEffect(() => {
    if (!match) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [match]);

  // Scroll active round pill into view
  useEffect(() => {
    const strip = pillStripRef.current;
    if (!strip) return;
    const active = strip.querySelector('[data-active-round="true"]') as HTMLElement | null;
    if (active) {
      active.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [activeRoundIdx, activeLegIdx, activeView]);

  const playerOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color: string }>();
    players.forEach((p) => map.set(p.id, { id: p.id, name: p.name, color: p.color }));
    slots.forEach((s) => {
      if (!map.has(s.origId)) map.set(s.origId, { id: s.origId, name: s.name, color: s.color });
      if (!map.has(s.playerId)) map.set(s.playerId, { id: s.playerId, name: s.name, color: s.color });
    });
    return Array.from(map.values());
  }, [players, slots]);

  const duplicatePlayerIds = useMemo(() => {
    const seen = new Set<string>();
    const dupes = new Set<string>();
    slots.forEach((s) => {
      if (seen.has(s.playerId)) dupes.add(s.playerId);
      seen.add(s.playerId);
    });
    return dupes;
  }, [slots]);

  // Derived live calculations per mode
  const golfComputed = useMemo(
    () => (match?.mode === 'golf' && slots.length > 0 ? computeGolfFromSlots(slots) : null),
    [match?.mode, slots]
  );

  const x01Computed = useMemo(
    () => (match?.mode === 'x01' && slots.length > 0 && legs.length > 0 ? computeX01FromLegs(match, slots, legs) : null),
    [match, slots, legs]
  );

  const cricketComputed = useMemo(
    () =>
      match?.mode === 'cricket' && slots.length > 0 && rounds.length > 0
        ? computeCricketFromRounds(slots, rounds)
        : null,
    [match?.mode, slots, rounds]
  );

  const extraComputed = useMemo(
    () =>
      match &&
      match.mode !== 'x01' &&
      match.mode !== 'cricket' &&
      match.mode !== 'golf' &&
      match.mode !== 'killer' &&
      slots.length > 0 &&
      rounds.length > 0
        ? computeExtraFromRounds(match, slots, rounds)
        : null,
    [match, slots, rounds]
  );

  const killerAutoWinnerSlotKey = useMemo(() => {
    if (match?.mode !== 'killer' || slots.length === 0) return '';
    const sorted = [...slots].sort((a, b) => {
      const la = typeof a.stats.livesLeft === 'number' ? a.stats.livesLeft : 0;
      const lb = typeof b.stats.livesLeft === 'number' ? b.stats.livesLeft : 0;
      if (lb !== la) return lb - la;
      return (b.stats.kills || 0) - (a.stats.kills || 0);
    });
    return sorted[0]?.slotKey || '';
  }, [match?.mode, slots]);

  const originalWinnerSlotKey = useMemo(() => {
    if (!match) return '';
    return (slots.find((s) => s.origId === match.winnerId) || slots[0])?.slotKey || '';
  }, [match, slots]);

  const autoWinnerSlotKey = useMemo(() => {
    if (!match) return '';
    if (match.mode === 'golf' && golfComputed) return golfComputed.autoWinnerSlotKey;
    if (match.mode === 'x01' && x01Computed && roundsEdited) return x01Computed.autoWinnerSlotKey;
    if (match.mode === 'cricket' && cricketComputed && roundsEdited) return cricketComputed.autoWinnerSlotKey;
    if (match.mode === 'killer' && killerDirectEdited) return killerAutoWinnerSlotKey;
    if (extraComputed && roundsEdited) return extraComputed.autoWinnerSlotKey;
    return originalWinnerSlotKey;
  }, [
    match,
    golfComputed,
    x01Computed,
    cricketComputed,
    extraComputed,
    killerAutoWinnerSlotKey,
    killerDirectEdited,
    roundsEdited,
    originalWinnerSlotKey,
  ]);

  const effectiveWinnerSlotKey = winnerOverrideSlotKey || autoWinnerSlotKey || slots[0]?.slotKey || '';

  // Active round list info
  const activeGolfMaxHoles = useMemo(() => {
    if (match?.mode !== 'golf') return 18;
    return slots.reduce((mx, s) => Math.max(mx, Array.isArray(s.stats.holes) ? s.stats.holes.length : 18), 18);
  }, [match?.mode, slots]);

  const activeLeg = match?.mode === 'x01' ? legs[activeLegIdx] || null : null;
  const currentRoundCount =
    match?.mode === 'golf'
      ? activeGolfMaxHoles
      : match?.mode === 'x01'
        ? activeLeg?.rounds.length || 0
        : rounds.length;

  const safeRoundIdx = Math.max(0, Math.min(Math.max(0, currentRoundCount - 1), activeRoundIdx));

  const extraRoundLabels = useMemo(
    () => (match && match.mode !== 'x01' && match.mode !== 'cricket' && match.mode !== 'golf' && match.mode !== 'killer'
      ? getExtraRoundLabels(match, currentRoundCount)
      : []),
    [match, currentRoundCount]
  );

  const activeSlot = slots.find((s) => s.slotKey === activeSlotKey) || slots[0] || null;

  if (!match) return null;

  const updateSlot = (slotKey: string, updater: (prev: EditablePlayerSlot) => EditablePlayerSlot) => {
    setSlots((prev) => prev.map((s) => (s.slotKey === slotKey ? updater(s) : s)));
  };

  const handleAssignPlayer = (slotKey: string, newId: string) => {
    const picked = playerOptions.find((p) => p.id === newId);
    if (!picked) return;
    updateSlot(slotKey, (s) => ({
      ...s,
      playerId: picked.id,
      name: picked.name,
      color: picked.color,
    }));
  };

  const handleManualStatChange = (
    slotKey: string,
    key: string,
    nullable: boolean | undefined,
    allowNegative: boolean | undefined,
    max: number | undefined,
    raw: string
  ) => {
    const nextVal = nullable && raw.trim() === '' ? null : parseIntOrFallback(raw, allowNegative, max);
    setManualStatOverrides((prev) => ({
      ...prev,
      [slotKey]: { ...(prev[slotKey] || {}), [key]: nextVal },
    }));
    updateSlot(slotKey, (s) => ({
      ...s,
      stats: { ...s.stats, [key]: nextVal },
    }));
    if (match.mode === 'killer' && (key === 'livesLeft' || key === 'kills')) {
      setKillerDirectEdited(true);
    }
  };

  const getEffectiveStatValue = (slot: EditablePlayerSlot, key: string) => {
    const override = manualStatOverrides[slot.slotKey];
    if (override && key in override) return override[key];
    if (match.mode === 'golf' && golfComputed) return golfComputed.perSlotStats[slot.slotKey]?.[key];
    if (match.mode === 'x01' && x01Computed && roundsEdited) return x01Computed.perSlotStats[slot.slotKey]?.[key];
    if (match.mode === 'cricket' && cricketComputed && roundsEdited) return cricketComputed.perSlotStats[slot.slotKey]?.[key];
    if (extraComputed && roundsEdited) return extraComputed.perSlotStats[slot.slotKey]?.[key];
    return slot.stats[key];
  };

  // ---------- GOLF HANDLERS ----------
  const handleGolfStroke = (strokes: number | null) => {
    if (!activeSlot) return;
    setRoundsEdited(true);
    updateSlot(activeSlot.slotKey, (s) => {
      const nextHoles = Array.isArray(s.stats.holes) ? [...s.stats.holes] : Array(18).fill(null);
      while (nextHoles.length <= safeRoundIdx) nextHoles.push(null);
      nextHoles[safeRoundIdx] = strokes;
      return { ...s, stats: { ...s.stats, holes: nextHoles } };
    });
  };

  const handleAddGolfHole = () => {
    if (activeGolfMaxHoles >= 20) return;
    const nextIdx = activeGolfMaxHoles;
    setSlots((prev) =>
      prev.map((s) => {
        const nextHoles = Array.isArray(s.stats.holes) ? [...s.stats.holes] : Array(18).fill(null);
        while (nextHoles.length < nextIdx + 1) nextHoles.push(null);
        return { ...s, stats: { ...s.stats, holes: nextHoles } };
      })
    );
    setActiveRoundIdx(nextIdx);
    setRoundsEdited(true);
  };

  // ---------- TURN MUTATION HELPERS (X01 / CRICKET / KILLER / EXTRA) ----------
  const getCurrentTurn = (slotKey: string): EditableRoundTurn => {
    if (match.mode === 'x01') {
      return activeLeg?.rounds[safeRoundIdx]?.[slotKey] || { darts: [], total: 0 };
    }
    return rounds[safeRoundIdx]?.[slotKey] || { darts: [], total: 0 };
  };

  const setTurnForActive = (
    slotKey: string,
    updater: (prev: EditableRoundTurn) => EditableRoundTurn
  ) => {
    setRoundsEdited(true);
    if (match.mode === 'x01') {
      setLegs((prev) =>
        prev.map((leg, lIdx) => {
          if (lIdx !== activeLegIdx) return leg;
          const nextRounds = [...leg.rounds];
          if (!nextRounds[safeRoundIdx]) nextRounds[safeRoundIdx] = {};
          const prevTurn = nextRounds[safeRoundIdx][slotKey] || { darts: [], total: 0 };
          nextRounds[safeRoundIdx] = {
            ...nextRounds[safeRoundIdx],
            [slotKey]: updater(prevTurn),
          };
          return { ...leg, rounds: nextRounds };
        })
      );
      return;
    }
    setRounds((prev) => {
      const next = [...prev];
      if (!next[safeRoundIdx]) next[safeRoundIdx] = {};
      const prevTurn = next[safeRoundIdx][slotKey] || { darts: [], total: 0 };
      next[safeRoundIdx] = {
        ...next[safeRoundIdx],
        [slotKey]: updater(prevTurn),
      };
      return next;
    });
  };

  const handleAddRound = () => {
    setRoundsEdited(true);
    const blankRound: Record<string, EditableRoundTurn> = {};
    slots.forEach((s) => {
      blankRound[s.slotKey] = { darts: [], total: 0 };
    });

    if (match.mode === 'x01') {
      if (legs.length === 0) {
        setLegs([
          {
            id: `leg_0_${Date.now()}`,
            legNumber: 1,
            setNumber: 1,
            winnerSlotKey: slots[0]?.slotKey || '',
            rounds: [blankRound],
          },
        ]);
        setActiveLegIdx(0);
        setActiveRoundIdx(0);
      } else {
        const nextLen = (legs[activeLegIdx]?.rounds.length || 0);
        setLegs((prev) =>
          prev.map((leg, lIdx) =>
            lIdx === activeLegIdx ? { ...leg, rounds: [...leg.rounds, blankRound] } : leg
          )
        );
        setActiveRoundIdx(nextLen);
      }
      return;
    }

    const nextLen = rounds.length;
    setRounds((prev) => [...prev, blankRound]);
    setActiveRoundIdx(nextLen);
  };

  const handleDeleteRound = () => {
    setRoundsEdited(true);
    if (match.mode === 'x01') {
      if (!activeLeg || activeLeg.rounds.length <= 1) return;
      setLegs((prev) =>
        prev.map((leg, lIdx) => {
          if (lIdx !== activeLegIdx) return leg;
          return { ...leg, rounds: leg.rounds.filter((_, rIdx) => rIdx !== safeRoundIdx) };
        })
      );
      setActiveRoundIdx((i) => Math.max(0, i - 1));
      return;
    }
    if (rounds.length <= 1) return;
    setRounds((prev) => prev.filter((_, rIdx) => rIdx !== safeRoundIdx));
    setActiveRoundIdx((i) => Math.max(0, i - 1));
  };

  const handleAddLeg = () => {
    setRoundsEdited(true);
    const blankRound: Record<string, EditableRoundTurn> = {};
    slots.forEach((s) => {
      blankRound[s.slotKey] = { darts: [], total: 0 };
    });
    const nextIdx = legs.length;
    setLegs((prev) => [
      ...prev,
      {
        id: `leg_${nextIdx}_${Date.now()}`,
        legNumber: nextIdx + 1,
        setNumber: 1,
        winnerSlotKey: slots[0]?.slotKey || '',
        rounds: [blankRound],
      },
    ]);
    setActiveLegIdx(nextIdx);
    setActiveRoundIdx(0);
  };

  const handleDeleteLeg = () => {
    if (legs.length <= 1) return;
    setRoundsEdited(true);
    setLegs((prev) =>
      prev
        .filter((_, idx) => idx !== activeLegIdx)
        .map((l, idx) => ({ ...l, legNumber: idx + 1 }))
    );
    setActiveLegIdx((idx) => Math.max(0, idx - 1));
    setActiveRoundIdx(0);
  };

  const handleDartPress = (baseNum: number, forcedMult?: 1 | 2 | 3) => {
    if (!activeSlot) return;
    const effectiveMult: 1 | 2 | 3 = baseNum === 0 ? 1 : forcedMult ?? mult;
    if (baseNum === 25 && effectiveMult === 3) return;
    const label = formatDartLabel(baseNum, effectiveMult);
    setMult(1);

    setTurnForActive(activeSlot.slotKey, (prev) => {
      const baseDarts = prev.manualTotal && prev.darts.length === 0 ? [] : [...prev.darts];
      if (baseDarts.length >= 3) return prev;
      const nextDarts = [...baseDarts, label];
      const nextSum = nextDarts.reduce((sum, dl) => sum + parseDartLabel(dl).points, 0);
      return {
        ...prev,
        darts: nextDarts,
        total: nextSum,
        manualTotal: false,
        isHalf: false,
      };
    });
  };

  const handleDartBackspace = () => {
    if (!activeSlot) return;
    setTurnForActive(activeSlot.slotKey, (prev) => {
      const nextDarts = prev.darts.slice(0, -1);
      const nextSum = nextDarts.reduce((sum, dl) => sum + parseDartLabel(dl).points, 0);
      return {
        ...prev,
        darts: nextDarts,
        total: nextSum,
        manualTotal: false,
      };
    });
  };

  const handleDartClear = () => {
    if (!activeSlot) return;
    setTurnForActive(activeSlot.slotKey, (prev) => ({
      ...prev,
      darts: [],
      total: 0,
      isBust: false,
      isCheckout: false,
      isHalf: false,
      manualTotal: false,
    }));
  };

  // ---------- CRICKET DIRECT CELL ADJUST (for old matches without turnHistory) ----------
  const handleCricketDirectMarkTap = (slotKey: string, target: number) => {
    setCricketDirectMarksEdited(true);
    updateSlot(slotKey, (s) => {
      const nextMarks = { ...(s.stats.marks || { 20: 0, 19: 0, 18: 0, 17: 0, 16: 0, 15: 0, 25: 0 }) };
      const cur = nextMarks[target] || 0;
      nextMarks[target] = cur >= 5 ? 0 : cur + 1;
      const closed = CRICKET_TARGETS.filter((t) => (nextMarks[t] || 0) >= 3).length;
      const totalMarks = CRICKET_TARGETS.reduce((sum, t) => sum + (nextMarks[t] || 0), 0);
      return {
        ...s,
        stats: {
          ...s.stats,
          marks: nextMarks,
          targetsClosed: closed,
          totalMarks,
        },
      };
    });
  };

  const handleDatePickerChange = (iso: string) => {
    setDateIso(iso);
    const formatted = formatDateFromInput(iso);
    if (formatted) setDateLabel(formatted);
  };

  // ---------- SAVE HANDLER ----------
  const handleSave = () => {
    const cleanTitle = title.trim().slice(0, 80);
    if (!cleanTitle) {
      setErrorMsg('Match title is required.');
      setActiveView('info');
      return;
    }
    const cleanDate = dateLabel.trim().slice(0, 60);
    if (!cleanDate) {
      setErrorMsg('Match date is required.');
      setActiveView('info');
      return;
    }
    if (slots.length === 0) {
      setErrorMsg('At least one player is required.');
      return;
    }
    if (duplicatePlayerIds.size > 0) {
      setErrorMsg('Each player slot must be assigned to a different player.');
      setActiveView('info');
      return;
    }

    const winnerSlot = slots.find((s) => s.slotKey === effectiveWinnerSlotKey) || slots[0];
    const cleanSummary = summary.trim().slice(0, 200);

    let nextTimestamp = match.timestamp;
    if (dateIso) {
      const [y, m, d] = dateIso.split('-').map((v) => parseInt(v, 10));
      if (y && m && d) {
        const orig = new Date(match.timestamp || Date.now());
        const dt = new Date(
          y,
          m - 1,
          d,
          Number.isNaN(orig.getHours()) ? 12 : orig.getHours(),
          Number.isNaN(orig.getMinutes()) ? 0 : orig.getMinutes(),
          0
        );
        if (!Number.isNaN(dt.getTime())) nextTimestamp = dt.getTime();
      }
    }

    // Build per-player stats, scoreboard, worm, turn/leg history
    const nextPerPlayerStats: Record<string, any> = {};
    let nextScoreboard = slots.map((s) => ({
      playerId: s.playerId.trim().slice(0, 80),
      name: (s.name.trim() || 'Player').slice(0, 60),
      scoreText: s.scoreText.trim().slice(0, 80),
    }));
    let nextWorm: ScoreWormSeriesItem[] | undefined = Array.isArray(match.scoreWormSeries)
      ? match.scoreWormSeries.map((item) => {
          const matched = item.id ? slots.find((s) => s.origId === item.id) : undefined;
          return matched
            ? { ...item, id: matched.playerId, name: matched.name, color: matched.color }
            : item;
        })
      : undefined;
    let nextTurnHistory = match.turnHistory;
    let nextLegHistory = match.legHistory;

    slots.forEach((s) => {
      let baseStats: Record<string, any> = { ...s.stats };
      if (match.mode === 'golf' && golfComputed) {
        baseStats = { ...golfComputed.perSlotStats[s.slotKey] };
      } else if (match.mode === 'x01' && x01Computed && roundsEdited) {
        baseStats = { ...x01Computed.perSlotStats[s.slotKey] };
      } else if (match.mode === 'cricket' && cricketComputed && roundsEdited) {
        baseStats = { ...cricketComputed.perSlotStats[s.slotKey] };
      } else if (extraComputed && roundsEdited) {
        baseStats = { ...extraComputed.perSlotStats[s.slotKey] };
      }

      const overrides = manualStatOverrides[s.slotKey];
      if (overrides) {
        Object.entries(overrides).forEach(([k, v]) => {
          baseStats[k] = v;
        });
      }

      const isWinner = s.slotKey === winnerSlot.slotKey;
      nextPerPlayerStats[s.playerId] = {
        ...baseStats,
        played: typeof baseStats.played === 'number' ? baseStats.played : 1,
        won: isWinner ? 1 : 0,
      };
    });

    if (match.mode === 'golf' && golfComputed) {
      nextScoreboard = golfComputed.scoreboard.map((r) => ({
        playerId: r.playerId.slice(0, 80),
        name: r.name.slice(0, 60),
        scoreText: r.scoreText.slice(0, 80),
      }));
      nextWorm = golfComputed.scoreWormSeries;
    } else if (match.mode === 'x01' && x01Computed && (roundsEdited || slots.some((s) => s.origId !== s.playerId))) {
      if (roundsEdited) {
        nextScoreboard = x01Computed.scoreboard;
        nextWorm = x01Computed.scoreWormSeries;
      }
      nextLegHistory = x01Computed.legHistory;
    } else if (match.mode === 'cricket') {
      if (cricketComputed && (roundsEdited || slots.some((s) => s.origId !== s.playerId))) {
        if (roundsEdited) nextScoreboard = cricketComputed.scoreboard;
        nextTurnHistory = cricketComputed.turnHistory;
      } else if (cricketDirectMarksEdited) {
        nextScoreboard = [...slots]
          .sort((a, b) => (nextPerPlayerStats[b.playerId]?.pointsScored || 0) - (nextPerPlayerStats[a.playerId]?.pointsScored || 0))
          .map((s) => ({
            playerId: s.playerId,
            name: s.name,
            scoreText: `${nextPerPlayerStats[s.playerId]?.pointsScored || 0} pts`,
          }));
      }
    } else if (match.mode === 'killer') {
      if (killerDirectEdited) {
        nextScoreboard = [...slots]
          .sort((a, b) => {
            const la = nextPerPlayerStats[a.playerId]?.livesLeft || 0;
            const lb = nextPerPlayerStats[b.playerId]?.livesLeft || 0;
            if (lb !== la) return lb - la;
            return (nextPerPlayerStats[b.playerId]?.kills || 0) - (nextPerPlayerStats[a.playerId]?.kills || 0);
          })
          .map((s) => {
            const lives = nextPerPlayerStats[s.playerId]?.livesLeft || 0;
            const kills = nextPerPlayerStats[s.playerId]?.kills || 0;
            return {
              playerId: s.playerId,
              name: s.name,
              scoreText: lives > 0 ? `${lives} ${lives === 1 ? 'life' : 'lives'} · ${kills} kills` : `Out · ${kills} kills`,
            };
          });
      }
      if (rounds.length > 0 && (roundsEdited || slots.some((s) => s.origId !== s.playerId))) {
        nextTurnHistory = rounds.flatMap((rd, rIdx) =>
          slots
            .filter((s) => rd[s.slotKey])
            .map((s) => {
              const t = rd[s.slotKey];
              return {
                playerId: s.playerId,
                playerName: s.name,
                playerColor: s.color,
                darts: t.darts.slice(0, 3),
                total: t.total,
                note: t.note || `Rd ${rIdx + 1}`,
              };
            })
        );
      }
    } else if (extraComputed && (roundsEdited || slots.some((s) => s.origId !== s.playerId))) {
      if (roundsEdited) {
        nextScoreboard = extraComputed.scoreboard;
        nextWorm = extraComputed.scoreWormSeries;
      }
      nextTurnHistory = extraComputed.turnHistory;
    }

    // Re-key heatmaps if players were reassigned
    let nextHeatmaps: Record<string, HitMap> | undefined;
    if (match.playerHeatmaps && typeof match.playerHeatmaps === 'object') {
      const hms: Record<string, HitMap> = {};
      slots.forEach((s) => {
        const hm = match.playerHeatmaps?.[s.origId];
        if (hm) hms[s.playerId] = hm;
      });
      if (Object.keys(hms).length > 0) nextHeatmaps = hms;
    }

    const updated: MatchHistoryItem = {
      ...match,
      title: cleanTitle,
      date: cleanDate,
      timestamp: nextTimestamp,
      summary: cleanSummary,
      hasCpu,
      hasHandicap,
      winnerId: winnerSlot.playerId.trim().slice(0, 80),
      winnerName: (winnerSlot.name.trim() || 'Winner').slice(0, 60),
      participantIds: slots.map((s) => s.playerId.trim().slice(0, 80)),
      scoreboard: nextScoreboard.slice(0, 16),
      perPlayerStats: nextPerPlayerStats,
      ...(nextHeatmaps ? { playerHeatmaps: nextHeatmaps } : { playerHeatmaps: undefined }),
      ...(nextWorm && nextWorm.length > 0 ? { scoreWormSeries: nextWorm.slice(0, 16) } : { scoreWormSeries: undefined }),
      ...(Array.isArray(nextTurnHistory) && nextTurnHistory.length > 0
        ? { turnHistory: nextTurnHistory.slice(-160) }
        : {}),
      ...(Array.isArray(nextLegHistory) && nextLegHistory.length > 0
        ? { legHistory: nextLegHistory.slice(-30) }
        : {}),
    };

    onSave(match, updated);
    onClose();
  };

  // ---------- HEADER SUBTITLE ----------
  const roundBadgeLabel = (() => {
    if (match.mode === 'golf') return `HOLE ${safeRoundIdx + 1}/${currentRoundCount}`;
    if (match.mode === 'x01') {
      if (currentRoundCount === 0) return 'NO ROUNDS';
      return legs.length > 1
        ? `L${activeLegIdx + 1} · RD ${safeRoundIdx + 1}/${currentRoundCount}`
        : `RD ${safeRoundIdx + 1}/${currentRoundCount}`;
    }
    if (currentRoundCount === 0) return 'TOTALS';
    const lbl = extraRoundLabels[safeRoundIdx];
    return lbl ? `${lbl} (${safeRoundIdx + 1}/${currentRoundCount})` : `RD ${safeRoundIdx + 1}/${currentRoundCount}`;
  })();

  const activeTurn = activeSlot ? getCurrentTurn(activeSlot.slotKey) : { darts: [], total: 0 };
  const hasRounds = currentRoundCount > 0;
  const activeCricketMarks =
    match.mode === 'cricket'
      ? cricketComputed?.marksByRound[safeRoundIdx] || null
      : null;

  const isGolf = match.mode === 'golf';
  const isX01 = match.mode === 'x01';
  const isCricket = match.mode === 'cricket';
  const isKiller = match.mode === 'killer';
  const isExtra = !isGolf && !isX01 && !isCricket && !isKiller;

  const statFields = MODE_STAT_FIELDS[match.mode] || [];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Edit ${match.title}`}
      className="fixed inset-0 z-[70] bg-[#09090b] flex flex-col overflow-hidden pt-[max(env(safe-area-inset-top),0.5rem)] pb-[max(env(safe-area-inset-bottom),0.5rem)]"
    >
      {/* Top Broadcast Header */}
      <header className="shrink-0 px-3 sm:px-4 pb-2 flex items-center justify-between gap-2 border-b border-white/[0.08]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-1 h-7 rounded-full accent-bg shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-black uppercase tracking-tight text-white truncate leading-none">
              {title || match.title}
            </h2>
            <div className="text-[10px] font-bold uppercase tracking-wider accent-text mt-0.5 truncate flex items-center gap-1.5">
              <span>Edit Match · {roundBadgeLabel}</span>
              {hasHandicap && <HandicapBadge compact />}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveView((v) => (v === 'board' ? 'info' : 'board'))}
            className={`h-9 px-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              activeView === 'info'
                ? 'accent-soft accent-text border-[var(--accent-border)]'
                : 'surface-key text-zinc-200 border-white/[0.1]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{activeView === 'info' ? 'Scoring' : 'Info & Players'}</span>
            <span className="sm:hidden">{activeView === 'info' ? 'Board' : 'Info'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel editing"
            className="w-9 h-9 rounded-xl surface-key text-zinc-300 hover:text-white inline-flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="h-9 px-3 rounded-xl accent-btn text-xs font-bold inline-flex items-center gap-1.5 shadow-md"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
        </div>
      </header>

      {/* ================================================================= */}
      {/* INFO / PLAYERS / TOTALS VIEW                                      */}
      {/* ================================================================= */}
      {activeView === 'info' ? (
        <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-3 max-w-2xl w-full mx-auto space-y-4">
          {errorMsg && (
            <div className="rounded-xl bg-rose-950/55 border border-rose-500/45 px-3 py-2 text-xs font-semibold text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Match Metadata */}
          <section className="surface-card rounded-2xl p-3.5 space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Match Details
            </h3>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={80}
                className="w-full rounded-xl surface-inset px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-1 focus:ring-emerald-400/60"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">
                  Display Date
                </label>
                <input
                  type="text"
                  value={dateLabel}
                  onChange={(e) => setDateLabel(e.target.value)}
                  maxLength={60}
                  className="w-full rounded-xl surface-inset px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-1 focus:ring-emerald-400/60"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">
                  Calendar Date
                </label>
                <input
                  type="date"
                  value={dateIso}
                  onChange={(e) => handleDatePickerChange(e.target.value)}
                  className="w-full rounded-xl surface-inset px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-1 focus:ring-emerald-400/60 [color-scheme:dark]"
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Summary / Notes
                </label>
                <span className="text-[10px] font-mono-stat text-zinc-500">{summary.length}/200</span>
              </div>
              <input
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                maxLength={200}
                placeholder="Optional match note"
                className="w-full rounded-xl surface-inset px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-emerald-400/60"
              />
            </div>
            <label className="flex items-center justify-between gap-3 rounded-xl surface-inset px-3 py-2.5 cursor-pointer select-none">
              <span className="text-xs font-semibold text-zinc-200">Includes CPU / Bot player</span>
              <input
                type="checkbox"
                checked={hasCpu}
                onChange={(e) => setHasCpu(e.target.checked)}
                className="w-4 h-4 accent-emerald-400 rounded"
              />
            </label>
            <label className="flex items-center justify-between gap-3 rounded-xl bg-amber-950/25 border border-amber-400/25 px-3 py-2.5 cursor-pointer select-none">
              <div>
                <div className="text-xs font-semibold text-amber-200">Handicapped match</div>
                <div className="text-[10px] text-amber-200/70">Excluded from records, badges &amp; stats</div>
              </div>
              <input
                type="checkbox"
                checked={hasHandicap}
                onChange={(e) => setHasHandicap(e.target.checked)}
                className="w-4 h-4 accent-amber-400 rounded shrink-0"
              />
            </label>
          </section>

          {/* Players, Winner & Final Totals */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Players, Winner &amp; Final Totals
              </h3>
              {winnerOverrideSlotKey && (
                <button
                  type="button"
                  onClick={() => setWinnerOverrideSlotKey(null)}
                  className="text-[11px] font-bold accent-text hover:underline"
                >
                  Use Auto Winner
                </button>
              )}
            </div>

            {slots.map((slot) => {
              const isWinner = slot.slotKey === effectiveWinnerSlotKey;
              const isDupe = duplicatePlayerIds.has(slot.playerId);
              return (
                <div
                  key={slot.slotKey}
                  className={`rounded-2xl border p-3 space-y-3 ${
                    isDupe
                      ? 'bg-rose-950/25 border-rose-500/50'
                      : isWinner
                        ? 'bg-amber-950/18 border-amber-400/40'
                        : 'surface-card border-white/[0.08]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setWinnerOverrideSlotKey(slot.slotKey)}
                      aria-label={`Set ${slot.name} as winner`}
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                        isWinner
                          ? 'bg-amber-400/20 border-amber-400/60 text-amber-300'
                          : 'surface-inset border-white/[0.08] text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      <Trophy className="w-4 h-4" />
                    </button>
                    <select
                      value={slot.playerId}
                      onChange={(e) => handleAssignPlayer(slot.slotKey, e.target.value)}
                      className="flex-1 min-w-0 rounded-xl surface-inset px-2.5 py-2 text-xs font-bold text-white focus:outline-none focus:ring-1 focus:ring-emerald-400/60"
                    >
                      {playerOptions.map((opt) => (
                        <option key={opt.id} value={opt.id} className="bg-zinc-900 text-white">
                          {opt.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={slot.scoreText}
                      onChange={(e) => updateSlot(slot.slotKey, (s) => ({ ...s, scoreText: e.target.value }))}
                      maxLength={80}
                      placeholder="Score label"
                      className="w-28 sm:w-36 rounded-xl surface-inset px-2.5 py-2 text-xs font-mono-stat font-semibold text-white focus:outline-none focus:ring-1 focus:ring-emerald-400/60"
                    />
                  </div>

                  {statFields.length > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-2 border-t border-white/[0.06]">
                      {statFields.map((def) => {
                        const rawVal = getEffectiveStatValue(slot, def.key);
                        const strVal = rawVal === null || rawVal === undefined ? '' : String(rawVal);
                        return (
                          <div key={def.key}>
                            <label className="block text-[9px] font-bold uppercase tracking-wide text-zinc-500 mb-0.5 truncate">
                              {def.label}
                            </label>
                            <input
                              type="number"
                              value={strVal}
                              onChange={(e) =>
                                handleManualStatChange(
                                  slot.slotKey,
                                  def.key,
                                  def.nullable,
                                  def.allowNegative,
                                  def.max,
                                  e.target.value
                                )
                              }
                              className="w-full rounded-lg surface-inset px-2 py-1.5 text-xs font-mono-stat text-white focus:outline-none focus:ring-1 focus:ring-emerald-400/60"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </div>
      ) : (
        /* ================================================================= */
        /* FULLSCREEN SCORING-SCREEN EDITOR                                  */
        /* ================================================================= */
        <div className="flex-1 min-h-0 flex flex-col max-w-3xl w-full mx-auto px-2 sm:px-3 pt-2 gap-2">
          {/* X01 Leg Switcher Bar */}
          {isX01 && legs.length > 0 && (
            <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {legs.map((leg, lIdx) => {
                const isActive = lIdx === activeLegIdx;
                return (
                  <button
                    key={leg.id}
                    type="button"
                    onClick={() => {
                      setActiveLegIdx(lIdx);
                      setActiveRoundIdx(0);
                    }}
                    className={`shrink-0 h-8 px-3 rounded-lg text-[11px] font-bold border transition-colors ${
                      isActive
                        ? 'bg-amber-400/20 border-amber-400/55 text-amber-200'
                        : 'surface-card border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Leg {lIdx + 1}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={handleAddLeg}
                className="shrink-0 h-8 px-2.5 rounded-lg surface-inset border border-white/[0.1] text-zinc-300 hover:text-white text-[11px] font-bold inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                Leg
              </button>
              {legs.length > 1 && (
                <button
                  type="button"
                  onClick={handleDeleteLeg}
                  aria-label="Delete active leg"
                  className="shrink-0 h-8 w-8 rounded-lg bg-rose-950/50 border border-rose-500/35 text-rose-300 inline-flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Round / Hole Stepper Strip */}
          <div className="shrink-0 flex items-center gap-1.5">
            <button
              type="button"
              disabled={!hasRounds || safeRoundIdx <= 0}
              onClick={() => setActiveRoundIdx((i) => Math.max(0, i - 1))}
              aria-label="Previous round"
              className="w-9 h-9 rounded-xl surface-key text-white disabled:opacity-30 inline-flex items-center justify-center shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div
              ref={pillStripRef}
              className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5"
            >
              {hasRounds ? (
                Array.from({ length: currentRoundCount }, (_, rIdx) => {
                  const isActive = rIdx === safeRoundIdx;
                  const lbl = isGolf
                    ? `H${rIdx + 1}`
                    : isExtra && extraRoundLabels[rIdx]
                      ? extraRoundLabels[rIdx]
                      : `R${rIdx + 1}`;
                  return (
                    <button
                      key={rIdx}
                      type="button"
                      data-active-round={isActive ? 'true' : undefined}
                      onClick={() => setActiveRoundIdx(rIdx)}
                      className={`shrink-0 min-w-[40px] h-9 px-2.5 rounded-xl font-mono-stat text-xs font-black border transition-colors ${
                        isActive
                          ? 'accent-btn border-transparent shadow-md'
                          : 'surface-card border-white/[0.08] text-zinc-300 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })
              ) : (
                <div className="text-xs text-zinc-400 px-2 truncate">
                  No round log saved yet — tap <span className="text-white font-bold">+</span> to add rounds or edit final totals in{' '}
                  <button type="button" onClick={() => setActiveView('info')} className="accent-text font-bold underline">
                    Info
                  </button>
                </div>
              )}
            </div>

            {(!isGolf || activeGolfMaxHoles < 20) && (
              <button
                type="button"
                onClick={isGolf ? handleAddGolfHole : handleAddRound}
                aria-label={isGolf ? 'Add playoff hole' : 'Add round'}
                className="w-9 h-9 rounded-xl surface-inset border border-white/[0.12] text-emerald-300 hover:text-white inline-flex items-center justify-center shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            )}

            {!isGolf && hasRounds && currentRoundCount > 1 && (
              <button
                type="button"
                onClick={handleDeleteRound}
                aria-label="Delete selected round"
                className="w-9 h-9 rounded-xl bg-rose-950/50 border border-rose-500/35 text-rose-300 inline-flex items-center justify-center shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              disabled={!hasRounds || safeRoundIdx >= currentRoundCount - 1}
              onClick={() => setActiveRoundIdx((i) => Math.min(currentRoundCount - 1, i + 1))}
              aria-label="Next round"
              className="w-9 h-9 rounded-xl surface-key text-white disabled:opacity-30 inline-flex items-center justify-center shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* ============================================================= */}
          {/* BOARD AREA — STYLED LIKE MATCHVIEW                            */}
          {/* ============================================================= */}
          <section className="flex-1 min-h-0 surface-card rounded-2xl overflow-hidden flex flex-col">
            {/* GOLF BOARD */}
            {isGolf && golfComputed && (
              <>
                <div className="shrink-0 px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#10131c]">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                      Hole
                    </span>
                    <span className="font-display text-3xl font-black text-white leading-none tabular-nums">
                      #{safeRoundIdx + 1}/{activeGolfMaxHoles}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setGolfScorecardOpen((v) => !v)}
                      className="px-2.5 py-1 rounded-lg surface-key text-[11px] font-bold text-zinc-200"
                    >
                      {golfScorecardOpen ? 'Hide Card' : 'Scorecard'}
                    </button>
                    <div className="text-right leading-tight">
                      <div className="text-xs font-bold accent-text">Par 3</div>
                      <div className="text-[10px] text-zinc-400">
                        Aim {safeRoundIdx < 18 ? safeRoundIdx + 1 : 'Playoff'}
                      </div>
                    </div>
                  </div>
                </div>

                {golfScorecardOpen ? (
                  <div className="flex-1 min-h-0 overflow-auto p-2">
                    <div className="space-y-1.5 min-w-[540px]">
                      {slots.map((s) => (
                        <div key={s.slotKey} className="grid grid-cols-[96px_repeat(9,minmax(0,1fr))] gap-1 items-center">
                          <div className="text-xs font-bold text-white truncate pr-1 flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                            <span className="truncate">{s.name}</span>
                          </div>
                          {Array.from({ length: 9 }, (_, idx) => {
                            const val = s.stats.holes?.[idx] ?? null;
                            const sel = s.slotKey === activeSlot?.slotKey && idx === safeRoundIdx;
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => {
                                  setActiveSlotKey(s.slotKey);
                                  setActiveRoundIdx(idx);
                                  setGolfScorecardOpen(false);
                                }}
                                className={`rounded-lg py-1 text-center font-mono-stat border ${
                                  sel
                                    ? 'accent-soft border-[var(--accent-border)]'
                                    : 'bg-white/[0.03] border-white/[0.06] hover:bg-white/[0.08]'
                                }`}
                              >
                                <div className="text-[8px] text-zinc-500 leading-none">{idx + 1}</div>
                                <div
                                  className={`text-xs font-black mt-0.5 ${
                                    val === 1
                                      ? 'text-amber-400'
                                      : val === 2
                                        ? 'accent-text'
                                        : val === 3
                                          ? 'text-white'
                                          : typeof val === 'number' && val >= 5
                                            ? 'text-rose-400'
                                            : 'text-zinc-600'
                                  }`}
                                >
                                  {val ?? '-'}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ))}
                      <div className="h-px bg-white/[0.08] my-1" />
                      {slots.map((s) => (
                        <div key={`${s.slotKey}_b9`} className="grid grid-cols-[96px_repeat(9,minmax(0,1fr))] gap-1 items-center">
                          <div className="text-[10px] font-semibold text-zinc-500 truncate pr-1">
                            Back 9
                          </div>
                          {Array.from({ length: 9 }, (_, i) => {
                            const idx = 9 + i;
                            const val = s.stats.holes?.[idx] ?? null;
                            const sel = s.slotKey === activeSlot?.slotKey && idx === safeRoundIdx;
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => {
                                  setActiveSlotKey(s.slotKey);
                                  setActiveRoundIdx(idx);
                                  setGolfScorecardOpen(false);
                                }}
                                className={`rounded-lg py-1 text-center font-mono-stat border ${
                                  sel
                                    ? 'accent-soft border-[var(--accent-border)]'
                                    : 'bg-white/[0.03] border-white/[0.06] hover:bg-white/[0.08]'
                                }`}
                              >
                                <div className="text-[8px] text-zinc-500 leading-none">{idx + 1}</div>
                                <div
                                  className={`text-xs font-black mt-0.5 ${
                                    val === 1
                                      ? 'text-amber-400'
                                      : val === 2
                                        ? 'accent-text'
                                        : val === 3
                                          ? 'text-white'
                                          : typeof val === 'number' && val >= 5
                                            ? 'text-rose-400'
                                            : 'text-zinc-600'
                                  }`}
                                >
                                  {val ?? '-'}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.06]">
                    {slots.map((s) => {
                      const isSel = s.slotKey === activeSlot?.slotKey;
                      const isW = s.slotKey === effectiveWinnerSlotKey;
                      const holeVal = s.stats.holes?.[safeRoundIdx] ?? null;
                      const running = golfComputed.runningByHole[safeRoundIdx]?.[s.slotKey] ?? 0;
                      const playedThru = (s.stats.holes || [])
                        .slice(0, safeRoundIdx + 1)
                        .filter((v: any) => typeof v === 'number').length;
                      const relThru = running - playedThru * 3;
                      const finalTot = golfComputed.finalStrokes[s.slotKey] ?? 0;
                      const relFinal = golfComputed.perSlotStats[s.slotKey]?.relToPar ?? 0;
                      return (
                        <button
                          key={s.slotKey}
                          type="button"
                          onClick={() => setActiveSlotKey(s.slotKey)}
                          className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                            isSel
                              ? 'accent-soft shadow-[inset_4px_0_0_var(--accent)]'
                              : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                              <span className="text-base font-black text-white truncate">{s.name}</span>
                              {isW && <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                            </div>
                            <div className="flex items-center gap-3 text-[11px] text-zinc-400 tabular-nums">
                              <span>
                                Hole {safeRoundIdx + 1}:{' '}
                                <strong
                                  className={
                                    holeVal === 1
                                      ? 'text-amber-400'
                                      : holeVal === 2
                                        ? 'accent-text'
                                        : holeVal === 3
                                          ? 'text-white'
                                          : typeof holeVal === 'number' && holeVal >= 5
                                            ? 'text-rose-400'
                                            : 'text-zinc-500'
                                  }
                                >
                                  {holeVal ?? '-'}
                                </strong>
                              </span>
                              <span>
                                Final <strong className="text-zinc-200">{finalTot} ({formatGolfRel(relFinal)})</strong>
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <div className="font-display text-3xl font-black text-white leading-none">
                              {running}
                            </div>
                            <div className={`text-xs font-bold mt-0.5 ${relThru < 0 ? 'accent-text' : relThru > 0 ? 'text-rose-400' : 'text-zinc-400'}`}>
                              {formatGolfRel(relThru)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* X01 BOARD */}
            {isX01 && (
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.06]">
                {slots.map((s) => {
                  const isSel = s.slotKey === activeSlot?.slotKey;
                  const isW = s.slotKey === effectiveWinnerSlotKey;
                  const turn = activeLeg?.rounds[safeRoundIdx]?.[s.slotKey];
                  const runningRem =
                    x01Computed?.runningRemainingByLeg[activeLegIdx]?.[safeRoundIdx]?.[s.slotKey] ??
                    getPlayerStartScore(match, s);
                  const ps = x01Computed?.perSlotStats[s.slotKey] || s.stats;
                  const avg =
                    ps.dartsThrown > 0
                      ? ((ps.totalPointsScored / ps.dartsThrown) * 3).toFixed(1)
                      : '0.0';
                  return (
                    <button
                      key={s.slotKey}
                      type="button"
                      onClick={() => setActiveSlotKey(s.slotKey)}
                      className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                        isSel
                          ? 'accent-soft shadow-[inset_4px_0_0_var(--accent)]'
                          : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: s.color }} />
                          <span className="text-base sm:text-lg font-black text-white truncate">{s.name}</span>
                          {isW && <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400 tabular-nums">
                          <span>Avg <strong className="text-zinc-100">{avg}</strong></span>
                          {turn ? (
                            <span className={turn.isBust ? 'text-rose-400 font-bold' : turn.isCheckout ? 'text-amber-300 font-bold' : 'text-zinc-300'}>
                              {turn.darts.length > 0 ? turn.darts.join(' · ') : `Score ${turn.total}`}
                              {turn.isBust ? ' (BUST)' : turn.isCheckout ? ' (OUT)' : ` = ${turn.total}`}
                            </span>
                          ) : (
                            <span className="text-zinc-600">No turn</span>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0 pl-3 border-l border-white/[0.08] tabular-nums">
                        <div className="font-display text-3xl sm:text-4xl font-black text-white leading-none">
                          {runningRem}
                        </div>
                        <div className="text-[10px] font-bold text-zinc-500 mt-0.5">
                          {turn ? `−${turn.isBust ? 0 : turn.total}` : 'left'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* CRICKET BOARD */}
            {isCricket && (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="shrink-0 grid border-b border-white/[0.08] bg-[#10131c]" style={{ gridTemplateColumns: `48px repeat(${slots.length}, minmax(0, 1fr))` }}>
                  <div className="py-2 text-center text-[10px] font-bold uppercase text-zinc-500">#</div>
                  {slots.map((s) => {
                    const isSel = s.slotKey === activeSlot?.slotKey;
                    const isW = s.slotKey === effectiveWinnerSlotKey;
                    return (
                      <button
                        key={s.slotKey}
                        type="button"
                        onClick={() => setActiveSlotKey(s.slotKey)}
                        className={`py-2 px-1 text-center truncate transition-colors ${
                          isSel ? 'accent-soft shadow-[inset_0_3px_0_var(--accent)]' : 'hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="inline-flex items-center gap-1 max-w-full">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                          <span className="text-xs font-black text-white truncate">{s.name}</span>
                          {isW && <Trophy className="w-3 h-3 text-amber-400 shrink-0" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.05]">
                  {CRICKET_TARGETS.map((t) => (
                    <div
                      key={t}
                      className="grid items-center min-h-[36px]"
                      style={{ gridTemplateColumns: `48px repeat(${slots.length}, minmax(0, 1fr))` }}
                    >
                      <div className="text-center font-mono-stat text-xs font-black text-zinc-300">
                        {t === 25 ? 'B' : t}
                      </div>
                      {slots.map((s) => {
                        const isSel = s.slotKey === activeSlot?.slotKey;
                        const markCount = hasRounds && activeCricketMarks
                          ? activeCricketMarks[s.slotKey]?.[t] || 0
                          : s.stats.marks?.[t] || 0;
                        return (
                          <button
                            key={s.slotKey}
                            type="button"
                            onClick={() => {
                              setActiveSlotKey(s.slotKey);
                              if (!hasRounds) handleCricketDirectMarkTap(s.slotKey, t);
                            }}
                            className={`h-full py-1.5 flex items-center justify-center ${
                              isSel ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02]'
                            }`}
                          >
                            <CricketMarkSvg count={markCount} />
                          </button>
                        );
                      })}
                    </div>
                  ))}
                  {/* Points Row */}
                  <div
                    className="grid items-center bg-[#10131c]/80 border-t border-white/[0.08] py-2"
                    style={{ gridTemplateColumns: `48px repeat(${slots.length}, minmax(0, 1fr))` }}
                  >
                    <div className="text-center text-[10px] font-bold uppercase text-zinc-500">PTS</div>
                    {slots.map((s) => {
                      const pts = hasRounds && cricketComputed
                        ? cricketComputed.pointsByRound[safeRoundIdx]?.[s.slotKey] ?? 0
                        : s.stats.pointsScored || 0;
                      return (
                        <div key={s.slotKey} className="text-center flex items-center justify-center gap-1">
                          {!hasRounds && (
                            <button
                              type="button"
                              onClick={() => {
                                setCricketDirectMarksEdited(true);
                                updateSlot(s.slotKey, (prev) => ({
                                  ...prev,
                                  stats: { ...prev.stats, pointsScored: Math.max(0, (prev.stats.pointsScored || 0) - 5) },
                                }));
                              }}
                              className="w-6 h-6 rounded-md surface-key text-xs font-bold text-zinc-300"
                            >
                              -
                            </button>
                          )}
                          <span className="font-display text-xl font-black text-white tabular-nums min-w-[36px]">
                            {pts}
                          </span>
                          {!hasRounds && (
                            <button
                              type="button"
                              onClick={() => {
                                setCricketDirectMarksEdited(true);
                                updateSlot(s.slotKey, (prev) => ({
                                  ...prev,
                                  stats: { ...prev.stats, pointsScored: (prev.stats.pointsScored || 0) + 5 },
                                }));
                              }}
                              className="w-6 h-6 rounded-md surface-key text-xs font-bold text-zinc-300"
                            >
                              +
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* KILLER BOARD */}
            {isKiller && (
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.06]">
                {slots.map((s) => {
                  const isSel = s.slotKey === activeSlot?.slotKey;
                  const isW = s.slotKey === effectiveWinnerSlotKey;
                  const lives = typeof s.stats.livesLeft === 'number' ? s.stats.livesLeft : 0;
                  const isDead = lives <= 0;
                  const isKillerFlag = Boolean(s.stats.wasKiller);
                  const targetNum = s.stats.targetNum || 1;
                  return (
                    <div
                      key={s.slotKey}
                      onClick={() => setActiveSlotKey(s.slotKey)}
                      className={`px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-purple-950/35 shadow-[inset_4px_0_0_#c084fc]'
                          : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                          <span className={`text-base font-black truncate ${isDead ? 'text-zinc-500 line-through' : 'text-white'}`}>
                            {s.name}
                          </span>
                          {isW && <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                          {isKillerFlag && !isDead && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase text-purple-300">
                              <Skull className="w-3 h-3" /> Killer
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                          <label className="inline-flex items-center gap-1">
                            #
                            <input
                              type="number"
                              min={1}
                              max={20}
                              value={targetNum}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => {
                                setKillerDirectEdited(true);
                                updateSlot(s.slotKey, (prev) => ({
                                  ...prev,
                                  stats: { ...prev.stats, targetNum: parseIntOrFallback(e.target.value, false, 20) || 1 },
                                }));
                              }}
                              className="w-10 rounded-md surface-inset px-1.5 py-0.5 text-center font-mono-stat font-bold text-white"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setKillerDirectEdited(true);
                              updateSlot(s.slotKey, (prev) => ({
                                ...prev,
                                stats: { ...prev.stats, wasKiller: !prev.stats.wasKiller },
                              }));
                            }}
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                              isKillerFlag
                                ? 'bg-purple-500/25 border-purple-400/50 text-purple-200'
                                : 'surface-inset border-white/[0.1] text-zinc-400'
                            }`}
                          >
                            {isKillerFlag ? 'Killer ON' : 'Not Killer'}
                          </button>
                          <span className="tabular-nums">
                            K:{s.stats.kills || 0} · E:{s.stats.eliminations || 0}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => {
                            setKillerDirectEdited(true);
                            updateSlot(s.slotKey, (prev) => ({
                              ...prev,
                              stats: { ...prev.stats, livesLeft: Math.max(0, (prev.stats.livesLeft || 0) - 1) },
                            }));
                          }}
                          className="w-8 h-8 rounded-lg surface-key text-white font-bold text-sm"
                        >
                          −
                        </button>
                        <div className="min-w-[46px] flex items-center justify-center gap-1 font-display text-2xl font-black text-white tabular-nums">
                          <Heart className={`w-4 h-4 ${isDead ? 'text-zinc-600' : 'text-rose-400 fill-rose-400'}`} />
                          {lives}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setKillerDirectEdited(true);
                            updateSlot(s.slotKey, (prev) => ({
                              ...prev,
                              stats: { ...prev.stats, livesLeft: Math.min(20, (prev.stats.livesLeft || 0) + 1) },
                            }));
                          }}
                          className="w-8 h-8 rounded-lg surface-key text-white font-bold text-sm"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* EXTRA MODES BOARD (Shanghai / Bermuda / Bob's 27 / Clock / Scram) */}
            {isExtra && (
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.06]">
                {slots.map((s) => {
                  const isSel = s.slotKey === activeSlot?.slotKey;
                  const isW = s.slotKey === effectiveWinnerSlotKey;
                  const turn = hasRounds ? rounds[safeRoundIdx]?.[s.slotKey] : undefined;
                  const running =
                    hasRounds && extraComputed
                      ? extraComputed.runningByRound[safeRoundIdx]?.[s.slotKey] ?? 0
                      : s.stats.score || 0;
                  const finalPts =
                    hasRounds && extraComputed
                      ? extraComputed.finalScores[s.slotKey] ?? 0
                      : s.stats.score || 0;
                  return (
                    <button
                      key={s.slotKey}
                      type="button"
                      onClick={() => setActiveSlotKey(s.slotKey)}
                      className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                        isSel
                          ? 'accent-soft shadow-[inset_4px_0_0_var(--accent)]'
                          : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                          <span className="text-base font-black text-white truncate">{s.name}</span>
                          {isW && <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400 tabular-nums">
                          {hasRounds && turn ? (
                            <span className={turn.isHalf ? 'text-rose-400 font-bold' : 'text-zinc-200 font-semibold'}>
                              {turn.isHalf
                                ? 'HALVED'
                                : turn.darts.length > 0
                                  ? `${turn.darts.join(' · ')} (${turn.total >= 0 ? '+' : ''}${turn.total})`
                                  : `Rd ${turn.total >= 0 ? '+' : ''}${turn.total}`}
                            </span>
                          ) : (
                            <span className="text-zinc-500">Final match score</span>
                          )}
                          <span>Final <strong className="text-zinc-200">{finalPts}</strong></span>
                        </div>
                      </div>
                      <div className="text-right shrink-0 pl-3 border-l border-white/[0.08] tabular-nums">
                        <div className="font-display text-3xl font-black text-white leading-none">
                          {running}
                        </div>
                        <div className="text-[10px] font-bold text-zinc-500 mt-0.5">pts</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* ============================================================= */}
          {/* BOTTOM INTERACTIVE SCORING KEYPAD DOCK                        */}
          {/* ============================================================= */}
          {isGolf && activeSlot && (
            <div className="shrink-0 space-y-1.5">
              <div className="surface-card rounded-xl px-3 py-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                    style={{ backgroundColor: activeSlot.color }}
                  >
                    {getInitials(activeSlot.name)}
                  </div>
                  <span className="text-xs font-bold text-white truncate">
                    {activeSlot.name} · Hole {safeRoundIdx + 1}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleGolfStroke(null)}
                  className="px-2.5 h-7 rounded-lg surface-key text-[11px] font-bold text-zinc-300"
                >
                  Clear
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleGolfStroke(1)}
                  className="p-2.5 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 text-zinc-950 text-left flex items-center justify-between active:scale-[0.97] transition-transform"
                >
                  <div>
                    <div className="text-[10px] font-bold uppercase opacity-80">Double</div>
                    <div className="font-display text-2xl font-black leading-none">1 (-2)</div>
                  </div>
                  <span className="text-[11px] font-bold opacity-80">Ace</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleGolfStroke(2)}
                  className="p-2.5 rounded-2xl accent-btn text-left flex items-center justify-between active:scale-[0.97] transition-transform"
                >
                  <div>
                    <div className="text-[10px] font-bold uppercase opacity-85">Triple</div>
                    <div className="font-display text-2xl font-black leading-none">2 (-1)</div>
                  </div>
                  <span className="text-[11px] font-bold opacity-85">Birdie</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleGolfStroke(3)}
                  className="surface-key p-2.5 rounded-2xl text-white text-left flex items-center justify-between active:scale-[0.97] transition-transform"
                >
                  <div>
                    <div className="text-[10px] font-bold uppercase text-zinc-400">Single</div>
                    <div className="font-display text-2xl font-black leading-none">3 (E)</div>
                  </div>
                  <span className="text-[11px] text-zinc-400">Par</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleGolfStroke(5)}
                  className="p-2.5 rounded-2xl bg-rose-950/85 border border-rose-700/65 text-rose-100 text-left flex items-center justify-between active:scale-[0.97] transition-transform"
                >
                  <div>
                    <div className="text-[10px] font-bold uppercase text-rose-300">Miss</div>
                    <div className="font-display text-2xl font-black leading-none">5 (+2)</div>
                  </div>
                  <span className="text-[11px] text-rose-300">Dbl Bogey</span>
                </button>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[4, 6, 7, 8, 9].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleGolfStroke(st)}
                    className="h-9 rounded-xl surface-inset border border-white/[0.08] font-mono-stat text-xs font-bold text-zinc-200 hover:text-white active:scale-95 transition-transform"
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* DART / TURN KEYPAD FOR X01, CRICKET, KILLER, EXTRA */}
          {!isGolf && hasRounds && activeSlot && (
            <div className="shrink-0 space-y-1.5">
              {/* Active Turn Slot Strip */}
              <div className="surface-card rounded-xl px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: activeSlot.color }} />
                  <span className="text-xs font-bold text-white truncate max-w-[90px]">{activeSlot.name}</span>
                  <div className="flex gap-1">
                    {[0, 1, 2].map((i) => {
                      const val = activeTurn.darts[i];
                      return (
                        <div
                          key={i}
                          className={`w-10 h-7 rounded-lg border flex items-center justify-center font-mono-stat text-[11px] font-bold ${
                            val
                              ? 'accent-soft accent-text border-[var(--accent-border)]'
                              : 'bg-[#090a0e]/85 border-white/[0.08] text-zinc-600'
                          }`}
                        >
                          {val || '·'}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {isX01 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setX01QuickScoreOpen((v) => !v)}
                        className={`h-7 px-2 rounded-lg border text-[10px] font-bold ${
                          x01QuickScoreOpen
                            ? 'accent-soft accent-text border-[var(--accent-border)]'
                            : 'surface-inset border-white/[0.1] text-zinc-300'
                        }`}
                      >
                        {activeTurn.total} pts
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTurnForActive(activeSlot.slotKey, (prev) => ({
                            ...prev,
                            isBust: !prev.isBust,
                            isCheckout: false,
                          }))
                        }
                        className={`h-7 px-2 rounded-lg border text-[10px] font-bold ${
                          activeTurn.isBust
                            ? 'bg-rose-500/25 border-rose-400/55 text-rose-200'
                            : 'surface-inset border-white/[0.1] text-zinc-400'
                        }`}
                      >
                        Bust
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTurnForActive(activeSlot.slotKey, (prev) => ({
                            ...prev,
                            isCheckout: !prev.isCheckout,
                            isBust: false,
                          }))
                        }
                        className={`h-7 px-2 rounded-lg border text-[10px] font-bold ${
                          activeTurn.isCheckout
                            ? 'bg-amber-400/25 border-amber-400/55 text-amber-200'
                            : 'surface-inset border-white/[0.1] text-zinc-400'
                        }`}
                      >
                        CO
                      </button>
                    </>
                  )}
                  {isExtra && (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        value={activeTurn.total}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          setTurnForActive(activeSlot.slotKey, (prev) => ({
                            ...prev,
                            darts: [],
                            total: Number.isFinite(val) ? val : 0,
                            manualTotal: true,
                            isHalf: false,
                          }));
                        }}
                        aria-label="Round score delta"
                        className="w-16 h-7 rounded-lg surface-inset px-1.5 text-center font-mono-stat text-xs font-bold text-white"
                      />
                      {match.mode === 'bermuda' && (
                        <button
                          type="button"
                          onClick={() =>
                            setTurnForActive(activeSlot.slotKey, (prev) => ({
                              ...prev,
                              isHalf: !prev.isHalf,
                              darts: [],
                              manualTotal: true,
                            }))
                          }
                          className={`h-7 px-2 rounded-lg border text-[10px] font-bold ${
                            activeTurn.isHalf
                              ? 'bg-rose-500/25 border-rose-400/55 text-rose-200'
                              : 'surface-inset border-white/[0.1] text-zinc-400'
                          }`}
                        >
                          Half
                        </button>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleDartBackspace}
                    aria-label="Remove last dart"
                    className="w-7 h-7 rounded-lg surface-key text-amber-300 inline-flex items-center justify-center"
                  >
                    <Delete className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDartClear}
                    className="h-7 px-2 rounded-lg surface-inset border border-white/[0.1] text-[10px] font-bold text-zinc-400 hover:text-white"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {isX01 && x01QuickScoreOpen ? (
                <div className="surface-card rounded-xl p-2.5 flex items-center gap-2">
                  <label className="text-xs font-bold text-zinc-300 shrink-0">Turn Score (0–180):</label>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={activeTurn.total}
                    onChange={(e) => {
                      const val = parseIntOrFallback(e.target.value, false, 180);
                      setTurnForActive(activeSlot.slotKey, (prev) => ({
                        ...prev,
                        darts: [],
                        total: val,
                        manualTotal: true,
                        isBust: false,
                      }));
                    }}
                    className="flex-1 h-10 rounded-xl surface-inset px-3 font-mono-stat text-base font-black text-white focus:outline-none focus:ring-1 focus:ring-emerald-400/60"
                  />
                  <button
                    type="button"
                    onClick={() => setX01QuickScoreOpen(false)}
                    className="h-10 px-3 rounded-xl accent-btn text-xs font-bold"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <>
                  {/* Multiplier Row */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMult(1)}
                      className={`h-9 rounded-xl font-bold text-xs border transition-colors ${
                        mult === 1
                          ? 'bg-zinc-100 text-zinc-950 border-white shadow-sm'
                          : 'surface-key text-zinc-300'
                      }`}
                    >
                      Single
                    </button>
                    <button
                      type="button"
                      onClick={() => setMult(2)}
                      className={`h-9 rounded-xl font-bold text-xs border transition-colors ${
                        mult === 2 ? 'accent-btn border-transparent' : 'surface-key accent-text'
                      }`}
                    >
                      Double
                    </button>
                    <button
                      type="button"
                      onClick={() => setMult(3)}
                      className={`h-9 rounded-xl font-bold text-xs border transition-colors ${
                        mult === 3
                          ? 'bg-gradient-to-b from-rose-400 to-rose-600 text-white border-rose-300'
                          : 'surface-key text-rose-400'
                      }`}
                    >
                      Triple
                    </button>
                  </div>

                  {/* Numbers Grid */}
                  {isCricket ? (
                    <div className="grid grid-cols-4 gap-1.5">
                      {[20, 19, 18, 17, 16, 15].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => handleDartPress(n)}
                          className="h-11 rounded-xl surface-key font-display text-xl font-black text-white active:scale-95 transition-transform"
                        >
                          {n}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => handleDartPress(25, 1)}
                        className="h-11 rounded-xl surface-key font-bold text-xs accent-text active:scale-95 transition-transform"
                      >
                        25
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDartPress(25, 2)}
                        className="h-11 rounded-xl bg-amber-400/90 text-zinc-950 font-black text-xs active:scale-95 transition-transform"
                      >
                        BULL
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDartPress(0, 1)}
                        className="col-span-4 h-9 rounded-xl bg-rose-950/75 border border-rose-700/50 text-rose-200 font-bold text-xs active:scale-95 transition-transform"
                      >
                        MISS
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-5 gap-1">
                        {NUMBERS_1_TO_20.map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => handleDartPress(n)}
                            className="h-10 rounded-xl surface-key font-display text-lg font-black text-white active:scale-95 transition-transform"
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDartPress(25, 1)}
                          className="h-9 rounded-xl surface-key font-bold text-xs accent-text active:scale-95 transition-transform"
                        >
                          25 (Outer)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDartPress(25, 2)}
                          className="h-9 rounded-xl bg-amber-400/90 text-zinc-950 font-black text-xs active:scale-95 transition-transform"
                        >
                          BULL (50)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDartPress(0, 1)}
                          className="h-9 rounded-xl bg-rose-950/75 border border-rose-700/50 text-rose-200 font-bold text-xs active:scale-95 transition-transform"
                        >
                          MISS (0)
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {/* Empty-round prompt for older non-Golf matches without turn history */}
          {!isGolf && !hasRounds && (
            <div className="shrink-0 surface-card rounded-2xl p-3 flex items-center justify-between gap-3">
              <div className="text-xs text-zinc-300 leading-snug">
                {isCricket
                  ? 'Tap any mark cell above to edit marks, or add rounds to use the dart keypad.'
                  : isKiller
                    ? 'Adjust lives, targets, and Killer status above, or add rounds.'
                    : 'No round log saved on this older match. Add rounds or edit totals in Info.'}
              </div>
              <button
                type="button"
                onClick={handleAddRound}
                className="shrink-0 px-3 py-2 rounded-xl accent-btn text-xs font-bold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Rd
              </button>
            </div>
          )}
        </div>
      )}
    </div>,
    document.body
  );
};
