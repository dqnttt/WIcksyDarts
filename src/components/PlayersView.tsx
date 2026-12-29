import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Award, BarChart2, ChevronDown, ChevronUp, Pencil, Plus, Smartphone, Trash2 } from 'lucide-react';
import { getUnlockedBadgeCount } from '../achievements';
import { getInitials } from '../engine';
import type { HeatmapFilterMode, MatchHistoryItem, PlayerProfile, PreferredDouble } from '../types';
import { BadgesModal } from './BadgesModal';
import { PlayerDetailModal } from './PlayerDetailModal';

interface PlayersViewProps {
  players: PlayerProfile[];
  history: MatchHistoryItem[];
  defaultPlayerId?: string;
  onSetDefaultPlayer?: (playerId: string) => void;
  clubName?: string | null;
  clubCode?: string | null;
  onOpenClubSync?: () => void;
  onAddPlayer: () => void;
  onEditPlayer: (player: PlayerProfile) => void;
  onDeletePlayer: (player: PlayerProfile) => void;
  canDeletePlayer?: boolean;
  deletedCount?: number;
  onOpenTrash?: () => void;
  onMovePlayer?: (playerId: string, dir: -1 | 1) => void;
  onUpdatePreferredDouble: (playerId: string, pref: PreferredDouble) => void;
  onClearPlayerHeatmap: (playerId: string, mode: HeatmapFilterMode) => void;
}

