import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { isActivePracticeKind, type PracticeSessionRecord } from './practice';
import { createEmptyStats } from './storage';
import type { MatchHistoryItem, PlayerProfile, PreferredDouble } from './types';

export interface ClubInfo {
  id: string;
  name: string;
  ownerUid: string;
  playerOrder?: string[];
}

export interface ClubMemberInfo {
  uid: string;
  displayName: string;
  role: 'owner' | 'member';
}

export interface ClubPlayerDoc {
  id: string;
  name: string;
  color: string;
  preferredDouble: PreferredDouble;
  createdByUid: string;
  deletedAt?: number | null;
  deletedByUid?: string | null;
}

const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;
const DEVICE_ID_KEY = 'wicksy_club_device_id';
const DEVICE_NAME_KEY = 'wicksy_club_device_name';
const ACTIVE_CLUB_KEY = 'wicksy_active_club_id';

export function sanitizeId(raw: string, maxLen = 80): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, maxLen);
  return cleaned.length > 0 && SAFE_ID_RE.test(cleaned) ? cleaned : `id_${Date.now()}`;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'dev_server';
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length >= 6 && SAFE_ID_RE.test(existing)) {
      return existing.slice(0, 80);
    }
    const created = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

export function saveDeviceId(deviceId: string): string {
  const clean = sanitizeId(deviceId, 80);
  if (typeof window === 'undefined') return clean;
  try {
    window.localStorage.setItem(DEVICE_ID_KEY, clean);
  } catch {
    // ignore storage errors
  }
  return clean;
}

export function getSavedDeviceName(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(DEVICE_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function saveDeviceName(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEVICE_NAME_KEY, name.trim().slice(0, 40));
  } catch {
    // ignore storage errors
  }
}

export function getSavedClubId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(ACTIVE_CLUB_KEY) || '';
    const norm = normalizeClubCodeInput(raw);
    return norm.length >= 4 ? norm : '';
  } catch {
    return '';
  }
}

export function saveActiveClubId(clubId: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (clubId) {
      window.localStorage.setItem(ACTIVE_CLUB_KEY, clubId);
    } else {
      window.localStorage.removeItem(ACTIVE_CLUB_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function normalizeClubCodeInput(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.includes('club=')) {
    try {
      const parsed = new URL(trimmed);
      const param = parsed.searchParams.get('club');
      if (param) {
        return param.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
      }
    } catch {
      const m = trimmed.match(/club=([A-Za-z0-9_-]+)/);
      if (m?.[1]) return m[1].toUpperCase().slice(0, 32);
    }
  }
  return trimmed.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
}

export function generateClubCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function clampString(val: unknown, fallback: string, minLen: number, maxLen: number): string {
  const str = typeof val === 'string' ? val.trim() : '';
  const sliced = (str.length >= minLen ? str : fallback).slice(0, maxLen);
  return sliced.length >= minLen ? sliced : fallback.slice(0, maxLen);
}

function safeDeviceLabel(deviceName: string): string {
  return clampString(deviceName, 'My Phone', 1, 60);
}

function buildClubPlayerPayload(player: PlayerProfile, deviceId: string, isCreate: boolean) {
  const base = {
    id: sanitizeId(player.id, 80),
    name: clampString(player.name, 'Player', 1, 40),
    color: clampString(player.color, '#10b981', 4, 20),
    preferredDouble: clampString(player.preferredDouble ?? 'any', 'any', 2, 10),
    updatedAt: serverTimestamp(),
  };
  if (!isCreate) return base;
  return {
    ...base,
    createdByUid: sanitizeId(deviceId, 128),
    createdAt: serverTimestamp(),
  };
}

function sanitizeForFirestore<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as T;
  }
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = sanitizeForFirestore(v);
    }
    return out as T;
  }
  return value;
}

