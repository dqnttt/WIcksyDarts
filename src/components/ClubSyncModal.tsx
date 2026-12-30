import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Cloud,
  Copy,
  Crown,
  Link2,
  LogOut,
  Plus,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type { ClubInfo, ClubMemberInfo, SavedClubEntry } from '../clubSync';
import { Modal } from './Modal';

interface ClubSyncModalProps {
  open: boolean;
  onClose: () => void;
  deviceId: string;
  deviceName: string;
  activeClub: ClubInfo | null;
  pendingClubId?: string;
  clubUnavailable?: boolean;
  savedClubs?: SavedClubEntry[];
  members: ClubMemberInfo[];
  syncedPlayerCount: number;
  syncedMatchCount: number;
  syncedPracticeCount?: number;
  pendingUploadsCount?: number;
  localExtraPlayersCount: number;
  localExtraMatchesCount: number;
  localExtraPracticeCount?: number;
  initialJoinCode?: string;
  busy: boolean;
  onCreateClub: (clubName: string, deviceName: string, includeLocal: boolean) => Promise<void>;
  onJoinClub: (code: string, deviceName: string) => Promise<void>;
  onRemoveSavedClub?: (clubId: string) => void;
  onPushLocal: () => Promise<void>;
  onSyncPendingUploads?: () => Promise<void>;
  onLeaveClub: () => Promise<void>;
  onReclaimOwner: () => Promise<void>;
  onRemoveMember: (memberUid: string) => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const ClubSyncModal: React.FC<ClubSyncModalProps> = ({
  open,
  onClose,
  deviceId,
  deviceName,
  activeClub,
  pendingClubId = '',
  clubUnavailable = false,
  savedClubs = [],
  members,
  syncedPlayerCount,
  syncedMatchCount,
  syncedPracticeCount = 0,
  pendingUploadsCount = 0,
  localExtraPlayersCount,
  localExtraMatchesCount,
  localExtraPracticeCount = 0,
  initialJoinCode = '',
  busy,
  onCreateClub,
  onJoinClub,
  onRemoveSavedClub,
  onPushLocal,
  onSyncPendingUploads,
  onLeaveClub,
  onReclaimOwner,
  onRemoveMember,
  onNotify,
}) => {
  const [clubName, setClubName] = useState('Wicksy Darts Club');
  const [phoneLabel, setPhoneLabel] = useState(deviceName || '');
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [includeLocal, setIncludeLocal] = useState(true);
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [confirmReclaim, setConfirmReclaim] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmLeave(false);
      setConfirmReclaim(false);
    }
  }, [open, activeClub?.id]);

  useEffect(() => {
    if (initialJoinCode) setJoinCode(initialJoinCode);
  }, [initialJoinCode]);

  useEffect(() => {
    if (deviceName && !phoneLabel) setPhoneLabel(deviceName);
  }, [deviceName, phoneLabel]);

  const inviteUrl =
    activeClub && typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?club=${encodeURIComponent(activeClub.id)}`
      : '';

  useEffect(() => {
    if (!open || !inviteUrl) {
      setQrUrl(null);
      return;
    }
    let active = true;
    QRCode.toDataURL(inviteUrl, {
      width: 200,
      margin: 2,
      color: { dark: '#09090b', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl(null);
      });
    return () => {
      active = false;
    };
  }, [open, inviteUrl]);

  const copyText = async (value: string, which: 'code' | 'link', label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(which);
      onNotify(`${label} copied`);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onNotify('Copy blocked — share the code manually', true);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Shared Club Sync">
      <div className="space-y-4">
        <div className="surface-card rounded-xl p-3.5 text-xs text-zinc-300 leading-relaxed space-y-1.5">
          <div className="flex items-center gap-2 font-bold text-white">
            <Cloud className="w-4 h-4 accent-text shrink-0" />
            <span>Live stats across separate homes</span>
          </div>
          <p className="text-[11px] text-zinc-400">
            No account needed — create a Club and share its code or link. Every match and practice drill played at either house updates the shared roster, stats, heatmaps, history, and records automatically.
          </p>
        </div>

        {activeClub ? (
          <div className="space-y-3.5">
            {/* Active Club Banner */}
            <div className="surface-inset rounded-2xl p-4 space-y-3 border border-emerald-500/35">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-400 uppercase tracking-wide">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    Connected Live
                  </div>
                  <div className="font-display text-2xl font-black text-white uppercase tracking-tight leading-none mt-1 truncate">
                    {activeClub.name}
                  </div>
                  <div className="text-[11px] text-zinc-400 font-mono-stat mt-1">
                    {syncedPlayerCount} players · {syncedMatchCount} matches · {syncedPracticeCount} practice
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] uppercase tracking-wide text-zinc-400 font-semibold">
                    Club Code
                  </div>
                  <div className="font-mono-stat text-lg font-black accent-text tracking-wider">
                    {activeClub.id}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void copyText(activeClub.id, 'code', 'Club code')}
                  className="py-2.5 rounded-xl surface-key text-xs font-bold text-zinc-100 min-h-[40px] inline-flex items-center justify-center gap-1.5"
                >
                  {copiedKey === 'code' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copy Code
                </button>
                <button
                  type="button"
                  onClick={() => void copyText(inviteUrl, 'link', 'Invite link')}
                  className="py-2.5 rounded-xl accent-soft accent-text border text-xs font-bold min-h-[40px] inline-flex items-center justify-center gap-1.5"
                >
                  {copiedKey === 'link' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                  Invite Link
                </button>
              </div>

              {qrUrl && (
                <div className="pt-2 flex flex-col items-center gap-1.5">
                  <img
                    src={qrUrl}
                    alt="Scan to join club"
                    className="w-36 h-36 rounded-xl bg-white p-1.5 shadow"
                  />
                  <span className="text-[10px] text-zinc-400">
                    Scan or enter <strong className="text-zinc-200">{activeClub.id}</strong> on the other phone
                  </span>
                </div>
              )}
            </div>

            {pendingUploadsCount > 0 && (
              <div className="surface-card rounded-xl p-3 space-y-2 border border-sky-400/35">
                <div className="text-xs font-bold text-sky-300">
                  {pendingUploadsCount} offline {pendingUploadsCount === 1 ? 'session' : 'sessions'} queued for club
                </div>
                <p className="text-[11px] text-zinc-400">
                  Stored temporarily on this device and removed automatically as soon as uploaded to {activeClub.name}.
                </p>
                {onSyncPendingUploads && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onSyncPendingUploads()}
                    className="w-full py-2.5 rounded-xl bg-sky-400 text-zinc-950 font-bold text-xs min-h-[40px] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {busy ? 'Uploading...' : 'Upload Pending Games Now'}
                  </button>
                )}
              </div>
            )}

            {/* Push local games if user has un-synced local matches/players/practice */}
            {(localExtraPlayersCount > 0 ||
              localExtraMatchesCount > 0 ||
              localExtraPracticeCount > 0) && (
              <div className="surface-card rounded-xl p-3 space-y-2 border border-amber-500/35">
                <div className="text-xs font-bold text-amber-300">
                  Local history ready to merge
                </div>
                <p className="text-[11px] text-zinc-400">
                  Found {localExtraPlayersCount} player{localExtraPlayersCount === 1 ? '' : 's'},{' '}
                  {localExtraMatchesCount} match{localExtraMatchesCount === 1 ? '' : 'es'}, and{' '}
                  {localExtraPracticeCount} practice session{localExtraPracticeCount === 1 ? '' : 's'} on this phone not yet uploaded to {activeClub.name}.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onPushLocal()}
                  className="w-full py-2.5 rounded-xl bg-amber-400 text-zinc-950 font-bold text-xs min-h-[40px] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {busy ? 'Uploading...' : 'Push Local Players, Matches & Practice'}
                </button>
              </div>
            )}

            {/* Club Members */}
            <div className="surface-card rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-zinc-300">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 accent-text" />
                  Phones Connected ({members.length})
                </span>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {members.map((m) => (
                  <div
                    key={m.uid}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0d0d10] text-xs"
                  >
                    <span className="font-semibold text-white truncate">
                      {m.displayName}
                      {m.uid === deviceId ? ' (This phone)' : ''}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                          m.role === 'owner'
                            ? 'bg-amber-950/60 text-amber-300'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {m.role}
                      </span>
                      {m.role !== 'owner' && m.uid !== deviceId && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onRemoveMember(m.uid)}
                          title="Remove stale phone"
                          aria-label={`Remove ${m.displayName}`}
                          className="p-1 rounded-md text-zinc-400 hover:text-rose-400 hover:bg-rose-950/40 transition-colors disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {activeClub.ownerUid !== deviceId && (
                <div className="pt-1 border-t border-white/10 space-y-2">
                  {!confirmReclaim ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmReclaim(true)}
                      className="w-full py-2 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-200 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      Reinstalled? Claim Owner Phone Back
                    </button>
                  ) : (
                    <div className="rounded-lg bg-amber-950/40 border border-amber-400/35 p-2.5 space-y-2">
                      <p className="text-[11px] text-amber-100 leading-snug">
                        Switch this phone back to the original <strong>Owner</strong> slot and remove this duplicate member entry?
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmReclaim(false)}
                          className="px-3 py-1.5 rounded-lg surface-key text-[11px] font-bold text-zinc-300"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setConfirmReclaim(false);
                            void onReclaimOwner();
                          }}
                          className="flex-1 py-1.5 rounded-lg bg-amber-400 text-zinc-950 text-[11px] font-bold disabled:opacity-50"
                        >
                          {busy ? 'Restoring...' : 'Confirm Owner'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {!confirmLeave ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmLeave(true)}
                className="w-full py-2.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/45 text-xs font-bold text-rose-300 hover:text-rose-200 min-h-[42px] inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                Leave Club
              </button>
            ) : (
              <div className="rounded-xl bg-rose-950/45 border border-rose-500/50 p-3 space-y-2.5">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-rose-200">
                    Leave {activeClub.name}?
                  </div>
                  <p className="text-[11px] text-rose-100/80 leading-snug">
                    This phone will disconnect from this club and switch back to local stats. You can rejoin anytime from Your Clubs or with code{' '}
                    <span className="font-mono-stat font-bold text-white">{activeClub.id}</span>.
                    {pendingUploadsCount > 0
                      ? ` Note: ${pendingUploadsCount} queued offline ${pendingUploadsCount === 1 ? 'game' : 'games'} waiting to upload will be discarded.`
                      : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmLeave(false)}
                    className="px-3.5 py-2 rounded-lg surface-key text-xs font-bold text-zinc-200 min-h-[38px]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setConfirmLeave(false);
                      void onLeaveClub();
                    }}
                    className="flex-1 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold min-h-[38px] inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {busy ? 'Leaving...' : 'Leave Club'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {pendingClubId && (
              <div className="surface-inset rounded-2xl p-3.5 space-y-2.5 border border-amber-500/40">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300 uppercase tracking-wide">
                      <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                      {clubUnavailable ? 'Club Connection Issue' : 'Connecting to Your Club'}
                    </div>
                    <div className="text-sm font-black text-white uppercase tracking-tight truncate mt-0.5">
                      {savedClubs.find((c) => c.id === pendingClubId)?.name || pendingClubId}
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                      {clubUnavailable
                        ? 'Could not sync this club right now. Check your internet connection or try rejoining below.'
                        : 'Waiting for live club sync. Your membership is saved on this phone.'}
                    </p>
                  </div>
                  <span className="font-mono-stat text-xs font-black text-amber-300 shrink-0">
                    {pendingClubId}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onJoinClub(pendingClubId, phoneLabel)}
                    className="flex-1 py-2 rounded-xl bg-amber-400 text-zinc-950 text-xs font-bold min-h-[38px] disabled:opacity-45"
                  >
                    {busy ? 'Syncing...' : 'Retry Sync'}
                  </button>
                  {!confirmLeave ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmLeave(true)}
                      className="px-3.5 py-2 rounded-xl bg-rose-950/60 border border-rose-500/45 text-rose-300 text-xs font-bold min-h-[38px] inline-flex items-center gap-1.5 disabled:opacity-45"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Leave
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setConfirmLeave(false);
                        void onLeaveClub();
                      }}
                      className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold min-h-[38px] inline-flex items-center gap-1.5 disabled:opacity-45"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Confirm Leave
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="club-phone-label" className="text-[11px] font-semibold text-zinc-400 block">
                Your Phone Name (optional)
              </label>
              <input
                id="club-phone-label"
                type="text"
                value={phoneLabel}
                maxLength={30}
                onChange={(e) => setPhoneLabel(e.target.value)}
                placeholder="e.g. Flynn or Dad"
                className="w-full px-3 py-2.5 rounded-xl bg-[#0d0d10] border border-white/12 text-xs font-semibold text-white placeholder:text-zinc-500"
              />
            </div>

            {savedClubs.length > 0 && (
              <div className="surface-card rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-white uppercase tracking-wide">
                    Your Clubs ({savedClubs.length})
                  </div>
                  <span className="text-[10px] text-zinc-400">Tap Join to reconnect</span>
                </div>
                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {savedClubs.map((club) => {
                    const dateLabel =
                      club.lastConnectedAt > 0
                        ? new Date(club.lastConnectedAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })
                        : '';
                    return (
                      <div
                        key={club.id}
                        className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-[#0d0d10] border border-white/10"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-bold text-white truncate">
                              {club.name}
                            </span>
                            {club.isOwner && (
                              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-950/70 text-amber-300 shrink-0">
                                Owner
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-zinc-400 font-mono-stat mt-0.5">
                            {club.id}
                            {dateLabel ? ` · Last active ${dateLabel}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void onJoinClub(club.id, phoneLabel)}
                            className="px-3 py-1.5 rounded-lg accent-btn text-[11px] font-bold min-h-[34px] disabled:opacity-45"
                          >
                            {busy ? '...' : 'Join'}
                          </button>
                          {onRemoveSavedClub && club.id !== pendingClubId && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onRemoveSavedClub(club.id)}
                              title={`Remove ${club.name} from saved list`}
                              aria-label={`Remove ${club.name}`}
                              className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-950/40 transition-colors disabled:opacity-40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Join Existing Club */}
            <div className="surface-card rounded-xl p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-white uppercase tracking-wide">
                Join with Club Code
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="Enter code or paste invite link"
                  className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-[#0d0d10] border border-white/12 text-xs font-mono-stat uppercase text-white placeholder:normal-case placeholder:text-zinc-500"
                />
                <button
                  type="button"
                  disabled={busy || joinCode.trim().length < 4}
                  onClick={() => void onJoinClub(joinCode, phoneLabel)}
                  className="px-4 py-2.5 rounded-xl bg-sky-400 text-zinc-950 font-bold text-xs min-h-[42px] shrink-0 disabled:opacity-45"
                >
                  {busy ? '...' : 'Join'}
                </button>
              </div>
            </div>

            {/* Or Create New Club */}
            <div className="surface-card rounded-xl p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-white uppercase tracking-wide">
                Create a Shared Club
              </div>
              <input
                type="text"
                value={clubName}
                maxLength={40}
                onChange={(e) => setClubName(e.target.value)}
                placeholder="Club name (e.g. Wicksy House Darts)"
                className="w-full px-3 py-2.5 rounded-xl bg-[#0d0d10] border border-white/12 text-xs font-semibold text-white placeholder:text-zinc-500"
              />
              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={includeLocal}
                  onChange={(e) => setIncludeLocal(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)] rounded"
                />
                <span>Upload my current players, matches &amp; practice to this club</span>
              </label>
              <button
                type="button"
                disabled={busy || !clubName.trim()}
                onClick={() => void onCreateClub(clubName, phoneLabel, includeLocal)}
                className="w-full py-3 rounded-xl accent-btn font-bold text-xs min-h-[44px] inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                <Plus className="w-4 h-4" />
                {busy ? 'Creating Club...' : 'Create Shared Club'}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