export const PlayersView: React.FC<PlayersViewProps> = ({
  players,
  history,
  defaultPlayerId,
  onSetDefaultPlayer,
  clubName,
  clubCode: _clubCode,
  onOpenClubSync: _onOpenClubSync,
  onAddPlayer,
  onEditPlayer,
  onDeletePlayer,
  canDeletePlayer = true,
  deletedCount = 0,
  onOpenTrash,
  onMovePlayer,
  onUpdatePreferredDouble,
  onClearPlayerHeatmap,
}) => {
  const [detailPlayerId, setDetailPlayerId] = useState<string | null>(null);
  const [badgesPlayer, setBadgesPlayer] = useState<PlayerProfile | null>(null);

  const detailPlayer = detailPlayerId
    ? players.find((p) => p.id === detailPlayerId) ?? null
    : null;

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 pt-1">
        <div>
          <h1 className="font-display text-5xl font-black uppercase tracking-tight text-white leading-[0.88]">
            Players
          </h1>
          <p className="text-xs text-zinc-400 mt-1 font-mono-stat">
            {players.length} {players.length === 1 ? 'profile' : 'profiles'} {clubName ? 'synced' : 'saved'}
            {players.length > 1 && onMovePlayer ? ' · order applies app-wide' : ''}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenTrash && deletedCount > 0 && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={onOpenTrash}
              aria-label="Open recently deleted players"
              className="px-3 py-2.5 rounded-xl bg-amber-950/35 border border-amber-500/40 text-amber-200 font-bold text-xs inline-flex items-center gap-1.5 min-h-[42px]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Bin ({deletedCount})
            </motion.button>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onAddPlayer}
            className="px-4 py-2.5 rounded-xl accent-btn font-bold text-xs inline-flex items-center gap-1.5 min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            Add Player
          </motion.button>
        </div>
      </div>

      <div className="space-y-3">
        {players.map((p, idx) => {
          const winRate = p.gamesPlayed > 0 ? Math.round((p.wins / p.gamesPlayed) * 100) : 0;
          const x01Avg =
            p.stats.x01.overall.darts > 0
              ? ((p.stats.x01.overall.points / p.stats.x01.overall.darts) * 3).toFixed(1)
              : '0.0';
          const badgeStats = getUnlockedBadgeCount(p, history);
          const prefLabel =
            p.preferredDouble && p.preferredDouble !== 'any' ? p.preferredDouble : 'Standard';

          return (
            <motion.div
              key={p.id}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                layout: { type: 'spring', stiffness: 420, damping: 32 },
                delay: idx * 0.03,
                duration: 0.2,
              }}
              className="surface-card rounded-2xl p-4 space-y-3"
            >
              {((players.length > 1 && onMovePlayer) || onSetDefaultPlayer) && (
                <div className="flex items-center justify-between gap-2 pb-2 hairline-b">
                  <div className="flex items-center gap-2 min-w-0">
                    {players.length > 1 && onMovePlayer && (
                      <span className="font-mono-stat text-[11px] font-bold text-zinc-500 tabular-nums">
                        #{String(idx + 1).padStart(2, '0')}
                      </span>
                    )}
                    {onSetDefaultPlayer && (
                      <button
                        type="button"
                        onClick={() => onSetDefaultPlayer(p.id)}
                        aria-label={
                          defaultPlayerId === p.id
                            ? `${p.name} is this phone's default player`
                            : `Set ${p.name} as this phone's default player`
                        }
                        className={`px-2 py-1 rounded-md border text-[10px] font-bold inline-flex items-center gap-1 min-h-[28px] shrink-0 whitespace-nowrap transition-colors ${
                          defaultPlayerId === p.id
                            ? 'accent-soft accent-text border-current/40'
                            : 'bg-white/[0.04] text-zinc-400 hover:text-white border-white/[0.08]'
                        }`}
                      >
                        <Smartphone className="w-3 h-3 shrink-0" />
                        {defaultPlayerId === p.id ? 'This phone' : 'Set as my phone'}
                      </button>
                    )}
                  </div>
                  {players.length > 1 && onMovePlayer && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMovePlayer(p.id, -1)}
                        aria-label={`Move ${p.name} up`}
                        className="w-8 h-7 rounded-lg surface-key text-zinc-300 hover:text-white disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition-colors"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === players.length - 1}
                        onClick={() => onMovePlayer(p.id, 1)}
                        aria-label={`Move ${p.name} down`}
                        className="w-8 h-7 rounded-lg surface-key text-zinc-300 hover:text-white disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition-colors"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center font-display text-xl font-black text-white shrink-0"
                  style={{ backgroundColor: p.color }}
                >
                  {getInitials(p.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none truncate">
                    {p.name}
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1 font-mono-stat truncate">
                    {p.wins}W/{p.gamesPlayed}G · {winRate}% · Out:{' '}
                    <span className="accent-text font-semibold">{prefLabel}</span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 divide-x divide-white/[0.08] py-2.5 hairline-t hairline-b">
                <div className="pr-3">
                  <div className="text-[11px] text-zinc-400">X01 Avg</div>
                  <div className="font-mono-stat text-2xl font-bold text-white mt-0.5 leading-tight">
                    {x01Avg}
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-[11px] text-zinc-400">180s</div>
                  <div className="font-mono-stat text-2xl font-bold text-white mt-0.5 leading-tight">
                    {p.stats.x01.overall.c180}
                  </div>
                </div>
                <div className="pl-3">
                  <div className="text-[11px] text-zinc-400">Best Out</div>
                  <div className="font-mono-stat text-2xl font-bold text-white mt-0.5 leading-tight">
                    {p.stats.x01.overall.bestCheckout > 0 ? p.stats.x01.overall.bestCheckout : '-'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setDetailPlayerId(p.id)}
                  className="flex-1 py-2.5 px-2.5 rounded-xl accent-soft accent-text border font-bold text-xs min-h-[42px] inline-flex items-center justify-center gap-1.5"
                >
                  <BarChart2 className="w-3.5 h-3.5" />
                  Stats
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setBadgesPlayer(p)}
                  className="flex-1 py-2.5 px-2.5 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-300 font-bold text-xs min-h-[42px] inline-flex items-center justify-center gap-1.5 font-mono-stat"
                >
                  <Award className="w-3.5 h-3.5" />
                  {badgeStats.unlocked}/{badgeStats.total}
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={() => onEditPlayer(p)}
                  aria-label={`Edit ${p.name}`}
                  className="min-w-[42px] min-h-[42px] rounded-xl surface-key text-zinc-200 flex items-center justify-center"
                >
                  <Pencil className="w-4 h-4" />
                </motion.button>
                {players.length > 1 && canDeletePlayer && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => onDeletePlayer(p)}
                    aria-label={`Delete ${p.name}`}
                    className="min-w-[42px] min-h-[42px] rounded-xl bg-rose-950/45 border border-rose-800/50 text-rose-300 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </motion.button>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      <PlayerDetailModal
        player={detailPlayer}
        history={history}
        onClose={() => setDetailPlayerId(null)}
        onUpdatePreferredDouble={onUpdatePreferredDouble}
        onClearPlayerHeatmap={onClearPlayerHeatmap}
        onOpenBadges={(p) => setBadgesPlayer(p)}
      />

      <BadgesModal
        player={badgesPlayer}
        history={history}
        onClose={() => setBadgesPlayer(null)}
      />
    </div>
  );
};
