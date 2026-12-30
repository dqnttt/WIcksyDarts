import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { HEATMAP_MODES, IDB_CONFIG, STORAGE_KEYS, THEMES, X01_VARIANTS } from './constants';
import type {
  AppSettings,
  HeatmapMode,
  HitMap,
  MatchHistoryItem,
  MatchState,
  PlayerProfile,
  PlayerStats,
  SavedGameEntry,
  ThemeId,
  TrashBin,
  X01Bucket,
} from './types';

export const TRASH_RETENTION_DAYS = 30;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const TRASH_STORAGE_KEY = 'wicksy_darts_trash_v1';

export function pruneExpiredTrash(bin: TrashBin, now = Date.now()): TrashBin {
  return {
    matches: (Array.isArray(bin?.matches) ? bin.matches : []).filter(
      (entry) =>
        entry?.item &&
        typeof entry.deletedAt === 'number' &&
        now - entry.deletedAt < TRASH_RETENTION_MS
    ),
    players: (Array.isArray(bin?.players) ? bin.players : []).filter(
      (entry) =>
        entry?.player &&
        typeof entry.deletedAt === 'number' &&
        now - entry.deletedAt < TRASH_RETENTION_MS
    ),
  };
}

export function loadTrashBin(): TrashBin {
  if (typeof window === 'undefined') return { matches: [], players: [] };
  try {
    const raw = window.localStorage.getItem(TRASH_STORAGE_KEY);
    if (!raw) return { matches: [], players: [] };
    const parsed = JSON.parse(raw) as TrashBin;
    const pruned = pruneExpiredTrash(parsed);
    if (
      pruned.matches.length !== (parsed.matches?.length || 0) ||
      pruned.players.length !== (parsed.players?.length || 0)
    ) {
      window.localStorage.setItem(TRASH_STORAGE_KEY, JSON.stringify(pruned));
    }
    return pruned;
  } catch {
    return { matches: [], players: [] };
  }
}

export function persistTrashBin(bin: TrashBin): void {
  if (typeof window === 'undefined') return;
  try {
    const pruned = pruneExpiredTrash(bin);
    window.localStorage.setItem(TRASH_STORAGE_KEY, JSON.stringify(pruned));
  } catch {
    // ignore storage quota errors
  }
}

export function createEmptyHitMap(): HitMap {
  return { totalDarts: 0, hitsByKey: {} };
}

export function createEmptyX01Bucket(): X01Bucket {
  return {
    games: 0,
    wins: 0,
    darts: 0,
    points: 0,
    first9Darts: 0,
    first9Points: 0,
    highTurn: 0,
    bestCheckout: 0,
    checkoutAttempts: 0,
    checkoutHits: 0,
    c180: 0,
    c140: 0,
    c100: 0,
    c60: 0,
    busts: 0,
    bestLeg: null,
  };
}

export function createEmptyStats(): PlayerStats {
  const variants: Record<number, X01Bucket> = {};
  X01_VARIANTS.forEach((v) => {
    variants[v] = createEmptyX01Bucket();
  });
  return {
    heatmap: createEmptyHitMap(),
    heatmapsByMode: {},
    x01: {
      overall: createEmptyX01Bucket(),
      variants,
    },
    cricket: {
      games: 0,
      wins: 0,
      rounds: 0,
      darts: 0,
      totalMarks: 0,
      triples: 0,
      doubles: 0,
      bulls: 0,
      singleBulls: 0,
      highPoints: 0,
      totalPoints: 0,
    },
    golf: {
      rounds: 0,
      wins: 0,
      totalHoles: 0,
      totalStrokes: 0,
      bestStrokes: null,
      aces: 0,
      birdies: 0,
      pars: 0,
      doubleBogeys: 0,
    },
    killer: {
      games: 0,
      wins: 0,
      kills: 0,
      selfHits: 0,
      eliminations: 0,
    },
    extraModes: {
      games: 0,
      wins: 0,
    },
  };
}

