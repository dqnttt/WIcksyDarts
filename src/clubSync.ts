import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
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
import { createEmptyStats, vaultRead, vaultWrite } from './storage';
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

export interface SavedClubEntry {
  id: string;
  name: string;
  lastConnectedAt: number;
  isOwner?: boolean;
}

export interface CachedClubSnapshot {
  club: ClubInfo;
  players: ClubPlayerDoc[];
  updatedAt: number;
}

export type QueuedClubUpload =
  | {
      id: string;
      clubId: string;
      deviceId: string;
      kind: 'match';
      queuedAt: number;
      payload: MatchHistoryItem;
    }
  | {
      id: string;
      clubId: string;
      deviceId: string;
      kind: 'practice';
      queuedAt: number;
      payload: PracticeSessionRecord;
    };

interface DurableClubState {
  deviceId: string;
  deviceName: string;
  activeClubId: string;
  savedClubs: SavedClubEntry[];
  updatedAt: number;
}

const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;
const DEVICE_ID_KEY = 'wicksy_club_device_id';
const DEVICE_NAME_KEY = 'wicksy_club_device_name';
const ACTIVE_CLUB_KEY = 'wicksy_active_club_id';
const SAVED_CLUBS_KEY = 'wicksy_saved_clubs_v1';
const CLUB_CACHE_KEY = 'wicksy_club_cache_v1';
const CLUB_OUTBOX_KEY = 'wicksy_club_outbox_v1';
const CLUB_VAULT_KEY = 'wicksy_club_state_v1';
const CLUB_CACHE_VAULT_KEY = 'wicksy_club_cache_v1';
const CLUB_OUTBOX_VAULT_KEY = 'wicksy_club_outbox_v1';
const CLUB_NATIVE_FILE = 'wicksy_club_state_v1.json';
const CLUB_CACHE_NATIVE_FILE = 'wicksy_club_cache_v1.json';
const CLUB_OUTBOX_NATIVE_FILE = 'wicksy_club_outbox_v1.json';
const MAX_SAVED_CLUBS = 20;
const MAX_OUTBOX_ITEMS = 250;

let deviceIdGeneratedFresh = false;
let activeClubMissingOnBoot = false;

export function sanitizeId(raw: string, maxLen = 80): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, maxLen);
  return cleaned.length > 0 && SAFE_ID_RE.test(cleaned) ? cleaned : `id_${Date.now()}`;
}

function parseSavedClubsArray(raw: unknown): SavedClubEntry[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, SavedClubEntry>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<SavedClubEntry>;
    const id = typeof obj.id === 'string' ? normalizeClubCodeInput(obj.id) : '';
    if (id.length < 4) continue;
    const rawName = typeof obj.name === 'string' ? obj.name.trim().slice(0, 40) : '';
    const name = rawName || id;
    const lastConnectedAt =
      typeof obj.lastConnectedAt === 'number' && Number.isFinite(obj.lastConnectedAt)
        ? obj.lastConnectedAt
        : 0;
    const prev = byId.get(id);
    const mergedIsOwner = Boolean(prev?.isOwner || obj.isOwner);
    const nextName =
      prev && prev.name !== id && (name === id || (prev.lastConnectedAt > lastConnectedAt && prev.name))
        ? prev.name
        : name;
    byId.set(id, {
      id,
      name: nextName,
      lastConnectedAt: Math.max(prev?.lastConnectedAt ?? 0, lastConnectedAt),
      ...(mergedIsOwner ? { isOwner: true } : {}),
    });
  }
  return Array.from(byId.values())
    .sort((a, b) => b.lastConnectedAt - a.lastConnectedAt)
    .slice(0, MAX_SAVED_CLUBS);
}

function mergeSavedClubLists(a: SavedClubEntry[], b: SavedClubEntry[]): SavedClubEntry[] {
  return parseSavedClubsArray([...a, ...b]);
}

export function getSavedClubsList(): SavedClubEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_CLUBS_KEY);
    if (!raw) return [];
    return parseSavedClubsArray(JSON.parse(raw));
  } catch {
    return [];
  }
}

