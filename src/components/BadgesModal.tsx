import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Award, Check, Flame, Lock, Medal, Shield, Sparkles, Trophy } from 'lucide-react';
import {
  BADGE_CATEGORIES,
  evaluatePlayerBadges,
  type BadgeCategory,
  type BadgeTier,
} from '../achievements';
import type { MatchHistoryItem, PlayerProfile } from '../types';
import { Modal } from './Modal';

interface BadgesModalProps {
  player: PlayerProfile | null;
  history: MatchHistoryItem[];
  onClose: () => void;
}

const TIER_RANK_ORDER: Record<BadgeTier, number> = {
  bronze: 0,
  silver: 1,
  gold: 2,
  platinum: 3,
  diamond: 4,
};

const TIER_STYLES: Record<
  BadgeTier,
  {
    earnedCard: string;
    unearnedCard: string;
    iconBg: string;
    unearnedIconBg: string;
    iconColor: string;
    unearnedIconColor: string;
    rankText: string;
    unearnedRankText: string;
    progressBar: string;
    label: string;
  }
> = {
  bronze: {
    earnedCard: 'bg-gradient-to-br from-amber-700/24 via-[#1c1612]/94 to-[#141418]/96 border-amber-600/65',
    unearnedCard: 'bg-gradient-to-br from-amber-800/12 via-[#151210]/92 to-[#101014]/96 border-amber-700/35',
    iconBg: 'bg-amber-900/45 border border-amber-600/35',
    unearnedIconBg: 'bg-amber-950/45 border border-amber-700/25',
    iconColor: 'text-amber-400',
    unearnedIconColor: 'text-amber-500/75',
    rankText: 'text-amber-300',
    unearnedRankText: 'text-amber-400/85',
    progressBar: 'bg-amber-500/85',
    label: 'Bronze',
  },
  silver: {
    earnedCard: 'bg-gradient-to-br from-slate-400/20 via-[#171920]/94 to-[#131419]/96 border-slate-300/60',
    unearnedCard: 'bg-gradient-to-br from-slate-400/10 via-[#13151b]/92 to-[#101014]/96 border-slate-400/30',
    iconBg: 'bg-slate-600/40 border border-slate-300/35',
    unearnedIconBg: 'bg-slate-700/30 border border-slate-400/25',
    iconColor: 'text-slate-200',
    unearnedIconColor: 'text-slate-300/75',
    rankText: 'text-slate-200',
    unearnedRankText: 'text-slate-300/85',
    progressBar: 'bg-slate-300/80',
    label: 'Silver',
  },
  gold: {
    earnedCard: 'bg-gradient-to-br from-yellow-500/22 via-[#1d1a10]/94 to-[#141418]/96 border-yellow-400/65',
    unearnedCard: 'bg-gradient-to-br from-yellow-500/10 via-[#16150f]/92 to-[#101014]/96 border-yellow-500/32',
    iconBg: 'bg-yellow-500/22 border border-yellow-400/40',
    unearnedIconBg: 'bg-yellow-500/10 border border-yellow-500/25',
    iconColor: 'text-yellow-300',
    unearnedIconColor: 'text-yellow-400/75',
    rankText: 'text-yellow-300',
    unearnedRankText: 'text-yellow-400/85',
    progressBar: 'bg-yellow-400/85',
    label: 'Gold',
  },
  platinum: {
    earnedCard: 'bg-gradient-to-br from-violet-500/24 via-[#191524]/94 to-[#141419]/96 border-violet-400/65',
    unearnedCard: 'bg-gradient-to-br from-violet-500/11 via-[#14121c]/92 to-[#101014]/96 border-violet-400/32',
    iconBg: 'bg-violet-500/22 border border-violet-400/40',
    unearnedIconBg: 'bg-violet-500/10 border border-violet-400/25',
    iconColor: 'text-violet-300',
    unearnedIconColor: 'text-violet-300/75',
    rankText: 'text-violet-300',
    unearnedRankText: 'text-violet-300/85',
    progressBar: 'bg-violet-400/85',
    label: 'Platinum',
  },
  diamond: {
    earnedCard: 'bg-gradient-to-br from-cyan-500/24 via-[#101d22]/94 to-[#12151a]/96 border-cyan-400/65',
    unearnedCard: 'bg-gradient-to-br from-cyan-500/11 via-[#10161a]/92 to-[#101014]/96 border-cyan-400/32',
    iconBg: 'bg-cyan-500/22 border border-cyan-400/40',
    unearnedIconBg: 'bg-cyan-500/10 border border-cyan-400/25',
    iconColor: 'text-cyan-300',
    unearnedIconColor: 'text-cyan-300/75',
    rankText: 'text-cyan-300',
    unearnedRankText: 'text-cyan-300/85',
    progressBar: 'bg-cyan-400/85',
    label: 'Diamond',
  },
};

