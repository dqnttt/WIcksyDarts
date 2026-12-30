import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Copy,
  Heart,
  Maximize2,
  Minimize2,
  Monitor,
  Skull,
  Trophy,
  Tv,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SoundFX, VoiceCaller } from '../audio';
import { getSmartCheckout } from '../checkouts';
import { ALL_MODE_META } from '../constants';
import { formatGolfRel, getActiveThrowerName, getGolfActivePlayers } from '../engine';
import { getClubTvRoomCode, normalizeRoomCode } from '../liveRooms';
import type {
  CricketMatchState,
  ExtraMatchState,
  GolfMatchState,
  KillerMatchState,
  MatchState,
  TvCelebrationPayload,
  TvDartEventPayload,
  X01MatchState,
} from '../types';
import { CelebrationBurst, CelebrationOverlay } from './CelebrationOverlay';
import { ScoreWormChart } from './ScoreWormChart';

interface TvScoreboardViewProps {
  match: MatchState | null;
  label?: string;
  recentWinner?: { name: string; color: string; summary: string; mode: string } | null;
  celebration?: TvCelebrationPayload | null;
  dartEvent?: TvDartEventPayload | null;
  standalone?: boolean;
  watchMode?: 'preview' | 'remote' | 'standalone';
  onExit?: () => void;
  castUrl?: string;
  roomCode?: string;
  clubId?: string | null;
  clubName?: string | null;
  viewersCount?: number;
  onChangeRoomCode?: (nextCode: string | null) => void;
  onNotify?: (msg: string, isError?: boolean) => void;
}

