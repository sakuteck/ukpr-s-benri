export type ExportFormat = 'text' | 'csv' | 'json' | 'yaml' | 'midicsv';

export type StringEncoding = 'utf-8' | 'shift-jis' | 'ascii';

export interface MidiHeader {
  format: number;
  numTracks: number;
  ticksPerBeat: number;
}

export interface MidiEvent {
  id: number;
  tick: number;
  timeSec: number;
  track: number;
  type: string;
  channel?: number;
  note?: number;
  noteName?: string;
  velocity?: number;
  controller?: number;
  value?: number;
  program?: number;
  pitch?: number;
  metaType?: number;
  metaName?: string;
  text?: string;
  data?: Uint8Array;
}

export const CC_NAMES: Record<number, string> = {
  0: 'Bank Select (MSB)',
  1: 'Modulation Wheel (MSB)',
  2: 'Breath Controller',
  4: 'Foot Controller',
  5: 'Portamento Time',
  6: 'Data Entry (MSB)',
  7: 'Channel Volume (MSB)',
  8: 'Balance',
  10: 'Pan',
  11: 'Expression Controller (MSB)',
  32: 'Bank Select (LSB)',
  38: 'Data Entry (LSB)',
  64: 'Damper Pedal On/Off (Sustain)',
  65: 'Portamento On/Off',
  66: 'Sostenuto On/Off',
  67: 'Soft Pedal On/Off',
  68: 'Legato Footswitch',
  69: 'Hold 2',
  91: 'Reverb Send Level',
  93: 'Chorus Send Level',
  120: 'All Sound Off',
  121: 'Reset All Controllers',
  122: 'Local Control On/Off',
  123: 'All Notes Off',
};

export const GM_INSTRUMENTS: string[] = [
  // 0-7: Piano
  'Acoustic Grand Piano', 'Bright Acoustic Piano', 'Electric Grand Piano', 'Honky-tonk Piano', 'Electric Piano 1', 'Electric Piano 2', 'Harpsichord', 'Clavi',
  // 8-15: Chromatic Percussion
  'Celesta', 'Glockenspiel', 'Music Box', 'Vibraphone', 'Marimba', 'Xylophone', 'Tubular Bells', 'Dulcimer',
  // 16-23: Organ
  'Drawbar Organ', 'Percussive Organ', 'Rock Organ', 'Church Organ', 'Reed Organ', 'Accordion', 'Harmonica', 'Tango Accordion',
  // 24-31: Guitar
  'Acoustic Guitar (nylon)', 'Acoustic Guitar (steel)', 'Electric Guitar (jazz)', 'Electric Guitar (clean)', 'Electric Guitar (muted)', 'Overdriven Guitar', 'Distortion Guitar', 'Guitar harmonics',
  // 32-39: Bass
  'Acoustic Bass', 'Electric Bass (finger)', 'Electric Bass (pick)', 'Fretless Bass', 'Slap Bass 1', 'Slap Bass 2', 'Synth Bass 1', 'Synth Bass 2',
  // 40-47: Strings
  'Violin', 'Viola', 'Cello', 'Contrabass', 'Tremolo Strings', 'Pizzicato Strings', 'Orchestral Harp', 'Timpani',
  // 48-55: Ensemble
  'String Ensemble 1', 'String Ensemble 2', 'SynthStrings 1', 'SynthStrings 2', 'Choir Aahs', 'Voice Oohs', 'Synth Voice', 'Orchestra Hit',
  // 56-63: Brass
  'Trumpet', 'Trombone', 'Tuba', 'Muted Trumpet', 'French Horn', 'Brass Section', 'SynthBrass 1', 'SynthBrass 2',
  // 64-71: Reed
  'Soprano Sax', 'Alto Sax', 'Tenor Sax', 'Baritone Sax', 'Oboe', 'English Horn', 'Bassoon', 'Clarinet',
  // 72-79: Pipe
  'Piccolo', 'Flute', 'Recorder', 'Pan Flute', 'Blown Bottle', 'Shakuhachi', 'Whistle', 'Ocarina',
  // 80-87: Synth Lead
  'Lead 1 (square)', 'Lead 2 (sawtooth)', 'Lead 3 (calliope)', 'Lead 4 (chiff)', 'Lead 5 (charang)', 'Lead 6 (voice)', 'Lead 7 (fifths)', 'Lead 8 (bass+lead)',
  // 88-95: Synth Pad
  'Pad 1 (new age)', 'Pad 2 (warm)', 'Pad 3 (polysynth)', 'Pad 4 (choir)', 'Pad 5 (bowed)', 'Pad 6 (metallic)', 'Pad 7 (halo)', 'Pad 8 (sweep)',
  // 96-103: Synth Effects
  'FX 1 (rain)', 'FX 2 (soundtrack)', 'FX 3 (crystal)', 'FX 4 (atmosphere)', 'FX 5 (brightness)', 'FX 6 (goblins)', 'FX 7 (echoes)', 'FX 8 (sci-fi)',
  // 104-111: Ethnic
  'Sitar', 'Banjo', 'Shamisen', 'Koto', 'Kalimba', 'Bag pipe', 'Fiddle', 'Shanai',
  // 112-119: Percussive
  'Tinkle Bell', 'Agogo', 'Steel Drums', 'Woodblock', 'Taiko Drum', 'Melodic Tom', 'Synth Drum', 'Reverse Cymbal',
  // 120-127: Sound Effects
  'Guitar Fret Noise', 'Breath Noise', 'Seashore', 'Bird Tweet', 'Telephone Ring', 'Helicopter', 'Applause', 'Gunshot',
];

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function getNoteName(noteNum: number): string {
  const octave = Math.floor(noteNum / 12) - 1;
  const name = NOTE_NAMES[noteNum % 12];
  return `${name}${octave}`;
}

