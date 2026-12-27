import React, { useMemo, useState } from 'react';
import { Crown, Plus, Trash2, Trophy } from 'lucide-react';
import { buildCamdenTitle, type CamdenTier } from '../camden';
import type { HistoryScoreboardRow, MatchHistoryItem, PlayerProfile } from '../types';
import { Modal } from './Modal';

interface LogPastCamdenModalProps {
  open: boolean;
  players: PlayerProfile[];
  onClose: () => void;
  onSave: (item: MatchHistoryItem) => void;
}

interface EntryRow {
  id: string;
  name: string;
  color: string;
  tier: CamdenTier;
  avg3: string;
  bestOut: string;
  scoreLeft: string;
  bullDarts: string;
  isGuest?: boolean;
}

const GUEST_COLORS = ['#f59e0b', '#38bdf8', '#a78bfa', '#fb7185', '#34d399', '#f97316'];

export const LogPastCamdenModal: React.FC<LogPastCamdenModalProps> = ({
  open,
  players,
  onClose,
  onSave,
}) => {
  const currentYear = new Date().getFullYear();
  const todayIso = new Date().toISOString().slice(0, 10);

  const [year, setYear] = useState<string>(String(currentYear));
  const [dateIso, setDateIso] = useState<string>(todayIso);
  const [bull25Allowed, setBull25Allowed] = useState<boolean>(false);
  const [finishDart, setFinishDart] = useState<string>('BULL');
  const [notes, setNotes] = useState<string>('');
  const [guestName, setGuestName] = useState<string>('');
  const [rows, setRows] = useState<EntryRow[]>(() =>
    players.slice(0, 2).map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      tier: '501',
      avg3: '',
      bestOut: '',
      scoreLeft: '',
      bullDarts: '',
    }))
  );
  const [winnerId, setWinnerId] = useState<string>(() => players[0]?.id || '');
  const [error, setError] = useState<string>('');

  const availableIds = useMemo(() => new Set(rows.map((r) => r.id)), [rows]);

  const toggleRosterPlayer = (p: PlayerProfile) => {
    setError('');
    if (availableIds.has(p.id)) {
      const next = rows.filter((r) => r.id !== p.id);
      setRows(next);
      if (winnerId === p.id) setWinnerId(next[0]?.id || '');
    } else {
      const next: EntryRow[] = [
        ...rows,
        {
          id: p.id,
          name: p.name,
          color: p.color,
          tier: '501',
          avg3: '',
          bestOut: '',
          scoreLeft: '',
          bullDarts: '',
        },
      ];
      setRows(next);
      if (!winnerId) setWinnerId(p.id);
    }
  };

  const addGuest = () => {
    const clean = guestName.trim().slice(0, 28);
    if (!clean) return;
    setError('');
    const gid = `guest_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const color = GUEST_COLORS[rows.length % GUEST_COLORS.length];
    const next: EntryRow[] = [
      ...rows,
      {
        id: gid,
        name: clean,
        color,
        tier: '251',
        avg3: '',
        bestOut: '',
        scoreLeft: '',
        bullDarts: '',
        isGuest: true,
      },
    ];
    setRows(next);
    if (!winnerId) setWinnerId(gid);
    setGuestName('');
  };

  const updateRow = (id: string, patch: Partial<EntryRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeGuest = (id: string) => {
    const next = rows.filter((r) => r.id !== id);
    setRows(next);
    if (winnerId === id) setWinnerId(next[0]?.id || '');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const yr = Math.round(Number(year));
    if (!Number.isFinite(yr) || yr < 1950 || yr > 2100) {
      setError('Enter a valid tournament year (e.g. 2026).');
      return;
    }
    if (rows.length === 0) {
      setError('Add at least 1 player who competed.');
      return;
    }
    const winner = rows.find((r) => r.id === winnerId) || rows[0];
    if (!winner) {
      setError('Select the tournament champion.');
      return;
    }

    const parsedDate = dateIso ? new Date(`${dateIso}T18:00:00`) : new Date();
    const timestamp = Number.isFinite(parsedDate.getTime()) ? parsedDate.getTime() : Date.now();
    const formattedDate = new Date(timestamp).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    const cleanFinish =
      finishDart.trim().toUpperCase().slice(0, 12) || (winner.tier === '251' ? 'BULL' : 'Double Out');

    const sortedRows = [...rows].sort((a, b) => {
      if (a.id === winner.id) return -1;
      if (b.id === winner.id) return 1;
      const aLeft = Number(a.scoreLeft) || 9999;
      const bLeft = Number(b.scoreLeft) || 9999;
      return aLeft - bLeft;
    });

    const scoreboard: HistoryScoreboardRow[] = sortedRows.map((r) => {
      const isW = r.id === winner.id;
      const tierTag = r.tier === '251' ? '251' : '501';
      if (isW) {
        return {
          playerId: r.id,
          name: r.name,
          scoreText: `Champ (${tierTag} · ${cleanFinish})`,
        };
      }
      const leftVal = r.scoreLeft.trim();
      return {
        playerId: r.id,
        name: r.name,
        scoreText: leftVal ? `${leftVal} left (${tierTag})` : `${tierTag} Runner-up`,
      };
    });

    const perPlayerStats: Record<string, any> = {};
    sortedRows.forEach((r) => {
      const isW = r.id === winner.id;
      const avgNum = Number(r.avg3);
      const hasAvg = r.avg3.trim() !== '' && Number.isFinite(avgNum) && avgNum > 0;
      // Encode optional 3DA so MatchDetailModal displays it cleanly without inventing fake counts
      const dartsThrown = hasAvg ? 30 : 0;
      const totalPointsScored = hasAvg ? Math.round(avgNum * 10) : 0;
      const bestOutNum = Number(r.bestOut);
      const bullDartsNum = Number(r.bullDarts);

      perPlayerStats[r.id] = {
        played: 1,
        won: isW ? 1 : 0,
        dartsThrown,
        totalPointsScored,
        first9Darts: 0,
        first9Points: 0,
        highestTurn: Number.isFinite(bestOutNum) && bestOutNum > 0 ? Math.round(bestOutNum) : 0,
        bestCheckout: isW && Number.isFinite(bestOutNum) && bestOutNum > 0 ? Math.round(bestOutNum) : 0,
        checkoutAttempts: isW ? 1 : 0,
        checkoutHits: isW ? 1 : 0,
        bestLegDarts: 0,
        count180: 0,
        count140: 0,
        count100: 0,
        count60: 0,
        busts: 0,
        camdenClassic: true,
        camdenYear: yr,
        camdenTier: r.tier,
        camdenStartScore: r.tier === '251' ? 251 : 501,
        camdenColor: r.color,
        camdenBull25Allowed: bull25Allowed,
        camdenFinishDart: isW ? cleanFinish : '',
        camdenBullUnlocked: isW && r.tier === '251',
        camdenBullDarts:
          r.tier === '251' && Number.isFinite(bullDartsNum) && bullDartsNum > 0
            ? Math.round(bullDartsNum)
            : 0,
        isManualEntry: true,
      };
    });

    const summaryBase =
      notes.trim() ||
      `${winner.name} won The Camden Classic ${yr} (${winner.tier === '251' ? '251 Single → Bull' : '501 Double Out'} · Finish: ${cleanFinish})`;

    const item: MatchHistoryItem = {
      id: `camden_${yr}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      timestamp,
      mode: 'x01',
      variant: '501',
      subMode: 501,
      title: buildCamdenTitle(yr),
      winnerId: winner.id,
      winnerName: winner.name,
      participantIds: sortedRows.map((r) => r.id),
      scoreboard,
      perPlayerStats,
      playerHeatmaps: {},
      scoreWormSeries: [],
      summary: summaryBase.slice(0, 195),
      date: formattedDate,
      hasCpu: false,
      camdenClassic: true,
      camdenYear: yr,
      camdenBull25Allowed: bull25Allowed,
      isManualEntry: true,
    };

    onSave(item);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Log Past Camden Classic"
      subtitle="Add a previous year to History & Championship Hall"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label htmlFor="camden-year" className="text-[11px] font-semibold text-zinc-400">
              Year
            </label>
            <input
              id="camden-year"
              type="number"
              min={1950}
              max={2100}
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#0d0d10] border border-white/12 text-sm font-mono-stat font-bold text-white"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="camden-date" className="text-[11px] font-semibold text-zinc-400">
              Date Played
            </label>
            <input
              id="camden-date"
              type="date"
              value={dateIso}
              onChange={(e) => setDateIso(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#0d0d10] border border-white/12 text-xs font-mono-stat font-bold text-white"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-zinc-400">Bull Rule (for 251 players)</span>
            <div className="flex gap-1 surface-inset p-0.5 rounded-lg">
              {[
                { val: false, label: 'Bull (50)' },
                { val: true, label: '25 or Bull' },
              ].map((opt) => (
                <button
                  key={String(opt.val)}
                  type="button"
                  onClick={() => setBull25Allowed(opt.val)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                    bull25Allowed === opt.val
                      ? 'bg-amber-400 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Select Players */}
        <div className="space-y-2 pt-2 hairline-t">
          <div className="text-[11px] font-semibold text-zinc-400">Players Who Competed</div>
          {players.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {players.map((p) => {
                const selected = availableIds.has(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleRosterPlayer(p)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 min-h-[34px] transition-colors ${
                      selected
                        ? 'accent-soft text-white border-current'
                        : 'surface-inset text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                    <span>{p.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Add Guest */}
          <div className="flex gap-1.5">
            <input
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addGuest();
                }
              }}
              placeholder="Add guest name (not on roster)..."
              className="flex-1 px-3 py-2 rounded-xl bg-[#0d0d10] border border-white/10 text-xs text-white placeholder:text-zinc-500"
            />
            <button
              type="button"
              onClick={addGuest}
              className="px-3 py-2 rounded-xl surface-key text-zinc-200 font-bold text-xs inline-flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5 accent-text" />
              Add
            </button>
          </div>
        </div>

        {/* Participant Rows: Tier, Champion Toggle & Optional Stats */}
        {rows.length > 0 && (
          <div className="space-y-2 pt-2 hairline-t">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span className="font-semibold">Tap Trophy for Champion</span>
              <span>Optional stats</span>
            </div>
            <div className="space-y-2">
              {rows.map((r) => {
                const isWinner = winnerId === r.id;
                return (
                  <div
                    key={r.id}
                    className={`rounded-xl p-2.5 border space-y-2 ${
                      isWinner
                        ? 'bg-amber-950/25 border-amber-400/60'
                        : 'surface-inset'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            setWinnerId(r.id);
                            if (r.tier === '251' && (!finishDart || finishDart.startsWith('D'))) {
                              setFinishDart('BULL');
                            }
                          }}
                          aria-label={`Mark ${r.name} as champion`}
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                            isWinner
                              ? 'bg-amber-400 text-zinc-950'
                              : 'bg-white/[0.06] text-zinc-500 hover:text-amber-300'
                          }`}
                        >
                          {isWinner ? <Crown className="w-4 h-4" /> : <Trophy className="w-3.5 h-3.5" />}
                        </button>
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
                        <span className="text-xs font-bold text-white truncate">{r.name}</span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateRow(r.id, { tier: r.tier === '501' ? '251' : '501' })}
                          className={`px-2 py-1 rounded-md border text-[10px] font-bold transition-colors ${
                            r.tier === '251'
                              ? 'bg-amber-500/18 border-amber-400/50 text-amber-300'
                              : 'bg-white/[0.05] border-white/15 text-zinc-200'
                          }`}
                        >
                          {r.tier === '251' ? '251 · S→BULL' : '501 · DO'}
                        </button>
                        {r.isGuest && (
                          <button
                            type="button"
                            onClick={() => removeGuest(r.id)}
                            aria-label={`Remove ${r.name}`}
                            className="p-1 text-zinc-500 hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="180"
                        value={r.avg3}
                        onChange={(e) => updateRow(r.id, { avg3: e.target.value })}
                        placeholder="3DA (opt)"
                        className="px-2 py-1.5 rounded-lg bg-[#0d0d10] border border-white/10 text-[11px] font-mono-stat text-white placeholder:text-zinc-500"
                      />
                      <input
                        type="number"
                        min="0"
                        max="180"
                        value={r.bestOut}
                        onChange={(e) => updateRow(r.id, { bestOut: e.target.value })}
                        placeholder={isWinner ? 'Out/High' : 'High turn'}
                        className="px-2 py-1.5 rounded-lg bg-[#0d0d10] border border-white/10 text-[11px] font-mono-stat text-white placeholder:text-zinc-500"
                      />
                      {isWinner ? (
                        <input
                          type="text"
                          value={finishDart}
                          onChange={(e) => setFinishDart(e.target.value)}
                          placeholder={r.tier === '251' ? 'BULL' : 'D20'}
                          className="px-2 py-1.5 rounded-lg bg-[#0d0d10] border border-amber-400/40 text-[11px] font-mono-stat font-bold text-amber-300 placeholder:text-zinc-500"
                        />
                      ) : (
                        <input
                          type="number"
                          min="0"
                          max="501"
                          value={r.scoreLeft}
                          onChange={(e) => updateRow(r.id, { scoreLeft: e.target.value })}
                          placeholder="Left (opt)"
                          className="px-2 py-1.5 rounded-lg bg-[#0d0d10] border border-white/10 text-[11px] font-mono-stat text-white placeholder:text-zinc-500"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="space-y-1">
          <label htmlFor="camden-notes" className="text-[11px] font-semibold text-zinc-400">
            Notes / Highlights (Optional)
          </label>
          <input
            id="camden-notes"
            type="text"
            maxLength={140}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Christmas Day classic — nailed the bull to win!"
            className="w-full px-3 py-2.5 rounded-xl bg-[#0d0d10] border border-white/10 text-xs text-white placeholder:text-zinc-500"
          />
        </div>

        {error && <p className="text-xs font-semibold text-rose-400">{error}</p>}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-3 rounded-xl surface-key text-zinc-300 font-bold text-sm min-h-[46px]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex-1 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-sm min-h-[46px] inline-flex items-center justify-center gap-1.5"
          >
            <Trophy className="w-4 h-4" />
            Save to Championship Hall
          </button>
        </div>
      </form>
    </Modal>
  );
};
