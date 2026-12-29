import type { ParsedPianoMidi } from './midiPianoParser';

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

const TICKS_PER_BEAT = 480;

class ScoreBuilder {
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
function grooveBeatToTicks(beatOffset: number, swingAmount = 0.03): number {
  const whole = Math.floor(beatOffset);
  const frac = beatOffset - whole;
  // Light jazz-pop bounce on 8th offbeats (~53% when swingAmount=0.03)
  if (Math.abs(frac - 0.5) < 0.025) {
    return Math.round((whole + 0.5 + swingAmount) * TICKS_PER_BEAT);
  }
  return Math.round(beatOffset * TICKS_PER_BEAT);
}

/**
 * Piece 1 (ballad slot -> JPOP-Jazz Showcase): "Midnight Tokyo Drive" (~3:00, 100 Bars)
 * Music Theory & Pianistic Craft:
 * - JPOP Royal Road (IVM9 -> V13 -> IIIm11 -> VIm11) + Marunouchi / Just-The-Two-Of-Us (IVM9 -> III7alt -> VIm11 -> I13)
 * - Secondary dominants, chromatic tritone substitutions (Gm7 -> Gb13#11 -> Fm9 -> E13#11), Backdoor bVII9#11
 * - Crisp octave-bounce City-Pop bass, syncopated Gospel/Jazz comping stabs, high-density 16th-note runs & fills
 * - Full song arc: Intro (8) -> Verse 1 (16) -> Pre-Chorus (8) -> Chorus 1 (16) -> Piano Solo (16) -> Breakdown (8) -> +1 Half-Step Modulated Final Chorus (20) -> Grand Outro (8)
 * - Organic live tempo curve (128 -> 132 -> 124 breath -> 135 -> 138 solo -> 115 breakdown -> 137 modulated chorus -> 82 grand ritardando)
 */
function composeTokyoJazzPop(buildParsedMidi: BuildParsedMidiFn): ParsedPianoMidi {
  const b = new ScoreBuilder();
  const barLen = TICKS_PER_BEAT * 4;
  const bt = (barZeroBased: number, beat: number, swingAmount = 0.025): number =>
    barZeroBased * barLen +
    (swingAmount > 0 ? grooveBeatToTicks(beat, swingAmount) : Math.round(beat * TICKS_PER_BEAT));

  b.setTimeSignature(0, 4, 4);

  // --- ORGANIC LIVE TEMPO MAP (~181s / 3:01 total across 100 bars) ---
  b.setTempo(0, 127);
  b.addTempoRamp(bt(0, 0, 0), bt(2, 0, 0), 127, 132, 4); // Intro energetic lift into pocket
  b.addTempoRamp(bt(7, 1.5, 0), bt(7, 3.8, 0), 132, 125, 3); // Intro turnaround breath
  b.addTempoRamp(bt(8, 0, 0), bt(9, 0, 0), 130, 132, 2); // Verse 1 groove
  b.addTempoRamp(bt(15, 2, 0), bt(16, 0, 0), 132, 130, 2); // Verse 1B slight poise
  b.addTempoRamp(bt(23, 2, 0), bt(24, 0, 0), 131, 133, 2); // Into Pre-Chorus
  b.addTempoRamp(bt(24, 0, 0), bt(30, 2, 0), 133, 136, 4); // Pre-Chorus rising excitement
  b.addTempoRamp(bt(31, 1.0, 0), bt(31, 3.0, 0), 136, 128, 4); // Gentle phrase breath before Chorus 1
  b.addTempoRamp(bt(31, 3.0, 0), bt(32, 0.5, 0), 128, 136, 4); // Smooth elastic bounce into Chorus 1!
  b.addTempoRamp(bt(47, 1.5, 0), bt(48, 0, 0), 136, 138, 3); // Launch into Piano Solo!
  b.addTempoRamp(bt(56, 0, 0), bt(62, 0, 0), 138, 140, 4); // Solo peak velocity!
  b.addTempoRamp(bt(63, 0, 0), bt(64, 0, 0), 138, 115, 5); // Smooth calando into Breakdown (落ちサビ)
  b.addTempoRamp(bt(64, 0, 0), bt(68, 0, 0), 115, 119, 4); // Intimate breathing space
  b.addTempoRamp(bt(68, 2, 0), bt(71, 3.8, 0), 119, 132, 5); // Rising anticipation + B13sus4 key lift
  b.addTempoRamp(bt(72, 0, 0), bt(73, 0, 0), 135, 137, 2); // +1 Half-Step Modulated Final Chorus (E Major)!
  b.addTempoRamp(bt(88, 0, 0), bt(92, 0, 0), 137, 135, 3); // Into Outro
  b.addTempoRamp(bt(96, 0, 0), bt(99, 3.5, 0), 134, 82, 20); // Grand concert allargando finale

  // Helper: melodic phrasing & runs
  type MelStep = { b: number; n: number; d: number; v: number; grace?: number; harmony?: number };
  const playMel = (bar: number, steps: MelStep[], transpose = 0, swing = 0.025) => {
    steps.forEach((s) => {
      const start = bt(bar, s.b, swing);
      const dur = Math.round(s.d * TICKS_PER_BEAT) - 10;
      const pitch = s.n + transpose;
      if (s.grace !== undefined) {
        b.addGraceSlide(0, s.grace + transpose, pitch, start, dur, s.v, 36);
      } else {
        b.addNote(0, pitch, start, dur, s.v);
      }
      if (s.harmony !== undefined) {
        b.addNote(0, s.harmony + transpose, start + 6, dur, Math.max(54, s.v - 12));
      }
    });
  };

  // Helper: fast cascading 16th-note runs
  const playRun16 = (
    bar: number,
    startBeat: number,
    notes: number[],
    stepBeats = 0.25,
    baseVel = 78,
    crescendo = 2,
    transpose = 0
  ) => {
    notes.forEach((n, idx) => {
      const onset = bt(bar, startBeat + idx * stepBeats, 0);
      const dur = Math.round(stepBeats * TICKS_PER_BEAT * 1.05);
      b.addNote(0, n + transpose, onset, dur, Math.min(116, baseVel + idx * crescendo));
    });
  };

  // Helper: Energetic JPOP-Jazz Groove Engine per chord segment
  type GrooveStyle = 'drive' | 'citypop' | 'stab' | 'walk' | 'lush' | 'solo';
  const playGroove = (
    bar: number,
    startBeat: number,
    beats: number,
    rootMidi: number,
    voicing: number[],
    style: GrooveStyle,
    vel: number,
    nextRootApproach?: number,
    transpose = 0
  ) => {
    const r = rootMidi + transpose;
    // Keep LH bass above C1 and spaced cleanly (octave / fifth only below E3)
    const lowRoot = r < 34 ? r + 12 : r;
    const octRoot = lowRoot + 12;
    const fifth = lowRoot + 7;
    const vNotes = voicing.map((n) => n + transpose);

    // Clean re-pedal on harmonic change (shorter/dryer in solo/stab for zero mud!)
    if (style === 'lush') {
      b.rePedal(bt(bar, startBeat, 0), 2, 24, 12);
    } else if (style === 'citypop' || style === 'drive') {
      b.rePedal(bt(bar, startBeat, 0), 2, 28, 18);
      if (beats >= 2) {
        // Quick mid-phrase pedal lift so 16th runs stay sparkling clean
        b.pedalUp(bt(bar, startBeat + beats - 0.35, 0), 2);
      }
    } else {
      b.pedalUp(bt(bar, startBeat, 0), 2);
    }

    if (style === 'lush') {
      // Intimate Breakdown: warm bass + rolled spread + shimmering top arpeggio
      b.addNote(2, lowRoot, bt(bar, startBeat, 0), beats * TICKS_PER_BEAT - 30, vel - 6);
      if (lowRoot <= 43) {
        b.addNote(2, octRoot, bt(bar, startBeat + 0.04, 0), beats * TICKS_PER_BEAT - 40, vel - 12);
      }
      b.addRolledChord(1, vNotes, bt(bar, startBeat + 0.06, 0), beats * TICKS_PER_BEAT - 50, vel - 16, 22, 4);
      if (beats >= 2 && vNotes.length >= 3) {
        const arpBeat = startBeat + 1.0;
        b.addNote(1, vNotes[1], bt(bar, arpBeat, 0), 260, vel - 22);
        b.addNote(1, vNotes[2], bt(bar, arpBeat + 0.5, 0), 280, vel - 20);
      }
      return;
    }

    if (style === 'drive' || style === 'citypop') {
      // Driving octave-bounce City-Pop / JPOP-Jazz Bass!
      if (beats >= 2) {
        b.addNote(2, lowRoot, bt(bar, startBeat, 0), 250, vel);
        b.addNote(2, octRoot, bt(bar, startBeat + 0.75, 0), 135, vel - 10);
        b.addNote(2, fifth, bt(bar, startBeat + 1.25, 0), 105, vel - 12);
        const beat15Dur = beats === 2 && nextRootApproach !== undefined ? 105 : 165;
        b.addNote(2, lowRoot, bt(bar, startBeat + 1.5, 0.025), beat15Dur, vel - 4);
        if (beats >= 4) {
          b.addNote(2, octRoot, bt(bar, startBeat + 2.25, 0), 155, vel - 8);
          b.addNote(2, fifth, bt(bar, startBeat + 2.75, 0), 105, vel - 10);
          b.addNote(2, lowRoot, bt(bar, startBeat + 3.0, 0), 165, vel - 4);
          const pick = nextRootApproach !== undefined ? nextRootApproach + transpose : octRoot;
          b.addNote(2, pick, bt(bar, startBeat + 3.5, 0.025), 145, vel - 6);
        } else if (nextRootApproach !== undefined) {
          b.addNote(2, nextRootApproach + transpose, bt(bar, startBeat + 1.8, 0), 85, vel - 10);
        }
      } else {
        b.addNote(2, lowRoot, bt(bar, startBeat, 0), Math.round(beats * TICKS_PER_BEAT * 0.45), vel);
        b.addNote(2, octRoot, bt(bar, startBeat + beats * 0.5, 0.025), 100, vel - 8);
      }

      // Crisp Syncopated Gospel/City-Pop Inner Harmony Grooves
      if (beats >= 2) {
        const hit1 = startBeat;
        const hit2 = startBeat + 0.75;
        const hit3 = startBeat + 1.5;
        b.addRolledChord(1, vNotes, bt(bar, hit1, 0), 220, vel - 18, 8, 2);
        b.addRolledChord(1, vNotes.slice(0, 3), bt(bar, hit2, 0), 140, vel - 24, 6, 0);
        b.addRolledChord(1, vNotes, bt(bar, hit3, 0.025), 240, vel - 16, 8, 2);
        if (beats >= 4) {
          b.addRolledChord(1, vNotes.slice(1), bt(bar, startBeat + 2.5, 0.025), 180, vel - 20, 6, 0);
          b.addRolledChord(1, vNotes, bt(bar, startBeat + 3.0, 0), 160, vel - 22, 6, 0);
          b.addRolledChord(1, vNotes, bt(bar, startBeat + 3.5, 0.025), 210, vel - 15, 8, 2);
        }
      } else {
        b.addRolledChord(1, vNotes, bt(bar, startBeat, 0), 190, vel - 18, 8, 2);
        b.addRolledChord(1, vNotes.slice(0, 3), bt(bar, startBeat + 0.5, 0.025), 140, vel - 24, 6, 0);
      }
      return;
    }

    if (style === 'walk' || style === 'solo') {
      // Upbeat Jazz-Fusion Walking/Syncopated Bass + Crisp Comp Stabs
      if (beats >= 2) {
        b.addNote(2, lowRoot, bt(bar, startBeat, 0), 210, vel);
        b.addNote(2, fifth, bt(bar, startBeat + 0.5, 0.03), 180, vel - 10);
        b.addNote(2, octRoot, bt(bar, startBeat + 1.0, 0), 200, vel - 6);
        const walk4 = nextRootApproach !== undefined ? nextRootApproach + transpose : lowRoot + 7;
        b.addNote(2, walk4, bt(bar, startBeat + 1.5, 0.03), 190, vel - 8);
      } else {
        b.addNote(2, lowRoot, bt(bar, startBeat, 0), 220, vel);
        b.addNote(2, octRoot, bt(bar, startBeat + 0.5, 0.03), 170, vel - 10);
      }
      // Sharp Charleston / Fusion offbeat comp stabs
      b.addRolledChord(1, vNotes, bt(bar, startBeat, 0), 160, vel - 18, 6, 2);
      if (beats >= 2) {
        b.addRolledChord(1, vNotes, bt(bar, startBeat + 0.75, 0), 140, vel - 22, 6, 0);
        b.addRolledChord(1, vNotes.slice(0, 3), bt(bar, startBeat + 1.5, 0.03), 140, vel - 24, 6, 0);
      }
      return;
    }

    // 'stab': Energetic Pre-Chorus / Build Hits
    const stabCount = Math.max(1, Math.round(beats * 2));
    for (let s = 0; s < stabCount; s++) {
      const sb = startBeat + s * 0.5;
      const accent = s % 2 === 0 ? 0 : -10;
      if (s % 2 === 0) {
        b.addNote(2, lowRoot, bt(bar, sb, 0), 190, vel + accent);
      } else {
        b.addNote(2, octRoot, bt(bar, sb, 0), 140, vel + accent - 4);
      }
      b.addRolledChord(1, vNotes, bt(bar, sb, 0), 150, vel - 14 + accent, 6, 2);
    }
  };

  // Chord voicings in Eb Major (mid-register 50-69 so RH 70-96 always shines cleanly above!)
  const C = {
    Ebmaj9: [55, 58, 62, 65],     // G3 Bb3 D4 F4
    D7alt: [54, 58, 60, 65],      // F#3 Bb3 C4 F4 (#9)
    Gm11: [53, 58, 60, 62],       // F3 Bb3 C4 D4
    C7alt: [52, 58, 63, 68],      // E3 Bb3 Eb4 Ab4 (#9b13)
    C13b9: [52, 58, 61, 69],      // E3 Bb3 Db4 A4
    Fm11: [56, 58, 60, 63],       // Ab3 Bb3 C4 Eb4
    Bb13sus4: [56, 60, 63, 67],   // Ab3 C4 Eb4 G4
    Bb13b9: [56, 59, 62, 67],     // Ab3 B3 D4 G4 (zero <E3 mud!)
    Abmaj9: [55, 60, 62, 67],     // G3 C4 D4 G4
    G7alt: [53, 59, 62, 66],      // F3 B3 D4 Gb4
    G7b13: [53, 59, 63, 68],      // F3 B3 Eb4 Ab4
    Cm11: [55, 58, 62, 65],       // G3 Bb3 D4 F4
    F13: [57, 60, 63, 67],        // A3 C4 Eb4 G4
    Bbm11: [56, 61, 63, 65],      // Ab3 Db4 Eb4 F4
    Eb13: [55, 61, 64, 69],       // G3 Db4 E4 A4
    Eb13sus4: [56, 61, 63, 67],   // Ab3 Db4 Eb4 G4
    BbOnAb: [53, 58, 62, 65],     // F3 Bb3 D4 F4
    A13s11: [55, 61, 63, 66],     // G3 C#4 D#4 F#4
    Gb13s11: [52, 58, 61, 63],    // E3 Bb3 Db4 Eb4
    E13s11: [56, 58, 61, 62],     // G#3 A#3 C#4 D4 (zero <E3 mud!)
    Bbmaj9: [53, 57, 60, 62],     // F3 A3 C4 D4
    Ebmaj9s11: [55, 57, 62, 65],  // G3 A3 D4 F4
    Am7b5: [55, 58, 60, 63],      // G3 Bb3 C4 Eb4
    D13b9: [54, 60, 63, 66],      // F#3 C4 Eb4 F#4
  };

  // =========================================================================
  // 1. INTRO (Bars 1-8): Sparkling JPOP-Jazz Signature Riff & Groove Launch
  // =========================================================================
  // Bars 1-4: Ebmaj9 -> D7#9 -> Gm11 -> C7#9b13 -> Fm11 -> Bb13sus4 -> Ebmaj9 -> Bb13b9
  playGroove(0, 0, 2, 39, C.Ebmaj9, 'citypop', 76, 38);
  playGroove(0, 2, 2, 38, C.D7alt, 'citypop', 76, 43);
  playMel(0, [
    { b: 0, n: 79, d: 0.45, v: 90, grace: 78 }, // G5
    { b: 0.5, n: 82, d: 0.45, v: 88 }, // Bb5
    { b: 1.0, n: 86, d: 0.45, v: 94 }, // D6
    { b: 1.5, n: 84, d: 0.45, v: 90 }, // C6
    { b: 2.0, n: 82, d: 0.45, v: 88 }, // Bb5
    { b: 2.5, n: 81, d: 0.45, v: 86 }, // A5
    { b: 3.0, n: 79, d: 0.45, v: 84 }, // G5
    { b: 3.5, n: 77, d: 0.45, v: 82 }, // F5
  ]);

  playGroove(1, 0, 2, 43, C.Gm11, 'citypop', 78, 36);
  playGroove(1, 2, 2, 36, C.C7alt, 'citypop', 78, 41);
  playMel(1, [
    { b: 0, n: 79, d: 0.7, v: 92 }, // G5
    { b: 0.75, n: 77, d: 0.45, v: 84 }, // F5
    { b: 1.25, n: 75, d: 0.45, v: 86 }, // Eb5
    { b: 1.75, n: 74, d: 0.45, v: 82 }, // D5
    { b: 2.25, n: 75, d: 0.45, v: 86 }, // Eb5 (#9!)
    { b: 2.75, n: 76, d: 0.45, v: 88 }, // E5 (3rd!)
    { b: 3.25, n: 79, d: 0.35, v: 90 }, // G5
    { b: 3.62, n: 80, d: 0.35, v: 92 }, // Ab5
  ]);

  playGroove(2, 0, 2, 41, C.Fm11, 'citypop', 78, 34);
  playGroove(2, 2, 2, 34, C.Bb13sus4, 'citypop', 78, 39);
  playMel(2, [
    { b: 0, n: 77, d: 0.45, v: 90 }, // F5
    { b: 0.5, n: 75, d: 0.45, v: 84 }, // Eb5
    { b: 1.0, n: 79, d: 0.7, v: 92 }, // G5
    { b: 1.75, n: 77, d: 0.45, v: 86 }, // F5
    { b: 2.25, n: 75, d: 0.45, v: 88 }, // Eb5
    { b: 2.75, n: 79, d: 0.45, v: 90 }, // G5
  ]);
  playRun16(2, 3.25, [82, 84, 86], 0.25, 80, 4); // Sparkling ascent to Eb6!

  playGroove(3, 0, 2, 39, C.Ebmaj9, 'citypop', 80, 34);
  playGroove(3, 2, 2, 34, C.Bb13b9, 'citypop', 76, 44);
  playMel(3, [
    { b: 0, n: 87, d: 0.7, v: 98, harmony: 75 }, // Eb6 + Eb5 octave punch!
    { b: 0.75, n: 86, d: 0.45, v: 90 }, // D6
    { b: 1.25, n: 82, d: 0.45, v: 86 }, // Bb5
    { b: 1.75, n: 79, d: 0.45, v: 84 }, // G5
    { b: 2.5, n: 77, d: 0.45, v: 82 }, // F5
  ]);
  playRun16(3, 3.25, [74, 75, 79], 0.25, 76, 4);

  // Bars 5-8: Repeat Intro hook with soaring high harmony + chromatic turnaround
  playGroove(4, 0, 2, 39, C.Ebmaj9, 'citypop', 80, 38);
  playGroove(4, 2, 2, 38, C.D7alt, 'citypop', 80, 43);
  playMel(4, [
    { b: 0, n: 79, d: 0.45, v: 92, harmony: 72 },
    { b: 0.5, n: 82, d: 0.45, v: 90, harmony: 74 },
    { b: 1.0, n: 86, d: 0.45, v: 96, harmony: 79 },
    { b: 1.5, n: 84, d: 0.45, v: 92, harmony: 77 },
    { b: 2.0, n: 82, d: 0.45, v: 90, harmony: 74 },
    { b: 2.5, n: 81, d: 0.45, v: 88, harmony: 72 },
    { b: 3.0, n: 79, d: 0.45, v: 86 },
    { b: 3.5, n: 77, d: 0.45, v: 84 },
  ]);

  playGroove(5, 0, 2, 43, C.Gm11, 'citypop', 80, 36);
  playGroove(5, 2, 2, 36, C.C7alt, 'citypop', 80, 41);
  playMel(5, [
    { b: 0, n: 79, d: 0.7, v: 94, harmony: 70 },
    { b: 0.75, n: 77, d: 0.45, v: 86 },
    { b: 1.25, n: 75, d: 0.45, v: 88 },
    { b: 1.75, n: 74, d: 0.45, v: 84 },
    { b: 2.25, n: 75, d: 0.45, v: 88 },
    { b: 2.75, n: 76, d: 0.45, v: 90 },
    { b: 3.25, n: 81, d: 0.35, v: 92 }, // A5!
    { b: 3.62, n: 80, d: 0.35, v: 90 }, // Ab5!
  ]);

  playGroove(6, 0, 2, 41, C.Fm11, 'citypop', 80, 34);
  playGroove(6, 2, 2, 34, C.Bb13sus4, 'citypop', 78, 39);
  playMel(6, [
    { b: 0, n: 79, d: 0.45, v: 92 },
    { b: 0.5, n: 77, d: 0.45, v: 86 },
    { b: 1.0, n: 75, d: 0.7, v: 88 },
    { b: 1.75, n: 74, d: 0.45, v: 84 },
    { b: 2.25, n: 75, d: 0.7, v: 88 },
  ]);
  playRun16(6, 3.0, [77, 79, 82, 84], 0.25, 82, 3);

  // Bar 8: Clean break + cascading fill into Verse 1!
  playGroove(7, 0, 2, 39, C.Ebmaj9, 'citypop', 78);
  playGroove(7, 2, 2, 34, C.Bb13sus4, 'stab', 74, 44);
  playMel(7, [
    { b: 0, n: 87, d: 0.9, v: 96, harmony: 75 },
    { b: 1.25, n: 82, d: 0.45, v: 84 },
    { b: 1.75, n: 79, d: 0.45, v: 80 },
  ]);
  playRun16(7, 2.5, [77, 75, 74, 72, 70, 72], 0.25, 76, 2); // Smooth lead-in to Verse 1

  // =========================================================================
  // 2. VERSE 1 / Aメロ (Bars 9-24): "Marunouchi / City-Pop Jazz Groove"
  // Progression: Abmaj9 -> G7alt -> Cm11 -> F13 | Fm11 -> Bb13 -> Ebmaj9 -> Eb13sus4 (x2)
  // =========================================================================
  const verseBars = [
    // Bars 9-12 (A1)
    { root: 32, chord: C.Abmaj9, app: 31, mel: [{ b: 0, n: 75, d: 0.45, v: 84 }, { b: 0.5, n: 79, d: 0.7, v: 88, grace: 78 }, { b: 1.5, n: 77, d: 0.45, v: 82 }, { b: 2.0, n: 75, d: 0.7, v: 84 }, { b: 3.0, n: 74, d: 0.45, v: 80 }, { b: 3.5, n: 75, d: 0.45, v: 82 }] },
    { root: 31, chord: C.G7b13, app: 36, mel: [{ b: 0, n: 74, d: 0.7, v: 86 }, { b: 0.75, n: 75, d: 0.45, v: 82 }, { b: 1.5, n: 74, d: 0.45, v: 80 }, { b: 2.0, n: 72, d: 0.7, v: 82 }, { b: 3.0, n: 71, d: 0.45, v: 78 }, { b: 3.5, n: 72, d: 0.45, v: 82 }] },
    { root: 36, chord: C.Cm11, app: 41, mel: [{ b: 0, n: 74, d: 0.45, v: 86 }, { b: 0.5, n: 75, d: 0.7, v: 88 }, { b: 1.5, n: 79, d: 0.45, v: 90 }, { b: 2.0, n: 77, d: 0.7, v: 84 }, { b: 3.0, n: 75, d: 0.45, v: 82 }] },
    { root: 41, chord: C.F13, app: 34, mel: [{ b: 0, n: 74, d: 0.7, v: 86 }, { b: 1.0, n: 72, d: 0.45, v: 80 }, { b: 1.5, n: 74, d: 0.45, v: 84 }, { b: 2.0, n: 75, d: 0.45, v: 86 }] },
    // Bars 13-16 (A2)
    { root: 41, chord: C.Fm11, app: 34, mel: [{ b: 0, n: 79, d: 0.45, v: 88 }, { b: 0.5, n: 77, d: 0.7, v: 86 }, { b: 1.5, n: 75, d: 0.45, v: 82 }, { b: 2.0, n: 77, d: 0.7, v: 84 }, { b: 3.0, n: 75, d: 0.45, v: 80 }] },
    { root: 34, chord: C.Bb13sus4, app: 39, mel: [{ b: 0, n: 75, d: 0.7, v: 86 }, { b: 1.0, n: 74, d: 0.45, v: 82 }, { b: 1.75, n: 75, d: 0.45, v: 84 }, { b: 2.5, n: 79, d: 0.7, v: 88 }, { b: 3.5, n: 77, d: 0.45, v: 82 }] },
    { root: 39, chord: C.Ebmaj9, app: 38, mel: [{ b: 0, n: 75, d: 1.2, v: 88 }, { b: 1.5, n: 74, d: 0.45, v: 80 }, { b: 2.0, n: 75, d: 0.45, v: 84 }, { b: 2.5, n: 79, d: 0.45, v: 88 }, { b: 3.0, n: 82, d: 0.7, v: 90 }] },
    { root: 39, chord: C.Eb13, app: 32, mel: [{ b: 0, n: 81, d: 0.45, v: 86 }, { b: 0.5, n: 79, d: 0.45, v: 84 }, { b: 1.0, n: 76, d: 0.7, v: 82 }] },
    // Bars 17-20 (A3: Lifted octave energy + rhythmic hook)
    { root: 32, chord: C.Abmaj9, app: 31, mel: [{ b: 0, n: 84, d: 0.45, v: 92, grace: 83 }, { b: 0.5, n: 82, d: 0.7, v: 90 }, { b: 1.5, n: 79, d: 0.45, v: 86 }, { b: 2.0, n: 82, d: 0.7, v: 90 }, { b: 3.0, n: 80, d: 0.45, v: 84 }, { b: 3.5, n: 79, d: 0.45, v: 86 }] },
    { root: 31, chord: C.G7b13, app: 36, mel: [{ b: 0, n: 80, d: 0.45, v: 90 }, { b: 0.5, n: 79, d: 0.45, v: 88 }, { b: 1.0, n: 75, d: 0.7, v: 86 }, { b: 2.0, n: 79, d: 0.45, v: 88 }, { b: 2.5, n: 77, d: 0.45, v: 84 }, { b: 3.25, n: 75, d: 0.45, v: 86 }] },
    { root: 36, chord: C.Cm11, app: 41, mel: [{ b: 0, n: 79, d: 0.45, v: 90 }, { b: 0.5, n: 82, d: 0.7, v: 92 }, { b: 1.5, n: 84, d: 0.45, v: 94 }, { b: 2.0, n: 82, d: 0.7, v: 88 }, { b: 3.0, n: 79, d: 0.45, v: 84 }] },
    { root: 41, chord: C.F13, app: 34, mel: [{ b: 0, n: 81, d: 0.45, v: 90 }, { b: 0.5, n: 79, d: 0.45, v: 86 }, { b: 1.0, n: 75, d: 0.7, v: 84 }, { b: 2.0, n: 79, d: 0.45, v: 88 }] },
    // Bars 21-24 (A4: Chromatic turnaround into Pre-Chorus)
    { root: 41, chord: C.Fm11, app: 34, mel: [{ b: 0, n: 77, d: 0.45, v: 88 }, { b: 0.5, n: 79, d: 0.45, v: 90 }, { b: 1.0, n: 80, d: 0.7, v: 92 }, { b: 2.0, n: 79, d: 0.45, v: 88 }, { b: 2.5, n: 77, d: 0.45, v: 84 }, { b: 3.25, n: 75, d: 0.45, v: 86 }] },
    { root: 34, chord: C.Bb13sus4, app: 39, mel: [{ b: 0, n: 79, d: 0.7, v: 90 }, { b: 0.75, n: 77, d: 0.45, v: 86 }, { b: 1.5, n: 75, d: 0.45, v: 84 }, { b: 2.0, n: 77, d: 0.7, v: 88 }, { b: 3.0, n: 79, d: 0.45, v: 88 }] },
    { root: 39, chord: C.Ebmaj9, app: 34, mel: [{ b: 0, n: 82, d: 1.2, v: 92 }, { b: 1.5, n: 79, d: 0.45, v: 84 }, { b: 2.0, n: 77, d: 0.45, v: 82 }, { b: 2.5, n: 75, d: 0.45, v: 80 }] },
    { root: 34, chord: C.Bb13sus4, app: 32, mel: [{ b: 0, n: 79, d: 0.7, v: 86 }, { b: 1.0, n: 77, d: 0.45, v: 82 }] },
  ];

  verseBars.forEach((vb, i) => {
    const barIdx = 8 + i;
    playGroove(barIdx, 0, 4, vb.root, vb.chord, 'citypop', 76, vb.app);
    playMel(barIdx, vb.mel);
    // Add dazzling 16th-note JPOP piano fills at phrase endings (bars 12, 16, 20, 24)!
    if (i === 3) playRun16(barIdx, 2.75, [72, 74, 75, 77, 79], 0.25, 76, 3);
    if (i === 7) playRun16(barIdx, 2.0, [75, 77, 79, 81, 82, 84, 82, 81], 0.25, 78, 2);
    if (i === 11) playRun16(barIdx, 2.75, [75, 77, 79, 81, 84], 0.25, 80, 2);
    if (i === 15) playRun16(barIdx, 2.0, [74, 75, 77, 79, 80, 82, 84, 86], 0.25, 78, 3);
  });

  // =========================================================================
  // 3. PRE-CHORUS / Bメロ (Bars 25-32): Rising Emotional Climb + Stab Build
  // =========================================================================
  // Bar 25: Abmaj9 -> Bar 26: Bb/Ab -> Bar 27: Gm11 -> Bar 28: C7alt
  playGroove(24, 0, 4, 32, C.Abmaj9, 'drive', 82, 32);
  playMel(24, [
    { b: 0, n: 84, d: 0.7, v: 92 }, { b: 0.75, n: 82, d: 0.45, v: 88 },
    { b: 1.5, n: 79, d: 0.45, v: 86 }, { b: 2.25, n: 82, d: 0.7, v: 90 },
    { b: 3.0, n: 84, d: 0.7, v: 94 },
  ]);

  playGroove(25, 0, 4, 32, C.BbOnAb, 'drive', 84, 43);
  playMel(25, [
    { b: 0, n: 86, d: 0.7, v: 96 }, { b: 0.75, n: 84, d: 0.45, v: 90 },
    { b: 1.5, n: 82, d: 0.45, v: 88 }, { b: 2.25, n: 79, d: 0.7, v: 88 },
    { b: 3.0, n: 82, d: 0.7, v: 92 },
  ]);

  playGroove(26, 0, 2, 43, C.Gm11, 'drive', 84, 36);
  playGroove(26, 2, 2, 36, C.C7alt, 'drive', 86, 41);
  playMel(26, [
    { b: 0, n: 82, d: 0.45, v: 94 }, { b: 0.5, n: 84, d: 0.7, v: 96 },
    { b: 1.5, n: 82, d: 0.45, v: 90 }, { b: 2.0, n: 79, d: 0.7, v: 92 },
    { b: 3.0, n: 76, d: 0.45, v: 88 }, { b: 3.5, n: 79, d: 0.45, v: 90 },
  ]);

  // Bar 28: Fm11 -> Gm7 -> Abmaj9 (Climbing chord pulse!)
  playGroove(27, 0, 2, 41, C.Fm11, 'drive', 84, 43);
  playGroove(27, 2, 2, 43, C.Gm11, 'drive', 86, 32);
  playMel(27, [
    { b: 0, n: 80, d: 0.7, v: 94 }, { b: 0.75, n: 79, d: 0.45, v: 88 },
    { b: 1.5, n: 77, d: 0.45, v: 86 }, { b: 2.0, n: 79, d: 0.7, v: 90 },
    { b: 3.0, n: 82, d: 0.7, v: 94 },
  ]);

  // Bars 29-30: Abmaj9 -> A13(#11) Tension Lift!
  playGroove(28, 0, 4, 32, C.Abmaj9, 'drive', 86, 33);
  playMel(28, [
    { b: 0, n: 84, d: 0.7, v: 96, harmony: 75 },
    { b: 0.75, n: 82, d: 0.45, v: 90 },
    { b: 1.5, n: 84, d: 0.45, v: 92 },
    { b: 2.25, n: 86, d: 0.7, v: 96, harmony: 77 },
    { b: 3.0, n: 84, d: 0.7, v: 92 },
  ]);

  playGroove(29, 0, 4, 33, C.A13s11, 'stab', 86, 34);
  playMel(29, [
    { b: 0, n: 85, d: 0.7, v: 96, harmony: 73 }, // C#6 / A5 (#11 tension!)
    { b: 1.0, n: 84, d: 0.45, v: 92 },
    { b: 1.75, n: 82, d: 0.45, v: 90 },
    { b: 2.5, n: 81, d: 0.7, v: 92 },
    { b: 3.25, n: 79, d: 0.45, v: 88 },
  ]);

  // Bars 31-32: Bb13sus4 Snare-Style Build + Dramatic Cascading Run into Chorus 1!
  playGroove(30, 0, 4, 34, C.Bb13sus4, 'stab', 88);
  playMel(30, [
    { b: 0, n: 82, d: 0.9, v: 98, harmony: 74 },
    { b: 1.0, n: 80, d: 0.45, v: 90 },
    { b: 1.75, n: 79, d: 0.45, v: 88 },
    { b: 2.5, n: 77, d: 0.45, v: 86 },
  ]);
  playRun16(30, 3.0, [75, 77, 79, 80], 0.25, 84, 3);

  // Bar 32: Build peak & breath!
  playGroove(31, 0, 2, 34, C.Bb13sus4, 'stab', 90);
  playRun16(31, 0.0, [82, 84, 86, 87, 89, 87, 86, 84, 82, 80, 79, 77], 0.25, 86, 1);
  b.addNote(2, 34, bt(31, 3.25, 0), 260, 88);
  b.addNote(0, 79, bt(31, 3.5, 0), 180, 92); // Pickup G5 -> Chorus!

  // =========================================================================
  // 4. CHORUS 1 / サビ1 (Bars 33-48): Euphoric Royal Road Jazz-Pop!
  // Progression: Abmaj9 -> Bb13 -> Gm11 -> C7alt | Fm11 -> Bb13sus4 -> Ebmaj9 -> Bbm11 Eb13 (x2)
  // =========================================================================
  const writeChorus16 = (startBar: number, transpose = 0) => {
    const chBars: {
      r1: number; c1: number[]; r2?: number; c2?: number[]; app: number;
      mel: MelStep[]; fill?: { b: number; notes: number[] };
    }[] = [
      // Bar 1: Abmaj9
      { r1: 32, c1: C.Abmaj9, app: 34, mel: [
        { b: 0, n: 84, d: 0.7, v: 100, harmony: 72, grace: 83 },
        { b: 0.75, n: 82, d: 0.45, v: 92 },
        { b: 1.25, n: 79, d: 0.45, v: 90 },
        { b: 1.75, n: 82, d: 0.7, v: 94, harmony: 74 },
        { b: 2.5, n: 84, d: 0.7, v: 96, harmony: 75 },
        { b: 3.25, n: 86, d: 0.7, v: 98, harmony: 77 },
      ] },
      // Bar 2: Bb13sus4 -> Bb13b9
      { r1: 34, c1: C.Bb13sus4, r2: 34, c2: C.Bb13b9, app: 43, mel: [
        { b: 0, n: 87, d: 0.9, v: 102, harmony: 75 },
        { b: 1.0, n: 86, d: 0.45, v: 94 },
        { b: 1.5, n: 82, d: 0.45, v: 92 },
        { b: 2.0, n: 84, d: 0.7, v: 96, harmony: 74 },
        { b: 3.0, n: 82, d: 0.45, v: 90 },
        { b: 3.5, n: 79, d: 0.45, v: 88 },
      ] },
      // Bar 3: Gm11 -> C7(#9,b13)
      { r1: 43, c1: C.Gm11, r2: 36, c2: C.C7alt, app: 41, mel: [
        { b: 0, n: 82, d: 0.7, v: 98, harmony: 70 },
        { b: 0.75, n: 84, d: 0.45, v: 94 },
        { b: 1.25, n: 86, d: 0.45, v: 96 },
        { b: 1.75, n: 84, d: 0.7, v: 94, harmony: 75 },
        { b: 2.5, n: 82, d: 0.45, v: 90 },
        { b: 3.0, n: 80, d: 0.45, v: 92 },
        { b: 3.5, n: 79, d: 0.45, v: 90 },
      ] },
      // Bar 4: Fm11 -> Bb13
      { r1: 41, c1: C.Fm11, r2: 34, c2: C.Bb13sus4, app: 39, mel: [
        { b: 0, n: 77, d: 0.7, v: 94, harmony: 68 },
        { b: 0.75, n: 79, d: 0.45, v: 90 },
        { b: 1.5, n: 80, d: 0.45, v: 92 },
        { b: 2.0, n: 79, d: 0.7, v: 94 },
      ], fill: { b: 2.75, notes: [77, 79, 80, 82, 84] } },
      // Bar 5: Ebmaj9
      { r1: 39, c1: C.Ebmaj9, app: 34, mel: [
        { b: 0, n: 87, d: 0.7, v: 102, harmony: 75 },
        { b: 0.75, n: 86, d: 0.45, v: 94 },
        { b: 1.25, n: 82, d: 0.45, v: 92 },
        { b: 1.75, n: 79, d: 0.7, v: 92, harmony: 70 },
        { b: 2.5, n: 82, d: 0.7, v: 94 },
        { b: 3.25, n: 84, d: 0.7, v: 96 },
      ] },
      // Bar 6: Bbm11 -> Eb13 (Secondary ii-V into Ab!)
      { r1: 34, c1: C.Bbm11, r2: 39, c2: C.Eb13, app: 32, mel: [
        { b: 0, n: 85, d: 0.7, v: 98, harmony: 73 }, // Db6
        { b: 0.75, n: 84, d: 0.45, v: 92 },
        { b: 1.25, n: 82, d: 0.45, v: 90 },
        { b: 1.75, n: 81, d: 0.7, v: 94, harmony: 72 }, // A5 (#11/b9 color!)
        { b: 2.5, n: 82, d: 0.45, v: 92 },
        { b: 3.0, n: 84, d: 0.45, v: 96 },
        { b: 3.5, n: 87, d: 0.45, v: 98 },
      ] },
      // Bar 7: Abmaj9 -> G7alt
      { r1: 32, c1: C.Abmaj9, r2: 31, c2: C.G7b13, app: 36, mel: [
        { b: 0, n: 86, d: 0.7, v: 100, harmony: 74 },
        { b: 0.75, n: 84, d: 0.45, v: 94 },
        { b: 1.25, n: 82, d: 0.45, v: 92 },
        { b: 1.75, n: 80, d: 0.7, v: 94, harmony: 71 },
        { b: 2.5, n: 79, d: 0.45, v: 90 },
        { b: 3.0, n: 80, d: 0.45, v: 92 },
        { b: 3.5, n: 82, d: 0.45, v: 94 },
      ] },
      // Bar 8: Cm11 -> F13 -> Bb13sus4 Turnaround
      { r1: 36, c1: C.Cm11, r2: 41, c2: C.F13, app: 32, mel: [
        { b: 0, n: 84, d: 0.7, v: 98, harmony: 72 },
        { b: 1.0, n: 82, d: 0.45, v: 92 },
        { b: 1.5, n: 81, d: 0.45, v: 92 },
      ], fill: { b: 2.25, notes: [79, 81, 82, 84, 86, 84, 82] } },
      // --- Second Half of Chorus (Bars 9-16: Climax Hook + Chromatic Tritone Finish) ---
      // Bar 9: Abmaj9
      { r1: 32, c1: C.Abmaj9, app: 34, mel: [
        { b: 0, n: 84, d: 0.7, v: 102, harmony: 72, grace: 83 },
        { b: 0.75, n: 82, d: 0.45, v: 94 },
        { b: 1.25, n: 79, d: 0.45, v: 92 },
        { b: 1.75, n: 82, d: 0.7, v: 96, harmony: 74 },
        { b: 2.5, n: 84, d: 0.7, v: 98, harmony: 75 },
        { b: 3.25, n: 87, d: 0.7, v: 102, harmony: 79 },
      ] },
      // Bar 10: Bb13sus4 -> Bb13b9
      { r1: 34, c1: C.Bb13sus4, r2: 34, c2: C.Bb13b9, app: 43, mel: [
        { b: 0, n: 89, d: 0.9, v: 106, harmony: 77 }, // High F6!
        { b: 1.0, n: 87, d: 0.45, v: 98 },
        { b: 1.5, n: 86, d: 0.45, v: 96 },
        { b: 2.0, n: 84, d: 0.7, v: 96, harmony: 74 },
        { b: 3.0, n: 82, d: 0.45, v: 92 },
        { b: 3.5, n: 80, d: 0.45, v: 90 },
      ] },
      // Bar 11: Gm7 -> Gb13(#11) -> Fm11 -> E13(#11) CHROMATIC TRITONE DESCENT!
      { r1: 43, c1: C.Gm11, r2: 42, c2: C.Gb13s11, app: 41, mel: [
        { b: 0, n: 82, d: 0.7, v: 98, harmony: 74 },
        { b: 1.0, n: 81, d: 0.45, v: 94 }, // A5
        { b: 1.5, n: 80, d: 0.45, v: 92 }, // Ab5
        { b: 2.0, n: 79, d: 0.7, v: 96, harmony: 72 },
        { b: 3.0, n: 78, d: 0.45, v: 92 }, // F#5
        { b: 3.5, n: 76, d: 0.45, v: 90 }, // E5
      ] },
      // Bar 12: Fm11 -> Bb13sus4 -> E13(#11)
      { r1: 41, c1: C.Fm11, r2: 40, c2: C.E13s11, app: 39, mel: [
        { b: 0, n: 77, d: 0.7, v: 94, harmony: 68 },
        { b: 0.75, n: 79, d: 0.45, v: 92 },
        { b: 1.5, n: 80, d: 0.45, v: 94 },
        { b: 2.0, n: 82, d: 0.45, v: 96 }, // A#5 (#11 over E!)
        { b: 2.5, n: 80, d: 0.45, v: 94 }, // G#5
      ], fill: { b: 3.0, notes: [78, 80, 82, 83] } },
      // Bar 13: Ebmaj9 Soaring Resolution
      { r1: 39, c1: C.Ebmaj9, app: 34, mel: [
        { b: 0, n: 87, d: 0.9, v: 104, harmony: 75 },
        { b: 1.0, n: 86, d: 0.45, v: 96 },
        { b: 1.5, n: 82, d: 0.45, v: 92 },
        { b: 2.0, n: 79, d: 0.7, v: 92, harmony: 70 },
        { b: 3.0, n: 82, d: 0.7, v: 94 },
      ] },
      // Bar 14: Abmaj9 -> Db9(#11) Backdoor Cadence
      { r1: 32, c1: C.Abmaj9, r2: 37, c2: C.Gb13s11, app: 36, mel: [
        { b: 0, n: 84, d: 0.7, v: 98, harmony: 72 },
        { b: 1.0, n: 82, d: 0.45, v: 92 },
        { b: 1.5, n: 79, d: 0.45, v: 90 },
        { b: 2.0, n: 77, d: 0.7, v: 92 },
        { b: 3.0, n: 75, d: 0.7, v: 88 },
      ] },
      // Bar 15: Fm11 -> Bb13sus4
      { r1: 41, c1: C.Fm11, r2: 34, c2: C.Bb13sus4, app: 39, mel: [
        { b: 0, n: 75, d: 0.45, v: 90 },
        { b: 0.5, n: 77, d: 0.45, v: 92 },
        { b: 1.0, n: 79, d: 0.7, v: 94 },
        { b: 2.0, n: 77, d: 0.45, v: 90 },
      ], fill: { b: 2.5, notes: [75, 77, 79, 80, 82, 84] } },
      // Bar 16: Ebmaj9 -> G7alt Turnaround
      { r1: 39, c1: C.Ebmaj9, r2: 31, c2: C.G7b13, app: 36, mel: [
        { b: 0, n: 87, d: 0.9, v: 102, harmony: 75 },
        { b: 1.25, n: 82, d: 0.45, v: 92 },
        { b: 1.75, n: 79, d: 0.45, v: 90 },
      ], fill: { b: 2.5, notes: [74, 75, 77, 79, 80, 83] } },
    ];

    chBars.forEach((cb, idx) => {
      const bIdx = startBar + idx;
      if (cb.r2 !== undefined && cb.c2 !== undefined) {
        playGroove(bIdx, 0, 2, cb.r1, cb.c1, 'drive', 84, cb.r2, transpose);
        playGroove(bIdx, 2, 2, cb.r2, cb.c2, 'drive', 84, cb.app, transpose);
      } else {
        playGroove(bIdx, 0, 4, cb.r1, cb.c1, 'drive', 86, cb.app, transpose);
      }
      playMel(bIdx, cb.mel, transpose);
      if (cb.fill) {
        playRun16(bIdx, cb.fill.b, cb.fill.notes, 0.25, 84, 2, transpose);
      }
    });
  };

  writeChorus16(32, 0);

  // =========================================================================
  // 5. VIRTUOSIC JAZZ-FUSION PIANO SOLO (Bars 49-64, 16 Bars)
  // Fast bebop/pentatonic 16th-note improvisation, blues turns & locked-hands stabs!
  // =========================================================================
  const soloChords: { r1: number; c1: number[]; r2: number; c2: number[]; app: number }[] = [
    { r1: 36, c1: C.Cm11, r2: 41, c2: C.F13, app: 34 },
    { r1: 34, c1: C.Bbmaj9, r2: 39, c2: C.Ebmaj9s11, app: 33 },
    { r1: 33, c1: C.Am7b5, r2: 38, c2: C.D13b9, app: 43 },
    { r1: 43, c1: C.Gm11, r2: 36, c2: C.C7alt, app: 41 },
    { r1: 41, c1: C.Fm11, r2: 34, c2: C.Bb13sus4, app: 39 },
    { r1: 39, c1: C.Ebmaj9, r2: 36, c2: C.C7alt, app: 41 },
    { r1: 41, c1: C.Fm11, r2: 34, c2: C.Bb13b9, app: 43 },
    { r1: 43, c1: C.Gm11, r2: 36, c2: C.C7alt, app: 36 },
  ];

  // Hand-crafted 16-bar virtuosic jazz-fusion solo lines (high note density & authentic phrasing!)
  const soloRuns: number[][] = [
    // Bar 49: Cm11 -> F13 bebop Dorian sweep
    [79, 82, 84, 86, 87, 86, 84, 82, 81, 79, 77, 75, 74, 75, 77, 79],
    // Bar 50: Bbmaj9 -> Ebmaj9#11 sparkling pentatonic + #11 Lydian sparkle
    [82, 84, 86, 89, 86, 84, 82, 79, 81, 79, 77, 75, 74, 75, 77, 79],
    // Bar 51: Am7b5 -> D7b9 harmonic minor enclosure
    [79, 77, 75, 74, 72, 74, 75, 78, 81, 84, 82, 81, 78, 75, 74, 72],
    // Bar 52: Gm11 -> C7alt syncopated blues/altered burst
    [74, 75, 77, 79, 82, 79, 77, 75, 76, 79, 82, 84, 87, 86, 84, 80],
    // Bar 53: Fm11 -> Bb13sus4 cascading 16th arpeggios
    [77, 79, 80, 82, 84, 82, 80, 79, 77, 75, 74, 75, 77, 79, 82, 84],
    // Bar 54: Ebmaj9 -> C7alt soaring octave peak + altered drop
    [87, 86, 84, 82, 79, 77, 75, 74, 76, 79, 82, 85, 84, 82, 80, 76],
    // Bar 55: Fm11 -> Bb13b9 rapid bebop chromatic scale run
    [77, 80, 84, 82, 80, 79, 77, 75, 74, 77, 80, 83, 86, 84, 82, 79],
    // Bar 56: Gm11 -> C7alt rhythmic turnaround riff
    [79, 82, 84, 86, 82, 79, 77, 79, 82, 84, 87, 86, 84, 82, 80, 79],
    // Bars 57-64: Second Chorus of Solo (Even Higher Climax + Syncopated Double-Stops!)
    [84, 86, 87, 89, 91, 89, 87, 86, 84, 82, 81, 79, 81, 84, 87, 89],
    [91, 89, 86, 84, 82, 84, 86, 89, 87, 86, 84, 82, 81, 82, 84, 86],
    [87, 84, 82, 81, 79, 78, 81, 84, 87, 86, 84, 82, 81, 78, 75, 74],
    [75, 77, 79, 82, 84, 86, 87, 89, 91, 89, 87, 85, 84, 82, 80, 79],
    [77, 80, 84, 87, 89, 87, 84, 82, 80, 79, 77, 79, 82, 84, 87, 89],
    [91, 89, 87, 86, 84, 82, 79, 77, 76, 79, 82, 85, 87, 85, 84, 80],
    [79, 80, 84, 87, 89, 87, 86, 84, 83, 86, 89, 87, 86, 84, 82, 79],
    // Bar 64: Winding smoothly down into quiet Breakdown (落ちサビ)!
    [84, 82, 79, 77, 75, 74, 72, 74, 75, 77, 79, 80, 79, 77, 75, 74],
  ];

  for (let i = 0; i < 16; i++) {
    const bIdx = 48 + i;
    const ch = soloChords[i % 8];
    playGroove(bIdx, 0, 2, ch.r1, ch.c1, 'solo', 84 + (i >= 8 ? 4 : 0), ch.r2);
    playGroove(bIdx, 2, 2, ch.r2, ch.c2, 'solo', 84 + (i >= 8 ? 4 : 0), ch.app);
    const run = soloRuns[i];
    // Varied solo dynamics & crisp articulation (with deliberate breathing gap on bar 64 end!)
    const noteCount = i === 15 ? 12 : 16;
    for (let k = 0; k < noteCount; k++) {
      const beatPos = k * 0.25;
      const velShape = 86 + (i >= 8 ? 6 : 0) + (k % 4 === 0 ? 8 : k % 2 === 1 ? -4 : 2);
      const dur = i === 15 && k === noteCount - 1 ? 260 : 128;
      b.addNote(0, run[k], bt(bIdx, beatPos, 0), dur, velShape);
    }
  }

  // =========================================================================
  // 6. BREAKDOWN / 落ちサビ (Bars 65-72, 8 Bars): Intimate Emotion -> Half-Step Modulation Build!
  // =========================================================================
  playGroove(64, 0, 4, 32, C.Abmaj9, 'lush', 66);
  playMel(64, [
    { b: 0, n: 84, d: 1.4, v: 78, grace: 83 },
    { b: 1.5, n: 82, d: 0.9, v: 72 },
    { b: 2.5, n: 79, d: 0.9, v: 70 },
    { b: 3.5, n: 75, d: 0.45, v: 68 },
  ]);

  playGroove(65, 0, 4, 34, C.Bb13sus4, 'lush', 66);
  playMel(65, [
    { b: 0, n: 77, d: 1.4, v: 76 },
    { b: 1.5, n: 79, d: 0.9, v: 74 },
    { b: 2.5, n: 82, d: 1.3, v: 78 },
  ]);

  playGroove(66, 0, 2, 43, C.Gm11, 'lush', 68);
  playGroove(66, 2, 2, 36, C.C7alt, 'lush', 68);
  playMel(66, [
    { b: 0, n: 82, d: 0.9, v: 80 },
    { b: 1.0, n: 84, d: 0.9, v: 82 },
    { b: 2.0, n: 80, d: 0.9, v: 78 },
    { b: 3.0, n: 79, d: 0.9, v: 76 },
  ]);

  playGroove(67, 0, 2, 41, C.Fm11, 'lush', 68);
  playGroove(67, 2, 2, 34, C.Bb13sus4, 'lush', 68);
  playMel(67, [
    { b: 0, n: 77, d: 0.9, v: 78 },
    { b: 1.0, n: 75, d: 0.9, v: 74 },
    { b: 2.0, n: 79, d: 1.4, v: 80 },
  ]);

  // Bars 69-72: Emotional Swell & Half-Step Key Lift (Bb13sus4 -> B13sus4! +1 Semitone!)
  playGroove(68, 0, 4, 39, C.Ebmaj9, 'lush', 72);
  playMel(68, [
    { b: 0, n: 87, d: 1.4, v: 84 },
    { b: 1.5, n: 86, d: 0.9, v: 78 },
    { b: 2.5, n: 82, d: 1.2, v: 80 },
  ]);

  playGroove(69, 0, 4, 32, C.Abmaj9, 'drive', 78, 34);
  playMel(69, [
    { b: 0, n: 84, d: 0.9, v: 88 },
    { b: 1.0, n: 82, d: 0.45, v: 84 },
    { b: 1.5, n: 84, d: 0.45, v: 86 },
    { b: 2.0, n: 86, d: 0.9, v: 90 },
    { b: 3.0, n: 87, d: 0.9, v: 92 },
  ]);

  // Bar 71: Bb13sus4 rising drive
  playGroove(70, 0, 4, 34, C.Bb13sus4, 'stab', 86);
  playMel(70, [
    { b: 0, n: 86, d: 0.9, v: 94, harmony: 74 },
    { b: 1.0, n: 84, d: 0.45, v: 88 },
    { b: 1.5, n: 82, d: 0.45, v: 88 },
    { b: 2.0, n: 84, d: 0.9, v: 92 },
    { b: 3.0, n: 86, d: 0.9, v: 96 },
  ]);

  // Bar 72: MODULATION TRIGGER -> B13sus4 (+1 transpose!) with ecstatic rising 16th sweep into E Major!!
  playGroove(71, 0, 4, 34, C.Bb13sus4, 'stab', 92, undefined, 1);
  playRun16(71, 0.0, [75, 77, 79, 82, 84, 86, 87, 89, 87, 86, 84, 82, 84, 86, 87, 89], 0.25, 84, 2, 1);

  // =========================================================================
  // 7. MODULATED FINAL CHORUS / 転調ラスサビ in E MAJOR (Bars 73-92, 20 Bars)
  // =========================================================================
  writeChorus16(72, 1); // Bars 73-88 (+1 semitone -> Key of E Major!)

  // Bars 89-92 (4-Bar Euphoric Chorus Tag Extension in E Major!)
  // Amaj9 -> B13sus4 -> G#m11 -> C#7alt -> F#m11 -> B13sus4 -> Emaj9
  playGroove(88, 0, 2, 32, C.Abmaj9, 'drive', 90, 34, 1);
  playGroove(88, 2, 2, 34, C.Bb13sus4, 'drive', 92, 43, 1);
  playMel(88, [
    { b: 0, n: 84, d: 0.7, v: 106, harmony: 72 },
    { b: 0.75, n: 86, d: 0.45, v: 98 },
    { b: 1.5, n: 87, d: 0.45, v: 102 },
    { b: 2.0, n: 89, d: 0.9, v: 108, harmony: 77 },
    { b: 3.0, n: 87, d: 0.7, v: 100 },
  ], 1);

  playGroove(89, 0, 2, 43, C.Gm11, 'drive', 90, 36, 1);
  playGroove(89, 2, 2, 36, C.C7alt, 'drive', 90, 41, 1);
  playMel(89, [
    { b: 0, n: 86, d: 0.7, v: 104, harmony: 74 },
    { b: 0.75, n: 84, d: 0.45, v: 96 },
    { b: 1.5, n: 82, d: 0.45, v: 94 },
    { b: 2.0, n: 80, d: 0.7, v: 98, harmony: 72 },
    { b: 3.0, n: 82, d: 0.7, v: 100 },
  ], 1);

  playGroove(90, 0, 2, 41, C.Fm11, 'drive', 90, 34, 1);
  playGroove(90, 2, 2, 34, C.Bb13sus4, 'drive', 92, 39, 1);
  playMel(90, [
    { b: 0, n: 84, d: 0.7, v: 102, harmony: 72 },
    { b: 0.75, n: 82, d: 0.45, v: 96 },
    { b: 1.5, n: 80, d: 0.45, v: 94 },
    { b: 2.0, n: 82, d: 0.45, v: 98 },
  ], 1);
  playRun16(90, 2.5, [79, 80, 82, 84, 86, 87], 0.25, 90, 2, 1);

  playGroove(91, 0, 2, 39, C.Ebmaj9, 'drive', 92, 34, 1);
  playGroove(91, 2, 2, 34, C.Bb13b9, 'drive', 88, 39, 1);
  playMel(91, [
    { b: 0, n: 87, d: 1.2, v: 108, harmony: 75 },
    { b: 1.5, n: 86, d: 0.45, v: 96 },
    { b: 2.0, n: 84, d: 0.45, v: 94 },
    { b: 2.5, n: 82, d: 0.45, v: 92 },
  ], 1);
  playRun16(91, 3.0, [79, 80, 82, 84], 0.25, 88, 2, 1);

  // =========================================================================
  // 8. GRAND OUTRO (Bars 93-100, 8 Bars): Intro Reprise in E Major & Concert Coda
  // =========================================================================
  playGroove(92, 0, 2, 39, C.Ebmaj9, 'citypop', 88, 38, 1);
  playGroove(92, 2, 2, 38, C.D7alt, 'citypop', 88, 43, 1);
  playMel(92, [
    { b: 0, n: 79, d: 0.45, v: 98, harmony: 72, grace: 78 },
    { b: 0.5, n: 82, d: 0.45, v: 94, harmony: 74 },
    { b: 1.0, n: 86, d: 0.45, v: 100, harmony: 79 },
    { b: 1.5, n: 84, d: 0.45, v: 96 },
    { b: 2.0, n: 82, d: 0.45, v: 94 },
    { b: 2.5, n: 81, d: 0.45, v: 92 },
    { b: 3.0, n: 79, d: 0.45, v: 90 },
    { b: 3.5, n: 77, d: 0.45, v: 88 },
  ], 1);

  playGroove(93, 0, 2, 43, C.Gm11, 'citypop', 86, 36, 1);
  playGroove(93, 2, 2, 36, C.C7alt, 'citypop', 86, 41, 1);
  playMel(93, [
    { b: 0, n: 79, d: 0.7, v: 96, harmony: 70 },
    { b: 0.75, n: 77, d: 0.45, v: 88 },
    { b: 1.25, n: 75, d: 0.45, v: 90 },
    { b: 1.75, n: 74, d: 0.45, v: 86 },
    { b: 2.25, n: 75, d: 0.45, v: 90 },
    { b: 2.75, n: 76, d: 0.45, v: 92 },
    { b: 3.25, n: 79, d: 0.35, v: 94 },
    { b: 3.62, n: 80, d: 0.35, v: 94 },
  ], 1);

  playGroove(94, 0, 2, 41, C.Fm11, 'citypop', 84, 34, 1);
  playGroove(94, 2, 2, 34, C.Bb13sus4, 'citypop', 84, 39, 1);
  playMel(94, [
    { b: 0, n: 77, d: 0.45, v: 92 },
    { b: 0.5, n: 75, d: 0.45, v: 86 },
    { b: 1.0, n: 79, d: 0.7, v: 94 },
    { b: 1.75, n: 77, d: 0.45, v: 88 },
    { b: 2.25, n: 75, d: 0.45, v: 90 },
  ], 1);
  playRun16(94, 2.75, [79, 80, 82, 84, 86], 0.25, 84, 3, 1);

  // Bar 96: Ebmaj9 (+1 = Emaj9) -> A13(#11) (+1 = Bb13#11)
  playGroove(95, 0, 2, 39, C.Ebmaj9, 'citypop', 86, 33, 1);
  playGroove(95, 2, 2, 33, C.A13s11, 'citypop', 82, 43, 1);
  playMel(95, [
    { b: 0, n: 87, d: 0.9, v: 100, harmony: 75 },
    { b: 1.0, n: 86, d: 0.45, v: 92 },
    { b: 1.5, n: 82, d: 0.45, v: 88 },
    { b: 2.0, n: 81, d: 0.7, v: 90 },
    { b: 3.0, n: 79, d: 0.7, v: 86 },
  ], 1);

  // Bar 97: Chromatic Tritone Grand Turnaround in E: G#m7 -> G13#11 -> F#m11 -> F13#11 (all +1!)
  playGroove(96, 0, 1, 43, C.Gm11, 'walk', 80, 42, 1);
  playGroove(96, 1, 1, 42, C.Gb13s11, 'walk', 80, 41, 1);
  playGroove(96, 2, 1, 41, C.Fm11, 'walk', 78, 40, 1);
  playGroove(96, 3, 1, 40, C.E13s11, 'walk', 78, 39, 1);
  playMel(96, [
    { b: 0, n: 82, d: 0.85, v: 92 },
    { b: 1.0, n: 81, d: 0.85, v: 90 },
    { b: 2.0, n: 80, d: 0.85, v: 88 },
    { b: 3.0, n: 79, d: 0.85, v: 86 },
  ], 1);

  // Bar 98-100: Allargando Crystalline Lydian Arpeggio Sweep & Emaj9#11 Bell Resolution!
  playGroove(97, 0, 4, 32, C.Abmaj9, 'lush', 76, undefined, 1); // Amaj9
  playRun16(97, 0.0, [72, 74, 77, 79, 82, 84, 86, 87], 0.25, 76, 2, 1);
  playMel(97, [
    { b: 2.25, n: 86, d: 0.7, v: 90 },
    { b: 3.0, n: 84, d: 0.8, v: 86 },
  ], 1);

  // Bar 99: F#m11 -> B13sus4 -> F13#11 slow grand cadence
  playGroove(98, 0, 2, 41, C.Fm11, 'lush', 74, undefined, 1);
  playGroove(98, 2, 2, 34, C.Bb13sus4, 'lush', 72, undefined, 1);
  playMel(98, [
    { b: 0, n: 82, d: 0.9, v: 86 },
    { b: 1.0, n: 80, d: 0.9, v: 82 },
    { b: 2.0, n: 79, d: 0.9, v: 80 },
    { b: 3.0, n: 77, d: 0.9, v: 76 },
  ], 1);

  // Bar 100: Final Resonant Emaj9(#11) Grand Concert Chord!
  b.rePedal(bt(99, 0, 0), 2, 30, 12);
  b.addNote(2, 28, bt(99, 0, 0), barLen - 40, 74); // E1 deep fundamental
  b.addNote(2, 40, bt(99, 0.04, 0), barLen - 50, 70); // E2
  b.addRolledChord(1, [59, 64, 66, 68, 71, 75], bt(99, 0.14, 0), barLen - 80, 52, 44, 10);
  b.addNote(0, 80, bt(99, 0.9, 0), barLen - 120, 80); // G#5
  b.addNote(0, 88, bt(99, 1.5, 0), barLen - 160, 74); // E6 crystalline shimmer
  b.pedalUp(100 * barLen - 20, 2);

  const trackNames = new Map<number, string>([
    [0, 'Right Hand (Lead Hook & Runs)'],
    [1, 'Inner Groove (Jazz-Pop Comping)'],
    [2, 'Left Hand (Octave Bass & Pedal)'],
  ]);

  return buildParsedMidi({
    fileName: 'Midnight_Tokyo_Drive_JazzPop.mid',
    format: 1,
    ticksPerBeat: TICKS_PER_BEAT,
    smpteTicksPerSec: null,
    rawEvents: b.events,
    trackNames,
    totalTracks: 3,
    maxTrackTick: 100 * barLen,
  });
}

/**
 * Piece 2 (prelude): "Nocturne in D Minor" — Romantic / Impressionist Concert Prelude (16 Bars)
 * Music Theory & Pianistic Craft:
 * - Multi-textured accompaniment: lyrical 8ths -> triplet swell waves -> wide 16th-note climax sweep -> cello tenor counterpoint
 * - Chromatic lament bass descent (D -> C# -> C -> B -> Bb)
 * - Neapolitan Sixth (Ebmaj7#11/G), German Augmented Sixth (Bb-D-F-G# -> A7), and shimmering cadenza cascade
 * - Radiant D Major Picardy Third allargando coda
 */
function composeConcertPrelude(buildParsedMidi: BuildParsedMidiFn): ParsedPianoMidi {
  const b = new ScoreBuilder();
  const barLen = TICKS_PER_BEAT * 4;
  const bt = (barZeroBased: number, beat: number): number =>
    barZeroBased * barLen + Math.round(beat * TICKS_PER_BEAT);

  b.setTimeSignature(0, 4, 4);

  // Expressive Romantic Rubato Tempo Curve
  b.setTempo(0, 76);
  b.addTempoRamp(bt(0, 0), bt(1, 2), 76, 85, 4);
  b.addTempoRamp(bt(2, 0), bt(3, 3.6), 85, 74, 4); // Gentle phrase breath at half-cadence
  b.addTempoRamp(bt(4, 0), bt(6, 2), 80, 91, 5);
  b.addTempoRamp(bt(7, 1.5), bt(8, 0), 91, 87, 3);
  b.addTempoRamp(bt(8, 0), bt(10, 2), 87, 96, 4); // Emotional climax drive
  b.addTempoRamp(bt(11, 1), bt(11, 3.85), 94, 70, 5); // Calando cadenza pause on A7
  b.addTempoRamp(bt(12, 0), bt(13, 3.2), 79, 71, 4);
  b.addTempoRamp(bt(14, 0), bt(15, 3.5), 71, 46, 6); // Picardy Third allargando

  const addInnerFlow = (
    bar: number,
    pattern: number[],
    baseVel: number,
    pedalBeatSplits = [0],
    subdivisionsPerBar = pattern.length
  ) => {
    const step = barLen / subdivisionsPerBar;
    pedalBeatSplits.forEach((splitBeat) => {
      const t = bt(bar, splitBeat);
      if (t === 0) b.pedalDown(8, 2, 127);
      else b.rePedal(t, 2, 24, 12);
    });
    pattern.forEach((n, idx) => {
      const start = bar * barLen + Math.round(idx * step);
      const midPoint = Math.floor(subdivisionsPerBar / 2);
      const contour = idx === 0 || idx === midPoint ? 5 : idx === subdivisionsPerBar - 1 ? -5 : 0;
      const legatoFactor = idx === midPoint - 1 || idx === subdivisionsPerBar - 1 ? 0.95 : 1.38;
      b.addNote(1, n, start + (idx === 0 ? 12 : 0), Math.round(step * legatoFactor), baseVel + contour);
    });
  };

  // Bar 1: Dm9 Opening Nocturne Motif
  b.addNote(2, 38, bt(0, 0), barLen - 40, 72); // D2
  addInnerFlow(0, [50, 57, 64, 65, 69, 65, 64, 57], 55);
  b.addNote(0, 81, bt(0, 0.02), 860, 82); // A5 cantabile
  b.addNote(0, 77, bt(0, 2.0), 440, 78); // F5
  b.addNote(0, 76, bt(0, 3.0), 440, 74); // E5

  // Bar 2: Gm9/D -> A7/C# (Chromatic bass D -> C# + Chopin turn at beat 1.67)
  b.addNote(2, 38, bt(1, 0), TICKS_PER_BEAT * 2 - 30, 72); // D2
  b.addNote(2, 37, bt(1, 2), TICKS_PER_BEAT * 2 - 30, 72); // C#2
  addInnerFlow(1, [55, 58, 62, 65, 55, 61, 64, 69], 57, [0, 2]);
  b.addNote(0, 79, bt(1, 0.02), 440, 80); // G5
  b.addNote(0, 82, bt(1, 1.0), 340, 86); // Bb5 sigh
  b.addNote(0, 84, bt(1, 1.66), 140, 78); // C6 delicate grace turn
  b.addNote(0, 81, bt(1, 2.0), 820, 82); // A5

  // Bar 3: Dm7/C -> G9/B (Lament bass C -> B)
  b.addNote(2, 36, bt(2, 0), TICKS_PER_BEAT * 2 - 30, 72); // C2
  b.addNote(2, 35, bt(2, 2), TICKS_PER_BEAT * 2 - 30, 70); // B1
  addInnerFlow(2, [53, 57, 60, 64, 53, 59, 62, 67], 56, [0, 2]);
  b.addNote(0, 81, bt(2, 0.02), 430, 82); // A5
  b.addNote(0, 79, bt(2, 1.0), 440, 78); // G5
  b.addNote(0, 77, bt(2, 2.0), 430, 76); // F5
  b.addNote(0, 76, bt(2, 3.0), 420, 72); // E5

  // Bar 4: Bbmaj7 -> E7(b9)/G# -> A7 Half-Cadence with clean pedal split & cello tenor echo
  b.addNote(2, 34, bt(3, 0), TICKS_PER_BEAT * 1.5 - 20, 72); // Bb1
  b.addNote(2, 44, bt(3, 1.5), TICKS_PER_BEAT * 0.5 - 10, 68); // G#2
  b.addNote(2, 33, bt(3, 2), TICKS_PER_BEAT * 2 - 30, 74); // A1
  b.rePedal(bt(3, 0), 2, 24, 12);
  b.addNote(1, 53, bt(3, 0.02), 230, 56);
  b.addNote(1, 58, bt(3, 0.5), 230, 54);
  b.addNote(1, 62, bt(3, 1.0), 210, 56);
  b.rePedal(bt(3, 1.5), 2, 22, 10);
  b.addNote(1, 59, bt(3, 1.52), 210, 58); // B3 clean G#dim7 inflection
  b.rePedal(bt(3, 2), 2, 24, 12);
  b.addNote(1, 55, bt(3, 2.02), 240, 56); // Cello tenor answer G3 -> A3 -> C#4 -> E4
  b.addNote(1, 57, bt(3, 2.5), 240, 58);
  b.addNote(1, 61, bt(3, 3.0), 240, 58);
  b.addNote(1, 64, bt(3, 3.5), 220, 54);

  b.addNote(0, 74, bt(3, 0.02), 660, 78); // D5
  b.addNote(0, 77, bt(3, 1.5), 230, 76); // F5
  b.addNote(0, 76, bt(3, 2.0), 660, 80); // E5
  b.addNote(0, 73, bt(3, 3.5), 220, 70); // C#5

  // Bar 5: Dm9 -> C9/E (Lift into flowing TRIPLET waves — 12 notes/bar!)
  b.addNote(2, 38, bt(4, 0), TICKS_PER_BEAT * 2 - 30, 74); // D2
  b.addNote(2, 40, bt(4, 2), TICKS_PER_BEAT * 2 - 30, 72); // E2
  addInnerFlow(
    4,
    [50, 57, 64, 65, 69, 64, 55, 60, 62, 67, 70, 67],
    58,
    [0, 2],
    12
  );
  b.addNote(0, 74, bt(4, 0.02), 450, 83); // D5
  b.addNote(0, 77, bt(4, 1.0), 450, 85); // F5
  b.addNote(0, 79, bt(4, 2.0), 660, 87); // G5
  b.addNote(0, 82, bt(4, 3.5), 230, 81); // Bb5

  // Bar 6: Fmaj9 -> E7(b9,b13) Triplet Surge + Expressive Appoggiatura
  b.addNote(2, 41, bt(5, 0), TICKS_PER_BEAT * 2 - 30, 74); // F2
  b.addNote(2, 40, bt(5, 2), TICKS_PER_BEAT * 2 - 30, 72); // E2
  addInnerFlow(
    5,
    [53, 57, 60, 64, 69, 64, 56, 59, 62, 68, 71, 68],
    60,
    [0, 2],
    12
  );
  b.addNote(0, 81, bt(5, 0.02), 620, 89); // A5
  b.addNote(0, 79, bt(5, 1.5), 220, 80); // G5 passing sigh
  b.addNote(0, 80, bt(5, 2.0), 440, 85); // G#5
  b.addNote(0, 76, bt(5, 3.0), 430, 80); // E5

  // Bar 7: Am9 -> D7(alt) Secondary Dominant (Fixed B3-C4 blur -> wide open Am9!)
  b.addNote(2, 33, bt(6, 0), TICKS_PER_BEAT * 2 - 30, 74); // A1
  b.addNote(2, 38, bt(6, 2), TICKS_PER_BEAT * 2 - 30, 74); // D2
  addInnerFlow(
    6,
    [52, 57, 60, 64, 71, 64, 54, 60, 63, 66, 69, 66],
    62,
    [0, 2],
    12
  );
  b.addNote(0, 83, bt(6, 0.02), 450, 89); // B5
  b.addNote(0, 84, bt(6, 1.0), 450, 91); // C6
  b.addNote(0, 81, bt(6, 2.0), 450, 87); // A5
  b.addNote(0, 78, bt(6, 3.0), 440, 83); // F#5

  // Bar 8: Gm9 -> C9 -> A7(#5)/C# [Surge into Climax]
  b.addNote(2, 43, bt(7, 0), TICKS_PER_BEAT * 2 - 30, 74); // G2
  b.addNote(2, 36, bt(7, 2), TICKS_PER_BEAT - 20, 74); // C2
  b.addNote(2, 37, bt(7, 3), TICKS_PER_BEAT - 20, 76); // C#2
  addInnerFlow(
    7,
    [53, 58, 62, 65, 69, 65, 52, 58, 62, 55, 61, 69],
    62,
    [0, 2, 3],
    12
  );
  b.addNote(0, 79, bt(7, 0.02), 440, 88); // G5
  b.addNote(0, 82, bt(7, 1.0), 450, 92); // Bb5
  b.addNote(0, 81, bt(7, 2.0), 430, 88); // A5
  b.addNote(0, 85, bt(7, 3.0), 450, 93); // C#6!

  // Bar 9: Bbmaj9#11 Rachmaninoff Climax (Sweeping 16-note/bar arpeggio waves!)
  b.addNote(2, 34, bt(8, 0), barLen - 40, 82); // Bb1
  b.addNote(2, 46, bt(8, 0.04), barLen - 50, 76); // Bb2
  addInnerFlow(
    8,
    [53, 57, 60, 64, 65, 69, 72, 69, 65, 64, 60, 57, 60, 64, 65, 60],
    66,
    [0],
    16
  );
  b.addNote(0, 86, bt(8, 0.02), 840, 100); // D6 Climax!
  b.addNote(0, 74, bt(8, 0.04), 800, 76); // Octave warmth
  b.addNote(0, 84, bt(8, 2.0), 450, 92); // C6
  b.addNote(0, 81, bt(8, 3.0), 450, 88); // A5

  // Bar 10: Neapolitan Sixth (Ebmaj7#11 / G) Sweeping 16-note Wave!
  b.addNote(2, 31, bt(9, 0), barLen - 40, 78); // G1
  b.addNote(2, 43, bt(9, 0.04), barLen - 50, 74); // G2
  addInnerFlow(
    9,
    [51, 55, 58, 62, 63, 67, 70, 67, 63, 62, 58, 55, 58, 62, 63, 58],
    64,
    [0],
    16
  );
  b.addNote(0, 82, bt(9, 0.02), 860, 94); // Bb5
  b.addNote(0, 79, bt(9, 2.0), 440, 88); // G5
  b.addNote(0, 75, bt(9, 3.0), 440, 84); // Eb5

  // Bar 11: Gm7 -> Gm6 -> A7(b9)/G Dominant Pedal Tension
  b.addNote(2, 43, bt(10, 0), barLen - 40, 74); // Pedal G2
  addInnerFlow(10, [53, 58, 62, 65, 69, 65, 52, 58, 61, 67, 70, 67], 60, [0, 2], 12);
  b.addNote(0, 74, bt(10, 0.02), 820, 86); // D5
  b.addNote(0, 76, bt(10, 2.0), 450, 86); // E5
  b.addNote(0, 79, bt(10, 3.0), 450, 88); // G5

  // Bar 12: Dm/F -> German Augmented 6th (Bb-D-F-G#) -> A7sus4 -> A7 Cadenza Cascade!
  b.addNote(2, 41, bt(11, 0), TICKS_PER_BEAT - 20, 74); // F2
  b.addNote(2, 34, bt(11, 1), TICKS_PER_BEAT - 20, 76); // Bb1 (German +6!)
  b.addNote(2, 33, bt(11, 2), TICKS_PER_BEAT * 2 - 30, 78); // A1
  b.rePedal(bt(11, 0), 2, 24, 12);
  b.addRolledChord(1, [53, 57, 62], bt(11, 0.05), 420, 62, 12, 0);
  b.rePedal(bt(11, 1), 2, 24, 12);
  b.addRolledChord(1, [53, 56, 62], bt(11, 1.05), 420, 66, 12, 0); // German +6!
  b.rePedal(bt(11, 2), 2, 24, 12);
  b.addRolledChord(1, [52, 57, 62], bt(11, 2.05), 420, 64, 12, 0); // A7sus4
  b.addRolledChord(1, [52, 55, 61], bt(11, 3.02), 420, 56, 12, 0); // A7

  b.addNote(0, 81, bt(11, 0.02), 440, 88); // A5
  b.addNote(0, 80, bt(11, 1.02), 440, 92); // G#5
  b.addNote(0, 81, bt(11, 2.02), 440, 90); // A5 resolved outward!
  // Expressive Chopin-style descending cadenza sigh (G5 -> F5 -> E5 -> D5 -> C#5)
  b.addNote(0, 79, bt(11, 2.95), 110, 78);
  b.addNote(0, 77, bt(11, 3.18), 110, 74);
  b.addNote(0, 76, bt(11, 3.4), 110, 70);
  b.addNote(0, 74, bt(11, 3.62), 110, 66);
  b.addNote(0, 73, bt(11, 3.82), 130, 62);

  // Bar 13: Dm9 -> Bbmaj9 Intimate Return with Tenor Countermelody Dialogue
  b.addNote(2, 38, bt(12, 0), TICKS_PER_BEAT * 2 - 30, 66); // D2
  b.addNote(2, 34, bt(12, 2), TICKS_PER_BEAT * 2 - 30, 65); // Bb1
  addInnerFlow(12, [53, 57, 64, 65, 53, 57, 60, 62], 51, [0, 2]);
  b.addNote(0, 77, bt(12, 0.02), 640, 80); // F5
  b.addNote(0, 76, bt(12, 1.5), 230, 72); // E5
  b.addNote(0, 74, bt(12, 2.0), 820, 76); // D5

  // Bar 14: Gm11 -> A7(b9,b13) Dark Altered Dominant before Picardy Third!
  b.addNote(2, 43, bt(13, 0), TICKS_PER_BEAT * 2 - 30, 64); // G2
  b.addNote(2, 33, bt(13, 2), TICKS_PER_BEAT * 2 - 30, 64); // A1
  addInnerFlow(13, [53, 58, 60, 62, 55, 58, 61, 65], 49, [0, 2]); // True A7(b9,b13): G3-Bb3-C#4-F4!
  b.addNote(0, 79, bt(13, 0.02), 440, 76); // G5
  b.addNote(0, 77, bt(13, 1.0), 440, 72); // F5
  b.addNote(0, 76, bt(13, 2.0), 640, 74); // E5
  b.addNote(0, 73, bt(13, 3.5), 240, 68); // C#5

  // Bar 15-16: Radiant Dmaj9 Picardy Third Finale (Allargando)
  b.rePedal(bt(14, 0), 2, 28, 12);
  b.addNote(2, 38, bt(14, 0), barLen - 40, 68); // D2
  b.addNote(2, 45, bt(14, 0.04), barLen - 50, 62); // A2
  addInnerFlow(14, [54, 57, 61, 64, 66, 64, 61, 57], 49, [0]); // Radiant F#3!
  b.addNote(0, 78, bt(14, 0.02), barLen - 120, 78); // F#5

  b.rePedal(bt(15, 0), 2, 28, 12);
  b.addNote(2, 26, bt(15, 0), barLen - 40, 62); // D1 deep fundamental
  b.addNote(2, 38, bt(15, 0.04), barLen - 50, 60); // D2
  b.addRolledChord(1, [54, 57, 61, 64, 66], bt(15, 0.12), barLen - 90, 44, 55, 6);
  b.addNote(0, 74, bt(15, 0.9), barLen - 120, 68); // D5
  b.addNote(0, 78, bt(15, 1.38), barLen - 150, 66); // F#5
  b.addNote(0, 81, bt(15, 1.88), barLen - 180, 60); // A5 top harmonic shimmer
  b.pedalUp(16 * barLen - 20, 2);

  const trackNames = new Map<number, string>([
    [0, 'Right Hand (Cantabile Melody)'],
    [1, 'Inner Arpeggio & Counterpoint'],
    [2, 'Left Hand (Bass & Sustain Pedal)'],
  ]);

  return buildParsedMidi({
    fileName: 'Nocturne_Prelude_in_Dm.mid',
    format: 1,
    ticksPerBeat: TICKS_PER_BEAT,
    smpteTicksPerSec: null,
    rawEvents: b.events,
    trackNames,
    totalTracks: 3,
    maxTrackTick: 16 * barLen,
  });
}

export function createDemoMidiComposition(
  preset: 'prelude' | 'ballad',
  buildParsedMidi: BuildParsedMidiFn
): ParsedPianoMidi {
  return preset === 'prelude'
    ? composeConcertPrelude(buildParsedMidi)
    : composeTokyoJazzPop(buildParsedMidi);
}
