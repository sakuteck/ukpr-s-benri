import { createDemoMidiComposition } from './demoPianoCompositions';

export interface MidiTempoPoint {
  tick: number;
  timeSec: number;
  microsecondsPerBeat: number;
  bpm: number;
}

export interface MidiTimeSignaturePoint {
  tick: number;
  timeSec: number;
  numerator: number;
  denominator: number;
}

export interface MidiBarBeatMarker {
  bar: number;
  beat: number;
  tick: number;
  timeSec: number;
  isBarStart: boolean;
}

export interface MidiPedalSegment {
  startSec: number;
  endSec: number;
  channel: number;
  value: number;
}

export interface MidiControlEvent {
  tick: number;
  timeSec: number;
  track: number;
  channel: number;
  controller: number;
  value: number;
}

export interface MidiNote {
  id: number;
  midi: number; // 0-127
  name: string; // e.g. "C4"
  velocity: number; // 1-127
  startTick: number;
  endTick: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  track: number;
  channel: number;
  isDrum: boolean;
}

export interface MidiTrackInfo {
  index: number;
  name: string;
  noteCount: number;
  isDrumOnly: boolean;
  color: string;
}

export interface ParsedPianoMidi {
  fileName: string;
  format: number;
  ticksPerBeat: number;
  durationSec: number;
  totalTicks: number;
  notes: MidiNote[];
  tracks: MidiTrackInfo[];
  tempoPoints: MidiTempoPoint[];
  timeSignatures: MidiTimeSignaturePoint[];
  pedalEvents: MidiControlEvent[]; // CC #64, #66, #67
  pedalSegments: MidiPedalSegment[]; // CC #64 held intervals
  barMarkers: MidiBarBeatMarker[];
  minMidi: number;
  maxMidi: number;
  initialBpm: number;
  initialTimeSig: string;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Authentic GarageBand / Logic-inspired vibrant track palette
export const TRACK_COLORS = [
  '#22c55e', // Emerald Green (GarageBand Classic Piano Track)
  '#38bdf8', // Sky Blue
  '#f59e0b', // Warm Amber
  '#a78bfa', // Soft Violet
  '#fb7185', // Rose Coral
  '#2dd4bf', // Teal
  '#f472b6', // Pink
  '#facc15', // Gold
];

export function midiNumberToName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  const pitch = NOTE_NAMES[((midi % 12) + 12) % 12];
  return `${pitch}${octave}`;
}

export function isBlackKey(midi: number): boolean {
  const pc = ((midi % 12) + 12) % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}

function decodeMidiString(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return utf8.replace(/\0/g, '').trim();
  } catch {
    try {
      const sjis = new TextDecoder('shift-jis', { fatal: false }).decode(bytes);
      return sjis.replace(/\0/g, '').trim();
    } catch {
      return Array.from(bytes)
        .filter((b) => b >= 32 && b < 127)
        .map((b) => String.fromCharCode(b))
        .join('')
        .trim();
    }
  }
}

interface RawEvent {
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

export function parseMidiBuffer(buffer: ArrayBuffer, fileName = 'untitled.mid'): ParsedPianoMidi {
  const view = new DataView(buffer);
  if (view.byteLength < 14) {
    throw new Error('ファイルサイズが小さすぎるためMIDIとして読み込めません。');
  }

  const headerSig = view.getUint32(0);
  if (headerSig !== 0x4d546864) {
    throw new Error('有効なStandard MIDI File (MThdヘッダー) ではありません。');
  }

  const headerLength = view.getUint32(4);
  if (headerLength < 6) {
    throw new Error('MIDIヘッダー長が不正です。');
  }

  const format = view.getUint16(8);
  const numTracks = view.getUint16(10);
  const division = view.getUint16(12);

  // Convert SMPTE division cleanly if present, otherwise standard PPQN
  let ticksPerBeat = 480;
  let smpteTicksPerSec: number | null = null;
  if (division & 0x8000) {
    const fpsRaw = (division >> 8) & 0xff;
    const signedFps = fpsRaw > 127 ? fpsRaw - 256 : fpsRaw;
    const fps = Math.abs(signedFps) === 29 ? 29.97 : Math.abs(signedFps) || 25;
    const ticksPerFrame = division & 0xff || 40;
    smpteTicksPerSec = fps * ticksPerFrame;
    ticksPerBeat = Math.round(smpteTicksPerSec * 0.5); // Assume 120 BPM equivalence for grid
  } else {
    ticksPerBeat = Math.max(1, division & 0x7fff);
  }

  let offset = 8 + headerLength;
  const rawEvents: RawEvent[] = [];
  const trackNames = new Map<number, string>();
  let orderCounter = 0;
  let maxTrackTick = 0;

  const readUint8 = (endLimit: number): number => {
    if (offset >= endLimit || offset >= view.byteLength) {
      throw new Error('トラックチャンクの終端に予期せず到達しました。');
    }
    return view.getUint8(offset++);
  };

  const readVLQ = (endLimit: number): number => {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const b = readUint8(endLimit);
      value = (value << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) return value;
    }
    return value;
  };

