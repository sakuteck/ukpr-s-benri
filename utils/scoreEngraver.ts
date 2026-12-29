import {
  VexFlow,
  Renderer,
  Stave,
  StaveNote,
  Voice,
  Formatter,
  Beam,
  Accidental,
  Dot,
  StaveConnector,
} from 'vexflow';
import { ParsedPianoMidi, MidiNote } from './midiPianoParser';

const STEPS_PER_BEAT = 4; // 16th-note grid

const PC_TO_KEY_NAME = [
  'c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b',
];

function midiToVexKey(midi: number): { key: string; letter: string; octave: number; accidental: string | null } {
  const safe = Math.max(21, Math.min(108, Math.round(midi)));
  const octave = Math.floor(safe / 12) - 1;
  const pc = ((safe % 12) + 12) % 12;
  const raw = PC_TO_KEY_NAME[pc];
  const letter = raw[0];
  const accidental = raw.length > 1 ? '#' : null;
  return { key: `${raw}/${octave}`, letter, octave, accidental };
}

interface QuantizedSlot {
  startStep: number;
  stepLen: number;
  midis: number[]; // empty = rest
  tracks: number[]; // matching track index per midi pitch
  startSec: number;
  endSec: number;
  isRest: boolean;
}

export interface EngravedMeasureMeta {
  bar: number;
  index: number;
  startSec: number;
  endSec: number;
  numBeats: number;
  beatValue: number;
  width: number;
  contentStartX: number; // relative x where beat 1 begins
  contentEndX: number; // relative x where barline ends
  trebleSlots: QuantizedSlot[];
  bassSlots: QuantizedSlot[];
}

export interface MeasureHitNote {
  midi: number;
  startSec: number;
  endSec: number;
  x: number; // relative to measure canvas left
  y: number; // relative to measure canvas top
  staff: 'treble' | 'bass';
  track: number;
}

export interface RenderedMeasureBitmap {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  contentStartX: number;
  contentEndX: number;
  hits: MeasureHitNote[];
}

// Duration decompositions in 16th-note steps (largest valid VexFlow symbol first)
const STEP_TO_DURATION: { steps: number; dur: string; dots: number }[] = [
  { steps: 16, dur: 'w', dots: 0 },
  { steps: 12, dur: 'h', dots: 1 },
  { steps: 8, dur: 'h', dots: 0 },
  { steps: 6, dur: 'q', dots: 1 },
  { steps: 4, dur: 'q', dots: 0 },
  { steps: 3, dur: '8', dots: 1 },
  { steps: 2, dur: '8', dots: 0 },
  { steps: 1, dur: '16', dots: 0 },
];

function decomposeSteps(totalSteps: number): { steps: number; dur: string; dots: number }[] {
  const out: { steps: number; dur: string; dots: number }[] = [];
  let rem = Math.max(0, Math.round(totalSteps));
  while (rem > 0) {
    const pick = STEP_TO_DURATION.find((d) => d.steps <= rem) || STEP_TO_DURATION[STEP_TO_DURATION.length - 1];
    out.push(pick);
    rem -= pick.steps;
  }
  return out;
}

