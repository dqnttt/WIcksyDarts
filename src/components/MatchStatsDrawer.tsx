import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { BarChart3, ChevronDown, ListOrdered, Scale, Users } from 'lucide-react';
import { formatGolfRel, getInitials, isMatchHandicapped } from '../engine';
import type {
  CricketMatchState,
  ExtraMatchState,
  GolfMatchState,
  KillerMatchState,
  MatchState,
  TurnLogEntry,
  X01MatchState,
} from '../types';
import { Modal } from './Modal';

interface MatchStatsDrawerProps {
  open: boolean;
  match: MatchState | null;
  focusPlayerId?: string | null;
  onClose: () => void;
}

const TurnRow: React.FC<{ turn: TurnLogEntry; index: number }> = ({ turn, index }) => (
  <div className="flex items-center justify-between gap-2 py-2 border-b border-white/[0.06] last:border-none">
    <div className="flex items-center gap-2 min-w-0">
      <span className="font-mono-stat text-[10px] text-zinc-500 w-5 shrink-0">
        {String(index + 1).padStart(2, '0')}
      </span>
      <span
        className="w-2 h-2 rounded-sm shrink-0"
        style={{ backgroundColor: turn.playerColor }}
      />
      <div className="min-w-0">
        <div className="text-xs font-bold text-white truncate">{turn.playerName}</div>
        <div className="font-mono-stat text-[10px] text-zinc-400 truncate">
          {turn.darts.length > 0 ? turn.darts.join(' · ') : '—'}
          {turn.note ? ` · ${turn.note}` : ''}
        </div>
      </div>
    </div>
    <div className="text-right shrink-0">
      <div
        className={`font-display text-xl font-black leading-none tabular-nums ${
          turn.isBust
            ? 'text-rose-400'
            : turn.isCheckout
              ? 'text-amber-300'
              : 'text-white'
        }`}
      >
        {turn.isBust ? 'BUST' : turn.total}
      </div>
      {typeof turn.remaining === 'number' && (
        <div className="font-mono-stat text-[10px] text-zinc-400 mt-0.5">
          {turn.isCheckout ? 'OUT' : `${turn.remaining} left`}
        </div>
      )}
    </div>
  </div>
);

