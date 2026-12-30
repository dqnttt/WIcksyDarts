import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Smartphone, ChevronRight, Cloud, Copy, Download, Play, RefreshCw, Square, Upload, Volume2 } from 'lucide-react';
import { getSavedUpdateRepo, saveUpdateRepo } from '../appUpdate';
import { APP_VERSION } from '../appVersion';
import { SoundFX, VoiceCaller } from '../audio';
import { THEMES } from '../constants';
import type { AppSettings, PlayerProfile, ThemeId } from '../types';

interface SettingsViewProps {
  settings: AppSettings;
  players?: PlayerProfile[];
  clubName?: string | null;
  clubCode?: string | null;
  clubMembersCount?: number;
  onOpenClubSync?: () => void;
  onCheckForUpdates?: (repoOverride?: string) => Promise<void>;
  onUpdateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  onExportBackup: () => Promise<{ ok: boolean; message: string }>;
  onCopyBackup?: () => Promise<{ ok: boolean; message: string }>;
  onImportBackup: (
    file: File,
    mode?: 'replace' | 'merge'
  ) => Promise<{ ok: boolean; message: string }>;
}

const SwitchRow: React.FC<{
  title: string;
  description: string;
  active: boolean;
  onToggle: () => void;
}> = ({ title, description, active, onToggle }) => (
  <button
    type="button"
    onClick={onToggle}
    className="w-full py-3 flex items-center justify-between gap-3 text-left min-h-[58px] active:opacity-80 transition-opacity"
  >
    <div className="min-w-0">
      <div className="text-sm font-bold text-white">{title}</div>
      <div className="text-xs text-zinc-400 mt-0.5">{description}</div>
    </div>
    <div
      className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 flex items-center ${
        active ? 'accent-bg justify-end' : 'bg-zinc-800 justify-start'
      }`}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 520, damping: 32 }}
        className={`w-5 h-5 rounded-full shadow-md ${
          active ? 'bg-white' : 'bg-zinc-400'
        }`}
      />
    </div>
  </button>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  players = [],
  clubName,
  clubCode,
  clubMembersCount = 0,
  onOpenClubSync,
  onCheckForUpdates,
  onUpdateSetting,
  onExportBackup,
  onCopyBackup,
  onImportBackup,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [importMode, setImportMode] = useState<'replace' | 'merge'>('replace');
  const [backupStatus, setBackupStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [updateRepo, setUpdateRepo] = useState<string>(() => getSavedUpdateRepo());
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [previewingSong, setPreviewingSong] = useState(false);
  const voiceRate =
    typeof settings.voiceRate === 'number'
      ? Math.max(0.85, Math.min(1.2, settings.voiceRate))
      : 1.0;
  const voiceVolume =
    typeof settings.voiceVolume === 'number' && Number.isFinite(settings.voiceVolume)
      ? Math.max(0, Math.min(1, settings.voiceVolume))
      : 1.0;
  const victoryMusicVolume =
    typeof settings.victoryMusicVolume === 'number' && Number.isFinite(settings.victoryMusicVolume)
      ? Math.max(0, Math.min(1, settings.victoryMusicVolume))
      : 1.0;
  const gradientSpeed =
    typeof settings.gradientSpeed === 'number' && Number.isFinite(settings.gradientSpeed)
      ? Math.max(0, Math.min(3, settings.gradientSpeed))
      : 1.0;
  const isGradientTheme = (settings.theme || '').startsWith('grad_');

  useEffect(() => {
    return () => {
      SoundFX.stopVictorySong();
    };
  }, []);

  return (
    <div className="space-y-4">
      <div className="pt-1">
        <h1 className="font-display text-5xl font-black uppercase tracking-tight text-white leading-[0.88]">
          Settings
        </h1>
        <p className="text-xs text-zinc-400 mt-1">
          Controls, sound, announcer voice, themes &amp; backups
        </p>
      </div>

      {onOpenClubSync && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.985 }}
          onClick={onOpenClubSync}
          className={`w-full surface-card rounded-2xl p-4 flex items-center justify-between gap-3 text-left border transition-colors ${
            clubName ? 'border-emerald-500/35' : 'border-white/[0.08]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                clubName ? 'bg-emerald-500/15 text-emerald-400' : 'surface-inset accent-text'
              }`}
            >
              <Cloud className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-xl font-extrabold uppercase tracking-tight text-white leading-none flex items-center gap-2 truncate">
                <span>{clubName ? clubName : 'Shared Club Sync'}</span>
                {clubCode && (
                  <span className="font-mono-stat text-xs accent-text font-black">
                    {clubCode}
                  </span>
                )}
              </div>
              <div className="text-xs text-zinc-400 mt-1 truncate">
                {clubName
                  ? `${clubMembersCount} phone${clubMembersCount === 1 ? '' : 's'} connected · Manage club`
                  : 'Share live stats & rosters across mates’ phones'}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
        </motion.button>
      )}

      {/* Controls & Display */}
      <section className="surface-card rounded-2xl px-4 py-3.5 space-y-3">
        <h2 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none pb-2 hairline-b">
          Scoring &amp; Display
        </h2>

        {players.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400">
              <Smartphone className="w-3.5 h-3.5 accent-text shrink-0" />
              <span>Primary Player (This Phone)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {players.map((p) => {
                const active = settings.defaultPlayerId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onUpdateSetting('defaultPlayerId', active ? undefined : p.id)}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 min-h-[38px] transition-colors ${
                      active
                        ? 'accent-soft text-white border-current'
                        : 'surface-inset text-zinc-300'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="whitespace-nowrap">{p.name}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-zinc-500">
              Always selected first when starting practice on this phone.
            </p>
          </div>
        )}

        <div className="divide-y divide-white/[0.07] pt-1 hairline-t">
          <SwitchRow
            title="Keep Screen Awake"
            description="Prevent display dimming during active matches"
            active={settings.keepScreenAwake}
            onToggle={() => onUpdateSetting('keepScreenAwake', !settings.keepScreenAwake)}
          />
          <SwitchRow
            title="Tournament Bracket"
            description="Show the Bracket button on the Play screen"
            active={settings.showTournamentBracket !== false}
            onToggle={() =>
              onUpdateSetting('showTournamentBracket', settings.showTournamentBracket === false)
            }
          />
          <SwitchRow
            title="Fit Screen (No Scroll)"
            description="Condense scoreboards and controls during scoring so everything stays on one screen"
            active={settings.compactScoring !== false}
            onToggle={() =>
              onUpdateSetting('compactScoring', settings.compactScoring === false)
            }
          />
          <SwitchRow
            title="Low Power Mode"
            description="Disable blurs, glow animations, particle bursts, and transitions for older or slower phones"
            active={Boolean(settings.lowPowerMode)}
            onToggle={() => onUpdateSetting('lowPowerMode', !settings.lowPowerMode)}
          />
        </div>
        <p className="text-[11px] text-zinc-400 pt-2 hairline-t">
          Checkout finishing doubles are set per player in the <strong className="text-zinc-200">Players</strong> tab.
        </p>
      </section>

      <section className="surface-card rounded-2xl px-4 py-3.5 space-y-2">
        <h2 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none pb-2 hairline-b">
          Sound &amp; Announcer
        </h2>
        <div className="divide-y divide-white/[0.07]">
          <SwitchRow
            title="Dart Thuds & Crowd"
            description="Deep bristle-board impacts and crowd cheers"
            active={settings.soundEnabled}
            onToggle={() => onUpdateSetting('soundEnabled', !settings.soundEnabled)}
          />
          <SwitchRow
            title="Haptic Feedback"
            description="Tactile vibration when tapping scores and buttons"
            active={settings.hapticsEnabled !== false}
            onToggle={() => {
              const next = settings.hapticsEnabled === false;
              onUpdateSetting('hapticsEnabled', next);
              SoundFX.hapticsEnabled = next;
              if (next) SoundFX.haptic('single');
            }}
          />
          <SwitchRow
            title="Pro British Male Announcer"
            description="Authentic UK championship referee callouts across all modes"
            active={settings.voiceEnabled}
            onToggle={() => onUpdateSetting('voiceEnabled', !settings.voiceEnabled)}
          />
          <SwitchRow
            title="Victory Song"
            description="Play the celebration song whenever someone wins a match"
            active={settings.victoryMusicEnabled !== false}
            onToggle={() => {
              const next = settings.victoryMusicEnabled === false;
              onUpdateSetting('victoryMusicEnabled', next);
              SoundFX.victoryMusicEnabled = next;
              if (!next) {
                SoundFX.stopVictorySong();
              }
            }}
          />
        </div>

        {/* Voice Controls */}
        <div className="pt-3 hairline-t space-y-3">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-400 font-medium">Announcer Volume</span>
              <span className="font-mono-stat text-zinc-200">{Math.round(voiceVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={voiceVolume}
              onChange={(e) => onUpdateSetting('voiceVolume', Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-zinc-400 font-medium">Victory Song Volume</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (previewingSong) {
                      SoundFX.stopVictorySong();
                      setPreviewingSong(false);
                    } else {
                      SoundFX.enabled = true;
                      SoundFX.victoryMusicEnabled = true;
                      SoundFX.setVictoryVolume(victoryMusicVolume > 0 ? victoryMusicVolume : 0.5);
                      if (victoryMusicVolume <= 0) {
                        onUpdateSetting('victoryMusicVolume', 0.5);
                      }
                      SoundFX.playVictorySong();
                      setPreviewingSong(true);
                    }
                  }}
                  className="px-2 py-0.5 rounded-md surface-key text-[10px] font-bold accent-text inline-flex items-center gap-1 min-h-[24px]"
                >
                  {previewingSong ? (
                    <>
                      <Square className="w-2.5 h-2.5 fill-current" />
                      Stop
                    </>
                  ) : (
                    <>
                      <Play className="w-2.5 h-2.5 fill-current" />
                      Preview
                    </>
                  )}
                </button>
                <span className="font-mono-stat text-zinc-200 w-9 text-right">
                  {Math.round(victoryMusicVolume * 100)}%
                </span>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={victoryMusicVolume}
              onChange={(e) => {
                const nextVol = Number(e.target.value);
                onUpdateSetting('victoryMusicVolume', nextVol);
                SoundFX.setVictoryVolume(nextVol);
              }}
              className="w-full accent-[var(--accent)]"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-400 font-medium">Callout Speed</span>
              <span className="font-mono-stat text-zinc-200">{voiceRate.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.85}
              max={1.2}
              step={0.05}
              value={voiceRate}
              onChange={(e) => onUpdateSetting('voiceRate', Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => {
                SoundFX.enabled = true;
                SoundFX.hapticsEnabled = true;
                SoundFX.dartThud('single');
                setTimeout(() => SoundFX.dartThud('triple'), 260);
                setTimeout(() => SoundFX.dartThud('innerBull'), 540);
              }}
              className="py-2.5 rounded-lg surface-key text-zinc-100 font-bold text-xs min-h-[42px] inline-flex items-center justify-center gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5 accent-text" />
              Test Thuds &amp; Haptics
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => {
                SoundFX.enabled = true;
                VoiceCaller.enabled = true;
                VoiceCaller.voiceName = 'ryan';
                VoiceCaller.rate = voiceRate;
                VoiceCaller.volume = voiceVolume;
                VoiceCaller.testCallout();
              }}
              className="py-2.5 rounded-lg accent-soft accent-text border font-bold text-xs min-h-[42px] inline-flex items-center justify-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Test Voice
            </motion.button>
          </div>
        </div>
      </section>

      <section className="surface-card rounded-2xl p-4 space-y-3.5">
        <div className="flex items-baseline justify-between pb-2 hairline-b">
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none">
            App Theme
          </h2>
          <span className="text-xs font-bold accent-text">
            {THEMES.find((t) => t.id === settings.theme)?.label ?? 'Emerald'}
          </span>
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-zinc-400">Gradient Themes</div>
          <div className="grid grid-cols-4 gap-2">
            {THEMES.filter((t) => t.isGradient).map((t) => {
              const active = settings.theme === t.id;
              return (
                <motion.button
                  key={t.id}
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={() => onUpdateSetting('theme', t.id as ThemeId)}
                  className={`py-2.5 px-1 rounded-xl border flex flex-col items-center gap-1.5 min-h-[64px] transition-colors ${
                    active
                      ? 'bg-[#1c1c22] border-white'
                      : 'surface-inset opacity-85 hover:opacity-100'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg shadow-sm ${
                      active ? 'ring-2 ring-white ring-offset-2 ring-offset-[#1c1c22] gradient-swatch-live' : ''
                    }`}
                    style={{
                      background:
                        active && isGradientTheme
                          ? 'var(--accent-gradient)'
                          : t.swatch,
                    }}
                  />
                  <span className={`text-[10px] font-bold leading-tight text-center ${active ? 'text-white' : 'text-zinc-300'}`}>
                    {t.label}
                  </span>
                </motion.button>
              );
            })}
          </div>

          {/* Gradient Wave Speed Control */}
          <div className={`surface-inset rounded-xl p-3 space-y-2.5 mt-2 ${!isGradientTheme ? 'opacity-65' : ''}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-bold text-zinc-200">Gradient Wave Speed</div>
              <span className="font-mono-stat text-[11px] font-bold accent-text">
                {gradientSpeed === 0 ? 'Off (Static)' : `${gradientSpeed.toFixed(2).replace(/\.00$/, '.0').replace(/(\.\d)0$/, '$1')}x`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={3}
              step={0.25}
              value={gradientSpeed}
              aria-label="Gradient wave speed"
              onChange={(e) => onUpdateSetting('gradientSpeed', Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
            <div className="grid grid-cols-5 gap-1">
              {(
                [
                  { val: 0, label: 'Off' },
                  { val: 0.5, label: 'Slow' },
                  { val: 1, label: 'Normal' },
                  { val: 2, label: 'Fast' },
                  { val: 3, label: 'Turbo' },
                ] as const
              ).map((preset) => {
                const active = gradientSpeed === preset.val;
                return (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => {
                      SoundFX.tap();
                      onUpdateSetting('gradientSpeed', preset.val);
                    }}
                    className={`py-1.5 rounded-lg text-[10px] font-bold min-h-[32px] transition-colors ${
                      active ? 'accent-btn' : 'surface-key text-zinc-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            {!isGradientTheme ? (
              <p className="text-[10px] text-zinc-500">
                Select any gradient theme above to see the wave flow across the app.
              </p>
            ) : settings.lowPowerMode ? (
              <p className="text-[10px] text-amber-300/90">
                Low Power Mode is on — turn it off to animate the gradient wave.
              </p>
            ) : null}
          </div>
        </div>

        <div className="space-y-2 pt-2 hairline-t">
          <div className="text-[11px] font-semibold text-zinc-400">Solid Themes</div>
          <div className="grid grid-cols-4 gap-2">
            {THEMES.filter((t) => !t.isGradient).map((t) => {
              const active = settings.theme === t.id;
              return (
                <motion.button
                  key={t.id}
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={() => onUpdateSetting('theme', t.id as ThemeId)}
                  className={`py-2.5 px-1 rounded-xl border flex flex-col items-center gap-1.5 min-h-[64px] transition-colors ${
                    active
                      ? 'bg-[#1c1c22] border-white'
                      : 'surface-inset opacity-80 hover:opacity-100'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-md ${
                      active ? 'ring-2 ring-white ring-offset-2 ring-offset-[#1c1c22]' : ''
                    }`}
                    style={{ background: t.swatch }}
                  />
                  <span className={`text-[11px] font-bold ${active ? 'text-white' : 'text-zinc-300'}`}>
                    {t.label}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="surface-card rounded-2xl px-4 py-3.5">
        <h2 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none pb-2 hairline-b">
          Killer House Rules
        </h2>
        <div className="divide-y divide-white/[0.07]">
          <SwitchRow
            title="Single Killer Crown"
            description="Only one player can be Killer at a time"
            active={settings.killerSingleKillerOnly}
            onToggle={() =>
              onUpdateSetting('killerSingleKillerOnly', !settings.killerSingleKillerOnly)
            }
          />
          <SwitchRow
            title="Regain Life on Double"
            description="Own Double restores +1 life when below max"
            active={settings.killerAllowRegainLife}
            onToggle={() =>
              onUpdateSetting('killerAllowRegainLife', !settings.killerAllowRegainLife)
            }
          />
        </div>
      </section>

      <section className="surface-card rounded-2xl p-4 space-y-3">
        <h2 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none pb-2 hairline-b">
          Device Backup
        </h2>
        <p className="text-xs text-zinc-400 leading-relaxed">
          Data stays stored locally on your device. Export, import, or copy JSON backups anytime.
        </p>

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold text-zinc-400">Import Behavior</span>
          <div className="inline-flex items-center p-1 rounded-lg bg-[#0d0d10] border border-white/[0.08] gap-1">
            {(
              [
                { id: 'replace', label: 'Replace' },
                { id: 'merge', label: 'Merge' },
              ] as const
            ).map((opt) => {
              const active = importMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setImportMode(opt.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap min-h-[34px] transition-colors ${
                    active ? 'accent-btn' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={async () => {
              const res = await onExportBackup();
              setBackupStatus(res);
            }}
            className="py-3 rounded-xl accent-btn font-bold text-xs min-h-[46px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            Export JSON
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => fileRef.current?.click()}
            className="py-3 rounded-xl surface-key text-white font-bold text-xs min-h-[46px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Upload className="w-4 h-4 shrink-0" />
            Import File
          </motion.button>
          {onCopyBackup && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={async () => {
                const res = await onCopyBackup();
                setBackupStatus(res);
              }}
              className="col-span-2 py-2.5 rounded-xl surface-inset border border-white/10 text-zinc-200 font-bold text-xs min-h-[42px] inline-flex items-center justify-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5 accent-text shrink-0" />
              Copy Backup JSON
            </motion.button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json,.txt"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) {
                const res = await onImportBackup(file, importMode);
                setBackupStatus(res);
              }
              e.target.value = '';
            }}
          />
        </div>

        {backupStatus && (
          <p
            className={`text-xs font-semibold leading-snug ${
              backupStatus.ok ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {backupStatus.message}
          </p>
        )}
      </section>

      <section className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex items-baseline justify-between pb-2 hairline-b">
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white leading-none">
            App Updates
          </h2>
          <span className="font-mono-stat text-xs font-bold accent-text">
            v{APP_VERSION}
          </span>
        </div>
        <p className="text-xs text-zinc-400 leading-relaxed">
          Check your GitHub Releases repo for instant in-app updates (and APK builds)—free with no server limits.
        </p>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-zinc-400 block">
            GitHub Releases Repo
          </label>
          <input
            type="text"
            value={updateRepo}
            onChange={(e) => setUpdateRepo(e.target.value)}
            onBlur={() => {
              const saved = saveUpdateRepo(updateRepo);
              setUpdateRepo(saved);
            }}
            placeholder="username/wicksy-darts-releases"
            className="w-full px-3 py-2.5 rounded-xl bg-[#0d0d10] border border-white/12 text-xs font-mono-stat text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/25"
          />
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          disabled={checkingUpdate || !onCheckForUpdates}
          onClick={async () => {
            if (!onCheckForUpdates) return;
            const saved = saveUpdateRepo(updateRepo);
            setUpdateRepo(saved);
            setCheckingUpdate(true);
            try {
              await onCheckForUpdates(saved);
            } finally {
              setCheckingUpdate(false);
            }
          }}
          className="w-full py-3 rounded-xl surface-key text-white font-bold text-xs min-h-[44px] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 accent-text ${checkingUpdate ? 'animate-spin' : ''}`} />
          {checkingUpdate ? 'Checking GitHub...' : 'Check for Updates'}
        </motion.button>
      </section>
    </div>
  );
};
