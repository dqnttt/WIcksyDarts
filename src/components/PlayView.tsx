import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  Crown,
  Play,
  Plus,
  Radio,
  Shuffle,
  SlidersHorizontal,
  Target,
  Trash2,
  Trophy,
  Tv,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import {
  ALL_MODE_META,
  CPU_DIFFICULTIES,
  EXTRA_MODES,
  X01_VARIANTS,
} from '../constants';
import { createCpuPlayerObject } from '../engine';
import { getCpuBadgeForMode } from '../cpu';
import type { ActivePracticeConfig, PracticeStore } from '../practice';
import { PracticeHub } from './PracticeHub';
import type {
  CpuDifficultyId,
  GameMode,
  MatchSetup,
  PlayerProfile,
  SavedGameEntry,
  TournamentState,
} from '../types';

const HERO_IMAGE = './src/assets/images/dartboard_hero_banner_1797871034730.jpg';

interface PlayViewProps {
  setup: MatchSetup;
  players: PlayerProfile[];
  savedGames: SavedGameEntry[];
  tournament: TournamentState | null;
  hubTab: 'match' | 'practice';
  onChangeHubTab: (tab: 'match' | 'practice') => void;
  practiceStore: PracticeStore;
  defaultPlayerId?: string;
  onSetDefaultPlayer?: (playerId: string) => void;
  onStartPractice: (config: ActivePracticeConfig) => void;
  onResumeSavedPractice?: (id: string) => void;
  onDeleteSavedPractice?: (id: string) => void;
  onDeletePracticeSession?: (id: string) => void;
  onReassignPracticeSession?: (sessionId: string, newPlayer: PlayerProfile) => void;
  onOpenPracticeHistory?: () => void;
  onUpdateSetup: (patch: Partial<MatchSetup>) => void;
  onTogglePlayer: (id: string) => void;
  onMovePlayer: (index: number, dir: -1 | 1) => void;
  onRandomizeOrder: () => void;
  onOpenNewPlayer: () => void;
  onStartMatch: () => void;
  onStartTournament: () => void;
  onPlayNextTournamentMatch: () => void;
  onCloseTournament: () => void;
  onResumeSaved: (id: string) => void;
  onDeleteSaved: (id: string) => void;
  onOpenChampionshipHall?: () => void;
  onOpenLogPastCamden?: () => void;
  soundEnabled: boolean;
  showTournamentBracket?: boolean;
  onToggleSound: () => void;
  hostLiveEnabled?: boolean;
  onToggleHostLive?: () => void;
  onOpenLiveModal?: () => void;
  onOpenWatchTv?: () => void;
  activeClubName?: string | null;
  liveRoomCode?: string | null;
}

const PRIMARY_MODES: Array<{ id: GameMode; label: string; desc: string }> = [
  { id: 'x01', label: 'X01', desc: '101–1001 countdown' },
  { id: 'golf', label: 'Darts Golf', desc: '18 holes + playoff' },
];

const DROPDOWN_MODES: Array<{ id: GameMode | 'camden'; label: string }> = [
  { id: 'cricket', label: 'Cricket' },
  { id: 'killer', label: 'Killer' },
  ...EXTRA_MODES.map((m) => ({ id: m.id, label: m.label })),
  { id: 'camden', label: 'The Camden Classic' },
];

