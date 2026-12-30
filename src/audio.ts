let iosHapticLabel: HTMLLabelElement | null = null;
let lastIosHapticAt = 0;

function ensureIosHapticSwitch(): HTMLLabelElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  if (iosHapticLabel && document.body.contains(iosHapticLabel)) return iosHapticLabel;
  try {
    const id = 'wicksy-haptic-switch';
    const existingLabel = document.querySelector(`label[for="${id}"]`) as HTMLLabelElement | null;
    if (existingLabel) {
      iosHapticLabel = existingLabel;
      return existingLabel;
    }
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = id;
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true');
    const label = document.createElement('label');
    label.htmlFor = id;
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText =
      'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0.01;pointer-events:none;overflow:hidden;';
    label.appendChild(input);
    document.body.appendChild(label);
    iosHapticLabel = label;
    return label;
  } catch {
    return null;
  }
}

function triggerHaptic(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
      return;
    }
    // iOS Safari 17.4+ Taptic Engine fallback via native <input type="checkbox" switch>
    const now = Date.now();
    if (now - lastIosHapticAt < 35) return;
    lastIosHapticAt = now;
    const label = ensureIosHapticSwitch();
    if (label) {
      label.click();
    }
  } catch {
    // ignore on unsupported platforms
  }
}

export type DartImpactKind = 'single' | 'double' | 'triple' | 'outerBull' | 'innerBull' | 'miss';

export interface AnnouncerVoiceOption {
  id: 'ryan' | 'thomas' | 'oliver';
  label: string;
  description: string;
}

export const ANNOUNCER_VOICES: AnnouncerVoiceOption[] = [
  {
    id: 'ryan',
    label: 'The Referee (Deep UK Male)',
    description: 'Booming championship baritone · Works 100% offline',
  },
  {
    id: 'thomas',
    label: 'Arena Caller (Bold UK Male)',
    description: 'Authoritative classic British announcer',
  },
  {
    id: 'oliver',
    label: 'Stage Caller (Crisp UK Male)',
    description: 'Sharp, lively British darts-hall voice',
  },
];

const VALID_VOICE_IDS = new Set<string>(ANNOUNCER_VOICES.map((v) => v.id));

export function normalizeAnnouncerVoice(voiceName?: string): 'ryan' | 'thomas' | 'oliver' {
  const key = (voiceName || '').toLowerCase();
  if (VALID_VOICE_IDS.has(key)) {
    return key as 'ryan' | 'thomas' | 'oliver';
  }
  if (key === 'fenrir') return 'thomas';
  if (key === 'puck') return 'oliver';
  return 'ryan';
}

function buildVictorySongUrl(): string {
  const rel = 'assets/aistudio/darts_winning_song_c20185f1.mp3';
  try {
    if (typeof document !== 'undefined' && document.baseURI) {
      return new URL(rel, document.baseURI).toString();
    }
  } catch {
    // ignore URL resolution edge cases
  }
  return `./${rel}`;
}

class SoundEngine {
  enabled = true;
  hapticsEnabled = true;
  victoryMusicEnabled = true;
  victoryMusicVolume = 1.0;
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private unlockBound = false;
  private victoryAudio: HTMLAudioElement | null = null;
  private victorySource: AudioBufferSourceNode | null = null;
  private victoryGain: GainNode | null = null;
  private victoryFadeTimer: number | null = null;
  private victoryBuffer: AudioBuffer | null = null;
  private victoryLoadPromise: Promise<AudioBuffer | null> | null = null;
  private victoryPlayToken = 0;

  constructor() {
    this.bindGestureUnlock();
  }

  private bindGestureUnlock(): void {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;
    const unlock = () => {
      const ctx = this.getAudioContext();
      if (!ctx || ctx.state === 'running') {
        window.removeEventListener('pointerdown', unlock, true);
        window.removeEventListener('touchstart', unlock, true);
        window.removeEventListener('keydown', unlock, true);
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true, capture: true });
    window.addEventListener('touchstart', unlock, { passive: true, capture: true });
    window.addEventListener('keydown', unlock, { passive: true, capture: true });
  }

  getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  isAudioSuspended(): boolean {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) return true;
    return this.ctx.state === 'suspended';
  }

  async unlockAudio(): Promise<boolean> {
    try {
      const ctx = this.getAudioContext();
      if (!ctx) return false;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      return ctx.state === 'running';
    } catch {
      return false;
    }
  }

  private ensureContext(): AudioContext | null {
    return this.getAudioContext();
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 1.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Deeper pink-brownish noise for a heavy sisal board & warm crowd roar
      b0 = 0.997 * b0 + white * 0.032;
      b1 = 0.985 * b1 + white * 0.038;
      b2 = 0.95 * b2 + white * 0.055;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.35) * 0.8));
    }
    this.noiseBuffer = buf;
    return buf;
  }

  playTone(freq: number, type: OscillatorType = 'sine', duration = 0.08, gainVal = 0.12): void {
    if (!this.enabled) return;
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch {
      // ignore audio errors
    }
  }

  haptic(kind: DartImpactKind | 'tap' | 'bust' | 'max180' | 'win' = 'single'): void {
    if (!this.hapticsEnabled) return;
    if (kind === 'tap') triggerHaptic(18);
    else if (kind === 'miss') triggerHaptic(22);
    else if (kind === 'single') triggerHaptic(26);
    else if (kind === 'double' || kind === 'outerBull') triggerHaptic([28, 22, 32]);
    else if (kind === 'triple') triggerHaptic([34, 24, 38]);
    else if (kind === 'innerBull') triggerHaptic([40, 26, 48]);
    else if (kind === 'bust') triggerHaptic([65, 45, 85]);
    else if (kind === 'max180') triggerHaptic([48, 36, 72, 36, 105]);
    else if (kind === 'win') triggerHaptic([50, 40, 80, 40, 120]);
  }

  /**
   * Deep, heavy procedural bristle-board dart impact.
   * Layered low-end sisal/cabinet thud, sub-bass punch, warm low-mid puncture noise,
   * and understated harmonic accent on doubles, trebles, and bull.
   */
  dartThud(kind: DartImpactKind = 'single'): void {
    this.haptic(kind);
    if (!this.enabled) return;
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const jitter = 0.94 + Math.random() * 0.12;

      if (kind === 'miss') {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(62 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(26, now + 0.105);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(180, now);
        gain.gain.setValueAtTime(0.32, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.115);
        osc.connect(lp);
        lp.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
        return;
      }

      // 1) Deep bristle + wooden cabinet body thud (low-pass smoothed)
      const bodyOsc = ctx.createOscillator();
      const bodyFilter = ctx.createBiquadFilter();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'triangle';
      const startFreq =
        kind === 'innerBull'
          ? 108
          : kind === 'triple'
            ? 104
            : kind === 'double'
              ? 98
              : 92;
      bodyOsc.frequency.setValueAtTime(startFreq * jitter, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(30, now + 0.095);
      bodyFilter.type = 'lowpass';
      bodyFilter.frequency.setValueAtTime(240, now);
      bodyGain.gain.setValueAtTime(kind === 'single' ? 0.44 : 0.5, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.108);
      bodyOsc.connect(bodyFilter);
      bodyFilter.connect(bodyGain);
      bodyGain.connect(ctx.destination);
      bodyOsc.start(now);
      bodyOsc.stop(now + 0.115);

      // 2) Deep sub-bass "thoomp" punch
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(68 * jitter, now);
      subOsc.frequency.exponentialRampToValueAtTime(24, now + 0.092);
      subGain.gain.setValueAtTime(0.46, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.102);
      subOsc.connect(subGain);
      subGain.connect(ctx.destination);
      subOsc.start(now);
      subOsc.stop(now + 0.11);

      // 3) Warm low-mid sisal fiber puncture transient (no harsh high hiss)
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(
        (kind === 'innerBull' ? 920 : kind === 'triple' ? 840 : 690) * jitter,
        now
      );
      filter.Q.setValueAtTime(1.5, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.36, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now, Math.random() * 0.4, 0.05);

      // 4) Soft dense wooden backboard knock
      const knockOsc = ctx.createOscillator();
      const knockGain = ctx.createGain();
      knockOsc.type = 'sine';
      knockOsc.frequency.setValueAtTime((225 + Math.random() * 40) * jitter, now);
      knockOsc.frequency.exponentialRampToValueAtTime(95, now + 0.028);
      knockGain.gain.setValueAtTime(0.11, now);
      knockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      knockOsc.connect(knockGain);
      knockGain.connect(ctx.destination);
      knockOsc.start(now);
      knockOsc.stop(now + 0.034);

      // 5) Subtle lower-register accent for doubles, trebles, and bullseye
      if (kind === 'double' || kind === 'outerBull') {
        setTimeout(() => this.playTone(392.0 * jitter, 'sine', 0.085, 0.06), 24);
      } else if (kind === 'triple') {
        setTimeout(() => this.playTone(440.0 * jitter, 'triangle', 0.09, 0.065), 22);
        setTimeout(() => this.playTone(554.37 * jitter, 'sine', 0.115, 0.055), 58);
      } else if (kind === 'innerBull') {
        setTimeout(() => this.playTone(440.0, 'triangle', 0.12, 0.08), 22);
        setTimeout(() => this.playTone(659.25, 'sine', 0.17, 0.07), 66);
      }
    } catch {
      // ignore audio errors
    }
  }

  /** Synthesized arena crowd cheer / applause swell */
  crowdCheer(intensity: 'small' | 'big' | 'max' = 'small'): void {
    if (!this.enabled) return;
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const dur = intensity === 'max' ? 1.5 : intensity === 'big' ? 1.05 : 0.65;
      const peak = intensity === 'max' ? 0.2 : intensity === 'big' ? 0.14 : 0.09;

      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(intensity === 'max' ? 980 : 820, now);
      bp.frequency.linearRampToValueAtTime(intensity === 'max' ? 1320 : 1040, now + dur * 0.4);
      bp.Q.setValueAtTime(0.6, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noise.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now, Math.random() * 0.2, dur + 0.05);
    } catch {
      // ignore audio errors
    }
  }

  tap(): void {
    this.haptic('tap');
    this.playTone(460, 'triangle', 0.032, 0.06);
  }

  hit(): void {
    this.dartThud('single');
  }

  doubleTriple(): void {
    this.dartThud('triple');
  }

  max180(): void {
    this.haptic('max180');
    this.crowdCheer('max');
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 'triangle', 0.2, 0.13), idx * 72);
    });
  }

  par(): void {
    this.dartThud('single');
    setTimeout(() => this.playTone(523.25, 'sine', 0.09, 0.08), 32);
  }

  birdie(): void {
    this.dartThud('triple');
    setTimeout(() => this.playTone(440, 'sine', 0.085, 0.09), 36);
    setTimeout(() => this.playTone(659.25, 'sine', 0.13, 0.1), 98);
  }

  bogey(): void {
    this.dartThud('miss');
    setTimeout(() => this.playTone(165, 'sine', 0.12, 0.09), 50);
    setTimeout(() => this.playTone(130, 'sine', 0.16, 0.085), 130);
  }

  bust(): void {
    this.haptic('bust');
    this.dartThud('miss');
    setTimeout(() => this.playTone(155, 'sawtooth', 0.16, 0.1), 40);
    setTimeout(() => this.playTone(110, 'sawtooth', 0.24, 0.1), 160);
  }

  holeInOne(): void {
    this.dartThud('innerBull');
    this.crowdCheer('big');
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 'sine', 0.22, 0.12), 42 + idx * 74);
    });
  }

  win(): void {
    this.haptic('win');
    this.crowdCheer('max');
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 'triangle', 0.24, 0.14), idx * 92);
    });
  }

  preloadVictorySong(): Promise<AudioBuffer | null> {
    if (typeof window === 'undefined') return Promise.resolve(null);
    if (this.victoryBuffer) return Promise.resolve(this.victoryBuffer);
    if (this.victoryLoadPromise) return this.victoryLoadPromise;

    this.victoryLoadPromise = (async () => {
      try {
        const url = buildVictorySongUrl();
        let arr: ArrayBuffer | null = null;
        if (!isOfflineOrFileProtocol() && typeof fetch === 'function') {
          try {
            const res = await fetch(url);
            if (res.ok) arr = await res.arrayBuffer();
          } catch {
            // fallback to XHR below
          }
        }
        if (!arr) {
          arr = await loadArrayBufferViaXhr(url);
        }
        if (!arr || arr.byteLength < 256) return null;
        const ctx = this.getAudioContext();
        if (!ctx) return null;
        const decoded = await ctx.decodeAudioData(arr.slice(0));
        this.victoryBuffer = decoded;
        return decoded;
      } catch {
        return null;
      } finally {
        this.victoryLoadPromise = null;
      }
    })();

    return this.victoryLoadPromise;
  }

  private clearVictoryFadeTimer(): void {
    if (this.victoryFadeTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.victoryFadeTimer);
      window.clearInterval(this.victoryFadeTimer);
      this.victoryFadeTimer = null;
    }
  }

  stopVictorySong(): void {
    this.victoryPlayToken += 1;
    this.clearVictoryFadeTimer();
    if (this.victorySource) {
      try {
        this.victorySource.onended = null;
        this.victorySource.stop(0);
        this.victorySource.disconnect();
      } catch {
        // ignore
      }
      this.victorySource = null;
    }
    if (this.victoryGain) {
      try {
        this.victoryGain.disconnect();
      } catch {
        // ignore
      }
      this.victoryGain = null;
    }
    if (this.victoryAudio) {
      try {
        this.victoryAudio.pause();
        this.victoryAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.victoryAudio = null;
    }
  }

  fadeOutVictorySong(durationMs = 1500): void {
    if (!this.victorySource && !this.victoryAudio) {
      this.stopVictorySong();
      return;
    }
    this.victoryPlayToken += 1;
    this.clearVictoryFadeTimer();
    const token = this.victoryPlayToken;
    const safeDuration = Math.max(250, durationMs);

    if (this.victorySource && this.victoryGain) {
      try {
        const ctx = this.ctx;
        if (ctx) {
          const now = ctx.currentTime;
          const gainParam = this.victoryGain.gain;
          const current = Math.max(0.001, gainParam.value);
          gainParam.cancelScheduledValues(now);
          gainParam.setValueAtTime(current, now);
          gainParam.exponentialRampToValueAtTime(0.001, now + safeDuration / 1000);
          if (typeof window !== 'undefined') {
            this.victoryFadeTimer = window.setTimeout(() => {
              if (this.victoryPlayToken === token) {
                this.stopVictorySong();
              }
            }, safeDuration + 60);
          }
          return;
        }
      } catch {
        // fall through to immediate stop
      }
    }

    if (this.victoryAudio && typeof window !== 'undefined') {
      const audio = this.victoryAudio;
      const startVol = Math.max(0, Math.min(1, audio.volume || 1));
      const startTime = Date.now();
      this.victoryFadeTimer = window.setInterval(() => {
        if (this.victoryPlayToken !== token || this.victoryAudio !== audio) {
          this.clearVictoryFadeTimer();
          return;
        }
        const progress = Math.min(1, (Date.now() - startTime) / safeDuration);
        try {
          audio.volume = Math.max(0, startVol * Math.pow(1 - progress, 1.8));
        } catch {
          // ignore
        }
        if (progress >= 1) {
          this.stopVictorySong();
        }
      }, 40);
      return;
    }

    this.stopVictorySong();
  }

  private getVictoryVolume(): number {
    return typeof this.victoryMusicVolume === 'number' && Number.isFinite(this.victoryMusicVolume)
      ? Math.max(0, Math.min(1, this.victoryMusicVolume))
      : 1.0;
  }

  setVictoryVolume(volume: number): void {
    const clamped =
      typeof volume === 'number' && Number.isFinite(volume)
        ? Math.max(0, Math.min(1, volume))
        : 1.0;
    this.victoryMusicVolume = clamped;
    if (this.victoryGain && this.ctx) {
      try {
        this.victoryGain.gain.setValueAtTime(clamped, this.ctx.currentTime);
      } catch {
        // ignore
      }
    }
    if (this.victoryAudio) {
      try {
        this.victoryAudio.volume = clamped;
      } catch {
        // ignore
      }
    }
  }

  playVictorySong(): void {
    const vol = this.getVictoryVolume();
    if (!this.enabled || !this.victoryMusicEnabled || vol <= 0 || typeof window === 'undefined') {
      return;
    }
    this.stopVictorySong();
    const token = this.victoryPlayToken;
    const url = buildVictorySongUrl();

    try {
      const ctx = this.ensureContext();
      if (ctx && this.victoryBuffer) {
        const startBuf = () => {
          if (token !== this.victoryPlayToken || !this.enabled || !this.victoryMusicEnabled) return;
          const src = ctx.createBufferSource();
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(this.getVictoryVolume(), ctx.currentTime);
          src.buffer = this.victoryBuffer;
          src.connect(gain);
          gain.connect(ctx.destination);
          this.victorySource = src;
          this.victoryGain = gain;
          src.onended = () => {
            if (this.victorySource === src) {
              this.victorySource = null;
              try {
                gain.disconnect();
              } catch {
                // ignore
              }
              if (this.victoryGain === gain) this.victoryGain = null;
            }
          };
          src.start(0);
        };
        if (ctx.state === 'suspended') {
          void ctx.resume().then(startBuf).catch(() => {});
        } else {
          startBuf();
        }
        return;
      }
    } catch {
      // fall through to HTMLAudioElement
    }

    try {
      const audio = new Audio(url);
      this.victoryAudio = audio;
      audio.volume = this.getVictoryVolume();
      audio.onended = () => {
        if (this.victoryAudio === audio) this.victoryAudio = null;
      };
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (this.victoryAudio === audio) this.victoryAudio = null;
          void this.preloadVictorySong().then((buf) => {
            if (!buf || token !== this.victoryPlayToken || !this.enabled || !this.victoryMusicEnabled) {
              return;
            }
            try {
              const ctx = this.ensureContext();
              if (!ctx) return;
              const src = ctx.createBufferSource();
              const gain = ctx.createGain();
              gain.gain.setValueAtTime(this.getVictoryVolume(), ctx.currentTime);
              src.buffer = buf;
              src.connect(gain);
              gain.connect(ctx.destination);
              this.victorySource = src;
              this.victoryGain = gain;
              src.onended = () => {
                if (this.victorySource === src) {
                  this.victorySource = null;
                  try {
                    gain.disconnect();
                  } catch {
                    // ignore
                  }
                  if (this.victoryGain === gain) this.victoryGain = null;
                }
              };
              src.start(0);
            } catch {
              // ignore
            }
          });
        });
      }
    } catch {
      // ignore audio errors
    }
  }
}

