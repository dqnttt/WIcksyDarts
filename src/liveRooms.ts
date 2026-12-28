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
  MatchState,
  TvCelebrationPayload,
  TvDartEventPayload,
} from './types';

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
