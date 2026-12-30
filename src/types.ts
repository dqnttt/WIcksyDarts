export type GameMode =
  | 'x01'
  | 'cricket'
  | 'golf'
  | 'killer'
  | 'clock'
  | 'shanghai'
  | 'bobs27'
  | 'bermuda'
  | 'scram';

export type HeatmapMode = Exclude<GameMode, 'golf'>;

export type HeatmapFilterMode = 'all' | HeatmapMode;

export type TabId = 'play' | 'players' | 'stats' | 'history' | 'settings';

export type ThemeId =
  | 'emerald'
  | 'lime'
  | 'teal'
  | 'cyan'
  | 'sky'
  | 'cobalt'
  | 'indigo'
  | 'violet'
  | 'fuchsia'
  | 'rose'
  | 'crimson'
  | 'coral'
  | 'amber'
  | 'gold'
  | 'copper'
  | 'slate'
  | 'grad_sunset'
  | 'grad_aurora'
  | 'grad_electric'
  | 'grad_synth'
  | 'grad_inferno'
  | 'grad_mint'
  | 'grad_royal'
  | 'grad_twilight';

export type CpuDifficultyId = 'easy' | 'medium' | 'club' | 'hard' | 'pro';

export type SoundPack = 'synth' | 'custom';

export type ScoringInputMode = 'keypad';

export type PreferredDouble =
  | 'any'
  | 'D1'
  | 'D2'
  | 'D3'
  | 'D4'
  | 'D5'
  | 'D6'
  | 'D7'
  | 'D8'
  | 'D9'
  | 'D10'
  | 'D11'
  | 'D12'
  | 'D13'
  | 'D14'
  | 'D15'
  | 'D16'
  | 'D17'
  | 'D18'
  | 'D19'
  | 'D20'
  | 'BULL';

export interface HitMap {
  totalDarts: number;
  hitsByKey: Record<string, number>;
}

export interface X01Bucket {
  games: number;
  wins: number;
  darts: number;
  points: number;
  first9Darts: number;
  first9Points: number;
  highTurn: number;
  bestCheckout: number;
  checkoutAttempts: number;
  checkoutHits: number;
  c180: number;
  c140: number;
  c100: number;
  c60: number;
  busts: number;
  bestLeg: number | null;
}

export interface CricketStats {
  games: number;
  wins: number;
  rounds: number;
  darts: number;
  totalMarks: number;
  triples: number;
  doubles: number;
  bulls: number;
  singleBulls: number;
  highPoints: number;
  totalPoints: number;
}

export interface GolfStats {
  rounds: number;
  wins: number;
  totalHoles: number;
  totalStrokes: number;
  bestStrokes: number | null;
  aces: number;
  birdies: number;
  pars: number;
  doubleBogeys: number;
}

export interface KillerStats {
  games: number;
  wins: number;
  kills: number;
  selfHits: number;
  eliminations: number;
}

export interface ExtraModeStats {
  games: number;
  wins: number;
}

export interface PlayerStats {
  heatmap: HitMap;
  heatmapsByMode?: Partial<Record<HeatmapMode, HitMap>>;
  x01: {
    overall: X01Bucket;
    variants: Record<number, X01Bucket>;
  };
  cricket: CricketStats;
  golf: GolfStats;
  killer: KillerStats;
  extraModes: ExtraModeStats;
}

export interface PlayerProfile {
  id: string;
  name: string;
  color: string;
  preferredDouble: PreferredDouble;
  gamesPlayed: number;
  wins: number;
  highScore: number;
  count180s: number;
  bestCheckout: number;
  bestGolf: number | null;
  stats: PlayerStats;
}

