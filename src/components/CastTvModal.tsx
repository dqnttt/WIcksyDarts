import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Cast, Check, Copy, Eye, Monitor, RefreshCw, Tv } from 'lucide-react';
import { Modal } from './Modal';

interface CastTvModalProps {
  open: boolean;
  onClose: () => void;
  castUrl: string;
  roomCode: string;
  viewers: number;
  onRefreshStatus: () => void;
  onPreviewTv: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

type PresentationRequestCtor = new (url: string) => {
  start: () => Promise<unknown>;
};

export const CastTvModal: React.FC<CastTvModalProps> = ({
  open,
  onClose,
  castUrl,
  roomCode,
  viewers,
  onRefreshStatus,
  onPreviewTv,
  onNotify,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [casting, setCasting] = useState(false);

  const canPresent =
    typeof window !== 'undefined' &&
    typeof (window as unknown as { PresentationRequest?: PresentationRequestCtor })
      .PresentationRequest === 'function';

  useEffect(() => {
    if (!open || !castUrl) return;
    let active = true;
    onRefreshStatus();
    QRCode.toDataURL(castUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#09090b',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    const poll = setInterval(onRefreshStatus, 4000);
    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [open, castUrl, onRefreshStatus]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(castUrl);
      setCopied(true);
      onNotify('TV link copied');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Copy blocked — scan the QR code instead', true);
    }
  };

  const handleNativeCast = async () => {
    const Ctor = (window as unknown as { PresentationRequest?: PresentationRequestCtor })
      .PresentationRequest;
    if (!Ctor || !castUrl) {
      await handleCopy();
      return;
    }
    setCasting(true);
    try {
      const req = new Ctor(castUrl);
      await req.start();
      onNotify('Casting live scoreboard to TV');
      setTimeout(onRefreshStatus, 1500);
    } catch {
      onNotify('Cast canceled or no compatible TV found. Use the QR or link below.');
    } finally {
      setCasting(false);
    }
  };

  const isConnected = viewers > 0;

  return (
    <Modal open={open} onClose={onClose} title="Cast to TV">
      <div className="space-y-4">
        {/* Live Connection Banner */}
        <div
          className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 ${
            isConnected
              ? 'bg-emerald-950/45 border-emerald-500/40 text-emerald-200'
              : 'surface-inset text-zinc-300'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'
              }`}
            />
            <div className="min-w-0">
              <div className="text-xs font-bold leading-tight">
                {isConnected
                  ? `TV Live · ${viewers} ${viewers === 1 ? 'screen' : 'screens'} connected`
                  : 'Waiting for TV screen'}
              </div>
              <div className="text-[11px] text-zinc-400 leading-tight mt-0.5">
                Room <span className="font-mono-stat font-bold text-zinc-200">{roomCode.toUpperCase()}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onRefreshStatus}
            aria-label="Refresh TV connection"
            className="w-8 h-8 rounded-lg surface-key flex items-center justify-center text-zinc-300 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* How second-screen scoring works */}
        <div className="surface-card rounded-xl p-3.5 space-y-2 text-xs text-zinc-300 leading-relaxed">
          <div className="flex items-center gap-2 font-bold text-white">
            <Tv className="w-4 h-4 accent-text shrink-0" />
            <span>Score on your phone, display on the TV</span>
          </div>
          <p className="text-[11px] text-zinc-400">
            Keep this phone on the regular keypad while your TV, laptop, or tablet opens the link below. It automatically switches into a big live scoreboard and updates on every dart.
          </p>
        </div>

        {/* Primary Action: Native Cast (when supported by Chrome/Android) */}
        {canPresent && (
          <button
            type="button"
            onClick={handleNativeCast}
            disabled={casting}
            className="w-full py-3 rounded-xl accent-btn font-bold text-sm min-h-[48px] inline-flex items-center justify-center gap-2"
          >
            <Cast className="w-4 h-4" />
            {casting ? 'Connecting to TV...' : 'Cast to TV / Display'}
          </button>
        )}

        {/* Scannable QR Code */}
        <div className="surface-inset rounded-2xl p-4 flex flex-col items-center gap-2.5">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Scan to open Wicksy Darts TV scoreboard"
              className="w-44 h-44 rounded-xl bg-white p-1.5 shadow-lg"
            />
          ) : (
            <div className="w-44 h-44 rounded-xl bg-zinc-900 flex items-center justify-center text-xs text-zinc-500">
              <Monitor className="w-8 h-8 opacity-40" />
            </div>
          )}
          <div className="text-[11px] text-zinc-400 text-center">
            Scan with a tablet or phone, or open the link below on your TV browser
          </div>
        </div>

        {/* Copy Link + Preview */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={castUrl}
              aria-label="TV scoreboard URL"
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-[#0d0d10] border border-white/12 text-[11px] font-mono-stat text-zinc-200 truncate"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="px-3.5 py-2.5 rounded-xl surface-key text-xs font-bold text-white min-h-[42px] inline-flex items-center gap-1.5 shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onPreviewTv();
            }}
            className="w-full py-2.5 rounded-xl surface-inset text-xs font-bold text-zinc-300 hover:text-white min-h-[42px] inline-flex items-center justify-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" />
            Preview TV Screen on This Device
          </button>
        </div>
      </div>
    </Modal>
  );
};