function buildClubMatchEditableFields(item: MatchHistoryItem): Record<string, unknown> {
  const participantIds = (Array.isArray(item.participantIds) ? item.participantIds : [])
    .slice(0, 16)
    .map((pid) => clampString(pid, 'unknown', 1, 80));
  if (participantIds.length === 0) participantIds.push(clampString(item.winnerId, 'unknown', 1, 80));

  const scoreboard = (Array.isArray(item.scoreboard) ? item.scoreboard : [])
    .slice(0, 16)
    .map((row) => ({
      playerId: clampString(row?.playerId, 'unknown', 1, 80),
      name: clampString(row?.name, 'Player', 1, 60),
      scoreText: clampString(row?.scoreText, '-', 0, 80),
    }));
  if (scoreboard.length === 0) {
    scoreboard.push({
      playerId: participantIds[0],
      name: clampString(item.winnerName, 'Winner', 1, 60),
      scoreText: '-',
    });
  }

  const rawPerPlayer = item.perPlayerStats && typeof item.perPlayerStats === 'object' ? item.perPlayerStats : {};
  const perPlayerStats: Record<string, unknown> = {};
  Object.keys(rawPerPlayer)
    .slice(0, 16)
    .forEach((k) => {
      if (rawPerPlayer[k] !== undefined) {
        perPlayerStats[k] = sanitizeForFirestore(rawPerPlayer[k]);
      }
    });

  const fields: Record<string, unknown> = {
    timestamp: typeof item.timestamp === 'number' && Number.isFinite(item.timestamp) ? item.timestamp : Date.now(),
    variant: clampString(item.variant, item.mode, 1, 30),
    subMode: typeof item.subMode === 'number' && Number.isFinite(item.subMode) ? item.subMode : null,
    title: clampString(item.title, item.mode.toUpperCase(), 1, 80),
    winnerId: clampString(item.winnerId, participantIds[0], 1, 80),
    winnerName: clampString(item.winnerName, 'Winner', 1, 60),
    participantIds,
    scoreboard,
    perPlayerStats,
    summary: clampString(item.summary, '', 0, 200),
    date: clampString(item.date, new Date().toLocaleDateString(), 1, 60),
    hasCpu: Boolean(item.hasCpu),
    hasHandicap: Boolean(item.hasHandicap),
  };

  if (typeof item.editedAt === 'number' && Number.isFinite(item.editedAt)) {
    fields.editedAt = item.editedAt;
  }
  if (typeof item.editCount === 'number' && Number.isFinite(item.editCount)) {
    fields.editCount = Math.max(1, Math.round(item.editCount));
  }
  if (typeof item.editedByUid === 'string' && item.editedByUid.trim()) {
    fields.editedByUid = sanitizeId(item.editedByUid, 128);
  }

  if (item.playerHeatmaps && typeof item.playerHeatmaps === 'object') {
    const hms: Record<string, unknown> = {};
    Object.keys(item.playerHeatmaps)
      .slice(0, 16)
      .forEach((k) => {
        if (item.playerHeatmaps?.[k]) hms[k] = sanitizeForFirestore(item.playerHeatmaps[k]);
      });
    fields.playerHeatmaps = hms;
  }

  if (Array.isArray(item.scoreWormSeries) && item.scoreWormSeries.length > 0) {
    fields.scoreWormSeries = sanitizeForFirestore(item.scoreWormSeries.slice(0, 16));
  }

  const cleanTurnEntry = (t: any) => {
    const out: Record<string, unknown> = {
      playerId: clampString(t?.playerId, 'unknown', 1, 80),
      playerName: clampString(t?.playerName, 'Player', 1, 60),
      playerColor: clampString(t?.playerColor, '#10b981', 4, 20),
      darts: (Array.isArray(t?.darts) ? t.darts : [])
        .slice(0, 3)
        .map((d: unknown) => clampString(d, 'MISS', 1, 16)),
      total: typeof t?.total === 'number' && Number.isFinite(t.total) ? t.total : 0,
    };
    if (typeof t?.remaining === 'number' && Number.isFinite(t.remaining)) out.remaining = t.remaining;
    if (typeof t?.isBust === 'boolean') out.isBust = t.isBust;
    if (typeof t?.isCheckout === 'boolean') out.isCheckout = t.isCheckout;
    if (typeof t?.note === 'string' && t.note.trim()) out.note = t.note.trim().slice(0, 40);
    return out;
  };

  if (Array.isArray(item.turnHistory) && item.turnHistory.length > 0) {
    fields.turnHistory = item.turnHistory.slice(-160).map(cleanTurnEntry);
  }

  if (Array.isArray(item.legHistory) && item.legHistory.length > 0) {
    fields.legHistory = item.legHistory.slice(-30).map((leg: any) => ({
      legNumber: typeof leg?.legNumber === 'number' && Number.isFinite(leg.legNumber) ? leg.legNumber : 1,
      setNumber: typeof leg?.setNumber === 'number' && Number.isFinite(leg.setNumber) ? leg.setNumber : 1,
      winnerId: clampString(leg?.winnerId, 'unknown', 1, 80),
      winnerName: clampString(leg?.winnerName, 'Player', 1, 60),
      winnerColor: clampString(leg?.winnerColor, '#10b981', 4, 20),
      darts: typeof leg?.darts === 'number' && Number.isFinite(leg.darts) ? leg.darts : 0,
      checkout: typeof leg?.checkout === 'number' && Number.isFinite(leg.checkout) ? leg.checkout : 0,
      checkoutLabel: clampString(leg?.checkoutLabel, '', 0, 24),
      turns: (Array.isArray(leg?.turns) ? leg.turns : []).slice(-80).map(cleanTurnEntry),
    }));
  }

  return fields;
}