interface SpeechItem {
  text: string;
  priority: 'normal' | 'high';
  hype: boolean;
  fallbackClipKey?: string | null;
}

export type TurnDartLike =
  | string
  | {
      label?: string;
      base?: number;
      baseNum?: number;
      mult?: number;
    };

export function isBedAndBreakfastTurn(darts?: ReadonlyArray<TurnDartLike> | null): boolean {
  if (!Array.isArray(darts) || darts.length !== 3) return false;
  const labels = darts.map((d) => {
    if (typeof d === 'string') return d.trim().toUpperCase();
    if (d && typeof d.label === 'string') return d.label.trim().toUpperCase();
    const base = d?.base ?? d?.baseNum;
    if (typeof base === 'number' && d?.mult === 1) return String(base);
    return '';
  });
  labels.sort();
  return labels[0] === '1' && labels[1] === '20' && labels[2] === '5';
}

const SCORE_CALLOUTS: Record<number, string> = {
  180: 'ONE HUNDRED AND EIGHTY!',
  177: 'One hundred and seventy-seven!',
  174: 'One hundred and seventy-four!',
  171: 'One hundred and seventy-one!',
  170: 'One hundred and seventy!',
  160: 'One hundred and sixty!',
  140: 'One hundred and forty!',
  125: 'One hundred and twenty-five!',
  121: 'One hundred and twenty-one!',
  100: 'One hundred!',
  0: 'No score!',
};

