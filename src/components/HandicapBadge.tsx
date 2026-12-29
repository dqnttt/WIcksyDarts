import React from 'react';
import { Scale } from 'lucide-react';

interface HandicapBadgeProps {
  compact?: boolean;
  label?: string;
  className?: string;
}

export const HandicapBadge: React.FC<HandicapBadgeProps> = ({
  compact = false,
  label,
  className = '',
}) => (
  <span
    title="Handicapped match — excluded from records and career stats"
    className={`inline-flex items-center gap-1 rounded-md border border-amber-400/45 bg-amber-950/60 text-amber-300 font-bold uppercase tracking-wider shrink-0 select-none ${
      compact ? 'px-1.5 py-0.5 text-[10px] leading-none' : 'px-2 py-1 text-[11px] leading-none'
    } ${className}`}
  >
    <Scale className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
    <span>{label ?? (compact ? 'HCP' : 'Handicapped')}</span>
  </span>
);
