import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import {
  Award,
  BarChart3,
  Cast,
  Clock,
  Crosshair,
  Download,
  RotateCcw,
  Save,
  Scale,
  Settings,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  type AppUpdateInfo,
  applyInAppWebUpdate,
  checkForAppUpdate,
  dismissUpdateVersion,
  isNativeAndroidApp,
  notifyOtaReady,
} from './appUpdate';
import { APP_VERSION } from './appVersion';
import { buildCamdenTitle } from './camden';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  type ClubInfo,
  type ClubMemberInfo,
  type ClubPlayerDoc,
  type QueuedClubUpload,
  type SavedClubEntry,
  clearClubOutboxForClub,
  clubPlayerDocToProfile,
  createSharedClub,
  deleteClubMatch,
  deleteClubPlayer,
  deleteClubPracticeSession,
  enqueueClubMatch,
  enqueueClubPractice,
  flushClubOutbox,
  getCachedClubSnapshot,
  getClubOutbox,
  getOrCreateDeviceId,
  getSavedClubId,
  getSavedClubsList,
  getSavedDeviceName,
  hydrateCachedClubSnapshot,
  hydrateClubOutbox,
  hydrateDurableClubState,
  joinSharedClub,
  leaveSharedClub,
  normalizeClubCodeInput,
  pushLocalDataToClub,
  reassignClubPracticePlayer,
  reclaimClubOwner,
  removeClubMember,
  removeClubOutboxItems,
  removeSavedClub,
  restoreClubMatch,
  restoreClubPlayer,
  sanitizeId,
  saveCachedClubSnapshot,
  saveDeviceName,
  softDeleteClubMatch,
  softDeleteClubPlayer,
  updateClubMatch,
  updateClubPlayerOrder,
  upsertClubPlayer,
  upsertSavedClub,
} from './clubSync';
import { db, handleFirestoreError, OperationType } from './firebase';
import { getNewlyUnlockedBadges } from './achievements';
import { type DartImpactKind, isBedAndBreakfastTurn, normalizeAnnouncerVoice, SoundFX, type TurnDartLike, VoiceCaller } from './audio';
import { ALL_DOUBLE_OPTIONS } from './checkouts';
import { CelebrationBurst, CelebrationOverlay } from './components/CelebrationOverlay';
import { HandicapBadge } from './components/HandicapBadge';
import { LaunchSplash } from './components/LaunchSplash';
import { MatchView } from './components/MatchView';
import { Modal } from './components/Modal';
import { RecentlyDeletedModal } from './components/RecentlyDeletedModal';
import { PlayView } from './components/PlayView';
import { ToastBanner, type ToastMessage } from './components/ToastBanner';

const loadHistoryView = () => import('./components/HistoryView');
const loadPlayersView = () => import('./components/PlayersView');
const loadSettingsView = () => import('./components/SettingsView');
const loadStatsView = () => import('./components/StatsView');

const ClubSyncModal = lazy(() =>
  import('./components/ClubSyncModal').then((m) => ({ default: m.ClubSyncModal }))
);
const CastTvModal = lazy(() =>
  import('./components/CastTvModal').then((m) => ({ default: m.CastTvModal }))
);
const HistoryView = lazy(() =>
  loadHistoryView().then((m) => ({ default: m.HistoryView }))
);
const LogPastCamdenModal = lazy(() =>
  import('./components/LogPastCamdenModal').then((m) => ({ default: m.LogPastCamdenModal }))
);
const MatchStatsDrawer = lazy(() =>
  import('./components/MatchStatsDrawer').then((m) => ({ default: m.MatchStatsDrawer }))
);
const PlayersView = lazy(() =>
  loadPlayersView().then((m) => ({ default: m.PlayersView }))
);
const PracticeArena = lazy(() =>
  import('./components/PracticeArena').then((m) => ({ default: m.PracticeArena }))
);
const SettingsView = lazy(() =>
  loadSettingsView().then((m) => ({ default: m.SettingsView }))
);
const StatsView = lazy(() =>
  loadStatsView().then((m) => ({ default: m.StatsView }))
);
const TvScoreboardView = lazy(() =>
  import('./components/TvScoreboardView').then((m) => ({ default: m.TvScoreboardView }))
);
import {
  countActiveTvViewers,
  generateShortRoomCode,
  getClubTvRoomCode,
  normalizeRoomCode,
  publishTvCastRoomState,
  sendTvViewerHeartbeat,
  stripMatchForSync,
  subscribeTvCastRoom,
  type TvCastRoomDoc,
} from './liveRooms';
import {
  type ActivePracticeConfig,
  clearPracticeHistoryFromStore,
  computePracticeBestsFromSessions,
  deletePracticeSessionFromStore,
  deleteSavedPracticeFromStore,
  isActivePracticeKind,
  loadActivePracticeDraft,
  loadPracticeStore,
  persistActivePracticeDraft,
  type PracticeSessionRecord,
  type PracticeStore,
  reassignPracticeSessionPlayer,
  recordPracticeSession,
  savePracticeProgressToStore,
  type SavedPracticeEntry,
} from './practice';
import { useWakeLock } from './hooks/useWakeLock';
import {
  ALL_MODE_META,
  AVATAR_COLORS,
  CHECKOUTS,
  isHeatmapMode,
  STORAGE_KEYS,
} from './constants';
import {
  advanceTournamentWithWinner,
  buildAllVirtualPlayersFromHistory,
  buildVirtualPlayerFromHistory,
  createMatchState,
  createTournament,
  formatGolfRel,
  getActiveThrowerName,
  getGolfActivePlayers,
  getHeatmapModeLabel,
  getSavedGameLabel,
  isMatchHandicapped,
  matchHasHandicap,
  mergeHitMaps,
  recordDartToHitMap,
} from './engine';
import {
  getCpuProfile,
  pickCpuBermudaDart,
  pickCpuBobs27Dart,
  pickCpuClockDart,
  pickCpuCricketDart,
  pickCpuGolfDart,
  pickCpuGolfHoleStrokes,
  pickCpuKillerDart,
  pickCpuScramDart,
  pickCpuShanghaiDart,
  pickCpuX01Dart,
} from './cpu';
import {
  buildBackupJsonString,
  copyTextSafely,
  createEmptyHitMap,
  createEmptyStats,
  ensurePlayerSchema,
  exportBackupJson,
  loadInitialData,
  loadTrashBin,
  mergeBackupData,
  parseBackupPayload,
  persistActiveMatch,
  persistHistory,
  persistPlayers,
  persistSavedGames,
  persistSettings,
  persistTrashBin,
  pruneExpiredTrash,
  schedulePersistActiveMatch,
  TRASH_RETENTION_MS,
  vaultRead,
} from './storage';
import type {
  AppSettings,
  CricketMatchState,
  ExtraMatchState,
  GolfMatchState,
  HeatmapFilterMode,
  HistoryScoreboardRow,
  KillerMatchState,
  MatchHistoryItem,
  MatchSetup,
  MatchState,
  MatchVictoryPayload,
  PlayerProfile,
  PreferredDouble,
  SavedGameEntry,
  TabId,
  TournamentState,
  TrashBin,
  TrashedMatchItem,
  TrashedPlayerItem,
  TvCastPayload,
  TvCelebrationPayload,
  TvDartEventPayload,
  X01MatchState,
} from './types';

function deepClone<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      // Fallback below for older WebViews or non-cloneable values
    }
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function cloneMatchForUpdate<T extends MatchState>(curr: T): T {
  const { undoStack: _ignored, ...rest } = curr;
  const cloned = deepClone(rest) as T;
  cloned.undoStack = [];
  return cloned;
}