export function parseMidiHeader(view: DataView): MidiHeader {
  if (view.getUint32(0) !== 0x4D546864) {
    throw new Error('MIDIヘッダー署名(MThd)が見つかりません。これは正しいStandard MIDI File (SMF)ではありません。');
  }

  const headerLength = view.getUint32(4);
  if (headerLength < 6) {
    throw new Error(`不正なヘッダー長さ: ${headerLength}`);
  }

  const format = view.getUint16(8);
  const numTracks = view.getUint16(10);
  const division = view.getUint16(12);

  if (format !== 0 && format !== 1) {
    throw new Error(`サポートされていないMIDIフォーマットです(Format ${format})。Format 0または1のファイルを指定してください。`);
  }

  if (division & 0x8000) {
    throw new Error('SMPTEタイムコードを格納したMIDIファイルは現在サポートされていません。');
  }

  return {
    format,
    numTracks,
    ticksPerBeat: division & 0x7FFF,
  };
}

export function parseMidiEvents(
  view: DataView,
  ticksPerBeat: number,
  encoding: StringEncoding,
  numTracks = 999
): MidiEvent[] {
  let offset = 14;
  const eventsList: MidiEvent[] = [];
  let eventIdCounter = 0;

  const reader = {
    getUint8() {
      if (offset >= view.byteLength) throw new Error('ファイルを読み込み中に予期しないファイルの終端に達しました。');
      return view.getUint8(offset++);
    },
    getBytes(len: number) {
      if (offset + len > view.byteLength) throw new Error('ファイルを読み込み中に予期しないファイルの終端に達しました。');
      const slice = new Uint8Array(view.buffer.slice(view.byteOffset + offset, view.byteOffset + offset + len));
      offset += len;
      return slice;
    },
    readVLQ() {
      let value = 0;
      while (true) {
        const b = this.getUint8();
        value = (value << 7) + (b & 0x7f);
        if (!(b & 0x80)) break;
      }
      return value;
    },
  };

  const textDecoder = new TextDecoder(encoding, { fatal: false, ignoreBOM: true });

  for (let trackIndex = 0; trackIndex < (numTracks || 999); trackIndex++) {
    if (offset >= view.byteLength) break;

    const sig = view.getUint32(offset);
    if (sig !== 0x4D54726B) {
      let found = false;
      for (let searchOffset = offset; searchOffset < view.byteLength - 8; searchOffset++) {
        if (view.getUint32(searchOffset) === 0x4D54726B) {
          offset = searchOffset;
          found = true;
          break;
        }
      }
      if (!found) break;
    }

    offset += 4;
    const trackLength = view.getUint32(offset);
    offset += 4;

    const trackEndOffset = offset + trackLength;
    let tick = 0;
    let runningStatus: number | null = null;

    while (offset < trackEndOffset) {
      const delta = reader.readVLQ();
      tick += delta;

      let status = reader.getUint8();

      if (status < 0x80) {
        if (runningStatus === null) {
          throw new Error(`ステータスバイトの欠損: オフセット ${offset - 1} でランニングステータスが未指定です。`);
        }
        status = runningStatus;
        offset--;
      }

      const highNibble = status & 0xF0;
      const channel = status & 0x0F;

      if (status === 0xFF) {
        const metaType = reader.getUint8();
        const len = reader.readVLQ();
        const metaData = reader.getBytes(len);

        let text = '';
        let metaName = 'Unknown Meta Event';

        switch (metaType) {
          case 0x00:
            metaName = 'Sequence Number';
            text = metaData.length >= 2 ? ((metaData[0] << 8) | metaData[1]).toString() : '';
            break;
          case 0x01:
            metaName = 'Text Event';
            text = textDecoder.decode(metaData);
            break;
          case 0x02:
            metaName = 'Copyright Notice';
            text = textDecoder.decode(metaData);
            break;
          case 0x03:
            metaName = 'Sequence/Track Name';
            text = textDecoder.decode(metaData);
            break;
          case 0x04:
            metaName = 'Instrument Name';
            text = textDecoder.decode(metaData);
            break;
          case 0x05:
            metaName = 'Lyric';
            text = textDecoder.decode(metaData);
            break;
          case 0x06:
            metaName = 'Marker';
            text = textDecoder.decode(metaData);
            break;
          case 0x07:
            metaName = 'Cue Point';
            text = textDecoder.decode(metaData);
            break;
          case 0x20:
            metaName = 'MIDI Channel Prefix';
            text = metaData.length > 0 ? `Channel ${metaData[0]}` : '';
            break;
          case 0x2F:
            metaName = 'End of Track';
            text = '';
            break;
          case 0x51: {
            metaName = 'Set Tempo';
            if (metaData.length >= 3) {
              const tempoVal = (metaData[0] << 16) | (metaData[1] << 8) | metaData[2];
              const bpm = Math.round((60000000 / tempoVal) * 100) / 100;
              text = `${bpm} BPM (${tempoVal} μs/qn)`;
            }
            break;
          }
          case 0x54:
            metaName = 'SMPTE Offset';
            text = Array.from(metaData).map((b) => b.toString().padStart(2, '0')).join(':');
            break;
          case 0x58:
            metaName = 'Time Signature';
            if (metaData.length >= 2) {
              const denom = Math.pow(2, metaData[1]);
              text = `${metaData[0]}/${denom}`;
            }
            break;
          case 0x59: {
            metaName = 'Key Signature';
            if (metaData.length >= 2) {
              const sharpsFlats = metaData[0] > 127 ? metaData[0] - 256 : metaData[0];
              const isMinor = metaData[1] === 1;
              const scale = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'][sharpsFlats + 7] || `${sharpsFlats} sharps/flats`;
              text = `${scale} ${isMinor ? 'Minor' : 'Major'}`;
            }
            break;
          }
          case 0x7F:
            metaName = 'Sequencer Specific';
            text = Array.from(metaData).map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
            break;
          default:
            metaName = `Meta Event (0x${metaType.toString(16).padStart(2, '0').toUpperCase()})`;
            text = Array.from(metaData).map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
            break;
        }

        eventsList.push({
          id: eventIdCounter++,
          tick,
          timeSec: 0,
          track: trackIndex,
          type: 'meta',
          metaType,
          metaName,
          text,
          data: metaData,
        });
      } else if (status === 0xF0 || status === 0xF7) {
        const len = reader.readVLQ();
        const sysexData = reader.getBytes(len);
        eventsList.push({
          id: eventIdCounter++,
          tick,
          timeSec: 0,
          track: trackIndex,
          type: 'sysex',
          data: sysexData,
        });
      } else {
        runningStatus = status;

        if (highNibble === 0x80) {
          const note = reader.getUint8();
          const velocity = reader.getUint8();
          eventsList.push({
            id: eventIdCounter++,
            tick,
            timeSec: 0,
            track: trackIndex,
            type: 'note_off',
            channel,
            note,
            noteName: getNoteName(note),
            velocity,
          });
        } else if (highNibble === 0x90) {
          const note = reader.getUint8();
          const velocity = reader.getUint8();
          eventsList.push({
            id: eventIdCounter++,
            tick,
            timeSec: 0,
            track: trackIndex,
            type: velocity === 0 ? 'note_off' : 'note_on',
            channel,
            note,
            noteName: getNoteName(note),
            velocity,
          });
        } else if (highNibble === 0xA0) {
          const note = reader.getUint8();
          const pressure = reader.getUint8();
          eventsList.push({
            id: eventIdCounter++,
            tick,
            timeSec: 0,
            track: trackIndex,
            type: 'poly_pressure',
            channel,
            note,
            noteName: getNoteName(note),
            value: pressure,
          });
        } else if (highNibble === 0xB0) {
          const ctrl = reader.getUint8();
          const val = reader.getUint8();
          eventsList.push({
            id: eventIdCounter++,
            tick,
            timeSec: 0,
            track: trackIndex,
            type: 'cc',
            channel,
            controller: ctrl,
            value: val,
          });
        } else if (highNibble === 0xC0) {
          const prog = reader.getUint8();
          eventsList.push({
            id: eventIdCounter++,
            tick,
            timeSec: 0,
            track: trackIndex,
            type: 'pc',
            channel,
            program: prog,
          });
        } else if (highNibble === 0xD0) {
          const press = reader.getUint8();
          eventsList.push({
            id: eventIdCounter++,
            tick,
            timeSec: 0,
            track: trackIndex,
            type: 'channel_pressure',
            channel,
            value: press,
          });
        } else if (highNibble === 0xE0) {
          const lsb = reader.getUint8();
          const msb = reader.getUint8();
          const pitchValue = (msb << 7) | lsb;
          eventsList.push({
            id: eventIdCounter++,
            tick,
            timeSec: 0,
            track: trackIndex,
            type: 'pitch_bend',
            channel,
            pitch: pitchValue,
          });
        } else {
          throw new Error(`無効またはサポートされていないMIDIバイト(0x${status.toString(16).toUpperCase()})：位置 ${offset - 1}`);
        }
      }
    }
  }

  eventsList.sort((a, b) => a.tick - b.tick);

  let currentTempo = 500000;
  let lastTick = 0;
  let elapsedSeconds = 0;

  eventsList.forEach((ev) => {
    const deltaTicks = ev.tick - lastTick;
    const secsPerTick = currentTempo / (1000000 * ticksPerBeat);
    elapsedSeconds += deltaTicks * secsPerTick;
    ev.timeSec = elapsedSeconds;
    lastTick = ev.tick;

    if (ev.type === 'meta' && ev.metaType === 0x51 && ev.data && ev.data.length >= 3) {
      currentTempo = (ev.data[0] << 16) | (ev.data[1] << 8) | ev.data[2];
    }
  });

  return eventsList;
}