export function ensurePlayerSchema(raw: Partial<PlayerProfile> & { id: string; name: string; color: string }): PlayerProfile {
  const empty = createEmptyStats();
  const s = (raw.stats ?? empty) as PlayerStats;
  const heatmap: HitMap =
    s.heatmap && typeof s.heatmap === 'object'
      ? {
          totalDarts: Number(s.heatmap.totalDarts) || 0,
          hitsByKey: s.heatmap.hitsByKey && typeof s.heatmap.hitsByKey === 'object' ? { ...s.heatmap.hitsByKey } : {},
        }
      : createEmptyHitMap();

  const heatmapsByMode: Partial<Record<HeatmapMode, HitMap>> = {};
  if (s.heatmapsByMode && typeof s.heatmapsByMode === 'object') {
    for (const { id } of HEATMAP_MODES) {
      if (id === 'x01') continue;
      const rawHm = s.heatmapsByMode[id];
      if (rawHm && typeof rawHm === 'object') {
        heatmapsByMode[id] = {
          totalDarts: Number(rawHm.totalDarts) || 0,
          hitsByKey:
            rawHm.hitsByKey && typeof rawHm.hitsByKey === 'object'
              ? { ...rawHm.hitsByKey }
              : {},
        };
      }
    }
  }

  const variants: Record<number, X01Bucket> = {};
  X01_VARIANTS.forEach((v) => {
    variants[v] = { ...createEmptyX01Bucket(), ...(s.x01?.variants?.[v] ?? {}) };
  });

  const overall: X01Bucket = { ...createEmptyX01Bucket(), ...(s.x01?.overall ?? {}) };
  const highScore = Number(raw.highScore) || 0;
  const count180s = Number(raw.count180s) || 0;
  const bestCheckout = Number(raw.bestCheckout) || 0;
  if (highScore > overall.highTurn) overall.highTurn = highScore;
  if (count180s > overall.c180) overall.c180 = count180s;
  if (bestCheckout > overall.bestCheckout) overall.bestCheckout = bestCheckout;

  const golf = { ...empty.golf, ...(s.golf ?? {}) };
  if (raw.bestGolf !== null && raw.bestGolf !== undefined && golf.bestStrokes === null) {
    golf.bestStrokes = raw.bestGolf;
  }

  return {
    id: raw.id,
    name: raw.name,
    color: raw.color,
    preferredDouble: raw.preferredDouble ?? 'any',
    gamesPlayed: Number(raw.gamesPlayed) || 0,
    wins: Number(raw.wins) || 0,
    highScore,
    count180s,
    bestCheckout,
    bestGolf: raw.bestGolf ?? null,
    stats: {
      heatmap,
      heatmapsByMode,
      x01: { overall, variants },
      cricket: { ...empty.cricket, ...(s.cricket ?? {}) },
      golf,
      killer: { ...empty.killer, ...(s.killer ?? {}) },
      extraModes: { ...empty.extraModes, ...(s.extraModes ?? {}) },
    },
  };
}

export const DEFAULT_SETTINGS: AppSettings = {
  soundEnabled: true,
  hapticsEnabled: true,
  soundPack: 'synth',
  voiceEnabled: true,
  voiceName: 'ryan',
  voiceRate: 1.0,
  voiceVolume: 1.0,
  voicePitch: 1.0,
  theme: 'emerald',
  inputMode: 'keypad',
  preferredDouble: 'any',
  keepScreenAwake: true,
  killerAllowRegainLife: true,
  killerSingleKillerOnly: true,
  showTournamentBracket: true,
  compactScoring: true,
  victoryMusicEnabled: true,
  victoryMusicVolume: 1.0,
  lowPowerMode: false,
  gradientSpeed: 1,
};

export function createDefaultPlayers(): PlayerProfile[] {
  return [
    ensurePlayerSchema({
      id: 'p_1',
      name: 'Player 1',
      color: '#10b981',
    }),
    ensurePlayerSchema({
      id: 'p_2',
      name: 'Player 2',
      color: '#ef4444',
    }),
  ];
}

let idbPromise: Promise<IDBDatabase | null> | null = null;

