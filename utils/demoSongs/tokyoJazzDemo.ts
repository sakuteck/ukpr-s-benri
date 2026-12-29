import type { ParsedPianoMidi } from '../midiPianoParser';
import {
  BuildParsedMidiFn,
  grooveBeatToTicks,
  ScoreBuilder,
  TICKS_PER_BEAT,
} from './scoreBuilder';
import {
  C,
  CHORUS_16_BARS,
  MelStep,
  SOLO_CHORDS,
  SOLO_RUNS,
  VERSE_BARS,
} from './tokyoJazzData';

/**
 * Piece 1 (ballad slot -> JPOP-Jazz Showcase): "Midnight Tokyo Drive" (~3:00, 100 Bars)
 */
export function composeTokyoJazzPop(buildParsedMidi: BuildParsedMidiFn): ParsedPianoMidi {
  const b = new ScoreBuilder();
  const barLen = TICKS_PER_BEAT * 4;
  const bt = (barZeroBased: number, beat: number, swingAmount = 0.025): number =>
    barZeroBased * barLen +
    (swingAmount > 0 ? grooveBeatToTicks(beat, swingAmount) : Math.round(beat * TICKS_PER_BEAT));

  b.setTimeSignature(0, 4, 4);

  // --- ORGANIC LIVE TEMPO MAP (~181s / 3:01 total across 100 bars) ---
  b.setTempo(0, 127);
  b.addTempoRamp(bt(0, 0, 0), bt(2, 0, 0), 127, 132, 4);
  b.addTempoRamp(bt(7, 1.5, 0), bt(7, 3.8, 0), 132, 125, 3);
  b.addTempoRamp(bt(8, 0, 0), bt(9, 0, 0), 130, 132, 2);
  b.addTempoRamp(bt(15, 2, 0), bt(16, 0, 0), 132, 130, 2);
  b.addTempoRamp(bt(23, 2, 0), bt(24, 0, 0), 131, 133, 2);
  b.addTempoRamp(bt(24, 0, 0), bt(30, 2, 0), 133, 136, 4);
  b.addTempoRamp(bt(31, 1.0, 0), bt(31, 3.0, 0), 136, 128, 4);
  b.addTempoRamp(bt(31, 3.0, 0), bt(32, 0.5, 0), 128, 136, 4);
  b.addTempoRamp(bt(47, 1.5, 0), bt(48, 0, 0), 136, 138, 3);
  b.addTempoRamp(bt(56, 0, 0), bt(62, 0, 0), 138, 140, 4);
  b.addTempoRamp(bt(63, 0, 0), bt(64, 0, 0), 138, 115, 5);
  b.addTempoRamp(bt(64, 0, 0), bt(68, 0, 0), 115, 119, 4);
  b.addTempoRamp(bt(68, 2, 0), bt(71, 3.8, 0), 119, 132, 5);
  b.addTempoRamp(bt(72, 0, 0), bt(73, 0, 0), 135, 137, 2);
  b.addTempoRamp(bt(88, 0, 0), bt(92, 0, 0), 137, 135, 3);
  b.addTempoRamp(bt(96, 0, 0), bt(99, 3.5, 0), 134, 82, 20);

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
    const lowRoot = r < 34 ? r + 12 : r;
    const octRoot = lowRoot + 12;
    const fifth = lowRoot + 7;
    const vNotes = voicing.map((n) => n + transpose);

    if (style === 'lush') {
      b.rePedal(bt(bar, startBeat, 0), 2, 24, 12);
    } else if (style === 'citypop' || style === 'drive') {
      b.rePedal(bt(bar, startBeat, 0), 2, 28, 18);
      if (beats >= 2) {
        b.pedalUp(bt(bar, startBeat + beats - 0.35, 0), 2);
      }
    } else {
      b.pedalUp(bt(bar, startBeat, 0), 2);
    }

    if (style === 'lush') {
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
      b.addRolledChord(1, vNotes, bt(bar, startBeat, 0), 160, vel - 18, 6, 2);
      if (beats >= 2) {
        b.addRolledChord(1, vNotes, bt(bar, startBeat + 0.75, 0), 140, vel - 22, 6, 0);
        b.addRolledChord(1, vNotes.slice(0, 3), bt(bar, startBeat + 1.5, 0.03), 140, vel - 24, 6, 0);
      }
      return;
    }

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

  // 1. INTRO (Bars 1-8)
  playGroove(0, 0, 2, 39, C.Ebmaj9, 'citypop', 76, 38);
  playGroove(0, 2, 2, 38, C.D7alt, 'citypop', 76, 43);
  playMel(0, [
    { b: 0, n: 79, d: 0.45, v: 90, grace: 78 },
    { b: 0.5, n: 82, d: 0.45, v: 88 },
    { b: 1.0, n: 86, d: 0.45, v: 94 },
    { b: 1.5, n: 84, d: 0.45, v: 90 },
    { b: 2.0, n: 82, d: 0.45, v: 88 },
    { b: 2.5, n: 81, d: 0.45, v: 86 },
    { b: 3.0, n: 79, d: 0.45, v: 84 },
    { b: 3.5, n: 77, d: 0.45, v: 82 },
  ]);

  playGroove(1, 0, 2, 43, C.Gm11, 'citypop', 78, 36);
  playGroove(1, 2, 2, 36, C.C7alt, 'citypop', 78, 41);
  playMel(1, [
    { b: 0, n: 79, d: 0.7, v: 92 },
    { b: 0.75, n: 77, d: 0.45, v: 84 },
    { b: 1.25, n: 75, d: 0.45, v: 86 },
    { b: 1.75, n: 74, d: 0.45, v: 82 },
    { b: 2.25, n: 75, d: 0.45, v: 86 },
    { b: 2.75, n: 76, d: 0.45, v: 88 },
    { b: 3.25, n: 79, d: 0.35, v: 90 },
    { b: 3.62, n: 80, d: 0.35, v: 92 },
  ]);

  playGroove(2, 0, 2, 41, C.Fm11, 'citypop', 78, 34);
  playGroove(2, 2, 2, 34, C.Bb13sus4, 'citypop', 78, 39);
  playMel(2, [
    { b: 0, n: 77, d: 0.45, v: 90 },
    { b: 0.5, n: 75, d: 0.45, v: 84 },
    { b: 1.0, n: 79, d: 0.7, v: 92 },
    { b: 1.75, n: 77, d: 0.45, v: 86 },
    { b: 2.25, n: 75, d: 0.45, v: 88 },
    { b: 2.75, n: 79, d: 0.45, v: 90 },
  ]);
  playRun16(2, 3.25, [82, 84, 86], 0.25, 80, 4);

  playGroove(3, 0, 2, 39, C.Ebmaj9, 'citypop', 80, 34);
  playGroove(3, 2, 2, 34, C.Bb13b9, 'citypop', 76, 44);
  playMel(3, [
    { b: 0, n: 87, d: 0.7, v: 98, harmony: 75 },
    { b: 0.75, n: 86, d: 0.45, v: 90 },
    { b: 1.25, n: 82, d: 0.45, v: 86 },
    { b: 1.75, n: 79, d: 0.45, v: 84 },
    { b: 2.5, n: 77, d: 0.45, v: 82 },
  ]);
  playRun16(3, 3.25, [74, 75, 79], 0.25, 76, 4);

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
    { b: 3.25, n: 81, d: 0.35, v: 92 },
    { b: 3.62, n: 80, d: 0.35, v: 90 },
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

  playGroove(7, 0, 2, 39, C.Ebmaj9, 'citypop', 78);
  playGroove(7, 2, 2, 34, C.Bb13sus4, 'stab', 74, 44);
  playMel(7, [
    { b: 0, n: 87, d: 0.9, v: 96, harmony: 75 },
    { b: 1.25, n: 82, d: 0.45, v: 84 },
    { b: 1.75, n: 79, d: 0.45, v: 80 },
  ]);
  playRun16(7, 2.5, [77, 75, 74, 72, 70, 72], 0.25, 76, 2);

  // 2. VERSE 1 (Bars 9-24)
  VERSE_BARS.forEach((vb, i) => {
    const barIdx = 8 + i;
    playGroove(barIdx, 0, 4, vb.root, vb.chord, 'citypop', 76, vb.app);
    playMel(barIdx, vb.mel);
    if (i === 3) playRun16(barIdx, 2.75, [72, 74, 75, 77, 79], 0.25, 76, 3);
    if (i === 7) playRun16(barIdx, 2.0, [75, 77, 79, 81, 82, 84, 82, 81], 0.25, 78, 2);
    if (i === 11) playRun16(barIdx, 2.75, [75, 77, 79, 81, 84], 0.25, 80, 2);
    if (i === 15) playRun16(barIdx, 2.0, [74, 75, 77, 79, 80, 82, 84, 86], 0.25, 78, 3);
  });

  // 3. PRE-CHORUS (Bars 25-32)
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

  playGroove(27, 0, 2, 41, C.Fm11, 'drive', 84, 43);
  playGroove(27, 2, 2, 43, C.Gm11, 'drive', 86, 32);
  playMel(27, [
    { b: 0, n: 80, d: 0.7, v: 94 }, { b: 0.75, n: 79, d: 0.45, v: 88 },
    { b: 1.5, n: 77, d: 0.45, v: 86 }, { b: 2.0, n: 79, d: 0.7, v: 90 },
    { b: 3.0, n: 82, d: 0.7, v: 94 },
  ]);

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
    { b: 0, n: 85, d: 0.7, v: 96, harmony: 73 },
    { b: 1.0, n: 84, d: 0.45, v: 92 },
    { b: 1.75, n: 82, d: 0.45, v: 90 },
    { b: 2.5, n: 81, d: 0.7, v: 92 },
    { b: 3.25, n: 79, d: 0.45, v: 88 },
  ]);

  playGroove(30, 0, 4, 34, C.Bb13sus4, 'stab', 88);
  playMel(30, [
    { b: 0, n: 82, d: 0.9, v: 98, harmony: 74 },
    { b: 1.0, n: 80, d: 0.45, v: 90 },
    { b: 1.75, n: 79, d: 0.45, v: 88 },
    { b: 2.5, n: 77, d: 0.45, v: 86 },
  ]);
  playRun16(30, 3.0, [75, 77, 79, 80], 0.25, 84, 3);

  playGroove(31, 0, 2, 34, C.Bb13sus4, 'stab', 90);
  playRun16(31, 0.0, [82, 84, 86, 87, 89, 87, 86, 84, 82, 80, 79, 77], 0.25, 86, 1);
  b.addNote(2, 34, bt(31, 3.25, 0), 260, 88);
  b.addNote(0, 79, bt(31, 3.5, 0), 180, 92);

  // 4. CHORUS 1 (Bars 33-48)
  const writeChorus16 = (startBar: number, transpose = 0) => {
    CHORUS_16_BARS.forEach((cb, idx) => {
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

  // 5. PIANO SOLO (Bars 49-64)
  for (let i = 0; i < 16; i++) {
    const bIdx = 48 + i;
    const ch = SOLO_CHORDS[i % 8];
    playGroove(bIdx, 0, 2, ch.r1, ch.c1, 'solo', 84 + (i >= 8 ? 4 : 0), ch.r2);
    playGroove(bIdx, 2, 2, ch.r2, ch.c2, 'solo', 84 + (i >= 8 ? 4 : 0), ch.app);
    const run = SOLO_RUNS[i];
    const noteCount = i === 15 ? 12 : 16;
    for (let k = 0; k < noteCount; k++) {
      const beatPos = k * 0.25;
      const velShape = 86 + (i >= 8 ? 6 : 0) + (k % 4 === 0 ? 8 : k % 2 === 1 ? -4 : 2);
      const dur = i === 15 && k === noteCount - 1 ? 260 : 128;
      b.addNote(0, run[k], bt(bIdx, beatPos, 0), dur, velShape);
    }
  }

  // 6. BREAKDOWN (Bars 65-72)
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

  playGroove(70, 0, 4, 34, C.Bb13sus4, 'stab', 86);
  playMel(70, [
    { b: 0, n: 86, d: 0.9, v: 94, harmony: 74 },
    { b: 1.0, n: 84, d: 0.45, v: 88 },
    { b: 1.5, n: 82, d: 0.45, v: 88 },
    { b: 2.0, n: 84, d: 0.9, v: 92 },
    { b: 3.0, n: 86, d: 0.9, v: 96 },
  ]);

  playGroove(71, 0, 4, 34, C.Bb13sus4, 'stab', 92, undefined, 1);
  playRun16(71, 0.0, [75, 77, 79, 82, 84, 86, 87, 89, 87, 86, 84, 82, 84, 86, 87, 89], 0.25, 84, 2, 1);

  // 7. MODULATED FINAL CHORUS (Bars 73-92)
  writeChorus16(72, 1);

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

  // 8. GRAND OUTRO (Bars 93-100)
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

  playGroove(95, 0, 2, 39, C.Ebmaj9, 'citypop', 86, 33, 1);
  playGroove(95, 2, 2, 33, C.A13s11, 'citypop', 82, 43, 1);
  playMel(95, [
    { b: 0, n: 87, d: 0.9, v: 100, harmony: 75 },
    { b: 1.0, n: 86, d: 0.45, v: 92 },
    { b: 1.5, n: 82, d: 0.45, v: 88 },
    { b: 2.0, n: 81, d: 0.7, v: 90 },
    { b: 3.0, n: 79, d: 0.7, v: 86 },
  ], 1);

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

  playGroove(97, 0, 4, 32, C.Abmaj9, 'lush', 76, undefined, 1);
  playRun16(97, 0.0, [72, 74, 77, 79, 82, 84, 86, 87], 0.25, 76, 2, 1);
  playMel(97, [
    { b: 2.25, n: 86, d: 0.7, v: 90 },
    { b: 3.0, n: 84, d: 0.8, v: 86 },
  ], 1);

  playGroove(98, 0, 2, 41, C.Fm11, 'lush', 74, undefined, 1);
  playGroove(98, 2, 2, 34, C.Bb13sus4, 'lush', 72, undefined, 1);
  playMel(98, [
    { b: 0, n: 82, d: 0.9, v: 86 },
    { b: 1.0, n: 80, d: 0.9, v: 82 },
    { b: 2.0, n: 79, d: 0.9, v: 80 },
    { b: 3.0, n: 77, d: 0.9, v: 76 },
  ], 1);

  b.rePedal(bt(99, 0, 0), 2, 30, 12);
  b.addNote(2, 28, bt(99, 0, 0), barLen - 40, 74);
  b.addNote(2, 40, bt(99, 0.04, 0), barLen - 50, 70);
  b.addRolledChord(1, [59, 64, 66, 68, 71, 75], bt(99, 0.14, 0), barLen - 80, 52, 44, 10);
  b.addNote(0, 80, bt(99, 0.9, 0), barLen - 120, 80);
  b.addNote(0, 88, bt(99, 1.5, 0), barLen - 160, 74);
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