function quantizeStaffNotes(
  notes: MidiNote[],
  barStartSec: number,
  barEndSec: number,
  totalSteps: number
): QuantizedSlot[] {
  const barDur = Math.max(0.05, barEndSec - barStartSec);
  const stepSec = barDur / totalSteps;

  // Group notes onto 16th-note onset steps
  const onsetMap = new Map<number, { midis: number[]; trackByMidi: Map<number, number>; endStepMax: number }>();

  for (const n of notes) {
    const rawStep = (n.startSec - barStartSec) / stepSec;
    const step = Math.max(0, Math.min(totalSteps - 1, Math.round(rawStep)));
    const rawEnd = Math.ceil((Math.min(n.endSec, barEndSec) - barStartSec) / stepSec);
    const endStep = Math.max(step + 1, Math.min(totalSteps, rawEnd));

    let bucket = onsetMap.get(step);
    if (!bucket) {
      bucket = { midis: [], trackByMidi: new Map<number, number>(), endStepMax: endStep };
      onsetMap.set(step, bucket);
    }
    if (!bucket.midis.includes(n.midi)) {
      bucket.midis.push(n.midi);
      bucket.trackByMidi.set(n.midi, n.track);
    }
    if (endStep > bucket.endStepMax) {
      bucket.endStepMax = endStep;
    }
  }

  const onsetSteps = Array.from(onsetMap.keys()).sort((a, b) => a - b);
  const slots: QuantizedSlot[] = [];
  let cursor = 0;

  const pushRestRange = (from: number, to: number) => {
    let pos = from;
    while (pos < to) {
      // Split rests cleanly at beat boundaries when possible for modern readability
      const nextBeatBoundary = Math.min(to, (Math.floor(pos / STEPS_PER_BEAT) + 1) * STEPS_PER_BEAT);
      const chunkSpan = nextBeatBoundary > pos && (to - pos) < STEPS_PER_BEAT * 2 ? nextBeatBoundary - pos : to - pos;
      for (const part of decomposeSteps(chunkSpan)) {
        slots.push({
          startStep: pos,
          stepLen: part.steps,
          midis: [],
          tracks: [],
          startSec: barStartSec + pos * stepSec,
          endSec: barStartSec + (pos + part.steps) * stepSec,
          isRest: true,
        });
        pos += part.steps;
      }
    }
  };

  for (let i = 0; i < onsetSteps.length; i++) {
    const step = onsetSteps[i];
    if (step > cursor) {
      pushRestRange(cursor, step);
      cursor = step;
    }

    const bucket = onsetMap.get(step)!;
    const nextOnset = i + 1 < onsetSteps.length ? onsetSteps[i + 1] : totalSteps;
    const desiredEnd = Math.min(nextOnset, Math.max(step + 1, bucket.endStepMax));

    // Keep chords crisp & readable (max 5 unique pitches sorted ascending)
    const sortedMidis = bucket.midis.sort((a, b) => a - b);
    const trimmedMidis =
      sortedMidis.length > 5
        ? [sortedMidis[0], sortedMidis[1], ...sortedMidis.slice(-3)]
        : sortedMidis;
    const trimmedTracks = trimmedMidis.map((m) => bucket.trackByMidi.get(m) ?? 0);

    const span = Math.max(1, desiredEnd - step);
    const parts = decomposeSteps(span);
    let pos = step;
    for (let p = 0; p < parts.length; p++) {
      const part = parts[p];
      slots.push({
        startStep: pos,
        stepLen: part.steps,
        midis: p === 0 ? trimmedMidis : [],
        tracks: p === 0 ? trimmedTracks : [],
        startSec: barStartSec + pos * stepSec,
        endSec: barStartSec + (pos + part.steps) * stepSec,
        isRest: p !== 0,
      });
      pos += part.steps;
    }
    cursor = pos;
  }

  if (cursor < totalSteps) {
    pushRestRange(cursor, totalSteps);
  }

  // Fallback full-measure rest
  if (slots.length === 0) {
    pushRestRange(0, totalSteps);
  }

  return slots;
}

/**
 * Splits a parsed MIDI piece into exact beat-aligned Grand Staff measures
 * ready for publication-grade VexFlow 5 Bravura engraving.
 */