function openVault(): Promise<IDBDatabase | null> {
  if (idbPromise) return idbPromise;
  idbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_CONFIG.name, IDB_CONFIG.version);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_CONFIG.store)) {
          db.createObjectStore(IDB_CONFIG.store);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbPromise;
}

export async function vaultWrite<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openVault();
    if (!db) return;
    const tx = db.transaction(IDB_CONFIG.store, 'readwrite');
    tx.objectStore(IDB_CONFIG.store).put(value, key);
  } catch {
    // ignore vault write failure
  }
}

export async function vaultRead<T>(key: string): Promise<T | null> {
  try {
    const db = await openVault();
    if (!db) return null;
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(IDB_CONFIG.store, 'readonly');
      const req = tx.objectStore(IDB_CONFIG.store).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export function loadInitialData(): {
  players: PlayerProfile[];
  history: MatchHistoryItem[];
  savedGames: SavedGameEntry[];
  settings: AppSettings;
  activeMatch: MatchState | null;
} {
  let players = createDefaultPlayers();
  let history: MatchHistoryItem[] = [];
  let savedGames: SavedGameEntry[] = [];
  let settings: AppSettings = { ...DEFAULT_SETTINGS };
  let activeMatch: MatchState | null = null;

  try {
    const rawPlayers = localStorage.getItem(STORAGE_KEYS.PLAYERS) || localStorage.getItem('darts_pro_players_v1');
    if (rawPlayers) {
      const parsed = JSON.parse(rawPlayers);
      if (Array.isArray(parsed) && parsed.length > 0) {
        players = parsed.map(ensurePlayerSchema);
      }
    }
  } catch {
    players = createDefaultPlayers();
  }

  try {
    const rawHistory = localStorage.getItem(STORAGE_KEYS.HISTORY) || localStorage.getItem('darts_pro_history_v1');
    if (rawHistory) {
      const parsed = JSON.parse(rawHistory);
      if (Array.isArray(parsed)) history = parsed;
    }
  } catch {
    history = [];
  }

  try {
    const rawSaved = localStorage.getItem(STORAGE_KEYS.SAVED_GAMES);
    if (rawSaved) {
      const parsed = JSON.parse(rawSaved);
      if (Array.isArray(parsed)) savedGames = parsed;
    }
  } catch {
    savedGames = [];
  }

  try {
    const rawSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (rawSettings) {
      const parsed = JSON.parse(rawSettings);
      const merged = { ...DEFAULT_SETTINGS, ...parsed };
      merged.inputMode = 'keypad';
      settings = merged;
    }
  } catch {
    settings = { ...DEFAULT_SETTINGS };
  }

  try {
    const rawActive = localStorage.getItem(STORAGE_KEYS.ACTIVE_MATCH);
    if (rawActive) {
      const parsed = JSON.parse(rawActive) as MatchState;
      if (parsed && !parsed._finished) activeMatch = parsed;
    }
  } catch {
    activeMatch = null;
  }

  return { players, history, savedGames, settings, activeMatch };
}

export function persistPlayers(players: PlayerProfile[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PLAYERS, JSON.stringify(players));
    void vaultWrite(STORAGE_KEYS.PLAYERS, players);
  } catch {
    // storage quota ignored
  }
}

export function persistHistory(history: MatchHistoryItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
    void vaultWrite(STORAGE_KEYS.HISTORY, history);
  } catch {
    // storage quota ignored
  }
}

export function persistSavedGames(savedGames: SavedGameEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SAVED_GAMES, JSON.stringify(savedGames));
    void vaultWrite(STORAGE_KEYS.SAVED_GAMES, savedGames);
  } catch {
    // storage quota ignored
  }
}

export function persistSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    void vaultWrite(STORAGE_KEYS.SETTINGS, settings);
  } catch {
    // storage quota ignored
  }
}

let activeMatchTimer: ReturnType<typeof setTimeout> | null = null;
let pendingActiveMatch: MatchState | null | undefined;
let unloadFlushBound = false;

