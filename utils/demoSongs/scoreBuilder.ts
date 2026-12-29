import type { ParsedPianoMidi } from '../midiPianoParser';

export interface DemoRawEvent {
  tick: number;
  order: number;
  track: number;
  kind: 'note_on' | 'note_off' | 'cc' | 'tempo' | 'timesig' | 'track_name';
  channel?: number;
  note?: number;
  velocity?: number;
  controller?: number;
  value?: number;
  microsecondsPerBeat?: number;
  numerator?: number;
  denominator?: number;
  text?: string;
}

export type BuildParsedMidiFn = (params: {
  fileName: string;
  format: number;
  ticksPerBeat: number;
  smpteTicksPerSec: number | null;
  rawEvents: DemoRawEvent[];
  trackNames: Map<number, string>;
  totalTracks: number;
  maxTrackTick: number;
}) => ParsedPianoMidi;

export const TICKS_PER_BEAT = 480;

export class ScoreBuilder {
  public events: DemoRawEvent[] = [];
  private order = 0;

  public setTempo(tick: number, bpm: number): void {
    const clampedBpm = Math.max(36, Math.min(220, bpm));
    const uspb = Math.round(60_000_000 / clampedBpm);
    this.events.push({
      tick: Math.max(0, Math.round(tick)),
      order: this.order++,
      track: 0,
      kind: 'tempo',
      microsecondsPerBeat: uspb,
    });
  }

  /**
   * Generates smooth cosine-eased tempo curves so rubato, swing pocket breathing,
   * climax push, and ritardando sound genuinely human.
   */
  public addTempoRamp(startTick: number, endTick: number, startBpm: number, endBpm: number, steps = 4): void {
    if (steps <= 1 || endTick <= startTick) {
      this.setTempo(startTick, endBpm);
      return;
    }
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
      const tick = startTick + (endTick - startTick) * t;
      const bpm = startBpm + (endBpm - startBpm) * eased;
      this.setTempo(tick, bpm);
    }
  }

  public setTimeSignature(tick: number, numerator: number, denominator: number): void {
    this.events.push({
      tick: Math.max(0, Math.round(tick)),
      order: this.order++,
      track: 0,
      kind: 'timesig',
      numerator,
      denominator,
    });
  }

  public pedalDown(tick: number, track = 2, value = 127): void {
    this.events.push({
      tick: Math.max(0, Math.round(tick)),
      order: this.order++,
      track,
      kind: 'cc',
      channel: 0,
      controller: 64,
      value,
    });
  }

  public pedalUp(tick: number, track = 2): void {
    this.events.push({
      tick: Math.max(0, Math.round(tick)),
      order: this.order++,
      track,
      kind: 'cc',
      channel: 0,
      controller: 64,
      value: 0,
    });
  }

  /**
   * Clean re-pedal synced to harmonic change: lifts briefly before chord onset, presses slightly after.
   */
  public rePedal(changeTick: number, track = 2, liftLead = 28, pressLag = 14): void {
    if (changeTick > liftLead) {
      this.pedalUp(changeTick - liftLead, track);
    }
    this.pedalDown(changeTick + pressLag, track, 127);
  }

  private lastOffByKey = new Map<string, DemoRawEvent>();

  public addNote(
    track: number,
    midi: number,
    startTick: number,
    durationTicks: number,
    velocity: number
  ): void {
    const start = Math.max(0, Math.round(startTick));
    const dur = Math.max(24, Math.round(durationTicks));
    const vel = Math.max(18, Math.min(122, Math.round(velocity)));
    const note = Math.max(21, Math.min(108, Math.round(midi)));

    const key = `${track}:${note}`;
    const prevOff = this.lastOffByKey.get(key);
    if (prevOff && prevOff.tick >= start) {
      prevOff.tick = Math.max(0, start - 8);
    }

    this.events.push({
      tick: start,
      order: this.order++,
      track,
      kind: 'note_on',
      channel: 0,
      note,
      velocity: vel,
    });
    const offEv: DemoRawEvent = {
      tick: start + dur,
      order: this.order++,
      track,
      kind: 'note_off',
      channel: 0,
      note,
      velocity: 0,
    };
    this.events.push(offEv);
    this.lastOffByKey.set(key, offEv);
  }

  /**
   * Adds a delicate grace-note slide immediately preceding a main target note.
   */
  public addGraceSlide(
    track: number,
    graceMidi: number,
    targetMidi: number,
    targetTick: number,
    targetDurTicks: number,
    targetVelocity: number,
    graceGapTicks = 42
  ): void {
    const gStart = Math.max(0, Math.round(targetTick - graceGapTicks));
    this.addNote(track, graceMidi, gStart, graceGapTicks + 14, Math.max(42, targetVelocity - 18));
    this.addNote(track, targetMidi, targetTick, targetDurTicks, targetVelocity);
  }

  /**
   * Adds a naturally rolled acoustic piano chord with expressive upper-voice voicing.
   */
  public addRolledChord(
    track: number,
    notes: number[],
    startTick: number,
    durationTicks: number,
    baseVelocity: number,
    spreadTicks = 16,
    topHighlight = 7
  ): void {
    const sorted = [...notes].sort((a, b) => a - b);
    sorted.forEach((n, idx) => {
      const onset = startTick + idx * spreadTicks;
      const isTop = idx === sorted.length - 1;
      const vel = baseVelocity + idx * 2 + (isTop ? topHighlight : 0);
      this.addNote(track, n, onset, Math.max(40, durationTicks - idx * spreadTicks), vel);
    });
  }
}

/**
 * Converts beat offset into subtle 16th-note JPOP-Jazz groove feel
 */
export function grooveBeatToTicks(beatOffset: number, swingAmount = 0.03): number {
  const whole = Math.floor(beatOffset);
  const frac = beatOffset - whole;
  if (Math.abs(frac - 0.5) < 0.025) {
    return Math.round((whole + 0.5 + swingAmount) * TICKS_PER_BEAT);
  }
  return Math.round(beatOffset * TICKS_PER_BEAT);
}
