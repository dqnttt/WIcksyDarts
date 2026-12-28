import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronRight, Crown, Plus, Target, Trophy } from 'lucide-react';
import { getCamdenEditions, getCamdenLeaderboard } from '../camden';
import type { MatchHistoryItem, PlayerProfile } from '../types';
import { EditMatchModal } from './EditMatchModal';
import { MatchDetailModal } from './MatchDetailModal';

interface ChampionshipHallProps {
  history: MatchHistoryItem[];
  players: PlayerProfile[];
  onLogPastGame: () => void;
  canEditMatch?: (item: MatchHistoryItem) => boolean;
  onEditMatch?: (original: MatchHistoryItem, updated: MatchHistoryItem) => void;
  canDeleteMatch?: (item: MatchHistoryItem) => boolean;
  onDeleteMatch?: (item: MatchHistoryItem) => void;
}

export const ChampionshipHall: React.FC<ChampionshipHallProps> = ({
  history,
  players,
  onLogPastGame,
  canEditMatch,
  onEditMatch,
  canDeleteMatch,
  onDeleteMatch,
}) => {
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const selected = selectedMatchId ? history.find((m) => m.id === selectedMatchId) ?? null : null;
  const editingMatch = editingMatchId ? history.find((m) => m.id === editingMatchId) ?? null : null;

  const editions = useMemo(() => getCamdenEditions(history, players), [history, players]);
  const leaderboard = useMemo(() => getCamdenLeaderboard(editions), [editions]);
  const reigning = editions[0] ?? null;

  return (
    <div className="space-y-4">
      {/* Regal Hero Banner */}
      <section className="rounded-2xl p-4 border border-amber-400/35 bg-gradient-to-br from-amber-950/55 via-[#171410] to-[#0f0f12] space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Crown className="w-3.5 h-3.5" />
              <span>Championship Hall</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-black uppercase tracking-tight text-white leading-[0.92] mt-1">
              The Camden Classic
            </h2>
            <p className="text-[11px] text-zinc-400 mt-1">
              501 Double Out · 251 Single Out → Bullseye
            </p>
          </div>
          <button
            type="button"
            onClick={onLogPastGame}
            className="px-3 py-2 rounded-xl bg-amber-400 text-zinc-950 font-bold text-xs min-h-[38px] inline-flex items-center gap-1 shrink-0 active:scale-95 transition-transform"
          >
            <Plus className="w-3.5 h-3.5" />
            Log Past
          </button>
        </div>

        {reigning ? (
          <button
            type="button"
            onClick={() => setSelectedMatchId(reigning.match.id)}
            className="w-full rounded-xl bg-black/35 border border-amber-400/30 p-3 flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-transform"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-amber-400/18 border border-amber-400/45 flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5 text-amber-300" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Reigning Champion · {reigning.year}
                </div>
                <div className="font-display text-2xl font-black uppercase tracking-tight text-white leading-none truncate mt-0.5">
                  {reigning.winnerName}
                </div>
                <div className="text-[11px] text-zinc-300 mt-1 truncate">
                  {reigning.winnerTier === '251' ? '251 · Single → Bull' : '501 · Double Out'} ·{' '}
                  {reigning.finishDart}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-amber-300 shrink-0" />
          </button>
        ) : (
          <div className="rounded-xl bg-black/30 border border-white/[0.08] p-4 text-center space-y-2">
            <p className="text-xs text-zinc-300 font-semibold">
              No Camden Classic champions crowned yet.
            </p>
            <p className="text-[11px] text-zinc-500">
              Play a live tournament from the Play tab or tap <strong className="text-amber-300">Log Past</strong> to record this year&apos;s winner.
            </p>
          </div>
        )}
      </section>

      {/* All-Time Title Leaderboard */}
      {leaderboard.length > 0 && (
        <section className="surface-card rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between pb-2 hairline-b">
            <h3 className="font-display text-xl font-extrabold uppercase tracking-tight text-white leading-none">
              Roll of Honour
            </h3>
            <span className="font-mono-stat text-[11px] text-zinc-400">
              {editions.length} edition{editions.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="divide-y divide-white/[0.07]">
            {leaderboard.map((leader, idx) => (
              <div
                key={leader.playerId || leader.name}
                className="py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono-stat text-xs font-black w-5 text-center shrink-0 ${
                      idx === 0 ? 'text-amber-300' : 'text-zinc-500'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: leader.color }}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">{leader.name}</div>
                    <div className="text-[10px] font-mono-stat text-zinc-400">
                      {leader.years.join(', ')}
                    </div>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1 font-display text-xl font-black text-amber-300 tabular-nums shrink-0">
                  <Trophy className="w-3.5 h-3.5" />
                  {leader.titles}×
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Past Editions List */}
      {editions.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="font-display text-xl font-extrabold uppercase tracking-tight text-white leading-none">
              Past Champions
            </h3>
            <span className="text-[11px] text-zinc-500">Tap any year for match stats</span>
          </div>
          <div className="space-y-2">
            {editions.map((ed, idx) => {
              const ws = ed.match.perPlayerStats?.[ed.winnerId] || {};
              const darts = Number(ws.dartsThrown) || 0;
              const pts = Number(ws.totalPointsScored) || 0;
              const avg3 = darts > 0 ? ((pts / darts) * 3).toFixed(1) : null;
              const high = Number(ws.bestCheckout) || Number(ws.highestTurn) || 0;

              return (
                <motion.button
                  key={ed.match.id}
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(0.24, idx * 0.03) }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setSelectedMatchId(ed.match.id)}
                  className="w-full text-left surface-card rounded-2xl p-3.5 border border-amber-400/20 hover:border-amber-400/45 transition-colors flex items-center gap-3"
                >
                  <div className="w-14 h-14 rounded-xl bg-amber-950/50 border border-amber-400/35 flex flex-col items-center justify-center shrink-0">
                    <span className="font-display text-2xl font-black text-amber-300 leading-none tabular-nums">
                      {ed.year}
                    </span>
                    {ed.isManualEntry && (
                      <span className="text-[8px] font-bold uppercase tracking-wide text-zinc-400 mt-0.5">
                        Logged
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: ed.winnerColor }}
                      />
                      <span className="font-display text-2xl font-black uppercase tracking-tight text-white leading-none truncate">
                        {ed.winnerName}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-400">
                      <span
                        className={
                          ed.winnerTier === '251' ? 'text-amber-300 font-bold' : 'accent-text font-bold'
                        }
                      >
                        {ed.winnerTier === '251' ? '251 S→BULL' : '501 DO'}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-zinc-200 font-mono-stat font-semibold">
                        <Target className="w-3 h-3 text-amber-400" />
                        {ed.finishDart}
                      </span>
                      {avg3 && <span className="font-mono-stat">Avg {avg3}</span>}
                      {high > 0 && <span className="font-mono-stat">Out/Hi {high}</span>}
                      <span className="font-mono-stat">{ed.participantCount} players</span>
                    </div>
                  </div>

                  <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                </motion.button>
              );
            })}
          </div>
        </section>
      )}

      <MatchDetailModal
        match={selected}
        players={players}
        onClose={() => setSelectedMatchId(null)}
        canEdit={canEditMatch}
        onEdit={
          onEditMatch
            ? (item) => {
                setSelectedMatchId(null);
                setEditingMatchId(item.id);
              }
            : undefined
        }
        canDelete={canDeleteMatch}
        onDelete={onDeleteMatch}
      />
      {onEditMatch && (
        <EditMatchModal
          match={editingMatch}
          players={players}
          onClose={() => setEditingMatchId(null)}
          onSave={onEditMatch}
        />
      )}
    </div>
  );
};