export interface AppSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  soundPack: SoundPack;
  voiceEnabled: boolean;
  voiceName: string;
  voiceRate: number;
  voiceVolume: number;
  voicePitch: number;
  theme: ThemeId;
  inputMode: ScoringInputMode;
  preferredDouble: PreferredDouble;
  keepScreenAwake: boolean;
  killerAllowRegainLife: boolean;
  killerSingleKillerOnly: boolean;
  showTournamentBracket?: boolean;
  compactScoring?: boolean;
  victoryMusicEnabled?: boolean;
  victoryMusicVolume?: number;
  lowPowerMode?: boolean;
  defaultPlayerId?: string;
  gradientSpeed?: number;
}

export interface MatchSetup {
  mode: GameMode;
  clockBullDoubleOnly: boolean;
  clockDoubleTripleSkips: boolean;
  clockContinueOnThree?: boolean;
  shanghaiMaxRounds: 7 | 20;
  bermudaVariant?: 'classic' | 'extended';
  x01Score: number;
  doubleOut: boolean;
  doubleIn: boolean;
  legsToWin: number;
  setsToWin: number;
  golfInputMode: 'hole' | 'darts';
  killerLives: number;
  cpuEnabled: boolean;
  cpuDifficulty: CpuDifficultyId;
  selectedPlayerIds: string[];
  x01Handicaps?: Record<string, number>;
  cricketHandicaps?: Record<string, number>;
  killerHandicaps?: Record<string, number>;
  golfHandicaps?: Record<string, number>;
  clockHandicaps?: Record<string, number>;
  shanghaiHandicaps?: Record<string, number>;
  bobs27Handicaps?: Record<string, number>;
  bermudaHandicaps?: Record<string, number>;
  scramHandicaps?: Record<string, number>;
  teamMode?: boolean;
  teamNames?: [string, string];
  teamAssignments?: Record<string, 0 | 1>;
  rematchAlternateStarter?: boolean;
  camdenClassic?: boolean;
  camdenYear?: number;
  camdenBull25Allowed?: boolean;
  camdenTiers?: Record<string, '501' | '251'>;
}

export interface ScoreWormSeriesItem {
  id?: string;
  name: string;
  color: string;
  scoreHistory: number[];
}

export interface HistoryScoreboardRow {
  playerId: string;
  name: string;
  scoreText: string;
}

export interface MatchHistoryItem {
  id: string;
  timestamp: number;
  mode: GameMode;
  variant: string;
  subMode: number | null;
  title: string;
  winnerId: string;
  winnerName: string;
  participantIds: string[];
  scoreboard: HistoryScoreboardRow[];
  perPlayerStats: Record<string, any>;
  playerHeatmaps?: Record<string, HitMap>;
  scoreWormSeries?: ScoreWormSeriesItem[];
  summary: string;
  date: string;
  hasCpu?: boolean;
  hasHandicap?: boolean;
  editedAt?: number;
  editCount?: number;
  editedByUid?: string;
  deletedAt?: number | null;
  deletedByUid?: string | null;
  camdenClassic?: boolean;
  camdenYear?: number;
  camdenBull25Allowed?: boolean;
  isManualEntry?: boolean;
  turnHistory?: TurnLogEntry[];
  legHistory?: X01LegRecord[];
}

export interface TrashedMatchItem {
  item: MatchHistoryItem;
  deletedAt: number;
}

export interface TrashedPlayerItem {
  player: PlayerProfile;
  deletedAt: number;
}

export interface TrashBin {
  matches: TrashedMatchItem[];
  players: TrashedPlayerItem[];
}

export interface SavedGameEntry {
  id: string;
  label: string;
  playersLabel: string;
  savedAt: string;
  matchData: MatchState;
}

export interface TeamMemberState {
  id: string;
  name: string;
  color: string;
  isCpu: boolean;
  cpuDifficulty?: CpuDifficultyId;
  hitMap: HitMap | null;
}

export interface BaseMatchPlayer {
  id: string;
  name: string;
  color: string;
  preferredDouble?: PreferredDouble;
  isCpu: boolean;
  cpuDifficulty?: CpuDifficultyId;
  hitMap: HitMap | null;
  teamId?: 0 | 1;
  teamMembers?: TeamMemberState[];
  activeMemberIdx?: number;
}