export function generateMidiTextOutput(params: {
  format: ExportFormat;
  fileName?: string;
  header: MidiHeader | null;
  events: MidiEvent[];
  filteredEvents: MidiEvent[];
  duration: number;
}): string {
  const { format, fileName, header, events, filteredEvents, duration } = params;
  if (events.length === 0) return '';

  switch (format) {
    case 'csv': {
      const lines = ['Index,Tick,Time(Sec),Track,Channel,Type,Note,NoteName,Velocity,Controller/Program,Value,Detail'];
      filteredEvents.forEach((ev, i) => {
        const detail = ev.text ? `"${ev.text.replace(/"/g, '""')}"` : '';
        const line = [
          i + 1,
          ev.tick,
          ev.timeSec.toFixed(4),
          ev.track,
          ev.channel !== undefined ? ev.channel : '',
          ev.type,
          ev.note !== undefined ? ev.note : '',
          ev.noteName || '',
          ev.velocity !== undefined ? ev.velocity : '',
          ev.controller !== undefined ? ev.controller : ev.program !== undefined ? ev.program : '',
          ev.value !== undefined ? ev.value : ev.pitch !== undefined ? ev.pitch : '',
          detail,
        ].join(',');
        lines.push(line);
      });
      return lines.join('\n');
    }

    case 'json': {
      const sanitized = filteredEvents.map(({ tick, timeSec, track, type, channel, note, noteName, velocity, controller, value, program, pitch, metaName, text }) => ({
        tick,
        timeSec: parseFloat(timeSec.toFixed(5)),
        track,
        type,
        channel,
        note,
        noteName,
        velocity,
        controller,
        value,
        program,
        pitch,
        metaName,
        text,
      }));
      return JSON.stringify(sanitized, null, 2);
    }

    case 'yaml': {
      let text = '---\nmetadata:\n';
      text += `  file: "${fileName || 'parsed.mid'}"\n`;
      text += `  format: ${header?.format}\n`;
      text += `  tracksCount: ${header?.numTracks}\n`;
      text += `  ticksPerQuarterNote: ${header?.ticksPerBeat}\n`;
      text += `  totalDurationSeconds: ${duration.toFixed(3)}\n`;
      text += `  eventsMatched: ${filteredEvents.length}\n`;
      text += 'events:\n';

      filteredEvents.forEach((ev) => {
        let chunk = `  - tick: ${ev.tick}\n`;
        chunk += `    time: ${ev.timeSec.toFixed(5)}\n`;
        chunk += `    track: ${ev.track}\n`;
        chunk += `    type: "${ev.type}"\n`;
        if (ev.channel !== undefined) chunk += `    channel: ${ev.channel}\n`;
        if (ev.note !== undefined) {
          chunk += `    note: ${ev.note}\n`;
          chunk += `    noteName: "${ev.noteName}"\n`;
        }
        if (ev.velocity !== undefined) chunk += `    velocity: ${ev.velocity}\n`;
        if (ev.controller !== undefined) chunk += `    controller: ${ev.controller}\n`;
        if (ev.value !== undefined) chunk += `    value: ${ev.value}\n`;
        if (ev.program !== undefined) chunk += `    program: ${ev.program}\n`;
        if (ev.pitch !== undefined) chunk += `    pitch: ${ev.pitch}\n`;
        if (ev.metaName) chunk += `    metaName: "${ev.metaName}"\n`;
        if (ev.text) chunk += `    text: "${ev.text.replace(/"/g, '\\"')}"\n`;
        text += chunk;
      });
      return text;
    }

    case 'midicsv': {
      const lines: string[] = [];
      lines.push(`0, 0, Header, ${header?.format}, ${header?.numTracks}, ${header?.ticksPerBeat}`);

      filteredEvents.forEach((ev) => {
        const track = ev.track + 1;
        const tick = ev.tick;
        let detail = '';

        switch (ev.type) {
          case 'note_on':
            detail = `Note_on_c, ${ev.channel}, ${ev.note}, ${ev.velocity}`;
            break;
          case 'note_off':
            detail = `Note_off_c, ${ev.channel}, ${ev.note}, ${ev.velocity}`;
            break;
          case 'cc':
            detail = `Control_c, ${ev.channel}, ${ev.controller}, ${ev.value}`;
            break;
          case 'pc':
            detail = `Program_c, ${ev.channel}, ${ev.program}`;
            break;
          case 'pitch_bend':
            detail = `Pitch_bend_c, ${ev.channel}, ${ev.pitch}`;
            break;
          case 'meta':
            if (ev.metaType === 0x2F) {
              detail = 'End_track';
            } else if (ev.metaType === 0x51 && ev.data) {
              const micro = (ev.data[0] << 16) | (ev.data[1] << 8) | ev.data[2];
              detail = `Tempo, ${micro}`;
            } else if (ev.metaType === 0x58 && ev.data) {
              detail = `Time_signature, ${ev.data[0]}, ${ev.data[1]}, 24, 8`;
            } else if (ev.metaType === 0x59 && ev.data) {
              const sharpsFlats = ev.data[0] > 127 ? ev.data[0] - 256 : ev.data[0];
              detail = `Key_signature, ${sharpsFlats}, ${ev.data[1] === 1 ? '"minor"' : '"major"'}`;
            } else {
              detail = `Title_t, "${ev.text || ''}"`;
            }
            break;
          default:
            detail = `Unknown_event, ${ev.type}`;
            break;
        }
        lines.push(`${track}, ${tick}, ${detail}`);
      });
      lines.push(`0, 0, End_of_file`);
      return lines.join('\n');
    }

    case 'text':
    default: {
      let text = `========= MIDI TEXT ANALYSIS REPORT =========\n`;
      text += `ファイル名: ${fileName || 'unknown.mid'}\n`;
      text += `ファイル形式: Format ${header?.format}\n`;
      text += `トラック総数: ${header?.numTracks}\n`;
      text += `時間精度 (Division): ${header?.ticksPerBeat} ticks per beat\n`;
      text += `総イベント数: ${events.length} (フィルターマッチ: ${filteredEvents.length})\n`;
      text += `総演奏時間: ${duration.toFixed(3)} 秒 (${Math.floor(duration / 60)}分${(duration % 60).toFixed(1)}秒)\n`;
      text += `==============================================\n\n`;

      text += `${'TIME(Sec)'.padEnd(12)} | ${'TICK'.padEnd(10)} | ${'TR'.padEnd(3)} | ${'CH'.padEnd(3)} | ${'EVENT TYPE'.padEnd(16)} | ${'DETAILS'.padEnd(30)}\n`;
      text += `${'-'.repeat(12)}-+-${'-'.repeat(10)}-+-${'-'.repeat(3)}-+-${'-'.repeat(3)}-+-${'-'.repeat(16)}-+-${'-'.repeat(30)}\n`;

      filteredEvents.forEach((ev) => {
        let detail = '';
        const chStr = ev.channel !== undefined ? ev.channel.toString() : '-';

        if (ev.type === 'note_on') {
          detail = `Note On: ${ev.noteName} (MIDI ${ev.note}), Velocity: ${ev.velocity}`;
        } else if (ev.type === 'note_off') {
          detail = `Note Off: ${ev.noteName} (MIDI ${ev.note})`;
        } else if (ev.type === 'cc') {
          const ccName = CC_NAMES[ev.controller || 0] || 'Unknown CC';
          detail = `Control Change: CC #${ev.controller} (${ccName}), Value: ${ev.value}`;
        } else if (ev.type === 'pc') {
          const instName = GM_INSTRUMENTS[ev.program || 0] || 'Unknown Instrument';
          detail = `Program Change: #${ev.program} (${instName})`;
        } else if (ev.type === 'pitch_bend') {
          detail = `Pitch Bend: ${ev.pitch} (Center: 8192)`;
        } else if (ev.type === 'meta') {
          detail = `${ev.metaName}: ${ev.text}`;
        } else {
          detail = `System Exclusive Packet, Bytes: ${ev.data?.length || 0}`;
        }

        const timeString = ev.timeSec.toFixed(5).padEnd(12);
        const tickString = ev.tick.toString().padEnd(10);
        const trString = ev.track.toString().padEnd(3);
        const chString = chStr.padEnd(3);
        const typeString = ev.type.toUpperCase().padEnd(16);

        text += `${timeString} | ${tickString} | ${trString} | ${chString} | ${typeString} | ${detail}\n`;
      });
      return text;
    }
  }
}
