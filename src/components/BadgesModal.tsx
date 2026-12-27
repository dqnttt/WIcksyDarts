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

const TIER_STYLES: Record<BadgeTier, { border: string; iconBg: string; iconColor: string; label: string }> = {
  bronze: {
    border: 'border-amber-700/50',
    iconBg: 'bg-amber-900/40',
    iconColor: 'text-amber-400',
    label: 'Bronze',
  },
  silver: {
    border: 'border-slate-400/55',
    iconBg: 'bg-zinc-700/45',
    iconColor: 'text-zinc-200',
    label: 'Silver',
  },
  gold: {
    border: 'border-yellow-400/65',
    iconBg: 'bg-yellow-500/20',
    iconColor: 'text-yellow-300',
    label: 'Gold',
  },
  platinum: {
    border: 'border-violet-400/65',
    iconBg: 'bg-violet-500/20',
    iconColor: 'text-violet-300',
    label: 'Platinum',
  },
  diamond: {
    border: 'border-cyan-400/65',
    iconBg: 'bg-cyan-500/20',
    iconColor: 'text-cyan-300',
    label: 'Diamond',
  },
};

function TierIcon({ tier, unlocked }: { tier: BadgeTier; unlocked: boolean }) {
  if (!unlocked) return <Lock className="w-4 h-4 text-zinc-500" />;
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
    // Show unlocked badges first, then closest progress
    return [...filtered].sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || b.progressPct - a.progressPct);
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
                    badge.unlocked
                      ? `bg-[#16161b]/90 ${style.border}`
                      : 'bg-[#0d0d10]/55 border-white/[0.08] opacity-75'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        badge.unlocked ? `${style.iconBg} ${style.iconColor}` : 'bg-[#16161b]'
                      }`}
                    >
                      <TierIcon tier={badge.tier} unlocked={badge.unlocked} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white truncate">{badge.title}</span>
                        {badge.unlocked ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-300 shrink-0">
                            <Check className="w-3 h-3" />
                            {style.label}
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-zinc-400 tabular-nums shrink-0">
                            {badge.progressText}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5">{badge.description}</p>
                      {!badge.unlocked && (
                        <div className="h-1.5 rounded-full bg-[#22222a] overflow-hidden mt-2">
                          <div
                            className="h-full rounded-full accent-bg transition-all duration-300"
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
