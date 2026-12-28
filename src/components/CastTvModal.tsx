import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Cast,
  Check,
  ChevronDown,
  Copy,
  Eye,
  Monitor,
  RefreshCw,
  Tv,
  Users,
} from 'lucide-react';
import { SoundFX } from '../audio';
import { Modal } from './Modal';

interface CastTvModalProps {
  open: boolean;
  onClose: () => void;
  castUrl: string;
  roomCode: string;
  effectiveRoomCode: string;
  clubName?: string | null;
  useClubTv: boolean;
  onToggleUseClubTv: (useClub: boolean) => void;
  onRegenerateRoomCode: () => void;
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
  effectiveRoomCode,
  clubName,
  useClubTv,
  onToggleUseClubTv,
  onRegenerateRoomCode,
  viewers,
  onRefreshStatus,
  onPreviewTv,
  onNotify,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [casting, setCasting] = useState(false);
  const [webFallbackOpen, setWebFallbackOpen] = useState(false);

  const canPresent =
    typeof window !== 'undefined' &&
    typeof (window as unknown as { PresentationRequest?: PresentationRequestCtor })
      .PresentationRequest === 'function';

  useEffect(() => {
    if (!open) return;
    onRefreshStatus();
    const poll = setInterval(onRefreshStatus, 4000);
    return () => clearInterval(poll);
  }, [open, onRefreshStatus]);

  useEffect(() => {
    if (!open || !webFallbackOpen || !castUrl) return;
    let active = true;
    QRCode.toDataURL(castUrl, {
      width: 220,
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
    return () => {
      active = false;
    };
  }, [open, webFallbackOpen, castUrl]);

  const isClubBroadcast = Boolean(clubName && useClubTv);
  const displayCode = isClubBroadcast ? effectiveRoomCode : roomCode.toUpperCase();

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(displayCode);
      setCopiedCode(true);
      onNotify('TV room code copied');
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      onNotify('Copy blocked — type the code shown on screen', true);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(castUrl);
      setCopiedUrl(true);
      onNotify('TV browser link copied');
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      onNotify('Copy blocked — scan the QR code instead', true);
    }
  };

  const handleNativeCast = async () => {
    const Ctor = (window as unknown as { PresentationRequest?: PresentationRequestCtor })
      .PresentationRequest;
    if (!Ctor || !castUrl) {
      await handleCopyUrl();
      return;
    }
    setCasting(true);
    try {
      const req = new Ctor(castUrl);
      await req.start();
      onNotify('Casting live scoreboard to TV');
      setTimeout(onRefreshStatus, 1500);
    } catch {
      onNotify('No wireless browser display found — use Watch TV Screen inside the app instead.');
    } finally {
      setCasting(false);
    }
  };

  const isConnected = viewers > 0;

  return (
    <Modal open={open} onClose={onClose} title="Cast to TV">
      <div className="space-y-3.5">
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
                  ? `TV Live · ${viewers} ${viewers === 1 ? 'screen' : 'screens'} watching`
                  : 'Broadcasting live inside Wicksy Darts'}
              </div>
              <div className="text-[11px] text-zinc-400 leading-tight mt-0.5 truncate">
                {isClubBroadcast
                  ? `Auto-casting to Club "${clubName}"`
                  : `In-app code ${displayCode} · With celebrations & sound`}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              SoundFX.tap();
              onRefreshStatus();
            }}
            aria-label="Refresh TV connection"
            className="w-8 h-8 rounded-lg surface-key flex items-center justify-center text-zinc-300 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* In-App TV Connection Card (No Link Needed) */}
        <div className="surface-card-active rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <Tv className="w-4 h-4 accent-text shrink-0" />
            <span>Connect a Second Device Inside the App</span>
          </div>
          <p className="text-[11px] text-zinc-300 leading-relaxed">
            Open Wicksy Darts on a tablet, spare phone, or Android TV, tap{' '}
            <strong className="text-white">Watch TV Screen</strong> on Play, and connect with zero browser links.
          </p>

          {clubName && (
            <button
              type="button"
              onClick={() => {
                SoundFX.tap();
                onToggleUseClubTv(!useClubTv);
              }}
              className={`w-full px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors ${
                useClubTv
                  ? 'bg-emerald-950/50 border-emerald-500/45 text-emerald-100'
                  : 'surface-inset text-zinc-300'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Users className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">1-Tap Club Auto-Cast</div>
                  <div className="text-[10px] opacity-80 truncate">
                    {useClubTv
                      ? `Any phone in "${clubName}" connects with 1 tap`
                      : 'Tap to auto-cast to your Shared Club'}
                  </div>
                </div>
              </div>
              <span className="font-mono-stat text-[11px] font-black uppercase shrink-0">
                {useClubTv ? 'ON' : 'OFF'}
              </span>
            </button>
          )}

          {!isClubBroadcast && (
            <div className="surface-inset rounded-xl p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  TV Room Code
                </div>
                <div className="font-mono-stat text-2xl sm:text-3xl font-black tracking-[0.2em] text-white mt-0.5">
                  {displayCode}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.tap();
                    onRegenerateRoomCode();
                  }}
                  aria-label="Generate new TV code"
                  className="w-10 h-10 rounded-xl surface-key flex items-center justify-center text-zinc-300"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="h-10 px-3 rounded-xl surface-key text-xs font-bold text-white inline-flex items-center gap-1.5"
                >
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedCode ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Open / Preview TV on This Device */}
        <button
          type="button"
          onClick={() => {
            SoundFX.tap();
            onClose();
            onPreviewTv();
          }}
          className="w-full py-3 rounded-xl accent-btn font-bold text-sm min-h-[46px] inline-flex items-center justify-center gap-2"
        >
          <Eye className="w-4 h-4" />
          Open TV Screen on This Device
        </button>

        {/* Native Chrome/Android Cast if available */}
        {canPresent && (
          <button
            type="button"
            onClick={handleNativeCast}
            disabled={casting}
            className="w-full py-2.5 rounded-xl surface-key font-bold text-xs text-zinc-100 min-h-[42px] inline-flex items-center justify-center gap-2"
          >
            <Cast className="w-4 h-4 accent-text" />
            {casting ? 'Connecting to TV...' : 'Cast to Wireless Display'}
          </button>
        )}

        {/* Collapsible Browser Link / QR Code Fallback */}
        <div className="surface-inset rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => {
              SoundFX.tap();
              setWebFallbackOpen((prev) => !prev);
            }}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-zinc-400 hover:text-zinc-200"
          >
            <span>Browser Link &amp; QR Code (Smart TV / Laptop)</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${webFallbackOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {webFallbackOpen && (
            <div className="px-3.5 pb-3.5 pt-2 hairline-t space-y-3">
              <div className="flex flex-col items-center gap-2">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Scan to open Wicksy Darts TV scoreboard"
                    className="w-40 h-40 rounded-xl bg-white p-1.5 shadow-lg"
                  />
                ) : (
                  <div className="w-40 h-40 rounded-xl bg-zinc-900 flex items-center justify-center text-xs text-zinc-500">
                    <Monitor className="w-7 h-7 opacity-40" />
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={castUrl}
                  aria-label="TV scoreboard URL"
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#0d0d10] border border-white/12 text-[11px] font-mono-stat text-zinc-200 truncate"
                />
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="px-3 py-2 rounded-xl surface-key text-xs font-bold text-white min-h-[38px] inline-flex items-center gap-1.5 shrink-0"
                >
                  {copiedUrl ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedUrl ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