export function buildEngravedMeasures(
  midiData: ParsedPianoMidi,
  filteredNotes: MidiNote[]
): EngravedMeasureMeta[] {
  const barStarts = midiData.barMarkers.filter((m) => m.isBarStart);
  if (barStarts.length === 0) return [];

  // Respect explicit left/right hand track names if present
  const lhTracks = new Set<number>();
  const rhTracks = new Set<number>();
  if (midiData.tracks.length >= 2) {
    for (const tr of midiData.tracks) {
      const lower = tr.name.toLowerCase();
      if (/(left|lh|bass|伴奏|左手|comp|chord)/.test(lower)) lhTracks.add(tr.index);
      else if (/(right|rh|melody|lead|右手|主旋律)/.test(lower)) rhTracks.add(tr.index);
    }
  }

  const getTimeSigAt = (timeSec: number) => {
    let cur = midiData.timeSignatures[0] || { numerator: 4, denominator: 4, timeSec: 0, tick: 0 };
    for (const ts of midiData.timeSignatures) {
      if (ts.timeSec <= timeSec + 0.01) cur = ts;
      else break;
    }
    return cur;
  };

  const measures: EngravedMeasureMeta[] = [];
  let noteIdx = 0;

  for (let i = 0; i < barStarts.length; i++) {
    const startSec = barStarts[i].timeSec;
    const nextStart = i + 1 < barStarts.length ? barStarts[i + 1].timeSec : Math.max(startSec + 1.5, midiData.durationSec);
    const endSec = Math.max(startSec + 0.25, nextStart);
    const ts = getTimeSigAt(startSec);
    const numBeats = Math.max(1, Math.min(12, ts.numerator || 4));
    const beatValue = ts.denominator || 4;
    // Normalize measure total 16th steps cleanly
    const quarterBeats = numBeats * (4 / beatValue);
    const totalSteps = Math.max(4, Math.min(32, Math.round(quarterBeats * STEPS_PER_BEAT)));

    while (noteIdx < filteredNotes.length && filteredNotes[noteIdx].startSec < startSec - 0.02) {
      noteIdx++;
    }

    const trebleNotes: MidiNote[] = [];
    const bassNotes: MidiNote[] = [];
    let scan = noteIdx;
    while (scan < filteredNotes.length && filteredNotes[scan].startSec < endSec - 0.015) {
      const n = filteredNotes[scan];
      let isTreble: boolean;
      if (lhTracks.has(n.track) && !rhTracks.has(n.track)) {
        isTreble = n.midi >= 64;
      } else if (rhTracks.has(n.track) && !lhTracks.has(n.track)) {
        isTreble = n.midi >= 55;
      } else {
        isTreble = n.midi >= 60;
      }
      if (isTreble) trebleNotes.push(n);
      else bassNotes.push(n);
      scan++;
    }

    const trebleSlots = quantizeStaffNotes(trebleNotes, startSec, endSec, totalSteps);
    const bassSlots = quantizeStaffNotes(bassNotes, startSec, endSec, totalSteps);

    const maxDensity = Math.max(
      trebleSlots.filter((s) => !s.isRest).length,
      bassSlots.filter((s) => !s.isRest).length,
      2
    );
    // Breathable modern horizontal measure spacing (auto-expanded later if VexFlow needs more room)
    const width = Math.round(Math.max(220, Math.min(620, 96 + maxDensity * 38)));

    measures.push({
      bar: barStarts[i].bar,
      index: i,
      startSec,
      endSec,
      numBeats,
      beatValue,
      width,
      contentStartX: 16,
      contentEndX: width - 14,
      trebleSlots,
      bassSlots,
    });
  }

  return measures;
}

/**
 * Computes crisp, mobile-legible Grand Staff vertical coordinates matching both
 * pinned left clef header canvas and scrolling measure canvases identically.
 */
export function computeGrandStaffGeometry(height: number) {
  const safeH = Math.max(175, height);
  const spacing = Math.max(7.0, Math.min(10.5, safeH * 0.043));
  const staffHeight = spacing * 4;
  const gap = spacing * 4.35;
  const totalH = staffHeight * 2 + gap;
  const trebleY = Math.max(22, Math.round((safeH - totalH) * 0.44));
  const bassY = Math.round(trebleY + staffHeight + gap);
  return { trebleY, bassY, spacing, staffHeight };
}

let fontsReadyPromise: Promise<void> | null = null;

export function ensureScoreFontsReady(): Promise<void> {
  if (!fontsReadyPromise) {
    fontsReadyPromise = (async () => {
      try {
        await VexFlow.loadFonts('Bravura', 'Academico');
      } catch {
        // Fallback when bundled font loader is already registered
      }
      if (typeof document !== 'undefined' && 'fonts' in document) {
        try {
          await Promise.all([
            document.fonts.load('24px Bravura'),
            document.fonts.load('600 12px Academico'),
          ]);
          await document.fonts.ready;
        } catch {
          // ignore
        }
      }
    })();
  }
  return fontsReadyPromise;
}

