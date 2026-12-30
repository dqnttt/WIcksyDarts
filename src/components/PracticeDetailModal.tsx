import React, { useEffect, useState } from 'react';
import { Check, RefreshCw, Trash2 } from 'lucide-react';
import {
  getDailyCombineSessionTier,
  getPlayerColorPalette,
  type PracticeSessionRecord,
} from '../practice';
import type { PlayerProfile } from '../types';
import { DartboardHeatmap } from './DartboardHeatmap';
import { Modal } from './Modal';

interface PracticeDetailModalProps {
  session: PracticeSessionRecord | null;
  players?: PlayerProfile[];
  onClose: () => void;
  onDelete?: (id: string) => void;
  onReassignPlayer?: (sessionId: string, newPlayer: PlayerProfile) => void;
}

export const PracticeDetailModal: React.FC<PracticeDetailModalProps> = ({
  session,
  players = [],
  onClose,
  onDelete,
  onReassignPlayer,
}) => {
  const [reassignOpen, setReassignOpen] = useState(false);

  useEffect(() => {
    setReassignOpen(false);
  }, [session?.id]);

  if (!session) {
    return (
      <Modal open={false} onClose={onClose}>
        <div />
      </Modal>
    );
  }

  const canReassign = Boolean(onReassignPlayer && players.length > 1);

  const d = session.details;
  const maxBand = d
    ? Math.max(1, d.c180 || 0, d.c140 || 0, d.c100 || 0, d.c60 || 0)
    : 1;
  const maxTurn =
    d?.turnScores && d.turnScores.length > 0 ? Math.max(60, ...d.turnScores) : 180;

  const resolvedColor =
    players.find((p) => p.id === session.playerId)?.color || session.playerColor;
  const pal = getPlayerColorPalette(resolvedColor);
  const jdcTier = getDailyCombineSessionTier(session);

  return (
    <Modal
      open={Boolean(session)}
      onClose={onClose}
      title={session.title}
      subtitle={`${session.playerName} · ${session.date}`}
    >
      <div className="space-y-4" style={pal.cssVars}>
        {/* Hero KPI Banner */}
        <div
          className="rounded-2xl border p-4 flex items-center justify-between gap-3"
          style={pal.cardStyle}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold text-zinc-300">Session Result</span>
              {jdcTier && (
                <span
                  className={`px-2.5 py-0.5 rounded-md border text-[11px] font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 ${jdcTier.bgClass} ${jdcTier.textClass} ${jdcTier.borderClass}`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/60"
                    style={{ backgroundColor: jdcTier.swatchHex }}
                  />
                  {jdcTier.id} Tier
                </span>
              )}
            </div>
            <div
              className="font-display text-4xl font-black leading-none mt-1 tabular-nums"
              style={jdcTier ? { color: jdcTier.hex } : undefined}
            >
              <span className={jdcTier ? undefined : 'accent-text'}>{session.primaryMetric}</span>
            </div>
            <div className="text-xs text-zinc-200 mt-1">{session.secondaryMetric}</div>
          </div>
          {d?.dartsThrown ? (
            <div className="text-right tabular-nums shrink-0">
              <div className="text-[11px] text-zinc-500">Darts</div>
              <div className="font-display text-3xl font-extrabold text-white leading-none mt-1">
                {d.dartsThrown}
              </div>
            </div>
          ) : null}
        </div>

        {/* Recorded Player & Reassignment */}
        <div className="surface-inset rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: pal.base }}
              />
              <span className="text-xs text-zinc-400 shrink-0">Logged for</span>
              <span className="text-xs font-bold truncate" style={{ color: pal.text }}>
                {session.playerName}
              </span>
            </div>
            {canReassign && (
              <button
                type="button"
                onClick={() => setReassignOpen((prev) => !prev)}
                className="px-2.5 py-1.5 rounded-lg surface-key text-[11px] font-bold accent-text inline-flex items-center gap-1 min-h-[34px] shrink-0 whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3" />
                {reassignOpen ? 'Cancel' : 'Change Player'}
              </button>
            )}
          </div>
          {canReassign && reassignOpen && (
            <div className="flex flex-wrap gap-1.5 pt-2 hairline-t">
              {players.map((p) => {
                const isCurrent = p.id === session.playerId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={isCurrent}
                    onClick={() => {
                      if (!onReassignPlayer || isCurrent) return;
                      onReassignPlayer(session.id, p);
                      setReassignOpen(false);
                    }}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 min-h-[38px] transition-colors ${
                      isCurrent
                        ? 'accent-soft text-white border-current/40 opacity-85 cursor-default'
                        : 'bg-[#121216] border-white/[0.1] text-zinc-200 hover:border-white/30'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="whitespace-nowrap">{p.name}</span>
                    {isCurrent && <Check className="w-3 h-3 accent-text shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* CHECKOUT PRACTICE BREAKDOWN */}
        {session.kind === 'checkout' && d && (
          <div className="space-y-3">
            {(typeof d.peakTarget === 'number' || typeof d.catch40Score === 'number') && (
              <div className="surface-inset rounded-2xl p-3.5 grid grid-cols-2 gap-2.5 text-center tabular-nums">
                {typeof d.peakTarget === 'number' && (
                  <>
                    <div>
                      <div className="text-[10px] text-zinc-400">Peak Target</div>
                      <div className="font-mono-stat text-xl font-black text-amber-300 mt-0.5">
                        {d.peakTarget}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-zinc-400">Climb</div>
                      <div className="font-mono-stat text-xl font-black accent-text mt-0.5">
                        +{Math.max(0, d.peakTarget - 121)}
                      </div>
                    </div>
                  </>
                )}
                {typeof d.catch40Score === 'number' && (
                  <>
                    <div>
                      <div className="text-[10px] text-zinc-400">Catch 40 Score</div>
                      <div className="font-mono-stat text-xl font-black text-amber-300 mt-0.5">
                        {d.catch40Score}/120
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-zinc-400">Targets Cleared</div>
                      <div className="font-mono-stat text-xl font-black accent-text mt-0.5">
                        {d.catch40Cleared ?? d.hits ?? 0}/40
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="surface-inset rounded-2xl p-3.5 grid grid-cols-3 gap-2.5 text-center tabular-nums">
              <div>
                <div className="text-[10px] text-zinc-400">Outs Hit</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">
                  {d.hits ?? 0}/{d.attempts ?? 0}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">Best Streak</div>
                <div className="font-mono-stat text-base font-bold text-amber-300 mt-0.5">
                  {d.bestStreak ?? 0}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">Highest Out</div>
                <div className="font-mono-stat text-base font-bold accent-text mt-0.5">
                  {d.highestOut || '—'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">Avg Darts</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">
                  {d.avgDartsPerOut || '—'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">Busts</div>
                <div
                  className={`font-mono-stat text-base font-bold mt-0.5 ${
                    (d.busts || 0) > 0 ? 'text-rose-400' : 'text-zinc-300'
                  }`}
                >
                  {d.busts ?? 0}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">Darts Thrown</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">
                  {d.dartsThrown}
                </div>
              </div>
            </div>

            {d.completedTargets && d.completedTargets.length > 0 && (
              <div className="surface-inset rounded-2xl p-3.5 space-y-2">
                <div className="text-[11px] font-semibold text-zinc-400">
                  Attempt Log ({d.completedTargets.length})
                </div>
                <div className="divide-y divide-white/[0.06] max-h-52 overflow-y-auto pr-1">
                  {d.completedTargets.map((att, idx) => (
                    <div
                      key={`${att.target}_${idx}`}
                      className="py-2 first:pt-0.5 last:pb-0 flex items-center justify-between gap-2 text-xs tabular-nums"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`font-mono-stat font-bold w-9 shrink-0 ${
                            att.hit ? 'accent-text' : 'text-rose-400'
                          }`}
                        >
                          {att.target}
                        </span>
                        <span className="text-zinc-300 truncate">
                          {att.labels.length > 0 ? att.labels.join(' · ') : 'Skipped'}
                        </span>
                      </div>
                      <span
                        className={`font-mono-stat text-[11px] font-bold shrink-0 ${
                          att.hit
                            ? att.points === 3
                              ? 'text-amber-300'
                              : 'accent-text'
                            : 'text-rose-400'
                        }`}
                      >
                        {typeof att.points === 'number'
                          ? att.hit
                            ? `+${att.points}pt (${att.darts}d)`
                            : '0pt'
                          : att.hit
                            ? `Out (${att.darts}d)`
                            : 'Miss'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* DAILY PRACTICE 3-STAGE BREAKDOWN */}
        {session.kind === 'daily_practice' && d && (
          <div className="space-y-3">
            <div className="surface-inset rounded-2xl p-3.5 grid grid-cols-3 gap-2 text-center tabular-nums">
              <div>
                <div className="text-[10px] text-zinc-400">Power {d.stage1Target ?? 20}</div>
                <div className="font-mono-stat text-base font-black accent-text mt-0.5">
                  {typeof d.stage1Avg3 === 'number' ? d.stage1Avg3.toFixed(1) : '—'}
                </div>
                <div className="text-[10px] text-zinc-400">
                  {d.stage1Points ?? 0} pts · {d.stage1TreblePct ?? 0}% T
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">Doubles Clock</div>
                <div className="font-mono-stat text-base font-black text-sky-300 mt-0.5">
                  {d.stage2Darts ?? 0}d
                </div>
                <div className="text-[10px] text-zinc-400">
                  {d.stage2FirstHits ?? 0} 1-dart hits
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">Checkout Ladder</div>
                <div className="font-mono-stat text-base font-black text-amber-300 mt-0.5">
                  {d.stage3Score ?? 0}/30
                </div>
                <div className="text-[10px] text-zinc-400">
                  {d.stage3Cleared ?? 0}/10 outs
                </div>
              </div>
            </div>

            {d.completedTargets && d.completedTargets.length > 0 && (
              <div className="surface-inset rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span className="font-semibold">Stage 3 · Checkouts</span>
                  <span>{d.stage3Mode === 'random' ? 'Random 41–100' : 'Standard 10'}</span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {d.completedTargets.map((row, idx) => (
                    <div
                      key={`${row.target}_${idx}`}
                      className={`rounded-lg border p-1.5 text-center tabular-nums ${
                        row.points === 3
                          ? 'bg-amber-950/50 border-amber-400/55'
                          : row.points === 2
                            ? 'accent-soft border-current/35'
                            : 'bg-[#121216] border-white/[0.06] text-zinc-500'
                      }`}
                    >
                      <div className="text-[11px] font-bold text-white">{row.target}</div>
                      <div
                        className={`font-mono-stat text-[11px] font-black ${
                          row.points === 3
                            ? 'text-amber-300'
                            : row.points === 2
                              ? 'accent-text'
                              : 'text-rose-400'
                        }`}
                      >
                        {row.points ? `+${row.points}` : '0'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {d.perTarget && d.perTarget.length > 0 && (
              <div className="surface-inset rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span className="font-semibold">Stage 2 · Doubles Clock</span>
                  <span>{d.includeBull ? 'D1–D20 + Bull' : 'D1–D20'}</span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {d.perTarget.map((row) => (
                    <div
                      key={row.token}
                      className={`rounded-xl border p-1.5 text-center tabular-nums ${
                        row.darts === 1
                          ? 'bg-amber-950/50 border-amber-400/55'
                          : row.darts <= 3
                            ? 'accent-soft border-current/25'
                            : 'bg-[#121216] border-white/[0.07]'
                      }`}
                    >
                      <div className="text-[10px] font-bold text-white">{row.token}</div>
                      <div className="font-mono-stat text-xs font-black text-zinc-200">
                        {row.darts}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* JDC BENCHMARK TEST BREAKDOWN */}
        {session.kind === 'daily_combine' && d && (() => {
          const tier = jdcTier ?? getDailyCombineSessionTier(session);
          return (
            <div className="space-y-3">
              <div className="surface-inset rounded-2xl p-3.5 grid grid-cols-3 gap-2.5 text-center tabular-nums">
                <div>
                  <div className="text-[10px] text-zinc-400">Color Tier</div>
                  <div className="mt-1 flex justify-center">
                    {tier ? (
                      <span
                        className={`px-2 py-0.5 rounded-md border text-xs font-extrabold uppercase tracking-wide inline-flex items-center gap-1.5 ${tier.bgClass} ${tier.textClass} ${tier.borderClass}`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/60"
                          style={{ backgroundColor: tier.swatchHex }}
                        />
                        {tier.id}
                      </span>
                    ) : (
                      <span className="font-mono-stat text-base font-black text-white">—</span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-400">Doubles Hit</div>
                  <div className="font-mono-stat text-base font-bold text-amber-300 mt-0.5">
                    {d.doublesHit ?? 0}/21
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-400">Shanghais</div>
                  <div className="font-mono-stat text-base font-bold accent-text mt-0.5">
                    {d.shanghaisHit ?? 0}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-400">S1 (10–15)</div>
                  <div className="font-mono-stat text-base font-bold text-white mt-0.5">
                    {d.shanghai1Score ?? 0}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-400">Doubles Pts</div>
                  <div className="font-mono-stat text-base font-bold text-white mt-0.5">
                    {d.doublesScore ?? 0}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-400">S2 (15–20)</div>
                  <div className="font-mono-stat text-base font-bold text-white mt-0.5">
                    {d.shanghai2Score ?? 0}
                  </div>
                </div>
              </div>

              {d.perTarget && d.perTarget.length > 0 && (
                <div className="surface-inset rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="font-semibold">Stage 2 · Doubles + Bull</span>
                    <span className="font-mono-stat">Bull {d.bullHit ? 'HIT' : 'Miss'}</span>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {d.perTarget.map((row) => (
                      <div
                        key={row.token}
                        className={`rounded-lg border py-1.5 text-center text-[10px] font-bold tabular-nums ${
                          row.hits > 0
                            ? row.token === 'BULL'
                              ? 'bg-amber-950/60 border-amber-400/60 text-amber-300'
                              : 'accent-soft border-current/40 accent-text'
                            : 'bg-[#121216] border-white/[0.06] text-zinc-500'
                        }`}
                      >
                        {row.token === 'BULL' ? 'B' : row.token}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {d.turnScores && d.turnScores.length > 0 && (
                <div className="surface-inset rounded-2xl p-3.5 space-y-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Shanghai Visit Scores
                  </div>
                  <div className="grid grid-cols-6 gap-1 text-center tabular-nums">
                    {d.turnScores.map((pts, idx) => {
                      const targetNum = idx < 6 ? 10 + idx : 15 + (idx - 6);
                      return (
                        <div
                          key={idx}
                          className={`rounded-lg border py-1 text-[10px] ${
                            pts >= 100
                              ? 'bg-amber-950/45 border-amber-400/45 text-amber-300'
                              : pts > 0
                                ? 'bg-[#121216] border-white/[0.08] text-zinc-200'
                                : 'bg-[#121216] border-white/[0.04] text-zinc-500'
                          }`}
                        >
                          <div className="font-bold opacity-75">{targetNum}</div>
                          <div className="font-mono-stat font-black">{pts}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* DOUBLES AROUND THE CLOCK BREAKDOWN */}
        {session.kind === 'doubles_clock' && d && d.perTarget && d.perTarget.length > 0 && (
          <div className="space-y-3">
            <div className="surface-inset rounded-2xl p-3.5 grid grid-cols-3 gap-2.5 text-center tabular-nums">
              <div>
                <div className="text-[10px] text-zinc-400">Avg / Double</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">
                  {d.avgDartsPerDouble || (d.dartsThrown / Math.max(1, d.perTarget.length)).toFixed(1)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">1-Dart Hits</div>
                <div className="font-mono-stat text-base font-bold text-amber-300 mt-0.5">
                  {d.firstDartHits ?? d.perTarget.filter((r) => r.darts === 1).length}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">Most Tries</div>
                <div className="font-mono-stat text-base font-bold text-rose-300 mt-0.5">
                  {d.worstDouble ? `${d.worstDouble.token} (${d.worstDouble.darts})` : '—'}
                </div>
              </div>
            </div>

            <div className="surface-inset rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span className="font-semibold">Tries Per Double</span>
                <span>{d.includeBull ? 'D1–D20 + Bull' : 'D1–D20'}</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {d.perTarget.map((row) => (
                  <div
                    key={row.token}
                    className={`rounded-xl border p-2 text-center tabular-nums ${
                      row.darts === 1
                        ? 'bg-amber-950/50 border-amber-400/55'
                        : row.darts <= 3
                          ? 'accent-soft border-current/25'
                          : 'bg-[#121216] border-white/[0.07]'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-white">{row.token}</div>
                    <div
                      className={`font-mono-stat text-sm font-black mt-0.5 ${
                        row.darts === 1
                          ? 'text-amber-300'
                          : row.darts <= 3
                            ? 'accent-text'
                            : 'text-zinc-300'
                      }`}
                    >
                      {row.darts}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SCORING DRILLS BREAKDOWN */}
        {session.kind === 'scoring' && d && (
          <div className="space-y-3">
            <div className="surface-inset rounded-2xl p-3.5 grid grid-cols-3 gap-2.5 text-center tabular-nums">
              <div>
                <div className="text-[10px] text-zinc-400">3-Dart Avg</div>
                <div className="font-mono-stat text-base font-bold accent-text mt-0.5">
                  {typeof d.avg3 === 'number' ? d.avg3.toFixed(1) : '—'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">Total Pts</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">
                  {d.totalPoints ?? 0}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">Target %</div>
                <div className="font-mono-stat text-base font-bold text-white mt-0.5">
                  {typeof d.accuracyPct === 'number' ? `${d.accuracyPct}%` : '—'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">
                  {typeof d.innerBulls === 'number' && (d.innerBulls > 0 || (d.outerBulls ?? 0) > 0)
                    ? '50 / 25 Bulls'
                    : 'Trebles'}
                </div>
                <div className="font-mono-stat text-base font-bold text-amber-300 mt-0.5">
                  {typeof d.innerBulls === 'number' && (d.innerBulls > 0 || (d.outerBulls ?? 0) > 0)
                    ? `${d.innerBulls} / ${d.outerBulls ?? 0}`
                    : d.triples ?? 0}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">High Turn</div>
                <div className="font-mono-stat text-base font-bold text-amber-300 mt-0.5">
                  {d.highTurn ?? 0}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">Adj Drift</div>
                <div className="font-mono-stat text-base font-bold text-zinc-300 mt-0.5">
                  {d.adjacentMisses ?? 0}
                </div>
              </div>
            </div>

            {/* Scoring Bands */}
            <div className="surface-inset rounded-2xl p-3.5 space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Visit Scoring Bands
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { label: '180s', count: d.c180 || 0, color: 'bg-amber-400' },
                  { label: '140+', count: d.c140 || 0, color: 'bg-emerald-400' },
                  { label: '100+', count: d.c100 || 0, color: 'bg-sky-400' },
                  { label: '60+', count: d.c60 || 0, color: 'bg-zinc-400' },
                ].map((b) => {
                  const pct = Math.round((b.count / maxBand) * 100);
                  return (
                    <div key={b.label} className="space-y-1">
                      <div className="flex items-baseline justify-between text-[10px]">
                        <span className="text-zinc-400 font-semibold">{b.label}</span>
                        <span className="font-mono-stat text-white font-bold">{b.count}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${b.color}`}
                          style={{ width: b.count > 0 ? `${Math.max(12, pct)}%` : '0%' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Visit-by-Visit Score Spark Bars */}
            {d.turnScores && d.turnScores.length > 0 && (
              <div className="surface-inset rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between text-[10px] text-zinc-400">
                  <span className="font-semibold uppercase tracking-wider">Visit Progression</span>
                  <span className="font-mono-stat">{d.turnScores.length} visits</span>
                </div>
                <div className="h-16 flex items-end gap-0.5 pt-2">
                  {d.turnScores.map((pts, idx) => {
                    const h = Math.max(8, Math.round((pts / maxTurn) * 100));
                    const tone =
                      pts >= 140
                        ? 'bg-amber-400'
                        : pts >= 100
                          ? 'accent-bg'
                          : pts >= 60
                            ? 'bg-sky-400/80'
                            : 'bg-zinc-600/75';
                    return (
                      <div
                        key={idx}
                        title={`Visit ${idx + 1}: ${pts}`}
                        className={`flex-1 rounded-t-sm ${tone}`}
                        style={{ height: `${h}%` }}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Session Dartboard Heatmap */}
        {session.kind !== 'doubles_clock' &&
          (session.hitMap && session.hitMap.totalDarts > 0 ? (
            <DartboardHeatmap
              hitMap={session.hitMap}
              title={`${session.playerName} · Practice Heatmap`}
              compact
            />
          ) : (
            <div className="surface-inset rounded-xl p-4 text-center text-xs text-zinc-500">
              No dartboard hit coordinates recorded for this session.
            </div>
          ))}

        <div className="flex gap-2">
          {onDelete && (
            <button
              type="button"
              onClick={() => {
                const targetId = session.id;
                onClose();
                onDelete(targetId);
              }}
              className="px-4 py-3 rounded-xl bg-rose-950/50 border border-rose-800/50 text-rose-300 font-bold text-sm min-h-[46px] inline-flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-xl surface-key text-white font-bold text-sm min-h-[46px]"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
};