function isLocalServerRelayAvailable(): boolean {
  if (isNativeAndroidApp()) return false;
  if (typeof window === 'undefined') return false;
  return !['file:', 'capacitor:', 'app:', 'ionic:'].includes(window.location.protocol);
}

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'play', label: 'Play', icon: Crosshair },
  { id: 'players', label: 'Players', icon: Users },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const initialRef = useRef<ReturnType<typeof loadInitialData> | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadInitialData();
  }

  const [players, setPlayers] = useState<PlayerProfile[]>(initialRef.current.players);
  const [history, setHistory] = useState<MatchHistoryItem[]>(initialRef.current.history);
  const [savedGames, setSavedGames] = useState<SavedGameEntry[]>(initialRef.current.savedGames);
  const [settings, setSettings] = useState<AppSettings>(initialRef.current.settings);
  const [match, setMatch] = useState<MatchState | null>(initialRef.current.activeMatch);
  const [activeTab, setActiveTab] = useState<TabId>('play');
  const [tabDir, setTabDir] = useState<1 | -1>(1);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const pendingScrollTopRef = useRef(false);

  // Preload lazy tab views in the background so switching tabs never flashes blank
  useEffect(() => {
    const preload = () => {
      void loadPlayersView();
      void loadStatsView();
      void loadHistoryView();
      void loadSettingsView();
    };
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const id = (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback: (id: number) => void }).requestIdleCallback(preload, { timeout: 1200 });
      return () => {
        (window as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(id);
      };
    }
    const timer = setTimeout(preload, 350);
    return () => clearTimeout(timer);
  }, []);
  const [historyScope, setHistoryScope] = useState<'matches' | 'practice'>('matches');
  const [statsOpenHallToken, setStatsOpenHallToken] = useState<number>(0);
  const [practiceTrendsFocus, setPracticeTrendsFocus] = useState<{
    token: number;
    mode: ActivePracticeConfig['kind'];
    playerId?: string;
  } | null>(null);
  const [logPastCamdenOpen, setLogPastCamdenOpen] = useState<boolean>(false);
  const [playHubTab, setPlayHubTab] = useState<'match' | 'practice'>('match');
  const [practiceStore, setPracticeStore] = useState<PracticeStore>(() => loadPracticeStore());
  const [activePractice, setActivePractice] = useState<{
    id: number;
    saveId: string;
    config: ActivePracticeConfig;
    initialSave?: SavedPracticeEntry | null;
  } | null>(() => {
    if (initialRef.current?.activeMatch) return null;
    const draft = loadActivePracticeDraft();
    if (!draft) return null;
    return {
      id: Date.now(),
      saveId: draft.id,
      config: draft.config,
      initialSave: draft,
    };
  });
  const livePracticeDraftRef = useRef<SavedPracticeEntry | null>(
    !initialRef.current?.activeMatch ? loadActivePracticeDraft() : null
  );
  const [hasLivePracticeProgress, setHasLivePracticeProgress] = useState<boolean>(() =>
    Boolean(!initialRef.current?.activeMatch && loadActivePracticeDraft())
  );
  const [tournament, setTournament] = useState<TournamentState | null>(null);

  const isTvStandalone = useMemo(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('view') === 'tv',
    []
  );

  const [showSplash, setShowSplash] = useState<boolean>(
    () => !isTvStandalone && !initialRef.current?.settings.lowPowerMode
  );
  const [splashRevealing, setSplashRevealing] = useState<boolean>(
    () => isTvStandalone || Boolean(initialRef.current?.settings.lowPowerMode)
  );
  const handleSplashExitStart = useCallback(() => {
    setSplashRevealing(true);
  }, []);
  const handleSplashComplete = useCallback(() => {
    setSplashRevealing(true);
    setShowSplash(false);
  }, []);
  const [availableUpdate, setAvailableUpdate] = useState<AppUpdateInfo | null>(null);
  const [otaUpdating, setOtaUpdating] = useState(false);
  const [otaProgress, setOtaProgress] = useState(0);
  const [otaError, setOtaError] = useState<string | null>(null);

  const [tvRoom, setTvRoom] = useState<string>(() => {
    if (typeof window === 'undefined') return 'MAIN01';
    const paramRoom = new URLSearchParams(window.location.search).get('room');
    const cleanParam = paramRoom ? normalizeRoomCode(paramRoom) : '';
    if (cleanParam.length >= 4) return cleanParam;
    try {
      const saved = window.localStorage.getItem('wicksy_tv_room');
      const cleanSaved = saved ? normalizeRoomCode(saved) : '';
      if (cleanSaved.length >= 4) return cleanSaved;
      const code = generateShortRoomCode(6);
      window.localStorage.setItem('wicksy_tv_room', code);
      return code;
    } catch {
      return 'MAIN01';
    }
  });
  const [useClubTv, setUseClubTv] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem('wicksy_use_club_tv');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [setup, setSetup] = useState<MatchSetup>(() => ({
    mode: 'x01',
    clockBullDoubleOnly: false,
    clockDoubleTripleSkips: true,
    clockContinueOnThree: false,
    shanghaiMaxRounds: 7,
    bermudaVariant: 'classic',
    x01Score: 501,
    doubleOut: true,
    doubleIn: false,
    legsToWin: 1,
    setsToWin: 1,
    golfInputMode: 'hole',
    killerLives: 3,
    cpuEnabled: false,
    cpuDifficulty: 'medium',
    selectedPlayerIds: initialRef.current!.players.slice(0, 2).map((p) => p.id),
    x01Handicaps: {},
    cricketHandicaps: {},
    killerHandicaps: {},
    golfHandicaps: {},
    clockHandicaps: {},
    shanghaiHandicaps: {},
    bobs27Handicaps: {},
    bermudaHandicaps: {},
    scramHandicaps: {},
    teamMode: false,
    teamNames: ['Team 1', 'Team 2'],
    teamAssignments: {},
    rematchAlternateStarter: true,
    camdenClassic: false,
    camdenYear: new Date().getFullYear(),
    camdenBull25Allowed: false,
    camdenTiers: {},
  }));

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [burst, setBurst] = useState<CelebrationBurst | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastSeqRef = useRef(0);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cpuTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Modals
  const [playerModal, setPlayerModal] = useState<{ open: boolean; editing: PlayerProfile | null }>({
    open: false,
    editing: null,
  });
  const [playerNameInput, setPlayerNameInput] = useState('');
  const [playerColorInput, setPlayerColorInput] = useState<string>(AVATAR_COLORS[0]);
  const [playerDoubleInput, setPlayerDoubleInput] = useState<PreferredDouble>('any');

  const [confirmDeletePlayer, setConfirmDeletePlayer] = useState<PlayerProfile | null>(null);
  const [confirmQuitOpen, setConfirmQuitOpen] = useState(false);
  const [confirmPracticeQuitOpen, setConfirmPracticeQuitOpen] = useState(false);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [confirmClearPractice, setConfirmClearPractice] = useState(false);
  const [practiceSwitchOpen, setPracticeSwitchOpen] = useState(false);
  const [confirmResetStats, setConfirmResetStats] = useState(false);
  const [victory, setVictory] = useState<MatchVictoryPayload | null>(null);
  const [matchStatsOpen, setMatchStatsOpen] = useState(false);
  const [matchStatsFocusId, setMatchStatsFocusId] = useState<string | null>(null);
  const [tvOverlayOpen, setTvOverlayOpen] = useState(false);
  const [castModalOpen, setCastModalOpen] = useState(false);
  const [tvViewers, setTvViewers] = useState(0);
  const [tvWatchRoomCode, setTvWatchRoomCode] = useState<string | null>(null);
  const [remoteTvDoc, setRemoteTvDoc] = useState<TvCastRoomDoc | null>(null);
  const [hostTvDoc, setHostTvDoc] = useState<TvCastRoomDoc | null>(null);
  const [tvLastCelebration, setTvLastCelebration] = useState<TvCelebrationPayload | null>(null);
  const [tvLastDartEvent, setTvLastDartEvent] = useState<TvDartEventPayload | null>(null);
  const [tvPayload, setTvPayload] = useState<TvCastPayload>({
    updatedAt: 0,
    label: 'Wicksy Darts',
    match: null,
    recentWinner: null,
    celebration: null,
    dartEvent: null,
  });
  const [tvRecentWinner, setTvRecentWinner] = useState<{
    name: string;
    color: string;
    summary: string;
    mode: string;
  } | null>(null);

  const lastMatchOrderRef = useRef<string[]>([]);
  const lastFinishRollbackRef = useRef<{
    historyEntryId: string;
    prevPlayers: PlayerProfile[];
    prevHistory: MatchHistoryItem[];
    prevSavedGames: SavedGameEntry[];
    prevTournament: TournamentState | null;
    clubId: string | null;
    uploadPromise: Promise<void> | null;
    cancelled?: boolean;
  } | null>(null);
  const lastPracticeRollbackRef = useRef<{
    sessionId: string;
    extraSessionIds: string[];
    prevStore: PracticeStore;
    clubId: string | null;
    uploadPromise: Promise<void> | null;
    cancelled?: boolean;
  } | null>(null);
  const tvSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tvChannelRef = useRef<BroadcastChannel | null>(null);
  const firestoreTvTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tvPublishedOnceRef = useRef<boolean>(false);

  const pendingFeedbackRef = useRef<{
    eventId: number;
    dartImpact?: DartImpactKind;
    cheer?: 'small' | 'big' | 'max';
    sfx?: TvDartEventPayload['sfx'];
    voiceText?: string;
    voicePriority?: 'normal' | 'high';
    voiceClipKey?: string | null;
    scoreVal?: number;
    burstHeadline?: string;
    burstSub?: string;
    burstTone?: 'gold' | 'accent' | 'danger';
  } | null>(null);

  // Account-free Shared Club Sync state (backed by local device ID + Firestore club code)
  const [deviceId, setDeviceId] = useState<string>(() => getOrCreateDeviceId());
  const [deviceName, setDeviceName] = useState<string>(() => getSavedDeviceName());
  const [activeClubId, setActiveClubId] = useState<string>(() => getSavedClubId());
  const [savedClubs, setSavedClubs] = useState<SavedClubEntry[]>(() => getSavedClubsList());
  const [clubOutbox, setClubOutbox] = useState<QueuedClubUpload[]>(() => getClubOutbox());
  const [activeClub, setActiveClub] = useState<ClubInfo | null>(() => {
    const cid = getSavedClubId();
    return cid ? getCachedClubSnapshot(cid)?.club ?? null : null;
  });
  const [clubMembers, setClubMembers] = useState<ClubMemberInfo[]>([]);
  const [clubPlayerDocs, setClubPlayerDocs] = useState<ClubPlayerDoc[]>(() => {
    const cid = getSavedClubId();
    return cid ? getCachedClubSnapshot(cid)?.players ?? [] : [];
  });
  const [clubMatches, setClubMatches] = useState<Array<MatchHistoryItem & { recordedByUid?: string }>>([]);
  const [clubPracticeSessions, setClubPracticeSessions] = useState<
    Array<PracticeSessionRecord & { recordedByUid?: string }>
  >([]);
  const [clubLoaded, setClubLoaded] = useState<boolean>(() => {
    const cid = getSavedClubId();
    return Boolean(cid && getCachedClubSnapshot(cid));
  });
  const [clubUnavailable, setClubUnavailable] = useState(false);
  const [clubSyncOpen, setClubSyncOpen] = useState(false);
  const [clubBusy, setClubBusy] = useState(false);
  const [pendingClubCode, setPendingClubCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const raw = new URLSearchParams(window.location.search).get('club');
    return raw ? normalizeClubCodeInput(raw) : '';
  });

  const isClubMode = Boolean(activeClubId && activeClub && clubLoaded);
  const isClubOwner = !isClubMode || (Boolean(activeClub?.ownerUid) && activeClub?.ownerUid === deviceId);

  const [trashBin, setTrashBin] = useState<TrashBin>(() => loadTrashBin());
  const [trashModalState, setTrashModalState] = useState<{
    open: boolean;
    scope: 'matches' | 'players';
  }>({ open: false, scope: 'matches' });

  const activeClubPlayerDocs = useMemo(
    () => clubPlayerDocs.filter((cp) => !cp.deletedAt),
    [clubPlayerDocs]
  );

  const pendingOutboxForClub = useMemo(
    () => (activeClubId ? clubOutbox.filter((q) => q.clubId === activeClubId) : []),
    [activeClubId, clubOutbox]
  );

  const activeClubMatches = useMemo(() => {
    const base = clubMatches.filter((m) => !m.deletedAt);
    const queuedMatches = pendingOutboxForClub
      .filter((q): q is Extract<QueuedClubUpload, { kind: 'match' }> => q.kind === 'match')
      .map((q) => q.payload);
    if (queuedMatches.length === 0) return base;
    const seenIds = new Set(clubMatches.map((m) => sanitizeId(m.id, 80)));
    const extra = queuedMatches.filter((m) => !seenIds.has(sanitizeId(m.id, 80)));
    if (extra.length === 0) return base;
    return [...extra, ...base].sort(
      (a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0)
    );
  }, [clubMatches, pendingOutboxForClub]);

  const syncedClubPlayers = useMemo(() => {
    const order = activeClub?.playerOrder;
    const orderedDocs =
      Array.isArray(order) && order.length > 0
        ? [...activeClubPlayerDocs].sort((a, b) => {
            const idxA = order.indexOf(a.id);
            const idxB = order.indexOf(b.id);
            if (idxA === -1 && idxB === -1) return 0;
            if (idxA === -1) return 1;
            if (idxB === -1) return -1;
            return idxA - idxB;
          })
        : activeClubPlayerDocs;
    return buildAllVirtualPlayersFromHistory(
      orderedDocs.map((cp) => clubPlayerDocToProfile(cp)),
      activeClubMatches
    );
  }, [activeClubPlayerDocs, activeClubMatches, activeClub?.playerOrder]);

  const activePlayers = isClubMode ? syncedClubPlayers : players;
  const activeHistory = isClubMode ? activeClubMatches : history;

  const trashedMatches = useMemo<TrashedMatchItem[]>(() => {
    const now = Date.now();
    if (isClubMode) {
      return clubMatches
        .filter((m) => typeof m.deletedAt === 'number' && now - m.deletedAt < TRASH_RETENTION_MS)
        .sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0))
        .map((m) => ({ item: m, deletedAt: m.deletedAt! }));
    }
    return pruneExpiredTrash(trashBin, now).matches.sort((a, b) => b.deletedAt - a.deletedAt);
  }, [isClubMode, clubMatches, trashBin]);

  const trashedPlayers = useMemo<TrashedPlayerItem[]>(() => {
    const now = Date.now();
    if (isClubMode) {
      return clubPlayerDocs
        .filter((cp) => typeof cp.deletedAt === 'number' && now - cp.deletedAt < TRASH_RETENTION_MS)
        .sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0))
        .map((cp) => ({
          player: buildVirtualPlayerFromHistory(clubPlayerDocToProfile(cp), activeClubMatches),
          deletedAt: cp.deletedAt!,
        }));
    }
    return pruneExpiredTrash(trashBin, now).players.sort((a, b) => b.deletedAt - a.deletedAt);
  }, [isClubMode, clubPlayerDocs, activeClubMatches, trashBin]);
  const activePracticeSessions = useMemo(() => {
    const source = isClubMode ? clubPracticeSessions : practiceStore.sessions;
    const base = source.filter((s) => isActivePracticeKind(s.kind));
    if (!isClubMode) return base;
    const queuedPractice = pendingOutboxForClub
      .filter((q): q is Extract<QueuedClubUpload, { kind: 'practice' }> => q.kind === 'practice')
      .map((q) => q.payload)
      .filter((s) => isActivePracticeKind(s.kind));
    if (queuedPractice.length === 0) return base;
    const seenIds = new Set(base.map((s) => sanitizeId(s.id, 80)));
    const extra = queuedPractice.filter((s) => !seenIds.has(sanitizeId(s.id, 80)));
    if (extra.length === 0) return base;
    return [...extra, ...base].sort(
      (a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0)
    );
  }, [isClubMode, clubPracticeSessions, practiceStore.sessions, pendingOutboxForClub]);
  const activePracticeBestsByPlayer = useMemo(
    () => computePracticeBestsFromSessions(activePracticeSessions),
    [activePracticeSessions]
  );
  const activePracticeStoreView = useMemo<PracticeStore>(
    () => ({
      sessions: activePracticeSessions,
      bestsByPlayer: activePracticeBestsByPlayer,
      savedPractices: practiceStore.savedPractices ?? [],
    }),
    [activePracticeSessions, activePracticeBestsByPlayer, practiceStore.savedPractices]
  );

  // Refs for latest state inside CPU timer callbacks & match completion handlers
  const matchRef = useRef<MatchState | null>(match);
  matchRef.current = match;
  const playersRef = useRef<PlayerProfile[]>(activePlayers);
  playersRef.current = activePlayers;
  const historyRef = useRef<MatchHistoryItem[]>(activeHistory);
  historyRef.current = activeHistory;
  const savedGamesRef = useRef<SavedGameEntry[]>(savedGames);
  savedGamesRef.current = savedGames;
  const settingsRef = useRef<AppSettings>(settings);
  settingsRef.current = settings;
  const tournamentRef = useRef<TournamentState | null>(tournament);
  tournamentRef.current = tournament;
  const isClubModeRef = useRef(isClubMode);
  isClubModeRef.current = isClubMode;
  const activeClubIdRef = useRef(activeClubId);
  activeClubIdRef.current = activeClubId;
  const deviceIdRef = useRef(deviceId);
  deviceIdRef.current = deviceId;
  const practiceStoreRef = useRef(practiceStore);
  practiceStoreRef.current = practiceStore;

  const effectiveTvRoom = useMemo(() => {
    if (isTvStandalone) return tvRoom;
    if (isClubMode && activeClubId && useClubTv) {
      return getClubTvRoomCode(activeClubId) || tvRoom;
    }
    return tvRoom;
  }, [isTvStandalone, tvRoom, isClubMode, activeClubId, useClubTv]);

  const combinedTvViewers = useMemo(() => {
    const fsCount = countActiveTvViewers(hostTvDoc?.viewers);
    return Math.max(tvViewers, fsCount);
  }, [tvViewers, hostTvDoc?.viewers]);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const showToast = useCallback((msg: string, isError = false) => {
    const durationMs = isError ? 3200 : 2500;
    toastSeqRef.current += 1;
    setToast({ id: toastSeqRef.current, msg, isError, durationMs });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), durationMs);
  }, []);

  const runUpdateCheck = useCallback(
    async (manual = false, repoOverride?: string) => {
      const res = await checkForAppUpdate({
        repoOverride,
        ignoreDismissed: manual,
      });
      if (res.status === 'update_available' && res.update) {
        setOtaUpdating(false);
        setOtaProgress(0);
        setOtaError(null);
        setAvailableUpdate(res.update);
        if (manual) showToast(`Update found: v${res.update.version}`);
      } else if (manual) {
        if (res.status === 'unconfigured') {
          showToast('Enter a GitHub repo (e.g. user/repo) first', true);
        } else if (res.status === 'error') {
          showToast(res.errorMessage || 'Update check failed', true);
        } else {
          showToast(`You're up to date (v${APP_VERSION})`);
        }
      }
    },
    [showToast]
  );

  useEffect(() => {
    notifyOtaReady();
  }, []);

  useEffect(() => {
    if (isTvStandalone) return;
    const t = setTimeout(() => {
      void runUpdateCheck(false);
    }, 1800);
    return () => clearTimeout(t);
  }, [isTvStandalone, runUpdateCheck]);

  const handleToggleUseClubTv = useCallback((nextUseClub: boolean) => {
    setUseClubTv(nextUseClub);
    try {
      window.localStorage.setItem('wicksy_use_club_tv', String(nextUseClub));
    } catch {
      // ignore
    }
  }, []);

  const handleRegenerateTvRoom = useCallback(() => {
    const next = generateShortRoomCode(6);
    setTvRoom(next);
    try {
      window.localStorage.setItem('wicksy_tv_room', next);
    } catch {
      // ignore
    }
    showToast(`New TV code: ${next}`);
  }, [showToast]);

  const triggerBurst = useCallback(
    (headline: string, subtitle?: string, tone: CelebrationBurst['tone'] = 'accent') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setBurst({ id, headline, subtitle, tone });
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
      burstTimerRef.current = setTimeout(() => setBurst(null), 1550);

      setTvLastCelebration({
        id,
        headline,
        subtitle,
        tone,
        timestamp: Date.now(),
      });
      if (pendingFeedbackRef.current) {
        pendingFeedbackRef.current.burstHeadline = headline;
        pendingFeedbackRef.current.burstSub = subtitle;
        pendingFeedbackRef.current.burstTone = tone;
      }
    },
    []
  );

  const triggerShake = useCallback(() => {
    setShakeKey((k) => k + 1);
  }, []);

  const beginFeedbackCycle = useCallback(() => {
    pendingFeedbackRef.current = {
      eventId: Date.now() + Math.floor(Math.random() * 10000),
    };
  }, []);

  const emitImpact = useCallback((impact: DartImpactKind) => {
    SoundFX.dartThud(impact);
    if (pendingFeedbackRef.current) {
      pendingFeedbackRef.current.dartImpact = impact;
    }
  }, []);

  const emitCheer = useCallback((cheer: 'small' | 'big' | 'max') => {
    SoundFX.crowdCheer(cheer);
    if (pendingFeedbackRef.current) {
      pendingFeedbackRef.current.cheer = cheer;
    }
  }, []);

  const emitSfx = useCallback((sfx: NonNullable<TvDartEventPayload['sfx']>) => {
    if (sfx === 'max180') SoundFX.max180();
    else if (sfx === 'win') SoundFX.win();
    else if (sfx === 'bust') SoundFX.bust();
    else if (sfx === 'holeInOne') SoundFX.holeInOne();
    else if (sfx === 'birdie') SoundFX.birdie();
    else if (sfx === 'par') SoundFX.par();
    else if (sfx === 'bogey') SoundFX.bogey();
    if (pendingFeedbackRef.current) {
      pendingFeedbackRef.current.sfx = sfx;
    }
  }, []);

  const emitScoreVoice = useCallback(
    (points: number, turnDarts?: ReadonlyArray<TurnDartLike>) => {
      if (turnDarts && isBedAndBreakfastTurn(turnDarts)) {
        VoiceCaller.announceBedAndBreakfast();
        if (pendingFeedbackRef.current) {
          pendingFeedbackRef.current.voiceText = 'Bed and breakfast!';
          pendingFeedbackRef.current.voicePriority = 'normal';
          pendingFeedbackRef.current.voiceClipKey = 'bed_and_breakfast';
        }
        return;
      }
      VoiceCaller.announceScore(points);
      if (pendingFeedbackRef.current) {
        pendingFeedbackRef.current.scoreVal = points;
        pendingFeedbackRef.current.voicePriority = points >= 140 ? 'high' : 'normal';
      }
    },
    []
  );

  const emitCalloutVoice = useCallback(
    (phrase: string, priority: 'normal' | 'high' = 'normal', clipKey?: string | null) => {
      VoiceCaller.announceCallout(phrase, priority, clipKey);
      if (pendingFeedbackRef.current) {
        pendingFeedbackRef.current.voiceText = phrase;
        pendingFeedbackRef.current.voicePriority = priority;
        pendingFeedbackRef.current.voiceClipKey = clipKey;
      }
    },
    []
  );

  const emitBustVoice = useCallback((resetScore: number) => {
    VoiceCaller.announceBust(resetScore);
    if (pendingFeedbackRef.current) {
      pendingFeedbackRef.current.voiceText = `Bust! No score! Back to ${resetScore}.`;
      pendingFeedbackRef.current.voicePriority = 'high';
      pendingFeedbackRef.current.voiceClipKey = 'bust';
    }
  }, []);

  const emitLegWonVoice = useCallback((playerName: string, checkoutScore?: number) => {
    VoiceCaller.announceLegWon(playerName, checkoutScore);
    if (pendingFeedbackRef.current) {
      pendingFeedbackRef.current.voiceText =
        checkoutScore && checkoutScore >= 100
          ? `Game shot! Brilliant ${checkoutScore} checkout by ${playerName}!`
          : `Game shot! ${playerName} takes the leg!`;
      pendingFeedbackRef.current.voicePriority = 'high';
      pendingFeedbackRef.current.voiceClipKey = 'leg_won';
    }
  }, []);

  const emitSetWonVoice = useCallback((playerName: string) => {
    VoiceCaller.announceSetWon(playerName);
    if (pendingFeedbackRef.current) {
      pendingFeedbackRef.current.voiceText = `Game shot, and the set! ${playerName}!`;
      pendingFeedbackRef.current.voicePriority = 'high';
      pendingFeedbackRef.current.voiceClipKey = 'set_won';
    }
  }, []);

  const consumeFeedbackAsEvent = useCallback(() => {
    const fb = pendingFeedbackRef.current;
    pendingFeedbackRef.current = null;
    if (!fb) return null;

    const now = Date.now();
    setTvLastDartEvent({
      id: fb.eventId,
      dartImpact: fb.dartImpact,
      cheer: fb.cheer,
      sfx: fb.sfx,
      voiceText: fb.voiceText,
      voicePriority: fb.voicePriority,
      voiceClipKey: fb.voiceClipKey,
      scoreVal: fb.scoreVal,
      timestamp: now,
    });

    return {
      id: fb.eventId,
      dartImpact: fb.dartImpact,
      cheer: fb.cheer,
    };
  }, []);

  const handleDeletePracticeSession = useCallback(
    (id: string) => {
      if (activeClubId && (isClubMode || clubOutbox.some((q) => q.clubId === activeClubId && sanitizeId(q.id, 80) === sanitizeId(id, 80)))) {
        const queuedMatch = clubOutbox.some(
          (q) => q.clubId === activeClubId && q.kind === 'practice' && sanitizeId(q.id, 80) === sanitizeId(id, 80)
        );
        if (queuedMatch) {
          setClubOutbox(removeClubOutboxItems(activeClubId, [id]));
        }
        deleteClubPracticeSession(activeClubId, id)
          .then(() => showToast('Practice session deleted from club'))
          .catch(() => {
            if (queuedMatch) {
              showToast('Offline practice session removed');
            } else {
              showToast('Could not delete practice session', true);
            }
          });
        return;
      }
      setPracticeStore((prev) => deletePracticeSessionFromStore(prev, id));
      showToast('Practice session deleted');
    },
    [isClubMode, activeClubId, clubOutbox, showToast]
  );

  const handleReassignPracticeSession = useCallback(
    (sessionId: string, newPlayer: PlayerProfile) => {
      if (isClubMode && activeClubId) {
        reassignClubPracticePlayer(activeClubId, sessionId, newPlayer)
          .then(() => showToast(`Moved practice session to ${newPlayer.name}`))
          .catch(() => showToast('Could not update player for this session', true));
        return;
      }
      setPracticeStore((prev) => reassignPracticeSessionPlayer(prev, sessionId, newPlayer));
      showToast(`Moved practice session to ${newPlayer.name}`);
    },
    [isClubMode, activeClubId, showToast]
  );

  const handlePracticeStateChange = useCallback((draft: SavedPracticeEntry | null) => {
    livePracticeDraftRef.current = draft;
    setHasLivePracticeProgress(Boolean(draft));
    persistActivePracticeDraft(draft);
  }, []);

  const handleSaveAndLeavePractice = useCallback(() => {
    const draft = livePracticeDraftRef.current;
    if (draft) {
      setPracticeStore((prev) => savePracticeProgressToStore(prev, draft));
      showToast('Practice saved. Resume anytime from Practice.');
    }
    livePracticeDraftRef.current = null;
    setHasLivePracticeProgress(false);
    persistActivePracticeDraft(null);
    setActivePractice(null);
    setConfirmPracticeQuitOpen(false);
  }, [showToast]);

  const handleAbandonPractice = useCallback(() => {
    VoiceCaller.clear();
    if (activePractice?.saveId) {
      setPracticeStore((prev) => deleteSavedPracticeFromStore(prev, activePractice.saveId));
    }
    livePracticeDraftRef.current = null;
    setHasLivePracticeProgress(false);
    persistActivePracticeDraft(null);
    setActivePractice(null);
    setConfirmPracticeQuitOpen(false);
    showToast('Practice discarded');
  }, [activePractice, showToast]);

  const handleExitPracticeTap = useCallback(() => {
    if (livePracticeDraftRef.current) {
      setConfirmPracticeQuitOpen(true);
    } else {
      livePracticeDraftRef.current = null;
      setHasLivePracticeProgress(false);
      persistActivePracticeDraft(null);
      setActivePractice(null);
    }
  }, []);

  const handleResumeSavedPractice = useCallback(
    (saveId: string) => {
      const entry = (practiceStore.savedPractices ?? []).find((s) => s.id === saveId);
      if (!entry) return;
      SoundFX.tap();
      livePracticeDraftRef.current = entry;
      setHasLivePracticeProgress(true);
      persistActivePracticeDraft(entry);
      setActivePractice({
        id: Date.now(),
        saveId: entry.id,
        config: entry.config,
        initialSave: entry,
      });
      showToast(`Resumed ${entry.label}`);
    },
    [practiceStore.savedPractices, showToast]
  );

  const handleDeleteSavedPractice = useCallback(
    (saveId: string) => {
      setPracticeStore((prev) => deleteSavedPracticeFromStore(prev, saveId));
      showToast('Saved practice removed');
    },
    [showToast]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
      if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
      if (firestoreTvTimerRef.current) clearTimeout(firestoreTvTimerRef.current);
    };
  }, []);

  // Open Shared Club modal automatically if opened via ?club=CODE invite link
  useEffect(() => {
    if (isTvStandalone || !pendingClubCode) return;
    setClubSyncOpen(true);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('club')) {
        url.searchParams.delete('club');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // ignore history update failure
    }
  }, [isTvStandalone, pendingClubCode]);

  // Restore club identity, active club ID, saved clubs, and offline outbox from IndexedDB/native storage
  useEffect(() => {
    if (isTvStandalone) return;
    let active = true;
    void hydrateDurableClubState()
      .then((restored) => {
        if (!active) return;
        if (restored.deviceId) setDeviceId(restored.deviceId);
        if (restored.deviceName) setDeviceName(restored.deviceName);
        if (restored.activeClubId) setActiveClubId(restored.activeClubId);
        if (restored.savedClubs) setSavedClubs(restored.savedClubs);
      })
      .catch(() => {
        // ignore hydration failure
      });
    void hydrateClubOutbox()
      .then((merged) => {
        if (active) setClubOutbox(merged);
      })
      .catch(() => {
        // ignore outbox hydration failure
      });
    return () => {
      active = false;
    };
  }, [isTvStandalone]);

  const outboxFlushRef = useRef<Promise<{ uploaded: number; remaining: number; offline: boolean }> | null>(null);
  const clubMatchesRef = useRef(clubMatches);
  clubMatchesRef.current = clubMatches;
  const clubPracticeRef = useRef(clubPracticeSessions);
  clubPracticeRef.current = clubPracticeSessions;

  const syncClubOutbox = useCallback(
    async (
      targetClubId?: string,
      options?: { silent?: boolean; forceToastOnOffline?: boolean }
    ) => {
      const cid = targetClubId ?? activeClubIdRef.current;
      if (!cid) {
        return { uploaded: 0, uploadedMatches: 0, uploadedPractice: 0, remaining: 0, offline: false };
      }
      if (outboxFlushRef.current) {
        await outboxFlushRef.current;
        const remainingNow = getClubOutbox().filter((q) => q.clubId === cid).length;
        return {
          uploaded: 0,
          uploadedMatches: 0,
          uploadedPractice: 0,
          remaining: remainingNow,
          offline: typeof navigator !== 'undefined' && navigator.onLine === false,
        };
      }
      const p = flushClubOutbox({
        clubId: cid,
        existingMatchIds: new Set(clubMatchesRef.current.map((m) => sanitizeId(m.id, 80))),
        existingPracticeIds: new Set(clubPracticeRef.current.map((s) => sanitizeId(s.id, 80))),
      });
      outboxFlushRef.current = p;
      try {
        const res = await p;
        setClubOutbox(getClubOutbox());
        if (!options?.silent && res.uploaded > 0) {
          showToast(
            `Uploaded ${res.uploaded} offline ${res.uploaded === 1 ? 'session' : 'sessions'} to club`
          );
        } else if (options?.forceToastOnOffline && res.remaining > 0 && res.offline) {
          showToast('Still offline — games will upload automatically when connected');
        }
        return res;
      } finally {
        outboxFlushRef.current = null;
      }
    },
    [showToast]
  );

  // Flush any temporarily queued offline games automatically whenever online or app comes to foreground
  useEffect(() => {
    if (isTvStandalone || !activeClubId) return;
    void syncClubOutbox(activeClubId);
    const onOnline = () => {
      void syncClubOutbox(activeClubId);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncClubOutbox(activeClubId);
      }
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isTvStandalone, activeClubId, syncClubOutbox]);

  // Persist local offline club snapshot whenever live club info + players are available
  useEffect(() => {
    if (isTvStandalone || !activeClubId || !activeClub || !clubLoaded) return;
    saveCachedClubSnapshot(activeClubId, activeClub, clubPlayerDocs);
  }, [isTvStandalone, activeClubId, activeClub, clubLoaded, clubPlayerDocs]);

  // Subscribe to active club metadata, members, players, and append-only match log
  useEffect(() => {
    if (isTvStandalone || !activeClubId) {
      setActiveClub(null);
      setClubMembers([]);
      setClubPlayerDocs([]);
      setClubMatches([]);
      setClubPracticeSessions([]);
      setClubLoaded(false);
      setClubUnavailable(false);
      return;
    }

    let cancelled = false;
    const syncCached = getCachedClubSnapshot(activeClubId);
    let clubReady = Boolean(syncCached);
    let playersReady = Boolean(syncCached);
    if (syncCached) {
      setActiveClub(syncCached.club);
      setClubPlayerDocs(syncCached.players);
      setClubLoaded(true);
    } else {
      setClubLoaded(false);
      void hydrateCachedClubSnapshot(activeClubId).then((hydrated) => {
        if (cancelled || !hydrated) return;
        if (!clubReady) {
          setActiveClub(hydrated.club);
          clubReady = true;
        }
        if (!playersReady) {
          setClubPlayerDocs(hydrated.players);
          playersReady = true;
        }
        setClubLoaded(true);
      });
    }

    setClubUnavailable(false);
    const updateReady = () => {
      if (clubReady && playersReady) setClubLoaded(true);
    };

    const unsubClub = onSnapshot(
      doc(db, 'clubs', activeClubId),
      (snap) => {
        if (snap.exists()) {
          clubReady = true;
          const info = snap.data() as ClubInfo;
          setActiveClub(info);
          setClubUnavailable(false);
          setSavedClubs(
            upsertSavedClub({
              id: activeClubId,
              name: info.name,
              isOwner: info.ownerUid === deviceIdRef.current,
            })
          );
          updateReady();
          if (!snap.metadata.fromCache) {
            void syncClubOutbox(activeClubId);
          }
        } else if (!snap.metadata.fromCache) {
          // Server explicitly reported club missing — never wipe saved activeClubId silently
          clubReady = false;
          setActiveClub(null);
          setClubLoaded(false);
          setClubUnavailable(true);
        }
      },
      (err) => {
        setClubUnavailable(true);
        handleFirestoreError(err, OperationType.GET, `clubs/${activeClubId}`);
      }
    );

    const unsubMembers = onSnapshot(
      query(collection(db, 'clubs', activeClubId, 'members'), limit(25)),
      (snap) => {
        setClubMembers(snap.docs.map((d) => d.data() as ClubMemberInfo));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `clubs/${activeClubId}/members`);
      }
    );

    const unsubPlayers = onSnapshot(
      query(collection(db, 'clubs', activeClubId, 'players'), limit(50)),
      (snap) => {
        if (snap.docs.length > 0 || !snap.metadata.fromCache) {
          playersReady = true;
          setClubPlayerDocs(snap.docs.map((d) => d.data() as ClubPlayerDoc));
          updateReady();
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `clubs/${activeClubId}/players`);
      }
    );

    const unsubMatches = onSnapshot(
      query(
        collection(db, 'clubs', activeClubId, 'matches'),
        orderBy('timestamp', 'desc'),
        limit(300)
      ),
      (snap) => {
        setClubMatches(
          snap.docs.map((d) => d.data() as MatchHistoryItem & { recordedByUid?: string })
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `clubs/${activeClubId}/matches`);
      }
    );

    const unsubPractice = onSnapshot(
      query(
        collection(db, 'clubs', activeClubId, 'practiceSessions'),
        orderBy('timestamp', 'desc'),
        limit(200)
      ),
      (snap) => {
        setClubPracticeSessions(
          snap.docs.map((d) => d.data() as PracticeSessionRecord & { recordedByUid?: string })
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `clubs/${activeClubId}/practiceSessions`);
      }
    );

    return () => {
      cancelled = true;
      unsubClub();
      unsubMembers();
      unsubPlayers();
      unsubMatches();
      unsubPractice();
    };
  }, [isTvStandalone, activeClubId, syncClubOutbox]);

  // Keep selectedPlayerIds valid when switching between local & shared club rosters
  useEffect(() => {
    if (activePlayers.length === 0) return;
    setSetup((prev) => {
      const validIds = new Set(activePlayers.map((p) => p.id));
      const kept = prev.selectedPlayerIds.filter((id) => validIds.has(id));
      if (kept.length === prev.selectedPlayerIds.length && kept.length > 0) return prev;
      if (kept.length === 0 && prev.selectedPlayerIds.length === 0) return prev;
      return {
        ...prev,
        selectedPlayerIds: kept.length > 0 ? kept : activePlayers.slice(0, 2).map((p) => p.id),
      };
    });
  }, [activePlayers]);

  // Apply theme, gradient wave speed, low-power mode & audio settings
  useEffect(() => {
    const themeId = settings.theme || 'emerald';
    const isGradient = themeId.startsWith('grad_');
    const speed =
      typeof settings.gradientSpeed === 'number' && Number.isFinite(settings.gradientSpeed)
        ? Math.max(0, Math.min(3, settings.gradientSpeed))
        : 1;
    const paused = !isGradient || speed === 0;
    const waveSec = speed > 0 ? Math.max(3, 10 / speed) : 10;
    const ambientSec = speed > 0 ? Math.max(5, 16 / speed) : 16;

    const root = document.documentElement;
    root.setAttribute('data-theme', themeId);
    root.setAttribute('data-gradient-theme', isGradient ? 'true' : 'false');
    root.setAttribute('data-gradient-paused', paused ? 'true' : 'false');
    root.setAttribute('data-low-power', settings.lowPowerMode ? 'true' : 'false');
    root.style.setProperty('--gradient-wave-duration', `${waveSec.toFixed(2)}s`);
    root.style.setProperty('--gradient-ambient-duration', `${ambientSec.toFixed(2)}s`);
    SoundFX.enabled = Boolean(settings.soundEnabled);
    SoundFX.hapticsEnabled = settings.hapticsEnabled !== false;
    SoundFX.victoryMusicEnabled = settings.victoryMusicEnabled !== false;
    SoundFX.setVictoryVolume(
      typeof settings.victoryMusicVolume === 'number' && Number.isFinite(settings.victoryMusicVolume)
        ? settings.victoryMusicVolume
        : 1.0
    );
    VoiceCaller.enabled = Boolean(settings.voiceEnabled);
    VoiceCaller.voiceName = normalizeAnnouncerVoice(settings.voiceName);
    VoiceCaller.rate = typeof settings.voiceRate === 'number' ? settings.voiceRate : 1.0;
    VoiceCaller.volume =
      typeof settings.voiceVolume === 'number' && Number.isFinite(settings.voiceVolume)
        ? Math.max(0, Math.min(1, settings.voiceVolume))
        : 1.0;
    VoiceCaller.pitch = 1.0;
    VoiceCaller.onError = (message: string) => showToast(message, true);
    if (!settings.soundEnabled || !settings.voiceEnabled) {
      VoiceCaller.clear();
    }
    if (!settings.soundEnabled || settings.victoryMusicEnabled === false) {
      SoundFX.stopVictorySong();
    }
  }, [settings, showToast]);

  // Debounce active match persistence during live scoring (flushes immediately on null/_finished/hide)
  useEffect(() => {
    schedulePersistActiveMatch(match);
  }, [match]);

  // Manage host BroadcastChannel lifecycle once per TV room (instead of recreating on every dart)
  useEffect(() => {
    if (isTvStandalone || tvWatchRoomCode !== null || typeof BroadcastChannel === 'undefined') {
      tvChannelRef.current?.close();
      tvChannelRef.current = null;
      return;
    }
    try {
      tvChannelRef.current?.close();
      tvChannelRef.current = new BroadcastChannel(`wicksy_darts_tv_${effectiveTvRoom}`);
    } catch {
      // ignore unsupported BroadcastChannel
    }
    return () => {
      tvChannelRef.current?.close();
      tvChannelRef.current = null;
    };
  }, [isTvStandalone, tvWatchRoomCode, effectiveTvRoom]);

  // Broadcast live scoreboard state to same-browser tabs, Express TV relay, & in-app Firestore TV rooms
  useEffect(() => {
    const relayAvailable = isLocalServerRelayAvailable();

    if (isTvStandalone) {
      let active = true;
      let es: EventSource | null = null;
      let bc: BroadcastChannel | null = null;
      const encodedRoom = encodeURIComponent(tvRoom);

      if (relayAvailable) {
        fetch(`./api/tv-state?room=${encodedRoom}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (active && data && typeof data === 'object' && 'updatedAt' in data) {
              setTvPayload(data as TvCastPayload);
            }
          })
          .catch(() => {});
      }

      try {
        if (typeof BroadcastChannel !== 'undefined') {
          bc = new BroadcastChannel(`wicksy_darts_tv_${tvRoom}`);
          bc.onmessage = (ev) => {
            if (active && ev.data && typeof ev.data === 'object') {
              setTvPayload(ev.data as TvCastPayload);
            }
          };
        }
      } catch {
        // ignore unsupported BroadcastChannel
      }

      try {
        if (relayAvailable && typeof EventSource !== 'undefined') {
          es = new EventSource(`./api/tv-stream?room=${encodedRoom}`);
          es.onmessage = (ev) => {
            try {
              const parsed = JSON.parse(ev.data) as TvCastPayload;
              if (active && parsed && typeof parsed === 'object') {
                setTvPayload(parsed);
              }
            } catch {
              // ignore malformed event
            }
          };
        }
      } catch {
        // ignore EventSource errors
      }

      return () => {
        active = false;
        es?.close();
        bc?.close();
      };
    }

    if (tvWatchRoomCode !== null) {
      return;
    }

    const label = match
      ? match.mode === 'x01'
        ? match.camdenClassic
          ? buildCamdenTitle(match.camdenYear || new Date().getFullYear())
          : `${match.startScore} ${match.doubleOut ? 'Double Out' : 'Straight Out'}`
        : match.mode === 'golf'
          ? match.playoffMode === 'sudden_death'
            ? `Golf Sudden Death #${match.suddenDeathRound}`
            : match.playoffMode === '19_20'
              ? `Golf Playoff · Hole ${match.currentHole}`
              : `Darts Golf · Hole ${match.currentHole}`
          : ALL_MODE_META[match.mode].label
      : 'Wicksy Darts';

    const needsLocalTvPayload = Boolean(tvChannelRef.current || relayAvailable);
    if (needsLocalTvPayload) {
      const payload: TvCastPayload = {
        updatedAt: Date.now(),
        label,
        match: match ? stripMatchForSync(match) : null,
        recentWinner: tvRecentWinner,
        celebration: tvLastCelebration,
        dartEvent: tvLastDartEvent,
      };

      try {
        tvChannelRef.current?.postMessage(payload);
      } catch {
        // ignore
      }

      if (relayAvailable) {
        if (tvSyncTimerRef.current) clearTimeout(tvSyncTimerRef.current);
        tvSyncTimerRef.current = setTimeout(() => {
          fetch(`./api/tv-state?room=${encodeURIComponent(effectiveTvRoom)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
              if (data && typeof data.viewers === 'number') setTvViewers(data.viewers);
            })
            .catch(() => {});
        }, 140);
      }
    }

    const shouldPublishFirestore =
      effectiveTvRoom.length >= 4 &&
      (Boolean(match) ||
        Boolean(tvRecentWinner) ||
        castModalOpen ||
        (isClubMode && Boolean(activeClubId)) ||
        tvPublishedOnceRef.current);

    if (shouldPublishFirestore) {
      if (firestoreTvTimerRef.current) clearTimeout(firestoreTvTimerRef.current);
      firestoreTvTimerRef.current = setTimeout(() => {
        tvPublishedOnceRef.current = Boolean(match || tvRecentWinner);
        void publishTvCastRoomState({
          roomCode: effectiveTvRoom,
          hostDeviceId: deviceIdRef.current,
          label,
          match,
          recentWinner: tvRecentWinner,
          celebration: tvLastCelebration,
          dartEvent: tvLastDartEvent,
        }).catch(() => {
          // Non-fatal if offline; local relay continues seamlessly
        });
      }, 180);
    }

    return () => {
      if (tvSyncTimerRef.current) clearTimeout(tvSyncTimerRef.current);
      if (firestoreTvTimerRef.current) clearTimeout(firestoreTvTimerRef.current);
    };
  }, [
    isTvStandalone,
    tvWatchRoomCode,
    match,
    tvRecentWinner,
    tvLastCelebration,
    tvLastDartEvent,
    tvRoom,
    effectiveTvRoom,
    castModalOpen,
    isClubMode,
    activeClubId,
  ]);

  // Subscribe host's TV room viewers count from Firestore
  useEffect(() => {
    if (isTvStandalone || tvWatchRoomCode !== null || effectiveTvRoom.length < 4) {
      setHostTvDoc(null);
      return;
    }
    if (!match && !castModalOpen && !(isClubMode && activeClubId)) {
      return;
    }
    const unsub = subscribeTvCastRoom(
      effectiveTvRoom,
      (docData) => setHostTvDoc(docData),
      () => {}
    );
    return () => unsub();
  }, [isTvStandalone, tvWatchRoomCode, effectiveTvRoom, match, castModalOpen, isClubMode, activeClubId]);

  // Watch remote TV room in-app (or standalone browser) via Firestore + periodic viewer heartbeat
  useEffect(() => {
    const watchCode = isTvStandalone
      ? tvRoom
      : tvOverlayOpen && tvWatchRoomCode
        ? normalizeRoomCode(tvWatchRoomCode)
        : '';
    if (!watchCode || watchCode.length < 4) {
      setRemoteTvDoc(null);
      return;
    }

    const unsub = subscribeTvCastRoom(
      watchCode,
      (docData) => setRemoteTvDoc(docData),
      () => {}
    );

    const ping = () => {
      void sendTvViewerHeartbeat({
        roomCode: watchCode,
        deviceId: deviceIdRef.current,
        deviceName: isTvStandalone ? 'TV Display' : getSavedDeviceName(),
      }).catch(() => {});
    };
    ping();
    const timer = setInterval(ping, 25_000);

    return () => {
      unsub();
      clearInterval(timer);
    };
  }, [isTvStandalone, tvRoom, tvOverlayOpen, tvWatchRoomCode]);

  // Keep Android display awake during active matches when enabled
  useWakeLock(Boolean(!isTvStandalone && match && settings.keepScreenAwake));

  // Hydrate from IndexedDB if localStorage was cleared
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const localHasPlayers = Boolean(localStorage.getItem(STORAGE_KEYS.PLAYERS));
        const localHasHistory = Boolean(localStorage.getItem(STORAGE_KEYS.HISTORY));
        if (!localHasPlayers) {
          const vp = await vaultRead<PlayerProfile[]>(STORAGE_KEYS.PLAYERS);
          if (active && Array.isArray(vp) && vp.length > 0) {
            const hydrated = vp.map(ensurePlayerSchema);
            setPlayers(hydrated);
            localStorage.setItem(STORAGE_KEYS.PLAYERS, JSON.stringify(hydrated));
          }
        }
        if (!localHasHistory) {
          const vh = await vaultRead<MatchHistoryItem[]>(STORAGE_KEYS.HISTORY);
          if (active && Array.isArray(vh) && vh.length > 0) {
            setHistory(vh);
            localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(vh));
          }
        }
      } catch {
        // ignore vault read error
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const updateSettings = useCallback(
    <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      setSettings((prev) => {
        const next = { ...prev, [key]: value };
        persistSettings(next);
        return next;
      });
    },
    []
  );

  const toggleSound = useCallback(() => {
    const nextEnabled = !settingsRef.current.soundEnabled;
    updateSettings('soundEnabled', nextEnabled);
    if (nextEnabled) {
      SoundFX.enabled = true;
      SoundFX.tap();
      showToast('Sound effects on');
    } else {
      VoiceCaller.clear();
      SoundFX.stopVictorySong();
      showToast('Sound effects muted');
    }
  }, [updateSettings, showToast]);

  const finishMatchAndSave = useCallback(
    (
      finishedMatch: MatchState,
      winner: { id: string; name: string; color: string },
      summaryText: string,
      extraStatsFn: ((dbP: PlayerProfile, mp: MatchState['players'][number]) => void) | null,
      perPlayerStatsMap: Record<string, any>,
      scoreboardRows: HistoryScoreboardRow[],
      scoreWormSeries?: Array<{ id?: string; name: string; color: string; scoreHistory: number[] }>
    ) => {
      if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
      SoundFX.win();
      SoundFX.playVictorySong();
      VoiceCaller.announceMatchWon(winner.name);

      const pendingWinEv = consumeFeedbackAsEvent();
      const winEventId = pendingWinEv?.id ?? Date.now() + Math.floor(Math.random() * 10000);
      const winVoicePhrase = `Game shot, and the match! ${winner.name} wins!`;
      setTvLastDartEvent({
        id: winEventId,
        dartImpact: pendingWinEv?.dartImpact,
        cheer: 'max',
        sfx: 'win',
        voiceText: winVoicePhrase,
        voicePriority: 'high',
        voiceClipKey: 'match_won',
        timestamp: Date.now(),
      });

      const prevSavedGames = savedGamesRef.current;
      const prevPlayers = playersRef.current;
      const prevHistory = historyRef.current;
      const prevTournament = tournamentRef.current;
      const wasTeamMode = Boolean(finishedMatch.players.some((pl) => pl.teamMembers?.length));
      const hasHandicap = isMatchHandicapped(finishedMatch);
      const newBadges: Array<{ playerName: string; title: string; tier: string }> = [];
      let hasNextTournamentMatch = false;

      {
        // Remove from saved games if it was saved earlier
        const nextSaved = prevSavedGames.filter((g) => g.id !== finishedMatch._saveId);
        setSavedGames(nextSaved);
        persistSavedGames(nextSaved);
        persistActiveMatch(null);

        // Update player career stats (handles both individual players & 2v2 shared teams)
        // Handicapped matches are excluded from career stats, heatmaps, records, and badges.
        const playerHeatmapsSnapshot: Record<string, any> = {};
        const nextPlayers = hasHandicap
          ? prevPlayers
          : playersRef.current.map((p) => {
          const directMp = finishedMatch.players.find((pl) => pl.id === p.id);
          const teamMp = !directMp
            ? finishedMatch.players.find((pl) =>
                pl.teamMembers?.some((tm) => tm.id === p.id && !tm.isCpu)
              )
            : undefined;
          const mp = directMp || teamMp;
          if (!mp || (directMp && directMp.isCpu)) return p;

          const clone: PlayerProfile = JSON.parse(JSON.stringify(p));
          ensurePlayerSchema(clone);
          clone.gamesPlayed = (clone.gamesPlayed || 0) + 1;
          if (mp.id === winner.id) {
            clone.wins = (clone.wins || 0) + 1;
          }
          const memberHm = teamMp
            ? teamMp.teamMembers?.find((tm) => tm.id === p.id)?.hitMap ?? null
            : mp.hitMap;
          if (isHeatmapMode(finishedMatch.mode) && memberHm && (memberHm.totalDarts || 0) > 0) {
            playerHeatmapsSnapshot[p.id] = JSON.parse(JSON.stringify(memberHm));
            if (finishedMatch.mode === 'x01') {
              clone.stats.heatmap = mergeHitMaps(clone.stats.heatmap, memberHm);
            } else {
              clone.stats.heatmapsByMode = clone.stats.heatmapsByMode ?? {};
              const existingModeHm =
                clone.stats.heatmapsByMode[finishedMatch.mode] ?? createEmptyHitMap();
              clone.stats.heatmapsByMode[finishedMatch.mode] = mergeHitMaps(
                existingModeHm,
                memberHm
              );
            }
          }
          if (extraStatsFn && directMp) {
            extraStatsFn(clone, directMp);
          } else if (teamMp) {
            const isWin = teamMp.id === winner.id;
            if (finishedMatch.mode === 'x01') {
              clone.stats.x01.overall.games += 1;
              if (isWin) clone.stats.x01.overall.wins += 1;
              const vb = clone.stats.x01.variants[finishedMatch.startScore];
              if (vb) {
                vb.games += 1;
                if (isWin) vb.wins += 1;
              }
            } else if (finishedMatch.mode === 'cricket') {
              clone.stats.cricket.games += 1;
              if (isWin) clone.stats.cricket.wins += 1;
            } else if (finishedMatch.mode === 'golf') {
              clone.stats.golf.rounds += 1;
              if (isWin) clone.stats.golf.wins += 1;
            } else if (finishedMatch.mode === 'killer') {
              clone.stats.killer.games += 1;
              if (isWin) clone.stats.killer.wins += 1;
            } else {
              clone.stats.extraModes.games += 1;
              if (isWin) clone.stats.extraModes.wins += 1;
            }
          }
          return clone;
        });
        const clubModeNow = isClubModeRef.current && Boolean(activeClubIdRef.current);
        if (!clubModeNow && !hasHandicap) {
          setPlayers(nextPlayers);
          persistPlayers(nextPlayers);
        }

        // Advance tournament if active
        const t = tournamentRef.current;
        if (t && t.activeMatchId && !t.champion) {
          const nextT = advanceTournamentWithWinner(t, winner);
          setTournament(nextT);
          hasNextTournamentMatch = Boolean(!nextT.champion);
        }

        // Save match history record
        let title = '';
        let variant = '';
        let subMode: number | null = null;
        if (finishedMatch.mode === 'x01') {
          if (finishedMatch.camdenClassic) {
            title = buildCamdenTitle(finishedMatch.camdenYear || new Date().getFullYear());
            variant = '501';
            subMode = 501;
          } else {
            title = `${finishedMatch.startScore} ${finishedMatch.doubleOut ? 'DO' : 'SO'}`;
            variant = String(finishedMatch.startScore);
            subMode = finishedMatch.startScore;
          }
        } else if (finishedMatch.mode === 'cricket') {
          title = 'Cricket';
          variant = 'cricket';
        } else if (finishedMatch.mode === 'golf') {
          title =
            finishedMatch.playoffMode !== 'regulation'
              ? 'Darts Golf (Playoff)'
              : 'Darts Golf (18H)';
          variant = 'golf';
          subMode = 18;
        } else if (finishedMatch.mode === 'killer') {
          title = 'Killer';
          variant = 'killer';
        } else if (finishedMatch.mode === 'bermuda') {
          const isExt =
            finishedMatch.bermudaVariant === 'extended' || finishedMatch.maxRounds > 12;
          title = isExt ? 'Bermuda Triangle (1–20 & Bull)' : 'Bermuda Triangle (12–20 & Bull)';
          variant = isExt ? 'bermuda_extended' : 'bermuda_classic';
          subMode = isExt ? 25 : 12;
        } else if (finishedMatch.mode === 'shanghai') {
          const rounds = finishedMatch.maxRounds === 20 ? 20 : 7;
          title = rounds === 20 ? 'Shanghai (1–20)' : 'Shanghai (1–7)';
          variant = rounds === 20 ? 'shanghai_20' : 'shanghai_7';
          subMode = rounds;
        } else {
          title = ALL_MODE_META[finishedMatch.mode].label;
          variant = finishedMatch.mode;
        }

        const entry: MatchHistoryItem = {
          id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
          mode: finishedMatch.mode,
          variant,
          subMode,
          title,
          winnerId: winner.id,
          winnerName: winner.name,
          participantIds: finishedMatch.players.flatMap((pl) =>
            pl.teamMembers?.length
              ? pl.teamMembers.filter((tm) => !tm.isCpu).map((tm) => tm.id)
              : [pl.id]
          ),
          scoreboard: scoreboardRows,
          perPlayerStats: perPlayerStatsMap,
          playerHeatmaps: isHeatmapMode(finishedMatch.mode) ? playerHeatmapsSnapshot : {},
          scoreWormSeries: scoreWormSeries ?? [],
          summary: summaryText,
          hasCpu: finishedMatch.players.some(
            (pl) => pl.isCpu || Boolean(pl.teamMembers?.some((tm) => tm.isCpu))
          ),
          hasHandicap,
          date: new Date().toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }),
          ...(finishedMatch.mode === 'x01' && finishedMatch.camdenClassic
            ? {
                camdenClassic: true,
                camdenYear: finishedMatch.camdenYear || new Date().getFullYear(),
                camdenBull25Allowed: Boolean(finishedMatch.camdenBull25Allowed),
              }
            : {}),
          ...(() => {
            if (finishedMatch.mode === 'x01') {
              const legs = Array.isArray(finishedMatch.legHistory)
                ? finishedMatch.legHistory.map((leg) => ({
                    ...leg,
                    turns: Array.isArray(leg.turns) ? leg.turns.slice(-80) : [],
                  }))
                : [];
              if (
                Array.isArray(finishedMatch.currentLegTurns) &&
                finishedMatch.currentLegTurns.length > 0
              ) {
                legs.push({
                  legNumber: finishedMatch.currentLeg,
                  setNumber: finishedMatch.currentSet,
                  winnerId: winner.id,
                  winnerName: winner.name,
                  winnerColor: winner.color,
                  darts: (finishedMatch.players.find((pl) => pl.id === winner.id)?.legDartsThrown) || 0,
                  checkout: 0,
                  checkoutLabel: '',
                  turns: finishedMatch.currentLegTurns.slice(-80),
                });
              }
              return legs.length > 0 ? { legHistory: legs.slice(-30) } : {};
            }
            if (
              finishedMatch.mode === 'cricket' ||
              finishedMatch.mode === 'killer' ||
              finishedMatch.mode === 'clock' ||
              finishedMatch.mode === 'shanghai' ||
              finishedMatch.mode === 'bobs27' ||
              finishedMatch.mode === 'bermuda' ||
              finishedMatch.mode === 'scram'
            ) {
              const turns = Array.isArray(finishedMatch.turnHistory)
                ? [...finishedMatch.turnHistory]
                : [];
              const activeP = finishedMatch.players[finishedMatch.turnIndex];
              if (activeP && Array.isArray(finishedMatch.currentDarts) && finishedMatch.currentDarts.length > 0) {
                const isExtra =
                  finishedMatch.mode !== 'cricket' && finishedMatch.mode !== 'killer';
                const total =
                  finishedMatch.mode === 'killer'
                    ? (activeP as KillerMatchState['players'][number]).lives
                    : (finishedMatch as CricketMatchState | ExtraMatchState).turnPoints || 0;
                const note =
                  finishedMatch.mode === 'killer'
                    ? (activeP as KillerMatchState['players'][number]).lives <= 0
                      ? 'Eliminated'
                      : (activeP as KillerMatchState['players'][number]).isKiller
                        ? 'Killer'
                        : 'Need Dbl'
                    : isExtra
                      ? finishedMatch.mode === 'clock'
                        ? `Step ${(activeP as ExtraMatchState['players'][number]).clockStep <= 20 ? (activeP as ExtraMatchState['players'][number]).clockStep : 'BULL'}`
                        : `Rd ${(finishedMatch as ExtraMatchState).round}`
                      : undefined;
                turns.push({
                  playerId: activeP.id,
                  playerName: activeP.name,
                  playerColor: activeP.color,
                  darts: [...finishedMatch.currentDarts],
                  total,
                  ...(note ? { note } : {}),
                });
              }
              return turns.length > 0 ? { turnHistory: turns.slice(-160) } : {};
            }
            return {};
          })(),
        };

        const nextHistory = [entry, ...historyRef.current].slice(0, 300);
        const clubIdForRollback =
          activeClubIdRef.current && (clubModeNow || Boolean(getCachedClubSnapshot(activeClubIdRef.current)))
            ? activeClubIdRef.current
            : null;
        const rollbackRecord: NonNullable<typeof lastFinishRollbackRef.current> = {
          historyEntryId: entry.id,
          prevPlayers,
          prevHistory,
          prevSavedGames,
          prevTournament,
          clubId: clubIdForRollback,
          uploadPromise: null,
          cancelled: false,
        };
        if (clubIdForRollback) {
          setClubOutbox(enqueueClubMatch(clubIdForRollback, deviceIdRef.current, entry));
          rollbackRecord.uploadPromise = syncClubOutbox(clubIdForRollback, { silent: true })
            .then((res) => {
              if (rollbackRecord.cancelled) return;
              if (res.remaining > 0) {
                showToast('Saved temporarily offline · Will upload to club when online');
              }
            })
            .catch(() => {
              if (rollbackRecord.cancelled) return;
              showToast('Saved temporarily offline · Will upload to club when online');
            });
        } else {
          setHistory(nextHistory);
          persistHistory(nextHistory);
        }

        lastFinishRollbackRef.current = rollbackRecord;

        // Compute newly unlocked achievement badges across human participants (never for handicapped matches)
        if (!hasHandicap) {
          nextPlayers.forEach((afterP) => {
            const beforeP = prevPlayers.find((bp) => bp.id === afterP.id);
            if (!beforeP) return;
            const earned = getNewlyUnlockedBadges(beforeP, afterP, prevHistory, nextHistory);
            earned.forEach((b) => {
              newBadges.push({ playerName: afterP.name, title: b.title, tier: b.tier });
            });
          });
        }
      }

      const finishedState: MatchState = { ...finishedMatch, _finished: true };
      setTvRecentWinner({
        name: winner.name,
        color: winner.color,
        summary: summaryText,
        mode:
          finishedMatch.mode === 'x01' && finishedMatch.camdenClassic
            ? buildCamdenTitle(finishedMatch.camdenYear || new Date().getFullYear())
            : ALL_MODE_META[finishedMatch.mode].label,
      });
      setMatch(finishedState);
      setVictory({
        winner,
        summaryText,
        hasNextTournamentMatch,
        newBadges: newBadges.length > 0 ? newBadges : undefined,
        lastMode: finishedMatch.mode,
        playerOrderIds:
          lastMatchOrderRef.current.length > 0
            ? [...lastMatchOrderRef.current]
            : finishedMatch.players.flatMap((pl) =>
                pl.teamMembers?.length
                  ? pl.teamMembers.filter((tm) => !tm.isCpu).map((tm) => tm.id)
                  : pl.isCpu
                    ? []
                    : [pl.id]
              ),
        wasTeamMode,
        hasHandicap,
      });
    },
    [consumeFeedbackAsEvent, showToast]
  );

  const commitLocalMatch = useCallback(
    (next: MatchState) => {
      setMatch(next);
      consumeFeedbackAsEvent();
    },
    [consumeFeedbackAsEvent]
  );

  // Match Actions
  const startMatch = useCallback(
    (overridePlayerIds?: string[], overrideSetupPatch?: Partial<MatchSetup>) => {
      if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
      VoiceCaller.clear();
      SoundFX.fadeOutVictorySong(1400);
      const effectiveSetup = overrideSetupPatch ? { ...setup, ...overrideSetupPatch } : setup;
      const created = createMatchState(effectiveSetup, playersRef.current, overridePlayerIds);
      if ('error' in created) {
        showToast(created.error, true);
        return;
      }
      lastMatchOrderRef.current = overridePlayerIds
        ? [...overridePlayerIds]
        : [...effectiveSetup.selectedPlayerIds];
      lastFinishRollbackRef.current = null;
      setTvRecentWinner(null);
      setVictory(null);
      setMatch(created);
    },
    [setup, showToast]
  );

  const handleRematch = useCallback(
    (overridePlayerIds?: string[]) => {
      if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
      VoiceCaller.clear();
      SoundFX.fadeOutVictorySong(1400);
      const created = createMatchState(setup, playersRef.current, overridePlayerIds);
      if ('error' in created) {
        showToast(created.error, true);
        return;
      }
      lastMatchOrderRef.current = overridePlayerIds
        ? [...overridePlayerIds]
        : [...setup.selectedPlayerIds];
      lastFinishRollbackRef.current = null;
      setTvRecentWinner(null);
      setVictory(null);
      setMatch(created);
    },
    [setup, showToast]
  );

  const handleSetMultiplier = useCallback((mult: 1 | 2 | 3) => {
    SoundFX.tap();
    setMatch((prev) => {
      if (!prev || prev.mode === 'golf') return prev;
      return { ...prev, multiplier: mult };
    });
  }, []);

  const handleUndo = useCallback(() => {
    if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
    const curr = matchRef.current;
    if (!curr || curr.undoStack.length === 0) {
      showToast('Nothing to undo', true);
      return;
    }
    SoundFX.tap();
    const restored = JSON.parse(curr.undoStack[curr.undoStack.length - 1]) as MatchState;
    restored.undoStack = curr.undoStack.slice(0, -1);
    restored._finished = false;
    setMatch(restored);
  }, [showToast]);

  const handleUndoFinish = useCallback(() => {
    if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
    const curr = matchRef.current;
    if (!curr || curr.undoStack.length === 0) {
      showToast('Nothing to undo', true);
      return;
    }

    SoundFX.tap();
    VoiceCaller.clear();
    SoundFX.stopVictorySong();

    const rollback = lastFinishRollbackRef.current;
    lastFinishRollbackRef.current = null;

    if (rollback) {
      rollback.cancelled = true;
      if (rollback.clubId) {
        const clubId = rollback.clubId;
        const entryId = rollback.historyEntryId;
        setClubOutbox(removeClubOutboxItems(clubId, [entryId]));
        const deleteAfterUpload = () => {
          deleteClubMatch(clubId, entryId).catch(() => {
            // If offline and never uploaded, outbox removal already undid it
          });
        };
        if (rollback.uploadPromise) {
          rollback.uploadPromise.finally(deleteAfterUpload);
        } else {
          deleteAfterUpload();
        }
        setHistory((prev) => {
          const next = prev.filter((h) => h.id !== entryId);
          if (next.length !== prev.length) persistHistory(next);
          return next;
        });
      } else {
        setPlayers(rollback.prevPlayers);
        persistPlayers(rollback.prevPlayers);
        setHistory(rollback.prevHistory);
        persistHistory(rollback.prevHistory);
      }
      setSavedGames(rollback.prevSavedGames);
      persistSavedGames(rollback.prevSavedGames);
      if (rollback.prevTournament !== tournamentRef.current) {
        setTournament(rollback.prevTournament);
      }
    }

    setTvRecentWinner(null);
    setVictory(null);
    const restored = JSON.parse(curr.undoStack[curr.undoStack.length - 1]) as MatchState;
    restored.undoStack = curr.undoStack.slice(0, -1);
    restored._finished = false;
    setMatch(restored);

    showToast('Last dart undone — back in game');
  }, [showToast]);

  const pushSnapshot = (m: MatchState): string[] => {
    const clone = { ...m, undoStack: [] };
    const nextStack = [...m.undoStack, JSON.stringify(clone)];
    return nextStack.length > 50 ? nextStack.slice(nextStack.length - 50) : nextStack;
  };

  // X01 Handler
  const handleX01Dart = useCallback(
    (baseNum: number, forcedMult?: 1 | 2 | 3) => {
      const curr = matchRef.current;
      if (!curr || curr.mode !== 'x01' || curr._finished) return;

      beginFeedbackCycle();
      const next: X01MatchState = cloneMatchForUpdate(curr);
      next.undoStack = pushSnapshot(curr);

      const p = next.players[next.turnIndex];
      const mult: 1 | 2 | 3 = forcedMult ?? (baseNum === 0 ? 1 : next.multiplier);

      p.hitMap = recordDartToHitMap(p.hitMap, baseNum, mult);
      if (p.teamMembers?.length) {
        const mIdx = p.activeMemberIdx ?? 0;
        const member = p.teamMembers[mIdx];
        if (member) {
          member.hitMap = recordDartToHitMap(member.hitMap, baseNum, mult);
        }
      }

      const scoreBefore = p.score;
      const points = baseNum * mult;
      const label =
        baseNum === 0
          ? 'MISS'
          : baseNum === 25
            ? mult === 2
              ? 'BULL'
              : '25'
            : `${mult === 3 ? 'T' : mult === 2 ? 'D' : ''}${baseNum}`;
      const isDouble = mult === 2;

      const isCamden = Boolean(next.camdenClassic);
      const isCamden251 = isCamden && p.camdenTier === '251';
      const effectiveDoubleOut = isCamden251 ? false : next.doubleOut;
      const isBullHunt = isCamden251 && Boolean(p.camdenBullUnlocked);

      const onFinish =
        p.opened &&
        (isBullHunt ||
          (effectiveDoubleOut
            ? scoreBefore <= 170 && scoreBefore >= 2 && Boolean(CHECKOUTS[scoreBefore])
            : scoreBefore <= 180 && scoreBefore >= 1));
      if (onFinish) p.checkoutAttempts += 1;

      p.dartsThrown += 1;
      p.legDartsThrown += 1;
      if (p.dartsThrown <= 9 && !isBullHunt) p.first9Darts += 1;

      const rotateTeamMember = (pl: X01MatchState['players'][number]) => {
        if (pl.teamMembers && pl.teamMembers.length > 1) {
          pl.activeMemberIdx = ((pl.activeMemberIdx ?? 0) + 1) % pl.teamMembers.length;
        }
      };

      const finishTurn = (turnTotal: number) => {
        p.lastTurnScore = turnTotal;
        if (turnTotal > p.bestTurn) p.bestTurn = turnTotal;
        if (turnTotal === 180) {
          p.c180 += 1;
          emitSfx('max180');
          triggerBurst('180!', p.name, 'gold');
        } else if (turnTotal >= 140) {
          p.c140 += 1;
          emitCheer('big');
        } else if (turnTotal >= 100) {
          p.c100 += 1;
          emitCheer('small');
        } else if (turnTotal >= 60) p.c60 += 1;

        p.scoreHistory.push(p.score);
        if (!Array.isArray(next.currentLegTurns)) next.currentLegTurns = [];
        next.currentLegTurns.push({
          playerId: p.id,
          playerName: p.teamMembers?.length ? `${p.name} (${getActiveThrowerName(p)})` : p.name,
          playerColor: p.color,
          darts: next.currentDarts.map((d) => d.label),
          total: turnTotal,
          remaining: p.score,
          ...(isBullHunt ? { note: 'Bull Hunt' } : {}),
        });
        rotateTeamMember(p);

        if (!isBullHunt) {
          emitScoreVoice(turnTotal, next.currentDarts);
        }

        next.currentDarts = [];
        next.multiplier = 1;
        next.turnIndex = (next.turnIndex + 1) % next.players.length;
        next.turnStartScore = next.players[next.turnIndex].score;
        next.turnStartOpened = next.players[next.turnIndex].opened;
      };

      const impactKind: DartImpactKind =
        baseNum === 0
          ? 'miss'
          : baseNum === 25
            ? mult === 2
              ? 'innerBull'
              : 'outerBull'
            : mult === 3
              ? 'triple'
              : mult === 2
                ? 'double'
                : 'single';

      // Helper to finalize a match win (shared between standard X01 and Camden Classic Bull Hunt win)
      const completeX01Victory = (turnTotal: number, winLabel: string, wonLegDarts: number, wonViaBullHunt: boolean) => {
        if (isCamden) {
          p.camdenFinishDart = winLabel;
        }
        const avg = ((p.totalPointsScored / Math.max(1, p.dartsThrown)) * 3).toFixed(1);
        const legsNeeded = next.legsToWin || 1;
        const setsNeeded = next.setsToWin || 1;
        const formatTag =
          legsNeeded > 1 || setsNeeded > 1 ? ` · ${p.setsWon}S / ${p.legsWon}L` : '';
        const camdenYr = next.camdenYear || new Date().getFullYear();

        const perPlayer: Record<string, any> = {};
        const scoreboard: HistoryScoreboardRow[] = [...next.players]
          .sort((a, b) => {
            if (a.id === p.id) return -1;
            if (b.id === p.id) return 1;
            return b.setsWon - a.setsWon || b.legsWon - a.legsWon || a.score - b.score;
          })
          .map((mp) => {
            const mpTier = mp.camdenTier === '251' ? '251' : '501';
            if (isCamden) {
              return {
                playerId: mp.id,
                name: mp.name,
                scoreText:
                  mp.id === p.id
                    ? `Champion (${mpTier} · ${winLabel})`
                    : mp.camdenBullUnlocked
                      ? `Bull Hunt (${mpTier})`
                      : `${mp.score} left (${mpTier})`,
              };
            }
            return {
              playerId: mp.id,
              name: mp.name,
              scoreText:
                mp.id === p.id
                  ? `Winner (${turnTotal} out)${formatTag}`
                  : `${mp.score} left${legsNeeded > 1 || setsNeeded > 1 ? ` (${mp.setsWon}S/${mp.legsWon}L)` : ''}`,
            };
          });

        next.players.forEach((mp) => {
          const isW = mp.id === p.id;
          perPlayer[mp.id] = {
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
              : typeof mp.startScore === 'number' && mp.startScore !== next.startScore
                ? { startScore: mp.startScore }
                : {}),
            ...(mp.hitMap ? { heatmap: JSON.parse(JSON.stringify(mp.hitMap)) } : {}),
          };
        });

        const worm = next.players.map((pl) => ({
          id: pl.id,
          name: pl.name,
          color: pl.color,
          scoreHistory: [...pl.scoreHistory],
        }));

        const burstHeadline = isCamden ? 'CHAMPION!' : 'CHECKOUT!';
        const burstSub = isCamden
          ? `${p.name} · ${buildCamdenTitle(camdenYr)} (${winLabel})`
          : `${turnTotal} · ${winLabel}`;
        const summary = isCamden
          ? wonViaBullHunt
            ? `Camden Classic ${camdenYr} · Cleared 251 (${p.camdenSingleOutDart || 'Single'}) then hit ${winLabel} in ${p.camdenBullDarts || 1} dart${(p.camdenBullDarts || 1) === 1 ? '' : 's'}! · ${p.dartsThrown} throws`
            : `Camden Classic ${camdenYr} · 501 Double Out ${turnTotal} (${winLabel}) · 3-Dart Avg ${avg} · ${p.dartsThrown} throws`
          : `Checkout ${turnTotal} (${winLabel}) · 3-Dart Avg ${avg}${formatTag} · ${p.dartsThrown} throws`;

        triggerBurst(burstHeadline, burstSub, 'gold');
        finishMatchAndSave(
          next,
          p,
          summary,
          (dbP, mpRaw) => {
            const mp = mpRaw as X01MatchState['players'][number];
            const isW = mp.id === p.id;
            const variantKey = isCamden
              ? mp.camdenTier === '251'
                ? 251
                : 501
              : next.startScore;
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
          perPlayer,
          scoreboard,
          worm
        );
      };

      // The Camden Classic: 251 player already cleared their single-out -> Bull Hunt!
      if (isBullHunt) {
        p.camdenBullDarts = (p.camdenBullDarts || 0) + 1;
        const isWinBull = baseNum === 25 && (next.camdenBull25Allowed ? mult >= 1 : mult === 2);
        next.currentDarts.push({
          label,
          score: 0,
          mult,
          base: baseNum,
        });
        next.multiplier = 1;

        if (isWinBull) {
          emitSfx('win');
          p.legsWon += 1;
          p.setsWon += 1;
          p.scoreHistory.push(0);
          const wonLegDarts = p.legDartsThrown;
          if (!Array.isArray(next.currentLegTurns)) next.currentLegTurns = [];
          next.currentLegTurns.push({
            playerId: p.id,
            playerName: p.name,
            playerColor: p.color,
            darts: next.currentDarts.map((d) => d.label),
            total: 0,
            remaining: 0,
            isCheckout: true,
            note: `Bull Hunt Win (${label})`,
          });
          if (!Array.isArray(next.legHistory)) next.legHistory = [];
          next.legHistory.push({
            legNumber: next.currentLeg,
            setNumber: next.currentSet,
            winnerId: p.id,
            winnerName: p.name,
            winnerColor: p.color,
            darts: wonLegDarts,
            checkout: p.camdenSingleOutScore || 0,
            checkoutLabel: label,
            turns: [...next.currentLegTurns],
          });
          next.currentLegTurns = [];
          completeX01Victory(0, label, wonLegDarts, true);
          return;
        }

        emitImpact(impactKind);
        if (next.currentDarts.length === 3) {
          finishTurn(0);
        }
        commitLocalMatch(next);
        return;
      }

      if (!p.opened) {
        if (isDouble) {
          p.opened = true;
          showToast(`${p.name} is in!`);
        } else {
          next.currentDarts.push({ label: `${label}(X)`, score: 0, mult, base: baseNum });
          emitImpact(impactKind);
          next.multiplier = 1;
          if (next.currentDarts.length === 3) finishTurn(0);
          commitLocalMatch(next);
          return;
        }
      }

      const newScore = p.score - points;
      const isBust =
        newScore < 0 ||
        (effectiveDoubleOut && newScore === 1) ||
        (effectiveDoubleOut && newScore === 0 && !isDouble);

      if (isBust) {
        emitSfx('bust');
        emitBustVoice(next.turnStartScore);
        triggerShake();
        triggerBurst('BUST', `${p.name} · Reset to ${next.turnStartScore}`, 'danger');
        p.busts += 1;
        const priorTurnPts = next.currentDarts.reduce((s, d) => s + d.score, 0);
        p.totalPointsScored = Math.max(0, p.totalPointsScored - priorTurnPts);
        p.score = next.turnStartScore;
        p.opened = next.turnStartOpened;
        const remDarts = 3 - (next.currentDarts.length + 1);
        p.dartsThrown += remDarts;
        p.legDartsThrown += remDarts;
        if (p.first9Darts < 9) p.first9Darts = Math.min(9, p.first9Darts + remDarts);
        p.lastTurnScore = 0;
        p.scoreHistory.push(p.score);
        if (!Array.isArray(next.currentLegTurns)) next.currentLegTurns = [];
        next.currentLegTurns.push({
          playerId: p.id,
          playerName: p.teamMembers?.length ? `${p.name} (${getActiveThrowerName(p)})` : p.name,
          playerColor: p.color,
          darts: [...next.currentDarts.map((d) => d.label), label],
          total: 0,
          remaining: p.score,
          isBust: true,
        });
        rotateTeamMember(p);

        next.currentDarts = [];
        next.multiplier = 1;
        next.turnIndex = (next.turnIndex + 1) % next.players.length;
        next.turnStartScore = next.players[next.turnIndex].score;
        next.turnStartOpened = next.players[next.turnIndex].opened;
        commitLocalMatch(next);
        return;
      }

      p.score = newScore;
      p.totalPointsScored += points;
      if (p.dartsThrown <= 9) p.first9Points += points;
      next.currentDarts.push({ label, score: points, mult, base: baseNum });
      next.multiplier = 1;

      if (newScore === 0) {
        const turnTotal = next.currentDarts.reduce((s, d) => s + d.score, 0);
        if (turnTotal > p.bestTurn) p.bestTurn = turnTotal;
        if (turnTotal === 180) p.c180 += 1;
        else if (turnTotal >= 140) p.c140 += 1;
        else if (turnTotal >= 100) p.c100 += 1;
        else if (turnTotal >= 60) p.c60 += 1;
        p.scoreHistory.push(0);

        // The Camden Classic: 251 player cleared single-out -> unlock permanent Bull Hunt!
        if (isCamden251 && !p.camdenBullUnlocked) {
          p.camdenBullUnlocked = true;
          p.camdenSingleOutDart = label;
          p.camdenSingleOutScore = turnTotal;
          emitCheer('big');
          triggerBurst(
            'BULL HUNT!',
            `${p.name} cleared 251 · Hit ${next.camdenBull25Allowed ? '25 or Bull' : 'Bullseye'} to win!`,
            'gold'
          );
          if (next.currentDarts.length === 3) {
            finishTurn(turnTotal);
          }
          commitLocalMatch(next);
          return;
        }

        p.legsWon += 1;
        const legsNeeded = next.legsToWin || 1;
        const setsNeeded = next.setsToWin || 1;
        const wonLegDarts = p.legDartsThrown;

        if (!Array.isArray(next.currentLegTurns)) next.currentLegTurns = [];
        next.currentLegTurns.push({
          playerId: p.id,
          playerName: p.teamMembers?.length ? `${p.name} (${getActiveThrowerName(p)})` : p.name,
          playerColor: p.color,
          darts: next.currentDarts.map((d) => d.label),
          total: turnTotal,
          remaining: 0,
          isCheckout: true,
        });
        if (!Array.isArray(next.legHistory)) next.legHistory = [];
        next.legHistory.push({
          legNumber: next.currentLeg,
          setNumber: next.currentSet,
          winnerId: p.id,
          winnerName: p.name,
          winnerColor: p.color,
          darts: wonLegDarts,
          checkout: turnTotal,
          checkoutLabel: label,
          turns: [...next.currentLegTurns],
        });
        next.currentLegTurns = [];
        rotateTeamMember(p);

        if (p.legsWon >= legsNeeded) {
          p.setsWon += 1;
          next.players.forEach((pl) => {
            pl.legsWon = 0;
          });
          if (p.setsWon < setsNeeded) {
            next.currentSet += 1;
            next.currentLeg = 1;
            next.currentDarts = [];
            next.undoStack = [];
            next.players.forEach((pl) => {
              pl.score = pl.camdenBullUnlocked ? 0 : (pl.startScore ?? next.startScore);
              pl.opened = next.camdenClassic ? true : !next.doubleIn;
              pl.lastTurnScore = null;
              pl.legDartsThrown = 0;
            });
            next.turnIndex = (next.currentLeg + next.currentSet) % next.players.length;
            next.turnStartScore = next.players[next.turnIndex].score;
            next.turnStartOpened = next.players[next.turnIndex].opened;
            emitSfx('win');
            emitSetWonVoice(p.name);
            triggerBurst('SET WON!', `${p.name} · Set ${next.currentSet}`, 'gold');
            commitLocalMatch(next);
            return;
          }
        } else {
          next.currentLeg += 1;
          next.currentDarts = [];
          next.undoStack = [];
          next.players.forEach((pl) => {
            pl.score = pl.camdenBullUnlocked ? 0 : (pl.startScore ?? next.startScore);
            pl.opened = next.camdenClassic ? true : !next.doubleIn;
            pl.lastTurnScore = null;
            pl.legDartsThrown = 0;
          });
          next.turnIndex = next.currentLeg % next.players.length;
          next.turnStartScore = next.players[next.turnIndex].score;
          next.turnStartOpened = next.players[next.turnIndex].opened;
          emitSfx('win');
          emitLegWonVoice(p.name, turnTotal);
          triggerBurst('LEG WON!', `${p.name} · Leg ${next.currentLeg}`, 'accent');
          commitLocalMatch(next);
          return;
        }

        completeX01Victory(turnTotal, label, wonLegDarts, false);
        return;
      }

      emitImpact(impactKind);

      if (next.currentDarts.length === 3) {
        const turnTotal = next.currentDarts.reduce((s, d) => s + d.score, 0);
        finishTurn(turnTotal);
      }
      commitLocalMatch(next);
    },
    [
      beginFeedbackCycle,
      commitLocalMatch,
      emitBustVoice,
      emitCheer,
      emitImpact,
      emitLegWonVoice,
      emitScoreVoice,
      emitSetWonVoice,
      emitSfx,
      finishMatchAndSave,
      showToast,
      triggerBurst,
      triggerShake,
    ]
  );

  // Cricket Handler
  const handleCricketDart = useCallback(
    (target: number, forcedMult?: 1 | 2 | 3) => {
      const curr = matchRef.current;
      if (!curr || curr.mode !== 'cricket' || curr._finished) return;
      const chosenMult: 1 | 2 | 3 = target === 0 ? 1 : forcedMult ?? curr.multiplier;
      if (target === 25 && chosenMult === 3) {
        showToast('No triple bull. Choose Single or Double.', true);
        return;
      }

      beginFeedbackCycle();
      const next: CricketMatchState = cloneMatchForUpdate(curr);
      next.undoStack = pushSnapshot(curr);

      const p = next.players[next.turnIndex];
      const mult: 1 | 2 | 3 = chosenMult;
      const label =
        target === 0
          ? 'MISS'
          : `${mult === 3 ? 'T' : mult === 2 ? 'D' : ''}${target === 25 ? 'Bull' : target}`;

      p.darts += 1;
      if (p.darts % 3 === 1) p.rounds += 1;
      p.hitMap = recordDartToHitMap(p.hitMap ?? createEmptyHitMap(), target, mult);
      if (p.teamMembers?.length) {
        const mIdx = p.activeMemberIdx ?? 0;
        const member = p.teamMembers[mIdx];
        if (member) {
          member.hitMap = recordDartToHitMap(member.hitMap ?? createEmptyHitMap(), target, mult);
        }
      }

      let scoredThisDart = 0;

      if (target !== 0) {
        p.totalMarks += mult;
        if (target === 25) {
          if (mult === 2) p.bulls += 1;
          else p.singleBulls += 1;
        } else {
          if (mult === 3) p.triples += 1;
          else if (mult === 2) p.doubles += 1;
        }
        const currentMarks = p.marks[target];
        const totalNewMarks = currentMarks + mult;
        const scoringHits = Math.max(0, totalNewMarks - 3) - Math.max(0, currentMarks - 3);
        p.marks[target] = Math.min(3, totalNewMarks);

        const anyOpponentOpen = next.players.some(
          (opp, idx) => idx !== next.turnIndex && opp.marks[target] < 3
        );
        if (scoringHits > 0 && anyOpponentOpen) {
          scoredThisDart = scoringHits * target;
          p.points += scoredThisDart;
        }
      }
      next.turnPoints = (next.turnPoints || 0) + scoredThisDart;

      const cricketImpact: DartImpactKind =
        target === 0
          ? 'miss'
          : target === 25
            ? mult === 2
              ? 'innerBull'
              : 'outerBull'
            : mult === 3
              ? 'triple'
              : mult === 2
                ? 'double'
                : 'single';
      emitImpact(cricketImpact);

      next.currentDarts.push(label);
      next.multiplier = 1;

      const allClosed = next.targets.every((t) => p.marks[t] >= 3);
      const bestPoints = next.players.every((opp) => p.points >= opp.points);

      if (allClosed && bestPoints) {
        const mpr = p.rounds > 0 ? (p.totalMarks / p.rounds).toFixed(2) : '0.00';
        const perPlayer: Record<string, any> = {};
        const scoreboard: HistoryScoreboardRow[] = [...next.players]
          .sort((a, b) => b.points - a.points)
          .map((mp) => ({
            playerId: mp.id,
            name: mp.name,
            scoreText: `${mp.points} pts`,
          }));
        next.players.forEach((mp) => {
          perPlayer[mp.id] = {
            played: 1,
            won: mp.id === p.id ? 1 : 0,
            roundsPlayed: mp.rounds,
            totalMarks: mp.totalMarks,
            triples: mp.triples,
            doubles: mp.doubles,
            doubleBulls: mp.bulls,
            singleBulls: mp.singleBulls,
            pointsScored: mp.points,
            dartsThrown: mp.darts,
            targetsClosed: next.targets.filter((t) => mp.marks[t] >= 3).length,
            marks: { ...mp.marks },
            ...(typeof mp.startingMarks === 'number' && mp.startingMarks > 0
              ? { startingMarks: mp.startingMarks }
              : {}),
          };
        });

        finishMatchAndSave(
          next,
          p,
          `Final score ${p.points} pts · MPR ${mpr}`,
          (dbP, mpRaw) => {
            const mp = mpRaw as CricketMatchState['players'][number];
            const c = dbP.stats.cricket;
            c.games += 1;
            if (mp.id === p.id) c.wins += 1;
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
          perPlayer,
          scoreboard
        );
        return;
      }

      if (next.currentDarts.length === 3) {
        const turnPts = next.turnPoints || 0;
        if (!Array.isArray(next.turnHistory)) next.turnHistory = [];
        next.turnHistory = [
          ...next.turnHistory,
          {
            playerId: p.id,
            playerName: p.teamMembers?.length ? `${p.name} (${getActiveThrowerName(p)})` : p.name,
            playerColor: p.color,
            darts: [...next.currentDarts],
            total: turnPts,
          },
        ].slice(-120);
        if (p.teamMembers && p.teamMembers.length > 1) {
          p.activeMemberIdx = ((p.activeMemberIdx ?? 0) + 1) % p.teamMembers.length;
        }
        if (isBedAndBreakfastTurn(next.currentDarts)) {
          emitScoreVoice(26, next.currentDarts);
        } else if (turnPts > 0) {
          emitScoreVoice(turnPts, next.currentDarts);
        } else {
          emitCalloutVoice('No score!', 'normal', 'no_score');
        }
        next.currentDarts = [];
        next.turnPoints = 0;
        next.turnIndex = (next.turnIndex + 1) % next.players.length;
      }
      commitLocalMatch(next);
    },
    [
      beginFeedbackCycle,
      commitLocalMatch,
      emitCalloutVoice,
      emitImpact,
      emitScoreVoice,
      finishMatchAndSave,
      showToast,
    ]
  );

  // Golf Handler
  const applyGolfResult = useCallback(
    (next: GolfMatchState, strokes: number) => {
      const pool = getGolfActivePlayers(next);
      const p = pool[next.turnIndex] || pool[0];

      if (next.playoffMode === 'sudden_death') {
        p.suddenDeathStrokes += strokes;
      } else {
        p.holes[next.currentHole - 1] = strokes;
        if (next.currentHole >= 19) p.playoffStrokes += strokes;
      }
      p.totalStrokes += strokes;

      if (strokes === 1) {
        triggerBurst('HOLE IN ONE!', p.name, 'gold');
      } else if (strokes === 2) {
        triggerBurst('BIRDIE', p.name, 'accent');
      } else if (strokes >= 5) {
        triggerBurst('DOUBLE BOGEY', p.name, 'danger');
      }

      if (next.turnIndex < pool.length - 1) {
        next.turnIndex += 1;
        commitLocalMatch(next);
        return;
      }

      if (next.playoffMode === 'regulation') {
        if (next.currentHole < 18) {
          next.currentHole += 1;
          next.turnIndex = 0;
          commitLocalMatch(next);
          return;
        }
        const min18 = Math.min(...next.players.map((pl) => pl.totalStrokes));
        const tied18 = next.players.filter((pl) => pl.totalStrokes === min18);
        if (tied18.length > 1) {
          next.playoffMode = '19_20';
          next.currentHole = 19;
          next.maxHoles = 20;
          next.contenderIds = tied18.map((pl) => pl.id);
          next.turnIndex = 0;
          showToast(`Tied at ${min18}! Playoff Holes 19 & 20.`);
          emitCalloutVoice('Playoff! Holes 19 and 20!', 'high', 'playoff');
          commitLocalMatch(next);
          return;
        }
      } else if (next.playoffMode === '19_20') {
        if (next.currentHole < 20) {
          next.currentHole += 1;
          next.turnIndex = 0;
          commitLocalMatch(next);
          return;
        }
        const min20 = Math.min(...pool.map((pl) => pl.totalStrokes));
        const tied20 = pool.filter((pl) => pl.totalStrokes === min20);
        if (tied20.length > 1) {
          next.playoffMode = 'sudden_death';
          next.suddenDeathRound = 1;
          next.contenderIds = tied20.map((pl) => pl.id);
          pool.forEach((pl) => {
            pl.suddenDeathStrokes = 0;
          });
          next.turnIndex = 0;
          showToast('Still tied! Sudden Death begins.');
          emitCalloutVoice('Sudden death!', 'high', 'sudden_death');
          commitLocalMatch(next);
          return;
        }
      } else if (next.playoffMode === 'sudden_death') {
        const minSd = Math.min(...pool.map((pl) => pl.suddenDeathStrokes));
        const tiedSd = pool.filter((pl) => pl.suddenDeathStrokes === minSd);
        if (tiedSd.length > 1) {
          next.suddenDeathRound += 1;
          next.contenderIds = tiedSd.map((pl) => pl.id);
          pool.forEach((pl) => {
            pl.suddenDeathStrokes = 0;
          });
          next.turnIndex = 0;
          showToast(`Tied again! Sudden Death round #${next.suddenDeathRound}.`);
          emitCalloutVoice(
            `Sudden death, round ${next.suddenDeathRound}!`,
            'high',
            'sudden_death'
          );
          commitLocalMatch(next);
          return;
        }
      }

      const sorted = [...next.players].sort((a, b) => a.totalStrokes - b.totalStrokes);
      const winner = sorted[0];
      const perPlayer: Record<string, any> = {};
      const scoreboard: HistoryScoreboardRow[] = sorted.map((mp) => ({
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
        perPlayer[mp.id] = {
          played: 1,
          won: mp.id === winner.id ? 1 : 0,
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
          ...(typeof mp.handicap === 'number' && mp.handicap !== 0
            ? { handicap: mp.handicap }
            : {}),
        };
      });

      const playoffTag =
        next.playoffMode === 'sudden_death'
          ? ' (Sudden Death)'
          : next.playoffMode === '19_20'
            ? ' (H19-20 Playoff)'
            : '';

      finishMatchAndSave(
        next,
        winner,
        `Total ${winner.totalStrokes} strokes (${formatGolfRel(winner.totalStrokes - 54)})${playoffTag}`,
        (dbP, mpRaw) => {
          const mp = mpRaw as GolfMatchState['players'][number];
          const g = dbP.stats.golf;
          const ps = perPlayer[mp.id];
          g.rounds += 1;
          if (mp.id === winner.id) g.wins += 1;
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
        perPlayer,
        scoreboard
      );
    },
    [commitLocalMatch, emitCalloutVoice, finishMatchAndSave, showToast, triggerBurst]
  );

  const handleGolfHoleResult = useCallback(
    (strokes: number) => {
      const curr = matchRef.current;
      if (!curr || curr.mode !== 'golf' || curr._finished) return;
      beginFeedbackCycle();
      const next: GolfMatchState = cloneMatchForUpdate(curr);
      next.undoStack = pushSnapshot(curr);
      if (strokes === 1) {
        emitSfx('holeInOne');
        emitCalloutVoice('Hole in one!', 'high', 'ace');
      } else if (strokes === 2) {
        emitSfx('birdie');
        emitCalloutVoice('Birdie!', 'normal', 'birdie');
      } else if (strokes === 3) {
        emitSfx('par');
        emitCalloutVoice('Par', 'normal', 'par');
      } else {
        emitSfx('bogey');
        emitCalloutVoice('Double bogey', 'normal', 'double_bogey');
      }
      applyGolfResult(next, strokes);
    },
    [applyGolfResult, beginFeedbackCycle, emitCalloutVoice, emitSfx]
  );

  const handleGolfDart = useCallback(
    (code: 'D' | 'T' | 'S' | 'M') => {
      const curr = matchRef.current;
      if (!curr || curr.mode !== 'golf' || curr._finished) return;
      beginFeedbackCycle();
      const next: GolfMatchState = cloneMatchForUpdate(curr);
      next.undoStack = pushSnapshot(curr);
      next.currentDarts.push(code);
      if (code === 'D') {
        emitSfx('holeInOne');
      } else if (code === 'T') {
        emitSfx('birdie');
      } else if (code === 'S') {
        emitSfx('par');
      } else {
        emitSfx('bogey');
      }

      if (next.currentDarts.length === 3) {
        const strokeMap = { D: 1, T: 2, S: 3, M: 5 };
        const best = Math.min(...next.currentDarts.map((c) => strokeMap[c]));
        if (best === 1) {
          emitCalloutVoice('Hole in one!', 'high', 'ace');
        } else if (best === 2) {
          emitCalloutVoice('Birdie!', 'normal', 'birdie');
        } else if (best === 3) {
          emitCalloutVoice('Par', 'normal', 'par');
        } else if (best === 5) {
          emitCalloutVoice('Double bogey', 'normal', 'double_bogey');
        }
        next.currentDarts = [];
        applyGolfResult(next, best);
      } else {
        commitLocalMatch(next);
      }
    },
    [applyGolfResult, beginFeedbackCycle, commitLocalMatch, emitCalloutVoice, emitSfx]
  );

  // Killer Handler (FIXED from duplicate function name bug!)
  const handleKillerDart = useCallback(
    (num: number, forcedMult?: 1 | 2 | 3) => {
      const curr = matchRef.current;
      if (!curr || curr.mode !== 'killer' || curr._finished) return;
      beginFeedbackCycle();
      const next: KillerMatchState = cloneMatchForUpdate(curr);
      next.undoStack = pushSnapshot(curr);

      const p = next.players[next.turnIndex];
      const mult = num === 0 ? 1 : forcedMult ?? next.multiplier;
      const label = num === 0 ? 'MISS' : `${mult === 3 ? 'T' : mult === 2 ? 'D' : ''}${num}`;
      next.currentDarts.push(label);
      p.hitMap = recordDartToHitMap(p.hitMap ?? createEmptyHitMap(), num, mult);

      if (num > 0) {
        if (num === p.targetNum) {
          if (!p.isKiller && mult === 2) {
            if (settingsRef.current.killerSingleKillerOnly) {
              next.players.forEach((pl) => {
                pl.isKiller = false;
              });
            }
            p.isKiller = true;
            let killerSubtitle = p.name;
            if (settingsRef.current.killerAllowRegainLife && p.lives < next.startLives) {
              p.lives += 1;
              killerSubtitle = `${p.name} · +1 life`;
            }
            triggerBurst('KILLER!', killerSubtitle, 'gold');
            emitImpact('double');
            emitCheer('big');
          } else if (p.isKiller) {
            p.lives = Math.max(0, p.lives - 1);
            p.selfHits += 1;
            emitSfx('bust');
            triggerShake();
            triggerBurst('-1 LIFE', `${p.name} · Own number`, 'danger');
          } else {
            emitImpact(mult === 3 ? 'triple' : mult === 2 ? 'double' : 'single');
          }
        } else {
          const rival = next.players.find((pl) => pl.targetNum === num && pl.lives > 0);
          if (rival && p.isKiller) {
            const wasAlive = rival.lives > 0;
            rival.lives = Math.max(0, rival.lives - mult);
            p.kills += wasAlive ? mult : 0;
            if (wasAlive && rival.lives === 0) {
              p.eliminations += 1;
              emitSfx('win');
              emitCalloutVoice(`${rival.name} is eliminated!`, 'high');
              triggerBurst('ELIMINATED', `${rival.name} by ${p.name}`, 'danger');
            } else {
              emitImpact(mult === 3 ? 'triple' : mult === 2 ? 'double' : 'single');
              showToast(`${p.name} took ${mult} ${mult === 1 ? 'life' : 'lives'} from ${rival.name}`);
            }
          } else {
            emitImpact(mult === 3 ? 'triple' : mult === 2 ? 'double' : 'single');
          }
        }
      } else {
        emitImpact('miss');
      }

      next.multiplier = 1;

      const alive = next.players.filter((pl) => pl.lives > 0);
      if (alive.length === 1) {
        const winner = alive[0];
        const perPlayer: Record<string, any> = {};
        const scoreboard: HistoryScoreboardRow[] = [...next.players]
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
          perPlayer[mp.id] = {
            played: 1,
            won: mp.id === winner.id ? 1 : 0,
            kills: mp.kills,
            selfHits: mp.selfHits,
            eliminations: mp.eliminations,
            targetNum: mp.targetNum,
            livesLeft: mp.lives,
            startLives: mp.startLives ?? next.startLives,
            wasKiller: mp.isKiller,
          };
        });
        finishMatchAndSave(
          next,
          winner,
          `Last player standing with ${winner.lives} ${winner.lives === 1 ? 'life' : 'lives'} · ${winner.kills} kills`,
          (dbP, mpRaw) => {
            const mp = mpRaw as KillerMatchState['players'][number];
            const k = dbP.stats.killer;
            k.games += 1;
            if (mp.id === winner.id) k.wins += 1;
            k.kills += mp.kills;
            k.selfHits += mp.selfHits;
            k.eliminations += mp.eliminations;
          },
          perPlayer,
          scoreboard
        );
        return;
      }

      if (next.currentDarts.length === 3 || p.lives <= 0) {
        if (!Array.isArray(next.turnHistory)) next.turnHistory = [];
        next.turnHistory = [
          ...next.turnHistory,
          {
            playerId: p.id,
            playerName: p.name,
            playerColor: p.color,
            darts: [...next.currentDarts],
            total: p.lives,
            note: p.lives <= 0 ? 'Eliminated' : p.isKiller ? 'Killer' : 'Need Dbl',
          },
        ].slice(-120);
        if (next.currentDarts.length === 3 && next.currentDarts.every((d) => d === 'MISS')) {
          emitCalloutVoice('No score!', 'normal', 'no_score');
        } else if (
          next.currentDarts.length === 3 &&
          p.lives > 0 &&
          !pendingFeedbackRef.current?.voiceText &&
          isBedAndBreakfastTurn(next.currentDarts)
        ) {
          emitScoreVoice(26, next.currentDarts);
        }
        next.currentDarts = [];
        let nextIdx = (next.turnIndex + 1) % next.players.length;
        let guard = 0;
        while (next.players[nextIdx].lives <= 0 && guard < next.players.length) {
          nextIdx = (nextIdx + 1) % next.players.length;
          guard++;
        }
        next.turnIndex = nextIdx;
      }
      commitLocalMatch(next);
    },
    [
      beginFeedbackCycle,
      commitLocalMatch,
      emitCalloutVoice,
      emitCheer,
      emitImpact,
      emitScoreVoice,
      emitSfx,
      finishMatchAndSave,
      showToast,
      triggerBurst,
      triggerShake,
    ]
  );

  // Extra Modes Finish helper
  const finishExtraMatch = useCallback(
    (next: ExtraMatchState, forcedWinner?: ExtraMatchState['players'][number]) => {
      if (next.mode === 'shanghai' || next.mode === 'bermuda') {
        next.players.forEach((mp) => {
          if (!Array.isArray(mp.scoreHistory)) mp.scoreHistory = [0];
          const expectedLen = next.round + 1;
          if (mp.scoreHistory.length < expectedLen) mp.scoreHistory.push(mp.score);
        });
      }
      const sorted = [...next.players].sort((a, b) => b.score - a.score);
      const winner = forcedWinner || sorted[0];
      const perPlayer: Record<string, any> = {};
      const scoreboard: HistoryScoreboardRow[] = sorted.map((mp) => ({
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
        perPlayer[mp.id] = {
          played: 1,
          won: mp.id === winner.id ? 1 : 0,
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
                clockContinueOnThree: Boolean(next.clockContinueOnThree),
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
          ...(typeof mp.handicapStart === 'number' ? { handicapStart: mp.handicapStart } : {}),
        };
      });
      const worm =
        next.mode === 'shanghai' || next.mode === 'bermuda'
          ? next.players.map((pl) => ({
              id: pl.id,
              name: pl.name,
              color: pl.color,
              scoreHistory: [...pl.scoreHistory],
            }))
          : undefined;

      finishMatchAndSave(
        next,
        winner,
        `Final score ${winner.score} pts`,
        (dbP, mp) => {
          dbP.stats.extraModes.games += 1;
          if (mp.id === winner.id) dbP.stats.extraModes.wins += 1;
        },
        perPlayer,
        scoreboard,
        worm
      );
    },
    [finishMatchAndSave]
  );

  // Extra Modes Dart Handler
  const handleExtraDart = useCallback(
    (num: number, forcedMult?: 1 | 2 | 3) => {
      const curr = matchRef.current;
      if (
        !curr ||
        !['clock', 'shanghai', 'bobs27', 'bermuda', 'scram'].includes(curr.mode) ||
        curr._finished
      ) {
        return;
      }

      beginFeedbackCycle();
      const next: ExtraMatchState = cloneMatchForUpdate(curr as ExtraMatchState);
      next.undoStack = pushSnapshot(curr);

      const p = next.players[next.turnIndex];
      const mult = forcedMult ?? (num === 0 ? 1 : next.multiplier);
      const label =
        num === 0
          ? 'MISS'
          : `${mult === 3 ? 'T' : mult === 2 ? 'D' : ''}${num === 25 ? 'Bull' : num}`;
      next.currentDarts.push(label);
      p.dartsThrown += 1;
      p.hitMap = recordDartToHitMap(p.hitMap ?? createEmptyHitMap(), num, mult);

      let extraTurnPoints = next.turnPoints || 0;
      let clockHit = false;

      if (next.mode === 'clock') {
        const wanted = p.clockStep <= 20 ? p.clockStep : 25;
        const isBullStage = p.clockStep >= 21 || num === 25;
        if (num === wanted || (isBullStage && num === 25)) {
          if (num === 25 && next.clockBullDoubleOnly && mult < 2) {
            showToast('Need a Double Bull to finish!', true);
          } else {
            clockHit = true;
            const allowSkips = next.clockDoubleTripleSkips !== false;
            const stepGain = allowSkips ? mult : 1;
            p.clockStep += stepGain;
            p.score += stepGain * 10;
            extraTurnPoints += stepGain;
            p.targetHits = (p.targetHits || 0) + 1;
            if (mult === 2) p.doublesHit = (p.doublesHit || 0) + 1;
            if (mult === 3) p.triplesHit = (p.triplesHit || 0) + 1;
            if (num === 25 || p.clockStep > 25) {
              emitCalloutVoice(
                mult === 2 ? 'Bullseye!' : 'Bull!',
                'high',
                mult === 2 ? 'bullseye' : 'bull'
              );
              next.currentDarts = [];
              next.turnMults = [];
              next.turnPoints = 0;
              next.clockBonusTurn = false;
              finishExtraMatch(next, p);
              return;
            }
          }
        }
        next.turnMults = [...(next.turnMults || []), clockHit ? 1 : 0];
      } else if (next.mode === 'shanghai') {
        if (num === next.round) {
          const dartPts = num * mult;
          p.score += dartPts;
          extraTurnPoints += dartPts;
          p.targetHits = (p.targetHits || 0) + 1;
          if (mult === 2) p.doublesHit = (p.doublesHit || 0) + 1;
          if (mult === 3) p.triplesHit = (p.triplesHit || 0) + 1;
          next.turnMults = [...(next.turnMults || []), mult];
          if (
            next.turnMults.includes(1) &&
            next.turnMults.includes(2) &&
            next.turnMults.includes(3)
          ) {
            p.shanghaiWin = true;
            triggerBurst('SHANGHAI!', `${p.name} wins!`, 'gold');
            emitSfx('max180');
            emitCalloutVoice(`Shanghai! ${p.name} wins!`, 'high', 'shanghai');
            next.currentDarts = [];
            next.turnMults = [];
            next.turnPoints = 0;
            finishExtraMatch(next, p);
            return;
          }
        }
      } else if (next.mode === 'bobs27') {
        const wanted = next.round <= 20 ? next.round : 25;
        if (num === wanted && mult === 2) {
          const dartPts = wanted === 25 ? 50 : wanted * 2;
          p.score += dartPts;
          extraTurnPoints += dartPts;
          p.targetHits = (p.targetHits || 0) + 1;
          p.doublesHit = (p.doublesHit || 0) + 1;
        }
      } else if (next.mode === 'bermuda') {
        const target = next.berTargets[next.round - 1];
        const hitMatch =
          (target === 'DOUBLE' && mult === 2 && num > 0) ||
          (target === 'TRIPLE' && mult === 3 && num > 0) ||
          num === target;
        if (hitMatch) {
          const dartPts = (num === 25 ? 25 : num) * mult;
          p.score += dartPts;
          extraTurnPoints += dartPts;
          p.targetHits = (p.targetHits || 0) + 1;
          if (mult === 2) p.doublesHit = (p.doublesHit || 0) + 1;
          if (mult === 3) p.triplesHit = (p.triplesHit || 0) + 1;
        }
      } else if (next.mode === 'scram') {
        const isStopper = next.turnIndex === next.scramStopperIdx;
        if (num >= 15 || num === 25) {
          if (isStopper) {
            if (!next.scramClosed[num]) {
              next.scramClosed[num] = true;
              p.targetsClosed = (p.targetsClosed || 0) + 1;
              extraTurnPoints += 1;
              const scramTargets = [20, 19, 18, 17, 16, 15, 25];
              if (scramTargets.every((t) => next.scramClosed[t])) {
                emitImpact('single');
                next.currentDarts = [];
                next.multiplier = 1;
                next.turnPoints = 0;
                if (next.scramHalf === 1 && next.players.length >= 2) {
                  next.scramHalf = 2;
                  next.round = 2;
                  next.scramStopperIdx = (next.scramStopperIdx + 1) % next.players.length;
                  next.scramClosed = {
                    15: false,
                    16: false,
                    17: false,
                    18: false,
                    19: false,
                    20: false,
                    25: false,
                  };
                  next.turnIndex = next.scramStopperIdx;
                  showToast(`All closed! ${next.players[next.scramStopperIdx].name} is now Stopper.`);
                  emitCalloutVoice('All closed! Switch roles!', 'high', 'all_closed');
                  commitLocalMatch(next);
                  return;
                }
                finishExtraMatch(next);
                return;
              }
            }
          } else if (!next.scramClosed[num]) {
            const dartPts = (num === 25 ? 25 : num) * mult;
            p.score += dartPts;
            extraTurnPoints += dartPts;
            if (next.scramHalf === 2 && p.score > next.players[next.scramStopperIdx].score) {
              emitSfx('win');
              next.currentDarts = [];
              next.multiplier = 1;
              next.turnPoints = 0;
              showToast(`${p.name} took the lead to win Scram!`);
              finishExtraMatch(next, p);
              return;
            }
          }
        }
      }

      next.turnPoints = extraTurnPoints;

      const extraImpact: DartImpactKind =
        num === 0
          ? 'miss'
          : num === 25
            ? mult === 2
              ? 'innerBull'
              : 'outerBull'
            : mult === 3
              ? 'triple'
              : mult === 2
                ? 'double'
                : 'single';
      emitImpact(extraImpact);
      next.multiplier = 1;

      const clockMissedInBonus =
        next.mode === 'clock' && Boolean(next.clockBonusTurn) && !clockHit;
      const clockThreeHits =
        next.mode === 'clock' &&
        Boolean(next.clockContinueOnThree) &&
        next.currentDarts.length === 3 &&
        next.turnMults.length === 3 &&
        next.turnMults.every((v) => v > 0);

      if (clockThreeHits) {
        const wasBonus = Boolean(next.clockBonusTurn);
        if (p.clockStep <= 20) {
          emitCalloutVoice(`On ${p.clockStep}!`, 'normal', `score_${p.clockStep}`);
        } else if (next.clockBullDoubleOnly) {
          emitCalloutVoice('Need double bull!', 'normal', 'need_double_bull');
        } else {
          emitCalloutVoice('On Bull!', 'normal', 'bull');
        }
        triggerBurst(
          wasBonus ? '3 MORE!' : '3 / 3!',
          wasBonus ? `${p.name} keeps going!` : `${p.name} throws until miss`,
          'gold'
        );
        showToast(
          wasBonus
            ? `Another 3 hits! ${p.name} keeps throwing`
            : `All 3 hit! ${p.name} keeps throwing until a miss`
        );
        if (!Array.isArray(next.turnHistory)) next.turnHistory = [];
        next.turnHistory = [
          ...next.turnHistory,
          {
            playerId: p.id,
            playerName: p.name,
            playerColor: p.color,
            darts: [...next.currentDarts],
            total: extraTurnPoints,
            note: `Step ${p.clockStep <= 20 ? p.clockStep : 'BULL'} · 3/3`,
          },
        ].slice(-120);
        next.currentDarts = [];
        next.turnMults = [];
        next.turnPoints = 0;
        next.clockBonusTurn = true;
        commitLocalMatch(next);
        return;
      }

      if (clockMissedInBonus) {
        if (p.clockStep <= 20) {
          emitCalloutVoice(`On ${p.clockStep}!`, 'normal', `score_${p.clockStep}`);
        } else if (next.clockBullDoubleOnly) {
          emitCalloutVoice('Need double bull!', 'normal', 'need_double_bull');
        } else {
          emitCalloutVoice('On Bull!', 'normal', 'bull');
        }
        showToast(`Missed! ${p.name}'s streak ends`, true);
        if (!Array.isArray(next.turnHistory)) next.turnHistory = [];
        next.turnHistory = [
          ...next.turnHistory,
          {
            playerId: p.id,
            playerName: p.name,
            playerColor: p.color,
            darts: [...next.currentDarts],
            total: extraTurnPoints,
            note: `Step ${p.clockStep <= 20 ? p.clockStep : 'BULL'} · Ended`,
          },
        ].slice(-120);
        next.currentDarts = [];
        next.turnMults = [];
        next.turnPoints = 0;
        next.clockBonusTurn = false;
        const nextIdx = (next.turnIndex + 1) % next.players.length;
        if (nextIdx === 0) {
          if (next.round >= next.maxRounds) {
            finishExtraMatch(next);
            return;
          }
          next.round += 1;
        }
        next.turnIndex = nextIdx;
        commitLocalMatch(next);
        return;
      }

      if (next.currentDarts.length === 3) {
        if (next.mode === 'clock') {
          next.clockBonusTurn = false;
          if (p.clockStep <= 20) {
            emitCalloutVoice(`On ${p.clockStep}!`, 'normal', `score_${p.clockStep}`);
          } else if (next.clockBullDoubleOnly) {
            emitCalloutVoice('Need double bull!', 'normal', 'need_double_bull');
          } else {
            emitCalloutVoice('On Bull!', 'normal', 'bull');
          }
        }
        if (next.mode === 'shanghai') {
          if (next.currentDarts.every((d) => d === 'MISS')) {
            const lost = Math.min(p.score, next.round);
            p.score = Math.max(0, p.score - next.round);
            p.missRounds = (p.missRounds || 0) + 1;
            emitCalloutVoice('No score', 'normal', 'no_score');
            showToast(
              lost > 0 ? `${p.name} missed all 3 (-${lost} pts)` : `${p.name} missed all 3 (0 pts)`,
              true
            );
          } else if (isBedAndBreakfastTurn(next.currentDarts)) {
            emitScoreVoice(26, next.currentDarts);
          } else if (extraTurnPoints > 0) {
            emitScoreVoice(extraTurnPoints, next.currentDarts);
          } else {
            emitCalloutVoice('No score!', 'normal', 'no_score');
          }
        }
        if (next.mode === 'bobs27') {
          if (!next.currentDarts.some((d) => d.startsWith('D'))) {
            const pen = next.round <= 20 ? next.round * 2 : 50;
            const lost = Math.min(p.score, pen);
            p.score = Math.max(0, p.score - pen);
            p.missRounds = (p.missRounds || 0) + 1;
            triggerShake();
            if (lost > 0) {
              emitCalloutVoice(`Minus ${lost}`, 'normal', `minus_${lost}`);
              triggerBurst(`-${lost}`, `${p.name} · Missed all 3`, 'danger');
            } else {
              emitCalloutVoice('No score', 'normal', 'no_score');
              triggerBurst('0', `${p.name} · Floor at 0`, 'danger');
            }
          } else if (extraTurnPoints > 0) {
            emitScoreVoice(extraTurnPoints, next.currentDarts);
          }
        }
        if (next.mode === 'bermuda') {
          if (next.currentDarts.every((d) => d === 'MISS')) {
            p.score = Math.max(0, Math.ceil(p.score / 2));
            p.missRounds = (p.missRounds || 0) + 1;
            p.halves = (p.halves || 0) + 1;
            emitCalloutVoice('Halved!', 'high', 'halved');
            triggerShake();
            triggerBurst('HALVED', `${p.name} → ${p.score}`, 'danger');
          } else if (isBedAndBreakfastTurn(next.currentDarts)) {
            emitScoreVoice(26, next.currentDarts);
          } else if (extraTurnPoints > 0) {
            emitScoreVoice(extraTurnPoints, next.currentDarts);
          } else {
            emitCalloutVoice('No score!', 'normal', 'no_score');
          }
        }
        if (next.mode === 'scram') {
          if (isBedAndBreakfastTurn(next.currentDarts)) {
            emitScoreVoice(26, next.currentDarts);
          } else if (extraTurnPoints > 0) {
            emitScoreVoice(extraTurnPoints, next.currentDarts);
          } else {
            emitCalloutVoice('No score!', 'normal', 'no_score');
          }
        }
        if (!Array.isArray(next.turnHistory)) next.turnHistory = [];
        next.turnHistory = [
          ...next.turnHistory,
          {
            playerId: p.id,
            playerName: p.name,
            playerColor: p.color,
            darts: [...next.currentDarts],
            total: extraTurnPoints,
            note: next.mode === 'clock' ? `Step ${p.clockStep <= 20 ? p.clockStep : 'BULL'}` : `Rd ${next.round}`,
          },
        ].slice(-120);
        next.currentDarts = [];
        next.turnMults = [];
        next.turnPoints = 0;
        if (next.mode === 'shanghai' || next.mode === 'bermuda') {
          if (!Array.isArray(p.scoreHistory)) p.scoreHistory = [0];
          p.scoreHistory.push(p.score);
        }

        const nextIdx = (next.turnIndex + 1) % next.players.length;
        if (next.mode === 'scram') {
          next.turnIndex = nextIdx;
        } else {
          if (nextIdx === 0) {
            if (next.round >= next.maxRounds) {
              finishExtraMatch(next);
              return;
            }
            next.round += 1;
          }
          next.turnIndex = nextIdx;
        }
      }

      commitLocalMatch(next);
    },
    [
      beginFeedbackCycle,
      commitLocalMatch,
      emitCalloutVoice,
      emitImpact,
      emitScoreVoice,
      emitSfx,
      finishExtraMatch,
      showToast,
      triggerBurst,
      triggerShake,
    ]
  );

  // CPU Turn Scheduler (2D regulation dartboard physics + mode-specific strategy)
  useEffect(() => {
    if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
    if (!match || match._finished) return;

    const active =
      match.mode === 'golf'
        ? getGolfActivePlayers(match)[match.turnIndex] || getGolfActivePlayers(match)[0]
        : match.players[match.turnIndex];

    const activeMember = active?.teamMembers?.[active.activeMemberIdx ?? 0];
    const isCurrentThrowerCpu = activeMember ? activeMember.isCpu : Boolean(active?.isCpu);
    if (!active || !isCurrentThrowerCpu) return;

    const difficulty = activeMember?.cpuDifficulty ?? active.cpuDifficulty ?? 'medium';
    const profile = getCpuProfile(difficulty);
    const delay = match.currentDarts.length > 0 ? profile.throwDelayMs : Math.max(580, profile.throwDelayMs - 100);

    cpuTimerRef.current = setTimeout(() => {
      const m = matchRef.current;
      if (!m || m._finished) return;

      if (m.mode === 'x01') {
        const p = m.players[m.turnIndex];
        if (m.camdenClassic && p.camdenTier === '251' && p.camdenBullUnlocked) {
          const hitProb = difficulty === 'pro' ? 0.35 : difficulty === 'hard' ? 0.22 : difficulty === 'medium' ? 0.12 : 0.06;
          const r = Math.random();
          if (r < hitProb) handleX01Dart(25, 2);
          else if (r < hitProb + (m.camdenBull25Allowed ? 0.28 : 0.18)) handleX01Dart(25, 1);
          else handleX01Dart(Math.floor(Math.random() * 20) + 1, 1);
        } else {
          const effDoubleOut = m.camdenClassic && p.camdenTier === '251' ? false : m.doubleOut;
          const shot = pickCpuX01Dart(p, effDoubleOut, m.doubleIn, difficulty);
          handleX01Dart(shot.base, shot.mult);
        }
      } else if (m.mode === 'cricket') {
        const p = m.players[m.turnIndex];
        const shot = pickCpuCricketDart(m, p, difficulty);
        handleCricketDart(shot.base, shot.mult);
      } else if (m.mode === 'killer') {
        const p = m.players[m.turnIndex];
        const shot = pickCpuKillerDart(m, p, difficulty);
        handleKillerDart(shot.base, shot.mult);
      } else if (m.mode === 'golf') {
        if (m.inputMode === 'hole') {
          const strokes = pickCpuGolfHoleStrokes(m.currentHole, difficulty);
          handleGolfHoleResult(strokes);
        } else {
          const code = pickCpuGolfDart(m.currentHole, m.currentDarts, difficulty);
          handleGolfDart(code);
        }
      } else if (m.mode === 'clock') {
        const p = m.players[m.turnIndex];
        const shot = pickCpuClockDart(m, p, difficulty);
        handleExtraDart(shot.base, shot.mult);
      } else if (m.mode === 'shanghai') {
        const p = m.players[m.turnIndex];
        const shot = pickCpuShanghaiDart(m, p, difficulty);
        handleExtraDart(shot.base, shot.mult);
      } else if (m.mode === 'bobs27') {
        const p = m.players[m.turnIndex];
        const shot = pickCpuBobs27Dart(m, p, difficulty);
        handleExtraDart(shot.base, shot.mult);
      } else if (m.mode === 'bermuda') {
        const p = m.players[m.turnIndex];
        const shot = pickCpuBermudaDart(m, p, difficulty);
        handleExtraDart(shot.base, shot.mult);
      } else if (m.mode === 'scram') {
        const p = m.players[m.turnIndex];
        const shot = pickCpuScramDart(m, p, difficulty);
        handleExtraDart(shot.base, shot.mult);
      }
    }, delay);

    return () => {
      if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
    };
  }, [
    match,
    handleX01Dart,
    handleCricketDart,
    handleKillerDart,
    handleGolfHoleResult,
    handleGolfDart,
    handleExtraDart,
  ]);

  // Save / Abandon / Resume
  const handleSaveAndLeave = useCallback(() => {
    if (!match) return;
    if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
    VoiceCaller.clear();
    const entry: SavedGameEntry = {
      id: match._saveId,
      label: getSavedGameLabel(match),
      playersLabel: match.players.map((p) => p.name).join(' vs '),
      savedAt: new Date().toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      matchData: JSON.parse(JSON.stringify(match)),
    };
    const nextSaved = [entry, ...savedGames.filter((g) => g.id !== entry.id)];
    setSavedGames(nextSaved);
    persistSavedGames(nextSaved);
    persistActiveMatch(null);
    setMatch(null);
    setConfirmQuitOpen(false);
    showToast('Game saved. Resume anytime from Play.');
  }, [match, savedGames, showToast]);

  const handleAbandonMatch = useCallback(() => {
    if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
    VoiceCaller.clear();
    if (match) {
      const nextSaved = savedGames.filter((g) => g.id !== match._saveId);
      setSavedGames(nextSaved);
      persistSavedGames(nextSaved);
    }
    persistActiveMatch(null);
    setMatch(null);
    setConfirmQuitOpen(false);
    showToast('Match abandoned');
  }, [match, savedGames, showToast]);

  const handleResumeSaved = useCallback(
    (id: string) => {
      const entry = savedGames.find((g) => g.id === id);
      if (!entry) return;
      if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
      setMatch(JSON.parse(JSON.stringify(entry.matchData)));
      showToast(`Resumed ${entry.label}`);
    },
    [savedGames, showToast]
  );

  const handleDeleteSaved = useCallback(
    (id: string) => {
      const nextSaved = savedGames.filter((g) => g.id !== id);
      setSavedGames(nextSaved);
      persistSavedGames(nextSaved);
      showToast('Saved game removed');
    },
    [savedGames, showToast]
  );

  // Player CRUD
  const openNewPlayerModal = useCallback(() => {
    SoundFX.tap();
    setPlayerNameInput('');
    setPlayerColorInput(AVATAR_COLORS[activePlayers.length % AVATAR_COLORS.length]);
    setPlayerDoubleInput('any');
    setPlayerModal({ open: true, editing: null });
  }, [activePlayers.length]);

  const openEditPlayerModal = useCallback((p: PlayerProfile) => {
    SoundFX.tap();
    setPlayerNameInput(p.name);
    setPlayerColorInput(p.color);
    setPlayerDoubleInput(p.preferredDouble ?? 'any');
    setPlayerModal({ open: true, editing: p });
  }, []);

  const handleUpdatePlayerPreferredDouble = useCallback(
    (playerId: string, pref: PreferredDouble) => {
      if (isClubMode && activeClubId) {
        const target = activePlayers.find((p) => p.id === playerId);
        if (target) {
          upsertClubPlayer(activeClubId, deviceId, { ...target, preferredDouble: pref }, false).catch(
            () => showToast('Could not update player in club', true)
          );
        }
      } else {
        const next = playersRef.current.map((p) =>
          p.id === playerId ? { ...p, preferredDouble: pref } : p
        );
        setPlayers(next);
        persistPlayers(next);
      }
      setMatch((prev) => {
        if (!prev) return prev;
        if (!prev.players.some((p) => p.id === playerId)) return prev;
        const updated = {
          ...prev,
          players: prev.players.map((p) =>
            p.id === playerId ? { ...p, preferredDouble: pref } : p
          ),
        } as MatchState;
        persistActiveMatch(updated);
        return updated;
      });
    },
    [isClubMode, deviceId, activeClubId, activePlayers, showToast]
  );

  const playerPreferredDoubles = useMemo<Record<string, PreferredDouble>>(() => {
    const map: Record<string, PreferredDouble> = {};
    for (const p of activePlayers) {
      map[p.id] = p.preferredDouble ?? 'any';
    }
    return map;
  }, [activePlayers]);

  const savePlayerFromModal = useCallback(() => {
    const trimmed = playerNameInput.trim();
    if (!trimmed) {
      showToast('Enter a player name', true);
      return;
    }
    if (playerModal.editing) {
      const editingId = playerModal.editing.id;
      const updatedProfile = {
        ...playerModal.editing,
        name: trimmed,
        color: playerColorInput,
        preferredDouble: playerDoubleInput,
      };
      if (isClubMode && activeClubId) {
        upsertClubPlayer(activeClubId, deviceId, updatedProfile, false)
          .then(() => showToast('Player synced'))
          .catch(() => showToast('Could not update club player', true));
      } else {
        const next = players.map((p) => (p.id === editingId ? updatedProfile : p));
        setPlayers(next);
        persistPlayers(next);
        showToast('Player updated');
      }
      setMatch((prev) => {
        if (!prev) return prev;
        if (!prev.players.some((p) => p.id === editingId)) return prev;
        const updated = {
          ...prev,
          players: prev.players.map((p) =>
            p.id === editingId ? { ...p, preferredDouble: playerDoubleInput } : p
          ),
        } as MatchState;
        persistActiveMatch(updated);
        return updated;
      });
    } else {
      const newP = ensurePlayerSchema({
        id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed,
        color: playerColorInput,
        preferredDouble: playerDoubleInput,
      });
      if (isClubMode && activeClubId) {
        upsertClubPlayer(activeClubId, deviceId, newP, true)
          .then(() => showToast(`${trimmed} added to club`))
          .catch(() => showToast('Could not add player to club', true));
      } else {
        const next = [...players, newP];
        setPlayers(next);
        persistPlayers(next);
        showToast(`${trimmed} added`);
      }
      if (setup.selectedPlayerIds.length < 6) {
        setSetup((prev) => ({
          ...prev,
          selectedPlayerIds: [...prev.selectedPlayerIds, newP.id],
        }));
      }
    }
    setPlayerModal({ open: false, editing: null });
  }, [
    playerNameInput,
    playerColorInput,
    playerDoubleInput,
    playerModal.editing,
    players,
    isClubMode,
    deviceId,
    activeClubId,
    setup.selectedPlayerIds.length,
    showToast,
  ]);

  const handleConfirmDeletePlayer = useCallback(() => {
    if (!confirmDeletePlayer) return;
    if (isClubMode && !isClubOwner) {
      showToast('Only the club leader can delete players', true);
      setConfirmDeletePlayer(null);
      return;
    }
    const targetPlayer = confirmDeletePlayer;
    const targetId = targetPlayer.id;
    if (isClubMode && activeClubId) {
      softDeleteClubPlayer(activeClubId, targetId, deviceId)
        .then(() => {
          setSetup((prev) => ({
            ...prev,
            selectedPlayerIds: prev.selectedPlayerIds.filter((id) => id !== targetId),
          }));
          showToast(`${targetPlayer.name} moved to Recently Deleted (30d)`);
        })
        .catch(() => {
          showToast('Could not remove player from club', true);
        });
      setConfirmDeletePlayer(null);
      return;
    }
    const next = players.filter((p) => p.id !== targetId);
    setPlayers(next);
    persistPlayers(next);
    const nextTrash = pruneExpiredTrash({
      matches: trashBin.matches,
      players: [{ player: targetPlayer, deletedAt: Date.now() }, ...trashBin.players.filter((p) => p.player.id !== targetId)],
    });
    setTrashBin(nextTrash);
    persistTrashBin(nextTrash);
    setSetup((prev) => ({
      ...prev,
      selectedPlayerIds: prev.selectedPlayerIds.filter((id) => id !== targetId),
    }));
    setConfirmDeletePlayer(null);
    showToast(`${confirmDeletePlayer.name} moved to Recently Deleted (30d)`);
  }, [confirmDeletePlayer, isClubMode, isClubOwner, activeClubId, deviceId, players, trashBin, showToast]);

  const handleMoveRosterPlayer = useCallback(
    (playerId: string, dir: -1 | 1) => {
      SoundFX.tap();
      if (isClubMode && activeClubId) {
        const currentIds = syncedClubPlayers.map((p) => p.id);
        const idx = currentIds.indexOf(playerId);
        const target = idx + dir;
        if (idx === -1 || target < 0 || target >= currentIds.length) return;
        const nextIds = [...currentIds];
        const [moved] = nextIds.splice(idx, 1);
        nextIds.splice(target, 0, moved);
        setActiveClub((prev) => (prev ? { ...prev, playerOrder: nextIds } : prev));
        updateClubPlayerOrder(activeClubId, nextIds).catch(() =>
          showToast('Could not save player order to club', true)
        );
        return;
      }
      const list = [...playersRef.current];
      const idx = list.findIndex((p) => p.id === playerId);
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= list.length) return;
      const [moved] = list.splice(idx, 1);
      list.splice(target, 0, moved);
      setPlayers(list);
      persistPlayers(list);
    },
    [isClubMode, activeClubId, syncedClubPlayers, showToast]
  );

  const handleClearPlayerHeatmap = useCallback(
    (playerId: string, mode: HeatmapFilterMode = 'x01') => {
      if (isClubMode) {
        showToast('Club heatmaps are derived from synced matches');
        return;
      }
      const target = playersRef.current.find((p) => p.id === playerId);
      if (!target) return;
      const next = playersRef.current.map((p) => {
        if (p.id !== playerId) return p;
        if (mode === 'all') {
          return {
            ...p,
            stats: {
              ...p.stats,
              heatmap: createEmptyHitMap(),
              heatmapsByMode: {},
            },
          };
        }
        if (mode === 'x01') {
          return {
            ...p,
            stats: {
              ...p.stats,
              heatmap: createEmptyHitMap(),
            },
          };
        }
        const nextByMode = { ...(p.stats.heatmapsByMode ?? {}) };
        delete nextByMode[mode];
        return {
          ...p,
          stats: {
            ...p.stats,
            heatmapsByMode: nextByMode,
          },
        };
      });
      setPlayers(next);
      persistPlayers(next);
      SoundFX.tap();
      showToast(
        mode === 'all'
          ? `${target.name}'s heatmaps cleared`
          : `${target.name}'s ${getHeatmapModeLabel(mode)} heatmap cleared`
      );
    },
    [isClubMode, showToast]
  );

  const handleDeleteMatch = useCallback(
    (item: MatchHistoryItem) => {
      if (isClubMode && !isClubOwner) {
        showToast('Only the club leader can delete matches', true);
        return;
      }
      if (isClubMode && activeClubId) {
        const wasQueued = clubOutbox.some(
          (q) => q.clubId === activeClubId && q.kind === 'match' && sanitizeId(q.id, 80) === sanitizeId(item.id, 80)
        );
        if (wasQueued) {
          setClubOutbox(removeClubOutboxItems(activeClubId, [item.id]));
        }
        softDeleteClubMatch(activeClubId, item.id, deviceId)
          .then(() => showToast('Match moved to Recently Deleted (30d)'))
          .catch(() => {
            if (wasQueued) {
              showToast('Offline match removed');
            } else {
              showToast('Could not remove match from club', true);
            }
          });
        return;
      }
      const next = history.filter((h) => h.id !== item.id);
      setHistory(next);
      persistHistory(next);
      const nextTrash = pruneExpiredTrash({
        matches: [{ item, deletedAt: Date.now() }, ...trashBin.matches.filter((m) => m.item.id !== item.id)],
        players: trashBin.players,
      });
      setTrashBin(nextTrash);
      persistTrashBin(nextTrash);
      showToast('Match moved to Recently Deleted (30d)');
    },
    [isClubMode, isClubOwner, activeClubId, deviceId, history, trashBin, showToast]
  );

  const handleRestoreMatch = useCallback(
    (matchId: string) => {
      if (isClubMode && !isClubOwner) {
        showToast('Only the club leader can restore matches', true);
        return;
      }
      if (isClubMode && activeClubId) {
        restoreClubMatch(activeClubId, matchId, deviceId)
          .then(() => showToast('Match restored'))
          .catch(() => showToast('Could not restore match', true));
        return;
      }
      const entry = trashBin.matches.find((m) => m.item.id === matchId);
      if (!entry) return;
      const restoredItem = { ...entry.item, deletedAt: null, deletedByUid: null };
      const nextHistory = [restoredItem, ...history.filter((h) => h.id !== matchId)]
        .sort((a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0))
        .slice(0, 300);
      setHistory(nextHistory);
      persistHistory(nextHistory);
      const nextTrash = pruneExpiredTrash({
        matches: trashBin.matches.filter((m) => m.item.id !== matchId),
        players: trashBin.players,
      });
      setTrashBin(nextTrash);
      persistTrashBin(nextTrash);
      SoundFX.tap();
      showToast('Match restored');
    },
    [isClubMode, isClubOwner, activeClubId, deviceId, history, trashBin, showToast]
  );

  const handleDeleteMatchForever = useCallback(
    (matchId: string) => {
      if (isClubMode && !isClubOwner) {
        showToast('Only the club leader can permanently delete matches', true);
        return;
      }
      if (isClubMode && activeClubId) {
        deleteClubMatch(activeClubId, matchId)
          .then(() => showToast('Match permanently deleted'))
          .catch(() => showToast('Could not permanently delete match', true));
        return;
      }
      const nextTrash = pruneExpiredTrash({
        matches: trashBin.matches.filter((m) => m.item.id !== matchId),
        players: trashBin.players,
      });
      setTrashBin(nextTrash);
      persistTrashBin(nextTrash);
      SoundFX.tap();
      showToast('Match permanently deleted');
    },
    [isClubMode, isClubOwner, activeClubId, trashBin, showToast]
  );

  const handleRestorePlayer = useCallback(
    (playerId: string) => {
      if (isClubMode && !isClubOwner) {
        showToast('Only the club leader can restore players', true);
        return;
      }
      if (isClubMode && activeClubId) {
        restoreClubPlayer(activeClubId, playerId, deviceId)
          .then(() => showToast('Player restored'))
          .catch(() => showToast('Could not restore player', true));
        return;
      }
      const entry = trashBin.players.find((p) => p.player.id === playerId);
      if (!entry) return;
      const nextPlayers = [...players.filter((p) => p.id !== playerId), ensurePlayerSchema(entry.player)];
      setPlayers(nextPlayers);
      persistPlayers(nextPlayers);
      const nextTrash = pruneExpiredTrash({
        matches: trashBin.matches,
        players: trashBin.players.filter((p) => p.player.id !== playerId),
      });
      setTrashBin(nextTrash);
      persistTrashBin(nextTrash);
      SoundFX.tap();
      showToast(`${entry.player.name} restored`);
    },
    [isClubMode, isClubOwner, activeClubId, deviceId, players, trashBin, showToast]
  );

  const handleDeletePlayerForever = useCallback(
    (playerId: string) => {
      if (isClubMode && !isClubOwner) {
        showToast('Only the club leader can permanently delete players', true);
        return;
      }
      if (isClubMode && activeClubId) {
        deleteClubPlayer(activeClubId, playerId)
          .then(() => showToast('Player permanently deleted'))
          .catch(() => showToast('Could not permanently delete player', true));
        return;
      }
      const nextTrash = pruneExpiredTrash({
        matches: trashBin.matches,
        players: trashBin.players.filter((p) => p.player.id !== playerId),
      });
      setTrashBin(nextTrash);
      persistTrashBin(nextTrash);
      SoundFX.tap();
      showToast('Player permanently deleted');
    },
    [isClubMode, isClubOwner, activeClubId, trashBin, showToast]
  );

  const handleEmptyTrash = useCallback(() => {
    if (isClubMode && !isClubOwner) {
      showToast('Only the club leader can empty Recently Deleted', true);
      return;
    }
    if (isClubMode && activeClubId) {
      const mDeletes = trashedMatches.map((m) => deleteClubMatch(activeClubId, m.item.id));
      const pDeletes = trashedPlayers.map((p) => deleteClubPlayer(activeClubId, p.player.id));
      Promise.allSettled([...mDeletes, ...pDeletes]).then(() =>
        showToast('Recently Deleted emptied')
      );
      return;
    }
    const empty: TrashBin = { matches: [], players: [] };
    setTrashBin(empty);
    persistTrashBin(empty);
    SoundFX.tap();
    showToast('Recently Deleted emptied');
  }, [isClubMode, isClubOwner, activeClubId, trashedMatches, trashedPlayers, showToast]);

  const handleSavePastCamden = useCallback(
    (item: MatchHistoryItem) => {
      const activeCid = activeClubIdRef.current;
      const clubModeNow = Boolean(activeCid && (isClubModeRef.current || getCachedClubSnapshot(activeCid)));
      const nextHistory = [item, ...historyRef.current].slice(0, 300);
      if (clubModeNow && activeCid) {
        setClubOutbox(enqueueClubMatch(activeCid, deviceIdRef.current, item));
        void syncClubOutbox(activeCid, { silent: true })
          .then((res) => {
            if (res.remaining > 0) {
              showToast(`Saved ${item.title} offline · Will upload to club when online`);
            } else {
              showToast(`Saved ${item.title} to Championship Hall`);
            }
          })
          .catch(() => showToast(`Saved ${item.title} offline · Will upload to club when online`));
      } else {
        setHistory(nextHistory);
        persistHistory(nextHistory);
        showToast(`Saved ${item.title} to Championship Hall`);
      }
    },
    [showToast, syncClubOutbox]
  );

  const handleUpdateMatch = useCallback(
    (original: MatchHistoryItem, updatedRaw: MatchHistoryItem) => {
      if (isClubMode && !isClubOwner) {
        showToast('Only the club leader can edit matches', true);
        return;
      }
      const updated: MatchHistoryItem = {
        ...updatedRaw,
        editedAt: Date.now(),
        editCount: (original.editCount || 0) + 1,
        ...(isClubMode ? { editedByUid: deviceId } : {}),
      };
      if (isClubMode && activeClubId) {
        updateClubMatch(activeClubId, updated)
          .then(() => showToast('Match updated for club'))
          .catch((err) => {
            console.error('Club match update failed:', err);
            showToast('Could not update match in club', true);
          });
        return;
      }

      const nextHistory = history.map((h) => (h.id === original.id ? updated : h));
      setHistory(nextHistory);
      persistHistory(nextHistory);

      const wasHandicapped = matchHasHandicap(original);
      const nowHandicapped = matchHasHandicap(updated);

      if (wasHandicapped && nowHandicapped) {
        SoundFX.tap();
        showToast('Match updated');
        return;
      }

      const oldParticipants = new Set(original.participantIds || []);
      const newParticipants = new Set(updated.participantIds || []);
      const winnerChanged = original.winnerId !== updated.winnerId;

      if (wasHandicapped !== nowHandicapped) {
        const affected = new Set([...oldParticipants, ...newParticipants]);
        const rebuiltPlayers = players.map((p) =>
          affected.has(p.id) ? buildVirtualPlayerFromHistory(p, nextHistory) : p
        );
        setPlayers(rebuiltPlayers);
        persistPlayers(rebuiltPlayers);
        SoundFX.tap();
        showToast('Match updated');
        return;
      }

      const updatedPlayers = players.map((p) => {
        const wasIn = oldParticipants.has(p.id);
        const nowIn = newParticipants.has(p.id);
        const wasWinner = original.winnerId === p.id;
        const nowWinner = updated.winnerId === p.id;
        const nextPs = updated.perPlayerStats?.[p.id];

        if (!wasIn && !nowIn && !wasWinner && !nowWinner) return p;

        const clone = ensurePlayerSchema(deepClone(p));
        const mode = updated.mode;
        const variantNum = Number(updated.variant || updated.subMode);

        if (wasIn !== nowIn) {
          const delta = nowIn ? 1 : -1;
          clone.gamesPlayed = Math.max(0, clone.gamesPlayed + delta);
          if (mode === 'x01') {
            clone.stats.x01.overall.games = Math.max(0, clone.stats.x01.overall.games + delta);
            if (clone.stats.x01.variants[variantNum]) {
              clone.stats.x01.variants[variantNum].games = Math.max(
                0,
                clone.stats.x01.variants[variantNum].games + delta
              );
            }
          } else if (mode === 'cricket') {
            clone.stats.cricket.games = Math.max(0, clone.stats.cricket.games + delta);
          } else if (mode === 'golf') {
            clone.stats.golf.rounds = Math.max(0, clone.stats.golf.rounds + delta);
          } else if (mode === 'killer') {
            clone.stats.killer.games = Math.max(0, clone.stats.killer.games + delta);
          } else {
            clone.stats.extraModes.games = Math.max(0, clone.stats.extraModes.games + delta);
          }
        }

        if (winnerChanged && wasWinner !== nowWinner) {
          const winDelta = nowWinner ? 1 : -1;
          clone.wins = Math.max(0, clone.wins + winDelta);
          if (mode === 'x01') {
            clone.stats.x01.overall.wins = Math.max(0, clone.stats.x01.overall.wins + winDelta);
            if (clone.stats.x01.variants[variantNum]) {
              clone.stats.x01.variants[variantNum].wins = Math.max(
                0,
                clone.stats.x01.variants[variantNum].wins + winDelta
              );
            }
          } else if (mode === 'cricket') {
            clone.stats.cricket.wins = Math.max(0, clone.stats.cricket.wins + winDelta);
          } else if (mode === 'golf') {
            clone.stats.golf.wins = Math.max(0, clone.stats.golf.wins + winDelta);
          } else if (mode === 'killer') {
            clone.stats.killer.wins = Math.max(0, clone.stats.killer.wins + winDelta);
          } else {
            clone.stats.extraModes.wins = Math.max(0, clone.stats.extraModes.wins + winDelta);
          }
        }

        if (nowIn && nextPs && typeof nextPs === 'object') {
          if (mode === 'x01') {
            const hi = Number(nextPs.highestTurn) || 0;
            const bo = Number(nextPs.bestCheckout) || 0;
            const bl = Number(nextPs.bestLegDarts) || 0;
            clone.highScore = Math.max(clone.highScore, hi);
            clone.bestCheckout = Math.max(clone.bestCheckout, bo);
            const buckets = [clone.stats.x01.overall];
            if (clone.stats.x01.variants[variantNum]) buckets.push(clone.stats.x01.variants[variantNum]);
            buckets.forEach((b) => {
              b.highTurn = Math.max(b.highTurn, hi);
              b.bestCheckout = Math.max(b.bestCheckout, bo);
              if (nowWinner && bl > 0) {
                b.bestLeg = b.bestLeg === null ? bl : Math.min(b.bestLeg, bl);
              }
            });
          } else if (mode === 'cricket') {
            const pts = Number(nextPs.pointsScored) || 0;
            clone.stats.cricket.highPoints = Math.max(clone.stats.cricket.highPoints, pts);
          } else if (mode === 'golf') {
            const strokes = Number(nextPs.totalStrokes) || 0;
            if (strokes > 0) {
              clone.bestGolf = clone.bestGolf === null ? strokes : Math.min(clone.bestGolf, strokes);
              clone.stats.golf.bestStrokes =
                clone.stats.golf.bestStrokes === null
                  ? strokes
                  : Math.min(clone.stats.golf.bestStrokes, strokes);
            }
          }
        }

        return clone;
      });

      setPlayers(updatedPlayers);
      persistPlayers(updatedPlayers);
      SoundFX.tap();
      showToast('Match updated');
    },
    [isClubMode, isClubOwner, activeClubId, deviceId, history, players, showToast]
  );

  const handleOpenChampionshipHall = useCallback(() => {
    setStatsOpenHallToken((t) => t + 1);
    setActiveTab('stats');
  }, []);

  const handleOpenMatchStats = useCallback((focusId?: string) => {
    SoundFX.tap();
    setMatchStatsFocusId(focusId ?? null);
    setMatchStatsOpen(true);
  }, []);

  const canEditHistoryMatch = useCallback(
    (_item: MatchHistoryItem) => !isClubMode || isClubOwner,
    [isClubMode, isClubOwner]
  );

  const canDeleteHistoryMatch = useCallback(
    (_item: MatchHistoryItem) => !isClubMode || isClubOwner,
    [isClubMode, isClubOwner]
  );

  // Shared Club Sync modal handlers (account-free)
  const localExtraCounts = useMemo(() => {
    const clubPids = new Set(clubPlayerDocs.map((p) => sanitizeId(p.id, 80)));
    const clubMids = new Set(clubMatches.map((m) => sanitizeId(m.id, 80)));
    const clubPracIds = new Set(clubPracticeSessions.map((s) => sanitizeId(s.id, 80)));
    return {
      players: players.filter((p) => !clubPids.has(sanitizeId(p.id, 80))).length,
      matches: history.filter((m) => !clubMids.has(sanitizeId(m.id, 80))).length,
      practice: practiceStore.sessions.filter(
        (s) => isActivePracticeKind(s.kind) && !clubPracIds.has(sanitizeId(s.id, 80))
      ).length,
    };
  }, [players, history, practiceStore.sessions, clubPlayerDocs, clubMatches, clubPracticeSessions]);

  const handleCreateClub = useCallback(
    async (clubName: string, label: string, includeLocal: boolean) => {
      setClubBusy(true);
      try {
        const cleanLabel = label.trim() || deviceName || 'My Phone';
        saveDeviceName(cleanLabel);
        setDeviceName(cleanLabel);
        const clubId = await createSharedClub({
          deviceId,
          deviceName: cleanLabel,
          clubName,
          initialPlayers: players,
          initialMatches: history,
          initialPracticeSessions: practiceStore.sessions.filter((s) =>
            isActivePracticeKind(s.kind)
          ),
          includeLocalData: includeLocal,
        });
        setActiveClubId(clubId);
        setClubUnavailable(false);
        setSavedClubs(getSavedClubsList());
        showToast(`Club created · Code ${clubId}`);
      } catch {
        showToast('Could not create shared club', true);
      } finally {
        setClubBusy(false);
      }
    },
    [deviceId, deviceName, players, history, practiceStore.sessions, showToast]
  );

  const handleJoinClub = useCallback(
    async (rawCode: string, label: string) => {
      setClubBusy(true);
      try {
        const cleanLabel = label.trim() || deviceName || 'My Phone';
        saveDeviceName(cleanLabel);
        setDeviceName(cleanLabel);
        const res = await joinSharedClub(deviceId, cleanLabel, rawCode);
        if (!res.ok || !res.clubId) {
          showToast(res.message, true);
          return;
        }
        setPendingClubCode('');
        setClubUnavailable(false);
        setActiveClubId(res.clubId);
        setSavedClubs(getSavedClubsList());
        showToast(res.message);
      } catch {
        showToast('Could not join club. Check the code and try again.', true);
      } finally {
        setClubBusy(false);
      }
    },
    [deviceId, deviceName, showToast]
  );

  const handlePushLocalToClub = useCallback(async () => {
    if (!activeClubId) return;
    setClubBusy(true);
    try {
      const result = await pushLocalDataToClub({
        clubId: activeClubId,
        deviceId,
        localPlayers: players,
        localMatches: history,
        localPracticeSessions: practiceStore.sessions.filter((s) =>
          isActivePracticeKind(s.kind)
        ),
        existingPlayerIds: new Set(clubPlayerDocs.map((p) => sanitizeId(p.id, 80))),
        existingMatchIds: new Set(clubMatches.map((m) => sanitizeId(m.id, 80))),
        existingPracticeIds: new Set(clubPracticeSessions.map((s) => sanitizeId(s.id, 80))),
      });
      showToast(
        `Uploaded ${result.playersAdded}p · ${result.matchesAdded}m · ${result.practiceAdded} practice`
      );
    } catch {
      showToast('Failed to upload local history', true);
    } finally {
      setClubBusy(false);
    }
  }, [
    activeClubId,
    deviceId,
    players,
    history,
    practiceStore.sessions,
    clubPlayerDocs,
    clubMatches,
    clubPracticeSessions,
    showToast,
  ]);

  const handleLeaveClub = useCallback(async () => {
    if (!activeClubId) return;
    const myRole = clubMembers.find((m) => m.uid === deviceId)?.role;
    setClubBusy(true);
    try {
      await leaveSharedClub(deviceId, activeClubId, myRole);
      setClubOutbox(clearClubOutboxForClub(activeClubId));
      setActiveClubId('');
      setClubUnavailable(false);
      setSavedClubs(getSavedClubsList());
      showToast('Left club · Saved in Your Clubs');
    } catch {
      showToast('Could not leave club', true);
    } finally {
      setClubBusy(false);
    }
  }, [deviceId, activeClubId, clubMembers, showToast]);

  const handleSyncPendingClubUploads = useCallback(async () => {
    if (!activeClubId) return;
    setClubBusy(true);
    try {
      await syncClubOutbox(activeClubId, { forceToastOnOffline: true });
    } finally {
      setClubBusy(false);
    }
  }, [activeClubId, syncClubOutbox]);

  const handleRemoveSavedClub = useCallback(
    (clubIdToRemove: string) => {
      setSavedClubs(removeSavedClub(clubIdToRemove));
      showToast('Removed club from saved list');
    },
    [showToast]
  );

  const handleReclaimClubOwner = useCallback(async () => {
    if (!activeClubId) return;
    setClubBusy(true);
    try {
      const res = await reclaimClubOwner({
        clubId: activeClubId,
        currentDeviceId: deviceId,
        displayName: deviceName,
      });
      if (!res.ok || !res.ownerUid) {
        showToast(res.message, true);
        return;
      }
      setDeviceId(res.ownerUid);
      if (res.displayName) setDeviceName(res.displayName);
      setSavedClubs(getSavedClubsList());
      showToast(res.message);
    } catch {
      showToast('Could not reclaim owner on this phone', true);
    } finally {
      setClubBusy(false);
    }
  }, [activeClubId, deviceId, deviceName, showToast]);

  const handleRemoveClubMember = useCallback(
    async (memberUid: string) => {
      if (!activeClubId) return;
      setClubBusy(true);
      try {
        await removeClubMember(activeClubId, memberUid);
        showToast('Removed phone from club');
      } catch {
        showToast('Could not remove phone from club', true);
      } finally {
        setClubBusy(false);
      }
    },
    [activeClubId, showToast]
  );

  // Setup helpers
  const handleToggleSelectPlayer = useCallback((id: string) => {
    setSetup((prev) => {
      if (prev.selectedPlayerIds.includes(id)) {
        return { ...prev, selectedPlayerIds: prev.selectedPlayerIds.filter((x) => x !== id) };
      }
      return { ...prev, selectedPlayerIds: [...prev.selectedPlayerIds, id] };
    });
  }, []);

  const handleMovePlayer = useCallback((index: number, dir: -1 | 1) => {
    setSetup((prev) => {
      const arr = [...prev.selectedPlayerIds];
      const target = index + dir;
      if (target < 0 || target >= arr.length) return prev;
      [arr[index], arr[target]] = [arr[target], arr[index]];
      return { ...prev, selectedPlayerIds: arr };
    });
  }, []);

  const handleRandomizeOrder = useCallback(() => {
    if (setup.selectedPlayerIds.length < 2) {
      showToast('Select at least 2 players to shuffle', true);
      return;
    }
    SoundFX.tap();
    const arr = [...setup.selectedPlayerIds];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    setSetup((prev) => ({ ...prev, selectedPlayerIds: arr }));
    const first = activePlayers.find((p) => p.id === arr[0]);
    showToast(`Order shuffled · ${first ? first.name : 'Player 1'} throws first`);
  }, [setup.selectedPlayerIds, activePlayers, showToast]);

  const tvCastUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const url = new URL(window.location.href);
    url.searchParams.set('view', 'tv');
    url.searchParams.set('room', effectiveTvRoom);
    return url.toString();
  }, [effectiveTvRoom]);

  const refreshTvStatus = useCallback(() => {
    if (!isLocalServerRelayAvailable()) return;
    fetch(`./api/tv-status?room=${encodeURIComponent(effectiveTvRoom)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.viewers === 'number') setTvViewers(data.viewers);
      })
      .catch(() => {});
  }, [effectiveTvRoom]);

  // Tournament helpers
  const handleStartTournament = useCallback(() => {
    const created = createTournament(setup, activePlayers);
    if ('error' in created) {
      showToast(created.error, true);
      return;
    }
    setTournament(created);
    showToast('Tournament bracket generated');
  }, [setup, activePlayers, showToast]);

  const handlePlayNextTournamentMatch = useCallback(() => {
    if (!tournament || tournament.champion) return;
    const round = tournament.rounds[tournament.currentRoundIdx];
    const nextSlot = round.find((s) => !s.winner && s.p1 && s.p2);
    if (!nextSlot || !nextSlot.p2) return;
    setTournament({ ...tournament, activeMatchId: nextSlot.id });
    startMatch([nextSlot.p1.id, nextSlot.p2.id]);
  }, [tournament, startMatch]);

  // Backup import/export
  const handleExportBackup = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    const res = await exportBackupJson({
      players: activePlayers,
      history: activeHistory,
      savedGames,
      settings,
    });
    if (res.method === 'share') {
      const msg = `Save "${res.filename}" using Files or Google Drive`;
      showToast('Backup file ready — choose Files or Drive');
      return { ok: true, message: msg };
    }
    if (res.method === 'download') {
      const msg = `Downloaded ${res.filename}`;
      showToast('Backup JSON downloaded');
      return { ok: true, message: msg };
    }
    if (res.method === 'clipboard') {
      const msg = 'Backup JSON copied to clipboard (save in Notes or paste to restore)';
      showToast('Backup JSON copied to clipboard');
      return { ok: true, message: msg };
    }
    if (res.method === 'cancelled') {
      return { ok: false, message: 'Save cancelled' };
    }
    showToast('Could not export backup — try Copy JSON instead', true);
    return { ok: false, message: 'Export failed — try Copy Backup JSON below' };
  }, [activePlayers, activeHistory, savedGames, settings, showToast]);

  const handleCopyBackup = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    const json = buildBackupJsonString({
      players: activePlayers,
      history: activeHistory,
      savedGames,
      settings,
    });
    const ok = await copyTextSafely(json);
    if (ok) {
      const msg = 'Full backup JSON copied to clipboard';
      showToast(msg);
      return { ok: true, message: msg };
    }
    const msg = 'Could not access clipboard';
    showToast(msg, true);
    return { ok: false, message: msg };
  }, [activePlayers, activeHistory, savedGames, settings, showToast]);

  const handleImportBackupText = useCallback(
    (rawText: string, mode: 'replace' | 'merge' = 'replace'): { ok: boolean; message: string } => {
      try {
        const parsed = parseBackupPayload(rawText);
        const next = mergeBackupData(
          { players, history, savedGames, settings: settingsRef.current },
          parsed,
          mode
        );
        if (parsed.players) {
          setPlayers(next.players);
          persistPlayers(next.players);
          setSetup((prev) => {
            const validIds = new Set(next.players.map((p) => p.id));
            const kept = prev.selectedPlayerIds.filter((id) => validIds.has(id));
            return {
              ...prev,
              selectedPlayerIds:
                kept.length > 0 ? kept : next.players.slice(0, 2).map((p) => p.id),
            };
          });
        }
        if (parsed.history) {
          setHistory(next.history);
          persistHistory(next.history);
        }
        if (parsed.savedGames) {
          setSavedGames(next.savedGames);
          persistSavedGames(next.savedGames);
        }
        if (parsed.settings) {
          setSettings(next.settings);
          persistSettings(next.settings);
        }
        const parts: string[] = [];
        if (parsed.players) {
          const names = next.players.map((p) => p.name).slice(0, 4).join(', ');
          parts.push(
            `${next.players.length} player${next.players.length === 1 ? '' : 's'} (${names}${next.players.length > 4 ? ', ...' : ''})`
          );
        }
        if (parsed.history) parts.push(`${next.history.length} matches`);
        if (parsed.savedGames?.length) parts.push(`${next.savedGames.length} saved`);
        const message = `${mode === 'merge' ? 'Merged' : 'Restored'} ${parts.join(' · ') || 'backup'}`;
        showToast(message);
        return { ok: true, message };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid backup JSON';
        showToast(message, true);
        return { ok: false, message };
      }
    },
    [players, history, savedGames, showToast]
  );

  const handleImportBackup = useCallback(
    async (
      file: File,
      mode: 'replace' | 'merge' = 'replace'
    ): Promise<{ ok: boolean; message: string }> => {
      try {
        const text = await file.text();
        return handleImportBackupText(text, mode);
      } catch {
        const message = 'Could not read backup file';
        showToast(message, true);
        return { ok: false, message };
      }
    },
    [handleImportBackupText, showToast]
  );

  // Header Match Title
  const matchHeaderLabel = match
    ? match.mode === 'x01'
      ? match.camdenClassic
        ? buildCamdenTitle(match.camdenYear || new Date().getFullYear())
        : `${match.startScore} ${match.doubleOut ? 'Double Out' : 'Straight Out'}`
      : match.mode === 'golf'
        ? match.playoffMode === 'sudden_death'
          ? `Golf Sudden Death #${match.suddenDeathRound}`
          : match.playoffMode === '19_20'
            ? `Golf Playoff · Hole ${match.currentHole}`
            : `Darts Golf · Hole ${match.currentHole}`
        : ALL_MODE_META[match.mode].label
    : 'Wicksy Darts';

  if (isTvStandalone) {
    const activeWatchDoc = remoteTvDoc;
    const displayMatch = activeWatchDoc?.matchState ?? tvPayload.match;
    const displayLabel = activeWatchDoc?.label ?? tvPayload.label;
    const displayWinner = activeWatchDoc?.recentWinner ?? tvPayload.recentWinner;
    const displayCelebration = activeWatchDoc?.celebration ?? tvPayload.celebration ?? null;
    const displayDartEvent = activeWatchDoc?.dartEvent ?? tvPayload.dartEvent ?? null;
    return (
      <MotionConfig reducedMotion={settings.lowPowerMode ? 'always' : 'user'}>
        <Suspense fallback={<div className="min-h-screen bg-[#09090b]" />}>
          <TvScoreboardView
            standalone
            watchMode="standalone"
            match={displayMatch}
            label={displayLabel}
            recentWinner={displayWinner}
            celebration={displayCelebration}
            dartEvent={displayDartEvent}
            castUrl={tvCastUrl}
            roomCode={effectiveTvRoom}
            clubId={activeClubId || null}
            clubName={activeClub?.name || null}
            viewersCount={combinedTvViewers}
          />
        </Suspense>
      </MotionConfig>
    );
  }

  const activePracticePlayer = useMemo(() => {
    if (!activePractice) return activePlayers[0] || null;
    return (
      activePlayers.find((p) => p.id === activePractice.config.playerId) ||
      activePlayers[0] ||
      null
    );
  }, [activePractice, activePlayers]);

  const practiceHeaderTitle = activePractice
    ? activePractice.config.kind === 'daily_practice'
      ? 'Daily Practice'
      : activePractice.config.kind === 'daily_combine'
        ? 'JDC Benchmark Test'
        : activePractice.config.kind === 'checkout'
          ? 'Checkout Practice'
          : activePractice.config.kind === 'doubles_clock'
            ? 'Doubles Clock'
            : 'Scoring Drill'
    : '';

  const handleOpenDailyTrends = (
    targetPlayerId?: string,
    mode: ActivePracticeConfig['kind'] = 'daily_practice'
  ) => {
    setActivePractice(null);
    livePracticeDraftRef.current = null;
    setHasLivePracticeProgress(false);
    setPracticeSwitchOpen(false);
    persistActivePracticeDraft(null);
    setPracticeTrendsFocus({
      token: Date.now(),
      mode,
      playerId: targetPlayerId,
    });
    setActiveTab('stats');
  };

  const isLowPower = Boolean(settings.lowPowerMode);

  return (
    <MotionConfig reducedMotion={isLowPower ? 'always' : 'user'}>
      {showSplash && !isLowPower && (
        <LaunchSplash
          key="launch-splash"
          onExitStart={handleSplashExitStart}
          onComplete={handleSplashComplete}
        />
      )}
      {/* Full-viewport center-screen celebration bursts (mounted outside transformed shell) */}
      <CelebrationOverlay burst={burst} lowPower={isLowPower} />
      <div className="h-[100dvh] overflow-hidden android-backdrop text-zinc-100 flex justify-center">
        {/* Centered Android APK Phone Shell */}
        <motion.div
          initial={showSplash && !isLowPower ? { opacity: 0, scale: 0.88 } : false}
          animate={
            showSplash && !splashRevealing && !isLowPower
              ? { opacity: 0, scale: 0.88 }
              : { opacity: 1, scale: 1 }
          }
          transition={
            isLowPower
              ? { duration: 0 }
              : { duration: 0.68, delay: splashRevealing && showSplash ? 0.06 : 0, ease: [0.22, 1, 0.36, 1] }
          }
          className="w-full max-w-[540px] h-[100dvh] overflow-hidden android-shell flex flex-col relative shadow-[0_0_100px_rgba(0,0,0,0.85)] md:border-x md:border-white/[0.06]"
        >
          {/* Sticky Match or Practice Bar */}
          {match ? (
            <header className="sticky top-0 z-30 safe-top bg-[#0b0b0d] hairline-b shrink-0">
              <div className="px-3 sm:px-4 h-12 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-1.5 h-5 rounded-full accent-bg shrink-0" aria-hidden="true" />
                  <span className="font-display text-[22px] sm:text-[25px] font-black uppercase tracking-tight text-white truncate whitespace-nowrap leading-none">
                    {matchHeaderLabel}
                  </span>
                  {isMatchHandicapped(match) && <HandicapBadge compact />}
                </div>

                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => {
                      SoundFX.tap();
                      setMatchStatsFocusId(null);
                      setMatchStatsOpen(true);
                    }}
                    aria-label="In-match stats"
                    className="w-8 h-8 rounded-xl surface-key flex items-center justify-center text-zinc-200"
                  >
                    <BarChart3 className="w-4 h-4 accent-text" />
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => {
                      SoundFX.tap();
                      setCastModalOpen(true);
                    }}
                    aria-label="Cast live scoreboard to TV"
                    className={`relative w-8 h-8 rounded-xl flex items-center justify-center border transition-colors ${
                      combinedTvViewers > 0
                        ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                        : 'surface-key border-transparent text-zinc-200'
                    }`}
                  >
                    <Cast className="w-4 h-4" />
                    {combinedTvViewers > 0 && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    )}
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={toggleSound}
                    aria-label={settings.soundEnabled ? 'Mute sound' : 'Unmute sound'}
                    className="w-8 h-8 rounded-xl surface-key flex items-center justify-center text-zinc-300"
                  >
                    {settings.soundEnabled ? (
                      <Volume2 className="w-4 h-4 accent-text" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-zinc-500" />
                    )}
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => setConfirmQuitOpen(true)}
                    className="h-8 px-2.5 rounded-xl bg-rose-950/75 border border-rose-700/55 text-rose-100 text-xs font-bold inline-flex items-center justify-center whitespace-nowrap"
                  >
                    Exit
                  </motion.button>
                </div>
              </div>
            </header>
          ) : activePractice ? (
            <header className="sticky top-0 z-30 safe-top bg-[#0b0b0d] hairline-b">
              <div className="h-14 px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-1.5 h-5 rounded-full accent-bg shrink-0" aria-hidden="true" />
                  <span className="font-display text-[25px] font-black uppercase tracking-tight text-white truncate whitespace-nowrap leading-none">
                    {practiceHeaderTitle}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {hasLivePracticeProgress && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      onClick={() => {
                        SoundFX.tap();
                        handleSaveAndLeavePractice();
                      }}
                      aria-label="Save practice and leave"
                      className="h-9 px-2.5 rounded-xl surface-key text-amber-300 text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save
                    </motion.button>
                  )}
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={toggleSound}
                    aria-label={settings.soundEnabled ? 'Mute sound' : 'Unmute sound'}
                    className="w-9 h-9 rounded-xl surface-key flex items-center justify-center text-zinc-300"
                  >
                    {settings.soundEnabled ? (
                      <Volume2 className="w-4 h-4 accent-text" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-zinc-500" />
                    )}
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={handleExitPracticeTap}
                    className="h-9 px-3 rounded-xl bg-rose-950/75 border border-rose-700/55 text-rose-100 text-xs font-bold inline-flex items-center justify-center whitespace-nowrap"
                  >
                    Exit
                  </motion.button>
                </div>
              </div>
            </header>
          ) : null}

          {/* Portal notification toast rendered outside .android-shell */}
          <ToastBanner
            toast={toast}
            hasStickyHeader={Boolean(match || activePractice)}
            lowPower={isLowPower}
            onDismiss={dismissToast}
          />

          {/* Main Viewport */}
          <main
            ref={mainScrollRef}
            className={`flex-1 min-h-0 w-full px-3 sm:px-3.5 flex flex-col overflow-x-clip ${
              match
                ? 'pt-1.5 pb-[calc(max(var(--app-safe-bottom),6px)+6px)] overflow-hidden'
                : activePractice
                  ? 'pt-3 pb-[calc(max(var(--app-safe-bottom),10px)+16px)] overflow-y-auto overscroll-y-contain'
                  : 'safe-top-gap pb-4 overflow-y-auto overscroll-y-contain'
            }`}
          >
            <AnimatePresence
              mode="wait"
              initial={false}
              custom={tabDir}
              onExitComplete={() => {
                if (pendingScrollTopRef.current) {
                  pendingScrollTopRef.current = false;
                  if (mainScrollRef.current) {
                    mainScrollRef.current.scrollTop = 0;
                  }
                }
              }}
            >
              {match ? (
                <motion.div
                  key={`match_${match.mode}`}
                  initial={{ opacity: 0, scale: 0.975, y: 14 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.985, y: -10 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                  className="flex-1 min-h-0 flex flex-col"
                >
                  <MatchView
                    match={match}
                    shakeKey={shakeKey}
                    compact
                    lowPower={isLowPower}
                    playerPreferredDoubles={playerPreferredDoubles}
                    onSetMultiplier={handleSetMultiplier}
                    onUndo={handleUndo}
                    onX01Dart={handleX01Dart}
                    onCricketDart={handleCricketDart}
                    onGolfHoleResult={handleGolfHoleResult}
                    onGolfDart={handleGolfDart}
                    onKillerDart={handleKillerDart}
                    onExtraDart={handleExtraDart}
                    onOpenStats={handleOpenMatchStats}
                  />
                </motion.div>
              ) : activePractice && activePracticePlayer ? (
                <motion.div
                  key={`practice_${activePractice.id}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="flex-1 flex flex-col gap-2.5"
                >
                  {activePlayers.length > 1 && (
                    <div className="surface-card rounded-xl px-3 py-2 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: activePracticePlayer.color }}
                          />
                          <span className="text-[11px] text-zinc-400 shrink-0">Practicing as</span>
                          <span className="text-xs font-bold text-white truncate">
                            {activePracticePlayer.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            SoundFX.tap();
                            setPracticeSwitchOpen((prev) => !prev);
                          }}
                          className="px-2.5 py-1 rounded-lg surface-key text-[11px] font-bold accent-text min-h-[30px] shrink-0 whitespace-nowrap"
                        >
                          {practiceSwitchOpen ? 'Done' : 'Switch'}
                        </button>
                      </div>
                      {practiceSwitchOpen && (
                        <div className="flex flex-wrap gap-1.5 pt-2 hairline-t">
                          {activePlayers.map((p) => {
                            const selected = p.id === activePracticePlayer.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  SoundFX.tap();
                                  setActivePractice((prev) =>
                                    prev
                                      ? { ...prev, config: { ...prev.config, playerId: p.id } }
                                      : null
                                  );
                                  setPracticeSwitchOpen(false);
                                  showToast(`Now practicing as ${p.name}`);
                                }}
                                className={`px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 min-h-[36px] ${
                                  selected
                                    ? 'accent-soft text-white border-current/40'
                                    : 'surface-inset text-zinc-300'
                                }`}
                              >
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: p.color }}
                                />
                                {p.name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                  <Suspense fallback={null}>
                  <PracticeArena
                    key={activePractice.id}
                    saveId={activePractice.saveId}
                    config={activePractice.config}
                    player={activePracticePlayer}
                    initialSave={activePractice.initialSave}
                    onTriggerBurst={triggerBurst}
                    onCompleteSession={(record, bestPatch, extraSessions) => {
                      livePracticeDraftRef.current = null;
                      setHasLivePracticeProgress(false);
                      setPracticeSwitchOpen(false);
                      persistActivePracticeDraft(null);
                      const extras = extraSessions ?? [];
                      const prevStore = practiceStoreRef.current;
                      const clubId =
                        activeClubIdRef.current &&
                        (isClubModeRef.current || Boolean(getCachedClubSnapshot(activeClubIdRef.current)))
                          ? activeClubIdRef.current
                          : null;
                      const rollbackRecord: NonNullable<typeof lastPracticeRollbackRef.current> = {
                        sessionId: record.id,
                        extraSessionIds: extras.map((e) => e.record.id),
                        prevStore,
                        clubId,
                        uploadPromise: null,
                        cancelled: false,
                      };
                      const applyLocal = (prev: PracticeStore): PracticeStore => {
                        let next = recordPracticeSession(prev, record, bestPatch, activePractice.saveId);
                        for (const extra of extras) {
                          next = recordPracticeSession(next, extra.record, extra.bestPatch);
                        }
                        return next;
                      };
                      if (clubId) {
                        setPracticeStore((prev) =>
                          deleteSavedPracticeFromStore(prev, activePractice.saveId)
                        );
                        enqueueClubPractice(clubId, deviceIdRef.current, record);
                        for (const extra of extras) {
                          enqueueClubPractice(clubId, deviceIdRef.current, extra.record);
                        }
                        setClubOutbox(getClubOutbox());
                        rollbackRecord.uploadPromise = syncClubOutbox(clubId, { silent: true })
                          .then((res) => {
                            if (rollbackRecord.cancelled) return;
                            if (res.remaining > 0) {
                              showToast('Practice saved offline · Will upload to club when online');
                            }
                          })
                          .catch(() => {
                            if (rollbackRecord.cancelled) return;
                            showToast('Practice saved offline · Will upload to club when online');
                          });
                      } else {
                        setPracticeStore(applyLocal);
                      }
                      lastPracticeRollbackRef.current = rollbackRecord;
                    }}
                    onUndoLastComplete={(sessionId) => {
                      const rollback = lastPracticeRollbackRef.current;
                      lastPracticeRollbackRef.current = null;
                      if (!rollback || rollback.sessionId !== sessionId) return;
                      rollback.cancelled = true;
                      const allIds = [sessionId, ...rollback.extraSessionIds];
                      if (rollback.clubId) {
                        const clubId = rollback.clubId;
                        setClubOutbox(removeClubOutboxItems(clubId, allIds));
                        const removeRemote = () => {
                          Promise.all(
                            allIds.map((id) => deleteClubPracticeSession(clubId, id))
                          ).catch(() => {
                            // If offline and never uploaded, outbox removal already undid it
                          });
                        };
                        if (rollback.uploadPromise) {
                          rollback.uploadPromise.finally(removeRemote);
                        } else {
                          removeRemote();
                        }
                        setPracticeStore((prev) => {
                          let next = prev;
                          for (const id of allIds) {
                            next = deletePracticeSessionFromStore(next, id);
                          }
                          return next;
                        });
                      } else {
                        setPracticeStore(rollback.prevStore);
                      }
                      showToast('Last dart undone — back in drill');
                    }}
                    onStateChange={handlePracticeStateChange}
                    onOpenDailyTrends={(pid, mode) => {
                      lastPracticeRollbackRef.current = null;
                      handleOpenDailyTrends(pid, mode);
                    }}
                    onExit={() => {
                      lastPracticeRollbackRef.current = null;
                      livePracticeDraftRef.current = null;
                      setHasLivePracticeProgress(false);
                      setPracticeSwitchOpen(false);
                      persistActivePracticeDraft(null);
                      setActivePractice(null);
                    }}
                    onNotify={showToast}
                  />
                  </Suspense>
                </motion.div>
              ) : (
                <motion.div
                  key={activeTab}
                  custom={tabDir}
                  variants={{
                    enter: (dir: 1 | -1) => ({ opacity: 0, x: dir * 24, scale: 0.988 }),
                    center: {
                      opacity: 1,
                      x: 0,
                      scale: 1,
                      transition: { duration: 0.26, ease: [0.16, 1, 0.3, 1] },
                    },
                    exit: (dir: 1 | -1) => ({
                      opacity: 0,
                      x: dir * -20,
                      scale: 0.988,
                      transition: { duration: 0.11, ease: [0.4, 0, 1, 1] },
                    }),
                  }}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="flex-1"
                >
                  {activeTab === 'play' ? (
                    <PlayView
                      setup={setup}
                      players={activePlayers}
                      savedGames={savedGames}
                      tournament={tournament}
                      hubTab={playHubTab}
                      onChangeHubTab={(tab) => {
                        SoundFX.tap();
                        setPlayHubTab(tab);
                      }}
                      practiceStore={activePracticeStoreView}
                      defaultPlayerId={settings.defaultPlayerId}
                      onSetDefaultPlayer={(pid) => {
                        const target = activePlayers.find((p) => p.id === pid);
                        updateSettings('defaultPlayerId', pid);
                        if (target) showToast(`${target.name} set as this phone's default`);
                      }}
                      onStartPractice={(config) => {
                        const saveId = `psave_${Date.now()}`;
                        livePracticeDraftRef.current = null;
                        setHasLivePracticeProgress(false);
                        setPracticeSwitchOpen(false);
                        persistActivePracticeDraft(null);
                        setActivePractice({ id: Date.now(), saveId, config, initialSave: null });
                      }}
                      onResumeSavedPractice={handleResumeSavedPractice}
                      onDeleteSavedPractice={handleDeleteSavedPractice}
                      onDeletePracticeSession={handleDeletePracticeSession}
                      onReassignPracticeSession={handleReassignPracticeSession}
                      onOpenPracticeHistory={() => {
                        setHistoryScope('practice');
                        setActiveTab('history');
                      }}
                      onOpenDailyTrends={(pid, mode) => handleOpenDailyTrends(pid, mode)}
                      onUpdateSetup={(patch) => setSetup((prev) => ({ ...prev, ...patch }))}
                      onTogglePlayer={handleToggleSelectPlayer}
                      onMovePlayer={handleMovePlayer}
                      onRandomizeOrder={handleRandomizeOrder}
                      onOpenNewPlayer={openNewPlayerModal}
                      onStartMatch={() => startMatch()}
                      onStartTournament={handleStartTournament}
                      onPlayNextTournamentMatch={handlePlayNextTournamentMatch}
                      onCloseTournament={() => setTournament(null)}
                      onResumeSaved={handleResumeSaved}
                      onDeleteSaved={handleDeleteSaved}
                      onOpenChampionshipHall={handleOpenChampionshipHall}
                      onOpenLogPastCamden={() => setLogPastCamdenOpen(true)}
                      soundEnabled={settings.soundEnabled}
                      showTournamentBracket={settings.showTournamentBracket !== false}
                      onToggleSound={toggleSound}
                    />
                  ) : activeTab === 'players' ? (
                    <Suspense fallback={null}>
                    <PlayersView
                      players={activePlayers}
                      history={activeHistory}
                      defaultPlayerId={settings.defaultPlayerId}
                      onSetDefaultPlayer={(pid) => {
                        const target = activePlayers.find((p) => p.id === pid);
                        const next = settings.defaultPlayerId === pid ? undefined : pid;
                        updateSettings('defaultPlayerId', next);
                        showToast(
                          next && target
                            ? `${target.name} set as this phone's default`
                            : 'Default phone player cleared'
                        );
                      }}
                      clubName={isClubMode ? activeClub?.name : null}
                      clubCode={isClubMode ? activeClub?.id : null}
                      onOpenClubSync={() => setClubSyncOpen(true)}
                      onAddPlayer={openNewPlayerModal}
                      onEditPlayer={openEditPlayerModal}
                      onDeletePlayer={(p) => setConfirmDeletePlayer(p)}
                      canDeletePlayer={!isClubMode || isClubOwner}
                      deletedCount={trashedPlayers.length}
                      onOpenTrash={() => setTrashModalState({ open: true, scope: 'players' })}
                      onMovePlayer={handleMoveRosterPlayer}
                      onUpdatePreferredDouble={handleUpdatePlayerPreferredDouble}
                      onClearPlayerHeatmap={handleClearPlayerHeatmap}
                    />
                    </Suspense>
                  ) : activeTab === 'stats' ? (
                    <Suspense fallback={null}>
                    <StatsView
                      players={activePlayers}
                      history={activeHistory}
                      practiceSessions={activePracticeSessions}
                      practiceBestsByPlayer={activePracticeBestsByPlayer}
                      isClubMode={isClubMode}
                      openHallToken={statsOpenHallToken}
                      practiceTrendsFocus={practiceTrendsFocus}
                      onLogPastCamden={() => setLogPastCamdenOpen(true)}
                      canEditMatch={canEditHistoryMatch}
                      onEditMatch={handleUpdateMatch}
                      canDeleteMatch={canDeleteHistoryMatch}
                      onDeleteMatch={handleDeleteMatch}
                      onResetAllStats={() => setConfirmResetStats(true)}
                      onClearPlayerHeatmap={handleClearPlayerHeatmap}
                    />
                    </Suspense>
                  ) : activeTab === 'history' ? (
                    <Suspense fallback={null}>
                    <HistoryView
                      history={activeHistory}
                      players={activePlayers}
                      initialScope={historyScope}
                      practiceSessions={activePracticeSessions}
                      onDeletePracticeSession={handleDeletePracticeSession}
                      onReassignPracticeSession={handleReassignPracticeSession}
                      onClearPracticeHistory={() => setConfirmClearPractice(true)}
                      isClubMode={isClubMode}
                      canEditMatch={canEditHistoryMatch}
                      onEditMatch={handleUpdateMatch}
                      canDeleteMatch={canDeleteHistoryMatch}
                      onDeleteMatch={handleDeleteMatch}
                      deletedCount={trashedMatches.length + trashedPlayers.length}
                      onOpenTrash={() => setTrashModalState({ open: true, scope: 'matches' })}
                      onClearHistory={() => setConfirmClearHistory(true)}
                      onOpenChampionshipHall={handleOpenChampionshipHall}
                      onOpenLogPastCamden={() => setLogPastCamdenOpen(true)}
                    />
                    </Suspense>
                  ) : (
                    <Suspense fallback={null}>
                    <SettingsView
                      settings={settings}
                      players={activePlayers}
                      clubName={isClubMode ? activeClub?.name : null}
                      clubCode={isClubMode ? activeClub?.id : null}
                      clubMembersCount={clubMembers.length}
                      onOpenClubSync={() => setClubSyncOpen(true)}
                      onCheckForUpdates={(repo) => runUpdateCheck(true, repo)}
                      onUpdateSetting={updateSettings}
                      onExportBackup={handleExportBackup}
                      onCopyBackup={handleCopyBackup}
                      onImportBackup={handleImportBackup}
                    />
                    </Suspense>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </main>

          {/* Broadcast Bottom Navigation Dock — Always pinned at bottom of screen */}
          {!match && !activePractice && (
            <nav
              className="shrink-0 w-full z-30 bg-[#0d0d10] hairline-t px-1 safe-bottom grid grid-cols-5"
              aria-label="Primary navigation"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => {
                      if (activeTab !== item.id) {
                        const prevIdx = NAV_ITEMS.findIndex((n) => n.id === activeTab);
                        const nextIdx = NAV_ITEMS.findIndex((n) => n.id === item.id);
                        setTabDir(nextIdx >= prevIdx ? 1 : -1);
                        pendingScrollTopRef.current = true;
                        SoundFX.tap();
                        setActiveTab(item.id);
                      }
                    }}
                    className={`relative flex flex-col items-center justify-center py-2.5 min-h-[56px] transition-colors ${
                      active ? 'accent-text' : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {active && (
                      <>
                        <motion.span
                          layoutId="nav-active-bar"
                          transition={{ type: 'spring', stiffness: 480, damping: 36, mass: 0.85 }}
                          className="absolute top-0 inset-x-4 h-[2.5px] rounded-b-full accent-bg"
                        />
                        <motion.span
                          layoutId="nav-active-glow"
                          transition={{ type: 'spring', stiffness: 480, damping: 36, mass: 0.85 }}
                          className="absolute inset-x-1.5 inset-y-1.5 rounded-xl pointer-events-none opacity-75"
                          style={{ background: 'var(--accent-soft)' }}
                        />
                      </>
                    )}
                    <motion.span
                      animate={{ y: active ? -1.5 : 0, scale: active ? 1.08 : 1 }}
                      transition={{ type: 'spring', stiffness: 480, damping: 30 }}
                      className="relative z-10 flex items-center justify-center"
                    >
                      <Icon className="w-[19px] h-[19px]" />
                    </motion.span>
                    <span className={`text-[10px] tracking-wide mt-1 relative z-10 ${active ? 'font-bold' : 'font-medium'}`}>
                      {item.label}
                    </span>
                  </motion.button>
                );
              })}
            </nav>
          )}
        </motion.div>

      {/* Player Create / Edit Modal */}
      <Modal
        open={playerModal.open}
        onClose={() => setPlayerModal({ open: false, editing: null })}
        title={playerModal.editing ? 'Edit Player' : 'New Player'}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            savePlayerFromModal();
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor="player-name" className="block text-xs font-semibold text-zinc-400">
              Player Name
            </label>
            <input
              id="player-name"
              type="text"
              maxLength={20}
              value={playerNameInput}
              onChange={(e) => setPlayerNameInput(e.target.value)}
              placeholder="e.g. Alex"
              autoFocus
              className="w-full px-4 py-3 rounded-xl bg-[#0b0b0d] border border-white/12 text-white font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-400">Badge Color</span>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0d0d10] border border-white/[0.12] text-[11px] font-bold text-zinc-200 cursor-pointer">
                <span
                  className="w-3.5 h-3.5 rounded-full border border-white/40"
                  style={{ backgroundColor: playerColorInput }}
                />
                <span>Custom</span>
                <input
                  type="color"
                  aria-label="Pick custom player color"
                  value={/^#[0-9a-fA-F]{6}$/.test(playerColorInput) ? playerColorInput : '#10b981'}
                  onChange={(e) => setPlayerColorInput(e.target.value)}
                  className="sr-only"
                />
              </label>
            </div>
            <div className="grid grid-cols-8 gap-2">
              {AVATAR_COLORS.map((c) => {
                const selected = c.toLowerCase() === playerColorInput.toLowerCase();
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      SoundFX.tap();
                      setPlayerColorInput(c);
                    }}
                    aria-label={`Select color ${c}`}
                    className={`w-8 h-8 rounded-full border-2 transition-transform ${
                      selected
                        ? 'border-white scale-110 ring-2 ring-white/30'
                        : c.toLowerCase() === '#f8fafc'
                          ? 'border-zinc-500/70 opacity-85'
                          : 'border-transparent opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-400">Preferred Finishing Double</span>
              <span className="text-[11px] font-black accent-text">
                {ALL_DOUBLE_OPTIONS.find((o) => o.id === playerDoubleInput)?.label ?? 'Standard'}
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5 max-h-40 overflow-y-auto pr-0.5">
              {ALL_DOUBLE_OPTIONS.map((opt) => {
                const selected = playerDoubleInput === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      SoundFX.tap();
                      setPlayerDoubleInput(opt.id);
                    }}
                    className={`py-2 rounded-lg text-[11px] font-black border transition-colors min-h-[34px] ${
                      opt.id === 'any' ? 'col-span-2' : ''
                    } ${
                      selected
                        ? 'accent-soft accent-text border-current'
                        : 'bg-[#0d0d10] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {opt.id === 'any' ? 'Standard' : opt.id}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setPlayerModal({ open: false, editing: null })}
              className="flex-1 py-3 rounded-xl bg-[#22222a] text-zinc-200 font-bold text-sm min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-3 rounded-xl accent-bg font-bold text-sm min-h-[44px]"
            >
              Save Player
            </button>
          </div>
        </form>
      </Modal>

      {/* Quit / Save Match Modal */}
      <Modal
        open={confirmQuitOpen}
        onClose={() => setConfirmQuitOpen(false)}
        title="Leave Current Match?"
        subtitle="Save your progress to resume later, or abandon this match."
      >
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleSaveAndLeave}
            className="w-full py-3.5 rounded-xl accent-bg font-bold text-sm min-h-[46px]"
          >
            Save & Leave
          </button>
          <button
            type="button"
            onClick={handleAbandonMatch}
            className="w-full py-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm min-h-[46px]"
          >
            Abandon Match
          </button>
          <button
            type="button"
            onClick={() => setConfirmQuitOpen(false)}
            className="w-full py-3 rounded-xl bg-[#22222a] text-zinc-200 font-bold text-sm min-h-[44px]"
          >
            Cancel
          </button>
        </div>
      </Modal>

      {/* Quit / Save Practice Modal */}
      <Modal
        open={confirmPracticeQuitOpen}
        onClose={() => setConfirmPracticeQuitOpen(false)}
        title="Leave Practice Session?"
        subtitle="Save your progress to continue later, or discard this session."
      >
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleSaveAndLeavePractice}
            className="w-full py-3.5 rounded-xl accent-bg font-bold text-sm min-h-[46px]"
          >
            Save & Leave
          </button>
          <button
            type="button"
            onClick={handleAbandonPractice}
            className="w-full py-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm min-h-[46px]"
          >
            Discard Session
          </button>
          <button
            type="button"
            onClick={() => setConfirmPracticeQuitOpen(false)}
            className="w-full py-3 rounded-xl bg-[#22222a] text-zinc-200 font-bold text-sm min-h-[44px]"
          >
            Cancel
          </button>
        </div>
      </Modal>

      {/* Victory Modal */}
      <Modal
        open={Boolean(victory)}
        onClose={() => {
          SoundFX.fadeOutVictorySong(1400);
          lastFinishRollbackRef.current = null;
          setVictory(null);
          setMatch(null);
        }}
      >
        {victory && (
          <div className="text-center space-y-4 py-2 relative overflow-hidden">
            <div className="relative flex items-center justify-center py-2">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
                const angle = (i / 8) * Math.PI * 2;
                return (
                  <motion.span
                    key={i}
                    initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                    animate={{
                      x: Math.cos(angle) * 52,
                      y: Math.sin(angle) * 44,
                      scale: [0, 1.1, 0],
                      opacity: [1, 1, 0],
                    }}
                    transition={{ duration: 0.9, delay: i * 0.04, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: i % 2 === 0 ? '#fbbf24' : '#34d399' }}
                  />
                );
              })}
              <motion.div
                initial={{ scale: 0.5, rotate: -14 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                className="w-20 h-20 rounded-full mx-auto flex items-center justify-center border-2 border-amber-400 shadow-[0_0_32px_rgba(251,191,36,0.4)] relative z-10"
                style={{ backgroundColor: victory.winner.color }}
              >
                <Trophy className="w-10 h-10 text-white" />
              </motion.div>
            </div>
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12 }}
            >
              <div className="text-xs font-bold text-amber-400 tracking-wide">Match Winner</div>
              <h3 className="font-display text-4xl font-bold text-white mt-0.5">
                {victory.winner.name}
              </h3>
              <p className="text-xs text-zinc-300 mt-1">{victory.summaryText}</p>
            </motion.div>
            {victory.hasHandicap && (
              <div className="rounded-xl bg-amber-950/45 border border-amber-400/40 px-3 py-2.5 flex items-center justify-center gap-2 text-left">
                <Scale className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-amber-300 leading-tight">
                    Handicapped Match
                  </div>
                  <div className="text-[11px] text-amber-200/80 leading-tight mt-0.5">
                    Not counted toward records, badges, or career stats
                  </div>
                </div>
              </div>
            )}
            {victory.newBadges && victory.newBadges.length > 0 && (
              <div className="bg-amber-950/35 border border-amber-500/40 rounded-2xl p-3 text-left space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                  <Award className="w-3.5 h-3.5" />
                  Badge{victory.newBadges.length === 1 ? '' : 's'} Unlocked!
                </div>
                <div className="space-y-1 max-h-24 overflow-y-auto">
                  {victory.newBadges.map((b, i) => (
                    <div key={`${b.playerName}_${b.title}_${i}`} className="text-xs text-zinc-200">
                      <span className="font-bold text-white">{b.title}</span>{' '}
                      <span className="text-zinc-400">· {b.playerName}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {!victory.hasNextTournamentMatch && (
              <div className="bg-[#0d0d10]/85 border border-white/10 rounded-2xl p-3 space-y-2.5 text-left">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">Auto-alternate starter</div>
                    <div className="text-[10px] text-zinc-400">
                      Rotate who throws first on rematch
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSetup((prev) => ({
                        ...prev,
                        rematchAlternateStarter: prev.rematchAlternateStarter === false,
                      }))
                    }
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold min-h-[34px] shrink-0 transition-colors ${
                      setup.rematchAlternateStarter !== false
                        ? 'accent-soft accent-text border-current'
                        : 'surface-inset text-zinc-400'
                    }`}
                  >
                    {setup.rematchAlternateStarter !== false ? 'On' : 'Off'}
                  </button>
                </div>

                {victory.lastMode === 'x01' && (
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.08]">
                    <select
                      aria-label="Rematch starting score"
                      value={setup.x01Score}
                      onChange={(e) =>
                        setSetup((prev) => ({ ...prev, x01Score: Number(e.target.value) }))
                      }
                      className="bg-[#15151a] border border-white/10 rounded-lg px-2.5 py-2 text-xs font-bold text-white"
                    >
                      {[101, 201, 301, 401, 501, 701, 1001].map((n) => (
                        <option key={n} value={n}>
                          {n} Start
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Rematch legs to win"
                      value={setup.legsToWin}
                      onChange={(e) =>
                        setSetup((prev) => ({ ...prev, legsToWin: Number(e.target.value) }))
                      }
                      className="bg-[#15151a] border border-white/10 rounded-lg px-2.5 py-2 text-xs font-bold text-white"
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          FT {n} {n === 1 ? 'Leg' : 'Legs'}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2 pt-1">
              {victory.hasNextTournamentMatch ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    lastFinishRollbackRef.current = null;
                    setVictory(null);
                    setMatch(null);
                    handlePlayNextTournamentMatch();
                  }}
                  className="w-full py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-sm min-h-[48px]"
                >
                  Next Tournament Match
                </motion.button>
              ) : (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    const baseOrder =
                      victory.playerOrderIds && victory.playerOrderIds.length > 0
                        ? [...victory.playerOrderIds]
                        : [...setup.selectedPlayerIds];
                    const nextOrder =
                      setup.rematchAlternateStarter !== false && baseOrder.length > 1
                        ? [...baseOrder.slice(1), baseOrder[0]]
                        : baseOrder;
                    if (nextOrder.length > 0 && !victory.wasTeamMode) {
                      setSetup((prev) => ({ ...prev, selectedPlayerIds: nextOrder }));
                    }
                    lastFinishRollbackRef.current = null;
                    setVictory(null);
                    handleRematch(nextOrder.length > 0 ? nextOrder : undefined);
                  }}
                  className="w-full py-3.5 rounded-xl accent-btn font-bold text-sm min-h-[48px]"
                >
                  {setup.rematchAlternateStarter !== false &&
                  (victory.playerOrderIds?.length ?? setup.selectedPlayerIds.length) > 1
                    ? 'Rematch (Alternate Starter)'
                    : 'Play Rematch'}
                </motion.button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  disabled={!match || match.undoStack.length === 0}
                  onClick={handleUndoFinish}
                  className="py-3 px-2 rounded-xl bg-amber-950/55 border border-amber-700/55 text-amber-300 font-bold text-sm min-h-[46px] disabled:opacity-35 inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  Go Back
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    SoundFX.fadeOutVictorySong(1400);
                    lastFinishRollbackRef.current = null;
                    setVictory(null);
                    setMatch(null);
                  }}
                  className="py-3 px-2 rounded-xl surface-key text-zinc-200 font-bold text-sm min-h-[46px]"
                >
                  Back to Lobby
                </motion.button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Player Confirmation */}
      <Modal
        open={Boolean(confirmDeletePlayer)}
        onClose={() => setConfirmDeletePlayer(null)}
        title={confirmDeletePlayer ? `Delete ${confirmDeletePlayer.name}?` : undefined}
        subtitle="They'll be moved to Recently Deleted for 30 days before expiring."
      >
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmDeletePlayer(null)}
            className="flex-1 py-3 rounded-xl bg-[#22222a] text-zinc-200 font-bold text-sm min-h-[44px]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmDeletePlayer}
            className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm min-h-[44px]"
          >
            Delete
          </button>
        </div>
      </Modal>

      {/* Clear History Confirmation */}
      <Modal
        open={confirmClearHistory}
        onClose={() => setConfirmClearHistory(false)}
        title="Clear Match History?"
        subtitle="Career stats stay intact, and cleared matches move to Recently Deleted for 30 days."
      >
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmClearHistory(false)}
            className="flex-1 py-3 rounded-xl bg-[#22222a] text-zinc-200 font-bold text-sm min-h-[44px]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              const now = Date.now();
              const moved = history.map((item) => ({ item, deletedAt: now }));
              const nextTrash = pruneExpiredTrash({
                matches: [...moved, ...trashBin.matches],
                players: trashBin.players,
              });
              setTrashBin(nextTrash);
              persistTrashBin(nextTrash);
              setHistory([]);
              persistHistory([]);
              setConfirmClearHistory(false);
              showToast(`Moved ${moved.length} match${moved.length === 1 ? '' : 'es'} to Recently Deleted (30d)`);
            }}
            className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm min-h-[44px]"
          >
            Clear Log
          </button>
        </div>
      </Modal>

      <RecentlyDeletedModal
        open={trashModalState.open}
        initialScope={trashModalState.scope}
        matches={trashedMatches}
        players={trashedPlayers}
        isClubMode={isClubMode}
        canManage={!isClubMode || isClubOwner}
        onClose={() => setTrashModalState((prev) => ({ ...prev, open: false }))}
        onRestoreMatch={handleRestoreMatch}
        onDeleteMatchForever={handleDeleteMatchForever}
        onRestorePlayer={handleRestorePlayer}
        onDeletePlayerForever={handleDeletePlayerForever}
        onEmptyTrash={handleEmptyTrash}
      />

      {/* Clear Practice History Confirmation */}
      <Modal
        open={confirmClearPractice}
        onClose={() => setConfirmClearPractice(false)}
        title="Clear Practice History?"
        subtitle="All saved practice sessions, heatmaps, and practice PBs will be cleared."
      >
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmClearPractice(false)}
            className="flex-1 py-3 rounded-xl bg-[#22222a] text-zinc-200 font-bold text-sm min-h-[44px]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              setPracticeStore(clearPracticeHistoryFromStore());
              setConfirmClearPractice(false);
              showToast('Practice history cleared');
            }}
            className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm min-h-[44px]"
          >
            Clear Practice
          </button>
        </div>
      </Modal>

      {/* Reset Stats Confirmation */}
      <Modal
        open={confirmResetStats}
        onClose={() => setConfirmResetStats(false)}
        title="Reset All Career Stats?"
        subtitle="Profiles remain, while stats across all modes are reset to zero."
      >
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmResetStats(false)}
            className="flex-1 py-3 rounded-xl bg-[#22222a] text-zinc-200 font-bold text-sm min-h-[44px]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              const reset = players.map((p) => ({
                ...p,
                gamesPlayed: 0,
                wins: 0,
                highScore: 0,
                count180s: 0,
                bestCheckout: 0,
                bestGolf: null,
                stats: createEmptyStats(),
              }));
              setPlayers(reset);
              persistPlayers(reset);
              setConfirmResetStats(false);
              showToast('All player stats reset');
            }}
            className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm min-h-[44px]"
          >
            Reset Stats
          </button>
        </div>
      </Modal>
      {/* In-Match Live Stats Drawer & Leg Breakdown */}
      <Suspense fallback={null}>
        {matchStatsOpen && (
          <MatchStatsDrawer
            open={matchStatsOpen}
            match={match}
            focusPlayerId={matchStatsFocusId}
            onClose={() => setMatchStatsOpen(false)}
          />
        )}

        {/* Second-Screen Cast to TV Modal (phone keeps scoring normally) */}
        {castModalOpen && (
          <CastTvModal
            open={castModalOpen}
            onClose={() => setCastModalOpen(false)}
            castUrl={tvCastUrl}
            roomCode={tvRoom}
            effectiveRoomCode={effectiveTvRoom}
            clubName={isClubMode ? activeClub?.name : null}
            useClubTv={useClubTv}
            onToggleUseClubTv={handleToggleUseClubTv}
            onRegenerateRoomCode={handleRegenerateTvRoom}
            viewers={combinedTvViewers}
            onRefreshStatus={refreshTvStatus}
            onPreviewTv={() => {
              setTvWatchRoomCode(null);
              setTvOverlayOpen(true);
            }}
            onNotify={showToast}
          />
        )}

        {/* Shared Club Sync Modal */}
        {clubSyncOpen && (
          <ClubSyncModal
            open={clubSyncOpen}
            onClose={() => setClubSyncOpen(false)}
            deviceId={deviceId}
            deviceName={deviceName}
            activeClub={isClubMode ? activeClub : null}
            pendingClubId={activeClubId}
            clubUnavailable={clubUnavailable}
            savedClubs={savedClubs}
            members={clubMembers}
            syncedPlayerCount={clubPlayerDocs.length}
            syncedMatchCount={activeClubMatches.length}
            syncedPracticeCount={activePracticeSessions.length}
            pendingUploadsCount={pendingOutboxForClub.length}
            localExtraPlayersCount={localExtraCounts.players}
            localExtraMatchesCount={localExtraCounts.matches}
            localExtraPracticeCount={localExtraCounts.practice}
            initialJoinCode={pendingClubCode}
            busy={clubBusy}
            onCreateClub={handleCreateClub}
            onJoinClub={handleJoinClub}
            onRemoveSavedClub={handleRemoveSavedClub}
            onPushLocal={handlePushLocalToClub}
            onSyncPendingUploads={handleSyncPendingClubUploads}
            onLeaveClub={handleLeaveClub}
            onReclaimOwner={handleReclaimClubOwner}
            onRemoveMember={handleRemoveClubMember}
            onNotify={showToast}
          />
        )}

        {logPastCamdenOpen && (
          <LogPastCamdenModal
            open={logPastCamdenOpen}
            players={activePlayers}
            onClose={() => setLogPastCamdenOpen(false)}
            onSave={handleSavePastCamden}
          />
        )}
      </Suspense>

      {/* Instant In-App / Direct-Download App Update Modal */}
      <Modal
        open={Boolean(availableUpdate)}
        onClose={() => {
          if (otaUpdating) return;
          setAvailableUpdate(null);
          setOtaError(null);
          setOtaProgress(0);
        }}
        title={availableUpdate ? `Update Available · ${availableUpdate.tagName}` : 'Update Available'}
        subtitle={`Installed: v${APP_VERSION}${availableUpdate ? ` → New: v${availableUpdate.version}` : ''}`}
      >
        {availableUpdate &&
          (() => {
            const canInstantOta =
              isNativeAndroidApp() &&
              Boolean(availableUpdate.webBundleUrl) &&
              Boolean(availableUpdate.webBundleChecksum);
            const handleInstantUpdate = async () => {
              if (!availableUpdate.webBundleUrl || !availableUpdate.webBundleChecksum || otaUpdating) {
                return;
              }
              setOtaError(null);
              setOtaProgress(5);
              setOtaUpdating(true);
              try {
                await applyInAppWebUpdate(
                  availableUpdate.webBundleUrl,
                  availableUpdate.version,
                  availableUpdate.webBundleChecksum,
                  (pct) => setOtaProgress(pct)
                );
              } catch (err) {
                setOtaUpdating(false);
                setOtaProgress(0);
                setOtaError(
                  err instanceof Error ? err.message : 'Could not install update in-app.'
                );
              }
            };

            return (
              <div className="space-y-4">
                <div className="surface-inset rounded-2xl p-4 space-y-1.5">
                  <div className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none">
                    {availableUpdate.title}
                  </div>
                  <p className="text-xs text-zinc-300 whitespace-pre-wrap leading-relaxed">
                    {availableUpdate.notes ||
                      (canInstantOta
                        ? 'A newer version of Wicksy Darts is ready to apply right inside the app.'
                        : 'A newer Wicksy Darts APK is ready to download and install right over your current app.')}
                  </p>
                </div>

                {otaUpdating ? (
                  <div className="surface-inset rounded-2xl p-3.5 space-y-2 border border-emerald-500/30">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-emerald-300">
                        {otaProgress >= 100
                          ? 'Applying update & reloading...'
                          : 'Downloading update inside app...'}
                      </span>
                      <span className="font-mono-stat text-white tabular-nums">
                        {otaProgress}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full accent-btn transition-all duration-200"
                        style={{ width: `${Math.max(6, otaProgress)}%` }}
                      />
                    </div>
                  </div>
                ) : otaError ? (
                  <div className="rounded-2xl p-3 bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 leading-relaxed">
                    {otaError}
                  </div>
                ) : canInstantOta ? (
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    Tap <strong className="text-zinc-200">Update Now</strong> to download and switch inside Wicksy Darts in seconds — no browser or APK install needed. Your saved stats and players stay intact.
                  </p>
                ) : (
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    Tap <strong className="text-zinc-200">Download APK</strong> below, open the finished file from your notifications, and tap <strong className="text-zinc-200">Update</strong>. Your saved stats and players stay intact.
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={otaUpdating}
                    onClick={() => {
                      dismissUpdateVersion(availableUpdate.version);
                      setAvailableUpdate(null);
                      setOtaError(null);
                    }}
                    className="px-4 py-3 rounded-xl surface-key text-zinc-300 font-bold text-sm min-h-[48px] disabled:opacity-40"
                  >
                    Later
                  </button>
                  {canInstantOta && !otaError ? (
                    <button
                      type="button"
                      disabled={otaUpdating}
                      onClick={() => {
                        void handleInstantUpdate();
                      }}
                      className="flex-1 py-3 rounded-xl accent-btn font-bold text-sm min-h-[48px] inline-flex items-center justify-center gap-2 disabled:opacity-70"
                    >
                      <Download className="w-4 h-4" />
                      {otaUpdating
                        ? otaProgress >= 100
                          ? 'Reloading...'
                          : `Updating ${otaProgress}%`
                        : 'Update Now'}
                    </button>
                  ) : (
                    <>
                      {canInstantOta && otaError && (
                        <button
                          type="button"
                          onClick={() => {
                            void handleInstantUpdate();
                          }}
                          className="px-4 py-3 rounded-xl surface-key text-white font-bold text-sm min-h-[48px]"
                        >
                          Retry
                        </button>
                      )}
                      <a
                        href={availableUpdate.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setAvailableUpdate(null)}
                        className="flex-1 py-3 rounded-xl accent-btn font-bold text-sm min-h-[48px] inline-flex items-center justify-center gap-2"
                      >
                        <Download className="w-4 h-4" />
                        Download APK
                      </a>
                    </>
                  )}
                </div>
              </div>
            );
          })()}
      </Modal>

      {/* Optional Fullscreen In-App TV Scoreboard (local preview OR live remote Club/Room TV) */}
      {tvOverlayOpen && (
        <Suspense fallback={null}>
        <TvScoreboardView
          watchMode={tvWatchRoomCode !== null ? 'remote' : 'preview'}
          match={tvWatchRoomCode !== null ? (remoteTvDoc?.matchState ?? null) : match}
          label={
            tvWatchRoomCode !== null
              ? (remoteTvDoc?.label ?? 'Wicksy Darts TV')
              : matchHeaderLabel
          }
          recentWinner={
            tvWatchRoomCode !== null ? (remoteTvDoc?.recentWinner ?? null) : tvRecentWinner
          }
          celebration={
            tvWatchRoomCode !== null ? (remoteTvDoc?.celebration ?? null) : tvLastCelebration
          }
          dartEvent={
            tvWatchRoomCode !== null ? (remoteTvDoc?.dartEvent ?? null) : tvLastDartEvent
          }
          castUrl={tvCastUrl}
          roomCode={tvWatchRoomCode || effectiveTvRoom}
          clubId={isClubMode && activeClubId ? activeClubId : null}
          clubName={isClubMode ? activeClub?.name : null}
          viewersCount={
            tvWatchRoomCode !== null
              ? countActiveTvViewers(remoteTvDoc?.viewers)
              : combinedTvViewers
          }
          onChangeRoomCode={(nextCode) => {
            setRemoteTvDoc(null);
            setTvWatchRoomCode(nextCode);
          }}
          onNotify={showToast}
          onExit={() => {
            setTvOverlayOpen(false);
            setTvWatchRoomCode(null);
            setRemoteTvDoc(null);
          }}
        />
        </Suspense>
      )}
      </div>
    </MotionConfig>
  );
}
