// Acoustic Web Audio API Sound Engine for Seat Change Helper
// Synthesizes natural wood, bamboo friction, snare drumroll, and marimba/chime sounds
// without external audio files or robotic raw oscillator sweeps.

export type SeatSoundType = 'click' | 'hover' | 'shake' | 'pull' | 'drumroll' | 'fanfare';

class SeatAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
      compressor.release.setValueAtTime(0.18, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.82, this.ctx.currentTime);

      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);

      this.reverbNode = this.createHallReverb(this.ctx);
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.setValueAtTime(0.24, this.ctx.currentTime);
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(this.masterGain);

      this.pinkNoiseBuffer = this.createPinkNoiseBuffer(this.ctx, 1.5);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return this.ctx;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private createHallReverb(ctx: AudioContext): ConvolverNode {
    const duration = 0.85;
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const channel = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const decay = Math.pow(1 - t, 2.8);
        const sample = (Math.random() * 2 - 1) * decay;
        // Soft lowpass for warm wooden room character
        lp = lp * 0.65 + sample * 0.35;
        channel[i] = lp;
      }
    }

    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  private connectOutput(node: AudioNode, sendReverb = true) {
    if (!this.masterGain) return;
    node.connect(this.masterGain);
    if (sendReverb && this.reverbSend) {
      node.connect(this.reverbSend);
    }
  }

  private playWoodTap(ctx: AudioContext, time: number, freq: number, volume: number, q = 7) {
    // 1. Hollow wooden body resonance
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(freq, time);
    bodyOsc.frequency.exponentialRampToValueAtTime(Math.max(90, freq * 0.68), time + 0.032);

    bodyGain.gain.setValueAtTime(0.0001, time);
    bodyGain.gain.linearRampToValueAtTime(volume * 0.65, time + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.042);

    bodyOsc.connect(bodyGain);
    this.connectOutput(bodyGain, true);
    bodyOsc.start(time);
    bodyOsc.stop(time + 0.05);

    // 2. Crisp bamboo/wood impact transient
    if (this.pinkNoiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq * 1.9, time);
      filter.Q.setValueAtTime(q, time);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, time);
      nGain.gain.linearRampToValueAtTime(volume * 0.9, time + 0.002);
      nGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.025);

      src.connect(filter);
      filter.connect(nGain);
      this.connectOutput(nGain, true);
      src.start(time, Math.random() * 0.6, 0.04);
    }
  }

  public play(type: SeatSoundType) {
    try {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) return;

      const now = ctx.currentTime;

      if (type === 'click') {
        this.playWoodTap(ctx, now, 420, 0.22, 6);
        return;
      }

      if (type === 'hover') {
        if (!this.pinkNoiseBuffer) return;
        const src = ctx.createBufferSource();
        src.buffer = this.pinkNoiseBuffer;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1950 + Math.random() * 300, now);
        bp.Q.setValueAtTime(3.2, now);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.06, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

        src.connect(bp);
        bp.connect(g);
        this.connectOutput(g, false);
        src.start(now, Math.random() * 0.8, 0.045);
        return;
      }

      if (type === 'shake') {
        // Multi-impact organic bamboo cylinder rattle
        const offsets = [0, 0.052, 0.11, 0.165, 0.23, 0.295];
        offsets.forEach((offset, idx) => {
          const jitter = (Math.random() - 0.5) * 0.012;
          const t = now + offset + Math.max(0, jitter);
          const pitch = 560 + Math.random() * 440;
          const vol = (0.14 + Math.random() * 0.1) * (1 - idx * 0.09);
          this.playWoodTap(ctx, t, pitch, vol, 8.5);
        });
        return;
      }

      if (type === 'pull') {
        // Organic bamboo sliding friction out of wooden cylinder + hollow release tap
        if (this.pinkNoiseBuffer) {
          const slideSrc = ctx.createBufferSource();
          slideSrc.buffer = this.pinkNoiseBuffer;

          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(680, now);
          bp.frequency.exponentialRampToValueAtTime(1750, now + 0.28);
          bp.Q.setValueAtTime(2.6, now);

          const slideGain = ctx.createGain();
          slideGain.gain.setValueAtTime(0.0001, now);
          slideGain.gain.linearRampToValueAtTime(0.28, now + 0.06);
          slideGain.gain.linearRampToValueAtTime(0.22, now + 0.22);
          slideGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

          slideSrc.connect(bp);
          bp.connect(slideGain);
          this.connectOutput(slideGain, true);
          slideSrc.start(now, 0.05, 0.38);
        }

        // Subtle mid-slide bamboo grain ticks
        this.playWoodTap(ctx, now + 0.09, 640, 0.11, 7);
        this.playWoodTap(ctx, now + 0.19, 820, 0.14, 7.5);
        // Clean resonant pop when stick clears the cylinder lip
        this.playWoodTap(ctx, now + 0.31, 510, 0.34, 5.5);
        return;
      }

      if (type === 'drumroll') {
        // Natural snare hit: low drumhead thump + crisp snare wire burst
        const pitchJitter = 0.94 + Math.random() * 0.12;
        const headOsc = ctx.createOscillator();
        const headGain = ctx.createGain();
        headOsc.type = 'sine';
        headOsc.frequency.setValueAtTime(165 * pitchJitter, now);
        headOsc.frequency.exponentialRampToValueAtTime(86 * pitchJitter, now + 0.042);

        headGain.gain.setValueAtTime(0.0001, now);
        headGain.gain.linearRampToValueAtTime(0.18, now + 0.002);
        headGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

        headOsc.connect(headGain);
        this.connectOutput(headGain, true);
        headOsc.start(now);
        headOsc.stop(now + 0.055);

        if (this.pinkNoiseBuffer) {
          const snareSrc = ctx.createBufferSource();
          snareSrc.buffer = this.pinkNoiseBuffer;

          const hp = ctx.createBiquadFilter();
          hp.type = 'bandpass';
          hp.frequency.setValueAtTime(2400 * pitchJitter, now);
          hp.Q.setValueAtTime(1.1, now);

          const snareGain = ctx.createGain();
          snareGain.gain.setValueAtTime(0.0001, now);
          snareGain.gain.linearRampToValueAtTime(0.14, now + 0.002);
          snareGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.058);

          snareSrc.connect(hp);
          hp.connect(snareGain);
          this.connectOutput(snareGain, true);
          snareSrc.start(now, Math.random() * 0.5, 0.07);
        }
        return;
      }

      if (type === 'fanfare') {
        // Warm acoustic marimba & concert chime arpeggio resolving in a lush chord
        const notes = [
          { freq: 523.25, delay: 0.0, dur: 0.55, vol: 0.24 },    // C5
          { freq: 659.25, delay: 0.09, dur: 0.55, vol: 0.24 },   // E5
          { freq: 783.99, delay: 0.18, dur: 0.65, vol: 0.26 },   // G5
          { freq: 1046.5, delay: 0.28, dur: 1.25, vol: 0.30 },   // C6
          { freq: 523.25, delay: 0.28, dur: 1.15, vol: 0.16 },   // C5 sustain
          { freq: 659.25, delay: 0.28, dur: 1.15, vol: 0.15 },   // E5 sustain
          { freq: 783.99, delay: 0.28, dur: 1.2, vol: 0.16 },    // G5 sustain
          { freq: 1318.51, delay: 0.36, dur: 1.1, vol: 0.10 },   // E6 soft bell shimmer
        ];

        notes.forEach(({ freq, delay, dur, vol }) => {
          const t = now + delay;

          // Fundamental warm marimba tone
          const fOsc = ctx.createOscillator();
          const fGain = ctx.createGain();
          fOsc.type = 'sine';
          fOsc.frequency.setValueAtTime(freq, t);

          fGain.gain.setValueAtTime(0.0001, t);
          fGain.gain.linearRampToValueAtTime(vol, t + 0.007);
          fGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

          fOsc.connect(fGain);
          this.connectOutput(fGain, true);
          fOsc.start(t);
          fOsc.stop(t + dur + 0.04);

          // 2nd harmonic warmth
          const h2Osc = ctx.createOscillator();
          const h2Gain = ctx.createGain();
          h2Osc.type = 'sine';
          h2Osc.frequency.setValueAtTime(freq * 2, t);
          h2Gain.gain.setValueAtTime(0.0001, t);
          h2Gain.gain.linearRampToValueAtTime(vol * 0.22, t + 0.005);
          h2Gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.28, dur * 0.45));

          h2Osc.connect(h2Gain);
          this.connectOutput(h2Gain, true);
          h2Osc.start(t);
          h2Osc.stop(t + 0.32);

          // 4th harmonic mallet bar transient (classic marimba strike signature)
          const h4Osc = ctx.createOscillator();
          const h4Gain = ctx.createGain();
          h4Osc.type = 'sine';
          h4Osc.frequency.setValueAtTime(freq * 3.98, t);
          h4Gain.gain.setValueAtTime(0.0001, t);
          h4Gain.gain.linearRampToValueAtTime(vol * 0.14, t + 0.002);
          h4Gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);

          h4Osc.connect(h4Gain);
          this.connectOutput(h4Gain, true);
          h4Osc.start(t);
          h4Osc.stop(t + 0.07);

          // Soft mallet felt transient noise
          if (this.pinkNoiseBuffer && delay <= 0.28) {
            const mSrc = ctx.createBufferSource();
            mSrc.buffer = this.pinkNoiseBuffer;
            const lp = ctx.createBiquadFilter();
            lp.type = 'bandpass';
            lp.frequency.setValueAtTime(freq * 1.4, t);
            lp.Q.setValueAtTime(3, t);

            const mGain = ctx.createGain();
            mGain.gain.setValueAtTime(0.0001, t);
            mGain.gain.linearRampToValueAtTime(vol * 0.28, t + 0.002);
            mGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);

            mSrc.connect(lp);
            lp.connect(mGain);
            this.connectOutput(mGain, false);
            mSrc.start(t, Math.random() * 0.5, 0.03);
          }
        });
      }
    } catch {
      // Ignore audio autoplay policy errors gracefully
    }
  }
}

export const seatAudioEngine = new SeatAudioEngine();
