import { BeatAnchor, EngravedEvent, KeySignatureInfo } from './scoreTypes';

export interface ColumnSlice {
  startBeat: number;
  startSec: number;
  trebleEvents: EngravedEvent[];
  bassEvents: EngravedEvent[];
  accColumnsLeft: number;
  hasSecondOffset: boolean;
  hasDot: boolean;
  minDurBeat: number;
}

function estimateAccidentalColumns(events: EngravedEvent[], keySig: KeySignatureInfo): number {
  let maxCols = 0;
  for (const ev of events) {
    if (ev.isRest) continue;
    let count = 0;
    for (const n of ev.notes) {
      const keyAlt = keySig.letterAlterations[n.letterIdx];
      if (n.accidental !== keyAlt) count++;
    }
    if (count > 0) {
      maxCols = Math.max(maxCols, Math.min(3, count === 1 ? 1 : count <= 3 ? 2 : 3));
    }
  }
  return maxCols;
}

export function computeMeasureColumnWidths(
  trebleEvents: EngravedEvent[],
  bassEvents: EngravedEvent[],
  keySig: KeySignatureInfo,
  startSec: number,
  endSec: number,
  spacing: number
): {
  columns: {
    slice: ColumnSlice;
    centerX: number;
    leftPad: number;
    rightWidth: number;
  }[];
  totalWidth: number;
  contentStartX: number;
  contentEndX: number;
  beatAnchors: BeatAnchor[];
} {
  const byBeat = new Map<number, ColumnSlice>();
  const keyForBeat = (b: number) => Math.round(b * 12);

  const register = (ev: EngravedEvent, isTreble: boolean) => {
    const bk = keyForBeat(ev.startBeat);
    let col = byBeat.get(bk);
    if (!col) {
      col = {
        startBeat: ev.startBeat,
        startSec: ev.startSec,
        trebleEvents: [],
        bassEvents: [],
        accColumnsLeft: 0,
        hasSecondOffset: false,
        hasDot: false,
        minDurBeat: ev.beatSpan,
      };
      byBeat.set(bk, col);
    }
    if (isTreble) col.trebleEvents.push(ev);
    else col.bassEvents.push(ev);
    col.minDurBeat = Math.min(col.minDurBeat, ev.beatSpan);
    if (ev.dots > 0) col.hasDot = true;
    if (!ev.isRest) {
      for (let i = 1; i < ev.notes.length; i++) {
        if (ev.notes[i].diatonicStep - ev.notes[i - 1].diatonicStep <= 1) {
          col.hasSecondOffset = true;
          break;
        }
      }
    }
  };

  trebleEvents.forEach((e) => register(e, true));
  bassEvents.forEach((e) => register(e, false));

  const sortedCols = Array.from(byBeat.values()).sort((a, b) => a.startBeat - b.startBeat);
  const headW = spacing * 1.18;

  for (const col of sortedCols) {
    col.accColumnsLeft = Math.max(
      estimateAccidentalColumns(col.trebleEvents, keySig),
      estimateAccidentalColumns(col.bassEvents, keySig)
    );
  }

  let cursorX = spacing * 1.85;
  const laidOut: {
    slice: ColumnSlice;
    centerX: number;
    leftPad: number;
    rightWidth: number;
  }[] = [];

  for (const col of sortedCols) {
    const leftPad =
      col.accColumnsLeft > 0
        ? col.accColumnsLeft * (spacing * 0.92) + spacing * 0.45
        : spacing * 0.28;
    const secondExtra = col.hasSecondOffset ? headW * 0.85 : 0;
    const dotExtra = col.hasDot ? spacing * 0.72 : 0;
    const durSpace = spacing * (1.75 + Math.sqrt(Math.max(0.25, col.minDurBeat)) * 2.55);
    const rightWidth = headW + secondExtra + dotExtra + durSpace;

    cursorX += leftPad;
    const centerX = cursorX + headW * 0.5;
    laidOut.push({ slice: col, centerX, leftPad, rightWidth });
    cursorX += rightWidth;
  }

  const minBarWidth = spacing * 17.5;
  let totalWidth = Math.ceil(cursorX + spacing * 1.0);
  if (totalWidth < minBarWidth && laidOut.length > 0) {
    const scale = (minBarWidth - spacing * 2.2) / Math.max(1, cursorX - spacing * 1.85);
    const origin = spacing * 1.85;
    for (const item of laidOut) {
      item.centerX = origin + (item.centerX - origin) * scale;
    }
    totalWidth = Math.ceil(minBarWidth);
  }

  const contentStartX = laidOut.length > 0 ? Math.max(10, laidOut[0].centerX - headW * 0.5) : 14;
  const contentEndX = totalWidth - spacing * 0.65;

  const beatAnchors: BeatAnchor[] = [{ sec: startSec, x: contentStartX }];
  for (const item of laidOut) {
    const sec = Math.max(startSec, Math.min(endSec, item.slice.startSec));
    const prev = beatAnchors[beatAnchors.length - 1];
    if (sec > prev.sec + 0.002) {
      beatAnchors.push({ sec, x: item.centerX });
    } else if (laidOut.length === 1 || Math.abs(sec - startSec) < 0.005) {
      prev.x = Math.min(prev.x, item.centerX);
    }
  }
  beatAnchors.push({ sec: endSec, x: contentEndX });

  return { columns: laidOut, totalWidth, contentStartX, contentEndX, beatAnchors };
}

