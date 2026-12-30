import { SplendidGrandPiano, renderOffline, Scheduler } from 'smplr';
import { PIANO_CACHE_NAME, RobustPianoCacheStorage } from './pianoCache';

export type PianoVoicing = 'concert' | 'warm' | 'studio';

export const MAX_POLYPHONY = 64;

const OFFLINE_SYNC_SCHEDULER: Scheduler = {
  schedule: (event, callback) => {
    callback(event);
    return () => {};
  },
  stop: () => {},
};

export function midiToStretchCents(midi: number): number {
  const normalized = (midi - 60) / 39;
  if (normalized < 0) {
    return -9 * Math.pow(Math.abs(normalized), 1.75);
  }
  return 12 * Math.pow(normalized, 1.85);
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
 * cached Steinway grand piano samples, soundboard EQ, and pedal sustain.
 */
export async function renderMidiToWavBlobUrl(input: OfflineBounceInput): Promise<string> {
  const isMobile =
    typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  const preferredRate = isMobile ? 32000 : 44100;
  const tailSec = 2.4;
  const totalDuration = Math.max(1.5, Math.min(360, input.durationSec + tailSec));

  const storage = new RobustPianoCacheStorage(PIANO_CACHE_NAME);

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

  const nextSamePitch = new Map<string, number>();
  const effectiveEnds = new Array<number>(input.notes.length);
  for (let i = input.notes.length - 1; i >= 0; i--) {
    const n = input.notes[i];
    const key = `${n.channel}:${n.midi}`;
    const rawEnd = getPedalLiftAt(n.endSec);
    const nextStart = nextSamePitch.get(key);
    effectiveEnds[i] =
      nextStart !== undefined && nextStart < rawEnd
        ? Math.max(n.startSec + 0.04, nextStart - 0.01)
        : rawEnd;
    nextSamePitch.set(key, n.startSec);
  }

  const runRender = (sampleRate: number) =>
    renderOffline(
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
          scheduler: OFFLINE_SYNC_SCHEDULER,
          destination: inputGain,
          volume: 112,
          decayTime: 0.36,
          maxVoices: 96,
        });
        await piano.ready;

        for (let i = 0; i < input.notes.length; i++) {
          const n = input.notes[i];
          const startAt = Math.max(0, n.startSec);
          if (startAt >= totalDuration) continue;
          const clampedMidi = Math.max(21, Math.min(108, Math.round(n.midi)));
          const pitchNorm = (clampedMidi - 21) / 87;
          const baseVel = Math.max(10, Math.min(127, Math.round(n.velocity)));
          const mappedVel =
            input.voicing === 'warm'
              ? Math.max(10, Math.round(baseVel * 0.86))
              : input.voicing === 'studio'
              ? Math.min(127, Math.max(12, Math.round(Math.pow(baseVel / 127, 0.85) * 127)))
              : baseVel;
          const dur = Math.max(0.06, effectiveEnds[i] - startAt);

          piano.start({
            note: clampedMidi,
            stopId: `offline_${i}`,
            velocity: mappedVel,
            time: startAt,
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

  let result;
  try {
    result = await runRender(preferredRate);
  } catch {
    result = await runRender(44100);
  }

  // Verify the rendered WAV actually contains audio beyond the initial attack window
  const hasLaterNotes = input.notes.some((n) => n.startSec >= 0.4 && n.startSec < totalDuration - 0.1);
  if (hasLaterNotes) {
    const ch0 = result.audioBuffer.getChannelData(0);
    const startIdx = Math.min(ch0.length - 1, Math.floor(0.45 * result.sampleRate));
    const step = Math.max(1, Math.floor((ch0.length - startIdx) / 4000));
    let laterPeak = 0;
    for (let i = startIdx; i < ch0.length; i += step) {
      const v = Math.abs(ch0[i]);
      if (v > laterPeak) laterPeak = v;
    }
    if (laterPeak < 1e-5) {
      throw new Error('Offline WAV render produced silence beyond opening beat');
    }
  }

  const wavBlob = result.toWav16();
  return URL.createObjectURL(wavBlob);
}
