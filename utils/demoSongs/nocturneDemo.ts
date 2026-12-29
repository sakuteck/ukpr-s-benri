import type { ParsedPianoMidi } from '../midiPianoParser';
import { BuildParsedMidiFn, ScoreBuilder, TICKS_PER_BEAT } from './scoreBuilder';

/**
 * Piece 2 (prelude): "Nocturne in D Minor" — Romantic / Impressionist Concert Prelude (16 Bars)
 */
export function composeConcertPrelude(buildParsedMidi: BuildParsedMidiFn): ParsedPianoMidi {
  const b = new ScoreBuilder();
  const barLen = TICKS_PER_BEAT * 4;
  const bt = (barZeroBased: number, beat: number): number =>
    barZeroBased * barLen + Math.round(beat * TICKS_PER_BEAT);

  b.setTimeSignature(0, 4, 4);

  b.setTempo(0, 76);
  b.addTempoRamp(bt(0, 0), bt(1, 2), 76, 85, 4);
  b.addTempoRamp(bt(2, 0), bt(3, 3.6), 85, 74, 4);
  b.addTempoRamp(bt(4, 0), bt(6, 2), 80, 91, 5);
  b.addTempoRamp(bt(7, 1.5), bt(8, 0), 91, 87, 3);
  b.addTempoRamp(bt(8, 0), bt(10, 2), 87, 96, 4);
  b.addTempoRamp(bt(11, 1), bt(11, 3.85), 94, 70, 5);
  b.addTempoRamp(bt(12, 0), bt(13, 3.2), 79, 71, 4);
  b.addTempoRamp(bt(14, 0), bt(15, 3.5), 71, 46, 6);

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

  // Bar 1
  b.addNote(2, 38, bt(0, 0), barLen - 40, 72);
  addInnerFlow(0, [50, 57, 64, 65, 69, 65, 64, 57], 55);
  b.addNote(0, 81, bt(0, 0.02), 860, 82);
  b.addNote(0, 77, bt(0, 2.0), 440, 78);
  b.addNote(0, 76, bt(0, 3.0), 440, 74);

  // Bar 2
  b.addNote(2, 38, bt(1, 0), TICKS_PER_BEAT * 2 - 30, 72);
  b.addNote(2, 37, bt(1, 2), TICKS_PER_BEAT * 2 - 30, 72);
  addInnerFlow(1, [55, 58, 62, 65, 55, 61, 64, 69], 57, [0, 2]);
  b.addNote(0, 79, bt(1, 0.02), 440, 80);
  b.addNote(0, 82, bt(1, 1.0), 340, 86);
  b.addNote(0, 84, bt(1, 1.66), 140, 78);
  b.addNote(0, 81, bt(1, 2.0), 820, 82);

  // Bar 3
  b.addNote(2, 36, bt(2, 0), TICKS_PER_BEAT * 2 - 30, 72);
  b.addNote(2, 35, bt(2, 2), TICKS_PER_BEAT * 2 - 30, 70);
  addInnerFlow(2, [53, 57, 60, 64, 53, 59, 62, 67], 56, [0, 2]);
  b.addNote(0, 81, bt(2, 0.02), 430, 82);
  b.addNote(0, 79, bt(2, 1.0), 440, 78);
  b.addNote(0, 77, bt(2, 2.0), 430, 76);
  b.addNote(0, 76, bt(2, 3.0), 420, 72);

  // Bar 4
  b.addNote(2, 34, bt(3, 0), TICKS_PER_BEAT * 1.5 - 20, 72);
  b.addNote(2, 44, bt(3, 1.5), TICKS_PER_BEAT * 0.5 - 10, 68);
  b.addNote(2, 33, bt(3, 2), TICKS_PER_BEAT * 2 - 30, 74);
  b.rePedal(bt(3, 0), 2, 24, 12);
  b.addNote(1, 53, bt(3, 0.02), 230, 56);
  b.addNote(1, 58, bt(3, 0.5), 230, 54);
  b.addNote(1, 62, bt(3, 1.0), 210, 56);
  b.rePedal(bt(3, 1.5), 2, 22, 10);
  b.addNote(1, 59, bt(3, 1.52), 210, 58);
  b.rePedal(bt(3, 2), 2, 24, 12);
  b.addNote(1, 55, bt(3, 2.02), 240, 56);
  b.addNote(1, 57, bt(3, 2.5), 240, 58);
  b.addNote(1, 61, bt(3, 3.0), 240, 58);
  b.addNote(1, 64, bt(3, 3.5), 220, 54);
  b.addNote(0, 74, bt(3, 0.02), 660, 78);
  b.addNote(0, 77, bt(3, 1.5), 230, 76);
  b.addNote(0, 76, bt(3, 2.0), 660, 80);
  b.addNote(0, 73, bt(3, 3.5), 220, 70);

  // Bar 5
  b.addNote(2, 38, bt(4, 0), TICKS_PER_BEAT * 2 - 30, 74);
  b.addNote(2, 40, bt(4, 2), TICKS_PER_BEAT * 2 - 30, 72);
  addInnerFlow(4, [50, 57, 64, 65, 69, 64, 55, 60, 62, 67, 70, 67], 58, [0, 2], 12);
  b.addNote(0, 74, bt(4, 0.02), 450, 83);
  b.addNote(0, 77, bt(4, 1.0), 450, 85);
  b.addNote(0, 79, bt(4, 2.0), 660, 87);
  b.addNote(0, 82, bt(4, 3.5), 230, 81);

  // Bar 6
  b.addNote(2, 41, bt(5, 0), TICKS_PER_BEAT * 2 - 30, 74);
  b.addNote(2, 40, bt(5, 2), TICKS_PER_BEAT * 2 - 30, 72);
  addInnerFlow(5, [53, 57, 60, 64, 69, 64, 56, 59, 62, 68, 71, 68], 60, [0, 2], 12);
  b.addNote(0, 81, bt(5, 0.02), 620, 89);
  b.addNote(0, 79, bt(5, 1.5), 220, 80);
  b.addNote(0, 80, bt(5, 2.0), 440, 85);
  b.addNote(0, 76, bt(5, 3.0), 430, 80);

  // Bar 7
  b.addNote(2, 33, bt(6, 0), TICKS_PER_BEAT * 2 - 30, 74);
  b.addNote(2, 38, bt(6, 2), TICKS_PER_BEAT * 2 - 30, 74);
  addInnerFlow(6, [52, 57, 60, 64, 71, 64, 54, 60, 63, 66, 69, 66], 62, [0, 2], 12);
  b.addNote(0, 83, bt(6, 0.02), 450, 89);
  b.addNote(0, 84, bt(6, 1.0), 450, 91);
  b.addNote(0, 81, bt(6, 2.0), 450, 87);
  b.addNote(0, 78, bt(6, 3.0), 440, 83);

  // Bar 8
  b.addNote(2, 43, bt(7, 0), TICKS_PER_BEAT * 2 - 30, 74);
  b.addNote(2, 36, bt(7, 2), TICKS_PER_BEAT - 20, 74);
  b.addNote(2, 37, bt(7, 3), TICKS_PER_BEAT - 20, 76);
  addInnerFlow(7, [53, 58, 62, 65, 69, 65, 52, 58, 62, 55, 61, 69], 62, [0, 2, 3], 12);
  b.addNote(0, 79, bt(7, 0.02), 440, 88);
  b.addNote(0, 82, bt(7, 1.0), 450, 92);
  b.addNote(0, 81, bt(7, 2.0), 430, 88);
  b.addNote(0, 85, bt(7, 3.0), 450, 93);

  // Bar 9
  b.addNote(2, 34, bt(8, 0), barLen - 40, 82);
  b.addNote(2, 46, bt(8, 0.04), barLen - 50, 76);
  addInnerFlow(8, [53, 57, 60, 64, 65, 69, 72, 69, 65, 64, 60, 57, 60, 64, 65, 60], 66, [0], 16);
  b.addNote(0, 86, bt(8, 0.02), 840, 100);
  b.addNote(0, 74, bt(8, 0.04), 800, 76);
  b.addNote(0, 84, bt(8, 2.0), 450, 92);
  b.addNote(0, 81, bt(8, 3.0), 450, 88);

  // Bar 10
  b.addNote(2, 31, bt(9, 0), barLen - 40, 78);
  b.addNote(2, 43, bt(9, 0.04), barLen - 50, 74);
  addInnerFlow(9, [51, 55, 58, 62, 63, 67, 70, 67, 63, 62, 58, 55, 58, 62, 63, 58], 64, [0], 16);
  b.addNote(0, 82, bt(9, 0.02), 860, 94);
  b.addNote(0, 79, bt(9, 2.0), 440, 88);
  b.addNote(0, 75, bt(9, 3.0), 440, 84);

  // Bar 11
  b.addNote(2, 43, bt(10, 0), barLen - 40, 74);
  addInnerFlow(10, [53, 58, 62, 65, 69, 65, 52, 58, 61, 67, 70, 67], 60, [0, 2], 12);
  b.addNote(0, 74, bt(10, 0.02), 820, 86);
  b.addNote(0, 76, bt(10, 2.0), 450, 86);
  b.addNote(0, 79, bt(10, 3.0), 450, 88);

  // Bar 12
  b.addNote(2, 41, bt(11, 0), TICKS_PER_BEAT - 20, 74);
  b.addNote(2, 34, bt(11, 1), TICKS_PER_BEAT - 20, 76);
  b.addNote(2, 33, bt(11, 2), TICKS_PER_BEAT * 2 - 30, 78);
  b.rePedal(bt(11, 0), 2, 24, 12);
  b.addRolledChord(1, [53, 57, 62], bt(11, 0.05), 420, 62, 12, 0);
  b.rePedal(bt(11, 1), 2, 24, 12);
  b.addRolledChord(1, [53, 56, 62], bt(11, 1.05), 420, 66, 12, 0);
  b.rePedal(bt(11, 2), 2, 24, 12);
  b.addRolledChord(1, [52, 57, 62], bt(11, 2.05), 420, 64, 12, 0);
  b.addRolledChord(1, [52, 55, 61], bt(11, 3.02), 420, 56, 12, 0);
  b.addNote(0, 81, bt(11, 0.02), 440, 88);
  b.addNote(0, 80, bt(11, 1.02), 440, 92);
  b.addNote(0, 81, bt(11, 2.02), 440, 90);
  b.addNote(0, 79, bt(11, 2.95), 110, 78);
  b.addNote(0, 77, bt(11, 3.18), 110, 74);
  b.addNote(0, 76, bt(11, 3.4), 110, 70);
  b.addNote(0, 74, bt(11, 3.62), 110, 66);
  b.addNote(0, 73, bt(11, 3.82), 130, 62);

  // Bar 13
  b.addNote(2, 38, bt(12, 0), TICKS_PER_BEAT * 2 - 30, 66);
  b.addNote(2, 34, bt(12, 2), TICKS_PER_BEAT * 2 - 30, 65);
  addInnerFlow(12, [53, 57, 64, 65, 53, 57, 60, 62], 51, [0, 2]);
  b.addNote(0, 77, bt(12, 0.02), 640, 80);
  b.addNote(0, 76, bt(12, 1.5), 230, 72);
  b.addNote(0, 74, bt(12, 2.0), 820, 76);

  // Bar 14
  b.addNote(2, 43, bt(13, 0), TICKS_PER_BEAT * 2 - 30, 64);
  b.addNote(2, 33, bt(13, 2), TICKS_PER_BEAT * 2 - 30, 64);
  addInnerFlow(13, [53, 58, 60, 62, 55, 58, 61, 65], 49, [0, 2]);
  b.addNote(0, 79, bt(13, 0.02), 440, 76);
  b.addNote(0, 77, bt(13, 1.0), 440, 72);
  b.addNote(0, 76, bt(13, 2.0), 640, 74);
  b.addNote(0, 73, bt(13, 3.5), 240, 68);

  // Bar 15-16
  b.rePedal(bt(14, 0), 2, 28, 12);
  b.addNote(2, 38, bt(14, 0), barLen - 40, 68);
  b.addNote(2, 45, bt(14, 0.04), barLen - 50, 62);
  addInnerFlow(14, [54, 57, 61, 64, 66, 64, 61, 57], 49, [0]);
  b.addNote(0, 78, bt(14, 0.02), barLen - 120, 78);

  b.rePedal(bt(15, 0), 2, 28, 12);
  b.addNote(2, 26, bt(15, 0), barLen - 40, 62);
  b.addNote(2, 38, bt(15, 0.04), barLen - 50, 60);
  b.addRolledChord(1, [54, 57, 61, 64, 66], bt(15, 0.12), barLen - 90, 44, 55, 6);
  b.addNote(0, 74, bt(15, 0.9), barLen - 120, 68);
  b.addNote(0, 78, bt(15, 1.38), barLen - 150, 66);
  b.addNote(0, 81, bt(15, 1.88), barLen - 180, 60);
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
