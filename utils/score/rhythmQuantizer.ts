import { spellMidiPitch } from './keySignature';
import {
  EngravedEvent,
  KeySignatureInfo,
  RawStaffEvent,
  SpelledNote,
  StaffVoicePlan,
  STEPS_PER_BEAT,
} from './scoreTypes';

const STEP_TO_DURATION: { steps: number; dur: 'w' | 'h' | 'q' | '8' | '16'; dots: number }[] = [
  { steps: 16, dur: 'w', dots: 0 },
  { steps: 12, dur: 'h', dots: 1 },
  { steps: 8, dur: 'h', dots: 0 },
  { steps: 6, dur: 'q', dots: 1 },
  { steps: 4, dur: 'q', dots: 0 },
  { steps: 3, dur: '8', dots: 1 },
  { steps: 2, dur: '8', dots: 0 },
  { steps: 1, dur: '16', dots: 0 },
];

export function decomposeBeatAware(
  startStep: number,
  endStep: number,
  totalSteps: number,
  isRest: boolean
): { startStep: number; steps: number; dur: 'w' | 'h' | 'q' | '8' | '16'; dots: number }[] {
  const out: { startStep: number; steps: number; dur: 'w' | 'h' | 'q' | '8' | '16'; dots: number }[] = [];
  let pos = Math.max(0, Math.round(startStep));
  const target = Math.min(totalSteps, Math.max(pos + 1, Math.round(endStep)));
  const halfBar = totalSteps >= 12 && totalSteps % 2 === 0 ? totalSteps / 2 : -1;

  while (pos < target) {
    let rem = target - pos;
    if (
      halfBar > 0 &&
      pos < halfBar &&
      target > halfBar &&
      !(pos === 0 && target === totalSteps && totalSteps === 16) &&
      !(isRest === false && pos === 4 && target === 12) &&
      !(isRest === false && pos === 0 && target === 12)
    ) {
      rem = halfBar - pos;
    }

    if (isRest && pos % STEPS_PER_BEAT !== 0) {
      const nextBeat = Math.min(target, (Math.floor(pos / STEPS_PER_BEAT) + 1) * STEPS_PER_BEAT);
      rem = Math.min(rem, nextBeat - pos);
    }

    const pick =
      STEP_TO_DURATION.find((d) => d.steps <= rem) ||
      STEP_TO_DURATION[STEP_TO_DURATION.length - 1];
    out.push({ startStep: pos, steps: pick.steps, dur: pick.dur, dots: pick.dots });
    pos += pick.steps;
  }
  return out;
}

export function assignBeamGroups(events: EngravedEvent[], quarterBeats: number) {
  const getBeamGroupKey = (ev: EngravedEvent): string => {
    if (ev.tupletGroupId !== undefined) return `t:${ev.tupletGroupId}`;
    const b = Math.floor(ev.startBeat + 1e-4);
    if (quarterBeats === 3 && ev.durType === '8' && ev.dots === 0) {
      return `b:${b}`;
    }
    return `b:${b}`;
  };

  let nextBeamId = 1;
  let run: EngravedEvent[] = [];
  let runKey = '';

  const flushRun = () => {
    if (run.length >= 2) {
      const id = nextBeamId++;
      const avgDir = run.reduce((acc, e) => acc + e.stemDir, 0);
      const unifiedStem: 1 | -1 = avgDir >= 0 ? 1 : -1;
      for (const e of run) {
        e.beamGroupId = id;
        e.stemDir = unifiedStem;
      }
    }
    run = [];
    runKey = '';
  };

  for (const ev of events) {
    const beamable = !ev.isRest && (ev.durType === '8' || ev.durType === '16');
    if (!beamable) {
      flushRun();
      continue;
    }
    const k = getBeamGroupKey(ev);
    if (run.length === 0) {
      run = [ev];
      runKey = k;
    } else if (k === runKey) {
      run.push(ev);
    } else {
      flushRun();
      run = [ev];
      runKey = k;
    }
  }
  flushRun();
}

