import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Award, Crosshair, Flame, Target, Trophy } from 'lucide-react';
import { getUnlockedBadgeCount } from '../achievements';
import { ALL_DOUBLE_OPTIONS } from '../checkouts';
import { X01_VARIANTS } from '../constants';
import { computeExtraModeStats, formatGolfRel } from '../engine';
import type { HeatmapFilterMode, MatchHistoryItem, PlayerProfile, PreferredDouble } from '../types';
import { DartboardHeatmap } from './DartboardHeatmap';
import { Modal } from './Modal';

interface PlayerDetailModalProps {
  player: PlayerProfile | null;
  history: MatchHistoryItem[];
  onClose: () => void;
  onUpdatePreferredDouble: (playerId: string, pref: PreferredDouble) => void;
  onClearPlayerHeatmap: (playerId: string, mode: HeatmapFilterMode) => void;
  onOpenBadges: (player: PlayerProfile) => void;
}

type DetailTab = 'overview' | 'x01' | 'modes' | 'heatmap';

export const PlayerDetailModal: React.FC<PlayerDetailModalProps> = ({
  player,
  history,
  onClose,
  onUpdatePreferredDouble,
  onClearPlayerHeatmap,
  onOpenBadges,
}) => {
  const [tab, setTab] = useState<DetailTab>('overview');

  const analytics = useMemo(() => {
    if (!player) return null;

    // Recent form & win streaks from history
    const playedMatches = history
      .filter((m) => m.participantIds.includes(player.id))
      .sort((a, b) => a.timestamp - b.timestamp);

    let bestStreak = 0;
    let run = 0;
    playedMatches.forEach((m) => {
      if (m.winnerId === player.id) {
        run += 1;
        if (run > bestStreak) bestStreak = run;
      } else {
        run = 0;
      }
    });
    const currentStreak = run;
    const recent5 = [...playedMatches].slice(-5).reverse();

    // Hitmap precision breakdown
    const hm = player.stats.heatmap?.hitsByKey || {};
    const totalDarts = player.stats.heatmap?.totalDarts || 0;
    let singles = 0;
    let doubles = 0;
    let trebles = 0;
    let outerBull = hm.SBULL || 0;
    let innerBull = hm.DBULL || 0;
    let misses = hm.MISS || 0;

    const topDoubles: Array<[string, number]> = [];
    const topTrebles: Array<[string, number]> = [];

    Object.entries(hm).forEach(([k, cnt]) => {
      if (cnt <= 0) return;
      if (k.startsWith('D') && k !== 'DBULL') {
        doubles += cnt;
        topDoubles.push([k, cnt]);
      } else if (k.startsWith('T')) {
        trebles += cnt;
        topTrebles.push([k, cnt]);
      } else if (k.startsWith('S') && k !== 'SBULL') {
        singles += cnt;
      }
    });

    topDoubles.sort((a, b) => b[1] - a[1]);
    topTrebles.sort((a, b) => b[1] - a[1]);

    const pct = (n: number) => (totalDarts > 0 ? Math.round((n / totalDarts) * 100) : 0);

    const o = player.stats.x01.overall;
    const avg = o.darts > 0 ? ((o.points / o.darts) * 3).toFixed(1) : '0.0';
    const first9 = o.first9Darts > 0 ? ((o.first9Points / o.first9Darts) * 3).toFixed(1) : '0.0';
    const coPct = o.checkoutAttempts > 0 ? ((o.checkoutHits / o.checkoutAttempts) * 100).toFixed(1) : '0.0';
    const winRate = player.gamesPlayed > 0 ? Math.round((player.wins / player.gamesPlayed) * 100) : 0;

    const badgeStats = getUnlockedBadgeCount(player, history);

    return {
      bestStreak,
      currentStreak,
      recent5,
      totalDarts,
      singles,
      doubles,
      trebles,
      outerBull,
      innerBull,
      misses,
      pct,
      topDoubles: topDoubles.slice(0, 5),
      topTrebles: topTrebles.slice(0, 5),
      avg,
      first9,
      coPct,
      winRate,
      badgeStats,
    };
  }, [player, history]);

  const x01 = player?.stats.x01.overall;
  const maxBand = x01 ? Math.max(1, x01.c60, x01.c100, x01.c140, x01.c180) : 1;

  return (
    <Modal
      open={Boolean(player)}
      onClose={onClose}
      title={player ? `${player.name} · Stats` : undefined}
      subtitle={
        player && analytics
          ? `${player.wins}W / ${player.gamesPlayed}G (${analytics.winRate}%) · Out pref: ${
              player.preferredDouble === 'any' ? 'Standard' : player.preferredDouble
            }`
          : undefined
      }
    >
      {player && analytics && x01 && (
        <div className="space-y-3.5">
          {/* Sub-Tabs */}
          <div className="grid grid-cols-4 gap-1 bg-[#0d0d10]/80 border border-white/[0.08] rounded-xl p-1">
            {(
              [
                ['overview', 'Overview'],
                ['x01', 'X01'],
                ['modes', 'Modes'],
                ['heatmap', 'Board'],
              ] as Array<[DetailTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  tab === id ? 'accent-soft accent-text border' : 'text-zinc-400 border border-transparent'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="max-h-[54vh] overflow-y-auto space-y-3 pr-0.5">
            {tab === 'overview' && (
              <>
                {/* Key Career KPIs */}
                <div className="grid grid-cols-3 gap-2 tabular-nums">
                  <div className="bg-[#0d0d10]/75 border border-white/[0.08] rounded-xl p-2.5 text-center">
                    <div className="text-[10px] text-zinc-400 font-semibold">3-Dart Avg</div>
                    <div className="font-display text-2xl font-extrabold accent-text mt-0.5">
                      {analytics.avg}
                    </div>
                  </div>
                  <div className="bg-[#0d0d10]/75 border border-white/[0.08] rounded-xl p-2.5 text-center">
                    <div className="text-[10px] text-zinc-400 font-semibold">First 9</div>
                    <div className="font-display text-2xl font-extrabold text-white mt-0.5">
                      {analytics.first9}
                    </div>
                  </div>
                  <div className="bg-[#0d0d10]/75 border border-white/[0.08] rounded-xl p-2.5 text-center">
                    <div className="text-[10px] text-zinc-400 font-semibold">Checkout %</div>
                    <div className="font-display text-2xl font-extrabold text-amber-300 mt-0.5">
                      {analytics.coPct}%
                    </div>
                  </div>
                </div>

                {/* Form & Streaks */}
                <div className="bg-[#0d0d10]/75 border border-white/[0.08] rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-zinc-200 inline-flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-amber-400" />
                      Recent Form
                    </span>
                    <span className="text-[11px] text-zinc-400 tabular-nums">
                      Streak <strong className="text-white">{analytics.currentStreak}</strong> · Best{' '}
                      <strong className="text-amber-300">{analytics.bestStreak}</strong>
                    </span>
                  </div>
                  {analytics.recent5.length > 0 ? (
                    <div className="flex items-center gap-1.5">
                      {analytics.recent5.map((m) => {
                        const won = m.winnerId === player.id;
                        return (
                          <div
                            key={m.id}
                            className={`flex-1 py-1.5 rounded-lg text-center text-[11px] font-extrabold border ${
                              won
                                ? 'bg-emerald-950/60 border-emerald-600/50 text-emerald-300'
                                : 'bg-rose-950/50 border-rose-800/50 text-rose-300'
                            }`}
                          >
                            {won ? 'W' : 'L'}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-xs text-zinc-500">No matches recorded yet</div>
                  )}
                </div>

                {/* Quick Per-Player Checkout Double Selector */}
                <div className="bg-[#0d0d10]/75 border border-white/[0.08] rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-200 inline-flex items-center gap-1.5">
                      <Crosshair className="w-3.5 h-3.5 accent-text" />
                      Preferred Double
                    </span>
                    <span className="text-[11px] font-bold accent-text">
                      {player.preferredDouble === 'any' ? 'Standard' : player.preferredDouble}
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1 max-h-28 overflow-y-auto pr-0.5">
                    {ALL_DOUBLE_OPTIONS.map((opt) => {
                      const active = (player.preferredDouble ?? 'any') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdatePreferredDouble(player.id, opt.id)}
                          className={`py-1.5 rounded-lg text-[10px] font-bold border transition-colors ${
                            opt.id === 'any' ? 'col-span-2' : ''
                          } ${
                            active
                              ? 'accent-soft accent-text'
                              : 'bg-[#16161b]/75 border-white/[0.08] text-zinc-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Badges Shortcut */}
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => {
                    onClose();
                    onOpenBadges(player);
                  }}
                  className="w-full p-3 rounded-xl bg-amber-950/40 border border-amber-600/45 flex items-center justify-between text-xs font-bold text-amber-300"
                >
                  <span className="inline-flex items-center gap-2">
                    <Award className="w-4 h-4" />
                    Achievements &amp; Badges
                  </span>
                  <span className="tabular-nums text-white">
                    {analytics.badgeStats.unlocked} / {analytics.badgeStats.total}
                  </span>
                </motion.button>
              </>
            )}

            {tab === 'x01' && (
              <>
                {/* Scoring Power Distribution */}
                <div className="bg-[#0d0d10]/75 border border-white/[0.08] rounded-xl p-3 space-y-2.5">
                  <div className="text-xs font-bold text-zinc-200 inline-flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    Scoring Visits
                  </div>
                  {(
                    [
                      ['180s', x01.c180, 'bg-amber-400'],
                      ['140+', x01.c140, 'bg-orange-400'],
                      ['100+', x01.c100, 'bg-emerald-400'],
                      ['60+', x01.c60, 'bg-sky-400'],
                    ] as Array<[string, number, string]>
                  ).map(([label, val, color]) => (
                    <div key={label} className="space-y-1">
                      <div className="flex justify-between text-[11px] tabular-nums">
                        <span className="font-semibold text-zinc-300">{label}</span>
                        <span className="font-bold text-white">{val}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#22222a] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${color}`}
                          style={{ width: `${(val / maxBand) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.08] text-center tabular-nums">
                    <div>
                      <div className="text-[10px] text-zinc-400">Best Out</div>
                      <div className="text-sm font-bold text-white">{x01.bestCheckout || '-'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-zinc-400">Best Leg</div>
                      <div className="text-sm font-bold text-white">
                        {x01.bestLeg !== null ? `${x01.bestLeg}d` : '-'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-zinc-400">Busts</div>
                      <div className="text-sm font-bold text-rose-400">{x01.busts}</div>
                    </div>
                  </div>
                </div>

                {/* Dart Ring Accuracy Breakdown */}
                <div className="bg-[#0d0d10]/75 border border-white/[0.08] rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-200 inline-flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 accent-text" />
                      Ring Breakdown
                    </span>
                    <span className="text-[11px] text-zinc-400 tabular-nums">
                      {analytics.totalDarts} darts
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
                    <div className="bg-[#16161b]/75 rounded-lg p-2">
                      <div className="text-[10px] text-zinc-400">Singles</div>
                      <div className="text-sm font-bold text-white">{analytics.pct(analytics.singles)}%</div>
                      <div className="text-[10px] text-zinc-500">{analytics.singles}</div>
                    </div>
                    <div className="bg-[#16161b]/75 rounded-lg p-2">
                      <div className="text-[10px] text-emerald-300">Doubles</div>
                      <div className="text-sm font-bold text-emerald-300">{analytics.pct(analytics.doubles)}%</div>
                      <div className="text-[10px] text-zinc-500">{analytics.doubles}</div>
                    </div>
                    <div className="bg-[#16161b]/75 rounded-lg p-2">
                      <div className="text-[10px] text-rose-300">Trebles</div>
                      <div className="text-sm font-bold text-rose-300">{analytics.pct(analytics.trebles)}%</div>
                      <div className="text-[10px] text-zinc-500">{analytics.trebles}</div>
                    </div>
                    <div className="bg-[#16161b]/75 rounded-lg p-2">
                      <div className="text-[10px] text-zinc-400">25 Bull</div>
                      <div className="text-sm font-bold text-white">{analytics.outerBull}</div>
                    </div>
                    <div className="bg-[#16161b]/75 rounded-lg p-2">
                      <div className="text-[10px] text-amber-300">50 Bull</div>
                      <div className="text-sm font-bold text-amber-300">{analytics.innerBull}</div>
                    </div>
                    <div className="bg-[#16161b]/75 rounded-lg p-2">
                      <div className="text-[10px] text-zinc-400">Misses</div>
                      <div className="text-sm font-bold text-zinc-300">{analytics.pct(analytics.misses)}%</div>
                    </div>
                  </div>

                  {(analytics.topDoubles.length > 0 || analytics.topTrebles.length > 0) && (
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.08] text-[11px]">
                      <div>
                        <div className="text-zinc-400 font-semibold mb-1">Top Doubles</div>
                        <div className="space-y-0.5 tabular-nums">
                          {analytics.topDoubles.length > 0 ? (
                            analytics.topDoubles.map(([k, v]) => (
                              <div key={k} className="flex justify-between">
                                <span className="font-bold text-emerald-300">{k}</span>
                                <span className="text-zinc-200">{v}</span>
                              </div>
                            ))
                          ) : (
                            <span className="text-zinc-500">None yet</span>
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="text-zinc-400 font-semibold mb-1">Top Trebles</div>
                        <div className="space-y-0.5 tabular-nums">
                          {analytics.topTrebles.length > 0 ? (
                            analytics.topTrebles.map(([k, v]) => (
                              <div key={k} className="flex justify-between">
                                <span className="font-bold text-rose-300">{k}</span>
                                <span className="text-zinc-200">{v}</span>
                              </div>
                            ))
                          ) : (
                            <span className="text-zinc-500">None yet</span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* X01 Variant Breakdown */}
                <div className="bg-[#0d0d10]/75 border border-white/[0.08] rounded-xl p-3 space-y-2">
                  <div className="text-xs font-bold text-zinc-200">By Game Variant</div>
                  <div className="space-y-1.5">
                    {X01_VARIANTS.map((v) => {
                      const b = player.stats.x01.variants[v];
                      const vAvg = b.darts > 0 ? ((b.points / b.darts) * 3).toFixed(1) : '-';
                      return (
                        <div
                          key={v}
                          className="flex items-center justify-between text-xs tabular-nums py-1 border-b border-white/[0.08] last:border-none"
                        >
                          <span className="font-bold text-white">{v}</span>
                          <span className="text-zinc-400">
                            {b.wins}W/{b.games}G
                          </span>
                          <span className="font-semibold accent-text">Avg {vAvg}</span>
                          <span className="text-zinc-300">Out {b.bestCheckout || '-'}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {tab === 'modes' && (
              <div className="space-y-2.5 tabular-nums">
                <div className="bg-[#0d0d10]/75 border border-white/[0.08] rounded-xl p-3 space-y-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-white">Cricket</span>
                    <span className="accent-text">
                      {player.stats.cricket.wins}W / {player.stats.cricket.games}G
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] text-zinc-300">
                    <div>
                      MPR:{' '}
                      <strong className="text-white">
                        {player.stats.cricket.rounds > 0
                          ? (player.stats.cricket.totalMarks / player.stats.cricket.rounds).toFixed(2)
                          : '0.00'}
                      </strong>
                    </div>
                    <div>
                      Triples: <strong className="text-white">{player.stats.cricket.triples}</strong>
                    </div>
                    <div>
                      Bulls: <strong className="text-white">{player.stats.cricket.bulls}</strong>
                    </div>
                    <div>
                      High: <strong className="text-white">{player.stats.cricket.highPoints}</strong>
                    </div>
                    <div>
                      Doubles: <strong className="text-white">{player.stats.cricket.doubles}</strong>
                    </div>
                    <div>
                      Marks: <strong className="text-white">{player.stats.cricket.totalMarks}</strong>
                    </div>
                  </div>
                </div>

                <div className="bg-[#0d0d10]/75 border border-white/[0.08] rounded-xl p-3 space-y-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-white">Darts Golf</span>
                    <span className="accent-text">
                      {player.stats.golf.wins}W / {player.stats.golf.rounds}R
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] text-zinc-300">
                    <div>
                      Best:{' '}
                      <strong className="text-amber-300">
                        {player.stats.golf.bestStrokes !== null
                          ? `${player.stats.golf.bestStrokes} (${formatGolfRel(player.stats.golf.bestStrokes - 54)})`
                          : '-'}
                      </strong>
                    </div>
                    <div>
                      Aces: <strong className="text-white">{player.stats.golf.aces}</strong>
                    </div>
                    <div>
                      Birdies: <strong className="text-white">{player.stats.golf.birdies}</strong>
                    </div>
                    <div>
                      Pars: <strong className="text-white">{player.stats.golf.pars}</strong>
                    </div>
                    <div>
                      Bogeys: <strong className="text-rose-300">{player.stats.golf.doubleBogeys}</strong>
                    </div>
                    <div>
                      Avg/H:{' '}
                      <strong className="text-white">
                        {player.stats.golf.totalHoles > 0
                          ? (player.stats.golf.totalStrokes / player.stats.golf.totalHoles).toFixed(2)
                          : '-'}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="bg-[#0d0d10]/75 border border-white/[0.08] rounded-xl p-3 space-y-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-white">Killer</span>
                    <span className="text-purple-300">
                      {player.stats.killer.wins}W / {player.stats.killer.games}G
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] text-zinc-300">
                    <div>
                      Kills: <strong className="text-white">{player.stats.killer.kills}</strong>
                    </div>
                    <div>
                      Elims: <strong className="text-white">{player.stats.killer.eliminations}</strong>
                    </div>
                    <div>
                      Self-Hits: <strong className="text-rose-300">{player.stats.killer.selfHits}</strong>
                    </div>
                  </div>
                </div>

                {(
                  [
                    { key: 'shanghai_7', modeId: 'shanghai', label: 'Shanghai · 1–7', variant: 'shanghai_7' },
                    { key: 'shanghai_20', modeId: 'shanghai', label: 'Shanghai · 1–20', variant: 'shanghai_20' },
                    { key: 'bermuda_classic', modeId: 'bermuda', label: 'Bermuda · 12–20 & Bull', variant: 'bermuda_classic' },
                    { key: 'bermuda_extended', modeId: 'bermuda', label: 'Bermuda · 1–20 & Bull', variant: 'bermuda_extended' },
                    { key: 'clock', modeId: 'clock', label: 'Around the Clock' },
                    { key: 'bobs27', modeId: 'bobs27', label: "Bob's 27" },
                    { key: 'scram', modeId: 'scram', label: 'Scram' },
                  ] as const
                ).map((entry) => {
                  const st = computeExtraModeStats(
                    history,
                    player.id,
                    entry.modeId,
                    'variant' in entry ? entry.variant : undefined
                  );
                  if (
                    st.games === 0 &&
                    (entry.key === 'shanghai_20' || entry.key === 'bermuda_extended')
                  ) {
                    return null;
                  }
                  const modeId = entry.modeId;
                  return (
                    <div
                      key={entry.key}
                      className="bg-[#0d0d10]/75 border border-white/[0.08] rounded-xl p-3 space-y-1.5"
                    >
                      <div className="flex justify-between text-xs font-bold">
                        <span className="text-white">{entry.label}</span>
                        <span className="accent-text">
                          {st.wins}W / {st.games}G
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[11px] text-zinc-300">
                        {modeId === 'clock' ? (
                          <>
                            <div>
                              Best:{' '}
                              <strong className="text-white">
                                {st.bestDarts !== null ? `${st.bestDarts}d` : '-'}
                              </strong>
                            </div>
                            <div>
                              Avg:{' '}
                              <strong className="text-white">
                                {st.avgDarts !== null ? `${st.avgDarts.toFixed(1)}d` : '-'}
                              </strong>
                            </div>
                            <div>
                              Darts: <strong className="text-white">{st.totalDarts}</strong>
                            </div>
                          </>
                        ) : (
                          <>
                            <div>
                              High:{' '}
                              <strong className="text-white">
                                {st.highScore !== null ? st.highScore : '-'}
                              </strong>
                            </div>
                            <div>
                              Avg:{' '}
                              <strong className="text-white">
                                {st.avgScore !== null ? st.avgScore.toFixed(1) : '-'}
                              </strong>
                            </div>
                            <div>
                              Darts:{' '}
                              <strong className="text-white">
                                {st.avgDarts !== null ? st.avgDarts.toFixed(0) : '-'}
                              </strong>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'heatmap' && (
              <DartboardHeatmap
                stats={player.stats}
                playerName={player.name}
                initialMode="x01"
                onClearMode={(mode) => onClearPlayerHeatmap(player.id, mode)}
              />
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 rounded-xl bg-[#22222a] text-white font-bold text-sm min-h-[46px]"
          >
            Close
          </button>
        </div>
      )}
    </Modal>
  );
};