function buildClubMatchPayload(item: MatchHistoryItem, deviceId: string) {
  const id = sanitizeId(item.id, 80);
  return {
    id,
    mode: item.mode,
    ...buildClubMatchEditableFields(item),
    recordedByUid: sanitizeId(deviceId, 128),
    createdAt: serverTimestamp(),
  };
}

function buildClubPracticePayload(session: PracticeSessionRecord, deviceId: string) {
  const id = sanitizeId(session.id, 80);
  const playerId = sanitizeId(session.playerId, 80);
  const payload: Record<string, unknown> = {
    id,
    timestamp:
      typeof session.timestamp === 'number' && Number.isFinite(session.timestamp)
        ? session.timestamp
        : Date.now(),
    date: clampString(session.date, new Date().toLocaleDateString(), 1, 60),
    playerId,
    playerName: clampString(session.playerName, 'Player', 1, 40),
    playerColor: clampString(session.playerColor, '#10b981', 4, 20),
    kind: session.kind,
    title: clampString(session.title, 'Practice Drill', 1, 80),
    primaryMetric: clampString(session.primaryMetric, '-', 1, 40),
    secondaryMetric: clampString(session.secondaryMetric, '', 0, 120),
    summary: clampString(session.summary, '', 0, 200),
    recordedByUid: sanitizeId(deviceId, 128),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (session.hitMap && typeof session.hitMap === 'object' && typeof session.hitMap.totalDarts === 'number') {
    payload.hitMap = {
      totalDarts: Number.isFinite(session.hitMap.totalDarts) ? session.hitMap.totalDarts : 0,
      hitsByKey:
        session.hitMap.hitsByKey && typeof session.hitMap.hitsByKey === 'object'
          ? sanitizeForFirestore(session.hitMap.hitsByKey)
          : {},
    };
  }

  if (session.details && typeof session.details === 'object') {
    const cleanDetails: Record<string, unknown> = {};
    const d = session.details as unknown as Record<string, unknown>;
    const allowedKeys = [
      'dartsThrown',
      'totalPoints',
      'drillMode',
      'attempts',
      'hits',
      'bestStreak',
      'highestOut',
      'peakTarget',
      'catch40Score',
      'catch40Cleared',
      'avgDartsPerOut',
      'busts',
      'completedTargets',
      'perTarget',
      'inputStyle',
      'includeBull',
      'firstDartHits',
      'avgDartsPerDouble',
      'worstDouble',
      'avg3',
      'accuracyPct',
      'targetHits',
      'triples',
      'doubles',
      'innerBulls',
      'outerBulls',
      'adjacentMisses',
      'highTurn',
      'c180',
      'c140',
      'c100',
      'c60',
      'turnScores',
      'combineTier',
      'shanghai1Score',
      'doublesScore',
      'shanghai2Score',
      'doublesHit',
      'bullHit',
      'shanghaisHit',
      'stage1Target',
      'stage1Points',
      'stage1Avg3',
      'stage1Trebles',
      'stage1TreblePct',
      'stage2Darts',
      'stage2FirstHits',
      'stage3Mode',
      'stage3Score',
      'stage3Cleared',
    ];
    for (const key of allowedKeys) {
      const val = d[key];
      if (val === undefined) continue;
      if (key === 'completedTargets' && Array.isArray(val)) {
        cleanDetails[key] = sanitizeForFirestore(val.slice(0, 80));
      } else if (key === 'perTarget' && Array.isArray(val)) {
        cleanDetails[key] = sanitizeForFirestore(val.slice(0, 30));
      } else if (key === 'turnScores' && Array.isArray(val)) {
        cleanDetails[key] = sanitizeForFirestore(val.slice(0, 50));
      } else {
        cleanDetails[key] = sanitizeForFirestore(val);
      }
    }
    payload.details = cleanDetails;
  }

  return payload;
}

export function clubPlayerDocToProfile(cp: ClubPlayerDoc): PlayerProfile {
  return {
    id: cp.id,
    name: cp.name,
    color: cp.color,
    preferredDouble: cp.preferredDouble ?? 'any',
    gamesPlayed: 0,
    wins: 0,
    highScore: 0,
    count180s: 0,
    bestCheckout: 0,
    bestGolf: null,
    stats: createEmptyStats(),
  };
}

export async function createSharedClub(params: {
  deviceId: string;
  deviceName: string;
  clubName: string;
  initialPlayers: PlayerProfile[];
  initialMatches: MatchHistoryItem[];
  initialPracticeSessions?: PracticeSessionRecord[];
  includeLocalData: boolean;
}): Promise<string> {
  const {
    deviceId,
    deviceName,
    clubName,
    initialPlayers,
    initialMatches,
    initialPracticeSessions = [],
    includeLocalData,
  } = params;

  let clubId = generateClubCode();
  for (let i = 0; i < 4; i++) {
    const check = await getDoc(doc(db, 'clubs', clubId));
    if (!check.exists()) break;
    clubId = generateClubCode();
  }

  const cleanDeviceId = sanitizeId(deviceId, 128);
  const displayName = safeDeviceLabel(deviceName);
  const cleanName = clampString(clubName, 'Wicksy Squad', 1, 40);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'clubs', clubId), {
      id: clubId,
      name: cleanName,
      ownerUid: cleanDeviceId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'clubs', clubId, 'members', cleanDeviceId), {
      uid: cleanDeviceId,
      displayName,
      role: 'owner',
      joinedAt: serverTimestamp(),
    });

    if (includeLocalData) {
      initialPlayers.slice(0, 50).forEach((p) => {
        const pid = sanitizeId(p.id, 80);
        batch.set(
          doc(db, 'clubs', clubId, 'players', pid),
          buildClubPlayerPayload({ ...p, id: pid }, cleanDeviceId, true)
        );
      });
      initialMatches.slice(0, 100).forEach((m) => {
        const mid = sanitizeId(m.id, 80);
        batch.set(
          doc(db, 'clubs', clubId, 'matches', mid),
          buildClubMatchPayload({ ...m, id: mid }, cleanDeviceId)
        );
      });
      initialPracticeSessions
        .filter((s) => isActivePracticeKind(s.kind))
        .slice(0, 60)
        .forEach((ps) => {
          const sid = sanitizeId(ps.id, 80);
          batch.set(
            doc(db, 'clubs', clubId, 'practiceSessions', sid),
            buildClubPracticePayload({ ...ps, id: sid }, cleanDeviceId)
          );
        });
    }

    await batch.commit();

    if (includeLocalData && initialMatches.length > 100) {
      for (let i = 100; i < Math.min(initialMatches.length, 300); i += 120) {
        const chunk = initialMatches.slice(i, i + 120);
        const followBatch = writeBatch(db);
        chunk.forEach((m) => {
          const mid = sanitizeId(m.id, 80);
          followBatch.set(
            doc(db, 'clubs', clubId, 'matches', mid),
            buildClubMatchPayload({ ...m, id: mid }, cleanDeviceId)
          );
        });
        await followBatch.commit();
      }
    }

    if (includeLocalData) {
      const validPractice = initialPracticeSessions.filter((s) => isActivePracticeKind(s.kind));
      if (validPractice.length > 60) {
        for (let i = 60; i < Math.min(validPractice.length, 200); i += 120) {
          const chunk = validPractice.slice(i, i + 120);
          const followBatch = writeBatch(db);
          chunk.forEach((ps) => {
            const sid = sanitizeId(ps.id, 80);
            followBatch.set(
              doc(db, 'clubs', clubId, 'practiceSessions', sid),
              buildClubPracticePayload({ ...ps, id: sid }, cleanDeviceId)
            );
          });
          await followBatch.commit();
        }
      }
    }

    saveDeviceName(displayName);
    saveActiveClubId(clubId);
    return clubId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `clubs/${clubId}`);
  }
}

