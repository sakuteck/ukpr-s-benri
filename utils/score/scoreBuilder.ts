import { MidiNote, ParsedPianoMidi } from '../midiPianoParser';
import { detectKeySignature } from './keySignature';
import { planStaffBar } from './rhythmQuantizer';
import { computeMeasureColumnWidths } from './scoreLayout';
import {
  EngravedMeasureMeta,
  KeySignatureInfo,
  RawStaffEvent,
  STEPS_PER_BEAT,
} from './scoreTypes';

function velocityToDynamic(avgVel: number): string {
  if (avgVel < 38) return 'pp';
  if (avgVel < 56) return 'p';
  if (avgVel < 74) return 'mp';
  if (avgVel < 92) return 'mf';
  if (avgVel < 110) return 'f';
  return 'ff';
}

export function buildEngravedMeasures(
  midiData: ParsedPianoMidi,
  filteredNotes: MidiNote[],
  providedKeySig?: KeySignatureInfo
): EngravedMeasureMeta[] {
  const barStarts = midiData.barMarkers.filter((m) => m.isBarStart);
  if (barStarts.length === 0) return [];

  const keySig = providedKeySig ?? detectKeySignature(filteredNotes);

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

  const getBpmAt = (timeSec: number) => {
    let cur = midiData.initialBpm || 120;
    for (const tp of midiData.tempoPoints) {
      if (tp.timeSec <= timeSec + 0.02) cur = tp.bpm;
      else break;
    }
    return Math.round(cur);
  };

  const measures: EngravedMeasureMeta[] = [];
  let noteIdx = 0;
  let lastShownBpm = -1;
  let lastDynamic = '';
  let lastDynamicBar = -10;
  let carryTreble: { midi: number; track: number; velocity: number; endSec: number }[] = [];
  let carryBass: { midi: number; track: number; velocity: number; endSec: number }[] = [];

  for (let i = 0; i < barStarts.length; i++) {
    const startSec = barStarts[i].timeSec;
    const nextStart =
      i + 1 < barStarts.length
        ? barStarts[i + 1].timeSec
        : Math.max(startSec + 1.5, midiData.durationSec);
    const endSec = Math.max(startSec + 0.25, nextStart);
    const ts = getTimeSigAt(startSec);
    const numBeats = Math.max(1, Math.min(12, ts.numerator || 4));
    const beatValue = ts.denominator || 4;
    const quarterBeats = Math.max(1, Math.min(8, numBeats * (4 / beatValue)));
    const totalSteps = Math.max(4, Math.min(32, Math.round(quarterBeats * STEPS_PER_BEAT)));
    const barDur = endSec - startSec;
    const stepSec = barDur / totalSteps;

    const bpm = getBpmAt(startSec);
    const showTempoMark = i === 0 || (Math.abs(bpm - lastShownBpm) >= 4 && i > 0);
    if (showTempoMark) lastShownBpm = bpm;

    while (noteIdx < filteredNotes.length && filteredNotes[noteIdx].startSec < startSec - 0.02) {
      noteIdx++;
    }

    const barTrebleRaw: RawStaffEvent[] = [];
    const barBassRaw: RawStaffEvent[] = [];
    const nextCarryTreble: typeof carryTreble = [];
    const nextCarryBass: typeof carryBass = [];

    for (const c of carryTreble) {
      const s = 0;
      const e = Math.max(
        1,
        Math.min(totalSteps, Math.ceil((Math.min(c.endSec, endSec) - startSec) / stepSec))
      );
      barTrebleRaw.push({
        midi: c.midi,
        track: c.track,
        velocity: c.velocity,
        startSec,
        endSec: Math.min(c.endSec, endSec),
        startStep: s,
        endStep: e,
        tieIn: true,
        tieOut: c.endSec - endSec > stepSec * 0.85,
      });
      if (c.endSec - endSec > stepSec * 0.85) {
        nextCarryTreble.push(c);
      }
    }
    for (const c of carryBass) {
      const s = 0;
      const e = Math.max(
        1,
        Math.min(totalSteps, Math.ceil((Math.min(c.endSec, endSec) - startSec) / stepSec))
      );
      barBassRaw.push({
        midi: c.midi,
        track: c.track,
        velocity: c.velocity,
        startSec,
        endSec: Math.min(c.endSec, endSec),
        startStep: s,
        endStep: e,
        tieIn: true,
        tieOut: c.endSec - endSec > stepSec * 0.85,
      });
      if (c.endSec - endSec > stepSec * 0.85) {
        nextCarryBass.push(c);
      }
    }

    let velSum = 0;
    let velCount = 0;
    let scan = noteIdx;
    while (scan < filteredNotes.length && filteredNotes[scan].startSec < endSec - 0.015) {
      const n = filteredNotes[scan];
      velSum += n.velocity;
      velCount++;

      let isTreble: boolean;
      if (lhTracks.has(n.track) && !rhTracks.has(n.track)) {
        isTreble = n.midi >= 64;
      } else if (rhTracks.has(n.track) && !lhTracks.has(n.track)) {
        isTreble = n.midi >= 55;
      } else {
        isTreble = n.midi >= 60;
      }

      const rawStep = (n.startSec - startSec) / stepSec;
      const startStep = Math.max(0, Math.min(totalSteps - 1, Math.round(rawStep)));
      const clampedEndSec = Math.min(n.endSec, endSec);
      const rawEnd = Math.ceil((clampedEndSec - startSec) / stepSec);
      const endStep = Math.max(startStep + 1, Math.min(totalSteps, rawEnd));
      const spillsNextBar = n.endSec - endSec > stepSec * 0.85;

      const ev: RawStaffEvent = {
        midi: n.midi,
        track: n.track,
        velocity: n.velocity,
        startSec: n.startSec,
        endSec: clampedEndSec,
        startStep,
        endStep,
        tieIn: false,
        tieOut: spillsNextBar,
      };

      if (isTreble) {
        barTrebleRaw.push(ev);
        if (spillsNextBar) {
          nextCarryTreble.push({ midi: n.midi, track: n.track, velocity: n.velocity, endSec: n.endSec });
        }
      } else {
        barBassRaw.push(ev);
        if (spillsNextBar) {
          nextCarryBass.push({ midi: n.midi, track: n.track, velocity: n.velocity, endSec: n.endSec });
        }
      }
      scan++;
    }

    carryTreble = nextCarryTreble.slice(0, 4);
    carryBass = nextCarryBass.slice(0, 4);

    let dynamicMark: string | null = null;
    if (velCount > 0) {
      const dyn = velocityToDynamic(velSum / velCount);
      if (i === 0 || (dyn !== lastDynamic && i - lastDynamicBar >= 4)) {
        dynamicMark = dyn;
        lastDynamic = dyn;
        lastDynamicBar = i;
      }
    }

    const treblePlan = planStaffBar(
      barTrebleRaw,
      'treble',
      i,
      startSec,
      endSec,
      totalSteps,
      quarterBeats,
      keySig
    );
    const bassPlan = planStaffBar(
      barBassRaw,
      'bass',
      i,
      startSec,
      endSec,
      totalSteps,
      quarterBeats,
      keySig
    );

    const layout = computeMeasureColumnWidths(
      treblePlan.events,
      bassPlan.events,
      keySig,
      startSec,
      endSec,
      8.5
    );

    measures.push({
      bar: barStarts[i].bar,
      index: i,
      startSec,
      endSec,
      numBeats,
      beatValue,
      quarterBeats,
      bpm,
      showTempoMark,
      dynamicMark,
      keySig,
      width: layout.totalWidth,
      contentStartX: layout.contentStartX,
      contentEndX: layout.contentEndX,
      treble: treblePlan,
      bass: bassPlan,
      beatAnchors: layout.beatAnchors,
    });
  }

  return measures;
}
