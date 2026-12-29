import {
  MidiBarBeatMarker,
  MidiNote,
  isBlackKey,
  midiNumberToName,
} from '../midiPianoParser';

export interface KeyboardRect {
  x: number;
  w: number;
  isBlack: boolean;
}

export interface KeyboardLayout {
  rects: Record<number, KeyboardRect>;
  whiteCount: number;
  whiteW: number;
  blackW: number;
}

export function computeWhiteKeySpan(
  minMidi: number,
  maxMidi: number
): { firstWhite: number; whiteCount: number } {
  let count = 0;
  for (let m = minMidi; m <= maxMidi; m++) {
    if (!isBlackKey(m)) count++;
  }
  return { firstWhite: minMidi, whiteCount: Math.max(1, count) };
}

/**
 * Computes exact horizontal X fraction [0..1] for each MIDI key on a grand piano keyboard
 * across [rangeMin..rangeMax]. Used by Waterfall view, Bottom Keyboard, and Zen Stage.
 */
export function buildKeyboardLayout(rangeMin: number, rangeMax: number): KeyboardLayout {
  const { whiteCount } = computeWhiteKeySpan(rangeMin, rangeMax);
  const whiteW = 1 / whiteCount;
  const blackW = whiteW * 0.62;

  const rects: Record<number, KeyboardRect> = {};
  let whiteIdx = 0;

  for (let m = rangeMin; m <= rangeMax; m++) {
    const black = isBlackKey(m);
    if (!black) {
      rects[m] = { x: whiteIdx * whiteW, w: whiteW, isBlack: false };
      whiteIdx++;
    } else {
      const pc = ((m % 12) + 12) % 12;
      let offsetRatio = 0;
      if (pc === 1 || pc === 6) offsetRatio = -0.05;
      else if (pc === 3 || pc === 10) offsetRatio = 0.05;
      const cx = whiteIdx * whiteW + whiteW * offsetRatio;
      rects[m] = { x: cx - blackW / 2, w: blackW, isBlack: true };
    }
  }

  return { rects, whiteCount, whiteW, blackW };
}

export function resizeCanvasToDisplay(
  canvas: HTMLCanvasElement | null
): { ctx: CanvasRenderingContext2D | null; width: number; height: number } | null {
  if (!canvas) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const targetW = Math.max(1, Math.round(rect.width * dpr));
  const targetH = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  return { ctx, width: rect.width, height: rect.height };
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export interface WaterfallRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  curTime: number;
  lookAhead: number;
  pedalDownNow: boolean;
  noteRange: { minMidi: number; maxMidi: number };
  keyboardLayout: KeyboardLayout;
  barMarkers: MidiBarBeatMarker[];
  filteredNotes: MidiNote[];
  trackColorMap: Map<number, string>;
  variant: 'studio' | 'zen';
}