const TvCricketMark: React.FC<{ count: number }> = ({ count }) => {
  if (count === 0) return <span className="text-zinc-700 text-2xl font-bold">·</span>;
  if (count === 1) {
    return (
      <svg className="w-8 h-8 text-amber-400 mx-auto" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3.2">
        <line x1="18" y1="6" x2="6" y2="18" strokeLinecap="round" />
      </svg>
    );
  }
  if (count === 2) {
    return (
      <svg className="w-8 h-8 text-sky-400 mx-auto" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3.2">
        <line x1="18" y1="6" x2="6" y2="18" strokeLinecap="round" />
        <line x1="6" y1="6" x2="18" y2="18" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className="w-9 h-9 accent-text mx-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8">
      <circle cx="12" cy="12" r="9" />
      <line x1="16" y1="8" x2="8" y2="16" strokeLinecap="round" />
      <line x1="8" y1="8" x2="16" y2="16" strokeLinecap="round" />
    </svg>
  );
};

const TvDartStrip: React.FC<{ darts: string[] }> = ({ darts }) => (
  <div className="flex items-center gap-2.5">
    {[0, 1, 2].map((i) => {
      const val = darts[i];
      return (
        <div
          key={i}
          className={`w-20 h-12 rounded-xl border-2 flex items-center justify-center font-mono-stat text-xl font-black ${
            val ? 'accent-soft accent-text border-current' : 'bg-[#0d0d10]/80 border-white/10 text-zinc-700'
          }`}
        >
          {val || '·'}
        </div>
      );
    })}
  </div>
);

export const TvScoreboardView: React.FC<TvScoreboardViewProps> = ({
  match,
  label,
  recentWinner,
  celebration,
  dartEvent,
  standalone = false,
  watchMode,
  onExit,
  castUrl,
  roomCode,
  clubId,
  clubName,
  viewersCount = 0,
  onChangeRoomCode,
  onNotify,
}) => {
  const effectiveWatchMode: 'preview' | 'remote' | 'standalone' =
    watchMode ?? (standalone ? 'standalone' : 'preview');
  const isRemotePlayback = effectiveWatchMode === 'standalone' || effectiveWatchMode === 'remote';

  const [copied, setCopied] = useState(false);
  const [isFs, setIsFs] = useState(false);
  const [activeBurst, setActiveBurst] = useState<CelebrationBurst | null>(null);
  const [roomInput, setRoomInput] = useState('');
  const [roomSwitcherOpen, setRoomSwitcherOpen] = useState(false);
  const [tvSoundEnabled, setTvSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('wicksy_tv_sound');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [audioSuspended, setAudioSuspended] = useState<boolean>(() => SoundFX.isAudioSuspended());

  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCelebrationIdRef = useRef<number>(0);
  const lastDartEventIdRef = useRef<number>(0);

  // Sync TV sound setting cleanly without clobbering user's Play preferences on unmount
  useEffect(() => {
    if (!isRemotePlayback) return;
    const prevSound = SoundFX.enabled;
    const prevVoice = VoiceCaller.enabled;
    SoundFX.enabled = tvSoundEnabled;
    VoiceCaller.enabled = tvSoundEnabled;
    if (!tvSoundEnabled) {
      VoiceCaller.clear();
    }
    return () => {
      SoundFX.enabled = prevSound;
      VoiceCaller.enabled = prevVoice;
    };
  }, [isRemotePlayback, tvSoundEnabled]);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
      if (isRemotePlayback) {
        SoundFX.stopVictorySong();
      }
    };
  }, [isRemotePlayback]);

  useEffect(() => {
    if (isRemotePlayback && match && !match._finished) {
      SoundFX.stopVictorySong();
    }
  }, [isRemotePlayback, match]);

  // Trigger CelebrationOverlay popup when fresh celebration arrives on TV
  useEffect(() => {
    if (!celebration || !celebration.id) return;
    if (celebration.id === lastCelebrationIdRef.current) return;
    lastCelebrationIdRef.current = celebration.id;
    if (typeof celebration.timestamp === 'number' && Date.now() - celebration.timestamp > 12_000) {
      return;
    }
    setActiveBurst({
      id: celebration.id,
      headline: celebration.headline,
      subtitle: celebration.subtitle,
      tone: celebration.tone,
    });
    if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    burstTimerRef.current = setTimeout(() => setActiveBurst(null), 1650);
  }, [celebration]);

  // Play SFX + British announcer VoiceCaller once per fresh remote dartEvent
  useEffect(() => {
    if (!isRemotePlayback || !tvSoundEnabled) return;
    if (!dartEvent || !dartEvent.id) return;
    if (dartEvent.id === lastDartEventIdRef.current) return;
    lastDartEventIdRef.current = dartEvent.id;
    if (typeof dartEvent.timestamp === 'number' && Date.now() - dartEvent.timestamp > 12_000) {
      return;
    }

    if (dartEvent.sfx === 'max180') SoundFX.max180();
    else if (dartEvent.sfx === 'win') {
      SoundFX.win();
      if (dartEvent.voiceClipKey === 'match_won') {
        SoundFX.playVictorySong();
      }
    }
    else if (dartEvent.sfx === 'bust') SoundFX.bust();
    else if (dartEvent.sfx === 'holeInOne') SoundFX.holeInOne();
    else if (dartEvent.sfx === 'birdie') SoundFX.birdie();
    else if (dartEvent.sfx === 'par') SoundFX.par();
    else if (dartEvent.sfx === 'bogey') SoundFX.bogey();
    else if (dartEvent.dartImpact) SoundFX.dartThud(dartEvent.dartImpact);

    if (
      dartEvent.cheer &&
      dartEvent.sfx !== 'max180' &&
      dartEvent.sfx !== 'win' &&
      dartEvent.sfx !== 'holeInOne'
    ) {
      SoundFX.crowdCheer(dartEvent.cheer);
    }

    if (dartEvent.voiceText) {
      VoiceCaller.announceCallout(
        dartEvent.voiceText,
        dartEvent.voicePriority || 'normal',
        dartEvent.voiceClipKey
      );
    } else if (typeof dartEvent.scoreVal === 'number') {
      VoiceCaller.announceScore(dartEvent.scoreVal);
    }
  }, [isRemotePlayback, tvSoundEnabled, dartEvent]);

  const handleUnlockAudio = async () => {
    const running = await SoundFX.unlockAudio();
    if (running) {
      setAudioSuspended(false);
    }
  };

  const toggleTvSound = async () => {
    const next = !tvSoundEnabled;
    setTvSoundEnabled(next);
    try {
      window.localStorage.setItem('wicksy_tv_sound', String(next));
    } catch {
      // ignore storage failure
    }
    if (next) {
      SoundFX.enabled = true;
      VoiceCaller.enabled = true;
      await handleUnlockAudio();
      SoundFX.tap();
    } else {
      VoiceCaller.clear();
      SoundFX.stopVictorySong();
    }
  };

  const resolvedCastUrl =
    castUrl ??
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?view=tv`
      : '');

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(resolvedCastUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
        setIsFs(true);
      } else {
        await document.exitFullscreen?.();
        setIsFs(false);
      }
    } catch {
      // ignore if unsupported
    }
  };

  const handleSubmitRoomCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onChangeRoomCode) return;
    const clean = normalizeRoomCode(roomInput);
    if (clean.length < 4) {
      onNotify?.('Enter at least 4 characters for the TV room code', true);
      return;
    }
    SoundFX.tap();
    onChangeRoomCode(clean);
    setRoomInput('');
    setRoomSwitcherOpen(false);
  };

  const clubTvCode = clubId ? getClubTvRoomCode(clubId) : '';
  const isClubRoomActive = Boolean(clubTvCode && roomCode && roomCode.toUpperCase() === clubTvCode);

  const modeTitle = match
    ? match.mode === 'x01'
      ? `${match.startScore} ${match.doubleOut ? 'Double Out' : 'Straight Out'}${match.teamMode ? ' · 2v2' : ''}`
      : match.mode === 'cricket' && match.teamMode
        ? 'Cricket · 2v2 Teams'
        : ALL_MODE_META[match.mode].label
    : label || 'Wicksy Darts';

  return (
    <div
      onPointerDown={() => {
        if (audioSuspended && tvSoundEnabled) {
          void handleUnlockAudio();
        }
      }}
      className="fixed inset-0 z-50 bg-[#08080a] text-zinc-100 flex flex-col overflow-hidden"
    >
      <CelebrationOverlay burst={activeBurst} />

      {/* Broadcast Top Bar */}
      <header className="h-16 px-4 sm:px-6 lg:px-10 bg-[#0c0c10]/95 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-2 h-8 rounded-full accent-bg shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-2xl sm:text-3xl lg:text-4xl font-black uppercase tracking-tight text-white leading-none truncate">
              {modeTitle}
            </div>
            <div className="flex items-center gap-2 text-[11px] font-semibold text-zinc-400 tracking-wide uppercase mt-0.5 truncate">
              <span className="inline-flex items-center gap-1.5 text-emerald-400 shrink-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Live
              </span>
              {roomCode && (
                <span className="font-mono-stat text-zinc-300 truncate">
                  {isClubRoomActive ? `Club TV · ${clubName || 'Shared'}` : `TV ${roomCode.toUpperCase()}`}
                </span>
              )}
              {viewersCount > 0 && (
                <span className="hidden sm:inline text-zinc-400">
                  · {viewersCount} watching
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!standalone && onChangeRoomCode && (
            <button
              type="button"
              onClick={() => {
                SoundFX.tap();
                setRoomSwitcherOpen((prev) => !prev);
              }}
              className="h-10 px-3 rounded-xl surface-key text-xs font-bold text-zinc-200 inline-flex items-center gap-1.5"
            >
              <Tv className="w-3.5 h-3.5 accent-text" />
              <span className="hidden sm:inline">Switch Room</span>
              <span className="sm:hidden">Room</span>
            </button>
          )}

          {isRemotePlayback && (
            <button
              type="button"
              onClick={() => {
                void toggleTvSound();
              }}
              aria-label={tvSoundEnabled ? 'Mute TV audio' : 'Unmute TV audio'}
              className={`h-10 px-3 rounded-xl surface-key text-xs font-bold inline-flex items-center gap-1.5 ${
                tvSoundEnabled ? 'accent-text' : 'text-zinc-500'
              }`}
            >
              {tvSoundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden sm:inline">{tvSoundEnabled ? 'TV Sound' : 'Muted'}</span>
            </button>
          )}

          {!standalone && !onChangeRoomCode && resolvedCastUrl && (
            <button
              type="button"
              onClick={handleCopyLink}
              className="h-10 px-3.5 rounded-xl surface-key text-xs font-bold text-zinc-200 inline-flex items-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Link Copied' : 'Cast Link'}
            </button>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label="Toggle fullscreen"
            className="h-10 w-10 rounded-xl surface-key text-zinc-200 flex items-center justify-center"
          >
            {isFs ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="h-10 px-3.5 rounded-xl bg-rose-950/75 border border-rose-700/55 text-rose-100 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Close TV</span>
            </button>
          )}
        </div>
      </header>

      {/* Optional In-App Room Switcher Bar */}
      {roomSwitcherOpen && !standalone && onChangeRoomCode && (
        <div className="bg-[#111116] border-b border-white/10 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {clubId && (
              <button
                type="button"
                onClick={() => {
                  SoundFX.tap();
                  onChangeRoomCode(clubTvCode);
                  setRoomSwitcherOpen(false);
                }}
                className={`px-3 py-2 rounded-xl border text-xs font-bold min-h-[38px] inline-flex items-center gap-1.5 ${
                  isClubRoomActive ? 'accent-btn border-transparent' : 'surface-card text-zinc-200'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                {clubName ? `${clubName} TV` : 'Club TV'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                SoundFX.tap();
                onChangeRoomCode(null);
                setRoomSwitcherOpen(false);
              }}
              className={`px-3 py-2 rounded-xl border text-xs font-bold min-h-[38px] ${
                effectiveWatchMode === 'preview' ? 'accent-soft accent-text border-current/45' : 'surface-inset text-zinc-300'
              }`}
            >
              This Device
            </button>
          </div>
          <form onSubmit={handleSubmitRoomCode} className="flex items-center gap-2">
            <input
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
              placeholder="TV CODE"
              maxLength={12}
              autoCapitalize="characters"
              className="w-28 sm:w-32 px-3 py-2 rounded-xl bg-[#09090b] border border-white/15 font-mono-stat text-xs font-black tracking-widest text-white uppercase min-h-[38px]"
            />
            <button
              type="submit"
              disabled={normalizeRoomCode(roomInput).length < 4}
              className="px-3.5 py-2 rounded-xl accent-btn text-xs font-bold min-h-[38px] disabled:opacity-40"
            >
              Connect
            </button>
          </form>
        </div>
      )}

      {/* One-Tap Audio Unlock Banner when browser suspends WebAudio on passive TV screen */}
      {isRemotePlayback && tvSoundEnabled && audioSuspended && (
        <button
          type="button"
          onClick={() => {
            void handleUnlockAudio();
          }}
          className="bg-amber-400 text-zinc-950 px-4 py-2 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shrink-0"
        >
          <Volume2 className="w-4 h-4" />
          Tap anywhere for TV sound &amp; British announcer
        </button>
      )}

      {/* Main Arena Stage */}
      <main className="flex-1 p-5 lg:p-8 flex flex-col justify-center overflow-auto">
        {!match ? (
          <div className="max-w-xl w-full mx-auto text-center space-y-5">
            <Monitor className="w-14 h-14 accent-text mx-auto opacity-80" />
            <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-black uppercase tracking-tight text-white leading-none">
              Waiting for Match
            </h1>
            <p className="text-sm lg:text-base text-zinc-400">
              Start a game on the scorer phone or connect directly below using your 6-character TV code or Shared Club.
            </p>

            {!standalone && onChangeRoomCode && (
              <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-3 text-left">
                {clubId && !isClubRoomActive && (
                  <button
                    type="button"
                    onClick={() => {
                      SoundFX.tap();
                      onChangeRoomCode(clubTvCode);
                    }}
                    className="w-full py-3 px-4 rounded-xl accent-btn font-bold text-sm min-h-[46px] inline-flex items-center justify-center gap-2"
                  >
                    <Users className="w-4 h-4" />
                    1-Tap Connect to {clubName || 'Shared Club'} TV
                  </button>
                )}
                <form onSubmit={handleSubmitRoomCode} className="space-y-2">
                  <div className="text-xs font-bold text-zinc-300">
                    Or enter TV Room Code shown on the scorer phone
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={roomInput}
                      onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                      placeholder="E.G. K7P9M2"
                      maxLength={12}
                      autoCapitalize="characters"
                      className="flex-1 min-w-0 bg-[#0d0d10] border border-white/15 rounded-xl px-3.5 py-2.5 text-base font-mono-stat font-black tracking-[0.18em] text-white uppercase min-h-[46px]"
                    />
                    <button
                      type="submit"
                      disabled={normalizeRoomCode(roomInput).length < 4}
                      className="px-4 py-2.5 rounded-xl surface-key text-white font-bold text-sm min-h-[46px] disabled:opacity-40 shrink-0"
                    >
                      Watch
                    </button>
                  </div>
                </form>
              </div>
            )}

            {recentWinner && (
              <div className="surface-card rounded-2xl p-6 inline-flex flex-col items-center gap-2 border border-amber-400/35">
                <Trophy className="w-7 h-7 text-amber-400" />
                <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Last Winner · {recentWinner.mode}
                </div>
                <div className="font-display text-4xl font-black text-white">
                  {recentWinner.name}
                </div>
                <div className="text-sm text-zinc-400">{recentWinner.summary}</div>
              </div>
            )}
          </div>
        ) : match.mode === 'x01' ? (
          (() => {
            const m = match as X01MatchState;
            const active = m.players[m.turnIndex];
            const dartsLeft = Math.max(1, 3 - m.currentDarts.length) as 1 | 2 | 3;
            const smart = active.opened
              ? getSmartCheckout(active.score, m.doubleOut, active.preferredDouble ?? 'any', dartsLeft)
              : { primary: null, alternative: null, isBogey: false };
            const cols =
              m.players.length <= 2
                ? 'grid-cols-1 md:grid-cols-2'
                : m.players.length === 3
                  ? 'grid-cols-1 md:grid-cols-3'
                  : 'grid-cols-2 lg:grid-cols-4';
            return (
              <div className="flex-1 flex flex-col justify-between gap-6 max-w-7xl w-full mx-auto">
                <div className="flex items-center justify-between gap-4">
                  <div className="text-base lg:text-xl font-bold text-zinc-300 tabular-nums">
                    {(m.legsToWin > 1 || m.setsToWin > 1) && (
                      <span className="accent-text mr-3">
                        Set {m.currentSet} · Leg {m.currentLeg} (FT {m.legsToWin}L / {m.setsToWin}S)
                      </span>
                    )}
                    <span>
                      Throwing:{' '}
                      <span className="text-white font-black">{getActiveThrowerName(active)}</span>
                    </span>
                  </div>
                  <TvDartStrip darts={m.currentDarts.map((d) => d.label)} />
                </div>

                <div className={`grid ${cols} gap-4 lg:gap-6 flex-1 items-stretch`}>
                  {m.players.map((p, idx) => {
                    const isTurn = idx === m.turnIndex;
                    const avg = p.dartsThrown > 0 ? ((p.totalPointsScored / p.dartsThrown) * 3).toFixed(1) : '0.0';
                    const f9 = p.first9Darts > 0 ? ((p.first9Points / p.first9Darts) * 3).toFixed(1) : '0.0';
                    return (
                      <motion.div
                        key={p.id}
                        layout
                        className={`rounded-3xl p-6 lg:p-8 flex flex-col justify-between border-2 transition-colors ${
                          isTurn ? 'surface-card-active border-current' : 'surface-card border-white/10 opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="w-4 h-4 rounded-md shrink-0"
                                style={{ backgroundColor: p.color }}
                              />
                              <span className="font-display text-3xl lg:text-4xl font-black uppercase text-white truncate">
                                {p.name}
                              </span>
                            </div>
                            {p.teamMembers && (
                              <div className="inline-flex items-center gap-1.5 text-sm text-zinc-400 mt-1">
                                <Users className="w-4 h-4" />
                                {p.teamMembers.map((tm) => tm.name).join(' & ')}
                              </div>
                            )}
                          </div>
                          {(m.legsToWin > 1 || m.setsToWin > 1) && (
                            <div className="font-mono-stat text-xl lg:text-2xl font-black text-amber-300 shrink-0">
                              S{p.setsWon} · L{p.legsWon}
                            </div>
                          )}
                        </div>

                        <div className="text-center py-6">
                          <motion.div
                            key={`${p.id}_${p.score}`}
                            initial={{ scale: 1.08 }}
                            animate={{ scale: 1 }}
                            className="font-display font-black text-white tabular-nums leading-none"
                            style={{ fontSize: 'clamp(5.5rem, 13vw, 11rem)' }}
                          >
                            {p.score}
                          </motion.div>
                          {isTurn && smart.primary && (
                            <div className="mt-3 text-xl lg:text-3xl font-extrabold text-amber-300 tracking-wide">
                              Checkout: {smart.primary}
                            </div>
                          )}
                          {isTurn && smart.isBogey && (
                            <div className="mt-3 text-xl font-bold text-rose-400">
                              Bogey Number
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/10 text-center">
                          <div>
                            <div className="text-xs text-zinc-400 uppercase font-semibold">3-Dart Avg</div>
                            <div className="font-mono-stat text-2xl lg:text-3xl font-black accent-text">{avg}</div>
                          </div>
                          <div>
                            <div className="text-xs text-zinc-400 uppercase font-semibold">First 9</div>
                            <div className="font-mono-stat text-2xl lg:text-3xl font-black text-white">{f9}</div>
                          </div>
                          <div>
                            <div className="text-xs text-zinc-400 uppercase font-semibold">Last</div>
                            <div className="font-mono-stat text-2xl lg:text-3xl font-black text-zinc-200">
                              {p.lastTurnScore ?? '—'}
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            );
          })()
        ) : match.mode === 'cricket' ? (
          (() => {
            const m = match as CricketMatchState;
            return (
              <div className="max-w-6xl w-full mx-auto flex-1 flex flex-col gap-5 justify-center">
                <div className="flex items-center justify-between gap-4">
                  <div className="text-xl font-bold text-zinc-300">
                    Throwing:{' '}
                    <span className="text-white font-black">
                      {getActiveThrowerName(m.players[m.turnIndex])}
                    </span>
                  </div>
                  <TvDartStrip darts={m.currentDarts} />
                </div>
                <div className="surface-card rounded-3xl overflow-hidden border border-white/10">
                  <div
                    className="grid items-center px-6 py-4 bg-white/[0.03] border-b border-white/10"
                    style={{ gridTemplateColumns: `120px repeat(${m.players.length}, minmax(0, 1fr))` }}
                  >
                    <div className="font-display text-2xl font-black text-zinc-400">TARGET</div>
                    {m.players.map((p, idx) => (
                      <div key={p.id} className="text-center">
                        <div className={`font-display text-2xl lg:text-3xl font-black uppercase truncate ${idx === m.turnIndex ? 'accent-text' : 'text-white'}`}>
                          {p.name}
                        </div>
                        <div className="font-display text-5xl font-black text-white tabular-nums leading-none mt-1">
                          {p.points}
                        </div>
                      </div>
                    ))}
                  </div>
                  {m.targets.map((t) => {
                    const allClosed = m.players.every((pl) => pl.marks[t] >= 3);
                    return (
                      <div
                        key={t}
                        className={`grid items-center px-6 py-3 border-b border-white/[0.07] last:border-none ${allClosed ? 'opacity-35' : ''}`}
                        style={{ gridTemplateColumns: `120px repeat(${m.players.length}, minmax(0, 1fr))` }}
                      >
                        <div className="font-display text-3xl lg:text-4xl font-black text-white tabular-nums">
                          {t === 25 ? 'BULL' : t}
                        </div>
                        {m.players.map((p) => (
                          <div key={p.id}>
                            <TvCricketMark count={p.marks[t]} />
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()
        ) : match.mode === 'golf' ? (
          (() => {
            const m = match as GolfMatchState;
            const pool = getGolfActivePlayers(m);
            const active = pool[m.turnIndex] || pool[0];
            return (
              <div className="max-w-6xl w-full mx-auto space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-amber-400 uppercase tracking-wider">
                      {m.playoffMode === 'sudden_death' ? 'Sudden Death' : m.playoffMode === '19_20' ? 'Playoff Holes 19-20' : 'Darts Golf · Par 3'}
                    </div>
                    <div className="font-display text-6xl font-black text-white leading-none">
                      {m.playoffMode === 'sudden_death' ? `SD #${m.suddenDeathRound}` : `Hole ${m.currentHole} / ${m.playoffMode === '19_20' ? 20 : 18}`}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm text-zinc-400">On the Tee</div>
                    <div className="font-display text-4xl font-black accent-text">{active?.name}</div>
                  </div>
                </div>
                <div className="surface-card rounded-3xl overflow-hidden divide-y divide-white/10">
                  {[...m.players].sort((a, b) => a.totalStrokes - b.totalStrokes).map((p) => {
                    const done = p.holes.filter((v) => v !== null).length;
                    const diff = p.totalStrokes - done * 3;
                    const isTurn = active?.id === p.id;
                    return (
                      <div key={p.id} className={`grid grid-cols-12 items-center px-6 py-4 ${isTurn ? 'bg-white/[0.06]' : ''}`}>
                        <div className="col-span-6 flex items-center gap-3">
                          <span className="w-4 h-4 rounded-full" style={{ backgroundColor: p.color }} />
                          <span className="font-display text-3xl font-black text-white truncate">{p.name}</span>
                        </div>
                        <div className="col-span-2 text-center font-mono-stat text-xl text-zinc-400">{done}/18</div>
                        <div className="col-span-2 text-center font-display text-4xl font-black text-white tabular-nums">{p.totalStrokes}</div>
                        <div className={`col-span-2 text-right font-display text-3xl font-black tabular-nums ${diff < 0 ? 'accent-text' : diff > 0 ? 'text-rose-400' : 'text-zinc-300'}`}>
                          {done === 0 ? 'E' : formatGolfRel(diff)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()
        ) : match.mode === 'killer' ? (
          (() => {
            const m = match as KillerMatchState;
            return (
              <div className="max-w-6xl w-full mx-auto space-y-6">
                <div className="flex items-center justify-between">
                  <div className="font-display text-4xl font-black text-white">
                    Throwing: <span className="text-purple-300">{m.players[m.turnIndex]?.name}</span>
                  </div>
                  <TvDartStrip darts={m.currentDarts} />
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                  {m.players.map((p, idx) => {
                    const isDead = p.lives <= 0;
                    const isTurn = idx === m.turnIndex;
                    return (
                      <div key={p.id} className={`rounded-3xl p-6 border-2 ${isDead ? 'opacity-35 bg-[#0d0d10] border-white/10' : isTurn ? 'bg-purple-950/50 border-purple-400' : 'surface-card border-white/10'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-3xl font-black text-white truncate">{p.name}</span>
                          <span className="font-display text-4xl font-black text-amber-300">#{p.targetNum}</span>
                        </div>
                        <div className="flex items-center justify-between mt-6">
                          {isDead ? (
                            <span className="inline-flex items-center gap-2 text-2xl font-bold text-zinc-400">
                              <Skull className="w-7 h-7" /> OUT
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-2 text-4xl font-black text-rose-400 tabular-nums">
                              <Heart className="w-8 h-8 fill-rose-500 text-rose-500" /> {p.lives}
                            </span>
                          )}
                          <span className={`text-lg font-bold uppercase ${p.isKiller ? 'text-purple-300' : 'text-zinc-400'}`}>
                            {p.isKiller ? 'KILLER' : 'Need Dbl'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()
        ) : (
          (() => {
            const m = match as ExtraMatchState;
            const active = m.players[m.turnIndex];
            const headerMetric =
              m.mode === 'clock'
                ? 'Race 1 → 20 → Bull'
                : m.mode === 'bobs27'
                  ? `Round ${m.round}/${m.maxRounds} · Target ${m.round <= 20 ? `D${m.round}` : 'D-Bull'}`
                  : m.mode === 'shanghai'
                    ? `Round ${m.round}/${m.maxRounds} · Target ${m.round}`
                    : m.mode === 'bermuda'
                      ? `Round ${m.round}/${m.maxRounds} · Target ${m.berTargets[m.round - 1] === 25 ? 'BULL' : m.berTargets[m.round - 1]}`
                      : `Half ${m.scramHalf}/2 · Stopper: ${m.players[m.scramStopperIdx]?.name}`;

            return (
              <div className="max-w-6xl w-full mx-auto space-y-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold accent-text uppercase tracking-wider">{headerMetric}</div>
                    <div className="font-display text-4xl font-black text-white">
                      Throwing: {active?.name}
                    </div>
                  </div>
                  <TvDartStrip darts={m.currentDarts} />
                </div>

                <div className={`grid ${m.players.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'} gap-4`}>
                  {m.players.map((p, idx) => (
                    <div key={p.id} className={`rounded-3xl p-6 border-2 ${idx === m.turnIndex ? 'surface-card-active border-current' : 'surface-card border-white/10 opacity-75'}`}>
                      <div className="flex items-center gap-2.5">
                        <span className="w-3.5 h-3.5 rounded-sm" style={{ backgroundColor: p.color }} />
                        <span className="font-display text-3xl font-black text-white truncate">{p.name}</span>
                      </div>
                      <div className="font-display text-7xl font-black accent-text tabular-nums leading-none mt-4">
                        {m.mode === 'clock' ? (p.clockStep <= 20 ? p.clockStep : 'BULL') : p.score}
                      </div>
                      {m.mode === 'scram' && (
                        <div className="text-sm font-bold text-amber-300 mt-2 uppercase">
                          {idx === m.scramStopperIdx ? 'Stopper' : 'Scorer'}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {(m.mode === 'shanghai' || m.mode === 'bermuda') && (
                  <div className="surface-card rounded-3xl p-5">
                    <ScoreWormChart series={m.players} title="Live Score Worm" />
                  </div>
                )}

                {m.mode === 'scram' && (
                  <div className="grid grid-cols-7 gap-2">
                    {[20, 19, 18, 17, 16, 15, 25].map((t) => {
                      const closed = Boolean(m.scramClosed[t]);
                      return (
                        <div key={t} className={`rounded-2xl p-4 text-center border ${closed ? 'bg-zinc-950/60 border-white/5 opacity-40' : 'surface-card border-white/15'}`}>
                          <div className={`font-display text-3xl font-black ${closed ? 'line-through text-zinc-500' : 'text-white'}`}>
                            {t === 25 ? 'BULL' : t}
                          </div>
                          <div className={`text-xs font-bold uppercase mt-1 ${closed ? 'text-rose-400' : 'accent-text'}`}>
                            {closed ? 'Closed' : 'Open'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()
        )}
      </main>
    </div>
  );
};