export function buildVoiceEventsFromRaw(
  rawNotes: RawStaffEvent[],
  staff: 'treble' | 'bass',
  barIdx: number,
  barStartSec: number,
  barEndSec: number,
  totalSteps: number,
  quarterBeats: number,
  stepSec: number,
  keySig: KeySignatureInfo,
  octaveShift: 0 | 1 | -1,
  voiceIndex: 0 | 1,
  forcedStemDir: 1 | -1 | null,
  skipEmptyMeasureRest: boolean
): EngravedEvent[] {
  const events: EngravedEvent[] = [];
  if (rawNotes.length === 0) {
    if (skipEmptyMeasureRest) return [];
    const restParts = decomposeBeatAware(0, totalSteps, totalSteps, true);
    restParts.forEach((p, idx) => {
      events.push({
        id: `${barIdx}:${staff}:v${voiceIndex}:r${idx}`,
        startBeat: p.startStep / STEPS_PER_BEAT,
        beatSpan: p.steps / STEPS_PER_BEAT,
        durType: p.dur,
        dots: p.dots,
        isRest: true,
        notes: [],
        startSec: barStartSec + p.startStep * stepSec,
        endSec: barStartSec + (p.startStep + p.steps) * stepSec,
        voiceIndex,
        stemDir: forcedStemDir ?? (staff === 'treble' ? 1 : -1),
      });
    });
    return events;
  }

  const sorted = [...rawNotes].sort((a, b) => {
    const ba = a.exactStartBeat ?? a.startStep / STEPS_PER_BEAT;
    const bb = b.exactStartBeat ?? b.startStep / STEPS_PER_BEAT;
    if (Math.abs(ba - bb) > 1e-4) return ba - bb;
    return a.midi - b.midi;
  });

  interface OnsetBucket {
    startBeat: number;
    startStep: number;
    endStepMax: number;
    isTriplet: boolean;
    tupletGroupId?: number;
    items: RawStaffEvent[];
  }

  const buckets: OnsetBucket[] = [];
  for (const r of sorted) {
    const sBeat = r.exactStartBeat ?? r.startStep / STEPS_PER_BEAT;
    const prev = buckets[buckets.length - 1];
    if (
      prev &&
      Math.abs(prev.startBeat - sBeat) < 0.05 &&
      Boolean(r.tupletBeatIdx !== undefined) === prev.isTriplet
    ) {
      prev.items.push(r);
      prev.endStepMax = Math.max(prev.endStepMax, r.endStep);
    } else {
      buckets.push({
        startBeat: sBeat,
        startStep: r.startStep,
        endStepMax: r.endStep,
        isTriplet: r.tupletBeatIdx !== undefined,
        tupletGroupId: r.tupletBeatIdx !== undefined ? barIdx * 100 + r.tupletBeatIdx : undefined,
        items: [r],
      });
    }
  }

  let cursorStep = 0;
  let seq = 0;
  const beatDurSec = stepSec * STEPS_PER_BEAT;

  const pushRests = (fromStep: number, toStep: number) => {
    if (toStep <= fromStep) return;
    const parts = decomposeBeatAware(fromStep, toStep, totalSteps, true);
    for (const p of parts) {
      events.push({
        id: `${barIdx}:${staff}:v${voiceIndex}:r${seq++}`,
        startBeat: p.startStep / STEPS_PER_BEAT,
        beatSpan: p.steps / STEPS_PER_BEAT,
        durType: p.dur,
        dots: p.dots,
        isRest: true,
        notes: [],
        startSec: barStartSec + p.startStep * stepSec,
        endSec: barStartSec + (p.startStep + p.steps) * stepSec,
        voiceIndex,
        stemDir: forcedStemDir ?? (voiceIndex === 0 ? 1 : -1),
      });
    }
  };

  const centerLineDiatonic = staff === 'treble' ? 34 : 22; // B4 / D3

  for (let i = 0; i < buckets.length; i++) {
    const b = buckets[i];

    const uniqueByMidi = new Map<number, RawStaffEvent>();
    for (const it of b.items) {
      const existing = uniqueByMidi.get(it.midi);
      if (!existing || it.tieIn) uniqueByMidi.set(it.midi, it);
    }
    let chordItems = Array.from(uniqueByMidi.values()).sort((a, z) => a.midi - z.midi);
    if (chordItems.length > 5) {
      chordItems = [chordItems[0], chordItems[1], ...chordItems.slice(-3)];
    }

    const spelledChord = chordItems
      .map((c) => {
        const sp = spellMidiPitch(c.midi, c.track, c.velocity, keySig, octaveShift);
        sp.tieIn = c.tieIn;
        sp.tieOut = c.tieOut;
        return sp;
      })
      .sort((a, z) => a.diatonicStep - z.diatonicStep);

    const avgDiatonic =
      spelledChord.reduce((acc, s) => acc + s.diatonicStep, 0) / Math.max(1, spelledChord.length);
    const stemDir: 1 | -1 = forcedStemDir ?? (avgDiatonic >= centerLineDiatonic ? -1 : 1);

    if (b.isTriplet) {
      const beatIndex = Math.floor(b.startBeat + 1e-4);
      if (beatIndex * STEPS_PER_BEAT > cursorStep) {
        pushRests(cursorStep, beatIndex * STEPS_PER_BEAT);
        cursorStep = beatIndex * STEPS_PER_BEAT;
      }
      const nextBucket = buckets[i + 1];
      const triEndBeat =
        nextBucket && nextBucket.isTriplet && Math.floor(nextBucket.startBeat + 1e-4) === beatIndex
          ? nextBucket.startBeat
          : beatIndex + 1;
      const spanBeat = Math.max(0.2, triEndBeat - b.startBeat);
      const tStartSec = barStartSec + b.startBeat * beatDurSec;
      const tEndSec = Math.min(barEndSec, tStartSec + spanBeat * beatDurSec);
      events.push({
        id: `${barIdx}:${staff}:v${voiceIndex}:t${seq++}`,
        startBeat: b.startBeat,
        beatSpan: spanBeat,
        durType: '8',
        dots: 0,
        isRest: false,
        notes: spelledChord,
        startSec: tStartSec,
        endSec: tEndSec,
        voiceIndex,
        stemDir,
        tuplet: 3,
        tupletGroupId: b.tupletGroupId,
      });
      if (!nextBucket || !nextBucket.isTriplet || Math.floor(nextBucket.startBeat + 1e-4) !== beatIndex) {
        cursorStep = Math.min(totalSteps, (beatIndex + 1) * STEPS_PER_BEAT);
      }
      continue;
    }

    if (b.startStep > cursorStep) {
      pushRests(cursorStep, b.startStep);
      cursorStep = b.startStep;
    }

    const nextB = buckets[i + 1];
    const nextStartStep = nextB
      ? nextB.isTriplet
        ? Math.floor(nextB.startBeat + 1e-4) * STEPS_PER_BEAT
        : nextB.startStep
      : totalSteps;
    const clampedEnd = Math.min(totalSteps, Math.max(b.startStep + 1, Math.min(b.endStepMax, nextStartStep)));

    const parts = decomposeBeatAware(b.startStep, clampedEnd, totalSteps, false);
    const hasOutTie = chordItems.some((c) => c.tieOut) && clampedEnd >= totalSteps;

    for (let p = 0; p < parts.length; p++) {
      const part = parts[p];
      const isFirst = p === 0;
      const isLast = p === parts.length - 1;
      const noteCopies: SpelledNote[] = spelledChord.map((n) => ({
        ...n,
        tieIn: isFirst ? n.tieIn : true,
        tieOut: isLast ? hasOutTie : true,
      }));
      events.push({
        id: `${barIdx}:${staff}:v${voiceIndex}:n${seq++}`,
        startBeat: part.startStep / STEPS_PER_BEAT,
        beatSpan: part.steps / STEPS_PER_BEAT,
        durType: part.dur,
        dots: part.dots,
        isRest: false,
        notes: noteCopies,
        startSec: barStartSec + part.startStep * stepSec,
        endSec: barStartSec + (part.startStep + part.steps) * stepSec,
        voiceIndex,
        stemDir,
        tieFromPrev: !isFirst || noteCopies.some((n) => Boolean(n.tieIn)),
        tieToNext: !isLast || (isLast && hasOutTie),
      });
    }
    cursorStep = clampedEnd;
  }

  if (cursorStep < totalSteps) {
    pushRests(cursorStep, totalSteps);
  }

  assignBeamGroups(events, quarterBeats);
  return events;
}

