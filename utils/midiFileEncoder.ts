import { ParsedPianoMidi } from './midiPianoParser';

function writeUint32BE(out: number[], value: number) {
  out.push(
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff
  );
}

function writeUint16BE(out: number[], value: number) {
  out.push((value >>> 8) & 0xff, value & 0xff);
}

function writeVLQ(out: number[], value: number) {
  const safe = Math.max(0, Math.round(value));
  let buffer = safe & 0x7f;
  let remaining = safe >>> 7;
  const bytes: number[] = [buffer];
  while (remaining > 0) {
    bytes.push((remaining & 0x7f) | 0x80);
    remaining >>>= 7;
  }
  for (let i = bytes.length - 1; i >= 0; i--) {
    out.push(bytes[i]);
  }
}

function encodeUtf8Bytes(text: string): number[] {
  const encoder = new TextEncoder();
  return Array.from(encoder.encode(text));
}

function makeTrackChunk(events: { tick: number; order: number; data: number[] }[]): number[] {
  events.sort((a, b) => {
    if (a.tick !== b.tick) return a.tick - b.tick;
    return a.order - b.order;
  });

  const body: number[] = [];
  let lastTick = 0;

  for (const ev of events) {
    const safeTick = Math.max(lastTick, Math.round(ev.tick));
    writeVLQ(body, safeTick - lastTick);
    for (let i = 0; i < ev.data.length; i++) {
      body.push(ev.data[i]);
    }
    lastTick = safeTick;
  }

  // End of Track meta event (00 FF 2F 00)
  body.push(0x00, 0xff, 0x2f, 0x00);

  const chunk: number[] = [0x4d, 0x54, 0x72, 0x6b]; // "MTrk"
  writeUint32BE(chunk, body.length);
  for (let i = 0; i < body.length; i++) {
    chunk.push(body[i]);
  }
  return chunk;
}

/**
 * Encodes a ParsedPianoMidi back into a standards-compliant Standard MIDI File (SMF Format 1).
 * Preserves PPQN, tempo map, time signatures, track names, sustain/soft pedals (CC#64/66/67),
 * and note-on/note-off events with exact ticks and velocities.
 */
