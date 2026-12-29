import React, { useEffect, useState } from 'react';
import { Clock, Lock, RotateCcw, Trash2, Trophy, Users } from 'lucide-react';
import { getInitials } from '../engine';
import { TRASH_RETENTION_DAYS, TRASH_RETENTION_MS } from '../storage';
import type { TrashedMatchItem, TrashedPlayerItem } from '../types';
import { Modal } from './Modal';

interface RecentlyDeletedModalProps {
  open: boolean;
  initialScope?: 'matches' | 'players';
  matches: TrashedMatchItem[];
  players: TrashedPlayerItem[];
  isClubMode?: boolean;
  canManage?: boolean;
  onClose: () => void;
  onRestoreMatch: (id: string) => void;
  onDeleteMatchForever: (id: string) => void;
  onRestorePlayer: (id: string) => void;
  onDeletePlayerForever: (id: string) => void;
  onEmptyTrash: () => void;
}

function getDaysRemaining(deletedAt: number): number {
  const remainingMs = TRASH_RETENTION_MS - (Date.now() - deletedAt);
  return Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

function formatDeletedDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export const RecentlyDeletedModal: React.FC<RecentlyDeletedModalProps> = ({
  open,
  initialScope = 'matches',
  matches,
  players,
  isClubMode = false,
  canManage = true,
  onClose,
  onRestoreMatch,
  onDeleteMatchForever,
  onRestorePlayer,
  onDeletePlayerForever,
  onEmptyTrash,
}) => {
  const [scope, setScope] = useState<'matches' | 'players'>(initialScope);
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  useEffect(() => {
    if (open) {
      setScope(initialScope);
      setConfirmEmpty(false);
    }
  }, [open, initialScope]);

  const totalCount = matches.length + players.length;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Recently Deleted"
      subtitle={`Items stay here for ${TRASH_RETENTION_DAYS} days before expiring`}
    >
      <div className="space-y-4">
        {isClubMode && !canManage && (
          <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] px-3 py-2 flex items-center gap-2 text-xs text-zinc-400">
            <Lock className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
            <span>Only the club leader can restore or permanently delete items.</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-1 surface-inset p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setScope('matches')}
            className={`py-2 rounded-lg text-xs font-bold min-h-[38px] inline-flex items-center justify-center gap-1.5 transition-colors ${
              scope === 'matches' ? 'accent-btn' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            Matches ({matches.length})
          </button>
          <button
            type="button"
            onClick={() => setScope('players')}
            className={`py-2 rounded-lg text-xs font-bold min-h-[38px] inline-flex items-center justify-center gap-1.5 transition-colors ${
              scope === 'players' ? 'accent-btn' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Players ({players.length})
          </button>
        </div>

        {scope === 'matches' ? (
          matches.length === 0 ? (
            <div className="surface-inset rounded-xl p-6 text-center text-xs text-zinc-500">
              No deleted matches waiting to expire.
            </div>
          ) : (
            <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-0.5">
              {matches.map(({ item, deletedAt }) => {
                const daysLeft = getDaysRemaining(deletedAt);
                const urgent = daysLeft <= 5;
                return (
                  <div
                    key={item.id}
                    className="surface-inset rounded-xl p-3 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold accent-text truncate">
                          {item.title} · {item.date}
                        </div>
                        <div className="font-display text-lg font-extrabold uppercase tracking-tight text-white leading-tight truncate mt-0.5">
                          {item.winnerName}
                        </div>
                        <div className="text-[10px] text-zinc-500 font-mono-stat mt-0.5">
                          Deleted {formatDeletedDate(deletedAt)}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold font-mono-stat shrink-0 ${
                          urgent
                            ? 'bg-rose-950/60 border border-rose-500/40 text-rose-300'
                            : 'bg-white/[0.05] border border-white/[0.1] text-zinc-300'
                        }`}
                      >
                        <Clock className="w-2.5 h-2.5" />
                        {daysLeft}d left
                      </span>
                    </div>

                    {canManage && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onRestoreMatch(item.id)}
                          className="flex-1 py-2 px-3 rounded-lg accent-soft accent-text border font-bold text-xs min-h-[36px] inline-flex items-center justify-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMatchForever(item.id)}
                          className="py-2 px-3 rounded-lg bg-rose-950/50 border border-rose-800/50 text-rose-300 font-bold text-xs min-h-[36px] inline-flex items-center justify-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : players.length === 0 ? (
          <div className="surface-inset rounded-xl p-6 text-center text-xs text-zinc-500">
            No deleted players waiting to expire.
          </div>
        ) : (
          <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-0.5">
            {players.map(({ player, deletedAt }) => {
              const daysLeft = getDaysRemaining(deletedAt);
              const urgent = daysLeft <= 5;
              return (
                <div
                  key={player.id}
                  className="surface-inset rounded-xl p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center font-display text-base font-black text-white shrink-0"
                        style={{ backgroundColor: player.color }}
                      >
                        {getInitials(player.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-lg font-extrabold uppercase tracking-tight text-white leading-tight truncate">
                          {player.name}
                        </div>
                        <div className="text-[10px] text-zinc-500 font-mono-stat">
                          Deleted {formatDeletedDate(deletedAt)}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold font-mono-stat shrink-0 ${
                        urgent
                          ? 'bg-rose-950/60 border border-rose-500/40 text-rose-300'
                          : 'bg-white/[0.05] border border-white/[0.1] text-zinc-300'
                      }`}
                    >
                      <Clock className="w-2.5 h-2.5" />
                      {daysLeft}d left
                    </span>
                  </div>

                  {canManage && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onRestorePlayer(player.id)}
                        className="flex-1 py-2 px-3 rounded-lg accent-soft accent-text border font-bold text-xs min-h-[36px] inline-flex items-center justify-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePlayerForever(player.id)}
                        className="py-2 px-3 rounded-lg bg-rose-950/50 border border-rose-800/50 text-rose-300 font-bold text-xs min-h-[36px] inline-flex items-center justify-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {canManage && totalCount > 0 && (
          <div className="pt-2 hairline-t">
            {confirmEmpty ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmEmpty(false)}
                  className="flex-1 py-2.5 rounded-xl surface-key text-white font-bold text-xs min-h-[40px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmEmpty(false);
                    onEmptyTrash();
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs min-h-[40px]"
                >
                  Confirm Empty ({totalCount})
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmEmpty(true)}
                className="w-full py-2.5 rounded-xl bg-rose-950/40 border border-rose-800/50 text-rose-300 font-bold text-xs min-h-[40px] inline-flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Empty Recently Deleted ({totalCount})
              </button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
