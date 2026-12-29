import { SplendidGrandPiano, CacheStorage, NoteHandle, LoadProgress } from 'smplr';

export type PianoVoicing = 'concert' | 'warm' | 'studio';

interface ActiveSampleVoice {
  id: string;
  midi: number;
  channel: number;
  handle: NoteHandle;
  startedAt: number;
  released: boolean;
  sustainedByPedal: boolean;
}

const MAX_POLYPHONY = 64;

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
 * routed through custom soundboard EQ, concert-hall convolution reverb, pedal string
 * resonance, and transparent mastering dynamics.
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
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.setupStudioGraph(this.ctx);
      this.initSteinwaySampler(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    if (this.readyPromise && !this.samplesReady) {
      // Wait for Steinway samples to decode (instant when served from CacheStorage)
      // Cap wait at 15s so slow networks never stall UI indefinitely
      await Promise.race([
        this.readyPromise,
        new Promise<void>((resolve) => window.setTimeout(resolve, 15000)),
      ]);
    }

    if (onProgress) {
      this.progressCallbacks.delete(onProgress);
    }

    return this.ctx;
  }

  public isLoaded(): boolean {
    return this.samplesReady;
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

    let storage;
    try {
      storage = CacheStorage('ukpr-steinway-grand-v1');
    } catch {
      storage = undefined;
    }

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
      // Steinway Model D: Deep singing bass, balanced warm wooden mids, airy open bloom
      this.soundboardLow.gain.setTargetAtTime(1.8, now, 0.03);
      this.soundboardMid.frequency.setTargetAtTime(340, now, 0.03);
      this.soundboardMid.gain.setTargetAtTime(1.1, now, 0.03);
      this.soundboardAir.frequency.setTargetAtTime(4600, now, 0.03);
      this.soundboardAir.gain.setTargetAtTime(1.2, now, 0.03);
      this.toneTopFilter.frequency.setTargetAtTime(19500, now, 0.03);
    } else if (this.voicing === 'warm') {
      // Intimate Felt Grand: Rich low-mid body, gentle felt hammer softening
      this.soundboardLow.gain.setTargetAtTime(2.9, now, 0.03);
      this.soundboardMid.frequency.setTargetAtTime(260, now, 0.03);
      this.soundboardMid.gain.setTargetAtTime(1.8, now, 0.03);
      this.soundboardAir.frequency.setTargetAtTime(3800, now, 0.03);
      this.soundboardAir.gain.setTargetAtTime(-2.5, now, 0.03);
      this.toneTopFilter.frequency.setTargetAtTime(4400, now, 0.03);
    } else {
      // CFX Concert Studio: Crisp upper-partial clarity, tight articulate transient projection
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

    // Smoothly damp prior voice if the same pitch is re-triggered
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

    // Apply Una Corda (Soft Pedal CC#67) & Voicing musical velocity curve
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
      // Steinway Model D Concert Grand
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

    // Sustain Pedal (CC#64) keeps string ringing naturally until pedal lifts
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

      // Pedal released -> damp all voices held exclusively by sustain pedal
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