const REVERSE_SCORE_CALLOUTS = new Map<string, number>();
for (let s = 0; s <= 180; s++) {
  const canonical = (SCORE_CALLOUTS[s] ?? `${s}!`).toLowerCase().trim();
  REVERSE_SCORE_CALLOUTS.set(canonical, s);
}

const BUNDLED_MINUS_VALUES = new Set([
  2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 25, 26, 28, 30, 32, 34, 35, 36, 38, 40, 45, 50,
]);

function resolveExactClipKey(text: string): string | null {
  const norm = text.trim().toLowerCase();
  if (norm === 'one hundred and eighty! game shot, and the match!') return 'test';
  const scoreVal = REVERSE_SCORE_CALLOUTS.get(norm);
  if (scoreVal !== undefined) return `score_${scoreVal}`;
  if (norm === 'game shot!') return 'game_shot';
  if (norm === 'game shot, and the leg!') return 'leg_won';
  if (norm === 'game shot, and the set!') return 'set_won';
  if (norm === 'game shot, and the match!') return 'match_won';
  if (norm === 'double in!') return 'is_in';
  if (norm === 'bust! no score!') return 'bust';
  if (norm === 'no score!' || norm === 'no score') return 'no_score';
  if (norm === 'bullseye!') return 'bullseye';
  if (norm === 'bullseye! plus 50!' || norm === 'bullseye! plus fifty!') return 'plus_50';
  if (norm === 'single bull!' || norm === 'single bull') return 'single_bull';
  if (norm === 'bull!' || norm === 'bull') return 'bull';
  const singleMatch = norm.match(/^single\s+([1-9]|1[0-9]|20)!?$/);
  if (singleMatch) return `single_${singleMatch[1]}`;
  const doubleMatch = norm.match(/^double\s+([1-9]|1[0-9]|20)!?$/);
  if (doubleMatch) return `double_${doubleMatch[1]}`;
  const tripleMatch = norm.match(/^triple\s+([1-9]|1[0-9]|20)!?$/);
  if (tripleMatch) return `triple_${tripleMatch[1]}`;
  const closedMatch = norm.match(/^(1[5-9]|20)\s+closed!?$/);
  if (closedMatch) return `closed_${closedMatch[1]}`;
  if (norm === 'bull closed!' || norm === 'bull closed') return 'closed_bull';
  if (norm === 'need double bull!' || norm === 'need double bull') return 'need_double_bull';
  if (norm === 'need the double!' || norm === 'need the double') return 'need_double';
  if (norm === 'playoff! holes 19 and 20!' || norm === 'playoff!') return 'playoff';
  if (norm === 'sudden death!' || norm === 'sudden death') return 'sudden_death';
  if (norm === 'hole in one! ace!' || norm === 'ace!') return 'ace';
  if (norm === 'birdie!') return 'birdie';
  if (norm === 'par') return 'par';
  if (norm === 'double bogey') return 'double_bogey';
  if (norm === 'killer!') return 'killer';
  if (norm === 'own goal') return 'own_goal';
  if (norm === 'eliminated!') return 'eliminated';
  if (norm === 'one hit!') return 'hit_1';
  if (norm === 'two hits!') return 'hit_2';
  if (norm === 'three hits!') return 'hit_3';
  if (norm === 'shanghai!') return 'shanghai';
  if (norm === 'all closed! switch roles!') return 'all_closed';
  if (norm === 'halved!') return 'halved';
  if (norm === 'bed and breakfast!' || norm === 'bed and breakfast') return 'bed_and_breakfast';
  const minusMatch = norm.match(/^minus\s+(\d+)!?$/);
  if (minusMatch) {
    const val = Number(minusMatch[1]);
    if (BUNDLED_MINUS_VALUES.has(val)) return `minus_${val}`;
  }
  return null;
}