export interface X01Dart {
  label: string;
  score: number;
  mult: number;
  base: number;
}

export interface X01MatchPlayer extends BaseMatchPlayer {
  legsWon: number;
  setsWon: number;
  score: number;
  opened: boolean;
  dartsThrown: number;
  legDartsThrown: number;
  totalPointsScored: number;
  first9Darts: number;
  first9Points: number;
  checkoutAttempts: number;
  busts: number;
  c180: number;
  c140: number;
  c100: number;
  c60: number;
  lastTurnScore: number | null;
  bestTurn: number;
  scoreHistory: number[];
  startScore?: number;
  camdenTier?: '501' | '251';
  camdenBullUnlocked?: boolean;
  camdenBullDarts?: number;
  camdenSingleOutDart?: string;
  camdenSingleOutScore?: number;
  camdenFinishDart?: string;
}

export interface CricketMatchPlayer extends BaseMatchPlayer {
  points: number;
  rounds: number;
  darts: number;
  totalMarks: number;
  triples: number;
  doubles: number;
  bulls: number;
  singleBulls: number;
  marks: Record<number, number>;
  startingMarks?: number;
}

export interface GolfMatchPlayer extends BaseMatchPlayer {
  holes: Array<number | null>;
  totalStrokes: number;
  playoffStrokes: number;
  suddenDeathStrokes: number;
  handicap?: number;
}

export interface KillerMatchPlayer extends BaseMatchPlayer {
  targetNum: number;
  lives: number;
  startLives?: number;
  isKiller: boolean;
  kills: number;
  selfHits: number;
  eliminations: number;
}

export interface ExtraMatchPlayer extends BaseMatchPlayer {
  score: number;
  clockStep: number;
  dartsThrown: number;
  scoreHistory: number[];
  eliminated?: boolean;
  targetHits?: number;
  doublesHit?: number;
  triplesHit?: number;
  missRounds?: number;
  halves?: number;
  shanghaiWin?: boolean;
  targetsClosed?: number;
  handicapStart?: number;
}

export interface TurnLogEntry {
  playerId: string;
  playerName: string;
  playerColor: string;
  darts: string[];
  total: number;
  remaining?: number;
  isBust?: boolean;
  isCheckout?: boolean;
  note?: string;
}

export interface X01LegRecord {
  legNumber: number;
  setNumber: number;
  winnerId: string;
  winnerName: string;
  winnerColor: string;
  darts: number;
  checkout: number;
  checkoutLabel: string;
  turns: TurnLogEntry[];
}

export interface X01MatchState {
  mode: 'x01';
  _saveId: string;
  _finished: boolean;
  startScore: number;
  doubleOut: boolean;
  doubleIn: boolean;
  legsToWin: number;
  setsToWin: number;
  currentSet: number;
  currentLeg: number;
  turnIndex: number;
  multiplier: 1 | 2 | 3;
  currentDarts: X01Dart[];
  turnStartScore: number;
  turnStartOpened: boolean;
  undoStack: string[];
  players: X01MatchPlayer[];
  teamMode?: boolean;
  currentLegTurns?: TurnLogEntry[];
  legHistory?: X01LegRecord[];
  camdenClassic?: boolean;
  camdenYear?: number;
  camdenBull25Allowed?: boolean;
}

export interface CricketMatchState {
  mode: 'cricket';
  _saveId: string;
  _finished: boolean;
  targets: number[];
  turnIndex: number;
  multiplier: 1 | 2 | 3;
  currentDarts: string[];
  turnPoints?: number;
  undoStack: string[];
  players: CricketMatchPlayer[];
  teamMode?: boolean;
  turnHistory?: TurnLogEntry[];
}

