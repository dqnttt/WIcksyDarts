import React from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  Cloud,
  Download,
  RotateCcw,
  Save,
  Shuffle,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';

export interface ToastMessage {
  id: number;
  msg: string;
  isError: boolean;
  durationMs: number;
}

interface ToastBannerProps {
  toast: ToastMessage | null;
  hasStickyHeader?: boolean;
  lowPower?: boolean;
  onDismiss: () => void;
}

function getToastIcon(msg: string, isError: boolean) {
  if (isError) return AlertCircle;
  const lower = msg.toLowerCase();
  if (lower.includes('shuffled')) return Shuffle;
  if (lower.includes('undone')) return RotateCcw;
  if (lower.includes('saved') || lower.includes('backup')) return Save;
  if (lower.includes('removed') || lower.includes('deleted') || lower.includes('cleared') || lower.includes('abandoned')) return Trash2;
  if (lower.includes('muted')) return VolumeX;
  if (lower.includes('sound effects on')) return Volume2;
  if (lower.includes('club') || lower.includes('synced')) return Cloud;
  if (lower.includes('download') || lower.includes('copied')) return Download;
  if (lower.includes('tournament') || lower.includes('championship') || lower.includes('playoff') || lower.includes('sudden death') || lower.includes('win')) return Trophy;
  return Check;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({
  toast,
  hasStickyHeader = false,
  lowPower = false,
  onDismiss,
}) => {
  if (typeof document === 'undefined') return null;

  const content = (
    <div
      className={`fixed inset-x-0 z-[95] flex justify-center px-3.5 pointer-events-none ${
        hasStickyHeader
          ? 'top-[calc(max(var(--app-safe-top),0px)+66px)]'
          : 'top-[calc(max(var(--app-safe-top),0px)+14px)]'
      }`}
      aria-live="polite"
      aria-atomic="true"
    >
      <AnimatePresence mode="wait">
        {toast && (() => {
          const Icon = getToastIcon(toast.msg, toast.isError);
          const parts = toast.msg.split(/\s·\s/);
          const headline = parts[0];
          const detail = parts.length > 1 ? parts.slice(1).join(' · ') : null;

          return (
            <motion.div
              key={toast.id}
              role={toast.isError ? 'alert' : 'status'}
              initial={lowPower ? { opacity: 1 } : { opacity: 0, y: -22, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={lowPower ? { opacity: 0 } : { opacity: 0, y: -16, scale: 0.95 }}
              transition={
                lowPower
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 460, damping: 32, mass: 0.82 }
              }
              drag={lowPower ? false : 'y'}
              dragConstraints={{ top: -80, bottom: 0 }}
              dragElastic={{ top: 0.35, bottom: 0.05 }}
              onDragEnd={(_, info) => {
                if (info.offset.y < -28 || info.velocity.y < -220) {
                  onDismiss();
                }
              }}
              onClick={onDismiss}
              className={`pointer-events-auto relative overflow-hidden w-fit max-w-[min(92vw,420px)] min-w-[210px] rounded-2xl border cursor-pointer select-none ${
                toast.isError
                  ? 'bg-[#211014] border-rose-500/45 text-rose-50'
                  : 'bg-[#14151a] border-white/[0.12] text-white'
              } ${
                lowPower
                  ? ''
                  : toast.isError
                    ? 'shadow-[0_14px_34px_-10px_rgba(244,63,94,0.45),0_8px_20px_-8px_rgba(0,0,0,0.85)]'
                    : 'shadow-[0_16px_36px_-12px_rgba(0,0,0,0.9),0_0_0_1px_rgba(255,255,255,0.04)]'
              }`}
            >
              <div className="flex items-center gap-3 pl-3 pr-4 py-2.5">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    toast.isError ? 'bg-rose-500/20 text-rose-300' : 'accent-text'
                  }`}
                  style={toast.isError ? undefined : { background: 'var(--accent-soft)' }}
                >
                  <Icon className="w-4 h-4" strokeWidth={2.4} />
                </div>

                <div className="min-w-0 flex-1 py-0.5">
                  <div className="text-[13px] font-semibold leading-snug tracking-tight text-white">
                    {headline}
                  </div>
                  {detail && (
                    <div
                      className={`text-[11.5px] leading-snug mt-0.5 ${
                        toast.isError ? 'text-rose-200/80' : 'text-zinc-400'
                      }`}
                    >
                      {detail}
                    </div>
                  )}
                </div>
              </div>

              {!lowPower && (
                <div className="h-[2px] w-full bg-white/[0.06] overflow-hidden">
                  <motion.div
                    initial={{ scaleX: 1 }}
                    animate={{ scaleX: 0 }}
                    transition={{ duration: toast.durationMs / 1000, ease: 'linear' }}
                    className={`h-full w-full origin-left ${
                      toast.isError ? 'bg-rose-400/90' : 'accent-bg'
                    }`}
                  />
                </div>
              )}
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </div>
  );

  return createPortal(content, document.body);
};