function resolveFallbackClipKey(text: string, explicitKey?: string | null): string | null {
  if (explicitKey) return explicitKey;
  const exact = resolveExactClipKey(text);
  if (exact) return exact;
  const norm = text.trim().toLowerCase();
  if (norm.startsWith('bust!')) return 'bust';
  if (norm.endsWith('is in!')) return 'is_in';
  if (/^game shot.*the match/.test(norm)) return 'match_won';
  if (/^game shot.*the set/.test(norm)) return 'set_won';
  if (/^game shot/.test(norm)) return 'leg_won';
  if (norm.includes('is the killer')) return 'killer';
  if (norm.startsWith('own goal')) return 'own_goal';
  if (norm.includes('is eliminated')) return 'eliminated';
  const hitMatch = norm.match(/^hit!.*down\s+(\d+)/);
  if (hitMatch) {
    const count = Math.min(3, Math.max(1, Number(hitMatch[1])));
    return `hit_${count}`;
  }
  if (norm.startsWith('shanghai!')) return 'shanghai';
  if (norm.includes('plus 50')) return 'plus_50';
  if (norm.startsWith('bullseye')) return 'bullseye';
  if (norm.startsWith('single bull')) return 'single_bull';
  if (norm.startsWith('bull closed')) return 'closed_bull';
  const closedMatch = norm.match(/^(1[5-9]|20)\s+closed/);
  if (closedMatch) return `closed_${closedMatch[1]}`;
  if (norm.includes('closed!')) return 'hit_2';
  const singleMatch = norm.match(/^single\s+([1-9]|1[0-9]|20)\b/);
  if (singleMatch) return `single_${singleMatch[1]}`;
  const tripleMatch = norm.match(/^triple\s+([1-9]|1[0-9]|20)\b/);
  if (tripleMatch) return `triple_${tripleMatch[1]}`;
  const doubleMatch = norm.match(/^double\s+([1-9]|1[0-9]|20)\b/);
  if (doubleMatch) return `double_${doubleMatch[1]}`;
  if (norm.startsWith('need double bull')) return 'need_double_bull';
  if (norm.startsWith('need double') || norm.startsWith('need the double')) return 'need_double';
  const onClockMatch = norm.match(/^on\s+([1-9]|1[0-9]|20)!?$/);
  if (onClockMatch) return `score_${onClockMatch[1]}`;
  if (norm.startsWith('on bull')) return 'bull';
  if (norm.startsWith('no score')) return 'no_score';
  if (norm.startsWith('minus ')) return 'no_score';
  if (norm.startsWith('playoff')) return 'playoff';
  if (norm.startsWith('sudden death')) return 'sudden_death';
  return null;
}