/**
 * Renders the pinned left Grand Staff header panel (Brace + Treble Clef + Bass Clef + Time Signature)
 * using genuine VexFlow 5 Bravura SMuFL glyphs.
 */
export function renderPinnedScoreHeader(
  width: number,
  height: number,
  dpr: number,
  timeSig: string
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const ctx2d = canvas.getContext('2d');
  if (!ctx2d) return canvas;

  const { trebleY, bassY, spacing } = computeGrandStaffGeometry(height);
  const renderer = new Renderer(canvas, Renderer.Backends.CANVAS);
  const vfCtx = renderer.getContext();
  // VexFlow 5 CanvasContext.resize(w, h, dpr) sets backing resolution AND applies scale(dpr, dpr) internally.
  (vfCtx as unknown as { resize: (w: number, h: number, dpr?: number) => void }).resize(
    width,
    height,
    dpr
  );

  // Crisp pure white modern paper background
  vfCtx.setFillStyle('#ffffff');
  vfCtx.fillRect(0, 0, width, height);

  const staveX = 20;
  const staveW = Math.max(58, width - staveX);

  const staveConfig = {
    spacingBetweenLinesPx: spacing,
    leftBar: false,
    rightBar: false,
    fillStyle: '#0f172a',
    strokeStyle: '#64748b',
  };

  const trebleStave = new Stave(staveX, trebleY, staveW, staveConfig);
  trebleStave.addClef('treble').addTimeSignature(timeSig);
  trebleStave.setStyle({ strokeStyle: '#64748b', fillStyle: '#0f172a', lineWidth: 1 });
  trebleStave.setContext(vfCtx).draw();

  const bassStave = new Stave(staveX, bassY, staveW, staveConfig);
  bassStave.addClef('bass').addTimeSignature(timeSig);
  bassStave.setStyle({ strokeStyle: '#64748b', fillStyle: '#0f172a', lineWidth: 1 });
  bassStave.setContext(vfCtx).draw();

  // Authentic Bravura curly grand brace + crisp left barline
  vfCtx.setStrokeStyle('#0f172a');
  vfCtx.setFillStyle('#0f172a');
  const brace = new StaveConnector(trebleStave, bassStave);
  brace.setType(StaveConnector.type.BRACE);
  brace.setContext(vfCtx).draw();

  vfCtx.setStrokeStyle('#475569');
  const leftLine = new StaveConnector(trebleStave, bassStave);
  leftLine.setType(StaveConnector.type.SINGLE_LEFT);
  leftLine.setContext(vfCtx).draw();

  return canvas;
}

function buildVoiceForSlots(
  slots: QuantizedSlot[],
  clef: 'treble' | 'bass',
  numBeats: number,
  beatValue: number
): { voice: Voice; notes: StaveNote[]; slotByNote: Map<StaveNote, QuantizedSlot> } {
  const voice = new Voice({ numBeats, beatValue }).setMode(Voice.Mode.SOFT);
  const notes: StaveNote[] = [];
  const slotByNote = new Map<StaveNote, QuantizedSlot>();
  // Track active accidentals per diatonic pitch in this measure (textbook modern notation)
  const accidentalState = new Map<string, string | null>();

  for (const slot of slots) {
    const parts = decomposeSteps(slot.stepLen);
    const pick = parts[0] || { steps: 1, dur: '16', dots: 0 };
    const dotSuffix = pick.dots > 0 ? 'd' : '';

    if (slot.isRest || slot.midis.length === 0) {
      const restKey = clef === 'treble' ? 'b/4' : 'd/3';
      const restNote = new StaveNote({
        keys: [restKey],
        duration: `${pick.dur}${dotSuffix}r`,
        clef,
      });
      restNote.setStyle({ fillStyle: '#64748b', strokeStyle: '#64748b' });
      if (pick.dots > 0) {
        try {
          Dot.buildAndAttach([restNote], { all: true });
        } catch {
          // ignore
        }
      }
      notes.push(restNote);
      slotByNote.set(restNote, slot);
      continue;
    }

    const mapped = slot.midis.map(midiToVexKey);
    const staveNote = new StaveNote({
      keys: mapped.map((m) => m.key),
      duration: `${pick.dur}${dotSuffix}`,
      clef,
      autoStem: true,
    });
    staveNote.setStyle({ fillStyle: '#0f172a', strokeStyle: '#0f172a' });

    if (pick.dots > 0) {
      try {
        Dot.buildAndAttach([staveNote], { all: true });
      } catch {
        // ignore
      }
    }

    mapped.forEach((m, idx) => {
      const diatonicKey = `${m.letter}${m.octave}`;
      const prevAcc = accidentalState.get(diatonicKey) ?? null;
      if (m.accidental && prevAcc !== m.accidental) {
        staveNote.addModifier(new Accidental(m.accidental), idx);
        accidentalState.set(diatonicKey, m.accidental);
      } else if (!m.accidental && prevAcc !== null) {
        staveNote.addModifier(new Accidental('n'), idx);
        accidentalState.set(diatonicKey, null);
      }
    });

    notes.push(staveNote);
    slotByNote.set(staveNote, slot);
  }

  voice.addTickables(notes);
  return { voice, notes, slotByNote };
}