export function drawWaterfallCanvasFrame(params: WaterfallRenderParams): void {
  const {
    ctx,
    width,
    height,
    curTime,
    lookAhead,
    pedalDownNow,
    noteRange,
    keyboardLayout,
    barMarkers,
    filteredNotes,
    trackColorMap,
    variant,
  } = params;

  if (variant === 'zen') {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#090b10');
    bgGrad.addColorStop(1, '#12161f');
    ctx.fillStyle = bgGrad;
  } else {
    ctx.fillStyle = '#11141b';
  }
  ctx.fillRect(0, 0, width, height);

  for (let m = noteRange.minMidi; m <= noteRange.maxMidi; m++) {
    const rect = keyboardLayout.rects[m];
    if (!rect || rect.isBlack) continue;
    const x = rect.x * width;
    const w = rect.w * width;
    const isC = ((m % 12) + 12) % 12 === 0;
    if (variant === 'zen') {
      ctx.fillStyle = isC ? 'rgba(255,255,255,0.032)' : 'rgba(255,255,255,0.006)';
      ctx.fillRect(x, 0, w, height);
      ctx.fillStyle = isC ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.035)';
      ctx.fillRect(x, 0, 1, height);
    } else {
      ctx.fillStyle = isC ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.01)';
      ctx.fillRect(x, 0, w, height);
      ctx.fillStyle = isC ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(x, 0, 1, height);
    }
  }

  const winEnd = curTime + lookAhead;

  for (const mk of barMarkers) {
    if (mk.timeSec < curTime) continue;
    if (mk.timeSec > winEnd) break;
    const y = height - ((mk.timeSec - curTime) / lookAhead) * height;
    ctx.strokeStyle = mk.isBarStart
      ? variant === 'zen'
        ? 'rgba(255,255,255,0.16)'
        : 'rgba(255,255,255,0.2)'
      : variant === 'zen'
      ? 'rgba(255,255,255,0.04)'
      : 'rgba(255,255,255,0.05)';
    ctx.lineWidth = mk.isBarStart ? 1.2 : 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();

    if (variant === 'studio' && mk.isBarStart) {
      ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillText(`Bar ${mk.bar}`, 8, Math.max(12, y - 4));
    }
  }

  const isZen = variant === 'zen';
  for (let pass = 0; pass < 2; pass++) {
    const wantBlack = pass === 1;
    for (const n of filteredNotes) {
      if (n.endSec < curTime) continue;
      if (n.startSec > winEnd) break;
      if (n.midi < noteRange.minMidi || n.midi > noteRange.maxMidi) continue;
      const rect = keyboardLayout.rects[n.midi];
      if (!rect || rect.isBlack !== wantBlack) continue;

      const x = rect.x * width + 1;
      const w = Math.max(3, rect.w * width - 2);
      const yBottom = height - ((n.startSec - curTime) / lookAhead) * height;
      const yTop = height - ((n.endSec - curTime) / lookAhead) * height;
      const clampedBottom = Math.min(height, yBottom);
      const clampedTop = Math.max(isZen ? -6 : -4, yTop);
      const barH = Math.max(isZen ? 5 : 4, clampedBottom - clampedTop);

      const baseColor = trackColorMap.get(n.track) || '#22c55e';
      const isNow = n.startSec <= curTime && n.endSec >= curTime;

      ctx.save();
      ctx.fillStyle = baseColor;
      ctx.globalAlpha = isNow
        ? 1
        : (isZen ? 0.68 : 0.65) + (n.velocity / 127) * (isZen ? 0.32 : 0.35);
      if (isNow) {
        ctx.shadowColor = baseColor;
        ctx.shadowBlur = isZen ? 16 : 14;
      }
      drawRoundedRect(ctx, x, clampedTop, w, barH, Math.min(5, w * 0.35));
      ctx.fill();

      ctx.fillStyle = isNow
        ? isZen
          ? 'rgba(255,255,255,0.52)'
          : 'rgba(255,255,255,0.45)'
        : 'rgba(255,255,255,0.22)';
      ctx.fillRect(
        x + 1,
        clampedTop + 1,
        Math.max(0, w - 2),
        Math.min(3, barH * (isZen ? 0.28 : 0.3))
      );
      ctx.restore();
    }
  }

  if (isZen) {
    const strikeGlow = ctx.createLinearGradient(0, height - 10, 0, height);
    strikeGlow.addColorStop(0, 'rgba(0,0,0,0)');
    strikeGlow.addColorStop(1, pedalDownNow ? 'rgba(245, 158, 11, 0.38)' : 'rgba(34, 197, 94, 0.28)');
    ctx.fillStyle = strikeGlow;
    ctx.fillRect(0, height - 10, width, 10);
  }

  ctx.fillStyle = pedalDownNow ? '#f59e0b' : '#22c55e';
  ctx.fillRect(0, height - 2, width, 2);
}

export interface BottomKeyboardRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  noteRange: { minMidi: number; maxMidi: number };
  keyboardLayout: KeyboardLayout;
  activeKeyColors: Map<number, string>;
  variant: 'studio' | 'zen';
}