export async function joinSharedClub(
  deviceId: string,
  deviceName: string,
  rawCode: string
): Promise<{ ok: boolean; clubId?: string; message: string }> {
  const clubId = normalizeClubCodeInput(rawCode);
  if (clubId.length < 4) {
    return { ok: false, message: 'Enter a valid club code (4+ characters).' };
  }

  const cleanDeviceId = sanitizeId(deviceId, 128);
  const displayName = safeDeviceLabel(deviceName);

  try {
    const clubSnap = await getDoc(doc(db, 'clubs', clubId));
    if (!clubSnap.exists()) {
      return { ok: false, message: `No club found with code "${clubId}".` };
    }

    const memberRef = doc(db, 'clubs', clubId, 'members', cleanDeviceId);
    const memberSnap = await getDoc(memberRef);
    if (!memberSnap.exists()) {
      await setDoc(memberRef, {
        uid: cleanDeviceId,
        displayName,
        role: 'member',
        joinedAt: serverTimestamp(),
      });
    } else if (memberSnap.data().displayName !== displayName && deviceName.trim()) {
      await updateDoc(memberRef, { displayName });
    }

    saveDeviceName(displayName);
    saveActiveClubId(clubId);
    const clubData = clubSnap.data();
    return {
      ok: true,
      clubId,
      message: `Joined ${clubData.name || clubId}`,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `clubs/${clubId}/members/${cleanDeviceId}`);
  }
}