function writeSavedClubsLocal(list: SavedClubEntry[]): SavedClubEntry[] {
  const normalized = parseSavedClubsArray(list);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SAVED_CLUBS_KEY, JSON.stringify(normalized));
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

function persistDurableClubSnapshot(overrides?: Partial<DurableClubState>): void {
  if (typeof window === 'undefined') return;
  try {
    const existingDeviceId = window.localStorage.getItem(DEVICE_ID_KEY) || '';
    const deviceId =
      overrides?.deviceId ??
      (existingDeviceId && SAFE_ID_RE.test(existingDeviceId) ? existingDeviceId.slice(0, 80) : '');
    const deviceName = overrides?.deviceName ?? (window.localStorage.getItem(DEVICE_NAME_KEY) || '');
    const activeClubId = overrides?.activeClubId ?? getSavedClubId();
    const savedClubs = overrides?.savedClubs ?? getSavedClubsList();

    const snapshot: DurableClubState = {
      deviceId,
      deviceName,
      activeClubId,
      savedClubs,
      updatedAt: Date.now(),
    };

    void vaultWrite(CLUB_VAULT_KEY, snapshot);

    if (Capacitor.isNativePlatform()) {
      void Filesystem.writeFile({
        path: CLUB_NATIVE_FILE,
        data: JSON.stringify(snapshot),
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      }).catch(() => {
        // ignore native file write error
      });
    }
  } catch {
    // ignore durable persistence errors
  }
}

export function upsertSavedClub(entry: {
  id: string;
  name?: string;
  isOwner?: boolean;
  lastConnectedAt?: number;
}): SavedClubEntry[] {
  const id = normalizeClubCodeInput(entry.id);
  if (id.length < 4) return getSavedClubsList();

  const current = getSavedClubsList();
  const existing = current.find((c) => c.id === id);
  const incomingName = typeof entry.name === 'string' ? entry.name.trim().slice(0, 40) : '';
  const resolvedName =
    incomingName && incomingName !== id
      ? incomingName
      : existing?.name && existing.name !== id
        ? existing.name
        : incomingName || existing?.name || id;
  const resolvedOwner =
    typeof entry.isOwner === 'boolean' ? entry.isOwner : Boolean(existing?.isOwner);
  const resolvedTime = Math.max(existing?.lastConnectedAt ?? 0, entry.lastConnectedAt ?? Date.now());

  const next = [
    {
      id,
      name: resolvedName,
      lastConnectedAt: resolvedTime,
      ...(resolvedOwner ? { isOwner: true } : {}),
    },
    ...current.filter((c) => c.id !== id),
  ].slice(0, MAX_SAVED_CLUBS);

  const written = writeSavedClubsLocal(next);
  persistDurableClubSnapshot({ savedClubs: written });
  return written;
}

export function removeSavedClub(clubId: string): SavedClubEntry[] {
  const norm = normalizeClubCodeInput(clubId);
  const current = getSavedClubsList();
  const next = current.filter((c) => c.id !== norm);
  const written = writeSavedClubsLocal(next);
  persistDurableClubSnapshot({ savedClubs: written });
  return written;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'dev_server';
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length >= 6 && SAFE_ID_RE.test(existing)) {
      return existing.slice(0, 80);
    }
    deviceIdGeneratedFresh = true;
    const created = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    deviceIdGeneratedFresh = true;
    return `dev_${Date.now().toString(36)}`;
  }
}

export function saveDeviceId(deviceId: string): string {
  const clean = sanitizeId(deviceId, 80);
  if (typeof window === 'undefined') return clean;
  deviceIdGeneratedFresh = false;
  try {
    window.localStorage.setItem(DEVICE_ID_KEY, clean);
  } catch {
    // ignore storage errors
  }
  persistDurableClubSnapshot({ deviceId: clean });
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
  const trimmed = name.trim().slice(0, 40);
  try {
    window.localStorage.setItem(DEVICE_NAME_KEY, trimmed);
  } catch {
    // ignore storage errors
  }
  persistDurableClubSnapshot({ deviceName: trimmed });
}