export function encodeMidiFile(midi: ParsedPianoMidi): Uint8Array {
  const ticksPerBeat = Math.max(24, Math.min(32767, Math.round(midi.ticksPerBeat || 480)));

  // Track 0: Conductor / Meta track (Time Signatures + Tempo Map)
  const metaEvents: { tick: number; order: number; data: number[] }[] = [];

  const titleBytes = encodeUtf8Bytes(midi.fileName.replace(/\.(mid|midi)$/i, ''));
  if (titleBytes.length > 0) {
    const evData = [0xff, 0x03];
    writeVLQ(evData, titleBytes.length);
    evData.push(...titleBytes);
    metaEvents.push({ tick: 0, order: 0, data: evData });
  }

  for (const ts of midi.timeSignatures) {
    const denomExp = Math.max(0, Math.round(Math.log2(Math.max(1, ts.denominator))));
    metaEvents.push({
      tick: ts.tick,
      order: 1,
      data: [0xff, 0x58, 0x04, ts.numerator & 0xff, denomExp & 0xff, 24, 8],
    });
  }

  if (midi.timeSignatures.length === 0) {
    metaEvents.push({
      tick: 0,
      order: 1,
      data: [0xff, 0x58, 0x04, 4, 2, 24, 8],
    });
  }

  for (const tp of midi.tempoPoints) {
    const us = Math.max(100000, Math.min(0xffffff, Math.round(tp.microsecondsPerBeat)));
    metaEvents.push({
      tick: tp.tick,
      order: 2,
      data: [0xff, 0x51, 0x03, (us >>> 16) & 0xff, (us >>> 8) & 0xff, us & 0xff],
    });
  }

  if (midi.tempoPoints.length === 0) {
    const us = 500000; // 120 BPM
    metaEvents.push({
      tick: 0,
      order: 2,
      data: [0xff, 0x51, 0x03, (us >>> 16) & 0xff, (us >>> 8) & 0xff, us & 0xff],
    });
  }

  const tracksData: number[][] = [makeTrackChunk(metaEvents)];

  // Collect note + pedal track indices
  const trackMetaMap = new Map(midi.tracks.map((t) => [t.index, t]));
  const trackIndicesSet = new Set<number>();
  for (const t of midi.tracks) trackIndicesSet.add(t.index);
  for (const n of midi.notes) trackIndicesSet.add(n.track);
  for (const cc of midi.pedalEvents) trackIndicesSet.add(cc.track);

  const sortedTrackIndices = Array.from(trackIndicesSet).sort((a, b) => a - b);

  sortedTrackIndices.forEach((trIdx, seqIdx) => {
    const events: { tick: number; order: number; data: number[] }[] = [];
    const info = trackMetaMap.get(trIdx);
    const trName = info?.name || `Track ${seqIdx + 1}`;
    const nameBytes = encodeUtf8Bytes(trName);
    if (nameBytes.length > 0) {
      const evData = [0xff, 0x03];
      writeVLQ(evData, nameBytes.length);
      evData.push(...nameBytes);
      events.push({ tick: 0, order: 0, data: evData });
    }

    // Track notes
    let defaultChannel = seqIdx === 9 ? 0 : seqIdx % 16;
    const trNotes = midi.notes.filter((n) => n.track === trIdx);
    if (trNotes.length > 0) {
      defaultChannel = trNotes[0].channel & 0x0f;
      // Assign Acoustic Grand Piano (Program 0) on melodic channels
      if (defaultChannel !== 9) {
        events.push({
          tick: 0,
          order: 1,
          data: [0xc0 | defaultChannel, 0x00],
        });
      }
    }

    for (const n of trNotes) {
      const ch = n.channel & 0x0f;
      const pitch = Math.max(0, Math.min(127, Math.round(n.midi)));
      const vel = Math.max(1, Math.min(127, Math.round(n.velocity)));
      const startTick = Math.max(0, Math.round(n.startTick));
      const endTick = Math.max(startTick + 1, Math.round(n.endTick));

      events.push({
        tick: startTick,
        order: 3,
        data: [0x90 | ch, pitch, vel],
      });
      events.push({
        tick: endTick,
        order: 2,
        data: [0x80 | ch, pitch, 0x00],
      });
    }

    // Track pedal CC events (#64 sustain, #66 sostenuto, #67 soft)
    const trPedals = midi.pedalEvents.filter((cc) => cc.track === trIdx);
    for (const cc of trPedals) {
      const ch = cc.channel & 0x0f;
      const ctrl = Math.max(0, Math.min(127, Math.round(cc.controller)));
      const val = Math.max(0, Math.min(127, Math.round(cc.value)));
      events.push({
        tick: Math.max(0, Math.round(cc.tick)),
        order: 1,
        data: [0xb0 | ch, ctrl, val],
      });
    }

    if (trNotes.length > 0 || trPedals.length > 0) {
      tracksData.push(makeTrackChunk(events));
    }
  });

  // Assemble SMF header "MThd"
  const out: number[] = [0x4d, 0x54, 0x68, 0x64];
  writeUint32BE(out, 6);
  writeUint16BE(out, 1); // Format 1 (multi-track)
  writeUint16BE(out, tracksData.length);
  writeUint16BE(out, ticksPerBeat);

  for (const tr of tracksData) {
    for (let i = 0; i < tr.length; i++) {
      out.push(tr[i]);
    }
  }

  return new Uint8Array(out);
}

/**
 * Triggers a browser download of a ParsedPianoMidi as a valid `.mid` file.
 */
export function downloadMidiFile(midi: ParsedPianoMidi, overrideFileName?: string): void {
  const bytes = encodeMidiFile(midi);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([buffer], { type: 'audio/midi' });
  const url = URL.createObjectURL(blob);

  let name = (overrideFileName || midi.fileName || 'piano.mid').trim();
  if (!name.toLowerCase().endsWith('.mid') && !name.toLowerCase().endsWith('.midi')) {
    name += '.mid';
  }

  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}