export function persistActiveMatch(match: MatchState | null): void {
  if (activeMatchTimer) {
    clearTimeout(activeMatchTimer);
    activeMatchTimer = null;
  }
  pendingActiveMatch = undefined;
  try {
    if (match && !match._finished) {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_MATCH, JSON.stringify(match));
      void vaultWrite(STORAGE_KEYS.ACTIVE_MATCH, match);
    } else {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_MATCH);
      void vaultWrite(STORAGE_KEYS.ACTIVE_MATCH, null);
    }
  } catch {
    // storage quota ignored
  }
}

export function flushActiveMatchPersistence(): void {
  if (pendingActiveMatch !== undefined) {
    const m = pendingActiveMatch;
    pendingActiveMatch = undefined;
    persistActiveMatch(m);
  }
}

export function schedulePersistActiveMatch(match: MatchState | null): void {
  if (!match || match._finished) {
    persistActiveMatch(match);
    return;
  }
  pendingActiveMatch = match;
  if (typeof window !== 'undefined' && !unloadFlushBound) {
    unloadFlushBound = true;
    window.addEventListener('pagehide', flushActiveMatchPersistence);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushActiveMatchPersistence();
    });
  }
  if (activeMatchTimer) clearTimeout(activeMatchTimer);
  activeMatchTimer = setTimeout(() => {
    activeMatchTimer = null;
    flushActiveMatchPersistence();
  }, 420);
}

export interface BackupExportInput {
  players: PlayerProfile[];
  history: MatchHistoryItem[];
  savedGames: SavedGameEntry[];
  settings: AppSettings;
}

export function buildBackupJsonString(data: BackupExportInput): string {
  return JSON.stringify(
    {
      app: 'wicksy-darts',
      version: 2,
      exportedAt: new Date().toISOString(),
      ...data,
    },
    null,
    2
  );
}

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function exportBackupJson(data: BackupExportInput): Promise<{
  ok: boolean;
  method: 'share' | 'download' | 'clipboard' | 'cancelled' | 'error';
  filename: string;
}> {
  const payload = buildBackupJsonString(data);
  const filename = `wicksy-darts-backup-${new Date().toISOString().slice(0, 10)}.json`;

  if (Capacitor.isNativePlatform()) {
    try {
      const written = await Filesystem.writeFile({
        path: filename,
        data: payload,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({
        title: 'Wicksy Darts Backup',
        text: 'Save this Wicksy Darts backup file to Files or Google Drive.',
        url: written.uri,
        dialogTitle: 'Save Wicksy Darts Backup',
      });
      return { ok: true, method: 'share', filename };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || '');
      if (/cancel|abort|dismiss/i.test(msg)) {
        return { ok: false, method: 'cancelled', filename };
      }
      // Fallback: copy directly to clipboard if native plugin is missing or blocked
      const copied = await copyTextSafely(payload);
      if (copied) return { ok: true, method: 'clipboard', filename };
      return { ok: false, method: 'error', filename };
    }
  }

  try {
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, method: 'download', filename };
  } catch {
    const copied = await copyTextSafely(payload);
    if (copied) return { ok: true, method: 'clipboard', filename };
    return { ok: false, method: 'error', filename };
  }
}

export interface ParsedBackupPayload {
  players: PlayerProfile[] | null;
  history: MatchHistoryItem[] | null;
  savedGames: SavedGameEntry[] | null;
  settings: Partial<AppSettings> | null;
}

const VALID_THEME_IDS = new Set<string>(THEMES.map((t) => t.id));

function unwrapJsonValue(val: unknown): unknown {
  let current: unknown = val;
  for (let i = 0; i < 3; i++) {
    if (typeof current === 'string') {
      let trimmed = current.trim().replace(/^\uFEFF/, '');
      if (!trimmed) return null;
      if (trimmed.startsWith('```')) {
        trimmed = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
      }
      if (
        trimmed.length >= 2 &&
        trimmed.startsWith("'") &&
        trimmed.endsWith("'")
      ) {
        trimmed = trimmed.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, '\\');
      }
      try {
        current = JSON.parse(trimmed);
      } catch {
        return current;
      }
    }
  }
  return current;
}