export interface GolfMatchState {
  mode: 'golf';
  _saveId: string;
  _finished: boolean;
  inputMode: 'hole' | 'darts';
  currentHole: number;
  maxHoles: number;
  playoffMode: 'regulation' | '19_20' | 'sudden_death';
  suddenDeathRound: number;
  contenderIds: string[];
  turnIndex: number;
  currentDarts: Array<'D' | 'T' | 'S' | 'M'>;
  undoStack: string[];
  players: GolfMatchPlayer[];
}

export interface KillerMatchState {
  mode: 'killer';
  _saveId: string;
  _finished: boolean;
  startLives: number;
  turnIndex: number;
  multiplier: 1 | 2 | 3;
  currentDarts: string[];
  undoStack: string[];
  players: KillerMatchPlayer[];
  turnHistory?: TurnLogEntry[];
}

export interface ExtraMatchState {
  mode: 'clock' | 'shanghai' | 'bobs27' | 'bermuda' | 'scram';
  _saveId: string;
  _finished: boolean;
  round: number;
  maxRounds: number;
  turnIndex: number;
  multiplier: 1 | 2 | 3;
  currentDarts: string[];
  turnMults: number[];
  turnPoints?: number;
  undoStack: string[];
  clockBullDoubleOnly: boolean;
  clockDoubleTripleSkips: boolean;
  clockContinueOnThree?: boolean;
  clockBonusTurn?: boolean;
  berTargets: Array<number | 'DOUBLE' | 'TRIPLE'>;
  bermudaVariant?: 'classic' | 'extended';
  scramStopperIdx: number;
  scramHalf: number;
  scramClosed: Record<number, boolean>;
  players: ExtraMatchPlayer[];
  turnHistory?: TurnLogEntry[];
}

export type MatchState =
  | X01MatchState
  | CricketMatchState
  | GolfMatchState
  | KillerMatchState
  | ExtraMatchState;

export interface TournamentPlayer {
  id: string;
  name: string;
  color: string;
}

export interface TournamentSlot {
  id: string;
  p1: TournamentPlayer;
  p2: TournamentPlayer | null;
  winner: TournamentPlayer | null;
  bye: boolean;
}

export interface TournamentState {
  mode: GameMode;
  x01Score: number;
  doubleOut: boolean;
  doubleIn: boolean;
  rounds: TournamentSlot[][];
  currentRoundIdx: number;
  activeMatchId: string | null;
  champion: TournamentPlayer | null;
}

export interface MatchVictoryPayload {
  winner: { id: string; name: string; color: string };
  summaryText: string;
  hasNextTournamentMatch: boolean;
  newBadges?: Array<{ playerName: string; title: string; tier: string }>;
  lastMode?: GameMode;
  playerOrderIds?: string[];
  wasTeamMode?: boolean;
  hasHandicap?: boolean;
}

export interface TvCelebrationPayload {
  id: number;
  headline: string;
  subtitle?: string;
  tone: 'gold' | 'accent' | 'danger';
  soundCue?:
    | 'max180'
    | 'win'
    | 'bust'
    | 'holeInOne'
    | 'birdie'
    | 'par'
    | 'bogey'
    | 'cheer_small'
    | 'cheer_big'
    | 'cheer_max';
  timestamp: number;
}

export interface TvDartEventPayload {
  id: number;
  dartImpact?: 'single' | 'double' | 'triple' | 'outerBull' | 'innerBull' | 'miss';
  cheer?: 'small' | 'big' | 'max';
  sfx?: 'max180' | 'win' | 'bust' | 'holeInOne' | 'birdie' | 'par' | 'bogey';
  voiceText?: string;
  voicePriority?: 'normal' | 'high';
  voiceClipKey?: string | null;
  scoreVal?: number;
  timestamp: number;
}

export interface TvCastPayload {
  updatedAt: number;
  label: string;
  match: MatchState | null;
  recentWinner?: { name: string; color: string; summary: string; mode: string } | null;
  celebration?: TvCelebrationPayload | null;
  dartEvent?: TvDartEventPayload | null;
}