  let trackIdx = 0;
  while (offset + 8 <= view.byteLength && trackIdx < Math.max(numTracks, 128)) {
    const chunkSig = view.getUint32(offset);
    const chunkLen = view.getUint32(offset + 4);
    offset += 8;

    const chunkEnd = Math.min(offset + chunkLen, view.byteLength);

    if (chunkSig !== 0x4d54726b) {
      // Skip non-MTrk chunks cleanly per SMF spec
      offset = chunkEnd;
      continue;
    }

    let tick = 0;
    let runningStatus: number | null = null;

    while (offset < chunkEnd) {
      let delta = 0;
      try {
        delta = readVLQ(chunkEnd);
      } catch {
        break;
      }
      tick += delta;
      if (tick > maxTrackTick) maxTrackTick = tick;

      if (offset >= chunkEnd) break;
      let status = view.getUint8(offset++);

      if (status < 0x80) {
        if (runningStatus === null) {
          // Malformed running status; try continuing gracefully
          continue;
        }
        status = runningStatus;
        offset--;
      } else if (status >= 0x80 && status <= 0xef) {
        runningStatus = status;
      } else {
        // Real-time / System / Meta messages clear or bypass running status
        if (status === 0xf0 || status === 0xf7 || status === 0xff) {
          runningStatus = null;
        }
      }

      if (status === 0xff) {
        if (offset >= chunkEnd) break;
        const metaType = view.getUint8(offset++);
        let metaLen = 0;
        try {
          metaLen = readVLQ(chunkEnd);
        } catch {
          break;
        }
        const metaEnd = Math.min(offset + metaLen, chunkEnd);
        const metaBytes = new Uint8Array(
          view.buffer,
          view.byteOffset + offset,
          Math.max(0, metaEnd - offset)
        );
        offset = metaEnd;

        if (metaType === 0x03 && !trackNames.has(trackIdx)) {
          const decoded = decodeMidiString(metaBytes);
          if (decoded) trackNames.set(trackIdx, decoded);
        } else if (metaType === 0x51 && metaBytes.length >= 3) {
          const uspb = (metaBytes[0] << 16) | (metaBytes[1] << 8) | metaBytes[2];
          if (uspb > 0) {
            rawEvents.push({
              tick,
              order: orderCounter++,
              track: trackIdx,
              kind: 'tempo',
              microsecondsPerBeat: uspb,
            });
          }
        } else if (metaType === 0x58 && metaBytes.length >= 2) {
          const numerator = Math.max(1, metaBytes[0]);
          const denominator = Math.pow(2, metaBytes[1]);
          rawEvents.push({
            tick,
            order: orderCounter++,
            track: trackIdx,
            kind: 'timesig',
            numerator,
            denominator,
          });
        } else if (metaType === 0x2f) {
          // End of Track
          break;
        }
      } else if (status === 0xf0 || status === 0xf7) {
        let sysexLen = 0;
        try {
          sysexLen = readVLQ(chunkEnd);
        } catch {
          break;
        }
        offset = Math.min(offset + sysexLen, chunkEnd);
      } else {
        const high = status & 0xf0;
        const channel = status & 0x0f;

        if (high === 0x80 || high === 0x90) {
          if (offset + 2 > chunkEnd) break;
          const note = view.getUint8(offset++) & 0x7f;
          const vel = view.getUint8(offset++) & 0x7f;
          rawEvents.push({
            tick,
            order: orderCounter++,
            track: trackIdx,
            kind: high === 0x90 && vel > 0 ? 'note_on' : 'note_off',
            channel,
            note,
            velocity: vel,
          });
        } else if (high === 0xa0) {
          offset = Math.min(offset + 2, chunkEnd);
        } else if (high === 0xb0) {
          if (offset + 2 > chunkEnd) break;
          const controller = view.getUint8(offset++) & 0x7f;
          const value = view.getUint8(offset++) & 0x7f;
          rawEvents.push({
            tick,
            order: orderCounter++,
            track: trackIdx,
            kind: 'cc',
            channel,
            controller,
            value,
          });
        } else if (high === 0xc0 || high === 0xd0) {
          offset = Math.min(offset + 1, chunkEnd);
        } else if (high === 0xe0) {
          offset = Math.min(offset + 2, chunkEnd);
        }
      }
    }

    offset = chunkEnd;
    trackIdx++;
  }