export function getSavedClubId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(ACTIVE_CLUB_KEY);
    if (raw === null) {
      activeClubMissingOnBoot = true;
      return '';
    }
    const norm = normalizeClubCodeInput(raw);
    return norm.length >= 4 ? norm : '';
  } catch {
    activeClubMissingOnBoot = true;
    return '';
  }
}

export function saveActiveClubId(clubId: string): void {
  if (typeof window === 'undefined') return;
  const norm = clubId ? normalizeClubCodeInput(clubId) : '';
  activeClubMissingOnBoot = false;
  try {
    if (norm.length >= 4) {
      window.localStorage.setItem(ACTIVE_CLUB_KEY, norm);
    } else {
      window.localStorage.setItem(ACTIVE_CLUB_KEY, '');
    }
  } catch {
    // ignore storage errors
  }
  persistDurableClubSnapshot({ activeClubId: norm.length >= 4 ? norm : '' });
}

export async function hydrateDurableClubState(): Promise<{
  deviceId?: string;
  deviceName?: string;
  activeClubId?: string;
  savedClubs?: SavedClubEntry[];
}> {
  if (typeof window === 'undefined') return {};

  let nativeSnap: Partial<DurableClubState> | null = null;
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await Filesystem.readFile({
        path: CLUB_NATIVE_FILE,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      });
      if (typeof res.data === 'string' && res.data.trim()) {
        nativeSnap = JSON.parse(res.data) as Partial<DurableClubState>;
      }
    } catch {
      nativeSnap = null;
    }
  }

  const vaultSnap = await vaultRead<Partial<DurableClubState>>(CLUB_VAULT_KEY).catch(() => null);

  const candidates = [nativeSnap, vaultSnap].filter((c): c is Partial<DurableClubState> =>
    Boolean(c && typeof c === 'object')
  );
  if (candidates.length === 0) {
    // Seed durable snapshot from current localStorage so future boots are protected
    persistDurableClubSnapshot();
    return {};
  }

  candidates.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
  const primary = candidates[0];

  const out: {
    deviceId?: string;
    deviceName?: string;
    activeClubId?: string;
    savedClubs?: SavedClubEntry[];
  } = {};

  const localDeviceId = window.localStorage.getItem(DEVICE_ID_KEY) || '';
  const durableDeviceId = candidates.find(
    (c) => typeof c.deviceId === 'string' && c.deviceId.length >= 6 && SAFE_ID_RE.test(c.deviceId)
  )?.deviceId;
  if (durableDeviceId && (deviceIdGeneratedFresh || !localDeviceId)) {
    const clean = sanitizeId(durableDeviceId, 80);
    try {
      window.localStorage.setItem(DEVICE_ID_KEY, clean);
    } catch {
      // ignore
    }
    deviceIdGeneratedFresh = false;
    out.deviceId = clean;
  }

  const localDeviceName = getSavedDeviceName();
  const durableDeviceName = candidates.find(
    (c) => typeof c.deviceName === 'string' && c.deviceName.trim().length > 0
  )?.deviceName;
  if (durableDeviceName && !localDeviceName) {
    const trimmed = durableDeviceName.trim().slice(0, 40);
    try {
      window.localStorage.setItem(DEVICE_NAME_KEY, trimmed);
    } catch {
      // ignore
    }
    out.deviceName = trimmed;
  }

  const localRawActive = window.localStorage.getItem(ACTIVE_CLUB_KEY);
  const localActive = getSavedClubId();
  const durableActive =
    typeof primary.activeClubId === 'string' ? normalizeClubCodeInput(primary.activeClubId) : '';
  // Restore activeClubId if localStorage key was wiped (null) or empty while localStorage had been cleared
  if (
    !localActive &&
    (activeClubMissingOnBoot || localRawActive === null) &&
    durableActive.length >= 4
  ) {
    try {
      window.localStorage.setItem(ACTIVE_CLUB_KEY, durableActive);
    } catch {
      // ignore
    }
    activeClubMissingOnBoot = false;
    out.activeClubId = durableActive;
  }

  const localSaved = getSavedClubsList();
  const durableSaved = candidates.reduce<SavedClubEntry[]>(
    (acc, c) => mergeSavedClubLists(acc, parseSavedClubsArray(c.savedClubs)),
    []
  );
  const mergedSaved = mergeSavedClubLists(localSaved, durableSaved);
  if (mergedSaved.length > 0) {
    writeSavedClubsLocal(mergedSaved);
    out.savedClubs = mergedSaved;
  }

  persistDurableClubSnapshot();
  return out;
}