export function planStaffBar(
  notes: RawStaffEvent[],
  staff: 'treble' | 'bass',
  barIdx: number,
  barStartSec: number,
  barEndSec: number,
  totalSteps: number,
  quarterBeats: number,
  keySig: KeySignatureInfo
): StaffVoicePlan {
  const barDur = Math.max(0.05, barEndSec - barStartSec);
  const stepSec = barDur / totalSteps;
  const beatDurSec = stepSec * STEPS_PER_BEAT;

  if (notes.length === 0) {
    return {
      events: buildVoiceEventsFromRaw(
        [],
        staff,
        barIdx,
        barStartSec,
        barEndSec,
        totalSteps,
        quarterBeats,
        stepSec,
        keySig,
        0,
        0,
        null,
        false
      ),
      voiceCount: 1,
      octaveShift: 0,
    };
  }

  let minMidi = 127;
  let maxMidi = 0;
  for (const n of notes) {
    if (n.midi < minMidi) minMidi = n.midi;
    if (n.midi > maxMidi) maxMidi = n.midi;
  }
  let octaveShift: 0 | 1 | -1 = 0;
  if (staff === 'treble' && maxMidi >= 84 && minMidi >= 67) octaveShift = 1;
  else if (staff === 'bass' && minMidi <= 40 && maxMidi <= 54) octaveShift = -1;

  const sorted = [...notes].sort((a, b) => a.startSec - b.startSec || a.midi - b.midi);
  let hasTrueOverlap = false;
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      if (b.startStep > a.startStep && b.startStep < a.endStep) {
        if (Math.abs(a.midi - b.midi) >= 2) {
          hasTrueOverlap = true;
          break;
        }
      }
      if (b.startStep >= a.endStep) break;
    }
    if (hasTrueOverlap) break;
  }

  if (hasTrueOverlap && sorted.length >= 2) {
    const upperVoice: RawStaffEvent[] = [];
    const lowerVoice: RawStaffEvent[] = [];

    const stepGroups = new Map<number, RawStaffEvent[]>();
    for (const r of sorted) {
      const list = stepGroups.get(r.startStep) || [];
      list.push(r);
      stepGroups.set(r.startStep, list);
    }

    for (const r of sorted) {
      let heldAbove = false;
      let heldBelow = false;
      let interruptsLater = false;
      for (const other of sorted) {
        if (other === r) continue;
        if (other.startStep < r.startStep && other.endStep > r.startStep) {
          if (other.midi > r.midi) heldAbove = true;
          else if (other.midi < r.midi) heldBelow = true;
        }
        if (r.startStep < other.startStep && r.endStep > other.startStep) {
          if (other.midi < r.midi) interruptsLater = true;
        }
      }

      if (heldAbove && !heldBelow) {
        lowerVoice.push(r);
      } else if (heldBelow && !heldAbove) {
        upperVoice.push(r);
      } else if (interruptsLater) {
        upperVoice.push(r);
      } else if (staff === 'treble') {
        const stepPeers = stepGroups.get(r.startStep) || [r];
        if (
          stepPeers.length >= 2 &&
          r === stepPeers[0] &&
          r.endStep > r.startStep + 2 &&
          stepPeers[stepPeers.length - 1].midi - r.midi >= 5
        ) {
          lowerVoice.push(r);
        } else {
          upperVoice.push(r);
        }
      } else {
        const stepPeers = stepGroups.get(r.startStep) || [r];
        if (r === stepPeers[0] && r.endStep - r.startStep >= 4) {
          lowerVoice.push(r);
        } else {
          upperVoice.push(r);
        }
      }
    }

    if (upperVoice.length > 0 && lowerVoice.length > 0) {
      const v1 = buildVoiceEventsFromRaw(
        upperVoice,
        staff,
        barIdx,
        barStartSec,
        barEndSec,
        totalSteps,
        quarterBeats,
        stepSec,
        keySig,
        octaveShift,
        0,
        1,
        false
      );
      const v2 = buildVoiceEventsFromRaw(
        lowerVoice,
        staff,
        barIdx,
        barStartSec,
        barEndSec,
        totalSteps,
        quarterBeats,
        stepSec,
        keySig,
        octaveShift,
        1,
        -1,
        false
      );
      const combined = [...v1, ...v2].sort((a, b) => a.startBeat - b.startBeat || a.voiceIndex - b.voiceIndex);
      return { events: combined, voiceCount: 2, octaveShift };
    }
  }

  const tripletBeats = new Map<number, RawStaffEvent[]>();
  const singleNotes = [...sorted];

  if (STEPS_PER_BEAT === 4) {
    for (let beat = 0; beat < Math.floor(quarterBeats); beat++) {
      const bStart = barStartSec + beat * beatDurSec;
      const bEnd = bStart + beatDurSec;
      const inBeat = singleNotes.filter((n) => !n.tieIn && n.startSec >= bStart - 0.03 && n.startSec < bEnd - 0.03);
      if (inBeat.length >= 3) {
        const rels = inBeat.map((n) => Math.max(0, Math.min(0.99, (n.startSec - bStart) / beatDurSec)));
        let errTriplet = 0;
        let errSixteenth = 0;
        const usedThirds = new Set<number>();
        for (const rel of rels) {
          const k3 = Math.min(2, Math.round(rel * 3));
          usedThirds.add(k3);
          errTriplet += Math.abs(rel - k3 / 3);
          const k4 = Math.min(3, Math.round(rel * 4));
          errSixteenth += Math.abs(rel - k4 / 4);
        }
        if (usedThirds.size === 3 && errTriplet < errSixteenth * 0.72 && errTriplet / inBeat.length < 0.08) {
          const marked: RawStaffEvent[] = inBeat.map((n) => {
            const rel = Math.max(0, Math.min(0.99, (n.startSec - bStart) / beatDurSec));
            const k3 = Math.min(2, Math.round(rel * 3));
            return {
              ...n,
              exactStartBeat: beat + k3 / 3,
              tupletBeatIdx: beat,
              tupletIndex: k3,
            };
          });
          tripletBeats.set(beat, marked);
        }
      }
    }
  }

  const finalRaw: RawStaffEvent[] = [];
  for (const n of singleNotes) {
    const beat = Math.floor((n.startSec - barStartSec + 0.03) / beatDurSec);
    if (tripletBeats.has(beat) && !n.tieIn) {
      continue;
    }
    finalRaw.push(n);
  }
  for (const list of tripletBeats.values()) {
    finalRaw.push(...list);
  }

  const singleEvents = buildVoiceEventsFromRaw(
    finalRaw,
    staff,
    barIdx,
    barStartSec,
    barEndSec,
    totalSteps,
    quarterBeats,
    stepSec,
    keySig,
    octaveShift,
    0,
    null,
    false
  );
  return { events: singleEvents, voiceCount: 1, octaveShift };
}