export function getMeasureLocalXForTime(
  target: { beatAnchors: BeatAnchor[]; contentStartX: number; contentEndX: number },
  startSec: number,
  endSec: number,
  timeSec: number
): number {
  const anchors = target.beatAnchors;
  if (!anchors || anchors.length < 2) {
    const dur = Math.max(0.05, endSec - startSec);
    const f = Math.max(0, Math.min(1, (timeSec - startSec) / dur));
    return target.contentStartX + f * Math.max(10, target.contentEndX - target.contentStartX);
  }
  if (timeSec <= anchors[0].sec) return anchors[0].x;
  const last = anchors[anchors.length - 1];
  if (timeSec >= last.sec) return last.x;

  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (timeSec >= a.sec && timeSec <= b.sec) {
      const span = Math.max(0.001, b.sec - a.sec);
      const frac = (timeSec - a.sec) / span;
      return a.x + frac * (b.x - a.x);
    }
  }
  return last.x;
}

export function getMeasureTimeForLocalX(
  target: { beatAnchors: BeatAnchor[]; contentStartX: number; contentEndX: number },
  startSec: number,
  endSec: number,
  localX: number
): number {
  const anchors = target.beatAnchors;
  if (!anchors || anchors.length < 2) {
    const f = Math.max(
      0,
      Math.min(1, (localX - target.contentStartX) / Math.max(10, target.contentEndX - target.contentStartX))
    );
    return startSec + f * (endSec - startSec);
  }
  if (localX <= anchors[0].x) return anchors[0].sec;
  const last = anchors[anchors.length - 1];
  if (localX >= last.x) return last.sec;

  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (localX >= a.x && localX <= b.x) {
      const spanX = Math.max(0.5, b.x - a.x);
      const frac = (localX - a.x) / spanX;
      return a.sec + frac * (b.sec - a.sec);
    }
  }
  return last.sec;
}

export function computeGrandStaffGeometry(height: number) {
  const safeH = Math.max(112, height);
  const spacing = Math.max(4.6, Math.min(10.5, safeH * 0.044));
  const staffHeight = spacing * 4;
  const gap = spacing * 4.3;
  const totalH = staffHeight * 2 + gap;
  const trebleY = Math.max(Math.round(spacing * 2.5), Math.round((safeH - totalH) * 0.45));
  const bassY = Math.round(trebleY + staffHeight + gap);
  return { trebleY, bassY, spacing, staffHeight };
}

export function computeHeaderWidth(
  isCompact: boolean,
  timeSig: string,
  keySig?: KeySignatureInfo,
  spacing?: number
): number {
  if (spacing !== undefined) {
    const staveLeft = Math.max(10, Math.round(spacing * 1.75));
    const clefSpan = spacing * 3.1;
    const keyCount = keySig ? Math.min(6, keySig.count) : 0;
    const keySpan = keyCount > 0 ? keyCount * (spacing * 0.88) + spacing * 0.45 : 0;
    const tsSpan = spacing * (timeSig.length >= 4 ? 2.85 : 2.15);
    return Math.round(staveLeft + clefSpan + keySpan + tsSpan);
  }
  const base = isCompact ? 68 : 88;
  const keyExtra = keySig ? Math.min(6, keySig.count) * (isCompact ? 6.5 : 8.5) : 0;
  const tsExtra = timeSig.length >= 4 ? 10 : 0;
  return Math.round(base + keyExtra + tsExtra);
}

let fontsReadyPromise: Promise<void> | null = null;

export function isBravuraReady(): boolean {
  if (typeof document === 'undefined' || !('fonts' in document)) return false;
  try {
    return document.fonts.check('24px Bravura');
  } catch {
    return false;
  }
}

export function ensureScoreFontsReady(): Promise<void> {
  if (!fontsReadyPromise) {
    fontsReadyPromise = (async () => {
      if (typeof document !== 'undefined' && 'fonts' in document) {
        try {
          await Promise.all([
            document.fonts.load('32px Bravura'),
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