export const PlayView: React.FC<PlayViewProps> = ({
  setup,
  players,
  savedGames,
  tournament,
  hubTab,
  onChangeHubTab,
  practiceStore,
  defaultPlayerId,
  onSetDefaultPlayer,
  onStartPractice,
  onResumeSavedPractice,
  onDeleteSavedPractice,
  onDeletePracticeSession,
  onReassignPracticeSession,
  onOpenPracticeHistory,
  onUpdateSetup,
  onTogglePlayer,
  onMovePlayer,
  onRandomizeOrder,
  onOpenNewPlayer,
  onStartMatch,
  onStartTournament,
  onPlayNextTournamentMatch,
  onCloseTournament,
  onResumeSaved,
  onDeleteSaved,
  onOpenChampionshipHall,
  onOpenLogPastCamden,
  soundEnabled,
  showTournamentBracket = true,
  onToggleSound,
  hostLiveEnabled = false,
  onToggleHostLive,
  onOpenLiveModal,
  onOpenWatchTv,
  activeClubName,
  liveRoomCode,
}) => {
  const [handicapsOpen, setHandicapsOpen] = React.useState(false);
  const isCamdenActive = setup.mode === 'x01' && Boolean(setup.camdenClassic);
  const isExtraSelected = isCamdenActive || DROPDOWN_MODES.some((m) => m.id === setup.mode);
  const currentMeta = ALL_MODE_META[setup.mode];
  const throwerCount = setup.selectedPlayerIds.length + (setup.cpuEnabled ? 1 : 0);
  const supportsTeamMode = !isCamdenActive && (setup.mode === 'x01' || setup.mode === 'cricket');
  const isTeamActive = Boolean(supportsTeamMode && setup.teamMode && throwerCount >= 4);
  const supportsHandicaps = !isCamdenActive && !isTeamActive;
  const activeHandicapCount = (() => {
    const isActivePid = (pid: string) =>
      setup.selectedPlayerIds.includes(pid) || (setup.cpuEnabled && pid === 'cpu');
    if (setup.mode === 'x01') {
      return Object.entries(setup.x01Handicaps || {}).filter(
        ([pid, val]) => isActivePid(pid) && val !== setup.x01Score
      ).length;
    }
    if (setup.mode === 'cricket') {
      return Object.entries(setup.cricketHandicaps || {}).filter(
        ([pid, val]) => isActivePid(pid) && val > 0
      ).length;
    }
    if (setup.mode === 'killer') {
      return Object.entries(setup.killerHandicaps || {}).filter(
        ([pid, val]) => isActivePid(pid) && val !== setup.killerLives
      ).length;
    }
    if (setup.mode === 'golf') {
      return Object.entries(setup.golfHandicaps || {}).filter(
        ([pid, val]) => isActivePid(pid) && val !== 0
      ).length;
    }
    if (setup.mode === 'clock') {
      return Object.entries(setup.clockHandicaps || {}).filter(
        ([pid, val]) => isActivePid(pid) && val > 1
      ).length;
    }
    if (setup.mode === 'shanghai') {
      return Object.entries(setup.shanghaiHandicaps || {}).filter(
        ([pid, val]) => isActivePid(pid) && val !== 0
      ).length;
    }
    if (setup.mode === 'bobs27') {
      return Object.entries(setup.bobs27Handicaps || {}).filter(
        ([pid, val]) => isActivePid(pid) && val !== 27
      ).length;
    }
    if (setup.mode === 'bermuda') {
      return Object.entries(setup.bermudaHandicaps || {}).filter(
        ([pid, val]) => isActivePid(pid) && val !== 0
      ).length;
    }
    if (setup.mode === 'scram') {
      return Object.entries(setup.scramHandicaps || {}).filter(
        ([pid, val]) => isActivePid(pid) && val !== 0
      ).length;
    }
    return 0;
  })();
  const throwerEntries = [
    ...setup.selectedPlayerIds
      .map((pid) => players.find((pl) => pl.id === pid))
      .filter((p): p is PlayerProfile => Boolean(p))
      .map((p) => ({ id: p.id, name: p.name, color: p.color, isCpu: false })),
    ...(setup.cpuEnabled
      ? [
          {
            id: 'cpu',
            name: createCpuPlayerObject(setup.cpuDifficulty).name,
            color: '#38bdf8',
            isCpu: true,
          },
        ]
      : []),
  ];
  const nextTournamentMatch =
    tournament && !tournament.champion
      ? tournament.rounds[tournament.currentRoundIdx]?.find(
          (slot) => !slot.winner && slot.p1 && slot.p2
        )
      : null;

  return (
    <div className="space-y-4 pb-2">
      {/* Editorial Broadcast Hero Masthead */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="relative min-h-44 rounded-2xl overflow-hidden border border-white/10"
      >
        <img
          src={HERO_IMAGE}
          alt="Steel-tip darts grouped in treble 20"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0d] via-[#0b0b0d]/55 to-[#0b0b0d]/25" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0b0b0d]/90 via-[#0b0b0d]/45 to-transparent" />

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={onToggleSound}
          aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
          className="absolute top-3 right-3 z-10 w-10 h-10 rounded-lg bg-black/55 border border-white/15 backdrop-blur-md flex items-center justify-center text-zinc-100"
        >
          {soundEnabled ? (
            <Volume2 className="w-4 h-4 accent-text" />
          ) : (
            <VolumeX className="w-4 h-4 text-zinc-400" />
          )}
        </motion.button>

        <div className="relative min-h-44 p-5 pt-14 flex flex-col justify-end">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-zinc-300">
            <span className="accent-text font-bold">
              {isCamdenActive
                ? `Camden Classic ${setup.camdenYear || new Date().getFullYear()}`
                : setup.mode === 'x01'
                  ? `${setup.x01Score} ${setup.doubleOut ? 'Double Out' : 'Straight Out'}`
                  : currentMeta.label}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-stat">
              {throwerCount} {throwerCount === 1 ? 'thrower' : 'throwers'}
            </span>
          </div>
          <h1 className="font-display text-[clamp(38px,12vw,52px)] font-black uppercase tracking-tight text-white leading-[0.88] mt-1">
            Wicksy Darts
          </h1>
          <div className="mt-2 flex items-center gap-2 text-xs text-zinc-400">
            <span>9 game modes</span>
            <span aria-hidden="true">·</span>
            <span>Practice drills &amp; club scoring</span>
          </div>
        </div>
      </motion.div>

      {/* Match Play vs Practice & Drills Switcher */}
      <div className="grid grid-cols-2 gap-1 surface-inset p-1 rounded-xl">
        {(
          [
            { id: 'match', label: 'Match Play', Icon: Play },
            { id: 'practice', label: 'Practice & Drills', Icon: Target },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = hubTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeHubTab(id)}
              className={`relative py-2.5 rounded-lg text-xs font-bold min-h-[42px] inline-flex items-center justify-center gap-1.5 transition-colors ${
                active ? 'text-[var(--accent-contrast)]' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="play-hub-tab"
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                  className="absolute inset-0 rounded-lg accent-btn"
                />
              )}
              <Icon className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10 whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {hubTab === 'practice' ? (
          <motion.div
            key="hub-practice"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            <PracticeHub
              players={players}
              practiceStore={practiceStore}
              defaultPlayerId={defaultPlayerId}
              onSetDefaultPlayer={onSetDefaultPlayer}
              onStartPractice={onStartPractice}
              onResumeSavedPractice={onResumeSavedPractice}
              onDeleteSavedPractice={onDeleteSavedPractice}
              onDeleteSession={onDeletePracticeSession}
              onReassignSession={onReassignPracticeSession}
              onOpenPracticeHistory={onOpenPracticeHistory}
            />
          </motion.div>
        ) : (
          <motion.div
            key="hub-match"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4"
          >
      {/* Active Tournament Bracket */}
      <AnimatePresence>
        {tournament && (
          <motion.section
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="surface-card-active rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none truncate">
                      {tournament.champion
                        ? `Champion: ${tournament.champion.name}`
                        : `Tournament · Round ${tournament.currentRoundIdx + 1}`}
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5 truncate">
                      {tournament.mode === 'x01'
                        ? `${tournament.x01Score} ${tournament.doubleOut ? 'Double Out' : 'Straight Out'}`
                        : ALL_MODE_META[tournament.mode].label}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCloseTournament}
                  aria-label="Close bracket"
                  className="min-w-[36px] min-h-[36px] rounded-lg bg-white/10 text-zinc-300 flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {tournament.rounds.map((round, rIdx) => (
                  <div key={rIdx} className="min-w-[164px] space-y-2 shrink-0">
                    <div className="text-[11px] font-semibold text-zinc-400">
                      {round.length === 1 && rIdx === tournament.rounds.length - 1
                        ? 'Final'
                        : `Round ${rIdx + 1}`}
                    </div>
                    {round.map((slot) => {
                      const isNext = nextTournamentMatch?.id === slot.id;
                      return (
                        <div
                          key={slot.id}
                          className={`rounded-xl border p-2.5 space-y-1.5 ${
                            isNext
                              ? 'bg-amber-950/30 border-amber-400/70'
                              : 'surface-inset'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span
                              className={`font-semibold truncate ${
                                slot.winner?.id === slot.p1.id
                                  ? 'accent-text'
                                  : slot.winner
                                    ? 'text-zinc-500'
                                    : 'text-white'
                              }`}
                            >
                              {slot.p1.name}
                            </span>
                            {slot.winner?.id === slot.p1.id && (
                              <span className="font-mono-stat text-[10px] font-bold accent-text">
                                Win
                              </span>
                            )}
                          </div>
                          <div className="h-px bg-white/10" />
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span
                              className={`font-semibold truncate ${
                                slot.p2
                                  ? slot.winner?.id === slot.p2.id
                                    ? 'accent-text'
                                    : slot.winner
                                      ? 'text-zinc-500'
                                      : 'text-white'
                                  : 'text-zinc-500 italic'
                              }`}
                            >
                              {slot.p2 ? slot.p2.name : 'Bye'}
                            </span>
                            {slot.p2 && slot.winner?.id === slot.p2.id && (
                              <span className="font-mono-stat text-[10px] font-bold accent-text">
                                Win
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              {nextTournamentMatch && (
                <button
                  type="button"
                  onClick={onPlayNextTournamentMatch}
                  className="w-full py-3 rounded-xl bg-amber-400 text-zinc-950 font-bold text-xs min-h-[44px] inline-flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Play {nextTournamentMatch.p1.name} vs {nextTournamentMatch.p2?.name}
                </button>
              )}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Saved Ongoing Games */}
      {savedGames.length > 0 && (
        <section className="surface-card rounded-2xl p-4 space-y-2.5 border-amber-500/35">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-extrabold uppercase tracking-tight text-amber-300 leading-none">
              Saved Matches
            </h2>
            <span className="font-mono-stat text-xs text-zinc-400">{savedGames.length}</span>
          </div>
          <div className="divide-y divide-white/[0.07]">
            {savedGames.map((sg) => (
              <motion.div
                key={sg.id}
                layout
                className="flex items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{sg.label}</div>
                  <div className="text-xs text-zinc-400 truncate mt-0.5">
                    {sg.playersLabel} · {sg.savedAt}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onResumeSaved(sg.id)}
                    className="px-3.5 py-2 rounded-lg accent-btn font-bold text-xs min-h-[40px]"
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSaved(sg.id)}
                    aria-label={`Delete ${sg.label}`}
                    className="min-w-[40px] min-h-[40px] rounded-lg surface-key text-zinc-400 hover:text-rose-300 flex items-center justify-center active:scale-90 transition-transform"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {/* Saved Ongoing Practice */}
      {(practiceStore.savedPractices?.length ?? 0) > 0 && onResumeSavedPractice && (
        <section className="surface-card rounded-2xl p-4 space-y-2.5 border-amber-500/35">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-extrabold uppercase tracking-tight text-amber-300 leading-none">
              Saved Practice
            </h2>
            <span className="font-mono-stat text-xs text-zinc-400">
              {practiceStore.savedPractices!.length}
            </span>
          </div>
          <div className="divide-y divide-white/[0.07]">
            {practiceStore.savedPractices!.map((sp) => (
              <motion.div
                key={sp.id}
                layout
                className="flex items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{sp.label}</div>
                  <div className="text-xs text-zinc-400 truncate mt-0.5">
                    {sp.playerName} · {sp.progressLabel} · {sp.savedAt}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onResumeSavedPractice(sp.id)}
                    className="px-3.5 py-2 rounded-lg accent-btn font-bold text-xs min-h-[40px]"
                  >
                    Resume
                  </button>
                  {onDeleteSavedPractice && (
                    <button
                      type="button"
                      onClick={() => onDeleteSavedPractice(sp.id)}
                      aria-label={`Delete ${sp.label}`}
                      className="min-w-[40px] min-h-[40px] rounded-lg surface-key text-zinc-400 hover:text-rose-300 flex items-center justify-center active:scale-90 transition-transform"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {/* Primary Launch Deck (thumb-friendly prominent action) */}
      <div className="space-y-2">
        <div className={showTournamentBracket ? 'grid grid-cols-3 gap-2' : 'flex'}>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onStartMatch}
            className={`${showTournamentBracket ? 'col-span-2' : 'w-full'} px-2.5 py-3.5 rounded-xl accent-btn font-display text-[clamp(21px,6.4vw,28px)] font-black uppercase tracking-tight leading-none min-h-[56px] min-w-0 inline-flex items-center justify-center gap-2 whitespace-nowrap`}
          >
            <Play className="w-5 h-5 fill-current shrink-0" />
            Start Match
          </motion.button>
          {showTournamentBracket && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={onStartTournament}
              className="px-2 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-display text-[clamp(17px,5vw,22px)] font-black uppercase tracking-tight leading-none min-h-[56px] min-w-0 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Trophy className="w-4 h-4 shrink-0" />
              Bracket
            </motion.button>
          )}
        </div>

        {(onOpenLiveModal || onOpenWatchTv || onToggleHostLive) && (
          <div className="space-y-1.5">
            {onToggleHostLive && (
              <button
                type="button"
                onClick={onToggleHostLive}
                className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs transition-colors min-h-[40px] ${
                  hostLiveEnabled
                    ? 'accent-soft border-current/45 text-white'
                    : 'surface-inset text-zinc-300'
                }`}
              >
                <span className="inline-flex items-center gap-2 font-bold min-w-0">
                  <Radio className={`w-3.5 h-3.5 shrink-0 ${hostLiveEnabled ? 'accent-text' : 'text-zinc-400'}`} />
                  <span className="truncate">Host Multi-Phone Live Room on Start</span>
                </span>
                <span
                  className={`font-mono-stat text-[11px] font-black uppercase shrink-0 ${
                    hostLiveEnabled ? 'accent-text' : 'text-zinc-500'
                  }`}
                >
                  {hostLiveEnabled ? 'On' : 'Off'}
                </span>
              </button>
            )}
            {(onOpenLiveModal || onOpenWatchTv) && (
              <div className="grid grid-cols-2 gap-2">
                {onOpenLiveModal && (
                  <button
                    type="button"
                    onClick={onOpenLiveModal}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-bold min-h-[42px] inline-flex items-center justify-center gap-1.5 transition-colors ${
                      liveRoomCode
                        ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-200'
                        : 'surface-card text-zinc-200 hover:text-white'
                    }`}
                  >
                    <Wifi className={`w-3.5 h-3.5 shrink-0 ${liveRoomCode ? 'text-emerald-400' : 'accent-text'}`} />
                    <span className="truncate">
                      {liveRoomCode ? `Live · ${liveRoomCode}` : 'Join Live Match'}
                    </span>
                  </button>
                )}
                {onOpenWatchTv && (
                  <button
                    type="button"
                    onClick={onOpenWatchTv}
                    className="px-3 py-2.5 rounded-xl border surface-card text-xs font-bold text-zinc-200 hover:text-white min-h-[42px] inline-flex items-center justify-center gap-1.5"
                  >
                    <Tv className="w-3.5 h-3.5 accent-text shrink-0" />
                    <span className="truncate">
                      {activeClubName ? 'Watch Club TV' : 'Watch TV Screen'}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Format & Rules Console */}
      <section className="surface-card rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none">
            Format
          </h2>
          <span className="text-xs text-zinc-400">
            {isCamdenActive ? 'Yearly Tournament' : currentMeta.label}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {PRIMARY_MODES.map((m) => {
            const active = setup.mode === m.id && !isCamdenActive;
            return (
              <motion.button
                key={m.id}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => onUpdateSetup({ mode: m.id, camdenClassic: false })}
                className={`p-3.5 rounded-xl border text-left min-h-[68px] transition-colors ${
                  active
                    ? 'accent-soft text-white'
                    : 'surface-inset text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <div
                  className={`font-display text-[clamp(22px,6.8vw,28px)] font-black uppercase tracking-tight leading-none ${
                    active ? 'accent-text' : 'text-white'
                  }`}
                >
                  {m.label}
                </div>
                <div className="text-xs opacity-75 mt-1">{m.desc}</div>
              </motion.button>
            );
          })}
        </div>

        <select
          aria-label="More game modes"
          value={isCamdenActive ? 'camden' : isExtraSelected ? setup.mode : ''}
          onChange={(e) => {
            const val = e.target.value;
            if (!val) return;
            if (val === 'camden') {
              onUpdateSetup({
                mode: 'x01',
                camdenClassic: true,
                x01Score: 501,
                doubleOut: true,
                doubleIn: false,
                legsToWin: 1,
                setsToWin: 1,
                teamMode: false,
                camdenYear: setup.camdenYear || new Date().getFullYear(),
              });
            } else {
              onUpdateSetup({ mode: val as GameMode, camdenClassic: false });
            }
          }}
          className={`w-full px-3.5 py-3 rounded-xl bg-[#0d0d10] border text-sm font-semibold min-h-[46px] focus:outline-none ${
            isCamdenActive
              ? 'border-amber-400/75 text-amber-300'
              : isExtraSelected
                ? 'accent-border-solid accent-text'
                : 'border-white/10 text-zinc-300'
          }`}
        >
          <option value="">More games...</option>
          {DROPDOWN_MODES.map((em) => (
            <option key={em.id} value={em.id}>
              {em.label}
            </option>
          ))}
        </select>

        <AnimatePresence mode="wait">
          <motion.p
            key={isCamdenActive ? 'camden' : setup.mode}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="text-xs text-zinc-400 leading-relaxed pt-3 hairline-t"
          >
            {isCamdenActive
              ? 'Standard players start on 501 and finish on a Double Out (no bull required). Lesser-experienced players start on 251, go out on a Single once total, then must hit a Bullseye to win the tournament.'
              : setup.mode === 'bermuda' && setup.bermudaVariant === 'extended'
                ? 'Follow 1–5, any Double, 6–10, any Triple, 11–14, any Double, 15–17, any Triple, 18–20, Bull (25 rounds). Hits add points; missing all 3 darts halves your score (rounded up).'
                : currentMeta.rules}
          </motion.p>
        </AnimatePresence>

        {/* Mode-Specific Controls inline */}
        <AnimatePresence mode="wait">
          {isCamdenActive && (
            <motion.div
              key="rules-camden"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="pt-3 hairline-t space-y-3"
            >
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="camden-setup-year" className="text-[11px] font-medium text-zinc-400">
                    Edition Year
                  </label>
                  <input
                    id="camden-setup-year"
                    type="number"
                    min={1950}
                    max={2100}
                    value={setup.camdenYear || new Date().getFullYear()}
                    onChange={(e) =>
                      onUpdateSetup({
                        camdenYear: Number(e.target.value) || new Date().getFullYear(),
                      })
                    }
                    className="w-full bg-[#0d0d10] border border-amber-400/35 rounded-lg px-3 py-2.5 text-sm font-mono-stat font-bold text-amber-300 min-h-[42px]"
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-zinc-400">251 Bull Finish</div>
                  <div className="grid grid-cols-2 gap-1 surface-inset p-1 rounded-lg min-h-[42px]">
                    {[
                      { val: false, label: 'Bull 50' },
                      { val: true, label: '25 / Bull' },
                    ].map((opt) => (
                      <button
                        key={String(opt.val)}
                        type="button"
                        onClick={() => onUpdateSetup({ camdenBull25Allowed: opt.val })}
                        className={`rounded-md text-[11px] font-bold transition-colors ${
                          Boolean(setup.camdenBull25Allowed) === opt.val
                            ? 'bg-amber-400 text-zinc-950'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Per-player Tier Picker */}
              {throwerEntries.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-zinc-400">
                    Starting Tier (tap to toggle)
                  </div>
                  <div className="divide-y divide-white/[0.07] surface-inset rounded-xl px-3">
                    {throwerEntries.map((t) => {
                      const tier = setup.camdenTiers?.[t.id] === '251' ? '251' : '501';
                      return (
                        <div key={t.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: t.color }}
                            />
                            <span className="text-xs font-bold text-white truncate">{t.name}</span>
                          </div>
                          <div className="flex gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSetup({
                                  camdenTiers: { ...(setup.camdenTiers || {}), [t.id]: '501' },
                                })
                              }
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border min-h-[32px] transition-colors ${
                                tier === '501'
                                  ? 'accent-soft accent-text border-current'
                                  : 'bg-[#0d0d10] border-white/10 text-zinc-400'
                              }`}
                            >
                              501 · DO
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSetup({
                                  camdenTiers: { ...(setup.camdenTiers || {}), [t.id]: '251' },
                                })
                              }
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border min-h-[32px] transition-colors ${
                                tier === '251'
                                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                                  : 'bg-[#0d0d10] border-white/10 text-zinc-400'
                              }`}
                            >
                              251 · S→BULL
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {(onOpenChampionshipHall || onOpenLogPastCamden) && (
                <div className="grid grid-cols-2 gap-2">
                  {onOpenChampionshipHall && (
                    <button
                      type="button"
                      onClick={onOpenChampionshipHall}
                      className="py-2.5 px-3 rounded-xl bg-amber-950/40 border border-amber-400/40 text-amber-300 font-bold text-xs min-h-[40px] inline-flex items-center justify-center gap-1.5"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      Championship Hall
                    </button>
                  )}
                  {onOpenLogPastCamden && (
                    <button
                      type="button"
                      onClick={onOpenLogPastCamden}
                      className="py-2.5 px-3 rounded-xl surface-key text-white font-bold text-xs min-h-[40px] inline-flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5 text-amber-300" />
                      Log Past Game
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          )}

          {setup.mode === 'x01' && !isCamdenActive && (
            <motion.div
              key="rules-x01"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="pt-3 hairline-t space-y-3"
            >
              {(() => {
                const primaryX01 = [301, 501] as const;
                const otherX01 = X01_VARIANTS.filter((v) => v !== 301 && v !== 501);
                const isOtherX01Selected = otherX01.some((v) => v === setup.x01Score);
                return (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      {primaryX01.map((v) => {
                        const active = setup.x01Score === v;
                        return (
                          <motion.button
                            key={v}
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => onUpdateSetup({ x01Score: v })}
                            className={`p-3 rounded-xl border text-left min-h-[60px] transition-colors ${
                              active
                                ? 'accent-soft text-white'
                                : 'surface-inset text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            <div
                              className={`font-display text-[30px] font-black tracking-tight leading-none tabular-nums ${
                                active ? 'accent-text' : 'text-white'
                              }`}
                            >
                              {v}
                            </div>
                            <div className="text-[11px] opacity-75 mt-1">
                              {v === 501 ? 'Standard match' : 'Quick game'}
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>

                    <select
                      aria-label="Other X01 starting scores"
                      value={isOtherX01Selected ? String(setup.x01Score) : ''}
                      onChange={(e) => {
                        if (e.target.value) {
                          onUpdateSetup({ x01Score: Number(e.target.value) as MatchSetup['x01Score'] });
                        }
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-[#0d0d10] border text-sm font-semibold min-h-[44px] focus:outline-none ${
                        isOtherX01Selected
                          ? 'accent-border-solid accent-text'
                          : 'border-white/10 text-zinc-300'
                      }`}
                    >
                      <option value="">Other X01 scores (101, 201, 401, 601–1001)</option>
                      {otherX01.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="legs-select" className="text-[11px] font-medium text-zinc-400">
                    First to legs
                  </label>
                  <select
                    id="legs-select"
                    value={setup.legsToWin}
                    onChange={(e) => onUpdateSetup({ legsToWin: Number(e.target.value) })}
                    className="w-full bg-[#0d0d10] border border-white/10 rounded-lg px-3 py-2.5 text-sm font-bold text-white min-h-[44px]"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Leg' : 'Legs'}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="sets-select" className="text-[11px] font-medium text-zinc-400">
                    First to sets
                  </label>
                  <select
                    id="sets-select"
                    value={setup.setsToWin}
                    onChange={(e) => onUpdateSetup({ setsToWin: Number(e.target.value) })}
                    className="w-full bg-[#0d0d10] border border-white/10 rounded-lg px-3 py-2.5 text-sm font-bold text-white min-h-[44px]"
                  >
                    {[1, 2, 3, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Set' : 'Sets'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSetup({ doubleOut: !setup.doubleOut })}
                  className={`py-2.5 rounded-lg border text-xs font-bold min-h-[42px] transition-colors ${
                    setup.doubleOut
                      ? 'accent-soft accent-text'
                      : 'surface-inset text-zinc-400'
                  }`}
                >
                  Double Out · {setup.doubleOut ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSetup({ doubleIn: !setup.doubleIn })}
                  className={`py-2.5 rounded-lg border text-xs font-bold min-h-[42px] transition-colors ${
                    setup.doubleIn
                      ? 'accent-soft accent-text'
                      : 'surface-inset text-zinc-400'
                  }`}
                >
                  Double In · {setup.doubleIn ? 'On' : 'Off'}
                </button>
              </div>
            </motion.div>
          )}

          {setup.mode === 'killer' && (
            <motion.div
              key="rules-killer"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="pt-3 hairline-t space-y-2"
            >
              <div className="text-xs font-semibold text-zinc-400">Starting lives</div>
              <div className="grid grid-cols-3 gap-2">
                {[3, 5, 7].map((lives) => (
                  <button
                    key={lives}
                    type="button"
                    onClick={() => onUpdateSetup({ killerLives: lives })}
                    className={`py-2.5 rounded-lg border text-sm font-bold min-h-[44px] ${
                      setup.killerLives === lives
                        ? 'accent-btn border-transparent'
                        : 'surface-inset text-zinc-300'
                    }`}
                  >
                    {lives} Lives
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {setup.mode === 'shanghai' && (
            <motion.div
              key="rules-shanghai"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="pt-3 hairline-t space-y-2"
            >
              <div className="text-xs font-semibold text-zinc-400">Round length</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSetup({ shanghaiMaxRounds: 7 })}
                  className={`p-3 rounded-lg border text-left ${
                    setup.shanghaiMaxRounds === 7
                      ? 'accent-soft text-white'
                      : 'surface-inset text-zinc-400'
                  }`}
                >
                  <div className="text-sm font-bold font-mono-stat">1–7</div>
                  <div className="text-[11px] opacity-75">Quick 7 rounds</div>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSetup({ shanghaiMaxRounds: 20 })}
                  className={`p-3 rounded-lg border text-left ${
                    setup.shanghaiMaxRounds === 20
                      ? 'accent-soft text-white'
                      : 'surface-inset text-zinc-400'
                  }`}
                >
                  <div className="text-sm font-bold font-mono-stat">1–20</div>
                  <div className="text-[11px] opacity-75">Full 20 rounds</div>
                </button>
              </div>
            </motion.div>
          )}

          {setup.mode === 'bermuda' && (
            <motion.div
              key="rules-bermuda"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="pt-3 hairline-t space-y-2"
            >
              <div className="text-xs font-semibold text-zinc-400">Target sequence</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSetup({ bermudaVariant: 'classic' })}
                  className={`p-3 rounded-lg border text-left ${
                    setup.bermudaVariant !== 'extended'
                      ? 'accent-soft text-white'
                      : 'surface-inset text-zinc-400'
                  }`}
                >
                  <div className="text-sm font-bold font-mono-stat">12–20 &amp; Bull</div>
                  <div className="text-[11px] opacity-75">Classic · 12 rounds</div>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSetup({ bermudaVariant: 'extended' })}
                  className={`p-3 rounded-lg border text-left ${
                    setup.bermudaVariant === 'extended'
                      ? 'accent-soft text-white'
                      : 'surface-inset text-zinc-400'
                  }`}
                >
                  <div className="text-sm font-bold font-mono-stat">1–20 &amp; Bull</div>
                  <div className="text-[11px] opacity-75">25 rounds · D/T/D/T &amp; Bull</div>
                </button>
              </div>
              {setup.bermudaVariant === 'extended' && (
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  1–5 · <span className="text-emerald-300 font-semibold">Double</span> · 6–10 ·{' '}
                  <span className="text-rose-300 font-semibold">Triple</span> · 11–14 ·{' '}
                  <span className="text-emerald-300 font-semibold">Double</span> · 15–17 ·{' '}
                  <span className="text-rose-300 font-semibold">Triple</span> · 18–20 ·{' '}
                  <span className="text-amber-300 font-semibold">Bull</span>
                </p>
              )}
            </motion.div>
          )}

          {setup.mode === 'clock' && (
            <motion.div
              key="rules-clock"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="pt-3 hairline-t divide-y divide-white/[0.07]"
            >
              <div className="pb-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-white">Double &amp; Triple skips</div>
                  <p className="text-xs text-zinc-400">Skip ahead 2 on doubles &amp; 3 on trebles</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSetup({
                      clockDoubleTripleSkips: !(setup.clockDoubleTripleSkips !== false),
                    })
                  }
                  className={`px-3.5 py-2.5 rounded-lg border text-xs font-bold min-h-[42px] shrink-0 transition-colors ${
                    setup.clockDoubleTripleSkips !== false
                      ? 'accent-soft accent-text'
                      : 'surface-inset text-zinc-400'
                  }`}
                >
                  {setup.clockDoubleTripleSkips !== false ? 'Skips On' : 'No Skips'}
                </button>
              </div>
              <div className="pt-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-white">Bull finish</div>
                  <p className="text-xs text-zinc-400">Require Double Bull to win</p>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSetup({ clockBullDoubleOnly: !setup.clockBullDoubleOnly })}
                  className={`px-3.5 py-2.5 rounded-lg border text-xs font-bold min-h-[42px] shrink-0 transition-colors ${
                    setup.clockBullDoubleOnly
                      ? 'accent-soft accent-text'
                      : 'surface-inset text-zinc-400'
                  }`}
                >
                  {setup.clockBullDoubleOnly ? 'Double Only' : 'Any Bull'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 2v2 / Teams Mode (X01 & Cricket) */}
        {supportsTeamMode && (
          <div className="pt-3 hairline-t space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="w-4 h-4 accent-text shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">2v2 / Teams</div>
                  <div className="text-[11px] text-zinc-400">
                    {throwerCount < 4
                      ? `Select ${4 - throwerCount} more ${4 - throwerCount === 1 ? 'thrower' : 'throwers'} to pair up`
                      : 'Shared team score, alternating throwers'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={throwerCount < 4}
                onClick={() => {
                  const nextOn = !setup.teamMode;
                  const nextAssign = { ...(setup.teamAssignments || {}) };
                  if (nextOn) {
                    throwerEntries.forEach((t, idx) => {
                      if (nextAssign[t.id] === undefined) {
                        nextAssign[t.id] = (idx % 2) as 0 | 1;
                      }
                    });
                  }
                  onUpdateSetup({
                    teamMode: nextOn,
                    teamNames: setup.teamNames || ['Team 1', 'Team 2'],
                    teamAssignments: nextAssign,
                  });
                }}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold min-h-[36px] shrink-0 transition-colors disabled:opacity-35 ${
                  isTeamActive ? 'accent-btn border-transparent' : 'surface-inset text-zinc-300'
                }`}
              >
                {isTeamActive ? 'Teams On' : 'Off'}
              </button>
            </div>

            <AnimatePresence>
              {isTeamActive && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden space-y-2"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={setup.teamNames?.[0] ?? 'Team 1'}
                      maxLength={18}
                      aria-label="Team 1 name"
                      onChange={(e) =>
                        onUpdateSetup({
                          teamNames: [e.target.value, setup.teamNames?.[1] ?? 'Team 2'],
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#0d0d10] border border-emerald-500/45 text-xs font-bold text-white focus:outline-none focus:border-emerald-400"
                    />
                    <input
                      type="text"
                      value={setup.teamNames?.[1] ?? 'Team 2'}
                      maxLength={18}
                      aria-label="Team 2 name"
                      onChange={(e) =>
                        onUpdateSetup({
                          teamNames: [setup.teamNames?.[0] ?? 'Team 1', e.target.value],
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#0d0d10] border border-sky-500/45 text-xs font-bold text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {throwerEntries.map((t, idx) => {
                      const teamId: 0 | 1 =
                        setup.teamAssignments?.[t.id] ?? ((idx % 2) as 0 | 1);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            const nextAssign: Record<string, 0 | 1> = {};
                            throwerEntries.forEach((entry, eIdx) => {
                              nextAssign[entry.id] =
                                setup.teamAssignments?.[entry.id] ?? ((eIdx % 2) as 0 | 1);
                            });
                            nextAssign[t.id] = teamId === 0 ? 1 : 0;
                            onUpdateSetup({ teamAssignments: nextAssign });
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold min-h-[34px] transition-colors ${
                            teamId === 0
                              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                              : 'bg-sky-950/60 border-sky-500/50 text-sky-200'
                          }`}
                        >
                          <span className="truncate max-w-[96px]">{t.name}</span>
                          <span className="text-[10px] opacity-80">T{teamId + 1}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-zinc-500">
                    Tap any player to switch between {setup.teamNames?.[0] || 'Team 1'} and{' '}
                    {setup.teamNames?.[1] || 'Team 2'}.
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Per-player Handicaps Drawer (All 9 game modes) */}
        {supportsHandicaps && throwerEntries.length > 0 && (
          <div className="pt-3 hairline-t space-y-2">
            <button
              type="button"
              onClick={() => setHandicapsOpen((o) => !o)}
              className="w-full flex items-center justify-between gap-2 text-left min-h-[36px]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <SlidersHorizontal className="w-4 h-4 accent-text shrink-0" />
                <span className="text-xs font-bold text-white">Handicaps</span>
                {activeHandicapCount > 0 && (
                  <span className="text-[10px] font-bold accent-text font-mono-stat">
                    {activeHandicapCount} set
                  </span>
                )}
              </div>
              {handicapsOpen ? (
                <ChevronUp className="w-4 h-4 text-zinc-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-zinc-400" />
              )}
            </button>

            <AnimatePresence>
              {handicapsOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden space-y-2"
                >
                  <div className="divide-y divide-white/[0.07]">
                    {throwerEntries.map((t) => {
                      if (setup.mode === 'x01') {
                        const val = setup.x01Handicaps?.[t.id] ?? setup.x01Score;
                        const updateX01 = (nextVal: number) => {
                          const clamped = Math.max(41, Math.min(1001, nextVal));
                          const nextMap = { ...(setup.x01Handicaps || {}) };
                          if (clamped === setup.x01Score) delete nextMap[t.id];
                          else nextMap[t.id] = clamped;
                          onUpdateSetup({ x01Handicaps: nextMap });
                        };
                        return (
                          <div key={t.id} className="flex items-center justify-between gap-2 py-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: t.color }}
                              />
                              <span className="text-xs font-semibold text-white truncate">
                                {t.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateX01(val - 50)}
                                aria-label={`Decrease ${t.name} start score`}
                                className="w-8 h-8 rounded-lg surface-key text-zinc-200 text-xs font-bold"
                              >
                                -
                              </button>
                              <select
                                aria-label={`${t.name} starting score`}
                                value={val}
                                onChange={(e) => updateX01(Number(e.target.value))}
                                className="bg-[#0d0d10] border border-white/10 rounded-lg px-2 py-1 text-xs font-bold font-mono-stat text-white h-8"
                              >
                                {Array.from(
                                  new Set([val, 101, 201, 301, 401, 501, 601, 701, 1001])
                                )
                                  .sort((a, b) => a - b)
                                  .map((n) => (
                                    <option key={n} value={n}>
                                      {n}
                                    </option>
                                  ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => updateX01(val + 50)}
                                aria-label={`Increase ${t.name} start score`}
                                className="w-8 h-8 rounded-lg surface-key text-zinc-200 text-xs font-bold"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        );
                      }

                      if (setup.mode === 'cricket') {
                        const val = setup.cricketHandicaps?.[t.id] ?? 0;
                        return (
                          <div key={t.id} className="flex items-center justify-between gap-2 py-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: t.color }}
                              />
                              <span className="text-xs font-semibold text-white truncate">
                                {t.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {[0, 1, 2].map((marks) => (
                                <button
                                  key={marks}
                                  type="button"
                                  onClick={() => {
                                    const nextMap = { ...(setup.cricketHandicaps || {}) };
                                    if (marks === 0) delete nextMap[t.id];
                                    else nextMap[t.id] = marks;
                                    onUpdateSetup({ cricketHandicaps: nextMap });
                                  }}
                                  className={`px-2.5 h-8 rounded-lg border text-[11px] font-bold font-mono-stat ${
                                    val === marks
                                      ? 'accent-btn border-transparent'
                                      : 'surface-inset text-zinc-300'
                                  }`}
                                >
                                  {marks === 0 ? '0' : `+${marks}`}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      }

                      if (setup.mode === 'killer') {
                        const val = setup.killerHandicaps?.[t.id] ?? setup.killerLives;
                        const updateKiller = (nextVal: number) => {
                          const clamped = Math.max(1, Math.min(10, nextVal));
                          const nextMap = { ...(setup.killerHandicaps || {}) };
                          if (clamped === setup.killerLives) delete nextMap[t.id];
                          else nextMap[t.id] = clamped;
                          onUpdateSetup({ killerHandicaps: nextMap });
                        };
                        return (
                          <div key={t.id} className="flex items-center justify-between gap-2 py-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: t.color }}
                              />
                              <span className="text-xs font-semibold text-white truncate">
                                {t.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateKiller(val - 1)}
                                aria-label={`Decrease ${t.name} lives`}
                                className="w-8 h-8 rounded-lg surface-key text-zinc-200 text-xs font-bold"
                              >
                                -
                              </button>
                              <span className="w-14 text-center text-xs font-bold font-mono-stat text-white">
                                {val} {val === 1 ? 'life' : 'lives'}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateKiller(val + 1)}
                                aria-label={`Increase ${t.name} lives`}
                                className="w-8 h-8 rounded-lg surface-key text-zinc-200 text-xs font-bold"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        );
                      }

                      if (setup.mode === 'golf') {
                        const val = setup.golfHandicaps?.[t.id] ?? 0;
                        const updateGolf = (nextVal: number) => {
                          const clamped = Math.max(-12, Math.min(12, nextVal));
                          const nextMap = { ...(setup.golfHandicaps || {}) };
                          if (clamped === 0) delete nextMap[t.id];
                          else nextMap[t.id] = clamped;
                          onUpdateSetup({ golfHandicaps: nextMap });
                        };
                        return (
                          <div key={t.id} className="flex items-center justify-between gap-2 py-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: t.color }}
                              />
                              <span className="text-xs font-semibold text-white truncate">
                                {t.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateGolf(val - 1)}
                                aria-label={`Give ${t.name} 1 stroke advantage`}
                                className="w-8 h-8 rounded-lg surface-key text-zinc-200 text-xs font-bold"
                              >
                                -
                              </button>
                              <span
                                className={`w-16 text-center text-xs font-bold font-mono-stat ${
                                  val < 0 ? 'accent-text' : val > 0 ? 'text-rose-300' : 'text-white'
                                }`}
                              >
                                {val === 0 ? 'Scratch' : val > 0 ? `+${val} str` : `${val} str`}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateGolf(val + 1)}
                                aria-label={`Add 1 stroke penalty to ${t.name}`}
                                className="w-8 h-8 rounded-lg surface-key text-zinc-200 text-xs font-bold"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        );
                      }

                      if (setup.mode === 'clock') {
                        const val = setup.clockHandicaps?.[t.id] ?? 1;
                        const updateClock = (nextVal: number) => {
                          const clamped = Math.max(1, Math.min(15, nextVal));
                          const nextMap = { ...(setup.clockHandicaps || {}) };
                          if (clamped === 1) delete nextMap[t.id];
                          else nextMap[t.id] = clamped;
                          onUpdateSetup({ clockHandicaps: nextMap });
                        };
                        return (
                          <div key={t.id} className="flex items-center justify-between gap-2 py-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: t.color }}
                              />
                              <span className="text-xs font-semibold text-white truncate">
                                {t.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateClock(val - 1)}
                                aria-label={`Move ${t.name} start earlier`}
                                className="w-8 h-8 rounded-lg surface-key text-zinc-200 text-xs font-bold"
                              >
                                -
                              </button>
                              <span className="w-16 text-center text-xs font-bold font-mono-stat text-white">
                                Start #{val}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateClock(val + 1)}
                                aria-label={`Move ${t.name} start ahead`}
                                className="w-8 h-8 rounded-lg surface-key text-zinc-200 text-xs font-bold"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        );
                      }

                      // Point-based extra modes: shanghai, bobs27, bermuda, scram
                      const isBobs = setup.mode === 'bobs27';
                      const isShanghai = setup.mode === 'shanghai';
                      const defaultPts = isBobs ? 27 : 0;
                      const minPts = isBobs ? 1 : isShanghai ? -20 : 0;
                      const maxPts = isBobs ? 150 : 200;
                      const stepPts = isBobs ? 10 : isShanghai ? 10 : 20;
                      const currentMap =
                        setup.mode === 'shanghai'
                          ? setup.shanghaiHandicaps
                          : setup.mode === 'bobs27'
                            ? setup.bobs27Handicaps
                            : setup.mode === 'bermuda'
                              ? setup.bermudaHandicaps
                              : setup.scramHandicaps;
                      const val = currentMap?.[t.id] ?? defaultPts;
                      const updatePts = (nextVal: number) => {
                        const clamped = Math.max(minPts, Math.min(maxPts, nextVal));
                        const nextMap = { ...(currentMap || {}) };
                        if (clamped === defaultPts) delete nextMap[t.id];
                        else nextMap[t.id] = clamped;
                        if (setup.mode === 'shanghai') onUpdateSetup({ shanghaiHandicaps: nextMap });
                        else if (setup.mode === 'bobs27') onUpdateSetup({ bobs27Handicaps: nextMap });
                        else if (setup.mode === 'bermuda') onUpdateSetup({ bermudaHandicaps: nextMap });
                        else onUpdateSetup({ scramHandicaps: nextMap });
                      };
                      return (
                        <div key={t.id} className="flex items-center justify-between gap-2 py-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: t.color }}
                            />
                            <span className="text-xs font-semibold text-white truncate">
                              {t.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => updatePts(val - stepPts)}
                              aria-label={`Decrease ${t.name} starting points`}
                              className="w-8 h-8 rounded-lg surface-key text-zinc-200 text-xs font-bold"
                            >
                              -
                            </button>
                            <span className="w-16 text-center text-xs font-bold font-mono-stat text-white">
                              {isBobs ? `${val} pts` : val > 0 ? `+${val} pts` : `${val} pts`}
                            </span>
                            <button
                              type="button"
                              onClick={() => updatePts(val + stepPts)}
                              aria-label={`Increase ${t.name} starting points`}
                              className="w-8 h-8 rounded-lg surface-key text-zinc-200 text-xs font-bold"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-zinc-500">
                    {setup.mode === 'x01' && 'Give each thrower a custom starting score (41–1001).'}
                    {setup.mode === 'cricket' && 'Start newer throwers with +1 or +2 marks on every target.'}
                    {setup.mode === 'killer' && 'Set individual starting lives (1–10).'}
                    {setup.mode === 'golf' && 'Negative strokes give a head start; positive adds strokes.'}
                    {setup.mode === 'clock' && 'Start ahead on a higher target number (1–15).'}
                    {setup.mode === 'shanghai' && 'Give bonus starting points or a penalty offset.'}
                    {setup.mode === 'bobs27' && 'Adjust starting cushion from the default 27 points.'}
                    {setup.mode === 'bermuda' && 'Give a starting points cushion before Round 1.'}
                    {setup.mode === 'scram' && 'Give a starting points head start in Scram.'}
                  </p>
                  {activeHandicapCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (setup.mode === 'x01') onUpdateSetup({ x01Handicaps: {} });
                        if (setup.mode === 'cricket') onUpdateSetup({ cricketHandicaps: {} });
                        if (setup.mode === 'killer') onUpdateSetup({ killerHandicaps: {} });
                        if (setup.mode === 'golf') onUpdateSetup({ golfHandicaps: {} });
                        if (setup.mode === 'clock') onUpdateSetup({ clockHandicaps: {} });
                        if (setup.mode === 'shanghai') onUpdateSetup({ shanghaiHandicaps: {} });
                        if (setup.mode === 'bobs27') onUpdateSetup({ bobs27Handicaps: {} });
                        if (setup.mode === 'bermuda') onUpdateSetup({ bermudaHandicaps: {} });
                        if (setup.mode === 'scram') onUpdateSetup({ scramHandicaps: {} });
                      }}
                      className="text-[11px] font-bold text-zinc-400 hover:text-white underline-offset-2 hover:underline"
                    >
                      Reset all handicaps
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </section>

      {/* Throwers & Order */}
      <section className="surface-card rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h2 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none">
              Throwers
            </h2>
            <span className="font-mono-stat text-xs text-zinc-400">
              {setup.selectedPlayerIds.length} selected
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateSetup({ cpuEnabled: !setup.cpuEnabled })}
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold min-h-[36px] transition-colors ${
                setup.cpuEnabled
                  ? 'bg-sky-400 text-zinc-950 border-sky-300'
                  : 'surface-inset text-zinc-300'
              }`}
            >
              CPU {setup.cpuEnabled ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={onOpenNewPlayer}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg accent-soft accent-text border text-xs font-bold min-h-[36px]"
            >
              <Plus className="w-3.5 h-3.5" />
              New
            </button>
          </div>
        </div>

        <AnimatePresence>
          {setup.cpuEnabled && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="space-y-1.5">
                <div className="grid grid-cols-5 gap-1">
                  {(Object.keys(CPU_DIFFICULTIES) as CpuDifficultyId[]).map((key) => {
                    const diff = CPU_DIFFICULTIES[key];
                    const active = setup.cpuDifficulty === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onUpdateSetup({ cpuDifficulty: key })}
                        className={`py-2 px-0.5 rounded-lg border text-[11px] sm:text-xs font-bold min-h-[50px] transition-colors ${
                          active
                            ? key === 'pro'
                              ? 'bg-amber-400 text-zinc-950 border-amber-300'
                              : 'bg-sky-400 text-zinc-950 border-sky-300'
                            : 'surface-inset text-zinc-300'
                        }`}
                      >
                        <div className="truncate">{diff.label}</div>
                        <div className="font-mono-stat text-[9px] sm:text-[10px] opacity-80 whitespace-nowrap">
                          {getCpuBadgeForMode(key, setup.mode)}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="text-[11px] text-zinc-400 px-0.5">
                  <span className="font-semibold text-zinc-200">
                    {CPU_DIFFICULTIES[setup.cpuDifficulty].archetype}
                  </span>
                  {' · '}
                  {CPU_DIFFICULTIES[setup.cpuDifficulty].tagline}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-wrap gap-1.5">
          {players.map((p) => {
            const selected = setup.selectedPlayerIds.includes(p.id);
            return (
              <motion.button
                key={p.id}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => onTogglePlayer(p.id)}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-bold min-h-[40px] transition-colors ${
                  selected
                    ? 'bg-[#1b1b22] accent-border-solid text-white'
                    : 'surface-inset text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: p.color }}
                />
                <span className="truncate max-w-[120px]">{p.name}</span>
              </motion.button>
            );
          })}
        </div>

        {(setup.selectedPlayerIds.length > 0 || setup.cpuEnabled) && (
          <div className="pt-3 hairline-t space-y-1">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-zinc-400">Throwing order</span>
              <button
                type="button"
                onClick={onRandomizeOrder}
                className="inline-flex items-center gap-1 text-xs font-bold accent-text min-h-[32px] px-1 active:opacity-70"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Shuffle
              </button>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {setup.selectedPlayerIds.map((pid, idx) => {
                const p = players.find((pl) => pl.id === pid);
                if (!p) return null;
                return (
                  <motion.div
                    key={pid}
                    layout
                    className="flex items-center justify-between py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono-stat text-xs text-zinc-500 w-5">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="text-sm font-semibold text-white truncate">{p.name}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onMovePlayer(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Move ${p.name} up`}
                        className="min-w-[36px] min-h-[36px] rounded-lg surface-key disabled:opacity-25 text-zinc-200 flex items-center justify-center"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMovePlayer(idx, 1)}
                        disabled={idx === setup.selectedPlayerIds.length - 1}
                        aria-label={`Move ${p.name} down`}
                        className="min-w-[36px] min-h-[36px] rounded-lg surface-key disabled:opacity-25 text-zinc-200 flex items-center justify-center"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.div>
                );
              })}
              {setup.cpuEnabled && (
                <div className="flex items-center justify-between py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-stat text-xs text-sky-400 w-5">
                      {String(setup.selectedPlayerIds.length + 1).padStart(2, '0')}
                    </span>
                    <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" />
                    <span className="text-sm font-semibold text-sky-100">
                      {createCpuPlayerObject(setup.cpuDifficulty).name}
                    </span>
                  </div>
                  <span className="text-xs text-sky-400 font-medium">Bot</span>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
