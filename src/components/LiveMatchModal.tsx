import React, { useEffect, useState } from 'react';
import { Check, Copy, LogOut, Radio, Smartphone, Users, Wifi } from 'lucide-react';
import { SoundFX } from '../audio';
import { normalizeRoomCode, type LiveMatchRoomDoc } from '../liveRooms';
import { Modal } from './Modal';

interface LiveMatchModalProps {
  open: boolean;
  onClose: () => void;
  liveRoom: LiveMatchRoomDoc | null;
  deviceId: string;
  hasActiveMatch: boolean;
  onHostCurrentMatch: () => Promise<void>;
  onJoinRoomByCode: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateMySeats: (playerIds: string[]) => Promise<void>;
  onLeaveLiveRoom: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const LiveMatchModal: React.FC<LiveMatchModalProps> = ({
  open,
  onClose,
  liveRoom,
  deviceId,
  hasActiveMatch,
  onHostCurrentMatch,
  onJoinRoomByCode,
  onUpdateMySeats,
  onLeaveLiveRoom,
  onNotify,
}) => {
  const [joinInput, setJoinInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      setBusy(false);
    }
  }, [open]);

  const handleCopyCode = async () => {
    if (!liveRoom?.roomCode) return;
    try {
      await navigator.clipboard.writeText(liveRoom.roomCode);
      setCopied(true);
      onNotify('Live room code copied');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Copy blocked — read code aloud', true);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRoomCode(joinInput);
    if (cleaned.length < 4) {
      setErrorMsg('Enter a 6-character room code.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    const res = await onJoinRoomByCode(cleaned);
    setBusy(false);
    if (res.ok) {
      setJoinInput('');
    } else {
      setErrorMsg(res.error || 'Could not find live room.');
    }
  };

  const handleHostClick = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await onHostCurrentMatch();
    } catch {
      setErrorMsg('Could not create live room. Check connection.');
    } finally {
      setBusy(false);
    }
  };

  const myParticipant = liveRoom?.participants?.[deviceId];
  const myPlayerIds = myParticipant?.playerIds ?? [];
  const isHost = Boolean(liveRoom && liveRoom.hostDeviceId === deviceId);
  const humanPlayers = (liveRoom?.matchState?.players || []).filter((p) => !p.isCpu);
  const participantsList = Object.values(liveRoom?.participants || {});

  const toggleSeatPlayer = async (pid: string) => {
    if (!liveRoom || busy) return;
    SoundFX.tap();
    const next = myPlayerIds.includes(pid)
      ? myPlayerIds.filter((id) => id !== pid)
      : [...myPlayerIds, pid];
    setBusy(true);
    try {
      await onUpdateMySeats(next);
    } finally {
      setBusy(false);
    }
  };

  const selectOpenSeats = async () => {
    if (!liveRoom || busy) return;
    SoundFX.tap();
    setBusy(true);
    try {
      await onUpdateMySeats([]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={liveRoom ? 'Live Multi-Phone Sync' : 'Live Remote Match'}
      subtitle={
        liveRoom
          ? `${liveRoom.title} · ${isHost ? 'Hosting' : 'Joined'}`
          : 'Score together from separate phones in real time'
      }
    >
      <div className="space-y-4">
        {liveRoom ? (
          <>
            {/* Giant Room Code Banner */}
            <div className="surface-card-active rounded-2xl p-4 flex items-center justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Live Room Active
                </div>
                <div className="font-mono-stat text-3xl sm:text-4xl font-black tracking-[0.18em] text-white mt-1">
                  {liveRoom.roomCode}
                </div>
                <div className="text-[11px] text-zinc-400 mt-1">
                  {participantsList.length}{' '}
                  {participantsList.length === 1 ? 'phone connected' : 'phones connected'}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="px-3.5 py-2.5 rounded-xl surface-key text-xs font-bold text-white min-h-[42px] inline-flex items-center gap-1.5 shrink-0"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>

            {/* Seat Claiming for This Phone */}
            <div className="surface-card rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white inline-flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 accent-text" />
                  Throwing From This Phone
                </span>
                <span className="text-[11px] text-zinc-400">
                  {myPlayerIds.length === 0 ? 'All Players (Open)' : `${myPlayerIds.length} claimed`}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={selectOpenSeats}
                  className={`px-3 py-2 rounded-xl border text-xs font-bold min-h-[38px] transition-colors ${
                    myPlayerIds.length === 0
                      ? 'accent-btn border-transparent'
                      : 'surface-inset text-zinc-300'
                  }`}
                >
                  All Players (Open)
                </button>
                {humanPlayers.map((pl) => {
                  const selected = myPlayerIds.includes(pl.id);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      disabled={busy}
                      onClick={() => toggleSeatPlayer(pl.id)}
                      className={`px-3 py-2 rounded-xl border text-xs font-bold min-h-[38px] inline-flex items-center gap-1.5 transition-colors ${
                        selected
                          ? 'accent-soft accent-text border-current/45'
                          : 'surface-inset text-zinc-300'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: pl.color }}
                      />
                      {pl.name}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Claim your own name so only your phone scores your turn—or pick All Players to help score for anyone.
              </p>
            </div>

            {/* Connected Phones */}
            <div className="surface-inset rounded-2xl p-3.5 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                Connected Phones
              </div>
              <div className="divide-y divide-white/[0.07]">
                {participantsList.map((part) => {
                  const isMe = part.deviceId === deviceId;
                  const claimedNames = part.playerIds
                    .map((pid) => liveRoom.matchState.players.find((p) => p.id === pid)?.name)
                    .filter(Boolean);
                  return (
                    <div
                      key={part.deviceId}
                      className="py-2 first:pt-0.5 last:pb-0 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-white truncate">
                          {part.deviceName}
                          {isMe ? ' (This Phone)' : ''}
                          {part.deviceId === liveRoom.hostDeviceId ? ' · Host' : ''}
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold accent-text shrink-0">
                        {claimedNames.length > 0 ? claimedNames.join(', ') : 'Open'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Leave Live Sync */}
            <button
              type="button"
              onClick={() => {
                SoundFX.tap();
                onLeaveLiveRoom();
                onClose();
              }}
              className="w-full py-3 rounded-xl bg-rose-950/65 border border-rose-700/55 text-rose-200 font-bold text-xs min-h-[44px] inline-flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              {isHost ? 'Stop Live Sync (Keep Local Match)' : 'Leave Live Match'}
            </button>
          </>
        ) : (
          <>
            {hasActiveMatch && (
              <div className="surface-card rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Radio className="w-4 h-4 accent-text shrink-0" />
                  <span>Share This Match Live</span>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Create a 6-character room code for the current match so mates on other phones can watch live or score their own throws.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleHostClick}
                  className="w-full py-3 rounded-xl accent-btn font-bold text-sm min-h-[46px] inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Wifi className="w-4 h-4" />
                  {busy ? 'Creating Room...' : 'Start Live Room Now'}
                </button>
              </div>
            )}

            <form onSubmit={handleJoinSubmit} className="surface-card rounded-2xl p-4 space-y-3">
              <div className="text-sm font-bold text-white">Join by Room Code</div>
              <p className="text-xs text-zinc-400">
                Enter the 6-character code shown on the host phone to jump straight into the live match.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinInput}
                  onChange={(e) => {
                    setJoinInput(e.target.value.toUpperCase());
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="E.G. K7P9M2"
                  maxLength={12}
                  autoCapitalize="characters"
                  autoComplete="off"
                  className="flex-1 min-w-0 bg-[#0d0d10] border border-white/15 rounded-xl px-3.5 py-3 text-base font-mono-stat font-black tracking-[0.18em] text-white uppercase min-h-[46px]"
                />
                <button
                  type="submit"
                  disabled={busy || normalizeRoomCode(joinInput).length < 4}
                  className="px-4 py-3 rounded-xl accent-btn font-bold text-sm min-h-[46px] shrink-0 disabled:opacity-40"
                >
                  {busy ? 'Joining...' : 'Join'}
                </button>
              </div>
              {errorMsg && <div className="text-xs font-semibold text-rose-400">{errorMsg}</div>}
            </form>
          </>
        )}
      </div>
    </Modal>
  );
};