  return buildParsedMidi({
    fileName,
    format,
    ticksPerBeat,
    smpteTicksPerSec,
    rawEvents,
    trackNames,
    totalTracks: trackIdx,
    maxTrackTick,
  });
}

function buildParsedMidi(params: {
  fileName: string;
  format: number;
  ticksPerBeat: number;
  smpteTicksPerSec: number | null;
  rawEvents: RawEvent[];
  trackNames: Map<number, string>;
  totalTracks: number;
  maxTrackTick: number;
}): ParsedPianoMidi {
  const { fileName, format, ticksPerBeat, smpteTicksPerSec, rawEvents, trackNames, totalTracks, maxTrackTick } = params;

  // Sort chronologically by tick, preserving event priority (tempo/timesig/note_off before note_on at same tick)
  const kindPriority: Record<RawEvent['kind'], number> = {
    tempo: 0,
    timesig: 1,
    track_name: 2,
    note_off: 3,
    cc: 4,
    note_on: 5,
  };

  rawEvents.sort((a, b) => {
    if (a.tick !== b.tick) return a.tick - b.tick;
    if (kindPriority[a.kind] !== kindPriority[b.kind]) {
      return kindPriority[a.kind] - kindPriority[b.kind];
    }
    return a.order - b.order;
  });

  // 1. Build piecewise-linear Tempo Map
  const tempoPoints: MidiTempoPoint[] = [];
  if (smpteTicksPerSec) {
    tempoPoints.push({
      tick: 0,
      timeSec: 0,
      microsecondsPerBeat: 500000,
      bpm: 120,
    });
  } else {
    let curTempo = 500000; // Default 120 BPM
    let curTick = 0;
    let curSec = 0;

    const rawTempos = rawEvents.filter((e) => e.kind === 'tempo' && e.microsecondsPerBeat);
    if (rawTempos.length === 0 || rawTempos[0].tick > 0) {
      tempoPoints.push({
        tick: 0,
        timeSec: 0,
        microsecondsPerBeat: 500000,
        bpm: 120,
      });
    }

    for (const ev of rawTempos) {
      const nextUspb = ev.microsecondsPerBeat!;
      const dt = ev.tick - curTick;
      if (dt > 0) {
        curSec += (dt * curTempo) / (1_000_000 * ticksPerBeat);
        curTick = ev.tick;
      }
      curTempo = nextUspb;
      const bpm = Math.round((60_000_000 / curTempo) * 100) / 100;

      // Replace if identical tick
      const last = tempoPoints[tempoPoints.length - 1];
      if (last && last.tick === ev.tick) {
        last.microsecondsPerBeat = curTempo;
        last.bpm = bpm;
      } else {
        tempoPoints.push({
          tick: ev.tick,
          timeSec: curSec,
          microsecondsPerBeat: curTempo,
          bpm,
        });
      }
    }
  }

  const tickToSec = (tick: number): number => {
    if (smpteTicksPerSec) {
      return tick / smpteTicksPerSec;
    }
    // Binary search last tempoPoint <= tick
    let lo = 0;
    let hi = tempoPoints.length - 1;
    let idx = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (tempoPoints[mid].tick <= tick) {
        idx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    const seg = tempoPoints[idx];
    const dt = tick - seg.tick;
    return seg.timeSec + (dt * seg.microsecondsPerBeat) / (1_000_000 * ticksPerBeat);
  };

  // 2. Build Time Signature Map
  const timeSignatures: MidiTimeSignaturePoint[] = [];
  const rawTimeSigs = rawEvents.filter((e) => e.kind === 'timesig');
  if (rawTimeSigs.length === 0 || rawTimeSigs[0].tick > 0) {
    timeSignatures.push({
      tick: 0,
      timeSec: 0,
      numerator: 4,
      denominator: 4,
    });
  }
  for (const ev of rawTimeSigs) {
    const num = ev.numerator || 4;
    const den = ev.denominator || 4;
    const last = timeSignatures[timeSignatures.length - 1];
    if (last && last.tick === ev.tick) {
      last.numerator = num;
      last.denominator = den;
    } else {
      timeSignatures.push({
        tick: ev.tick,
        timeSec: tickToSec(ev.tick),
        numerator: num,
        denominator: den,
      });
    }
  }

  // 3. Pair Note On/Off precisely (FIFO per track+channel+note, fallback channel+note)
  interface OpenNote {
    id: number;
    midi: number;
    velocity: number;
    startTick: number;
    startSec: number;
    track: number;
    channel: number;
  }

  const openNotes = new Map<string, OpenNote[]>();
  const notes: MidiNote[] = [];
  const pedalEvents: MidiControlEvent[] = [];
  const activeSustainByCh = new Map<number, { startSec: number; value: number }>();
  const pedalSegments: MidiPedalSegment[] = [];
  const trackNoteCounts = new Map<number, number>();
  const trackNonDrumCounts = new Map<number, number>();
  let noteIdCounter = 0;

  for (const ev of rawEvents) {
    const timeSec = tickToSec(ev.tick);
    if (ev.kind === 'note_on') {
      const ch = ev.channel ?? 0;
      const midi = ev.note ?? 60;
      const vel = ev.velocity ?? 80;
      const key = `${ev.track}:${ch}:${midi}`;
      let stack = openNotes.get(key);
      if (!stack) {
        stack = [];
        openNotes.set(key, stack);
      }

      // Close overlapping identical pitch cleanly
      if (stack.length > 0) {
        const prev = stack.shift()!;
        const endSec = Math.max(timeSec, prev.startSec + 0.02);
        notes.push({
          id: prev.id,
          midi: prev.midi,
          name: midiNumberToName(prev.midi),
          velocity: prev.velocity,
          startTick: prev.startTick,
          endTick: Math.max(ev.tick, prev.startTick + 1),
          startSec: prev.startSec,
          endSec,
          durationSec: endSec - prev.startSec,
          track: prev.track,
          channel: prev.channel,
          isDrum: prev.channel === 9,
        });
      }

      const id = noteIdCounter++;
      stack.push({
        id,
        midi,
        velocity: vel,
        startTick: ev.tick,
        startSec: timeSec,
        track: ev.track,
        channel: ch,
      });

      trackNoteCounts.set(ev.track, (trackNoteCounts.get(ev.track) || 0) + 1);
      if (ch !== 9) {
        trackNonDrumCounts.set(ev.track, (trackNonDrumCounts.get(ev.track) || 0) + 1);
      }
    } else if (ev.kind === 'note_off') {
      const ch = ev.channel ?? 0;
      const midi = ev.note ?? 60;
      const exactKey = `${ev.track}:${ch}:${midi}`;
      let stack = openNotes.get(exactKey);

      // Fallback search across tracks on the same channel if multi-track split note_off
      if (!stack || stack.length === 0) {
        for (const [k, s] of openNotes.entries()) {
          if (k.endsWith(`:${ch}:${midi}`) && s.length > 0) {
            stack = s;
            break;
          }
        }
      }

      if (stack && stack.length > 0) {
        const open = stack.shift()!;
        const endTick = Math.max(ev.tick, open.startTick + 1);
        const endSec = Math.max(timeSec, open.startSec + 0.025);
        notes.push({
          id: open.id,
          midi: open.midi,
          name: midiNumberToName(open.midi),
          velocity: open.velocity,
          startTick: open.startTick,
          endTick,
          startSec: open.startSec,
          endSec,
          durationSec: endSec - open.startSec,
          track: open.track,
          channel: open.channel,
          isDrum: open.channel === 9,
        });
      }
    } else if (ev.kind === 'cc') {
      const cc = ev.controller ?? 0;
      const val = ev.value ?? 0;
      const ch = ev.channel ?? 0;
      if (cc === 64 || cc === 66 || cc === 67) {
        pedalEvents.push({
          tick: ev.tick,
          timeSec,
          track: ev.track,
          channel: ch,
          controller: cc,
          value: val,
        });
        if (cc === 64) {
          const prev = activeSustainByCh.get(ch);
          if (val >= 64 && !prev) {
            activeSustainByCh.set(ch, { startSec: timeSec, value: val });
          } else if (val < 64 && prev) {
            if (timeSec > prev.startSec) {
              pedalSegments.push({
                startSec: prev.startSec,
                endSec: timeSec,
                channel: ch,
                value: prev.value,
              });
            }
            activeSustainByCh.delete(ch);
          }
        }
      }
    }
  }

  // Close any dangling notes at end of piece
  const songEndTick = Math.max(
    maxTrackTick,
    notes.reduce((m, n) => Math.max(m, n.endTick), 0),
    ticksPerBeat * 4
  );
  const rawMaxSec = Math.max(
    tickToSec(songEndTick),
    notes.reduce((m, n) => Math.max(m, n.endSec), 0)
  );

  for (const stack of openNotes.values()) {
    for (const open of stack) {
      const endSec = Math.max(rawMaxSec, open.startSec + 0.25);
      notes.push({
        id: open.id,
        midi: open.midi,
        name: midiNumberToName(open.midi),
        velocity: open.velocity,
        startTick: open.startTick,
        endTick: Math.max(songEndTick, open.startTick + 1),
        startSec: open.startSec,
        endSec,
        durationSec: endSec - open.startSec,
        track: open.track,
        channel: open.channel,
        isDrum: open.channel === 9,
      });
    }
  }

  // Close any unclosed sustain pedal segments cleanly
  for (const [ch, seg] of activeSustainByCh.entries()) {
    if (rawMaxSec > seg.startSec) {
      pedalSegments.push({
        startSec: seg.startSec,
        endSec: rawMaxSec,
        channel: ch,
        value: seg.value,
      });
    }
  }

  notes.sort((a, b) => a.startSec - b.startSec || a.midi - b.midi);
  pedalEvents.sort((a, b) => a.timeSec - b.timeSec);
  pedalSegments.sort((a, b) => a.startSec - b.startSec);

  const durationSec = Math.max(rawMaxSec, 1);

  // 4. Build exact Bar & Beat grid markers using Time Signature + Tempo maps
  const barMarkers: MidiBarBeatMarker[] = [];
  const maxGridTick = songEndTick + ticksPerBeat * 4;
  let tsIndex = 0;
  let cursorTick = 0;
  let barNumber = 1;

  while (cursorTick <= maxGridTick && barMarkers.length < 20000) {
    // Advance time signature if applicable at cursorTick
    while (tsIndex + 1 < timeSignatures.length && timeSignatures[tsIndex + 1].tick <= cursorTick) {
      tsIndex++;
    }
    const ts = timeSignatures[tsIndex];
    const beatTicks = Math.max(1, Math.round((ticksPerBeat * 4) / ts.denominator));
    const nextTsTick = tsIndex + 1 < timeSignatures.length ? timeSignatures[tsIndex + 1].tick : Infinity;

    for (let beat = 1; beat <= ts.numerator; beat++) {
      if (cursorTick >= nextTsTick) {
        cursorTick = nextTsTick;
        break;
      }
      if (cursorTick > maxGridTick) break;
      barMarkers.push({
        bar: barNumber,
        beat,
        tick: cursorTick,
        timeSec: tickToSec(cursorTick),
        isBarStart: beat === 1,
      });
      cursorTick += beatTicks;
    }
    barNumber++;
  }

  // 5. Build Track Metadata list (only non-empty note tracks, re-colored sequentially)
  const tracks: MidiTrackInfo[] = [];
  let colorCursor = 0;
  for (let i = 0; i < totalTracks; i++) {
    const count = trackNoteCounts.get(i) || 0;
    if (count === 0) continue;
    const nonDrum = trackNonDrumCounts.get(i) || 0;
    tracks.push({
      index: i,
      name: trackNames.get(i) || `Track ${i + 1}`,
      noteCount: count,
      isDrumOnly: nonDrum === 0,
      color: TRACK_COLORS[colorCursor % TRACK_COLORS.length],
    });
    colorCursor++;
  }

  // Compute melodic note range (excluding drums unless piece is drum-only)
  const melodicNotes = notes.filter((n) => !n.isDrum);
  const rangeSource = melodicNotes.length > 0 ? melodicNotes : notes;
  let minMidi = 48;
  let maxMidi = 84;
  if (rangeSource.length > 0) {
    minMidi = rangeSource.reduce((m, n) => Math.min(m, n.midi), 127);
    maxMidi = rangeSource.reduce((m, n) => Math.max(m, n.midi), 0);
  }

  const initialBpm = tempoPoints[0]?.bpm || 120;
  const firstTs = timeSignatures[0];
  const initialTimeSig = `${firstTs.numerator}/${firstTs.denominator}`;

  return {
    fileName,
    format,
    ticksPerBeat,
    durationSec,
    totalTicks: songEndTick,
    notes,
    tracks,
    tempoPoints,
    timeSignatures,
    pedalEvents,
    pedalSegments,
    barMarkers,
    minMidi: Math.max(21, minMidi),
    maxMidi: Math.min(108, maxMidi),
    initialBpm,
    initialTimeSig,
  };
}

/**
 * Generates expressive concert-grade built-in demonstration piano pieces
 */
export function createDemoMidi(preset: 'prelude' | 'ballad'): ParsedPianoMidi {
  return createDemoMidiComposition(preset, buildParsedMidi);
}