export const MatchStatsDrawer: React.FC<MatchStatsDrawerProps> = ({
  open,
  match,
  focusPlayerId,
  onClose,
}) => {
  const [tab, setTab] = useState<'stats' | 'legs'>('stats');
  const [expandedLeg, setExpandedLeg] = useState<number | null>(null);

  if (!match) return null;

  const isX01 = match.mode === 'x01';
  const x01 = isX01 ? (match as X01MatchState) : null;
  const currentTurns: TurnLogEntry[] = isX01
    ? x01?.currentLegTurns ?? []
    : match.mode === 'golf'
      ? []
      : (match as CricketMatchState | KillerMatchState | ExtraMatchState).turnHistory ?? [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Live Match Stats"
      subtitle={isX01 ? 'Averages, checkouts & leg-by-leg breakdown' : 'In-match breakdown & turn log'}
    >
      <div className="space-y-3.5 max-h-[70vh] flex flex-col">
        {isMatchHandicapped(match) && (
          <div className="rounded-xl bg-amber-950/45 border border-amber-400/40 px-3 py-2 flex items-center gap-2 shrink-0">
            <Scale className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="text-[11px] font-bold text-amber-200 leading-tight">
              Handicapped match · Excluded from records &amp; stats
            </span>
          </div>
        )}
        <div className="grid grid-cols-2 gap-1 surface-inset p-1 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setTab('stats')}
            className={`py-2 rounded-lg text-xs font-bold min-h-[36px] inline-flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'stats' ? 'accent-btn' : 'text-zinc-400'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Summary
          </button>
          <button
            type="button"
            onClick={() => setTab('legs')}
            className={`py-2 rounded-lg text-xs font-bold min-h-[36px] inline-flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'legs' ? 'accent-btn' : 'text-zinc-400'
            }`}
          >
            <ListOrdered className="w-3.5 h-3.5" />
            {isX01 ? `Legs (${(x01?.legHistory?.length ?? 0) + 1})` : 'Turn Log'}
          </button>
        </div>

        <div className="overflow-y-auto space-y-3 pr-0.5 flex-1">
          {tab === 'stats' ? (
            <>
              {match.mode === 'x01' &&
                (match as X01MatchState).players.map((p) => {
                  const avg3 = p.dartsThrown > 0 ? ((p.totalPointsScored / p.dartsThrown) * 3).toFixed(1) : '0.0';
                  const f9 = p.first9Darts > 0 ? ((p.first9Points / p.first9Darts) * 3).toFixed(1) : '0.0';
                  const highlighted = focusPlayerId === p.id;
                  return (
                    <div
                      key={p.id}
                      className={`rounded-xl p-3.5 border space-y-2.5 ${
                        highlighted ? 'surface-card-active' : 'surface-inset'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 hairline-b">
                        <div className="flex items-center gap-2 min-w-0">
                          <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center font-display text-base font-black text-white shrink-0"
                            style={{ backgroundColor: p.color }}
                          >
                            {getInitials(p.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-white truncate">{p.name}</div>
                            {p.teamMembers && p.teamMembers.length > 0 && (
                              <div className="inline-flex items-center gap-1 text-[10px] text-zinc-400">
                                <Users className="w-3 h-3" />
                                {p.teamMembers.map((m) => m.name).join(' & ')}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-display text-2xl font-black text-white leading-none tabular-nums">
                            {p.score}
                          </div>
                          <div className="text-[10px] text-zinc-400">
                            Start {p.startScore ?? (match as X01MatchState).startScore}
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-center">
                        <div>
                          <div className="text-[10px] text-zinc-400">3-Dart</div>
                          <div className="font-mono-stat text-sm font-bold accent-text">{avg3}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-zinc-400">First 9</div>
                          <div className="font-mono-stat text-sm font-bold text-white">{f9}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-zinc-400">High</div>
                          <div className="font-mono-stat text-sm font-bold text-white">{p.bestTurn}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-zinc-400">Darts</div>
                          <div className="font-mono-stat text-sm font-bold text-white">{p.legDartsThrown}</div>
                        </div>
                      </div>
                      <div className="grid grid-cols-5 gap-1 pt-1.5 hairline-t text-center text-[10px]">
                        <div>
                          <span className="text-zinc-500 block">180</span>
                          <span className="font-mono-stat font-bold text-amber-300">{p.c180}</span>
                        </div>
                        <div>
                          <span className="text-zinc-500 block">140+</span>
                          <span className="font-mono-stat font-bold text-white">{p.c140}</span>
                        </div>
                        <div>
                          <span className="text-zinc-500 block">100+</span>
                          <span className="font-mono-stat font-bold text-white">{p.c100}</span>
                        </div>
                        <div>
                          <span className="text-zinc-500 block">60+</span>
                          <span className="font-mono-stat font-bold text-white">{p.c60}</span>
                        </div>
                        <div>
                          <span className="text-zinc-500 block">Bust</span>
                          <span className="font-mono-stat font-bold text-rose-400">{p.busts}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}

              {match.mode === 'cricket' &&
                (match as CricketMatchState).players.map((p) => {
                  const mpr = p.rounds > 0 ? (p.totalMarks / p.rounds).toFixed(2) : '0.00';
                  return (
                    <div key={p.id} className="surface-inset rounded-xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-white">{p.name}</span>
                        <span className="font-display text-2xl font-black accent-text tabular-nums">
                          {p.points} pts
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-center text-[10px]">
                        <div><span className="text-zinc-400 block">MPR</span><span className="font-mono-stat text-sm font-bold text-white">{mpr}</span></div>
                        <div><span className="text-zinc-400 block">Marks</span><span className="font-mono-stat text-sm font-bold text-white">{p.totalMarks}</span></div>
                        <div><span className="text-zinc-400 block">Trp</span><span className="font-mono-stat text-sm font-bold text-amber-300">{p.triples}</span></div>
                        <div><span className="text-zinc-400 block">Bulls</span><span className="font-mono-stat text-sm font-bold text-rose-300">{p.bulls}/{p.singleBulls}</span></div>
                      </div>
                    </div>
                  );
                })}

              {match.mode === 'golf' &&
                (match as GolfMatchState).players.map((p) => {
                  const done = p.holes.filter((v) => v !== null).length;
                  const aces = p.holes.filter((v) => v === 1).length;
                  const birdies = p.holes.filter((v) => v === 2).length;
                  const pars = p.holes.filter((v) => v === 3).length;
                  return (
                    <div key={p.id} className="surface-inset rounded-xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-white">{p.name}</span>
                        <span className="font-display text-2xl font-black accent-text tabular-nums">
                          {p.totalStrokes} ({done === 0 ? 'E' : formatGolfRel(p.totalStrokes - done * 3)})
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-center text-[10px]">
                        <div><span className="text-zinc-400 block">Holes</span><span className="font-mono-stat text-sm font-bold text-white">{done}/18</span></div>
                        <div><span className="text-zinc-400 block">Aces</span><span className="font-mono-stat text-sm font-bold text-amber-300">{aces}</span></div>
                        <div><span className="text-zinc-400 block">Birdie</span><span className="font-mono-stat text-sm font-bold accent-text">{birdies}</span></div>
                        <div><span className="text-zinc-400 block">Par</span><span className="font-mono-stat text-sm font-bold text-white">{pars}</span></div>
                      </div>
                    </div>
                  );
                })}

              {match.mode === 'killer' &&
                (match as KillerMatchState).players.map((p) => (
                  <div key={p.id} className="surface-inset rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-white">
                        {p.name} <span className="text-amber-300 font-mono-stat">#{p.targetNum}</span>
                      </span>
                      <span className="text-xs font-bold text-rose-400 tabular-nums">
                        {p.lives} / {p.startLives ?? (match as KillerMatchState).startLives} lives
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center text-[10px]">
                      <div><span className="text-zinc-400 block">Kills</span><span className="font-mono-stat text-sm font-bold text-white">{p.kills}</span></div>
                      <div><span className="text-zinc-400 block">Elims</span><span className="font-mono-stat text-sm font-bold accent-text">{p.eliminations}</span></div>
                      <div><span className="text-zinc-400 block">Self Hits</span><span className="font-mono-stat text-sm font-bold text-rose-400">{p.selfHits}</span></div>
                    </div>
                  </div>
                ))}

              {['clock', 'shanghai', 'bobs27', 'bermuda', 'scram'].includes(match.mode) &&
                (match as ExtraMatchState).players.map((p) => (
                  <div key={p.id} className="surface-inset rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-white">{p.name}</span>
                      <span className="font-display text-2xl font-black accent-text tabular-nums">
                        {match.mode === 'clock' ? `Step ${Math.min(p.clockStep, 21)}` : `${p.score} pts`}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2 text-center text-[10px]">
                      <div><span className="text-zinc-400 block">Darts</span><span className="font-mono-stat text-sm font-bold text-white">{p.dartsThrown}</span></div>
                      <div><span className="text-zinc-400 block">Hits</span><span className="font-mono-stat text-sm font-bold text-white">{p.targetHits || 0}</span></div>
                      <div><span className="text-zinc-400 block">Dbl/Trp</span><span className="font-mono-stat text-sm font-bold text-amber-300">{p.doublesHit || 0}/{p.triplesHit || 0}</span></div>
                      <div><span className="text-zinc-400 block">Miss Rd</span><span className="font-mono-stat text-sm font-bold text-rose-400">{p.missRounds || 0}</span></div>
                    </div>
                  </div>
                ))}
            </>
          ) : (
            <div className="space-y-3">
              {/* Current Leg / Active Turns */}
              <div className="surface-inset rounded-xl p-3">
                <div className="flex items-center justify-between pb-2 hairline-b">
                  <span className="text-xs font-bold accent-text">
                    {isX01 ? `Current Leg · Set ${x01!.currentSet}, Leg ${x01!.currentLeg}` : 'Recent Turns'}
                  </span>
                  <span className="font-mono-stat text-[10px] text-zinc-400">
                    {currentTurns.length} turn{currentTurns.length === 1 ? '' : 's'}
                  </span>
                </div>
                {currentTurns.length === 0 ? (
                  <div className="text-xs text-zinc-500 text-center py-5">
                    {match.mode === 'golf'
                      ? 'Golf hole-by-hole scores are shown on the live scorecard.'
                      : 'Complete a turn to see dart-by-dart history here.'}
                  </div>
                ) : (
                  <div className="mt-1">
                    {[...currentTurns].reverse().map((turn, idx) => (
                      <TurnRow key={`curr_${idx}`} turn={turn} index={currentTurns.length - 1 - idx} />
                    ))}
                  </div>
                )}
              </div>

              {/* Completed X01 Legs Breakdown */}
              {isX01 && (x01?.legHistory?.length ?? 0) > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-zinc-400 px-0.5">
                    Completed Legs
                  </div>
                  {[...(x01!.legHistory ?? [])].reverse().map((leg, i) => {
                    const keyIdx = (x01!.legHistory!.length - 1) - i;
                    const isOpen = expandedLeg === keyIdx;
                    return (
                      <div key={`leg_${leg.setNumber}_${leg.legNumber}_${i}`} className="surface-inset rounded-xl overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setExpandedLeg(isOpen ? null : keyIdx)}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              Set {leg.setNumber} · Leg {leg.legNumber} — {leg.winnerName}
                            </div>
                            <div className="font-mono-stat text-[10px] text-zinc-400 mt-0.5">
                              {leg.darts} darts · {leg.checkout} out ({leg.checkoutLabel})
                            </div>
                          </div>
                          <ChevronDown
                            className={`w-4 h-4 text-zinc-400 transition-transform shrink-0 ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            className="px-3 pb-2.5 pt-1 border-t border-white/[0.06]"
                          >
                            {leg.turns.map((t, ti) => (
                              <TurnRow key={`l_${i}_t_${ti}`} turn={t} index={ti} />
                            ))}
                          </motion.div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
