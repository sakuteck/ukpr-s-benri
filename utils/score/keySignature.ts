import { MidiNote } from '../midiPianoParser';
import {
  AccidentalKind,
  FLAT_ORDER,
  KeySignatureInfo,
  NATURAL_PC,
  SHARP_ORDER,
  SpelledNote,
} from './scoreTypes';

const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

const MAJOR_FIFTHS_BY_PC: Record<number, number> = {
  0: 0, // C
  7: 1, // G
  2: 2, // D
  9: 3, // A
  4: 4, // E
  11: 5, // B
  6: 6, // F#
  5: -1, // F
  10: -2, // Bb
  3: -3, // Eb
  8: -4, // Ab
  1: -5, // Db
};

const MINOR_FIFTHS_BY_PC: Record<number, number> = {
  9: 0, // Am
  4: 1, // Em
  11: 2, // Bm
  6: 3, // F#m
  1: 4, // C#m
  8: 5, // G#m
  3: -6, // Ebm / D#m
  2: -1, // Dm
  7: -2, // Gm
  0: -3, // Cm
  5: -4, // Fm
  10: -5, // Bbm
};

export function buildKeySigFromFifths(
  fifths: number,
  mode: 'major' | 'minor',
  tonicPc: number
): KeySignatureInfo {
  const clamped = Math.max(-6, Math.min(6, Math.round(fifths)));
  const letterAlterations: (AccidentalKind | null)[] = new Array(7).fill(null);
  if (clamped > 0) {
    for (let i = 0; i < clamped; i++) letterAlterations[SHARP_ORDER[i]] = '#';
  } else if (clamped < 0) {
    for (let i = 0; i < -clamped; i++) letterAlterations[FLAT_ORDER[i]] = 'b';
  }
  const tonicNamesSharp = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const tonicNamesFlat = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const tonicName = clamped < 0 ? tonicNamesFlat[tonicPc] : tonicNamesSharp[tonicPc];
  return {
    fifths: clamped,
    mode,
    tonicPc,
    label: mode === 'minor' ? `${tonicName}m` : tonicName,
    accType: clamped > 0 ? '#' : clamped < 0 ? 'b' : null,
    count: Math.abs(clamped),
    letterAlterations,
  };
}

export function detectKeySignature(filteredNotes: MidiNote[]): KeySignatureInfo {
  if (!filteredNotes || filteredNotes.length === 0) {
    return buildKeySigFromFifths(0, 'major', 0);
  }
  const weights = new Array(12).fill(0);
  for (const n of filteredNotes) {
    const pc = ((n.midi % 12) + 12) % 12;
    const durWeight = Math.min(2.4, Math.max(0.15, n.durationSec)) * (0.5 + n.velocity / 254);
    weights[pc] += durWeight;
  }

  let bestScore = -Infinity;
  let bestTonic = 0;
  let bestMode: 'major' | 'minor' = 'major';
  let bestFifths = 0;

  const evalProfile = (
    profile: number[],
    tonic: number,
    fifths: number,
    mode: 'major' | 'minor'
  ) => {
    let dot = 0;
    let normW = 0;
    let normP = 0;
    for (let i = 0; i < 12; i++) {
      const w = weights[(tonic + i) % 12];
      const p = profile[i];
      dot += w * p;
      normW += w * w;
      normP += p * p;
    }
    const corr = normW > 0 && normP > 0 ? dot / Math.sqrt(normW * normP) : 0;
    const adjusted = corr - Math.abs(fifths) * 0.006;
    if (adjusted > bestScore) {
      bestScore = adjusted;
      bestTonic = tonic;
      bestMode = mode;
      bestFifths = fifths;
    }
  };

  for (let pc = 0; pc < 12; pc++) {
    evalProfile(MAJOR_PROFILE, pc, MAJOR_FIFTHS_BY_PC[pc], 'major');
    evalProfile(MINOR_PROFILE, pc, MINOR_FIFTHS_BY_PC[pc], 'minor');
  }

  return buildKeySigFromFifths(bestFifths, bestMode, bestTonic);
}

export function spellMidiPitch(
  midi: number,
  track: number,
  velocity: number,
  keySig: KeySignatureInfo,
  octaveShift: 0 | 1 | -1
): SpelledNote {
  const safe = Math.max(21, Math.min(108, Math.round(midi)));
  const writtenMidi = safe - octaveShift * 12;
  const pc = ((writtenMidi % 12) + 12) % 12;

  for (let l = 0; l < 7; l++) {
    const keyAlt = keySig.letterAlterations[l];
    const delta = keyAlt === '#' ? 1 : keyAlt === 'b' ? -1 : 0;
    if (((NATURAL_PC[l] + delta + 12) % 12) === pc) {
      const baseOctave = Math.floor((writtenMidi - delta) / 12) - 1;
      return {
        midi: safe,
        track,
        velocity,
        letterIdx: l,
        octave: baseOctave,
        diatonicStep: baseOctave * 7 + l,
        accidental: keyAlt,
      };
    }
  }

  const natIdx = NATURAL_PC.indexOf(pc);
  if (natIdx !== -1) {
    const oct = Math.floor(writtenMidi / 12) - 1;
    return {
      midi: safe,
      track,
      velocity,
      letterIdx: natIdx,
      octave: oct,
      diatonicStep: oct * 7 + natIdx,
      accidental: null,
    };
  }

  const minorLeadingTonePc = keySig.mode === 'minor' ? (keySig.tonicPc + 11) % 12 : -1;
  const minorRaisedSixthPc = keySig.mode === 'minor' ? (keySig.tonicPc + 9) % 12 : -1;
  const preferSharp =
    pc === minorLeadingTonePc ||
    pc === minorRaisedSixthPc ||
    keySig.fifths > 0 ||
    (keySig.fifths === 0 && (pc === 1 || pc === 6 || pc === 8));

  const oct = Math.floor(writtenMidi / 12) - 1;
  if (preferSharp) {
    const lowerNatural = NATURAL_PC.indexOf((pc + 11) % 12);
    const l = lowerNatural !== -1 ? lowerNatural : 0;
    const adjOct = pc === 0 ? oct - 1 : oct;
    return {
      midi: safe,
      track,
      velocity,
      letterIdx: l,
      octave: adjOct,
      diatonicStep: adjOct * 7 + l,
      accidental: '#',
    };
  } else {
    const upperNatural = NATURAL_PC.indexOf((pc + 1) % 12);
    const l = upperNatural !== -1 ? upperNatural : 6;
    const adjOct = pc === 11 ? oct + 1 : oct;
    return {
      midi: safe,
      track,
      velocity,
      letterIdx: l,
      octave: adjOct,
      diatonicStep: adjOct * 7 + l,
      accidental: 'b',
    };
  }
}
