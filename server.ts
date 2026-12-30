import 'dotenv/config';
import { EdgeTTS } from '@andresaya/edge-tts';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface VoicePreset {
  edgeVoice: string;
  pitch: string;
  rate: string;
  hypePitch: string;
  hypeRate: string;
}

const VOICE_PRESETS: Record<string, VoicePreset> = {
  // Deep, booming British male championship referee
  ryan: {
    edgeVoice: 'en-GB-RyanNeural',
    pitch: '-14Hz',
    rate: '-4%',
    hypePitch: '-10Hz',
    hypeRate: '-2%',
  },
  // Bold, authoritative UK arena announcer
  thomas: {
    edgeVoice: 'en-GB-ThomasNeural',
    pitch: '-11Hz',
    rate: '-5%',
    hypePitch: '-7Hz',
    hypeRate: '-1%',
  },
  // Crisp, lively British stage caller
  oliver: {
    edgeVoice: 'en-GB-OliverNeural',
    pitch: '-8Hz',
    rate: '+0%',
    hypePitch: '-4Hz',
    hypeRate: '+3%',
  },
};

// Map legacy voice IDs seamlessly to our free unlimited British male voices
const VOICE_ALIASES: Record<string, string> = {
  ryan: 'ryan',
  thomas: 'thomas',
  oliver: 'oliver',
  charon: 'ryan',
  fenrir: 'thomas',
  puck: 'oliver',
  auto: 'ryan',
};

const DEFAULT_VOICE_ID = 'ryan';

// Persistent disk + in-memory cache so repeated callouts replay instantaneously
const CACHE_DIR = path.resolve(__dirname, '.tts-cache');
const BUNDLED_VOICE_DIRS = [
  path.resolve(__dirname, 'public', 'voices', 'ryan'),
  path.resolve(__dirname, 'dist', 'voices', 'ryan'),
];
const MAX_MEM_CACHE_ENTRIES = 320;
const RATE_LIMIT_COOLDOWN_MS = 120_000;
const MIN_UPSTREAM_SPACING_MS = 250;
const SAFE_CLIP_KEY_RE = /^[a-z0-9_]{1,32}$/;

const ttsMemCache = new Map<string, Buffer>();
const inFlightRequests = new Map<string, Promise<Buffer>>();

let upstreamCooldownUntil = 0;
let lastUpstreamCallAt = 0;
let upstreamQueue: Promise<void> = Promise.resolve();

try {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
} catch {
  // fall back to in-memory cache only
}

function hashValue(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 32);
}

function getCachedAudio(key: string): Buffer | null {
  const mem = ttsMemCache.get(key);
  if (mem) {
    ttsMemCache.delete(key);
    ttsMemCache.set(key, mem);
    return mem;
  }
  const filePath = path.join(CACHE_DIR, `${hashValue(key)}.mp3`);
  try {
    if (fs.existsSync(filePath)) {
      const buf = fs.readFileSync(filePath);
      if (buf.length > 256) {
        setMemCache(key, buf);
        return buf;
      }
    }
  } catch {
    // ignore read failure
  }
  return null;
}

function setMemCache(key: string, buf: Buffer): void {
  if (ttsMemCache.size >= MAX_MEM_CACHE_ENTRIES) {
    const oldest = ttsMemCache.keys().next().value;
    if (oldest !== undefined) ttsMemCache.delete(oldest);
  }
  ttsMemCache.set(key, buf);
}

function setCachedAudio(key: string, buf: Buffer): void {
  setMemCache(key, buf);
  const filePath = path.join(CACHE_DIR, `${hashValue(key)}.mp3`);
  try {
    fs.writeFileSync(filePath, buf);
  } catch {
    // ignore write failure
  }
}

function resolveFallbackClipKeyFromText(text: string, provided?: unknown): string | null {
  if (typeof provided === 'string') {
    const clean = provided.trim().toLowerCase();
    if (SAFE_CLIP_KEY_RE.test(clean)) return clean;
  }
  const norm = text.trim().toLowerCase();
  if (norm === 'one hundred and eighty! game shot, and the match!') return 'test';
  if (norm === 'one hundred and eighty!' || norm === '180!') return 'score_180';
  if (norm === 'no score!' || norm === 'no score') return 'no_score';
  if (norm === 'bed and breakfast!' || norm === 'bed and breakfast') return 'bed_and_breakfast';
  if (norm === 'bullseye!') return 'bullseye';
  const tripleMatch = norm.match(/^triple\s+(1[5-9]|20)!?$/);
  if (tripleMatch) return `triple_${tripleMatch[1]}`;
  const numericScore = norm.match(/^(\d{1,3})!?$/);
  if (numericScore) {
    const val = Number(numericScore[1]);
    if (val >= 0 && val <= 180) return `score_${val}`;
  }
  if (norm.startsWith('bust!')) return 'bust';
  if (norm.endsWith('is in!') || norm === 'double in!') return 'is_in';
  if (/^game shot.*the match/.test(norm)) return 'match_won';
  if (/^game shot.*the set/.test(norm)) return 'set_won';
  if (/^game shot/.test(norm)) return 'leg_won';
  return null;
}