// ============================================================================
// Offline Club Snapshot Cache (club info + roster available immediately offline)
// ============================================================================

function parseClubCacheMap(raw: unknown): Record<string, CachedClubSnapshot> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, CachedClubSnapshot> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const cid = normalizeClubCodeInput(k);
    if (cid.length < 4 || !v || typeof v !== 'object') continue;
    const snap = v as Partial<CachedClubSnapshot>;
    if (!snap.club || typeof snap.club !== 'object' || !Array.isArray(snap.players)) continue;
    out[cid] = {
      club: snap.club,
      players: snap.players,
      updatedAt: Number(snap.updatedAt) || 0,
    };
  }
  return out;
}

export function getCachedClubSnapshot(clubId: string): CachedClubSnapshot | null {
  if (typeof window === 'undefined') return null;
  const cid = normalizeClubCodeInput(clubId);
  if (cid.length < 4) return null;
  try {
    const raw = window.localStorage.getItem(CLUB_CACHE_KEY);
    if (!raw) return null;
    const map = parseClubCacheMap(JSON.parse(raw));
    return map[cid] ?? null;
  } catch {
    return null;
  }
}

function writeClubCacheMap(map: Record<string, CachedClubSnapshot>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLUB_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
  void vaultWrite(CLUB_CACHE_VAULT_KEY, map);
  if (Capacitor.isNativePlatform()) {
    void Filesystem.writeFile({
      path: CLUB_CACHE_NATIVE_FILE,
      data: JSON.stringify(map),
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    }).catch(() => {
      // ignore native file write error
    });
  }
}

export function saveCachedClubSnapshot(
  clubId: string,
  club: ClubInfo,
  players: ClubPlayerDoc[]
): void {
  if (typeof window === 'undefined') return;
  const cid = normalizeClubCodeInput(clubId);
  if (cid.length < 4) return;
  try {
    const raw = window.localStorage.getItem(CLUB_CACHE_KEY);
    const map = raw ? parseClubCacheMap(JSON.parse(raw)) : {};
    map[cid] = {
      club,
      players: players.slice(0, 50),
      updatedAt: Date.now(),
    };
    writeClubCacheMap(map);
  } catch {
    // ignore storage errors
  }
}

export async function hydrateCachedClubSnapshot(
  clubId: string
): Promise<CachedClubSnapshot | null> {
  if (typeof window === 'undefined') return null;
  const cid = normalizeClubCodeInput(clubId);
  if (cid.length < 4) return null;

  const local = getCachedClubSnapshot(cid);
  let nativeMap: Record<string, CachedClubSnapshot> = {};
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await Filesystem.readFile({
        path: CLUB_CACHE_NATIVE_FILE,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      });
      if (typeof res.data === 'string' && res.data.trim()) {
        nativeMap = parseClubCacheMap(JSON.parse(res.data));
      }
    } catch {
      nativeMap = {};
    }
  }
  const vaultMap = parseClubCacheMap(
    await vaultRead<Record<string, CachedClubSnapshot>>(CLUB_CACHE_VAULT_KEY).catch(() => null)
  );

  const candidates = [local, nativeMap[cid] ?? null, vaultMap[cid] ?? null].filter(
    (c): c is CachedClubSnapshot => Boolean(c)
  );
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.updatedAt - a.updatedAt);
  const best = candidates[0];
  if (!local || best.updatedAt > local.updatedAt) {
    saveCachedClubSnapshot(cid, best.club, best.players);
  }
  return best;
}