function isOfflineOrFileProtocol(): boolean {
  if (typeof window === 'undefined') return true;
  const proto = window.location.protocol;
  if (proto === 'file:' || proto === 'capacitor:' || proto === 'app:' || proto === 'ionic:') {
    return true;
  }
  return false;
}

function buildBundledClipUrl(clipKey: string): string {
  const rel = `voices/ryan/${clipKey}.mp3`;
  try {
    if (typeof document !== 'undefined' && document.baseURI) {
      return new URL(rel, document.baseURI).toString();
    }
  } catch {
    // ignore URL resolution edge cases
  }
  return `./${rel}`;
}

function loadArrayBufferViaXhr(url: string): Promise<ArrayBuffer | null> {
  return new Promise((resolve) => {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.responseType = 'arraybuffer';
      xhr.timeout = 4500;
      xhr.onload = () => {
        const buf = xhr.response as ArrayBuffer | null;
        if ((xhr.status === 200 || xhr.status === 0) && buf && buf.byteLength > 256) {
          resolve(buf);
        } else {
          resolve(null);
        }
      };
      xhr.onerror = () => resolve(null);
      xhr.ontimeout = () => resolve(null);
      xhr.send();
    } catch {
      resolve(null);
    }
  });
}

class VoiceCallerEngine {
  enabled = true;
  voiceName = 'ryan';
  rate = 1.0;
  pitch = 1.0;
  volume = 1.0;
  onError: ((message: string) => void) | null = null;

  private queue: SpeechItem[] = [];
  private isSpeaking = false;
  private currentAudio: HTMLAudioElement | null = null;
  private currentSource: AudioBufferSourceNode | null = null;
  private audioBufferCache = new Map<string, AudioBuffer>();
  private inFlightBuffers = new Map<string, Promise<AudioBuffer | null>>();
  private pauseMs = 130;
  private activeToken = 0;
  private serverApiUnavailable = isOfflineOrFileProtocol();
  private serverCooldownUntil = 0;