function sanitizeImportedSettings(raw: unknown): Partial<AppSettings> | null {
  const obj = unwrapJsonValue(raw);
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const src = obj as Record<string, unknown>;
  const out: Partial<AppSettings> = {};

  if (typeof src.soundEnabled === 'boolean') out.soundEnabled = src.soundEnabled;
  if (typeof src.hapticsEnabled === 'boolean') out.hapticsEnabled = src.hapticsEnabled;
  if (typeof src.voiceEnabled === 'boolean') out.voiceEnabled = src.voiceEnabled;
  if (typeof src.keepScreenAwake === 'boolean') out.keepScreenAwake = src.keepScreenAwake;
  if (typeof src.killerAllowRegainLife === 'boolean') {
    out.killerAllowRegainLife = src.killerAllowRegainLife;
  }
  if (typeof src.killerSingleKillerOnly === 'boolean') {
    out.killerSingleKillerOnly = src.killerSingleKillerOnly;
  }
  if (typeof src.showTournamentBracket === 'boolean') {
    out.showTournamentBracket = src.showTournamentBracket;
  }
  if (typeof src.compactScoring === 'boolean') {
    out.compactScoring = src.compactScoring;
  }
  if (typeof src.victoryMusicEnabled === 'boolean') {
    out.victoryMusicEnabled = src.victoryMusicEnabled;
  }
  if (typeof src.victoryMusicVolume === 'number' && Number.isFinite(src.victoryMusicVolume)) {
    out.victoryMusicVolume = Math.max(0, Math.min(1, src.victoryMusicVolume));
  }
  if (typeof src.lowPowerMode === 'boolean') {
    out.lowPowerMode = src.lowPowerMode;
  }
  if (src.soundPack === 'custom') out.soundPack = 'custom';
  else if (src.soundPack === 'synth' || src.soundPack === 'original') out.soundPack = 'synth';

  if (typeof src.theme === 'string' && VALID_THEME_IDS.has(src.theme)) {
    out.theme = src.theme as ThemeId;
  }
  if (typeof src.gradientSpeed === 'number' && Number.isFinite(src.gradientSpeed)) {
    out.gradientSpeed = Math.max(0, Math.min(3, Math.round(src.gradientSpeed * 4) / 4));
  }
  if (src.inputMode !== undefined) {
    out.inputMode = 'keypad';
  }
  if (typeof src.voiceRate === 'number' && Number.isFinite(src.voiceRate)) {
    out.voiceRate = Math.max(0.85, Math.min(1.2, src.voiceRate));
  }
  if (typeof src.voiceVolume === 'number' && Number.isFinite(src.voiceVolume)) {
    out.voiceVolume = Math.max(0, Math.min(1, src.voiceVolume));
  }
  if (typeof src.voiceName === 'string') {
    const v = src.voiceName.toLowerCase();
    if (v === 'ryan' || v === 'thomas' || v === 'oliver') out.voiceName = v;
    else if (v === 'fenrir') out.voiceName = 'thomas';
    else if (v === 'puck') out.voiceName = 'oliver';
  }
  if (typeof src.defaultPlayerId === 'string' && src.defaultPlayerId.trim().length > 0) {
    out.defaultPlayerId = src.defaultPlayerId.trim().slice(0, 80);
  }

  return Object.keys(out).length > 0 ? out : null;
}

function normalizeImportedPlayers(arr: unknown[]): PlayerProfile[] {
  return arr
    .filter(
      (p): p is Partial<PlayerProfile> & { id: string | number; name: string } =>
        Boolean(
          p &&
            typeof p === 'object' &&
            (typeof (p as Record<string, unknown>).id === 'string' ||
              typeof (p as Record<string, unknown>).id === 'number') &&
            typeof (p as Record<string, unknown>).name === 'string'
        )
    )
    .map((p) =>
      ensurePlayerSchema({
        ...p,
        id: String(p.id),
        color: typeof p.color === 'string' ? p.color : '#10b981',
      })
    );
}

