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
  Settings,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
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
  clubPlayerDocToProfile,
  createSharedClub,
  deleteClubMatch,
  deleteClubPlayer,
  deleteClubPracticeSession,
  getOrCreateDeviceId,
  getSavedClubId,
  getSavedDeviceName,
  joinSharedClub,
  leaveSharedClub,
  normalizeClubCodeInput,
  pushLocalDataToClub,
  reassignClubPracticePlayer,
  reclaimClubOwner,
  removeClubMember,
  sanitizeId,
  saveActiveClubId,
  saveDeviceName,
  updateClubMatch,
  uploadClubMatch,
  uploadClubPracticeSession,
  upsertClubPlayer,
} from './clubSync';
import { db, handleFirestoreError, OperationType } from './firebase';
import { getNewlyUnlockedBadges } from './achievements';
import { type DartImpactKind, normalizeAnnouncerVoice, SoundFX, VoiceCaller } from './audio';
import { ALL_DOUBLE_OPTIONS } from './checkouts';
import { CelebrationBurst, CelebrationOverlay } from './components/CelebrationOverlay';
import { LaunchSplash } from './components/LaunchSplash';
import { MatchView } from './components/MatchView';
import { Modal } from './components/Modal';
import { PlayView } from './components/PlayView';

const ClubSyncModal = lazy(() =>
  import('./components/ClubSyncModal').then((m) => ({ default: m.ClubSyncModal }))
);
const CastTvModal = lazy(() =>
  import('./components/CastTvModal').then((m) => ({ default: m.CastTvModal }))
);
const HistoryView = lazy(() =>
  import('./components/HistoryView').then((m) => ({ default: m.HistoryView }))
);
const LiveMatchModal = lazy(() =>
  import('./components/LiveMatchModal').then((m) => ({ default: m.LiveMatchModal }))
);
const LogPastCamdenModal = lazy(() =>
  import('./components/LogPastCamdenModal').then((m) => ({ default: m.LogPastCamdenModal }))
);
const MatchStatsDrawer = lazy(() =>
  import('./components/MatchStatsDrawer').then((m) => ({ default: m.MatchStatsDrawer }))
);
const PlayersView = lazy(() =>
  import('./components/PlayersView').then((m) => ({ default: m.PlayersView }))
);
const PracticeArena = lazy(() =>
  import('./components/PracticeArena').then((m) => ({ default: m.PracticeArena }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const StatsView = lazy(() =>
  import('./components/StatsView').then((m) => ({ default: m.StatsView }))
);
const TvScoreboardView = lazy(() =>
  import('./components/TvScoreboardView').then((m) => ({ default: m.TvScoreboardView }))
);
import { buildRemoteFinishSavePayload } from './liveFinishSync';
import {
  countActiveTvViewers,
  createLiveMatchRoom,
  fetchLiveMatchRoom,
  generateShortRoomCode,
  getClubTvRoomCode,
  joinOrClaimLiveRoomSeats,
  type LiveMatchEvent,
  type LiveMatchRoomDoc,
  normalizeRoomCode,
  publishTvCastRoomState,
  pushLiveMatchUpdate,
  rematchLiveMatchRoom,
  sendTvViewerHeartbeat,
  stripMatchForSync,
  subscribeLiveMatchRoom,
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
  createMatchState,
  createTournament,
  formatGolfRel,
  getActiveThrowerName,
  getGolfActivePlayers,
  getHeatmapModeLabel,
  getSavedGameLabel,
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
  mergeBackupData,
  parseBackupPayload,
  persistActiveMatch,
  persistHistory,
  persistPlayers,
  persistSavedGames,
  persistSettings,
  schedulePersistActiveMatch,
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
  TvCastPayload,
  TvCelebrationPayload,
  TvDartEventPayload,
  X01MatchState,
} from './types';

function getMatchActiveTurnPlayerId(m: MatchState | null): string | null {
  if (!m || m._finished) return null;
  if (m.mode === 'golf') {
    const active = getGolfActivePlayers(m)[m.turnIndex] || getGolfActivePlayers(m)[0];
    return active?.id ?? null;
  }
  return m.players[m.turnIndex]?.id ?? null;
}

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
  const [historyScope, setHistoryScope] = useState<'matches' | 'practice'>('matches');
  const [statsOpenHallToken, setStatsOpenHallToken] = useState<number>(0);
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

  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);
  const [burst, setBurst] = useState<CelebrationBurst | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
  const [liveRoomCode, setLiveRoomCode] = useState<string>('');
  const [liveRoom, setLiveRoom] = useState<LiveMatchRoomDoc | null>(null);
  const [liveModalOpen, setLiveModalOpen] = useState(false);
  const [liveOverrideTurn, setLiveOverrideTurn] = useState(false);
  const [hostLiveOnStart, setHostLiveOnStart] = useState(false);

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
    prevStore: PracticeStore;
    clubId: string | null;
    uploadPromise: Promise<void> | null;
    cancelled?: boolean;
  } | null>(null);
  const tvSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tvChannelRef = useRef<BroadcastChannel | null>(null);
  const firestoreTvTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tvPublishedOnceRef = useRef<boolean>(false);

  const liveRoomRef = useRef<LiveMatchRoomDoc | null>(null);
  liveRoomRef.current = liveRoom;
  const liveRoomCodeRef = useRef<string>('');
  liveRoomCodeRef.current = liveRoomCode;
  const liveVersionRef = useRef<number>(0);
  const lastReplayedLiveEventIdRef = useRef<number>(0);
  const hasAppliedLiveInitialRef = useRef<boolean>(false);
  const recordedLiveFinishKeyRef = useRef<string>('');
  const liveUndoStackRef = useRef<string[]>(initialRef.current?.activeMatch?.undoStack ?? []);
  const pendingFeedbackRef = useRef<{
    eventId: number;
    dartImpact?: DartImpactKind;
    cheer?: 'small' | 'big' | 'max';
    sfx?: LiveMatchEvent['sfx'];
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
  const [activeClub, setActiveClub] = useState<ClubInfo | null>(null);
  const [clubMembers, setClubMembers] = useState<ClubMemberInfo[]>([]);
  const [clubPlayerDocs, setClubPlayerDocs] = useState<ClubPlayerDoc[]>([]);
  const [clubMatches, setClubMatches] = useState<Array<MatchHistoryItem & { recordedByUid?: string }>>([]);
  const [clubPracticeSessions, setClubPracticeSessions] = useState<
    Array<PracticeSessionRecord & { recordedByUid?: string }>
  >([]);
  const [clubLoaded, setClubLoaded] = useState(false);
  const [clubSyncOpen, setClubSyncOpen] = useState(false);
  const [clubBusy, setClubBusy] = useState(false);
  const [pendingClubCode, setPendingClubCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const raw = new URLSearchParams(window.location.search).get('club');
    return raw ? normalizeClubCodeInput(raw) : '';
  });

  const isClubMode = Boolean(activeClubId && activeClub && clubLoaded);

  const syncedClubPlayers = useMemo(
    () =>
      buildAllVirtualPlayersFromHistory(
        clubPlayerDocs.map((cp) => clubPlayerDocToProfile(cp)),
        clubMatches
      ),
    [clubPlayerDocs, clubMatches]
  );

  const activePlayers = isClubMode ? syncedClubPlayers : players;
  const activeHistory = isClubMode ? clubMatches : history;
  const activePracticeSessions = useMemo(
    () =>
      (isClubMode ? clubPracticeSessions : practiceStore.sessions).filter((s) =>
        isActivePracticeKind(s.kind)
      ),
    [isClubMode, clubPracticeSessions, practiceStore.sessions]
  );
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

  const showToast = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2400);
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

  const emitSfx = useCallback((sfx: NonNullable<LiveMatchEvent['sfx']>) => {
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

  const emitScoreVoice = useCallback((points: number) => {
    VoiceCaller.announceScore(points);
    if (pendingFeedbackRef.current) {
      pendingFeedbackRef.current.scoreVal = points;
      pendingFeedbackRef.current.voicePriority = points >= 140 ? 'high' : 'normal';
    }
  }, []);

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

  const consumeFeedbackAsEvent = useCallback(
    (kind: LiveMatchEvent['kind'] = 'dart'): LiveMatchEvent | null => {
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
        kind,
        dartImpact: fb.dartImpact,
        cheer: fb.cheer,
        sfx: fb.sfx,
        voiceText: fb.voiceText,
        voicePriority: fb.voicePriority,
        voiceClipKey: fb.voiceClipKey,
        scoreVal: fb.scoreVal,
        burstHeadline: fb.burstHeadline,
        burstSub: fb.burstSub,
        burstTone: fb.burstTone,
      };
    },
    []
  );

  const handleDeletePracticeSession = useCallback(
    (id: string) => {
      if (isClubMode && activeClubId) {
        deleteClubPracticeSession(activeClubId, id)
          .then(() => showToast('Practice session deleted from club'))
          .catch(() => showToast('Could not delete practice session', true));
        return;
      }
      setPracticeStore((prev) => deletePracticeSessionFromStore(prev, id));
      showToast('Practice session deleted');
    },
    [isClubMode, activeClubId, showToast]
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

  // Subscribe to active club metadata, members, players, and append-only match log
  useEffect(() => {
    if (isTvStandalone || !activeClubId) {
      setActiveClub(null);
      setClubMembers([]);
      setClubPlayerDocs([]);
      setClubMatches([]);
      setClubPracticeSessions([]);
      setClubLoaded(false);
      return;
    }

    let clubReady = false;
    let playersReady = false;
    const updateReady = () => {
      if (clubReady && playersReady) setClubLoaded(true);
    };

    const unsubClub = onSnapshot(
      doc(db, 'clubs', activeClubId),
      (snap) => {
        clubReady = true;
        if (snap.exists()) {
          setActiveClub(snap.data() as ClubInfo);
        } else {
          setActiveClub(null);
          saveActiveClubId('');
          setActiveClubId('');
        }
        updateReady();
      },
      (err) => {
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
        playersReady = true;
        setClubPlayerDocs(snap.docs.map((d) => d.data() as ClubPlayerDoc));
        updateReady();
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
      unsubClub();
      unsubMembers();
      unsubPlayers();
      unsubMatches();
      unsubPractice();
    };
  }, [isTvStandalone, activeClubId]);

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

  // Apply theme, low-power mode & audio settings
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme || 'emerald');
    document.documentElement.setAttribute('data-low-power', settings.lowPowerMode ? 'true' : 'false');
    SoundFX.enabled = Boolean(settings.soundEnabled);
    SoundFX.hapticsEnabled = settings.hapticsEnabled !== false;
    SoundFX.victoryMusicEnabled = settings.victoryMusicEnabled !== false;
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
      scoreWormSeries?: Array<{ id?: string; name: string; color: string; scoreHistory: number[] }>,
      opts?: { skipLivePush?: boolean }
    ) => {
      if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
      SoundFX.win();
      SoundFX.playVictorySong();
      VoiceCaller.announceMatchWon(winner.name);

      const pendingWinEv = consumeFeedbackAsEvent('win');
      const winEventId = pendingWinEv?.id ?? Date.now() + Math.floor(Math.random() * 10000);
      const winVoicePhrase = `Game shot, and the match! ${winner.name} wins!`;
      const winLiveEv: LiveMatchEvent = {
        id: winEventId,
        kind: 'win',
        dartImpact: pendingWinEv?.dartImpact,
        cheer: pendingWinEv?.cheer ?? 'max',
        sfx: 'win',
        voiceText: winVoicePhrase,
        voicePriority: 'high',
        voiceClipKey: 'match_won',
        burstHeadline: pendingWinEv?.burstHeadline,
        burstSub: pendingWinEv?.burstSub,
        burstTone: pendingWinEv?.burstTone,
      };
      setTvLastDartEvent({
        id: winEventId,
        dartImpact: winLiveEv.dartImpact,
        cheer: 'max',
        sfx: 'win',
        voiceText: winVoicePhrase,
        voicePriority: 'high',
        voiceClipKey: 'match_won',
        timestamp: Date.now(),
      });

      const activeLive = liveRoomRef.current;
      const isLiveGuest = Boolean(activeLive && activeLive.hostDeviceId !== deviceIdRef.current);

      const prevSavedGames = savedGamesRef.current;
      const prevPlayers = playersRef.current;
      const prevHistory = historyRef.current;
      const prevTournament = tournamentRef.current;
      const wasTeamMode = Boolean(finishedMatch.players.some((pl) => pl.teamMembers?.length));
      const newBadges: Array<{ playerName: string; title: string; tier: string }> = [];
      let hasNextTournamentMatch = false;

      if (!isLiveGuest) {
        // Remove from saved games if it was saved earlier
        const nextSaved = prevSavedGames.filter((g) => g.id !== finishedMatch._saveId);
        setSavedGames(nextSaved);
        persistSavedGames(nextSaved);
        persistActiveMatch(null);

        // Update player career stats (handles both individual players & 2v2 shared teams)
        const playerHeatmapsSnapshot: Record<string, any> = {};
        const nextPlayers = playersRef.current.map((p) => {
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
        if (!clubModeNow) {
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
          clubModeNow && activeClubIdRef.current ? activeClubIdRef.current : null;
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
          rollbackRecord.uploadPromise = uploadClubMatch(
            clubIdForRollback,
            deviceIdRef.current,
            entry
          ).catch((err) => {
            console.error('Club match sync failed:', err);
            if (rollbackRecord.cancelled) return;
            setHistory(nextHistory);
            persistHistory(nextHistory);
            showToast('Match saved locally; club sync failed', true);
          });
        } else {
          setHistory(nextHistory);
          persistHistory(nextHistory);
        }

        lastFinishRollbackRef.current = rollbackRecord;

        // Compute newly unlocked achievement badges across human participants
        nextPlayers.forEach((afterP) => {
          const beforeP = prevPlayers.find((bp) => bp.id === afterP.id);
          if (!beforeP) return;
          const earned = getNewlyUnlockedBadges(beforeP, afterP, prevHistory, nextHistory);
          earned.forEach((b) => {
            newBadges.push({ playerName: afterP.name, title: b.title, tier: b.tier });
          });
        });
      } else {
        persistActiveMatch(null);
      }

      const finishedState: MatchState = { ...finishedMatch, _finished: true };
      liveUndoStackRef.current = [...finishedState.undoStack];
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
      });

      if (activeLive && !opts?.skipLivePush) {
        const nextVersion = Math.max(liveVersionRef.current + 1, activeLive.version + 1);
        liveVersionRef.current = nextVersion;
        recordedLiveFinishKeyRef.current = `${activeLive.roomCode}:${nextVersion}`;
        lastReplayedLiveEventIdRef.current = winLiveEv.id;
        void pushLiveMatchUpdate({
          roomCode: activeLive.roomCode,
          version: nextVersion,
          match: finishedState,
          status: 'finished',
          updatedBy: deviceIdRef.current,
          updatedByName: getSavedDeviceName(),
          event: winLiveEv,
          winnerSummary: {
            winnerId: winner.id,
            winnerName: winner.name,
            winnerColor: winner.color,
            summaryText,
            lastMode: finishedMatch.mode,
            wasTeamMode,
          },
        }).catch((err) => {
          console.warn('Live room finish sync failed:', err);
        });
      }
    },
    [consumeFeedbackAsEvent, showToast]
  );

  const finishMatchAndSaveRef = useRef(finishMatchAndSave);
  finishMatchAndSaveRef.current = finishMatchAndSave;

  // Subscribe to Live Multi-Phone Match Room
  useEffect(() => {
    if (isTvStandalone || !liveRoomCode) {
      setLiveRoom(null);
      return;
    }
    hasAppliedLiveInitialRef.current = false;

    const unsub = subscribeLiveMatchRoom(
      liveRoomCode,
      (data) => {
        if (!data) {
          showToast('Live match room closed', true);
          setLiveRoom(null);
          setLiveRoomCode('');
          return;
        }
        setLiveRoom(data);

        const isInitialSnap = !hasAppliedLiveInitialRef.current;
        hasAppliedLiveInitialRef.current = true;

        if (!isInitialSnap && data.version <= liveVersionRef.current) {
          return;
        }
        liveVersionRef.current = Math.max(liveVersionRef.current, data.version);

        if (data.lastEvent?.kind === 'rematch') {
          liveUndoStackRef.current = [];
        } else if (data.lastEvent?.kind === 'undo') {
          if (liveUndoStackRef.current.length > 0) {
            liveUndoStackRef.current = liveUndoStackRef.current.slice(0, -1);
          }
        } else if (
          !isInitialSnap &&
          matchRef.current &&
          !matchRef.current._finished &&
          data.lastUpdatedBy !== deviceIdRef.current
        ) {
          const prevSnap = JSON.stringify(stripMatchForSync(matchRef.current));
          const updatedStack = [...liveUndoStackRef.current, prevSnap];
          liveUndoStackRef.current =
            updatedStack.length > 50 ? updatedStack.slice(updatedStack.length - 50) : updatedStack;
        }

        const hydrated: MatchState = {
          ...(data.matchState as MatchState),
          undoStack: [...liveUndoStackRef.current],
          _finished: data.status === 'finished',
        };

        const ev = data.lastEvent;
        if (
          !isInitialSnap &&
          ev &&
          ev.id &&
          ev.id !== lastReplayedLiveEventIdRef.current &&
          data.lastUpdatedBy !== deviceIdRef.current
        ) {
          lastReplayedLiveEventIdRef.current = ev.id;
          if (ev.kind === 'rematch') {
            SoundFX.tap();
            showToast('Host started a rematch!');
          } else if (ev.kind === 'undo') {
            SoundFX.tap();
            VoiceCaller.clear();
          } else {
            const hostWillRunFinishSave =
              data.status === 'finished' &&
              data.hostDeviceId === deviceIdRef.current &&
              Boolean(data.winnerSummary);

            if (!hostWillRunFinishSave) {
              if (ev.sfx === 'max180') SoundFX.max180();
              else if (ev.sfx === 'win') {
                SoundFX.win();
                if (ev.kind === 'win' || ev.voiceClipKey === 'match_won') {
                  SoundFX.playVictorySong();
                }
              }
              else if (ev.sfx === 'bust') SoundFX.bust();
              else if (ev.sfx === 'holeInOne') SoundFX.holeInOne();
              else if (ev.sfx === 'birdie') SoundFX.birdie();
              else if (ev.sfx === 'par') SoundFX.par();
              else if (ev.sfx === 'bogey') SoundFX.bogey();
              else if (ev.dartImpact) SoundFX.dartThud(ev.dartImpact);

              if (
                ev.cheer &&
                ev.sfx !== 'max180' &&
                ev.sfx !== 'win' &&
                ev.sfx !== 'holeInOne'
              ) {
                SoundFX.crowdCheer(ev.cheer);
              }

              if (typeof ev.scoreVal === 'number') {
                VoiceCaller.announceScore(ev.scoreVal);
              } else if (ev.voiceText) {
                VoiceCaller.announceCallout(
                  ev.voiceText,
                  ev.voicePriority || 'normal',
                  ev.voiceClipKey
                );
              }
            }

            if (ev.burstHeadline) {
              triggerBurst(ev.burstHeadline, ev.burstSub, ev.burstTone || 'accent');
            }
            if (ev.sfx === 'bust' || ev.burstTone === 'danger') {
              triggerShake();
            }

            setTvLastDartEvent({
              id: ev.id,
              dartImpact: ev.dartImpact,
              cheer: ev.cheer,
              sfx: ev.sfx,
              voiceText: ev.voiceText,
              voicePriority: ev.voicePriority,
              voiceClipKey: ev.voiceClipKey,
              scoreVal: ev.scoreVal,
              timestamp: Date.now(),
            });
          }
        }

        if (data.status === 'active') {
          lastFinishRollbackRef.current = null;
          setVictory(null);
          setTvRecentWinner(null);
          setMatch(hydrated);
        } else if (data.status === 'finished' && data.winnerSummary) {
          const finishKey = `${data.roomCode}:${data.version}`;
          const ws = data.winnerSummary;
          if (
            data.hostDeviceId === deviceIdRef.current &&
            data.lastUpdatedBy !== deviceIdRef.current &&
            recordedLiveFinishKeyRef.current !== finishKey
          ) {
            recordedLiveFinishKeyRef.current = finishKey;
            const savePayload = buildRemoteFinishSavePayload(hydrated, ws);
            finishMatchAndSaveRef.current(
              hydrated,
              { id: ws.winnerId, name: ws.winnerName, color: ws.winnerColor },
              ws.summaryText,
              savePayload.extraStatsFn,
              savePayload.perPlayerStatsMap,
              savePayload.scoreboardRows,
              savePayload.scoreWormSeries,
              { skipLivePush: true }
            );
          } else {
            setMatch(hydrated);
            setTvRecentWinner({
              name: ws.winnerName,
              color: ws.winnerColor,
              summary: ws.summaryText,
              mode:
                hydrated.mode === 'x01' && hydrated.camdenClassic
                  ? buildCamdenTitle(hydrated.camdenYear || new Date().getFullYear())
                  : ALL_MODE_META[hydrated.mode].label,
            });
            setVictory({
              winner: { id: ws.winnerId, name: ws.winnerName, color: ws.winnerColor },
              summaryText: ws.summaryText,
              hasNextTournamentMatch: false,
              lastMode: ws.lastMode,
              playerOrderIds: hydrated.players
                .filter((pl) => !pl.isCpu)
                .map((pl) => pl.id),
              wasTeamMode: Boolean(ws.wasTeamMode),
            });
          }
        }
      },
      (err) => {
        console.warn('Live match subscription error:', err);
        showToast('Live sync connection interrupted', true);
      }
    );

    return () => {
      unsub();
    };
  }, [isTvStandalone, liveRoomCode, showToast, triggerBurst, triggerShake]);

  // Reset per-turn override whenever the active thrower changes
  const activeTurnPlayerId = getMatchActiveTurnPlayerId(match);
  useEffect(() => {
    setLiveOverrideTurn(false);
  }, [activeTurnPlayerId, match?.turnIndex, match?.players.length, liveRoomCode]);

  const liveTurnGate = useMemo<{ locked: boolean; ownerLabel?: string }>(() => {
    if (!liveRoom || !match || match._finished) return { locked: false };
    if (liveOverrideTurn) return { locked: false };

    const activePid = getMatchActiveTurnPlayerId(match);
    if (!activePid) return { locked: false };

    const mySeats = liveRoom.participants?.[deviceId]?.playerIds ?? [];
    if (mySeats.length > 0 && !mySeats.includes(activePid)) {
      const activePlayerName =
        (match.mode === 'golf'
          ? getGolfActivePlayers(match)[match.turnIndex]?.name
          : match.players[match.turnIndex]?.name) || 'Another player';
      return { locked: true, ownerLabel: activePlayerName };
    }

    if (mySeats.length === 0) {
      const claimingPhone = Object.values(liveRoom.participants || {}).find(
        (part) => part.deviceId !== deviceId && part.playerIds.includes(activePid)
      );
      if (claimingPhone) {
        return { locked: true, ownerLabel: claimingPhone.deviceName };
      }
    }

    return { locked: false };
  }, [liveRoom, match, deviceId, liveOverrideTurn]);

  const commitLocalAndLiveMatch = useCallback(
    (next: MatchState) => {
      liveUndoStackRef.current = [...next.undoStack];
      setMatch(next);
      const liveEv = consumeFeedbackAsEvent('dart');
      const room = liveRoomRef.current;
      if (room && liveRoomCodeRef.current) {
        const nextVersion = Math.max(liveVersionRef.current + 1, room.version + 1);
        liveVersionRef.current = nextVersion;
        if (liveEv) {
          lastReplayedLiveEventIdRef.current = liveEv.id;
        }
        void pushLiveMatchUpdate({
          roomCode: room.roomCode,
          version: nextVersion,
          match: next,
          status: 'active',
          updatedBy: deviceIdRef.current,
          updatedByName: getSavedDeviceName(),
          event: liveEv,
          winnerSummary: null,
        }).catch((err) => {
          console.warn('Live match sync push failed:', err);
        });
      }
    },
    [consumeFeedbackAsEvent]
  );

  // Live Multi-Phone Modal Actions
  const handleHostCurrentMatch = useCallback(async () => {
    const curr = matchRef.current;
    if (!curr || curr._finished) {
      showToast('Start a match first to host live', true);
      return;
    }
    const defaultClaim =
      settingsRef.current.defaultPlayerId &&
      curr.players.some((p) => p.id === settingsRef.current.defaultPlayerId && !p.isCpu)
        ? [settingsRef.current.defaultPlayerId]
        : [];
    const created = await createLiveMatchRoom({
      match: curr,
      deviceId: deviceIdRef.current,
      deviceName: getSavedDeviceName(),
      claimedPlayerIds: defaultClaim,
    });
    liveVersionRef.current = created.version;
    liveUndoStackRef.current = [...curr.undoStack];
    setLiveRoom(created);
    setLiveRoomCode(created.roomCode);
    showToast(`Live room ${created.roomCode} ready!`);
  }, [showToast]);

  const handleJoinLiveRoomByCode = useCallback(
    async (rawCode: string): Promise<{ ok: boolean; error?: string }> => {
      const code = normalizeRoomCode(rawCode);
      if (code.length < 4) {
        return { ok: false, error: 'Enter a 6-character room code.' };
      }
      try {
        const room = await fetchLiveMatchRoom(code);
        if (!room) {
          return { ok: false, error: `No live room found for code ${code}.` };
        }
        const defaultClaim =
          settingsRef.current.defaultPlayerId &&
          room.matchState?.players?.some(
            (p) => p.id === settingsRef.current.defaultPlayerId && !p.isCpu
          )
            ? [settingsRef.current.defaultPlayerId]
            : [];
        const updatedParticipants = await joinOrClaimLiveRoomSeats({
          roomCode: room.roomCode,
          currentParticipants: room.participants || {},
          deviceId: deviceIdRef.current,
          deviceName: getSavedDeviceName(),
          playerIds: defaultClaim,
        });
        liveVersionRef.current = room.version;
        liveUndoStackRef.current = [];
        lastReplayedLiveEventIdRef.current = room.lastEvent?.id ?? 0;
        setVictory(null);
        setTvRecentWinner(null);
        setLiveRoom({ ...room, participants: updatedParticipants });
        setLiveRoomCode(room.roomCode);
        showToast(`Joined live match · ${room.roomCode}`);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not connect to live room. Check internet.' };
      }
    },
    [showToast]
  );

  const handleUpdateMyLiveSeats = useCallback(
    async (playerIds: string[]) => {
      const room = liveRoomRef.current;
      if (!room) return;
      try {
        const updatedParticipants = await joinOrClaimLiveRoomSeats({
          roomCode: room.roomCode,
          currentParticipants: room.participants || {},
          deviceId: deviceIdRef.current,
          deviceName: getSavedDeviceName(),
          playerIds,
        });
        setLiveRoom((prev) => (prev ? { ...prev, participants: updatedParticipants } : prev));
        setLiveOverrideTurn(false);
        showToast(
          playerIds.length === 0
            ? 'This phone can score all players'
            : `Claimed ${playerIds.length} player${playerIds.length === 1 ? '' : 's'} on this phone`
        );
      } catch {
        showToast('Could not update player seat claim', true);
      }
    },
    [showToast]
  );

  const handleLeaveLiveRoom = useCallback(() => {
    const room = liveRoomRef.current;
    const wasHost = Boolean(room && room.hostDeviceId === deviceIdRef.current);
    setLiveRoomCode('');
    setLiveRoom(null);
    setLiveOverrideTurn(false);
    if (room && !wasHost) {
      setMatch(null);
      setVictory(null);
      showToast('Left live match');
    } else if (room) {
      showToast('Stopped live sync — continuing locally');
    }
  }, [showToast]);

  // Match Actions
  const startMatch = useCallback(
    (overridePlayerIds?: string[], overrideSetupPatch?: Partial<MatchSetup>) => {
      if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
      VoiceCaller.clear();
      SoundFX.stopVictorySong();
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
      liveUndoStackRef.current = [];
      setLiveRoomCode('');
      setLiveRoom(null);
      setLiveOverrideTurn(false);
      setTvRecentWinner(null);
      setVictory(null);
      setMatch(created);

      if (hostLiveOnStart && !overridePlayerIds && !overrideSetupPatch) {
        const defaultClaim =
          settingsRef.current.defaultPlayerId &&
          created.players.some((p) => p.id === settingsRef.current.defaultPlayerId && !p.isCpu)
            ? [settingsRef.current.defaultPlayerId]
            : [];
        void createLiveMatchRoom({
          match: created,
          deviceId: deviceIdRef.current,
          deviceName: getSavedDeviceName(),
          claimedPlayerIds: defaultClaim,
        })
          .then((room) => {
            liveVersionRef.current = room.version;
            setLiveRoom(room);
            setLiveRoomCode(room.roomCode);
            showToast(`Live room ${room.roomCode} started`);
          })
          .catch(() => {
            showToast('Match started locally (live room offline)', true);
          });
      }
    },
    [setup, hostLiveOnStart, showToast]
  );

  const handleRematch = useCallback(
    (overridePlayerIds?: string[]) => {
      if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
      VoiceCaller.clear();
      SoundFX.stopVictorySong();
      const created = createMatchState(setup, playersRef.current, overridePlayerIds);
      if ('error' in created) {
        showToast(created.error, true);
        return;
      }
      lastMatchOrderRef.current = overridePlayerIds
        ? [...overridePlayerIds]
        : [...setup.selectedPlayerIds];
      lastFinishRollbackRef.current = null;
      liveUndoStackRef.current = [];
      setTvRecentWinner(null);
      setVictory(null);

      const room = liveRoomRef.current;
      if (room && room.hostDeviceId === deviceIdRef.current) {
        const nextVersion = Math.max(2, liveVersionRef.current + 1, room.version + 1);
        liveVersionRef.current = nextVersion;
        const evId = Date.now() + Math.floor(Math.random() * 10000);
        lastReplayedLiveEventIdRef.current = evId;
        setMatch(created);
        void rematchLiveMatchRoom({
          roomCode: room.roomCode,
          nextVersion,
          match: created,
          hostDeviceId: deviceIdRef.current,
          hostDeviceName: getSavedDeviceName(),
          event: { id: evId, kind: 'rematch' },
        }).catch(() => {
          showToast('Rematch started locally; live sync failed', true);
        });
      } else {
        setLiveRoomCode('');
        setLiveRoom(null);
        setLiveOverrideTurn(false);
        setMatch(created);
      }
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
    liveUndoStackRef.current = [...restored.undoStack];
    setMatch(restored);

    const room = liveRoomRef.current;
    if (room && liveRoomCodeRef.current) {
      const nextVersion = Math.max(liveVersionRef.current + 1, room.version + 1);
      liveVersionRef.current = nextVersion;
      const evId = Date.now() + Math.floor(Math.random() * 10000);
      lastReplayedLiveEventIdRef.current = evId;
      void pushLiveMatchUpdate({
        roomCode: room.roomCode,
        version: nextVersion,
        match: restored,
        status: 'active',
        updatedBy: deviceIdRef.current,
        updatedByName: getSavedDeviceName(),
        event: { id: evId, kind: 'undo' },
        winnerSummary: null,
      }).catch(() => {});
    }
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
        const deleteAfterUpload = () => {
          deleteClubMatch(clubId, entryId).catch(() => {
            showToast('Could not remove match from club sync', true);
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
    liveUndoStackRef.current = [...restored.undoStack];
    setMatch(restored);

    const room = liveRoomRef.current;
    if (room && room.hostDeviceId === deviceIdRef.current) {
      const nextVersion = Math.max(2, liveVersionRef.current + 1, room.version + 1);
      liveVersionRef.current = nextVersion;
      const evId = Date.now() + Math.floor(Math.random() * 10000);
      lastReplayedLiveEventIdRef.current = evId;
      void rematchLiveMatchRoom({
        roomCode: room.roomCode,
        nextVersion,
        match: restored,
        hostDeviceId: deviceIdRef.current,
        hostDeviceName: getSavedDeviceName(),
        event: { id: evId, kind: 'undo' },
      }).catch(() => {});
    }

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
          emitScoreVoice(turnTotal);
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
            ? `Camden Classic ${camdenYr} · Cleared 251 (${p.camdenSingleOutDart || 'Single'}) then hit ${winLabel} in ${p.camdenBullDarts || 1} dart${(p.camdenBullDarts || 1) === 1 ? '' : 's'}!`
            : `Camden Classic ${camdenYr} · 501 Double Out ${turnTotal} (${winLabel}) · 3-Dart Avg ${avg}`
          : `Checkout ${turnTotal} (${winLabel}) · 3-Dart Avg ${avg}${formatTag}`;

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
        commitLocalAndLiveMatch(next);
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
          commitLocalAndLiveMatch(next);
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
        commitLocalAndLiveMatch(next);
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
          commitLocalAndLiveMatch(next);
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
            commitLocalAndLiveMatch(next);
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
          commitLocalAndLiveMatch(next);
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
      commitLocalAndLiveMatch(next);
    },
    [
      beginFeedbackCycle,
      commitLocalAndLiveMatch,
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
        if (turnPts > 0) {
          emitScoreVoice(turnPts);
        } else {
          emitCalloutVoice('No score!', 'normal', 'no_score');
        }
        next.currentDarts = [];
        next.turnPoints = 0;
        next.turnIndex = (next.turnIndex + 1) % next.players.length;
      }
      commitLocalAndLiveMatch(next);
    },
    [
      beginFeedbackCycle,
      commitLocalAndLiveMatch,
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
        commitLocalAndLiveMatch(next);
        return;
      }

      if (next.playoffMode === 'regulation') {
        if (next.currentHole < 18) {
          next.currentHole += 1;
          next.turnIndex = 0;
          commitLocalAndLiveMatch(next);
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
          commitLocalAndLiveMatch(next);
          return;
        }
      } else if (next.playoffMode === '19_20') {
        if (next.currentHole < 20) {
          next.currentHole += 1;
          next.turnIndex = 0;
          commitLocalAndLiveMatch(next);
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
          commitLocalAndLiveMatch(next);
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
          commitLocalAndLiveMatch(next);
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
    [commitLocalAndLiveMatch, emitCalloutVoice, finishMatchAndSave, showToast, triggerBurst]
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
        commitLocalAndLiveMatch(next);
      }
    },
    [applyGolfResult, beginFeedbackCycle, commitLocalAndLiveMatch, emitCalloutVoice, emitSfx]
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
            startLives: next.startLives,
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
      commitLocalAndLiveMatch(next);
    },
    [
      beginFeedbackCycle,
      commitLocalAndLiveMatch,
      emitCalloutVoice,
      emitCheer,
      emitImpact,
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

      if (next.mode === 'clock') {
        const wanted = p.clockStep <= 20 ? p.clockStep : 25;
        const isBullStage = p.clockStep >= 21 || num === 25;
        if (num === wanted || (isBullStage && num === 25)) {
          if (num === 25 && next.clockBullDoubleOnly && mult < 2) {
            showToast('Need a Double Bull to finish!', true);
          } else {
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
              next.turnPoints = 0;
              finishExtraMatch(next, p);
              return;
            }
          }
        }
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
                  commitLocalAndLiveMatch(next);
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

      if (next.currentDarts.length === 3) {
        if (next.mode === 'clock') {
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
          } else if (extraTurnPoints > 0) {
            emitScoreVoice(extraTurnPoints);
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
            emitScoreVoice(extraTurnPoints);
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
          } else if (extraTurnPoints > 0) {
            emitScoreVoice(extraTurnPoints);
          } else {
            emitCalloutVoice('No score!', 'normal', 'no_score');
          }
        }
        if (next.mode === 'scram') {
          if (extraTurnPoints > 0) {
            emitScoreVoice(extraTurnPoints);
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

      commitLocalAndLiveMatch(next);
    },
    [
      beginFeedbackCycle,
      commitLocalAndLiveMatch,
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
    if (liveRoom && liveRoom.hostDeviceId !== deviceId) return;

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
    liveRoom,
    deviceId,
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
    const isGuestLeave = Boolean(liveRoom && liveRoom.hostDeviceId !== deviceId);
    if (!isGuestLeave) {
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
    }
    setLiveRoomCode('');
    setLiveRoom(null);
    persistActiveMatch(null);
    setMatch(null);
    setConfirmQuitOpen(false);
    showToast(isGuestLeave ? 'Left live match' : 'Game saved. Resume anytime from Play.');
  }, [match, savedGames, liveRoom, deviceId, showToast]);

  const handleAbandonMatch = useCallback(() => {
    if (cpuTimerRef.current) clearTimeout(cpuTimerRef.current);
    VoiceCaller.clear();
    if (match) {
      const nextSaved = savedGames.filter((g) => g.id !== match._saveId);
      setSavedGames(nextSaved);
      persistSavedGames(nextSaved);
    }
    setLiveRoomCode('');
    setLiveRoom(null);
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
    const targetId = confirmDeletePlayer.id;
    if (isClubMode && activeClubId) {
      deleteClubPlayer(activeClubId, targetId)
        .then(() => {
          setSetup((prev) => ({
            ...prev,
            selectedPlayerIds: prev.selectedPlayerIds.filter((id) => id !== targetId),
          }));
          showToast('Player removed from club');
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
    setSetup((prev) => ({
      ...prev,
      selectedPlayerIds: prev.selectedPlayerIds.filter((id) => id !== targetId),
    }));
    setConfirmDeletePlayer(null);
    showToast('Player removed');
  }, [confirmDeletePlayer, isClubMode, activeClubId, players, showToast]);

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
      if (isClubMode && activeClubId) {
        deleteClubMatch(activeClubId, item.id)
          .then(() => showToast('Match removed from club'))
          .catch(() => showToast('Could not remove match from club', true));
        return;
      }
      const next = history.filter((h) => h.id !== item.id);
      setHistory(next);
      persistHistory(next);
      showToast('Match removed');
    },
    [isClubMode, activeClubId, history, showToast]
  );

  const handleSavePastCamden = useCallback(
    (item: MatchHistoryItem) => {
      const clubModeNow = isClubModeRef.current && Boolean(activeClubIdRef.current);
      const nextHistory = [item, ...historyRef.current].slice(0, 300);
      if (clubModeNow && activeClubIdRef.current) {
        uploadClubMatch(activeClubIdRef.current, deviceIdRef.current, item)
          .then(() => showToast(`Saved ${item.title} to Championship Hall`))
          .catch((err) => {
            console.error('Club Camden match sync failed:', err);
            setHistory(nextHistory);
            persistHistory(nextHistory);
            showToast('Saved locally; club sync failed', true);
          });
      } else {
        setHistory(nextHistory);
        persistHistory(nextHistory);
        showToast(`Saved ${item.title} to Championship Hall`);
      }
    },
    [showToast]
  );

  const handleUpdateMatch = useCallback(
    (original: MatchHistoryItem, updated: MatchHistoryItem) => {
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

      const oldParticipants = new Set(original.participantIds || []);
      const newParticipants = new Set(updated.participantIds || []);
      const winnerChanged = original.winnerId !== updated.winnerId;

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
    [isClubMode, activeClubId, history, players, showToast]
  );

  const handleOpenChampionshipHall = useCallback(() => {
    setStatsOpenHallToken((t) => t + 1);
    setActiveTab('stats');
  }, []);

  const handleOverrideLiveTurn = useCallback(() => {
    SoundFX.tap();
    setLiveOverrideTurn(true);
  }, []);

  const handleOpenMatchStats = useCallback((focusId?: string) => {
    SoundFX.tap();
    setMatchStatsFocusId(focusId ?? null);
    setMatchStatsOpen(true);
  }, []);

  const canEditHistoryMatch = useCallback(
    (_item: MatchHistoryItem) => true,
    []
  );

  const canDeleteHistoryMatch = useCallback(
    (_item: MatchHistoryItem) => true,
    []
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
        setActiveClubId(res.clubId);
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
      setActiveClubId('');
      showToast('Switched to local device stats');
    } catch {
      showToast('Could not switch club', true);
    } finally {
      setClubBusy(false);
    }
  }, [deviceId, activeClubId, clubMembers, showToast]);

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
    ? activePractice.config.kind === 'checkout'
      ? 'Checkout Practice'
      : activePractice.config.kind === 'doubles_clock'
        ? 'Doubles Clock'
        : 'Scoring Drill'
    : '';

  const isLowPower = Boolean(settings.lowPowerMode);

  return (
    <MotionConfig reducedMotion={isLowPower ? 'always' : 'user'}>
      <AnimatePresence>
        {showSplash && !isLowPower && <LaunchSplash onComplete={() => setShowSplash(false)} />}
      </AnimatePresence>
      {/* Full-viewport center-screen celebration bursts (mounted outside transformed shell) */}
      <CelebrationOverlay burst={burst} lowPower={isLowPower} />
      <div className="h-[100dvh] overflow-hidden android-backdrop text-zinc-100 flex justify-center">
        {/* Centered Android APK Phone Shell */}
        <motion.div
          initial={false}
          animate={
            showSplash && !isLowPower
              ? { opacity: 0.18, scale: 0.955, y: 16 }
              : { opacity: 1, scale: 1, y: 0 }
          }
          transition={isLowPower ? { duration: 0 } : { duration: 0.62, ease: [0.22, 1, 0.36, 1] }}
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
                </div>

                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => {
                      SoundFX.tap();
                      setLiveModalOpen(true);
                    }}
                    aria-label="Live multi-phone room"
                    className={`h-8 rounded-xl flex items-center justify-center border transition-colors ${
                      liveRoom
                        ? 'px-2 gap-1 bg-emerald-950/65 border-emerald-500/50 text-emerald-300'
                        : 'w-8 surface-key border-transparent text-zinc-200'
                    }`}
                  >
                    <Wifi className="w-3.5 h-3.5 shrink-0" />
                    {liveRoom && (
                      <span className="font-mono-stat text-[10px] font-black tracking-wider">
                        {liveRoom.roomCode}
                      </span>
                    )}
                  </motion.button>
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

          {/* Animated Toast Banner */}
          <AnimatePresence>
            {toast && (
              <motion.div
                key={toast.msg}
                initial={{ opacity: 0, y: -14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.96 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className={`fixed left-1/2 -translate-x-1/2 z-50 pointer-events-none w-[92%] max-w-[440px] ${
                  match || activePractice
                    ? 'top-[calc(var(--app-safe-top)+64px)]'
                    : 'top-[calc(var(--app-safe-top)+12px)]'
                }`}
              >
                <div
                  className={`px-4 py-2.5 rounded-xl shadow-2xl border text-xs font-bold text-center ${
                    toast.isError
                      ? 'bg-rose-950/95 border-rose-500/70 text-rose-100'
                      : 'bg-[#17171c]/95 accent-border text-white'
                  }`}
                >
                  {toast.msg}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Viewport */}
          <main
            className={`flex-1 min-h-0 w-full px-3 sm:px-3.5 flex flex-col ${
              match
                ? 'pt-1.5 pb-[calc(max(var(--app-safe-bottom),6px)+6px)] overflow-hidden'
                : activePractice
                  ? 'pt-3 pb-[calc(max(var(--app-safe-bottom),10px)+16px)] overflow-y-auto overscroll-y-contain'
                  : 'safe-top-gap pb-4 overflow-y-auto overscroll-y-contain'
            }`}
          >
            <AnimatePresence mode="wait">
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
                    liveLocked={liveTurnGate.locked}
                    liveTurnOwnerLabel={liveTurnGate.ownerLabel}
                    onOverrideLiveTurn={handleOverrideLiveTurn}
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
                    onCompleteSession={(record, bestPatch) => {
                      livePracticeDraftRef.current = null;
                      setHasLivePracticeProgress(false);
                      setPracticeSwitchOpen(false);
                      persistActivePracticeDraft(null);
                      const prevStore = practiceStoreRef.current;
                      const clubId =
                        isClubModeRef.current && activeClubIdRef.current
                          ? activeClubIdRef.current
                          : null;
                      const rollbackRecord: NonNullable<typeof lastPracticeRollbackRef.current> = {
                        sessionId: record.id,
                        prevStore,
                        clubId,
                        uploadPromise: null,
                        cancelled: false,
                      };
                      if (clubId) {
                        setPracticeStore((prev) =>
                          deleteSavedPracticeFromStore(prev, activePractice.saveId)
                        );
                        rollbackRecord.uploadPromise = uploadClubPracticeSession(
                          clubId,
                          deviceIdRef.current,
                          record
                        ).catch(() => {
                          if (rollbackRecord.cancelled) return;
                          showToast('Could not sync practice to club — saved locally', true);
                          setPracticeStore((prev) =>
                            recordPracticeSession(prev, record, bestPatch, activePractice.saveId)
                          );
                        });
                      } else {
                        setPracticeStore((prev) =>
                          recordPracticeSession(prev, record, bestPatch, activePractice.saveId)
                        );
                      }
                      lastPracticeRollbackRef.current = rollbackRecord;
                    }}
                    onUndoLastComplete={(sessionId) => {
                      const rollback = lastPracticeRollbackRef.current;
                      lastPracticeRollbackRef.current = null;
                      if (!rollback || rollback.sessionId !== sessionId) return;
                      rollback.cancelled = true;
                      if (rollback.clubId) {
                        const clubId = rollback.clubId;
                        const removeRemote = () => {
                          deleteClubPracticeSession(clubId, sessionId).catch(() => {
                            showToast('Could not remove practice from club sync', true);
                          });
                        };
                        if (rollback.uploadPromise) {
                          rollback.uploadPromise.finally(removeRemote);
                        } else {
                          removeRemote();
                        }
                        setPracticeStore((prev) =>
                          deletePracticeSessionFromStore(prev, sessionId)
                        );
                      } else {
                        setPracticeStore(rollback.prevStore);
                      }
                      showToast('Last dart undone — back in drill');
                    }}
                    onStateChange={handlePracticeStateChange}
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
                  initial={{ opacity: 0, x: tabDir * 18, scale: 0.992 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: tabDir * -14, scale: 0.992 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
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
                      hostLiveEnabled={hostLiveOnStart}
                      onToggleHostLive={() => {
                        SoundFX.tap();
                        setHostLiveOnStart((prev) => !prev);
                      }}
                      onOpenLiveModal={() => {
                        SoundFX.tap();
                        setLiveModalOpen(true);
                      }}
                      onOpenWatchTv={() => {
                        SoundFX.tap();
                        setTvWatchRoomCode(
                          isClubMode && activeClubId ? getClubTvRoomCode(activeClubId) : ''
                        );
                        setTvOverlayOpen(true);
                      }}
                      activeClubName={isClubMode ? activeClub?.name : null}
                      liveRoomCode={liveRoom?.roomCode || null}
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
                        SoundFX.tap();
                        setActiveTab(item.id);
                      }
                    }}
                    className={`relative flex flex-col items-center justify-center py-2.5 min-h-[56px] transition-colors ${
                      active ? 'accent-text' : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="nav-active-bar"
                        transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                        className="absolute top-0 inset-x-4 h-[2.5px] rounded-b-full accent-bg"
                      />
                    )}
                    <motion.span
                      animate={{ y: active ? -1.5 : 0, scale: active ? 1.08 : 1 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 28 }}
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
          SoundFX.stopVictorySong();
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
                  {liveRoom && liveRoom.hostDeviceId === deviceId
                    ? 'Rematch (Syncs All Phones)'
                    : setup.rematchAlternateStarter !== false &&
                        (victory.playerOrderIds?.length ?? setup.selectedPlayerIds.length) > 1
                      ? 'Rematch (Alternate Starter)'
                      : 'Play Rematch'}
                </motion.button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  disabled={
                    !match ||
                    match.undoStack.length === 0 ||
                    Boolean(liveRoom && liveRoom.hostDeviceId !== deviceId)
                  }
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
                    SoundFX.stopVictorySong();
                    lastFinishRollbackRef.current = null;
                    setVictory(null);
                    setLiveRoomCode('');
                    setLiveRoom(null);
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
        subtitle="Their profile and career stats will be removed from this device."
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
        subtitle="Career stats stay intact, but saved match logs will be cleared."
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
              setHistory([]);
              persistHistory([]);
              setConfirmClearHistory(false);
              showToast('Match history cleared');
            }}
            className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm min-h-[44px]"
          >
            Clear Log
          </button>
        </div>
      </Modal>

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

        {/* Live Multi-Phone Match Modal */}
        {liveModalOpen && (
          <LiveMatchModal
            open={liveModalOpen}
            onClose={() => setLiveModalOpen(false)}
            liveRoom={liveRoom}
            deviceId={deviceId}
            hasActiveMatch={Boolean(match && !match._finished)}
            onHostCurrentMatch={handleHostCurrentMatch}
            onJoinRoomByCode={handleJoinLiveRoomByCode}
            onUpdateMySeats={handleUpdateMyLiveSeats}
            onLeaveLiveRoom={handleLeaveLiveRoom}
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
            members={clubMembers}
            syncedPlayerCount={clubPlayerDocs.length}
            syncedMatchCount={clubMatches.length}
            syncedPracticeCount={clubPracticeSessions.length}
            localExtraPlayersCount={localExtraCounts.players}
            localExtraMatchesCount={localExtraCounts.matches}
            localExtraPracticeCount={localExtraCounts.practice}
            initialJoinCode={pendingClubCode}
            busy={clubBusy}
            onCreateClub={handleCreateClub}
            onJoinClub={handleJoinClub}
            onPushLocal={handlePushLocalToClub}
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
