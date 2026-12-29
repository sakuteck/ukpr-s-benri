import {
  SplendidGrandPiano,
  NoteHandle,
  LoadProgress,
  renderOffline,
} from 'smplr';

export type PianoVoicing = 'concert' | 'warm' | 'studio';

export interface PianoCacheStats {
  count: number;
  totalBytes: number;
  persisted: boolean;
}

const MAX_POLYPHONY = 64;
export const PIANO_CACHE_NAME = 'ukpr-steinway-grand-v1';
const SW_PIANO_CACHE_NAME = 'steinway-piano-samples-v1';

let persistRequested = false;

async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    const already = await navigator.storage.persisted?.();
    if (already) return true;
    if (!persistRequested) {
      persistRequested = true;
      return await navigator.storage.persist();
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Inspects both dedicated Cache API storage and Service Worker runtime cache
 * for Steinway piano sample coverage & byte size.
 */
export async function getPianoCacheStats(): Promise<PianoCacheStats> {
  if (typeof caches === 'undefined') {
    return { count: 0, totalBytes: 0, persisted: false };
  }
  const seen = new Set<string>();
  let totalBytes = 0;

  for (const name of [PIANO_CACHE_NAME, SW_PIANO_CACHE_NAME]) {
    try {
      const exists = await caches.has(name);
      if (!exists) continue;
      const cache = await caches.open(name);
      const keys = await cache.keys();
      for (const req of keys) {
        if (seen.has(req.url)) continue;
        seen.add(req.url);
        try {
          const res = await cache.match(req);
          if (res) {
            const cl = res.headers.get('content-length');
            if (cl) {
              totalBytes += parseInt(cl, 10) || 0;
            } else {
              const buf = await res.clone().arrayBuffer();
              totalBytes += buf.byteLength;
            }
          }
        } catch {
          // ignore individual entry sizing errors
        }
      }
    } catch {
      // ignore inaccessible cache
    }
  }

  let persisted = false;
  try {
    persisted = (await navigator.storage?.persisted?.()) ?? false;
  } catch {
    persisted = false;
  }

  return { count: seen.size, totalBytes, persisted };
}

export async function clearPianoCache(): Promise<void> {
  if (typeof caches === 'undefined') return;
  await Promise.all([
    caches.delete(PIANO_CACHE_NAME).catch(() => false),
    caches.delete(SW_PIANO_CACHE_NAME).catch(() => false),
  ]);
}

/**
 * Bulletproof Cache API storage implementation for smplr:
 * - Requests persistent storage so iOS/Android won't evict samples
 * - Shares hits with Workbox Service Worker runtime cache
 * - Retries transient network errors with exponential backoff
 * - Only caches valid HTTP 200 responses (never poisons cache with errors)
 */
class RobustPianoCacheStorage {
  private cachePromise: Promise<Cache | null> | null = null;
  private swCachePromise: Promise<Cache | null> | null = null;

  constructor(private cacheName: string) {
    if (typeof caches !== 'undefined') {
      this.cachePromise = caches.open(cacheName).catch(() => null);
      this.swCachePromise = caches.open(SW_PIANO_CACHE_NAME).catch(() => null);
      requestPersistentStorage().catch(() => {});
    }
  }

  public async fetch(url: string): Promise<Response> {
    const request = new Request(url, { mode: 'cors' });

    // 1. Check dedicated sample cache first
    if (this.cachePromise) {
      const cache = await this.cachePromise;
      if (cache) {
        const hit = await cache.match(request, { ignoreSearch: true }).catch(() => undefined);
        if (hit && hit.ok && hit.status === 200) {
          return hit;
        }
      }
    }

    // 2. Fallback: check Service Worker runtime cache
    if (this.swCachePromise) {
      const swCache = await this.swCachePromise;
      if (swCache) {
        const hit = await swCache.match(request, { ignoreSearch: true }).catch(() => undefined);
        if (hit && hit.ok && hit.status === 200) {
          // Mirror into dedicated cache for fastest future reads
          if (this.cachePromise) {
            const cache = await this.cachePromise;
            cache?.put(request, hit.clone()).catch(() => {});
          }
          return hit;
        }
      }
    }

    // 3. Global cache lookup fallback
    if (typeof caches !== 'undefined') {
      const globalHit = await caches.match(url, { ignoreSearch: true }).catch(() => undefined);
      if (globalHit && globalHit.ok && globalHit.status === 200) {
        return globalHit;
      }
    }

    // 4. Network fetch with exponential backoff retries
    const backoffs = [0, 350, 900];
    let lastError: unknown = null;

    for (let attempt = 0; attempt < backoffs.length; attempt++) {
      if (backoffs[attempt] > 0) {
        await new Promise((r) => setTimeout(r, backoffs[attempt]));
      }
      try {
        const res = await fetch(request);
        if (res.ok && res.status === 200) {
          if (this.cachePromise) {
            const cache = await this.cachePromise;
            if (cache) {
              cache.put(request, res.clone()).catch(() => {});
            }
          }
          return res;
        }
        lastError = new Error(`HTTP ${res.status} loading ${url}`);
      } catch (err) {
        lastError = err;
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error(`Failed to fetch sample: ${url}`);
  }
}

interface ActiveSampleVoice {
  id: string;
  midi: number;
  channel: number;
  handle: NoteHandle;
  startedAt: number;
  released: boolean;
  sustainedByPedal: boolean;
}

function midiToStretchCents(midi: number): number {
  const normalized = (midi - 60) / 39; // -1 at A0, +1 at C8
  if (normalized < 0) {
    return -9 * Math.pow(Math.abs(normalized), 1.75);
  }
  return 12 * Math.pow(normalized, 1.85);
}

/**
 * Studio-grade Concert Grand Piano Engine powered by genuine multi-velocity
 * Steinway grand piano samples (SplendidGrandPiano via smplr, MIT + Public Domain samples),
 * backed by persistent Cache API + Service Worker caching, soundboard EQ, concert-hall
 * convolution reverb, pedal string resonance, and transparent mastering dynamics.
 */
export class ConcertGrandPianoEngine {
  private ctx: AudioContext | null = null;
  private piano: SplendidGrandPiano | null = null;
  private readyPromise: Promise<void> | null = null;
  private samplesReady = false;

  // Mastering & Acoustic Bus
  private pianoInputGain: GainNode | null = null;
  private soundboardLow: BiquadFilterNode | null = null;
  private soundboardMid: BiquadFilterNode | null = null;
  private soundboardAir: BiquadFilterNode | null = null;
  private toneTopFilter: BiquadFilterNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private pedalResonanceGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;

  // Active Voices & MIDI Controllers
  private activeVoices = new Map<string, ActiveSampleVoice>();
  private sustainPedalByChannel = new Map<number, boolean>();
  private softPedalByChannel = new Map<number, boolean>();
  private progressCallbacks = new Set<(progress: LoadProgress) => void>();

  private volume = 0.86;
  private reverbAmount = 0.35;
  private voicing: PianoVoicing = 'concert';

  public async ensureReady(
    _preloadMidiNotes?: number[],
    onProgress?: (progress: LoadProgress) => void
  ): Promise<AudioContext> {
    if (onProgress) {
      this.progressCallbacks.add(onProgress);
    }

    if (!this.ctx) {
      try {
        const nav = navigator as unknown as { audioSession?: { type: string } };
        if (nav.audioSession) nav.audioSession.type = 'playback';
      } catch {
        // ignore
      }
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'playback' });
      this.setupStudioGraph(this.ctx);
      this.initSteinwaySampler(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }

    if (this.readyPromise && !this.samplesReady) {
      await Promise.race([
        this.readyPromise,
        new Promise<void>((resolve) => window.setTimeout(resolve, 25000)),
      ]);
    }

    if (onProgress) {
      this.progressCallbacks.delete(onProgress);
    }

    return this.ctx;
  }

  public async resumeIfSuspended(): Promise<void> {
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
  }

  public isLoaded(): boolean {
    return this.samplesReady;
  }

  public getAudioContext(): AudioContext | null {
    return this.ctx;
  }

  private setupStudioGraph(ctx: AudioContext): void {
    this.pianoInputGain = ctx.createGain();
    this.pianoInputGain.gain.value = 1.15;

    // 1. Acoustic Soundboard Character EQ
    this.soundboardLow = ctx.createBiquadFilter();
    this.soundboardLow.type = 'lowshelf';
    this.soundboardLow.frequency.value = 115;
    this.soundboardLow.gain.value = 1.8;

    this.soundboardMid = ctx.createBiquadFilter();
    this.soundboardMid.type = 'peaking';
    this.soundboardMid.frequency.value = 340;
    this.soundboardMid.Q.value = 0.8;
    this.soundboardMid.gain.value = 1.1;

    this.soundboardAir = ctx.createBiquadFilter();
    this.soundboardAir.type = 'highshelf';
    this.soundboardAir.frequency.value = 4600;
    this.soundboardAir.gain.value = 1.0;

    this.toneTopFilter = ctx.createBiquadFilter();
    this.toneTopFilter.type = 'lowpass';
    this.toneTopFilter.frequency.value = 19500;
    this.toneTopFilter.Q.value = 0.55;

    // 2. Concert Hall Parallel Send / Return + Pedal Sympathetic Bloom
    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1 - this.reverbAmount * 0.14;

    this.wetGain = ctx.createGain();
    this.wetGain.gain.value = this.reverbAmount * 0.52;

    this.pedalResonanceGain = ctx.createGain();
    this.pedalResonanceGain.gain.value = 0;

    this.convolver = ctx.createConvolver();
    this.convolver.buffer = this.createConcertHallImpulseResponse(ctx, 2.25);

    // 3. Transparent Stereo Mastering Limiter
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -11;
    this.compressor.knee.value = 12;
    this.compressor.ratio.value = 4.0;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.16;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.volume * 0.95;

    // Routing
    this.pianoInputGain.connect(this.soundboardLow);
    this.soundboardLow.connect(this.soundboardMid);
    this.soundboardMid.connect(this.soundboardAir);
    this.soundboardAir.connect(this.toneTopFilter);

    this.toneTopFilter.connect(this.dryGain);
    this.toneTopFilter.connect(this.convolver);
    this.toneTopFilter.connect(this.pedalResonanceGain);
    this.pedalResonanceGain.connect(this.convolver);

    this.dryGain.connect(this.compressor);
    this.convolver.connect(this.wetGain);
    this.wetGain.connect(this.compressor);

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    this.applyVoicingFilters();
  }

  private initSteinwaySampler(ctx: AudioContext): void {
    if (!this.pianoInputGain) return;

    const storage = new RobustPianoCacheStorage(PIANO_CACHE_NAME);

    const piano = SplendidGrandPiano(ctx, {
      storage,
      destination: this.pianoInputGain,
      volume: 112,
      decayTime: 0.36,
      maxVoices: MAX_POLYPHONY,
      onLoadProgress: (progress) => {
        for (const cb of this.progressCallbacks) {
          cb(progress);
        }
      },
    });

    this.piano = piano;
    this.readyPromise = piano.ready
      .then(() => {
        this.samplesReady = true;
      })
      .catch((err) => {
        console.warn('Steinway piano sample load warning:', err);
      });
  }

  private createConcertHallImpulseResponse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const ir = ctx.createBuffer(2, length, rate);

    const earlyTapMs = [8, 13, 19, 27, 36, 48, 61, 76];

    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lpState = 0;
      const dampAlpha = 0.21;

      for (let i = 0; i < length; i++) {
        const t = i / rate;
        const fadeIn = Math.min(1, t / 0.022);
        const decay = Math.exp(-t * 2.85);
        const white = Math.random() * 2 - 1;
        lpState = lpState + dampAlpha * (white - lpState);
        data[i] = lpState * fadeIn * decay * 0.44;
      }

      earlyTapMs.forEach((ms, idx) => {
        const jitter = ch === 0 ? idx * 1.25 : -idx * 1.05;
        const sampleIdx = Math.floor(((ms + jitter) / 1000) * rate);
        if (sampleIdx >= 0 && sampleIdx < length) {
          const amp = (0.3 / (1 + idx * 0.42)) * (idx % 2 === ch ? 1.08 : 0.86);
          data[sampleIdx] += amp;
          if (sampleIdx + 1 < length) data[sampleIdx + 1] += amp * 0.45;
        }
      });
    }

    return ir;
  }

  private applyVoicingFilters(): void {
    if (
      !this.ctx ||
      !this.soundboardLow ||
      !this.soundboardMid ||
      !this.soundboardAir ||
      !this.toneTopFilter
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    if (this.voicing === 'concert') {
      this.soundboardLow.gain.setTargetAtTime(1.8, now, 0.03);
      this.soundboardMid.frequency.setTargetAtTime(340, now, 0.03);
      this.soundboardMid.gain.setTargetAtTime(1.1, now, 0.03);
      this.soundboardAir.frequency.setTargetAtTime(4600, now, 0.03);
      this.soundboardAir.gain.setTargetAtTime(1.2, now, 0.03);
      this.toneTopFilter.frequency.setTargetAtTime(19500, now, 0.03);
    } else if (this.voicing === 'warm') {
      this.soundboardLow.gain.setTargetAtTime(2.9, now, 0.03);
      this.soundboardMid.frequency.setTargetAtTime(260, now, 0.03);
      this.soundboardMid.gain.setTargetAtTime(1.8, now, 0.03);
      this.soundboardAir.frequency.setTargetAtTime(3800, now, 0.03);
      this.soundboardAir.gain.setTargetAtTime(-2.5, now, 0.03);
      this.toneTopFilter.frequency.setTargetAtTime(4400, now, 0.03);
    } else {
      this.soundboardLow.gain.setTargetAtTime(0.6, now, 0.03);
      this.soundboardMid.frequency.setTargetAtTime(1750, now, 0.03);
      this.soundboardMid.gain.setTargetAtTime(1.8, now, 0.03);
      this.soundboardAir.frequency.setTargetAtTime(4200, now, 0.03);
      this.soundboardAir.gain.setTargetAtTime(2.8, now, 0.03);
      this.toneTopFilter.frequency.setTargetAtTime(20000, now, 0.03);
    }
  }

  public getCurrentTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  public setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.95, this.ctx.currentTime, 0.015);
    }
  }

  public setReverbAmount(val: number): void {
    this.reverbAmount = Math.max(0, Math.min(1, val));
    if (this.wetGain && this.dryGain && this.ctx) {
      const wetScale =
        this.voicing === 'studio' ? 0.36 : this.voicing === 'warm' ? 0.44 : 0.56;
      this.wetGain.gain.setTargetAtTime(this.reverbAmount * wetScale, this.ctx.currentTime, 0.02);
      this.dryGain.gain.setTargetAtTime(1 - this.reverbAmount * 0.14, this.ctx.currentTime, 0.02);
    }
  }

  public setVoicing(voicing: PianoVoicing): void {
    this.voicing = voicing;
    this.applyVoicingFilters();
    this.setReverbAmount(this.reverbAmount);
  }

  public noteOn(midi: number, velocity: number, channel = 0, audioTime?: number): void {
    if (!this.ctx || !this.piano) return;

    const when = audioTime !== undefined ? Math.max(this.ctx.currentTime, audioTime) : this.ctx.currentTime;
    const clampedMidi = Math.max(21, Math.min(108, Math.round(midi)));
    const voiceId = `${channel}:${clampedMidi}`;

    const existing = this.activeVoices.get(voiceId);
    if (existing && !existing.released) {
      existing.released = true;
      try {
        existing.handle.stop(when);
      } catch {
        // Ignore stop errors
      }
      this.activeVoices.delete(voiceId);
    }

    const softPedal = this.softPedalByChannel.get(channel) || false;
    const baseVel = Math.max(8, Math.min(127, Math.round(velocity))) * (softPedal ? 0.68 : 1.0);

    let mappedVel = baseVel;
    let lpfCutoffHz: number | undefined;
    let ampRelease: number | undefined;
    const pitchNorm = (clampedMidi - 21) / 87;

    if (this.voicing === 'warm') {
      mappedVel = Math.max(10, Math.round(baseVel * 0.86));
      lpfCutoffHz = 1800 + (mappedVel / 127) * 2800 + pitchNorm * 1400;
      ampRelease = 0.44 - pitchNorm * 0.16;
    } else if (this.voicing === 'studio') {
      mappedVel = Math.min(127, Math.max(12, Math.round(Math.pow(baseVel / 127, 0.85) * 127)));
      ampRelease = 0.28 - pitchNorm * 0.12;
    } else {
      mappedVel = Math.min(127, Math.max(10, Math.round(baseVel)));
      ampRelease = 0.36 - pitchNorm * 0.14;
      if (softPedal) {
        lpfCutoffHz = 3200 + pitchNorm * 2200;
      }
    }

    const handle = this.piano.start({
      note: clampedMidi,
      velocity: mappedVel,
      time: when,
      detune: midiToStretchCents(clampedMidi),
      lpfCutoffHz,
      ampRelease,
    });

    const voice: ActiveSampleVoice = {
      id: voiceId,
      midi: clampedMidi,
      channel,
      handle,
      startedAt: when,
      released: false,
      sustainedByPedal: false,
    };

    this.activeVoices.set(voiceId, voice);
  }

  public noteOff(midi: number, channel = 0, audioTime?: number): void {
    if (!this.ctx) return;
    const when = audioTime !== undefined ? Math.max(this.ctx.currentTime, audioTime) : this.ctx.currentTime;
    const clampedMidi = Math.max(21, Math.min(108, Math.round(midi)));
    const voiceId = `${channel}:${clampedMidi}`;
    const voice = this.activeVoices.get(voiceId);
    if (!voice || voice.released) return;

    if (this.sustainPedalByChannel.get(channel)) {
      voice.sustainedByPedal = true;
      return;
    }

    voice.released = true;
    try {
      voice.handle.stop(when);
    } catch {
      // Ignore already stopped voices
    }
    this.activeVoices.delete(voiceId);
  }

  public setControlChange(
    controller: number,
    value: number,
    channel = 0,
    audioTime?: number
  ): void {
    if (!this.ctx) return;
    const when = audioTime !== undefined ? Math.max(this.ctx.currentTime, audioTime) : this.ctx.currentTime;

    if (controller === 64) {
      const isDown = value >= 64;
      const wasDown = this.sustainPedalByChannel.get(channel) || false;
      this.sustainPedalByChannel.set(channel, isDown);

      if (this.pedalResonanceGain) {
        const anyDown = Array.from(this.sustainPedalByChannel.values()).some(Boolean);
        this.pedalResonanceGain.gain.setTargetAtTime(anyDown ? 0.16 : 0, when, 0.04);
      }

      if (wasDown && !isDown) {
        for (const [id, voice] of Array.from(this.activeVoices.entries())) {
          if (voice.channel === channel && voice.sustainedByPedal && !voice.released) {
            voice.released = true;
            try {
              voice.handle.stop(when);
            } catch {
              // Ignore stop errors
            }
            this.activeVoices.delete(id);
          }
        }
      }
    } else if (controller === 67) {
      this.softPedalByChannel.set(channel, value >= 64);
    }
  }

  public allNotesOff(): void {
    this.sustainPedalByChannel.clear();
    this.softPedalByChannel.clear();
    if (this.pedalResonanceGain && this.ctx) {
      this.pedalResonanceGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    }
    if (this.piano) {
      try {
        this.piano.stop();
      } catch {
        // Ignore stop errors
      }
    }
    this.activeVoices.clear();
  }

  public dispose(): void {
    this.allNotesOff();
    this.progressCallbacks.clear();
    if (this.piano) {
      try {
        this.piano.dispose();
      } catch {
        // Ignore dispose errors
      }
      this.piano = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.samplesReady = false;
    this.readyPromise = null;
  }
}