export function parseBackupPayload(rawText: string): ParsedBackupPayload {
  const parsedRoot = unwrapJsonValue(rawText);
  if (Array.isArray(parsedRoot)) {
    const players = normalizeImportedPlayers(parsedRoot);
    if (players.length === 0) {
      throw new Error('No player profiles found in array.');
    }
    return {
      players,
      history: null,
      savedGames: null,
      settings: null,
    };
  }
  if (!parsedRoot || typeof parsedRoot !== 'object') {
    throw new Error('Invalid JSON: expected a Wicksy Darts backup file.');
  }
  const root = parsedRoot as Record<string, unknown>;

  const rawPlayers = unwrapJsonValue(
    root.players ?? root[STORAGE_KEYS.PLAYERS] ?? root['darts_pro_players_v1']
  );
  const rawHistory = unwrapJsonValue(
    root.history ?? root[STORAGE_KEYS.HISTORY] ?? root['darts_pro_history_v1']
  );
  const rawSaved = unwrapJsonValue(root.savedGames ?? root[STORAGE_KEYS.SAVED_GAMES]);
  const rawSettings = root.settings ?? root[STORAGE_KEYS.SETTINGS];

  const players = Array.isArray(rawPlayers) ? normalizeImportedPlayers(rawPlayers) : null;

  const history = Array.isArray(rawHistory)
    ? rawHistory.filter(
        (h): h is MatchHistoryItem =>
          Boolean(h && typeof h === 'object' && typeof h.id === 'string' && typeof h.mode === 'string')
      )
    : null;

  const savedGames = Array.isArray(rawSaved)
    ? rawSaved.filter(
        (s): s is SavedGameEntry =>
          Boolean(s && typeof s === 'object' && typeof s.id === 'string' && s.matchData)
      )
    : null;

  const settings = sanitizeImportedSettings(rawSettings);

  if (!players?.length && !history?.length && !savedGames?.length && !settings) {
    throw new Error('No players, match history, saved games, or settings found in backup.');
  }

  return {
    players: players && players.length > 0 ? players : null,
    history,
    savedGames,
    settings,
  };
}

export function mergeBackupData(
  current: {
    players: PlayerProfile[];
    history: MatchHistoryItem[];
    savedGames: SavedGameEntry[];
    settings: AppSettings;
  },
  incoming: ParsedBackupPayload,
  mode: 'replace' | 'merge'
): {
  players: PlayerProfile[];
  history: MatchHistoryItem[];
  savedGames: SavedGameEntry[];
  settings: AppSettings;
} {
  if (mode === 'replace') {
    return {
      players: incoming.players ?? current.players,
      history: incoming.history ?? current.history,
      savedGames: incoming.savedGames ?? current.savedGames,
      settings: incoming.settings ? { ...current.settings, ...incoming.settings } : current.settings,
    };
  }

  const playerMap = new Map<string, PlayerProfile>();
  for (const p of current.players) {
    playerMap.set(p.id, p);
  }
  for (const p of incoming.players ?? []) {
    const existing = playerMap.get(p.id);
    if (!existing || p.gamesPlayed >= existing.gamesPlayed) {
      playerMap.set(p.id, p);
    }
  }

  const historyMap = new Map<string, MatchHistoryItem>();
  for (const h of current.history) historyMap.set(h.id, h);
  for (const h of incoming.history ?? []) historyMap.set(h.id, h);
  const mergedHistory = Array.from(historyMap.values())
    .sort((a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0))
    .slice(0, 300);

  const savedMap = new Map<string, SavedGameEntry>();
  for (const s of current.savedGames) savedMap.set(s.id, s);
  for (const s of incoming.savedGames ?? []) savedMap.set(s.id, s);

  return {
    players: Array.from(playerMap.values()),
    history: mergedHistory,
    savedGames: Array.from(savedMap.values()),
    settings: incoming.settings ? { ...current.settings, ...incoming.settings } : current.settings,
  };
}