function getBundledFallbackAudio(clipKey: string | null): Buffer | null {
  if (!clipKey || !SAFE_CLIP_KEY_RE.test(clipKey)) return null;
  const memKey = `bundled::${clipKey}`;
  const mem = ttsMemCache.get(memKey);
  if (mem) return mem;

  for (const dir of BUNDLED_VOICE_DIRS) {
    const filePath = path.join(dir, `${clipKey}.mp3`);
    try {
      if (fs.existsSync(filePath)) {
        const buf = fs.readFileSync(filePath);
        if (buf.length > 256) {
          setMemCache(memKey, buf);
          return buf;
        }
      }
    } catch {
      // continue checking next directory
    }
  }
  return null;
}

function isRateLimitedError(message: string): boolean {
  return /\b429\b|too many requests|rate.?limit|throttl/i.test(message);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function enterUpstreamCooldown(reason: string): void {
  const now = Date.now();
  const alreadyCoolingDown = now < upstreamCooldownUntil;
  upstreamCooldownUntil = now + RATE_LIMIT_COOLDOWN_MS;
  if (!alreadyCoolingDown) {
    console.warn(
      `[TTS] Live voice temporarily paused (${Math.round(RATE_LIMIT_COOLDOWN_MS / 1000)}s): ${reason}`
    );
  }
}

async function synthesizeOnce(
  text: string,
  preset: VoicePreset,
  hype: boolean
): Promise<Buffer> {
  const tts = new EdgeTTS();
  await tts.synthesize(text, preset.edgeVoice, {
    pitch: hype ? preset.hypePitch : preset.pitch,
    rate: hype ? preset.hypeRate : preset.rate,
    volume: '+0%',
  });
  const buf = await tts.toBuffer();
  if (!buf || buf.length === 0) {
    throw new Error('Empty audio buffer returned by neural voice engine.');
  }
  return buf;
}

function synthesizeBritishVoice(
  text: string,
  preset: VoicePreset,
  hype: boolean
): Promise<Buffer> {
  const task = upstreamQueue.then(async () => {
    if (Date.now() < upstreamCooldownUntil) {
      throw new Error('TTS_COOLDOWN');
    }

    const elapsed = Date.now() - lastUpstreamCallAt;
    if (elapsed < MIN_UPSTREAM_SPACING_MS) {
      await sleep(MIN_UPSTREAM_SPACING_MS - elapsed);
    }

    lastUpstreamCallAt = Date.now();
    try {
      return await synthesizeOnce(text, preset, hype);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (isRateLimitedError(msg)) {
        enterUpstreamCooldown(msg);
        throw new Error('TTS_RATE_LIMITED');
      }
      // Single brief retry for transient non-429 errors only
      await sleep(500);
      if (Date.now() < upstreamCooldownUntil) {
        throw new Error('TTS_COOLDOWN');
      }
      lastUpstreamCallAt = Date.now();
      try {
        return await synthesizeOnce(text, preset, hype);
      } catch (retryErr: unknown) {
        const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
        if (isRateLimitedError(retryMsg)) {
          enterUpstreamCooldown(retryMsg);
          throw new Error('TTS_RATE_LIMITED');
        }
        throw retryErr;
      }
    }
  });

  upstreamQueue = task.then(
    () => undefined,
    () => undefined
  );
  return task;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.post('/api/tts', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!rawText) {
      return res.status(400).json({ error: 'Text is required.' });
    }
    const text = rawText.slice(0, 220);

    const rawVoice =
      typeof req.body?.voice === 'string' ? req.body.voice.toLowerCase().trim() : DEFAULT_VOICE_ID;
    const voiceId = VOICE_ALIASES[rawVoice] ?? DEFAULT_VOICE_ID;
    const preset = VOICE_PRESETS[voiceId] ?? VOICE_PRESETS[DEFAULT_VOICE_ID];
    const hype = Boolean(req.body?.hype);
    const fallbackClipKey = resolveFallbackClipKeyFromText(text, req.body?.fallbackClipKey);

    const sendFallbackOrNoContent = (reason: string, retryAfterSec = 90) => {
      const bundled = getBundledFallbackAudio(fallbackClipKey);
      if (bundled) {
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.setHeader('X-TTS-Cache', 'FALLBACK');
        res.setHeader('Retry-After', String(retryAfterSec));
        return res.status(200).send(bundled);
      }
      res.setHeader('X-TTS-Status', reason);
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(204).end();
    };

    try {
      const cacheKey = `edge::${preset.edgeVoice}::${hype ? 'hype' : 'std'}::${text}`;
      const cached = getCachedAudio(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'public, max-age=604800');
        res.setHeader('X-TTS-Cache', 'HIT');
        return res.status(200).send(cached);
      }

      if (Date.now() < upstreamCooldownUntil) {
        const remainingSec = Math.max(15, Math.ceil((upstreamCooldownUntil - Date.now()) / 1000));
        return sendFallbackOrNoContent('cooldown', remainingSec);
      }

      // Deduplicate concurrent identical requests cleanly
      let pending = inFlightRequests.get(cacheKey);
      if (!pending) {
        pending = (async () => {
          try {
            const mp3Buffer = await synthesizeBritishVoice(text, preset, hype);
            setCachedAudio(cacheKey, mp3Buffer);
            return mp3Buffer;
          } finally {
            inFlightRequests.delete(cacheKey);
          }
        })();
        inFlightRequests.set(cacheKey, pending);
      }

      const mp3Buffer = await pending;
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.setHeader('X-TTS-Cache', 'MISS');
      return res.status(200).send(mp3Buffer);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate announcer voice.';
      if (message === 'TTS_COOLDOWN' || message === 'TTS_RATE_LIMITED' || isRateLimitedError(message)) {
        const remainingSec = Math.max(
          30,
          Math.ceil((upstreamCooldownUntil - Date.now()) / 1000) || 90
        );
        return sendFallbackOrNoContent('rate-limited', remainingSec);
      }
      console.warn('[TTS fallback]', message);
      return sendFallbackOrNoContent('unavailable', 30);
    }
  });

  // Live TV / Monitor Scoreboard Cast Relay
  const tvStateByRoom = new Map<string, string>();
  const tvSubscribersByRoom = new Map<string, Set<express.Response>>();
  const SAFE_ROOM_RE = /^[a-z0-9_-]{1,40}$/i;
  const normalizeRoom = (raw: unknown): string => {
    const val = typeof raw === 'string' ? raw.trim().toLowerCase() : 'main';
    return SAFE_ROOM_RE.test(val) ? val : 'main';
  };

  app.post('/api/tv-state', express.json({ limit: '256kb' }), (req, res) => {
    const room = normalizeRoom(req.query.room ?? req.body?.room);
    const payload = {
      updatedAt: Date.now(),
      label: typeof req.body?.label === 'string' ? req.body.label.slice(0, 80) : 'Wicksy Darts',
      match: req.body?.match ?? null,
      recentWinner: req.body?.recentWinner ?? null,
      celebration: req.body?.celebration ?? null,
      dartEvent: req.body?.dartEvent ?? null,
    };
    const serialized = JSON.stringify(payload);
    tvStateByRoom.set(room, serialized);

    const subs = tvSubscribersByRoom.get(room);
    if (subs && subs.size > 0) {
      const frame = `data: ${serialized}\n\n`;
      for (const client of subs) {
        try {
          client.write(frame);
        } catch {
          subs.delete(client);
        }
      }
    }
    return res.status(200).json({ ok: true, room, viewers: subs?.size ?? 0 });
  });

  app.get('/api/tv-status', (req, res) => {
    const room = normalizeRoom(req.query.room);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    const viewers = tvSubscribersByRoom.get(room)?.size ?? 0;
    return res.status(200).json({ ok: true, room, viewers });
  });

  app.get('/api/tv-state', (req, res) => {
    const room = normalizeRoom(req.query.room);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    const current = tvStateByRoom.get(room);
    if (current) return res.status(200).send(current);
    return res.status(200).json({
      updatedAt: Date.now(),
      label: 'Wicksy Darts',
      match: null,
      recentWinner: null,
      celebration: null,
      dartEvent: null,
    });
  });

  app.get('/api/tv-stream', (req, res) => {
    const room = normalizeRoom(req.query.room);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let subs = tvSubscribersByRoom.get(room);
    if (!subs) {
      subs = new Set();
      tvSubscribersByRoom.set(room, subs);
    }
    subs.add(res);

    const existing = tvStateByRoom.get(room);
    if (existing) {
      res.write(`data: ${existing}\n\n`);
    } else {
      res.write(
        `data: ${JSON.stringify({
          updatedAt: Date.now(),
          label: 'Wicksy Darts',
          match: null,
          recentWinner: null,
          celebration: null,
          dartEvent: null,
        })}\n\n`
      );
    }

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      subs?.delete(res);
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('App build not found. Run npm run build.');
      }
    });
  }

  const httpServer = http.createServer(app);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Wicksy Darts server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
