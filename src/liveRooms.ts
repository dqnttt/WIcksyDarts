import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { sanitizeId } from './clubSync';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  GameMode,
  MatchState,
  TvCelebrationPayload,
  TvDartEventPayload,
} from './types';

export interface LiveParticipant {
  deviceId: string;
  deviceName: string;
  playerIds: string[]; // empty [] = Open / All Players
  joinedAtMs: number;
}

export interface LiveMatchEvent {
  id: number;
  kind: 'dart' | 'turn' | 'burst' | 'win' | 'undo' | 'rematch';
  dartImpact?: 'single' | 'double' | 'triple' | 'outerBull' | 'innerBull' | 'miss';
  cheer?: 'small' | 'big' | 'max';
  sfx?: 'max180' | 'win' | 'bust' | 'holeInOne' | 'birdie' | 'par' | 'bogey';
  voiceText?: string;
  voicePriority?: 'normal' | 'high';
  voiceClipKey?: string | null;
  scoreVal?: number;
  burstHeadline?: string;
  burstSub?: string;
  burstTone?: 'gold' | 'accent' | 'danger';
}

export interface LiveWinnerSummary {
  winnerId: string;
  winnerName: string;
  winnerColor: string;
  summaryText: string;
  lastMode: GameMode;
  wasTeamMode?: boolean;
}

export interface LiveMatchRoomDoc {
  roomCode: string;
  hostDeviceId: string;
  hostDeviceName: string;
  status: 'active' | 'finished';
  version: number;
  mode: GameMode;
  title: string;
  matchState: MatchState;
  participants: Record<string, LiveParticipant>;
  lastUpdatedBy: string;
  lastUpdatedByName: string;
  lastEvent?: LiveMatchEvent | null;
  winnerSummary?: LiveWinnerSummary | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TvViewerEntry {
  deviceId: string;
  deviceName: string;
  seenAtMs: number;
}

export interface TvCastRoomDoc {
  roomCode: string;
  hostDeviceId: string;
  label: string;
  matchState?: MatchState | null;
  recentWinner?: { name: string; color: string; summary: string; mode: string } | null;
  celebration?: TvCelebrationPayload | null;
  dartEvent?: TvDartEventPayload | null;
  viewers?: Record<string, TvViewerEntry>;
  updatedAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateShortRoomCode(len = 6): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return out;
}

export function normalizeRoomCode(raw: string): string {
  const cleaned = (raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 40);
  return cleaned;
}

export function getClubTvRoomCode(clubId: string): string {
  const clean = normalizeRoomCode(clubId);
  return clean ? `CLUB_${clean}`.slice(0, 40) : '';
}

function clampStr(val: unknown, fallback: string, minLen: number, maxLen: number): string {
  const s = typeof val === 'string' ? val.trim() : '';
  const sliced = (s.length >= minLen ? s : fallback).slice(0, maxLen);
  return sliced.length >= minLen ? sliced : fallback.slice(0, maxLen);
}

function sanitizeValue<T>(value: T): T {
  if (value === null || value === undefined) return value;
  const t = typeof value;
  if (t === 'number') {
    return (Number.isFinite(value) ? value : 0) as T;
  }
  if (t !== 'object') return value;
  if (Array.isArray(value)) {
    const out: unknown[] = [];
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      if (item !== undefined) out.push(sanitizeValue(item));
    }
    return out as T;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return value;
  const src = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const keys = Object.keys(src);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const v = src[k];
    if (v !== undefined) out[k] = sanitizeValue(v);
  }
  return out as T;
}

export function stripMatchForSync(match: MatchState): MatchState {
  const { undoStack: _ignored, ...rest } = match;
  return sanitizeValue({
    ...rest,
    undoStack: [],
  }) as MatchState;
}