  private decodeArrayBuffer(data: ArrayBuffer): Promise<AudioBuffer | null> {
    const ctx = SoundFX.getAudioContext();
    if (!ctx || typeof ctx.decodeAudioData !== 'function') return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        // Clone slice so decodeAudioData can never detach caller references
        const copy = data.slice(0);
        const maybePromise = ctx.decodeAudioData(
          copy,
          (decoded) => resolve(decoded),
          () => resolve(null)
        );
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then(resolve).catch(() => resolve(null));
        }
      } catch {
        resolve(null);
      }
    });
  }

  private setBufferedAudio(key: string, buf: AudioBuffer): void {
    if (this.audioBufferCache.size >= 240) {
      const oldest = this.audioBufferCache.keys().next().value;
      if (oldest !== undefined) this.audioBufferCache.delete(oldest);
    }
    this.audioBufferCache.set(key, buf);
  }

  private async fetchBundledBuffer(clipKey: string): Promise<AudioBuffer | null> {
    const cacheKey = `bundled::${clipKey}`;
    const cached = this.audioBufferCache.get(cacheKey);
    if (cached) return cached;

    const existing = this.inFlightBuffers.get(cacheKey);
    if (existing) return existing;

    const promise = (async () => {
      try {
        const url = buildBundledClipUrl(clipKey);
        const raw = await loadArrayBufferViaXhr(url);
        if (!raw) return null;
        const decoded = await this.decodeArrayBuffer(raw);
        if (decoded) this.setBufferedAudio(cacheKey, decoded);
        return decoded;
      } finally {
        this.inFlightBuffers.delete(cacheKey);
      }
    })();

    this.inFlightBuffers.set(cacheKey, promise);
    return promise;
  }

  private setServerCooldown(res?: Response): void {
    let cooldownSec = 90;
    const retryAfter = res?.headers.get('retry-after');
    if (retryAfter) {
      const parsed = Number(retryAfter);
      if (Number.isFinite(parsed) && parsed > 0) {
        cooldownSec = Math.min(300, Math.max(15, parsed));
      }
    }
    this.serverCooldownUntil = Math.max(this.serverCooldownUntil, Date.now() + cooldownSec * 1000);
  }

  private async fetchServerBuffer(
    text: string,
    voice: string,
    hype: boolean,
    fallbackClipKey?: string | null
  ): Promise<AudioBuffer | null> {
    if (this.serverApiUnavailable || Date.now() < this.serverCooldownUntil || typeof fetch !== 'function') {
      return null;
    }

    const cacheKey = `srv::${voice}::${hype ? 'hype' : 'std'}::${text}`;
    const cached = this.audioBufferCache.get(cacheKey);
    if (cached) return cached;

    const existing = this.inFlightBuffers.get(cacheKey);
    if (existing) return existing;

    const promise = (async () => {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 3200) : null;
      try {
        const res = await fetch('./api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            voice,
            hype,
            ...(fallbackClipKey ? { fallbackClipKey } : {}),
          }),
          signal: controller?.signal,
        });
        if (res.status === 204 || res.status === 429 || res.status === 503) {
          this.setServerCooldown(res);
          return null;
        }
        if (!res.ok) {
          if (res.status === 404 || res.status === 405) {
            // Standalone static/APK host without Node API server
            this.serverApiUnavailable = true;
          } else {
            this.setServerCooldown(res);
          }
          return null;
        }
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('audio') && !contentType.includes('mpeg')) {
          this.serverApiUnavailable = true;
          return null;
        }
        const isFallback = res.headers.get('x-tts-cache') === 'FALLBACK';
        if (isFallback) {
          this.setServerCooldown(res);
        }
        const raw = await res.arrayBuffer();
        if (!raw || raw.byteLength <= 256) return null;
        const decoded = await this.decodeArrayBuffer(raw);
        if (decoded && !isFallback) this.setBufferedAudio(cacheKey, decoded);
        return decoded;
      } catch {
        // Offline or APK shell without backend server — seamlessly rely on bundled voice clips
        this.serverCooldownUntil = Date.now() + 60_000;
        return null;
      } finally {
        if (timer) clearTimeout(timer);
        this.inFlightBuffers.delete(cacheKey);
      }
    })();

    this.inFlightBuffers.set(cacheKey, promise);
    return promise;
  }

  private playDecodedBuffer(buffer: AudioBuffer, token: number): Promise<boolean> {
    const ctx = SoundFX.getAudioContext();
    if (!ctx) return Promise.resolve(false);
    const clampedRate = Math.max(0.85, Math.min(1.2, this.rate || 1.0));

    return new Promise((resolve) => {
      let settled = false;
      let guard: ReturnType<typeof setTimeout> | null = null;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (guard) clearTimeout(guard);
        this.currentSource = null;
        resolve(ok);
      };

      const startPlayback = async () => {
        try {
          if (ctx.state === 'suspended') {
            await ctx.resume();
          }
          if (token !== this.activeToken || !this.enabled || !SoundFX.enabled) {
            finish(true);
            return;
          }
          const src = ctx.createBufferSource();
          const gain = ctx.createGain();
          gain.gain.value =
            typeof this.volume === 'number' && Number.isFinite(this.volume)
              ? Math.max(0, Math.min(1, this.volume))
              : 1.0;
          src.buffer = buffer;
          src.playbackRate.value = clampedRate;
          src.connect(gain);
          gain.connect(ctx.destination);
          this.currentSource = src;
          src.onended = () => finish(true);
          src.start(0);
        } catch {
          finish(false);
        }
      };

      const guardMs = Math.max(1500, Math.min(9000, Math.ceil((buffer.duration / clampedRate) * 1000) + 600));
      guard = setTimeout(() => finish(true), guardMs);
      void startPlayback();
    });
  }

  private playHtmlAudio(url: string): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      let guard: ReturnType<typeof setTimeout> | null = null;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (guard) clearTimeout(guard);
        this.currentAudio = null;
        resolve(ok);
      };

      try {
        const audio = new Audio(url);
        this.currentAudio = audio;
        audio.volume =
          typeof this.volume === 'number' && Number.isFinite(this.volume)
            ? Math.max(0, Math.min(1, this.volume))
            : 1.0;
        audio.playbackRate = Math.max(0.85, Math.min(1.2, this.rate || 1.0));
        guard = setTimeout(() => finish(false), 7500);
        audio.onended = () => finish(true);
        audio.onerror = () => finish(false);
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => finish(false));
        }
      } catch {
        finish(false);
      }
    });
  }

  private speakSystemFallback(text: string): Promise<void> {
    return new Promise((resolve) => {
      try {
        if (typeof window === 'undefined' || !('speechSynthesis' in window) || !window.speechSynthesis) {
          resolve();
          return;
        }
        const synth = window.speechSynthesis;
        const utter = new SpeechSynthesisUtterance(text);
        const voices = synth.getVoices();
        const ukMale =
          voices.find((v) => /en[-_]GB/i.test(v.lang) && /ryan|george|daniel|oliver|thomas|male/i.test(v.name)) ||
          voices.find((v) => /en[-_]GB/i.test(v.lang));
        if (ukMale) utter.voice = ukMale;
        utter.lang = 'en-GB';
        utter.rate = Math.max(0.85, Math.min(1.2, this.rate || 1.0));
        utter.volume =
          typeof this.volume === 'number' && Number.isFinite(this.volume)
            ? Math.max(0, Math.min(1, this.volume))
            : 1.0;
        utter.pitch = 0.85;
        const guard = setTimeout(resolve, 4500);
        utter.onend = () => {
          clearTimeout(guard);
          resolve();
        };
        utter.onerror = () => {
          clearTimeout(guard);
          resolve();
        };
        synth.cancel();
        synth.speak(utter);
      } catch {
        resolve();
      }
    });
  }

  warmUpCommonCallouts(): void {
    // Pre-decode core sound clip silently if in offline APK so first 180/callout is instant
    if (typeof window === 'undefined') return;
    void this.fetchBundledBuffer('score_180');
  }

  speak(
    text: string,
    priority: 'normal' | 'high' = 'normal',
    hype = false,
    fallbackClipKey?: string | null
  ): void {
    if (!this.enabled || !SoundFX.enabled || typeof window === 'undefined') return;
    const clean = String(text).trim();
    if (!clean) return;

    // Ensure AudioContext resumes synchronously inside user gesture callstack
    SoundFX.getAudioContext();

    if (priority === 'high') {
      this.queue = this.queue.filter((item) => item.priority === 'high');
    } else if (this.queue.length >= 2) {
      this.queue.shift();
    }

    this.queue.push({
      text: clean,
      priority,
      hype,
      fallbackClipKey: resolveFallbackClipKey(clean, fallbackClipKey),
    });
    void this.drainQueue();
  }

  private async resolveItemPlayback(
    item: SpeechItem,
    token: number
  ): Promise<boolean> {
    const voice = normalizeAnnouncerVoice(this.voiceName);
    const exactKey = resolveExactClipKey(item.text);

    const fallbackKey = exactKey || item.fallbackClipKey || null;

    // 1. Default Ryan voice: 100% local offline playback for bundled MP3 clips (zero network, zero 429s)
    if (voice === 'ryan') {
      const localKey = exactKey || fallbackKey;
      if (localKey) {
        const buf = await this.fetchBundledBuffer(localKey);
        if (token !== this.activeToken || !this.enabled || !SoundFX.enabled) return true;
        if (buf && (await this.playDecodedBuffer(buf, token))) return true;
        if (await this.playHtmlAudio(buildBundledClipUrl(localKey))) return true;
      } else if (!this.serverApiUnavailable && Date.now() >= this.serverCooldownUntil) {
        const srvBuf = await this.fetchServerBuffer(item.text, voice, item.hype, null);
        if (token !== this.activeToken || !this.enabled || !SoundFX.enabled) return true;
        if (srvBuf && (await this.playDecodedBuffer(srvBuf, token))) return true;
      }
      await this.speakSystemFallback(item.text);
      return true;
    }

    // 2. Alternate British voices (Thomas/Oliver): try backend TTS if reachable & not cooling down
    if (!this.serverApiUnavailable && Date.now() >= this.serverCooldownUntil) {
      const srvBuf = await this.fetchServerBuffer(item.text, voice, item.hype, fallbackKey);
      if (token !== this.activeToken || !this.enabled || !SoundFX.enabled) return true;
      if (srvBuf && (await this.playDecodedBuffer(srvBuf, token))) return true;
    }

    // 3. Offline / APK / rate-limit fallback: play bundled British neural clip (exact or smart event match)
    if (fallbackKey) {
      const buf = await this.fetchBundledBuffer(fallbackKey);
      if (token !== this.activeToken || !this.enabled || !SoundFX.enabled) return true;
      if (buf && (await this.playDecodedBuffer(buf, token))) return true;
      if (await this.playHtmlAudio(buildBundledClipUrl(fallbackKey))) return true;
    }

    // 4. Last-resort OS speech fallback if bundled clip doesn't cover text
    await this.speakSystemFallback(item.text);
    return true;
  }

  private async drainQueue(): Promise<void> {
    if (this.isSpeaking || this.queue.length === 0) return;
    if (!this.enabled || !SoundFX.enabled) {
      this.queue = [];
      return;
    }

    const token = ++this.activeToken;
    const next = this.queue.shift()!;
    this.isSpeaking = true;

    try {
      await this.resolveItemPlayback(next, token);
    } catch {
      // Never crash gameplay on audio failure
    }

    if (token !== this.activeToken) return;
    setTimeout(() => {
      if (token !== this.activeToken) return;
      this.isSpeaking = false;
      void this.drainQueue();
    }, this.pauseMs);
  }

  clear(): void {
    this.activeToken += 1;
    this.queue = [];
    this.isSpeaking = false;
    if (this.currentSource) {
      try {
        this.currentSource.onended = null;
        this.currentSource.stop(0);
        this.currentSource.disconnect();
      } catch {
        // ignore
      }
      this.currentSource = null;
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
  }

  testCallout(): void {
    this.clear();
    SoundFX.max180();
    this.speak('ONE HUNDRED AND EIGHTY! Game shot, and the match!', 'high', true, 'test');
  }

  announceScore(points: number): void {
    const phrase = SCORE_CALLOUTS[points] ?? `${points}!`;
    const isBig = points >= 140 || points === 180;
    const key = points >= 0 && points <= 180 ? `score_${points}` : null;
    this.speak(phrase, isBig ? 'high' : 'normal', points >= 140, key);
  }

  announceBedAndBreakfast(): void {
    this.speak('Bed and breakfast!', 'normal', false, 'bed_and_breakfast');
  }

  announceBust(resetScore: number): void {
    this.speak(`Bust! No score! Back to ${resetScore}.`, 'high', false, 'bust');
  }

  announceDoubleIn(playerName: string): void {
    this.speak(`${playerName} is in!`, 'normal', false, 'is_in');
  }

  announceLegWon(playerName: string, checkoutScore?: number): void {
    if (checkoutScore && checkoutScore >= 100) {
      this.speak(`Game shot! Brilliant ${checkoutScore} checkout by ${playerName}!`, 'high', true, 'leg_won');
    } else {
      this.speak(`Game shot! ${playerName} takes the leg!`, 'high', true, 'leg_won');
    }
  }

  announceSetWon(playerName: string): void {
    this.speak(`Game shot, and the set! ${playerName}!`, 'high', true, 'set_won');
  }

  announceMatchWon(playerName: string): void {
    this.speak(`Game shot, and the match! ${playerName} wins!`, 'high', true, 'match_won');
  }

  announceCallout(
    phrase: string,
    priority: 'normal' | 'high' = 'normal',
    fallbackClipKey?: string | null
  ): void {
    this.speak(phrase, priority, priority === 'high', fallbackClipKey);
  }
}

export const SoundFX = new SoundEngine();
export const VoiceCaller = new VoiceCallerEngine();
