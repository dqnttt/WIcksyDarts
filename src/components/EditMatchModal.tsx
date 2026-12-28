import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Save, Trophy } from 'lucide-react';
import type { GameMode, HitMap, MatchHistoryItem, PlayerProfile, ScoreWormSeriesItem } from '../types';
import { Modal } from './Modal';

interface EditMatchModalProps {
  match: MatchHistoryItem | null;
  players: PlayerProfile[];
  onClose: () => void;
  onSave: (original: MatchHistoryItem, updated: MatchHistoryItem) => void;
}

interface EditableRow {
  slotKey: string;
  origId: string;
  playerId: string;
  name: string;
  scoreText: string;
  stats: Record<string, any>;
}

interface StatFieldDef {
  key: string;
  label: string;
  allowNegative?: boolean;
  nullable?: boolean;
  max?: number;
}

const MODE_STAT_FIELDS: Record<GameMode, StatFieldDef[]> = {
  x01: [
    { key: 'dartsThrown', label: 'Darts' },
    { key: 'totalPointsScored', label: 'Points' },
    { key: 'highestTurn', label: 'High Turn', max: 180 },
    { key: 'bestCheckout', label: 'Best Out', max: 170 },
    { key: 'bestLegDarts', label: 'Best Leg', nullable: true },
    { key: 'busts', label: 'Busts' },
    { key: 'count180', label: '180s' },
    { key: 'count140', label: '140+' },
    { key: 'count100', label: '100+' },
    { key: 'count60', label: '60+' },
    { key: 'checkoutHits', label: 'CO Hits' },
    { key: 'checkoutAttempts', label: 'CO Att' },
  ],
  cricket: [
    { key: 'pointsScored', label: 'Points' },
    { key: 'totalMarks', label: 'Marks' },
    { key: 'roundsPlayed', label: 'Rounds' },
    { key: 'dartsThrown', label: 'Darts' },
    { key: 'targetsClosed', label: 'Closed', max: 7 },
    { key: 'triples', label: 'Triples' },
    { key: 'doubles', label: 'Doubles' },
    { key: 'doubleBulls', label: 'D-Bulls' },
    { key: 'singleBulls', label: 'S-Bulls' },
  ],
  golf: [
    { key: 'totalStrokes', label: 'Strokes' },
    { key: 'holesPlayed', label: 'Holes', max: 36 },
    { key: 'relToPar', label: 'vs Par', allowNegative: true },
    { key: 'holesInOne', label: 'Aces (1)' },
    { key: 'birdies', label: 'Birdies (2)' },
    { key: 'pars', label: 'Pars (3)' },
    { key: 'doubleBogeys', label: 'Dbl Bogeys (5)' },
  ],
  killer: [
    { key: 'kills', label: 'Kills' },
    { key: 'eliminations', label: 'Elims' },
    { key: 'selfHits', label: 'Self Hits' },
    { key: 'livesLeft', label: 'Lives Left', nullable: true },
    { key: 'targetNum', label: 'Target #', max: 20 },
  ],
  clock: [
    { key: 'score', label: 'Score', allowNegative: true },
    { key: 'dartsThrown', label: 'Darts' },
    { key: 'targetHits', label: 'Hits' },
    { key: 'doublesHit', label: 'Doubles' },
    { key: 'triplesHit', label: 'Triples' },
  ],
  shanghai: [
    { key: 'score', label: 'Score', allowNegative: true },
    { key: 'dartsThrown', label: 'Darts' },
    { key: 'roundsPlayed', label: 'Rounds' },
    { key: 'targetHits', label: 'Hits' },
    { key: 'doublesHit', label: 'Doubles' },
    { key: 'triplesHit', label: 'Triples' },
    { key: 'missRounds', label: 'Miss Rnds' },
  ],
  bobs27: [
    { key: 'score', label: 'Score', allowNegative: true },
    { key: 'dartsThrown', label: 'Darts' },
    { key: 'roundsPlayed', label: 'Rounds' },
    { key: 'doublesHit', label: 'Doubles Hit' },
    { key: 'missRounds', label: 'Miss Rnds' },
  ],
  bermuda: [
    { key: 'score', label: 'Score', allowNegative: true },
    { key: 'dartsThrown', label: 'Darts' },
    { key: 'roundsPlayed', label: 'Rounds' },
    { key: 'halves', label: 'Halves' },
  ],
  scram: [
    { key: 'score', label: 'Score', allowNegative: true },
    { key: 'dartsThrown', label: 'Darts' },
    { key: 'roundsPlayed', label: 'Rounds' },
    { key: 'targetsClosed', label: 'Closed' },
  ],
};