export function drawBottomKeyboardCanvasFrame(params: BottomKeyboardRenderParams): void {
  const { ctx: bCtx, width: bW, height: bH, noteRange, keyboardLayout, activeKeyColors, variant } = params;
  const isZen = variant === 'zen';

  bCtx.fillStyle = isZen ? '#07090d' : '#0f1116';
  bCtx.fillRect(0, 0, bW, bH);

  // Pass 1: White keys
  for (let m = noteRange.minMidi; m <= noteRange.maxMidi; m++) {
    const r = keyboardLayout.rects[m];
    if (!r || r.isBlack) continue;
    const x = r.x * bW;
    const w = r.w * bW;
    const activeCol = activeKeyColors.get(m);

    if (activeCol) {
      const grad = bCtx.createLinearGradient(0, 0, 0, bH);
      grad.addColorStop(0, activeCol);
      if (isZen) grad.addColorStop(0.75, activeCol);
      grad.addColorStop(1, '#ffffff');
      bCtx.fillStyle = grad;
    } else {
      const grad = bCtx.createLinearGradient(0, 0, 0, bH);
      grad.addColorStop(0, isZen ? '#dbe2ea' : '#e2e8f0');
      grad.addColorStop(isZen ? 0.12 : 0.14, '#ffffff');
      if (isZen) grad.addColorStop(0.92, '#eef2f6');
      grad.addColorStop(1, '#cbd5e1');
      bCtx.fillStyle = grad;
    }

    drawRoundedRect(bCtx, x + 0.5, 1, Math.max(2, w - 1), bH - 2, 3);
    bCtx.fill();

    if (!isZen && activeCol) {
      bCtx.fillStyle = activeCol;
      bCtx.globalAlpha = 0.72;
      bCtx.fillRect(x + 1, bH - 12, Math.max(1, w - 2), 9);
      bCtx.globalAlpha = 1;
    }

    bCtx.strokeStyle = '#334155';
    bCtx.lineWidth = 0.8;
    bCtx.stroke();

    const minLabelW = isZen ? 12 : 10;
    if (((m % 12) + 12) % 12 === 0 && w >= minLabelW) {
      bCtx.fillStyle = activeCol ? '#0f172a' : '#64748b';
      bCtx.font = isZen
        ? `700 ${Math.min(11, Math.floor(w * 0.54))}px ui-monospace, monospace`
        : `700 ${Math.min(10, Math.floor(w * 0.58))}px ui-monospace, monospace`;
      bCtx.textAlign = 'center';
      bCtx.textBaseline = 'bottom';
      bCtx.fillText(midiNumberToName(m), x + w / 2, bH - (isZen ? 5 : 4));
      bCtx.textAlign = 'left';
    }
  }

  // Pass 2: Black keys on top
  const blackH = bH * 0.62;
  for (let m = noteRange.minMidi; m <= noteRange.maxMidi; m++) {
    const r = keyboardLayout.rects[m];
    if (!r || !r.isBlack) continue;
    const x = r.x * bW;
    const w = r.w * bW;
    const activeCol = activeKeyColors.get(m);

    if (activeCol) {
      bCtx.fillStyle = activeCol;
    } else {
      const grad = bCtx.createLinearGradient(0, 0, 0, blackH);
      grad.addColorStop(0, isZen ? '#07090d' : '#090b0f');
      grad.addColorStop(isZen ? 0.84 : 0.85, isZen ? '#1b1f27' : '#1e222b');
      grad.addColorStop(1, isZen ? '#333a48' : '#333947');
      bCtx.fillStyle = grad;
    }

    drawRoundedRect(bCtx, x, 0, Math.max(2, w), blackH, 2.5);
    bCtx.fill();

    if (!activeCol) {
      bCtx.fillStyle = isZen ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.14)';
      bCtx.fillRect(x + 1, blackH - 4, Math.max(0, w - 2), 2);
    }

    bCtx.strokeStyle = '#020617';
    bCtx.lineWidth = 0.8;
    bCtx.stroke();
  }
}

export function pickPianoKeyAtPointer(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
  noteRange: { minMidi: number; maxMidi: number },
  layout: KeyboardLayout
): number | null {
  const rect = canvas.getBoundingClientRect();
  const nx = (clientX - rect.left) / rect.width;
  const ny = (clientY - rect.top) / rect.height;

  if (ny <= 0.62) {
    for (let m = noteRange.minMidi; m <= noteRange.maxMidi; m++) {
      const r = layout.rects[m];
      if (r && r.isBlack && nx >= r.x && nx <= r.x + r.w) {
        return m;
      }
    }
  }
  for (let m = noteRange.minMidi; m <= noteRange.maxMidi; m++) {
    const r = layout.rects[m];
    if (r && !r.isBlack && nx >= r.x && nx <= r.x + r.w) {
      return m;
    }
  }
  return null;
}
