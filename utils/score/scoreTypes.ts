export const SMUFL = {
  gClef: '\uE050',
  fClef: '\uE062',
  noteheadWhole: '\uE0A2',
  noteheadHalf: '\uE0A3',
  noteheadBlack: '\uE0A4',
  augmentationDot: '\uE1E7',
  flag8thUp: '\uE240',
  flag8thDown: '\uE241',
  flag16thUp: '\uE242',
  flag16thDown: '\uE243',
  accFlat: '\uE260',
  accNatural: '\uE261',
  accSharp: '\uE262',
  restWhole: '\uE4E3',
  restHalf: '\uE4E4',
  restQuarter: '\uE4E5',
  rest8th: '\uE4E6',
  rest16th: '\uE4E7',
  timeSigZero: 0xe080,
};

export const STEPS_PER_BEAT = 4; // 16th-note resolution per quarter beat
export const NATURAL_PC = [0, 2, 4, 5, 7, 9, 11]; // C, D, E, F, G, A, B
export const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6]; // F C G D A E B
export const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3]; // B E A D G C F

// Standard key signature staff lines (diatonic steps above staff bottom line)
// Treble bottom line = E4 (4*7 + 2 = 30), Bass bottom line = G2 (2*7 + 4 = 18)
export const TREBLE_SHARP_DIATONIC = [38, 35, 39, 36, 33, 37, 34]; // F5 C5 G5 D5 A4 E5 B4
export const BASS_SHARP_DIATONIC = [24, 21, 25, 22, 19, 23, 20]; // F3 C3 G3 D3 A2 E3 B2
export const TREBLE_FLAT_DIATONIC = [34, 37, 33, 36, 32, 35, 31]; // B4 E5 A4 D5 G4 C5 F4
export const BASS_FLAT_DIATONIC = [20, 23, 19, 22, 18, 21, 17]; // B2 E3 A2 D3 G2 C3 F2

export type AccidentalKind = '#' | 'b' | 'n';

export interface KeySignatureInfo {
  fifths: number; // -6 .. +6
  mode: 'major' | 'minor';
  tonicPc: number;
  label: string;
  accType: '#' | 'b' | null;
  count: number;
  letterAlterations: (AccidentalKind | null)[]; // length 7 indexed by C..B
}

export interface SpelledNote {
  midi: number;
  track: number;
  velocity: number;
  letterIdx: number; // 0=C..6=B
  octave: number;
  diatonicStep: number; // octave * 7 + letterIdx
  accidental: AccidentalKind | null; // intrinsic pitch accidental
  tieIn?: boolean;
  tieOut?: boolean;
}

export interface EngravedEvent {
  id: string;
  startBeat: number; // exact beat unit within measure (quarter = 1.0)
  beatSpan: number; // nominal duration in quarter beats
  durType: 'w' | 'h' | 'q' | '8' | '16';
  dots: number;
  isRest: boolean;
  notes: SpelledNote[]; // sorted ascending by diatonicStep
  startSec: number;
  endSec: number;
  voiceIndex: 0 | 1; // 0 = single/upper (stem up), 1 = lower (stem down)
  stemDir: 1 | -1;
  tuplet?: 3;
  tupletGroupId?: number;
  beamGroupId?: number;
  tieFromPrev?: boolean;
  tieToNext?: boolean;
  forceAccidentalIdx?: number[];
}

export interface StaffVoicePlan {
  events: EngravedEvent[];
  voiceCount: 1 | 2;
  octaveShift: 0 | 1 | -1; // 1 = 8va (written down 1 oct), -1 = 8vb (written up 1 oct)
}

export interface BeatAnchor {
  sec: number;
  x: number;
}

export interface EngravedMeasureMeta {
  bar: number;
  index: number;
  startSec: number;
  endSec: number;
  numBeats: number;
  beatValue: number;
  quarterBeats: number;
  bpm: number;
  showTempoMark: boolean;
  dynamicMark: string | null;
  keySig: KeySignatureInfo;
  width: number;
  contentStartX: number;
  contentEndX: number;
  treble: StaffVoicePlan;
  bass: StaffVoicePlan;
  beatAnchors: BeatAnchor[];
}

export interface MeasureHitNote {
  midi: number;
  startSec: number;
  endSec: number;
  x: number;
  y: number;
  staff: 'treble' | 'bass';
  track: number;
}

export interface RenderedMeasureBitmap {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  contentStartX: number;
  contentEndX: number;
  beatAnchors: BeatAnchor[];
  hits: MeasureHitNote[];
}

export interface RawStaffEvent {
  midi: number;
  track: number;
  velocity: number;
  startSec: number;
  endSec: number;
  startStep: number;
  endStep: number;
  tieIn: boolean;
  tieOut: boolean;
  exactStartBeat?: number;
  tupletBeatIdx?: number;
  tupletIndex?: number;
}