function TierIcon({ tier, unlocked }: { tier: BadgeTier; unlocked: boolean }) {
  if (!unlocked) return <Lock className="w-4 h-4" />;
  if (tier === 'diamond') return <Flame className="w-4 h-4" />;
  if (tier === 'platinum') return <Sparkles className="w-4 h-4" />;
  if (tier === 'gold') return <Trophy className="w-4 h-4" />;
  if (tier === 'silver') return <Medal className="w-4 h-4" />;
  return <Shield className="w-4 h-4" />;
}

export const BadgesModal: React.FC<BadgesModalProps> = ({ player, history, onClose }) => {
  const [category, setCategory] = useState<BadgeCategory>('all');

  const badges = useMemo(() => {
    if (!player) return [];
    return evaluatePlayerBadges(player, history);
  }, [player, history]);

  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const visible = useMemo(() => {
    const filtered = category === 'all' ? badges : badges.filter((b) => b.category === category);
    // Order by rank lowest-first (Bronze -> Diamond), then unlocked & closest progress within each rank
    return [...filtered].sort(
      (a, b) =>
        TIER_RANK_ORDER[a.tier] - TIER_RANK_ORDER[b.tier] ||
        Number(b.unlocked) - Number(a.unlocked) ||
        b.progressPct - a.progressPct
    );
  }, [badges, category]);

  return (
    <Modal
      open={Boolean(player)}
      onClose={onClose}
      title={player ? `${player.name}'s Badges` : undefined}
      subtitle={
        player ? `${unlockedCount} of ${badges.length} unlocked across all modes` : undefined
      }
    >
      {player && (
        <div className="space-y-3.5">
          {/* Overall Completion Bar */}
          <div className="bg-[#0d0d10]/75 border border-white/[0.08] rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                <Award className="w-4 h-4" />
                Badge Collection
              </span>
              <span className="text-white tabular-nums">
                {badges.length > 0 ? Math.round((unlockedCount / badges.length) * 100) : 0}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#22222a] overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{
                  width: `${badges.length > 0 ? (unlockedCount / badges.length) * 100 : 0}%`,
                }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-cyan-400"
              />
            </div>
          </div>

          {/* Category Filter Chips */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {BADGE_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border transition-colors ${
                    active
                      ? 'accent-soft accent-text'
                      : 'bg-[#0d0d10]/70 border-white/[0.08] text-zinc-400'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Badge List */}
          <div className="space-y-2 max-h-[48vh] overflow-y-auto pr-0.5">
            {visible.map((badge) => {
              const style = TIER_STYLES[badge.tier];
              return (
                <div
                  key={badge.id}
                  className={`rounded-2xl p-3 border transition-all ${
                    badge.unlocked ? style.earnedCard : `${style.unearnedCard} opacity-85`
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        badge.unlocked
                          ? `${style.iconBg} ${style.iconColor}`
                          : `${style.unearnedIconBg} ${style.unearnedIconColor}`
                      }`}
                    >
                      <TierIcon tier={badge.tier} unlocked={badge.unlocked} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white truncate">{badge.title}</span>
                        {badge.unlocked ? (
                          <span className={`inline-flex items-center gap-0.5 text-[10px] font-bold shrink-0 ${style.rankText}`}>
                            <Check className="w-3 h-3 text-emerald-300" />
                            {style.label}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[10px] shrink-0 tabular-nums">
                            <span className={`font-bold ${style.unearnedRankText}`}>{style.label}</span>
                            <span className="text-zinc-600" aria-hidden="true">·</span>
                            <span className="font-semibold text-zinc-400">{badge.progressText}</span>
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-300/90 mt-0.5">{badge.description}</p>
                      {!badge.unlocked && (
                        <div className="h-1.5 rounded-full bg-[#22222a]/85 overflow-hidden mt-2">
                          <div
                            className={`h-full rounded-full ${style.progressBar} transition-all duration-300`}
                            style={{ width: `${badge.progressPct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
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