/**
 * Renders a single modern Grand Staff measure onto a high-DPI offscreen canvas
 * using VexFlow 5 Bravura glyphs, automatic beaming, rests, accidentals, and
 * vertically aligned Treble/Bass voices.
 */
export function renderMeasureBitmap(
  meta: EngravedMeasureMeta,
  height: number,
  dpr: number
): RenderedMeasureBitmap {
  const canvas = document.createElement('canvas');
  const ctx2d = canvas.getContext('2d');
  if (!ctx2d) {
    return {
      canvas,
      width: meta.width,
      height,
      contentStartX: meta.contentStartX,
      contentEndX: meta.contentEndX,
      hits: [],
    };
  }

  const { trebleY, bassY, spacing } = computeGrandStaffGeometry(height);

  const trebleBuilt = buildVoiceForSlots(meta.trebleSlots, 'treble', meta.numBeats, meta.beatValue);
  const bassBuilt = buildVoiceForSlots(meta.bassSlots, 'bass', meta.numBeats, meta.beatValue);

  // Measure actual minimum required width so dense chords/accidentals NEVER clip or overflow
  let renderWidth = meta.width;
  try {
    const preFmt = new Formatter()
      .joinVoices([trebleBuilt.voice])
      .joinVoices([bassBuilt.voice]);
    const minNeeded = preFmt.preCalculateMinTotalWidth([trebleBuilt.voice, bassBuilt.voice]);
    if (Number.isFinite(minNeeded) && minNeeded + 36 > renderWidth) {
      renderWidth = Math.min(920, Math.ceil(minNeeded + 36));
    }
  } catch {
    // Keep estimated meta.width
  }

  const renderer = new Renderer(canvas, Renderer.Backends.CANVAS);
  const vfCtx = renderer.getContext();
  // VexFlow 5 CanvasContext.resize(w, h, dpr) sets backing resolution AND applies scale(dpr, dpr) internally.
  (vfCtx as unknown as { resize: (w: number, h: number, dpr?: number) => void }).resize(
    renderWidth,
    height,
    dpr
  );

  // Pure bright modern sheet background
  vfCtx.setFillStyle('#ffffff');
  vfCtx.fillRect(0, 0, renderWidth, height);

  const staveConfig = {
    spacingBetweenLinesPx: spacing,
    leftBar: false,
    rightBar: true,
    fillStyle: '#0f172a',
    strokeStyle: '#64748b',
  };

  const trebleStave = new Stave(0, trebleY, renderWidth, staveConfig);
  trebleStave.setStyle({ strokeStyle: '#64748b', fillStyle: '#0f172a', lineWidth: 1 });
  trebleStave.setContext(vfCtx).draw();

  const bassStave = new Stave(0, bassY, renderWidth, staveConfig);
  bassStave.setStyle({ strokeStyle: '#64748b', fillStyle: '#0f172a', lineWidth: 1 });
  bassStave.setContext(vfCtx).draw();

  // Crisp right connecting barline across grand staff
  vfCtx.setStrokeStyle('#475569');
  const rightConn = new StaveConnector(trebleStave, bassStave);
  rightConn.setType(StaveConnector.type.SINGLE_RIGHT);
  rightConn.setContext(vfCtx).draw();

  // Crisp measure number
  ctx2d.save();
  ctx2d.fillStyle = '#475569';
  ctx2d.font = '700 11px ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx2d.textBaseline = 'bottom';
  ctx2d.fillText(String(meta.bar), 6, trebleY - 5);
  ctx2d.restore();

  const formatWidth = Math.max(96, renderWidth - 30);

  // Attach staves explicitly so TickContext / coordinates are always initialized
  trebleBuilt.voice.setStave(trebleStave);
  bassBuilt.voice.setStave(bassStave);

  let trebleBeams: Beam[] = [];
  let bassBeams: Beam[] = [];

  try {
    new Formatter()
      .joinVoices([trebleBuilt.voice])
      .joinVoices([bassBuilt.voice])
      .format([trebleBuilt.voice, bassBuilt.voice], formatWidth, { alignRests: true });

    try {
      trebleBeams = Beam.generateBeams(trebleBuilt.notes, { beamRests: false });
    } catch {
      trebleBeams = [];
    }
    try {
      bassBeams = Beam.generateBeams(bassBuilt.notes, { beamRests: false });
    } catch {
      bassBeams = [];
    }

    trebleBuilt.voice.draw(vfCtx, trebleStave);
    bassBuilt.voice.draw(vfCtx, bassStave);
    trebleBeams.forEach((b) => {
      try { b.setContext(vfCtx).draw(); } catch { /* ignore */ }
    });
    bassBeams.forEach((b) => {
      try { b.setContext(vfCtx).draw(); } catch { /* ignore */ }
    });
  } catch {
    // Rock-solid per-voice formatting fallback so a measure NEVER renders blank white!
    try {
      new Formatter().joinVoices([trebleBuilt.voice]).format([trebleBuilt.voice], formatWidth);
      trebleBuilt.voice.draw(vfCtx, trebleStave);
    } catch {
      // ignore
    }
    try {
      new Formatter().joinVoices([bassBuilt.voice]).format([bassBuilt.voice], formatWidth);
      bassBuilt.voice.draw(vfCtx, bassStave);
    } catch {
      // ignore
    }
  }

  // Record exact rendered notehead coordinates for glowing active-note playback cursor
  const hits: MeasureHitNote[] = [];
  const headCenterOffset = Math.max(4.5, spacing * 0.62);
  const collectHits = (
    built: ReturnType<typeof buildVoiceForSlots>,
    staff: 'treble' | 'bass'
  ) => {
    for (const note of built.notes) {
      const slot = built.slotByNote.get(note);
      if (!slot || slot.isRest) continue;
      let xs: number[] = [];
      let ys: number[] = [];
      try {
        const baseX = note.getAbsoluteX() + headCenterOffset;
        ys = note.getYs();
        xs = ys.map(() => baseX);
      } catch {
        continue;
      }
      slot.midis.forEach((midi, idx) => {
        hits.push({
          midi,
          startSec: slot.startSec,
          endSec: slot.endSec,
          x: xs[idx] ?? xs[0] ?? 20,
          y: ys[idx] ?? ys[0] ?? (staff === 'treble' ? trebleY + spacing * 2 : bassY + spacing * 2),
          staff,
          track: slot.tracks[idx] ?? 0,
        });
      });
    }
  };

  collectHits(trebleBuilt, 'treble');
  collectHits(bassBuilt, 'bass');

  let contentStartX = 16;
  const contentEndX = renderWidth - 14;
  if (hits.length > 0) {
    const firstTreble = trebleBuilt.notes[0];
    if (firstTreble) {
      try {
        contentStartX = Math.max(10, Math.min(38, firstTreble.getAbsoluteX() + headCenterOffset - 4));
      } catch {
        // keep default
      }
    }
  }

  return {
    canvas,
    width: renderWidth,
    height,
    contentStartX,
    contentEndX,
    hits,
  };
}