export interface OfflineBounceInput {
  notes: { midi: number; velocity: number; channel: number; startSec: number; endSec: number }[];
  pedalSegments: { startSec: number; endSec: number }[];
  durationSec: number;
  voicing: PianoVoicing;
  reverbAmount: number;
}

/**
 * Renders the MIDI piece offline into a real stereo 16-bit PCM WAV Blob URL using
 * the exact same cached Steinway grand piano samples, soundboard EQ, and pedal sustain.
 * Playing this native <audio> track enables rock-solid background & lock-screen playback
 * on iOS Safari (including mute switch & locked screen), Android Chrome, and Desktop.
 */
export async function renderMidiToWavBlobUrl(input: OfflineBounceInput): Promise<string> {
  const isMobile =
    typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  // 28kHz stereo on mobile keeps memory/render fast while remaining crisp and full-bodied
  const sampleRate = isMobile ? 28000 : 44100;
  const tailSec = 2.4;
  const totalDuration = Math.max(1.5, Math.min(360, input.durationSec + tailSec));

  const storage = new RobustPianoCacheStorage(PIANO_CACHE_NAME);

  // Precompute pedal-extended note end times
  const pedalSegs = input.pedalSegments;
  const getPedalLiftAt = (noteEndSec: number): number => {
    for (const seg of pedalSegs) {
      if (seg.startSec <= noteEndSec && seg.endSec >= noteEndSec) {
        return Math.min(noteEndSec + 5.0, seg.endSec);
      }
      if (seg.startSec > noteEndSec) break;
    }
    return noteEndSec;
  };

  // Track next onset per (channel, midi) so re-struck notes damp cleanly
  const nextSamePitch = new Map<string, number>();
  const effectiveEnds = new Array<number>(input.notes.length);
  for (let i = input.notes.length - 1; i >= 0; i--) {
    const n = input.notes[i];
    const key = `${n.channel}:${n.midi}`;
    const rawEnd = getPedalLiftAt(n.endSec);
    const nextStart = nextSamePitch.get(key);
    effectiveEnds[i] =
      nextStart !== undefined && nextStart < rawEnd ? Math.max(n.startSec + 0.04, nextStart - 0.01) : rawEnd;
    nextSamePitch.set(key, n.startSec);
  }

  const result = await renderOffline(
    async (offlineCtx) => {
      const inputGain = offlineCtx.createGain();
      inputGain.gain.value = 1.1;

      const low = offlineCtx.createBiquadFilter();
      low.type = 'lowshelf';
      low.frequency.value = 115;
      low.gain.value = input.voicing === 'warm' ? 2.6 : input.voicing === 'studio' ? 0.6 : 1.7;

      const mid = offlineCtx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = input.voicing === 'warm' ? 260 : input.voicing === 'studio' ? 1750 : 340;
      mid.Q.value = 0.8;
      mid.gain.value = input.voicing === 'warm' ? 1.6 : input.voicing === 'studio' ? 1.7 : 1.0;

      const air = offlineCtx.createBiquadFilter();
      air.type = 'highshelf';
      air.frequency.value = input.voicing === 'warm' ? 3800 : 4500;
      air.gain.value = input.voicing === 'warm' ? -2.2 : input.voicing === 'studio' ? 2.6 : 1.1;

      const comp = offlineCtx.createDynamicsCompressor();
      comp.threshold.value = -11;
      comp.knee.value = 12;
      comp.ratio.value = 3.8;
      comp.attack.value = 0.005;
      comp.release.value = 0.16;

      const wetGain = offlineCtx.createGain();
      const wetScale =
        input.voicing === 'studio' ? 0.3 : input.voicing === 'warm' ? 0.38 : 0.48;
      wetGain.gain.value = input.reverbAmount * wetScale;

      const dryGain = offlineCtx.createGain();
      dryGain.gain.value = 1 - input.reverbAmount * 0.12;

      // Fast lightweight stereo concert-hall IR for offline render
      const irLen = Math.floor(sampleRate * 1.6);
      const ir = offlineCtx.createBuffer(2, irLen, sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < irLen; i++) {
          const t = i / sampleRate;
          const white = Math.random() * 2 - 1;
          lp += 0.22 * (white - lp);
          data[i] = lp * Math.min(1, t / 0.02) * Math.exp(-t * 3.1) * 0.42;
        }
      }
      const conv = offlineCtx.createConvolver();
      conv.buffer = ir;

      inputGain.connect(low);
      low.connect(mid);
      mid.connect(air);
      air.connect(dryGain);
      air.connect(conv);
      dryGain.connect(comp);
      conv.connect(wetGain);
      wetGain.connect(comp);
      comp.connect(offlineCtx.destination);

      const piano = SplendidGrandPiano(offlineCtx, {
        storage,
        destination: inputGain,
        volume: 112,
        decayTime: 0.36,
        maxVoices: MAX_POLYPHONY,
      });
      await piano.ready;

      for (let i = 0; i < input.notes.length; i++) {
        const n = input.notes[i];
        if (n.startSec >= totalDuration) continue;
        const clampedMidi = Math.max(21, Math.min(108, Math.round(n.midi)));
        const pitchNorm = (clampedMidi - 21) / 87;
        const baseVel = Math.max(10, Math.min(127, Math.round(n.velocity)));
        const mappedVel =
          input.voicing === 'warm'
            ? Math.max(10, Math.round(baseVel * 0.86))
            : input.voicing === 'studio'
            ? Math.min(127, Math.max(12, Math.round(Math.pow(baseVel / 127, 0.85) * 127)))
            : baseVel;
        const dur = Math.max(0.06, effectiveEnds[i] - n.startSec);

        piano.start({
          note: clampedMidi,
          velocity: mappedVel,
          time: n.startSec,
          duration: dur,
          detune: midiToStretchCents(clampedMidi),
          lpfCutoffHz:
            input.voicing === 'warm' ? 1800 + (mappedVel / 127) * 2800 + pitchNorm * 1400 : undefined,
          ampRelease:
            input.voicing === 'warm'
              ? 0.44 - pitchNorm * 0.16
              : input.voicing === 'studio'
              ? 0.28 - pitchNorm * 0.12
              : 0.36 - pitchNorm * 0.14,
        });
      }
    },
    { sampleRate, channels: 2, duration: totalDuration }
  );

  const wavBlob = result.toWav16();
  return URL.createObjectURL(wavBlob);
}