function sanitizeEvent(ev: LiveMatchEvent | null | undefined): LiveMatchEvent | null {
  if (!ev) return null;
  const out: Record<string, unknown> = {
    id: typeof ev.id === 'number' && Number.isFinite(ev.id) ? ev.id : Date.now(),
    kind: ev.kind,
  };
  if (ev.dartImpact) out.dartImpact = ev.dartImpact;
  if (ev.cheer) out.cheer = ev.cheer;
  if (ev.sfx) out.sfx = ev.sfx;
  if (ev.voiceText) out.voiceText = clampStr(ev.voiceText, '', 0, 160);
  if (ev.voicePriority) out.voicePriority = ev.voicePriority;
  if (ev.voiceClipKey !== undefined) out.voiceClipKey = ev.voiceClipKey;
  if (typeof ev.scoreVal === 'number' && Number.isFinite(ev.scoreVal)) out.scoreVal = ev.scoreVal;
  if (ev.burstHeadline) out.burstHeadline = clampStr(ev.burstHeadline, '', 0, 60);
  if (ev.burstSub) out.burstSub = clampStr(ev.burstSub, '', 0, 100);
  if (ev.burstTone) out.burstTone = ev.burstTone;
  return out as unknown as LiveMatchEvent;
}

function sanitizeWinner(w: LiveWinnerSummary | null | undefined): LiveWinnerSummary | null {
  if (!w) return null;
  return {
    winnerId: clampStr(w.winnerId, 'winner', 1, 80),
    winnerName: clampStr(w.winnerName, 'Winner', 1, 60),
    winnerColor: clampStr(w.winnerColor, '#10b981', 4, 24),
    summaryText: clampStr(w.summaryText, 'Match Complete', 1, 160),
    lastMode: w.lastMode,
    wasTeamMode: Boolean(w.wasTeamMode),
  };
}

export function getMatchRoomTitle(match: MatchState): string {
  if (match.mode === 'x01') {
    if (match.camdenClassic) return `Camden Classic ${match.camdenYear || new Date().getFullYear()}`;
    return `${match.startScore} ${match.doubleOut ? 'Double Out' : 'Straight Out'}`;
  }
  const labels: Record<GameMode, string> = {
    x01: 'X01',
    cricket: 'Cricket',
    golf: 'Darts Golf',
    killer: 'Killer',
    clock: 'Around the Clock',
    shanghai: 'Shanghai',
    bobs27: "Bob's 27",
    bermuda: 'Bermuda Triangle',
    scram: 'Scram',
  };
  return labels[match.mode] || 'Wicksy Darts';
}