function toDateInputValue(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateFromInput(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map((v) => parseInt(v, 10));
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function parseIntOrFallback(raw: string, allowNegative = false, max?: number): number {
  const parsed = parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return 0;
  let val = allowNegative ? parsed : Math.max(0, parsed);
  if (typeof max === 'number') val = Math.min(max, val);
  return val;
}

export const EditMatchModal: React.FC<EditMatchModalProps> = ({
  match,
  players,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [dateIso, setDateIso] = useState('');
  const [summary, setSummary] = useState('');
  const [hasCpu, setHasCpu] = useState(false);
  const [winnerSlotKey, setWinnerSlotKey] = useState('');
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [expandedSlotKey, setExpandedSlotKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!match) return;
    setTitle(match.title || '');
    setDateLabel(match.date || '');
    setDateIso(toDateInputValue(match.timestamp));
    setSummary(match.summary || '');
    setHasCpu(Boolean(match.hasCpu));
    setErrorMsg('');

    const sourceIds =
      Array.isArray(match.scoreboard) && match.scoreboard.length > 0
        ? match.scoreboard.map((r) => r.playerId)
        : Array.isArray(match.participantIds)
          ? match.participantIds
          : [];

    const nextRows: EditableRow[] = sourceIds.map((pid, idx) => {
      const sb = match.scoreboard?.find((r) => r.playerId === pid);
      const rawStats = match.perPlayerStats?.[pid];
      const clonedStats =
        rawStats && typeof rawStats === 'object'
          ? {
              ...rawStats,
              ...(Array.isArray(rawStats.holes) ? { holes: [...rawStats.holes] } : {}),
            }
          : {};
      return {
        slotKey: `slot_${idx}_${pid}`,
        origId: pid,
        playerId: pid,
        name: sb?.name || players.find((p) => p.id === pid)?.name || 'Player',
        scoreText: sb?.scoreText ?? '',
        stats: clonedStats,
      };
    });

    setRows(nextRows);
    const winRow = nextRows.find((r) => r.origId === match.winnerId) || nextRows[0];
    setWinnerSlotKey(winRow?.slotKey || '');
    setExpandedSlotKey(null);
  }, [match, players]);

  const playerOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color: string }>();
    players.forEach((p) => map.set(p.id, { id: p.id, name: p.name, color: p.color }));
    rows.forEach((r) => {
      if (!map.has(r.origId)) {
        map.set(r.origId, { id: r.origId, name: r.name, color: '#71717a' });
      }
      if (!map.has(r.playerId)) {
        map.set(r.playerId, { id: r.playerId, name: r.name, color: '#71717a' });
      }
    });
    return Array.from(map.values());
  }, [players, rows]);

  const duplicatePlayerIds = useMemo(() => {
    const seen = new Set<string>();
    const dupes = new Set<string>();
    rows.forEach((r) => {
      if (seen.has(r.playerId)) dupes.add(r.playerId);
      seen.add(r.playerId);
    });
    return dupes;
  }, [rows]);

  const statFields = match ? MODE_STAT_FIELDS[match.mode] || [] : [];

  const updateRow = (slotKey: string, updater: (prev: EditableRow) => EditableRow) => {
    setRows((prev) => prev.map((r) => (r.slotKey === slotKey ? updater(r) : r)));
  };

  const handleAssignPlayer = (slotKey: string, newId: string) => {
    const picked = playerOptions.find((p) => p.id === newId);
    if (!picked) return;
    updateRow(slotKey, (r) => ({
      ...r,
      playerId: picked.id,
      name: picked.name,
    }));
  };

  const handleStatChange = (slotKey: string, def: StatFieldDef, raw: string) => {
    updateRow(slotKey, (r) => {
      const nextStats = { ...r.stats };
      if (def.nullable && raw.trim() === '') {
        nextStats[def.key] = null;
      } else {
        nextStats[def.key] = parseIntOrFallback(raw, def.allowNegative, def.max);
      }
      return { ...r, stats: nextStats };
    });
  };

  const handleGolfHoleChange = (slotKey: string, holeIdx: number, raw: string) => {
    updateRow(slotKey, (r) => {
      const currentHoles: Array<number | null> = Array.isArray(r.stats.holes)
        ? [...r.stats.holes]
        : [];
      const val = raw.trim() === '' ? null : Math.max(1, Math.min(9, parseInt(raw, 10) || 1));
      currentHoles[holeIdx] = val;

      let totalStrokes = 0;
      let playedCount = 0;
      let aces = 0;
      let birdies = 0;
      let pars = 0;
      let doubleBogeys = 0;
      currentHoles.forEach((st) => {
        if (typeof st === 'number' && Number.isFinite(st)) {
          totalStrokes += st;
          playedCount += 1;
          if (st === 1) aces += 1;
          else if (st === 2) birdies += 1;
          else if (st === 3) pars += 1;
          else if (st >= 5) doubleBogeys += 1;
        }
      });

      const holesPlayed = playedCount || currentHoles.length;
      const relToPar = totalStrokes - holesPlayed * 3;
      const nextScoreText = `${totalStrokes} (${relToPar === 0 ? 'E' : relToPar > 0 ? `+${relToPar}` : relToPar})`;

      return {
        ...r,
        scoreText: nextScoreText,
        stats: {
          ...r.stats,
          holes: currentHoles,
          totalStrokes,
          holesPlayed,
          relToPar,
          holesInOne: aces,
          birdies,
          pars,
          doubleBogeys,
        },
      };
    });
  };

  const handleDatePickerChange = (iso: string) => {
    setDateIso(iso);
    const formatted = formatDateFromInput(iso);
    if (formatted) setDateLabel(formatted);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!match) return;

    const cleanTitle = title.trim().slice(0, 80);
    if (!cleanTitle) {
      setErrorMsg('Match title is required.');
      return;
    }
    const cleanDate = dateLabel.trim().slice(0, 60);
    if (!cleanDate) {
      setErrorMsg('Match date is required.');
      return;
    }
    if (rows.length === 0) {
      setErrorMsg('At least one player is required.');
      return;
    }
    if (duplicatePlayerIds.size > 0) {
      setErrorMsg('Each player slot must be assigned to a different player.');
      return;
    }

    const winnerRow = rows.find((r) => r.slotKey === winnerSlotKey) || rows[0];
    const cleanSummary = summary.trim().slice(0, 200);

    let nextTimestamp = match.timestamp;
    if (dateIso) {
      const [y, m, d] = dateIso.split('-').map((v) => parseInt(v, 10));
      if (y && m && d) {
        const orig = new Date(match.timestamp || Date.now());
        const dt = new Date(
          y,
          m - 1,
          d,
          Number.isNaN(orig.getHours()) ? 12 : orig.getHours(),
          Number.isNaN(orig.getMinutes()) ? 0 : orig.getMinutes(),
          0
        );
        if (!Number.isNaN(dt.getTime())) nextTimestamp = dt.getTime();
      }
    }

    const nextParticipantIds = rows.map((r) => r.playerId.trim().slice(0, 80));
    const nextScoreboard = rows.map((r) => ({
      playerId: r.playerId.trim().slice(0, 80),
      name: (r.name.trim() || 'Player').slice(0, 60),
      scoreText: r.scoreText.trim().slice(0, 80),
    }));

    const nextPerPlayerStats: Record<string, any> = {};
    rows.forEach((r) => {
      const isWinner = r.slotKey === winnerRow.slotKey;
      nextPerPlayerStats[r.playerId] = {
        ...r.stats,
        played: typeof r.stats.played === 'number' ? r.stats.played : 1,
        won: isWinner ? 1 : 0,
      };
    });

    let nextHeatmaps: Record<string, HitMap> | undefined;
    if (match.playerHeatmaps && typeof match.playerHeatmaps === 'object') {
      const hms: Record<string, HitMap> = {};
      rows.forEach((r) => {
        const hm = match.playerHeatmaps?.[r.origId];
        if (hm) hms[r.playerId] = hm;
      });
      if (Object.keys(hms).length > 0) nextHeatmaps = hms;
    }

    let nextWorm: ScoreWormSeriesItem[] | undefined;
    if (Array.isArray(match.scoreWormSeries) && match.scoreWormSeries.length > 0) {
      const rowByOrig = new Map(rows.map((r) => [r.origId, r]));
      nextWorm = match.scoreWormSeries.map((s) => {
        const matched = s.id ? rowByOrig.get(s.id) : undefined;
        if (!matched) return s;
        const pColor = players.find((p) => p.id === matched.playerId)?.color || s.color;
        return {
          ...s,
          id: matched.playerId,
          name: matched.name,
          color: pColor,
        };
      });
    }

    const updated: MatchHistoryItem = {
      ...match,
      title: cleanTitle,
      date: cleanDate,
      timestamp: nextTimestamp,
      summary: cleanSummary,
      hasCpu,
      winnerId: winnerRow.playerId.trim().slice(0, 80),
      winnerName: (winnerRow.name.trim() || 'Winner').slice(0, 60),
      participantIds: nextParticipantIds,
      scoreboard: nextScoreboard,
      perPlayerStats: nextPerPlayerStats,
      ...(nextHeatmaps ? { playerHeatmaps: nextHeatmaps } : { playerHeatmaps: undefined }),
      ...(nextWorm ? { scoreWormSeries: nextWorm } : { scoreWormSeries: undefined }),
    };

    onSave(match, updated);
    onClose();
  };

  return (
    <Modal open={Boolean(match)} title="Edit Match" onClose={onClose} maxWidthClass="max-w-lg">
      {match && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Match Info */}
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={80}
                placeholder="Match title"
                className="w-full rounded-xl surface-inset px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-emerald-400/60"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                  Display Date
                </label>
                <input
                  type="text"
                  value={dateLabel}
                  onChange={(e) => setDateLabel(e.target.value)}
                  maxLength={60}
                  placeholder="e.g. Oct 14, 2026"
                  className="w-full rounded-xl surface-inset px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-emerald-400/60"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                  Calendar Date
                </label>
                <input
                  type="date"
                  value={dateIso}
                  onChange={(e) => handleDatePickerChange(e.target.value)}
                  className="w-full rounded-xl surface-inset px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-1 focus:ring-emerald-400/60 [color-scheme:dark]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Summary / Notes
                </label>
                <span className="text-[10px] font-mono-stat text-zinc-500">{summary.length}/200</span>
              </div>
              <input
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                maxLength={200}
                placeholder="Optional match summary"
                className="w-full rounded-xl surface-inset px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-emerald-400/60"
              />
            </div>

            <label className="flex items-center justify-between gap-3 rounded-xl surface-inset px-3 py-2.5 cursor-pointer select-none">
              <span className="text-xs font-semibold text-zinc-200">Includes CPU / Bot player</span>
              <input
                type="checkbox"
                checked={hasCpu}
                onChange={(e) => setHasCpu(e.target.checked)}
                className="w-4 h-4 accent-emerald-400 rounded"
              />
            </label>
          </div>

          {/* Players, Winner & Scores */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Players &amp; Result
              </h3>
              <span className="text-[10px] text-zinc-500">Tap trophy to set winner</span>
            </div>

            <div className="space-y-2">
              {rows.map((row) => {
                const isWinner = row.slotKey === winnerSlotKey;
                const isDupe = duplicatePlayerIds.has(row.playerId);
                const isExpanded = expandedSlotKey === row.slotKey;
                const golfHoles: Array<number | null> =
                  match.mode === 'golf' && Array.isArray(row.stats.holes) ? row.stats.holes : [];

                return (
                  <div
                    key={row.slotKey}
                    className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
                      isDupe
                        ? 'bg-rose-950/25 border-rose-500/50'
                        : isWinner
                          ? 'bg-amber-950/18 border-amber-400/40'
                          : 'surface-card border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setWinnerSlotKey(row.slotKey)}
                        aria-label={`Set ${row.name} as winner`}
                        className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                          isWinner
                            ? 'bg-amber-400/20 border-amber-400/60 text-amber-300'
                            : 'surface-inset border-white/[0.08] text-zinc-500 hover:text-zinc-200'
                        }`}
                      >
                        <Trophy className="w-4 h-4" />
                      </button>

                      <div className="flex-1 min-w-0">
                        <select
                          value={row.playerId}
                          onChange={(e) => handleAssignPlayer(row.slotKey, e.target.value)}
                          className="w-full rounded-lg surface-inset px-2.5 py-2 text-xs font-bold text-white focus:outline-none focus:ring-1 focus:ring-emerald-400/60"
                        >
                          {playerOptions.map((opt) => (
                            <option key={opt.id} value={opt.id} className="bg-zinc-900 text-white">
                              {opt.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <input
                        type="text"
                        value={row.scoreText}
                        onChange={(e) =>
                          updateRow(row.slotKey, (r) => ({ ...r, scoreText: e.target.value }))
                        }
                        maxLength={80}
                        placeholder="Score"
                        aria-label={`${row.name} score text`}
                        className="w-28 sm:w-32 rounded-lg surface-inset px-2.5 py-2 text-xs font-mono-stat font-semibold text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-emerald-400/60"
                      />
                    </div>

                    {(statFields.length > 0 || golfHoles.length > 0) && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setExpandedSlotKey(isExpanded ? null : row.slotKey)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-400 hover:text-zinc-200 transition-colors"
                        >
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                          <span>{isExpanded ? 'Hide Stats' : 'Edit Stats'}</span>
                        </button>

                        {isExpanded && (
                          <div className="pt-2.5 mt-2 hairline-t space-y-2.5">
                            <div className="grid grid-cols-3 gap-2">
                              {statFields.map((def) => {
                                const rawVal = row.stats[def.key];
                                const strVal =
                                  rawVal === null || rawVal === undefined ? '' : String(rawVal);
                                return (
                                  <div key={def.key}>
                                    <label className="block text-[9px] font-semibold uppercase tracking-wide text-zinc-500 mb-0.5 truncate">
                                      {def.label}
                                    </label>
                                    <input
                                      type="number"
                                      value={strVal}
                                      onChange={(e) =>
                                        handleStatChange(row.slotKey, def, e.target.value)
                                      }
                                      className="w-full rounded-lg surface-inset px-2 py-1.5 text-xs font-mono-stat text-white focus:outline-none focus:ring-1 focus:ring-emerald-400/60"
                                    />
                                  </div>
                                );
                              })}
                            </div>

                            {golfHoles.length > 0 && (
                              <div className="space-y-1.5">
                                <div className="text-[9px] font-semibold uppercase tracking-wide text-zinc-500">
                                  Hole-by-Hole (auto-updates totals)
                                </div>
                                <div className="grid grid-cols-6 sm:grid-cols-9 gap-1">
                                  {golfHoles.map((st, hIdx) => (
                                    <div key={hIdx} className="space-y-0.5">
                                      <div className="text-[8px] text-center text-zinc-500 leading-none">
                                        {hIdx + 1}
                                      </div>
                                      <input
                                        type="number"
                                        min={1}
                                        max={9}
                                        value={st ?? ''}
                                        onChange={(e) =>
                                          handleGolfHoleChange(row.slotKey, hIdx, e.target.value)
                                        }
                                        className="w-full rounded-md surface-inset px-1 py-1 text-center text-[11px] font-mono-stat font-bold text-white focus:outline-none focus:ring-1 focus:ring-emerald-400/60"
                                      />
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 px-3 py-2 text-xs font-semibold text-rose-200">
              {errorMsg}
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-xl surface-key text-white font-bold text-sm min-h-[46px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-3 rounded-xl accent-btn font-bold text-sm min-h-[46px] inline-flex items-center justify-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              Save Changes
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};