// ============================================================================
// Temporary Offline Upload Outbox (uploaded to club when online, then removed)
// ============================================================================

function parseClubOutboxArray(raw: unknown): QueuedClubUpload[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: QueuedClubUpload[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<QueuedClubUpload>;
    const cid = typeof obj.clubId === 'string' ? normalizeClubCodeInput(obj.clubId) : '';
    const did = typeof obj.deviceId === 'string' ? sanitizeId(obj.deviceId, 128) : '';
    if (cid.length < 4 || !did || !obj.payload || typeof obj.payload !== 'object') continue;
    if (obj.kind !== 'match' && obj.kind !== 'practice') continue;
    const rawId = typeof obj.id === 'string' && obj.id ? obj.id : (obj.payload as { id?: string }).id || '';
    const id = sanitizeId(rawId, 80);
    const key = `${cid}::${obj.kind}::${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id,
      clubId: cid,
      deviceId: did,
      kind: obj.kind,
      queuedAt:
        typeof obj.queuedAt === 'number' && Number.isFinite(obj.queuedAt)
          ? obj.queuedAt
          : Date.now(),
      payload: obj.payload as never,
    });
  }
  return out
    .sort((a, b) => a.queuedAt - b.queuedAt)
    .slice(-MAX_OUTBOX_ITEMS);
}

export function getClubOutbox(): QueuedClubUpload[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CLUB_OUTBOX_KEY);
    if (!raw) return [];
    return parseClubOutboxArray(JSON.parse(raw));
  } catch {
    return [];
  }
}

function writeClubOutbox(list: QueuedClubUpload[]): QueuedClubUpload[] {
  const normalized = parseClubOutboxArray(list);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CLUB_OUTBOX_KEY, JSON.stringify(normalized));
    } catch {
      // ignore storage errors
    }
    void vaultWrite(CLUB_OUTBOX_VAULT_KEY, normalized);
    if (Capacitor.isNativePlatform()) {
      void Filesystem.writeFile({
        path: CLUB_OUTBOX_NATIVE_FILE,
        data: JSON.stringify(normalized),
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      }).catch(() => {
        // ignore native write error
      });
    }
  }
  return normalized;
}

export async function hydrateClubOutbox(): Promise<QueuedClubUpload[]> {
  if (typeof window === 'undefined') return [];
  const local = getClubOutbox();
  let nativeList: QueuedClubUpload[] = [];
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await Filesystem.readFile({
        path: CLUB_OUTBOX_NATIVE_FILE,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      });
      if (typeof res.data === 'string' && res.data.trim()) {
        nativeList = parseClubOutboxArray(JSON.parse(res.data));
      }
    } catch {
      nativeList = [];
    }
  }
  const vaultList = parseClubOutboxArray(
    await vaultRead<QueuedClubUpload[]>(CLUB_OUTBOX_VAULT_KEY).catch(() => null)
  );
  const merged = parseClubOutboxArray([...local, ...nativeList, ...vaultList]);
  if (merged.length !== local.length) {
    return writeClubOutbox(merged);
  }
  return local;
}

export function enqueueClubMatch(
  clubId: string,
  deviceId: string,
  matchItem: MatchHistoryItem
): QueuedClubUpload[] {
  const cid = normalizeClubCodeInput(clubId);
  if (cid.length < 4) return getClubOutbox();
  const id = sanitizeId(matchItem.id, 80);
  const next: QueuedClubUpload[] = [
    ...getClubOutbox().filter(
      (q) => !(q.clubId === cid && q.kind === 'match' && sanitizeId(q.id, 80) === id)
    ),
    {
      id,
      clubId: cid,
      deviceId: sanitizeId(deviceId, 128),
      kind: 'match',
      queuedAt: Date.now(),
      payload: { ...matchItem, id },
    },
  ];
  return writeClubOutbox(next);
}

export function enqueueClubPractice(
  clubId: string,
  deviceId: string,
  session: PracticeSessionRecord
): QueuedClubUpload[] {
  if (!isActivePracticeKind(session.kind)) return getClubOutbox();
  const cid = normalizeClubCodeInput(clubId);
  if (cid.length < 4) return getClubOutbox();
  const id = sanitizeId(session.id, 80);
  const next: QueuedClubUpload[] = [
    ...getClubOutbox().filter(
      (q) => !(q.clubId === cid && q.kind === 'practice' && sanitizeId(q.id, 80) === id)
    ),
    {
      id,
      clubId: cid,
      deviceId: sanitizeId(deviceId, 128),
      kind: 'practice',
      queuedAt: Date.now(),
      payload: { ...session, id },
    },
  ];
  return writeClubOutbox(next);
}

export function removeClubOutboxItems(clubId: string, ids: string[]): QueuedClubUpload[] {
  const cid = normalizeClubCodeInput(clubId);
  const targetIds = new Set(ids.map((id) => sanitizeId(id, 80)));
  if (targetIds.size === 0) return getClubOutbox();
  const next = getClubOutbox().filter(
    (q) => !(q.clubId === cid && targetIds.has(sanitizeId(q.id, 80)))
  );
  return writeClubOutbox(next);
}

export function clearClubOutboxForClub(clubId: string): QueuedClubUpload[] {
  const cid = normalizeClubCodeInput(clubId);
  const next = getClubOutbox().filter((q) => q.clubId !== cid);
  return writeClubOutbox(next);
}

function withUploadTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Club upload timed out while offline'));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function flushClubOutbox(params: {
  clubId: string;
  existingMatchIds?: Set<string>;
  existingPracticeIds?: Set<string>;
  timeoutMs?: number;
}): Promise<{
  uploaded: number;
  uploadedMatches: number;
  uploadedPractice: number;
  remaining: number;
  offline: boolean;
}> {
  const cid = normalizeClubCodeInput(params.clubId);
  const queueForClub = getClubOutbox().filter((q) => q.clubId === cid);
  if (queueForClub.length === 0) {
    return {
      uploaded: 0,
      uploadedMatches: 0,
      uploadedPractice: 0,
      remaining: 0,
      offline: false,
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      uploaded: 0,
      uploadedMatches: 0,
      uploadedPractice: 0,
      remaining: queueForClub.length,
      offline: true,
    };
  }

  const timeoutMs = params.timeoutMs ?? 8000;
  let uploadedMatches = 0;
  let uploadedPractice = 0;
  let offline = false;

  for (const item of queueForClub) {
    const cleanId = sanitizeId(item.id, 80);
    if (
      (item.kind === 'match' && params.existingMatchIds?.has(cleanId)) ||
      (item.kind === 'practice' && params.existingPracticeIds?.has(cleanId))
    ) {
      removeClubOutboxItems(cid, [cleanId]);
      continue;
    }

    try {
      if (item.kind === 'match') {
        await withUploadTimeout(uploadClubMatch(cid, item.deviceId, item.payload), timeoutMs);
        uploadedMatches += 1;
      } else {
        await withUploadTimeout(uploadClubPracticeSession(cid, item.deviceId, item.payload), timeoutMs);
        uploadedPractice += 1;
      }
      removeClubOutboxItems(cid, [cleanId]);
    } catch {
      offline = true;
      break;
    }
  }

  const remaining = getClubOutbox().filter((q) => q.clubId === cid).length;
  return {
    uploaded: uploadedMatches + uploadedPractice,
    uploadedMatches,
    uploadedPractice,
    remaining,
    offline,
  };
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
    upsertSavedClub({ id: clubId, name: cleanName, isOwner: true });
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

    const clubData = clubSnap.data();
    saveDeviceName(displayName);
    upsertSavedClub({
      id: clubId,
      name: String(clubData.name || clubId),
      isOwner: clubData.ownerUid === cleanDeviceId,
    });
    saveActiveClubId(clubId);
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
    upsertSavedClub({
      id: clubId,
      name: String(clubSnap.data().name || clubId),
      isOwner: true,
    });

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