export async function createLiveMatchRoom(params: {
  match: MatchState;
  deviceId: string;
  deviceName: string;
  claimedPlayerIds?: string[];
}): Promise<LiveMatchRoomDoc> {
  const cleanDeviceId = sanitizeId(params.deviceId, 128);
  const cleanDeviceName = clampStr(params.deviceName, 'Host Phone', 1, 60);

  let code = generateShortRoomCode(6);
  for (let i = 0; i < 5; i++) {
    const existing = await getDoc(doc(db, 'liveMatches', code));
    if (!existing.exists()) break;
    code = generateShortRoomCode(6);
  }

  const participants: Record<string, LiveParticipant> = {
    [cleanDeviceId]: {
      deviceId: cleanDeviceId,
      deviceName: cleanDeviceName,
      playerIds: (params.claimedPlayerIds || []).slice(0, 12),
      joinedAtMs: Date.now(),
    },
  };

  const payload: LiveMatchRoomDoc = {
    roomCode: code,
    hostDeviceId: cleanDeviceId,
    hostDeviceName: cleanDeviceName,
    status: 'active',
    version: 1,
    mode: params.match.mode,
    title: clampStr(getMatchRoomTitle(params.match), 'Wicksy Darts', 1, 80),
    matchState: stripMatchForSync(params.match),
    participants,
    lastUpdatedBy: cleanDeviceId,
    lastUpdatedByName: cleanDeviceName,
    lastEvent: null,
    winnerSummary: null,
  };

  const path = `liveMatches/${code}`;
  try {
    await setDoc(doc(db, 'liveMatches', code), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchLiveMatchRoom(rawCode: string): Promise<LiveMatchRoomDoc | null> {
  const code = normalizeRoomCode(rawCode);
  if (code.length < 4) return null;
  const path = `liveMatches/${code}`;
  try {
    const snap = await getDoc(doc(db, 'liveMatches', code));
    if (!snap.exists()) return null;
    return snap.data() as LiveMatchRoomDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function joinOrClaimLiveRoomSeats(params: {
  roomCode: string;
  currentParticipants: Record<string, LiveParticipant>;
  deviceId: string;
  deviceName: string;
  playerIds: string[];
}): Promise<Record<string, LiveParticipant>> {
  const code = normalizeRoomCode(params.roomCode);
  const cleanDeviceId = sanitizeId(params.deviceId, 128);
  const cleanDeviceName = clampStr(params.deviceName, 'Player Phone', 1, 60);
  const path = `liveMatches/${code}`;

  const merged: Record<string, LiveParticipant> = {};
  const entries = Object.entries(params.currentParticipants || {}).slice(0, 12);
  for (const [k, v] of entries) {
    if (v && typeof v === 'object') merged[k] = sanitizeValue(v);
  }
  merged[cleanDeviceId] = {
    deviceId: cleanDeviceId,
    deviceName: cleanDeviceName,
    playerIds: params.playerIds.slice(0, 12),
    joinedAtMs: merged[cleanDeviceId]?.joinedAtMs || Date.now(),
  };

  // Cap at 12 entries strictly per firestore.rules
  const trimmed: Record<string, LiveParticipant> = {};
  Object.keys(merged)
    .slice(0, 12)
    .forEach((k) => {
      trimmed[k] = merged[k];
    });

  try {
    await updateDoc(doc(db, 'liveMatches', code), {
      participants: trimmed,
      updatedAt: serverTimestamp(),
    });
    return trimmed;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushLiveMatchUpdate(params: {
  roomCode: string;
  version: number;
  match: MatchState;
  status: 'active' | 'finished';
  updatedBy: string;
  updatedByName: string;
  event?: LiveMatchEvent | null;
  winnerSummary?: LiveWinnerSummary | null;
}): Promise<void> {
  const code = normalizeRoomCode(params.roomCode);
  const path = `liveMatches/${code}`;
  const cleanDeviceId = sanitizeId(params.updatedBy, 128);
  const cleanName = clampStr(params.updatedByName, 'Player', 1, 60);

  // Strictly match affectedKeys allowlist in firestore.rules!
  const updateBody: Record<string, unknown> = {
    status: params.status,
    version: Math.max(1, params.version),
    mode: params.match.mode,
    title: clampStr(getMatchRoomTitle(params.match), 'Wicksy Darts', 1, 80),
    matchState: stripMatchForSync(params.match),
    lastUpdatedBy: cleanDeviceId,
    lastUpdatedByName: cleanName,
    lastEvent: sanitizeEvent(params.event),
    winnerSummary: sanitizeWinner(params.winnerSummary),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'liveMatches', code), updateBody);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rematchLiveMatchRoom(params: {
  roomCode: string;
  nextVersion: number;
  match: MatchState;
  hostDeviceId: string;
  hostDeviceName: string;
  event?: LiveMatchEvent | null;
}): Promise<void> {
  const code = normalizeRoomCode(params.roomCode);
  const path = `liveMatches/${code}`;
  const cleanHost = sanitizeId(params.hostDeviceId, 128);
  const cleanName = clampStr(params.hostDeviceName, 'Host', 1, 60);

  try {
    await updateDoc(doc(db, 'liveMatches', code), {
      status: 'active',
      version: Math.max(2, params.nextVersion),
      mode: params.match.mode,
      title: clampStr(getMatchRoomTitle(params.match), 'Wicksy Darts', 1, 80),
      matchState: stripMatchForSync(params.match),
      lastUpdatedBy: cleanHost,
      lastUpdatedByName: cleanName,
      lastEvent: sanitizeEvent(params.event),
      winnerSummary: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeLiveMatchRoom(
  rawCode: string,
  onData: (room: LiveMatchRoomDoc | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const code = normalizeRoomCode(rawCode);
  return onSnapshot(
    doc(db, 'liveMatches', code),
    (snap) => {
      onData(snap.exists() ? (snap.data() as LiveMatchRoomDoc) : null);
    },
    (error) => {
      if (onError) onError(error);
      else console.warn('Live room subscription error', error);
    }
  );
}

// =========================================================================
// IN-APP TV CAST ROOMS (Firestore /tvRooms/{roomCode})
// =========================================================================

const knownExistingTvRooms = new Set<string>();

export async function publishTvCastRoomState(params: {
  roomCode: string;
  hostDeviceId: string;
  label: string;
  match: MatchState | null;
  recentWinner?: { name: string; color: string; summary: string; mode: string } | null;
  celebration?: TvCelebrationPayload | null;
  dartEvent?: TvDartEventPayload | null;
}): Promise<void> {
  const code = normalizeRoomCode(params.roomCode);
  if (code.length < 4) return;
  const path = `tvRooms/${code}`;
  const cleanHost = sanitizeId(params.hostDeviceId, 128);
  const cleanLabel = clampStr(params.label, 'Wicksy Darts', 1, 80);
  const cleanMatch = params.match ? stripMatchForSync(params.match) : null;
  const cleanWinner = params.recentWinner
    ? {
        name: clampStr(params.recentWinner.name, 'Winner', 1, 60),
        color: clampStr(params.recentWinner.color, '#10b981', 4, 24),
        summary: clampStr(params.recentWinner.summary, 'Match won', 0, 140),
        mode: clampStr(params.recentWinner.mode, 'Darts', 1, 40),
      }
    : null;
  const cleanCelebration = params.celebration ? sanitizeValue(params.celebration) : null;
  const cleanDartEvent = params.dartEvent ? sanitizeValue(params.dartEvent) : null;
  const nowMs = Date.now();

  const ref = doc(db, 'tvRooms', code);
  try {
    if (!knownExistingTvRooms.has(code)) {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        knownExistingTvRooms.add(code);
      } else {
        await setDoc(ref, {
          roomCode: code,
          hostDeviceId: cleanHost,
          label: cleanLabel,
          matchState: cleanMatch,
          recentWinner: cleanWinner,
          celebration: cleanCelebration,
          dartEvent: cleanDartEvent,
          viewers: {},
          updatedAtMs: nowMs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownExistingTvRooms.add(code);
        return;
      }
    }

    await updateDoc(ref, {
      hostDeviceId: cleanHost,
      label: cleanLabel,
      matchState: cleanMatch,
      recentWinner: cleanWinner,
      celebration: cleanCelebration,
      dartEvent: cleanDartEvent,
      updatedAtMs: nowMs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    knownExistingTvRooms.delete(code);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function sendTvViewerHeartbeat(params: {
  roomCode: string;
  deviceId: string;
  deviceName: string;
  currentViewers?: Record<string, TvViewerEntry>;
}): Promise<void> {
  const code = normalizeRoomCode(params.roomCode);
  if (code.length < 4) return;
  const path = `tvRooms/${code}`;
  const cleanId = sanitizeId(params.deviceId, 80);
  const cleanName = clampStr(params.deviceName, 'TV Screen', 1, 40);
  const now = Date.now();
  const ref = doc(db, 'tvRooms', code);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        roomCode: code,
        hostDeviceId: cleanId,
        label: 'Wicksy Darts TV',
        matchState: null,
        recentWinner: null,
        celebration: null,
        dartEvent: null,
        viewers: {
          [cleanId]: { deviceId: cleanId, deviceName: cleanName, seenAtMs: now },
        },
        updatedAtMs: now,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownExistingTvRooms.add(code);
      return;
    }
    knownExistingTvRooms.add(code);
    const existingViewers = (snap.data()?.viewers || params.currentViewers || {}) as Record<
      string,
      TvViewerEntry
    >;
    const pruned: Record<string, TvViewerEntry> = {};
    Object.entries(existingViewers)
      .filter(([, v]) => v && typeof v.seenAtMs === 'number' && now - v.seenAtMs < 90_000)
      .slice(0, 15)
      .forEach(([k, v]) => {
        pruned[k] = v;
      });
    pruned[cleanId] = { deviceId: cleanId, deviceName: cleanName, seenAtMs: now };

    await updateDoc(ref, {
      viewers: pruned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeTvCastRoom(
  rawCode: string,
  onData: (room: TvCastRoomDoc | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const code = normalizeRoomCode(rawCode);
  return onSnapshot(
    doc(db, 'tvRooms', code),
    (snap) => {
      onData(snap.exists() ? (snap.data() as TvCastRoomDoc) : null);
    },
    (error) => {
      if (onError) onError(error);
      else console.warn('TV room subscription error', error);
    }
  );
}

export function countActiveTvViewers(
  viewers?: Record<string, TvViewerEntry> | null
): number {
  if (!viewers) return 0;
  const now = Date.now();
  return Object.values(viewers).filter(
    (v) => v && typeof v.seenAtMs === 'number' && now - v.seenAtMs < 65_000
  ).length;
}