export async function leaveSharedClub(
  deviceId: string,
  clubId: string,
  role?: 'owner' | 'member'
): Promise<void> {
  try {
    if (role !== 'owner' && clubId) {
      await deleteDoc(doc(db, 'clubs', clubId, 'members', sanitizeId(deviceId, 128))).catch(() => {});
    }
    saveActiveClubId('');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `clubs/${clubId}/members/${deviceId}`);
  }
}

export async function removeClubMember(clubId: string, memberUid: string): Promise<void> {
  const cleanUid = sanitizeId(memberUid, 128);
  const path = `clubs/${clubId}/members/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'clubs', clubId, 'members', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reclaimClubOwner(params: {
  clubId: string;
  currentDeviceId: string;
  displayName?: string;
}): Promise<{ ok: boolean; ownerUid?: string; displayName?: string; message: string }> {
  const { clubId, currentDeviceId, displayName } = params;
  try {
    const clubSnap = await getDoc(doc(db, 'clubs', clubId));
    if (!clubSnap.exists()) {
      return { ok: false, message: 'Club not found.' };
    }
    const ownerUid = sanitizeId(String(clubSnap.data().ownerUid || ''), 128);
    if (!ownerUid) {
      return { ok: false, message: 'Club owner ID is missing.' };
    }

    const ownerMemberRef = doc(db, 'clubs', clubId, 'members', ownerUid);
    const ownerSnap = await getDoc(ownerMemberRef);
    const existingLabel = ownerSnap.exists()
      ? String(ownerSnap.data().displayName || '')
      : '';
    const nextLabel = displayName?.trim()
      ? safeDeviceLabel(displayName)
      : existingLabel || 'Owner Phone';

    if (!ownerSnap.exists()) {
      await setDoc(ownerMemberRef, {
        uid: ownerUid,
        displayName: nextLabel,
        role: 'owner',
        joinedAt: serverTimestamp(),
      });
    } else if (displayName?.trim() && existingLabel !== nextLabel) {
      await updateDoc(ownerMemberRef, { displayName: nextLabel });
    }

    const cleanCurrent = sanitizeId(currentDeviceId, 128);
    if (cleanCurrent && cleanCurrent !== ownerUid) {
      await deleteDoc(doc(db, 'clubs', clubId, 'members', cleanCurrent)).catch(() => {});
    }

    saveDeviceId(ownerUid);
    saveDeviceName(nextLabel);

    return {
      ok: true,
      ownerUid,
      displayName: nextLabel,
      message: 'Restored as Club Owner on this phone',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `clubs/${clubId}/members`);
  }
}

export async function upsertClubPlayer(
  clubId: string,
  deviceId: string,
  player: PlayerProfile,
  isNew: boolean
): Promise<void> {
  const pid = sanitizeId(player.id, 80);
  const path = `clubs/${clubId}/players/${pid}`;
  const ref = doc(db, 'clubs', clubId, 'players', pid);
  try {
    if (isNew) {
      await setDoc(ref, buildClubPlayerPayload({ ...player, id: pid }, deviceId, true));
    } else {
      await updateDoc(ref, buildClubPlayerPayload({ ...player, id: pid }, deviceId, false));
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteClubPlayer(clubId: string, playerId: string): Promise<void> {
  const pid = sanitizeId(playerId, 80);
  const path = `clubs/${clubId}/players/${pid}`;
  try {
    await deleteDoc(doc(db, 'clubs', clubId, 'players', pid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateClubPlayerOrder(
  clubId: string,
  playerOrder: string[]
): Promise<void> {
  const path = `clubs/${clubId}`;
  const cleanOrder = Array.from(
    new Set(
      playerOrder
        .filter((id) => typeof id === 'string' && id.trim().length > 0)
        .map((id) => sanitizeId(id, 80))
    )
  ).slice(0, 50);
  try {
    await updateDoc(doc(db, 'clubs', clubId), {
      playerOrder: cleanOrder,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function softDeleteClubPlayer(
  clubId: string,
  playerId: string,
  deviceId: string
): Promise<void> {
  const pid = sanitizeId(playerId, 80);
  const path = `clubs/${clubId}/players/${pid}`;
  try {
    await updateDoc(doc(db, 'clubs', clubId, 'players', pid), {
      deletedAt: Date.now(),
      deletedByUid: sanitizeId(deviceId, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function restoreClubPlayer(
  clubId: string,
  playerId: string,
  deviceId: string
): Promise<void> {
  const pid = sanitizeId(playerId, 80);
  const path = `clubs/${clubId}/players/${pid}`;
  try {
    await updateDoc(doc(db, 'clubs', clubId, 'players', pid), {
      deletedAt: null,
      deletedByUid: sanitizeId(deviceId, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function uploadClubMatch(
  clubId: string,
  deviceId: string,
  matchItem: MatchHistoryItem
): Promise<void> {
  const mid = sanitizeId(matchItem.id, 80);
  const path = `clubs/${clubId}/matches/${mid}`;
  try {
    await setDoc(
      doc(db, 'clubs', clubId, 'matches', mid),
      buildClubMatchPayload({ ...matchItem, id: mid }, deviceId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateClubMatch(
  clubId: string,
  matchItem: MatchHistoryItem
): Promise<void> {
  const mid = sanitizeId(matchItem.id, 80);
  const path = `clubs/${clubId}/matches/${mid}`;
  try {
    await updateDoc(doc(db, 'clubs', clubId, 'matches', mid), {
      ...buildClubMatchEditableFields({ ...matchItem, id: mid }),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function softDeleteClubMatch(
  clubId: string,
  matchId: string,
  deviceId: string
): Promise<void> {
  const mid = sanitizeId(matchId, 80);
  const path = `clubs/${clubId}/matches/${mid}`;
  try {
    await updateDoc(doc(db, 'clubs', clubId, 'matches', mid), {
      deletedAt: Date.now(),
      deletedByUid: sanitizeId(deviceId, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function restoreClubMatch(
  clubId: string,
  matchId: string,
  deviceId: string
): Promise<void> {
  const mid = sanitizeId(matchId, 80);
  const path = `clubs/${clubId}/matches/${mid}`;
  try {
    await updateDoc(doc(db, 'clubs', clubId, 'matches', mid), {
      deletedAt: null,
      deletedByUid: sanitizeId(deviceId, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteClubMatch(clubId: string, matchId: string): Promise<void> {
  const mid = sanitizeId(matchId, 80);
  const path = `clubs/${clubId}/matches/${mid}`;
  try {
    await deleteDoc(doc(db, 'clubs', clubId, 'matches', mid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function uploadClubPracticeSession(
  clubId: string,
  deviceId: string,
  session: PracticeSessionRecord
): Promise<void> {
  if (!isActivePracticeKind(session.kind)) return;
  const sid = sanitizeId(session.id, 80);
  const path = `clubs/${clubId}/practiceSessions/${sid}`;
  try {
    await setDoc(
      doc(db, 'clubs', clubId, 'practiceSessions', sid),
      buildClubPracticePayload({ ...session, id: sid }, deviceId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reassignClubPracticePlayer(
  clubId: string,
  sessionId: string,
  player: { id: string; name: string; color: string }
): Promise<void> {
  const sid = sanitizeId(sessionId, 80);
  const path = `clubs/${clubId}/practiceSessions/${sid}`;
  try {
    await updateDoc(doc(db, 'clubs', clubId, 'practiceSessions', sid), {
      playerId: sanitizeId(player.id, 80),
      playerName: clampString(player.name, 'Player', 1, 40),
      playerColor: clampString(player.color, '#10b981', 4, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteClubPracticeSession(
  clubId: string,
  sessionId: string
): Promise<void> {
  const sid = sanitizeId(sessionId, 80);
  const path = `clubs/${clubId}/practiceSessions/${sid}`;
  try {
    await deleteDoc(doc(db, 'clubs', clubId, 'practiceSessions', sid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function pushLocalDataToClub(params: {
  clubId: string;
  deviceId: string;
  localPlayers: PlayerProfile[];
  localMatches: MatchHistoryItem[];
  localPracticeSessions?: PracticeSessionRecord[];
  existingPlayerIds: Set<string>;
  existingMatchIds: Set<string>;
  existingPracticeIds?: Set<string>;
}): Promise<{ playersAdded: number; matchesAdded: number; practiceAdded: number }> {
  const {
    clubId,
    deviceId,
    localPlayers,
    localMatches,
    localPracticeSessions = [],
    existingPlayerIds,
    existingMatchIds,
    existingPracticeIds = new Set<string>(),
  } = params;
  const playersToPush = localPlayers.filter((p) => !existingPlayerIds.has(sanitizeId(p.id, 80)));
  const matchesToPush = localMatches.filter((m) => !existingMatchIds.has(sanitizeId(m.id, 80)));
  const practiceToPush = localPracticeSessions.filter(
    (s) => isActivePracticeKind(s.kind) && !existingPracticeIds.has(sanitizeId(s.id, 80))
  );

  if (playersToPush.length === 0 && matchesToPush.length === 0 && practiceToPush.length === 0) {
    return { playersAdded: 0, matchesAdded: 0, practiceAdded: 0 };
  }

  try {
    const ops: Array<
      | { type: 'player'; data: PlayerProfile }
      | { type: 'match'; data: MatchHistoryItem }
      | { type: 'practice'; data: PracticeSessionRecord }
    > = [
      ...playersToPush.slice(0, 50).map((p) => ({ type: 'player' as const, data: p })),
      ...matchesToPush.slice(0, 300).map((m) => ({ type: 'match' as const, data: m })),
      ...practiceToPush.slice(0, 200).map((s) => ({ type: 'practice' as const, data: s })),
    ];

    for (let i = 0; i < ops.length; i += 150) {
      const batch = writeBatch(db);
      ops.slice(i, i + 150).forEach((op) => {
        if (op.type === 'player') {
          const pid = sanitizeId(op.data.id, 80);
          batch.set(
            doc(db, 'clubs', clubId, 'players', pid),
            buildClubPlayerPayload({ ...op.data, id: pid }, deviceId, true)
          );
        } else if (op.type === 'match') {
          const mid = sanitizeId(op.data.id, 80);
          batch.set(
            doc(db, 'clubs', clubId, 'matches', mid),
            buildClubMatchPayload({ ...op.data, id: mid }, deviceId)
          );
        } else {
          const sid = sanitizeId(op.data.id, 80);
          batch.set(
            doc(db, 'clubs', clubId, 'practiceSessions', sid),
            buildClubPracticePayload({ ...op.data, id: sid }, deviceId)
          );
        }
      });
      await batch.commit();
    }

    return {
      playersAdded: Math.min(playersToPush.length, 50),
      matchesAdded: Math.min(matchesToPush.length, 300),
      practiceAdded: Math.min(practiceToPush.length, 200),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `clubs/${clubId}`);
  }
}

export function subscribeCollectionRef(
  clubId: string,
  sub: 'players' | 'matches' | 'members' | 'practiceSessions'
) {
  return collection(db, 'clubs', clubId, sub);
}
