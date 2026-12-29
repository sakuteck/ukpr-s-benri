import {
  ParsedPianoMidi,
  MidiNote,
  isBlackKey,
  midiNumberToName,
} from '../midiPianoParser';
import {
  drawRoundedRect,
  resizeCanvasToDisplay,
} from './keyboardCanvas';

export interface SchedulerEvent {
  timeSec: number;
  kind: 'note_on' | 'note_off' | 'cc';
  track: number;
  channel: number;
  midi: number;
  velocity: number;
  controller: number;
  value: number;
  isDrum: boolean;
}

export function formatTimeMMSS(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatTimeShort(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getDisplayTrackTitle(fileName: string): string {
  if (fileName.includes('Midnight_Tokyo_Drive')) return 'Midnight Tokyo Drive (J-Pop Jazz)';
  if (fileName.includes('Nocturne_Prelude')) return 'Nocturne in D Minor';
  return fileName.replace(/\.(midi?|MID)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Piano Performance';
}

export function formatCacheSize(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface PianoRollRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  curTime: number;
  midiData: ParsedPianoMidi;
  filteredNotes: MidiNote[];
  noteRange: { minMidi: number; maxMidi: number };
  pixelsPerSec: number;
  rowHeight: number;
  autoFollow: boolean;
  isPlaying: boolean;
  userScrolledManuallyRef: { current: boolean };
  viewScrollXRef: { current: number };
  viewScrollYRef: { current: number };
  activeKeyColors: Map<number, string>;
  trackColorMap: Map<number, string>;
  rulerCanvas: HTMLCanvasElement | null;
  leftKeysCanvas: HTMLCanvasElement | null;
}

export function drawPianoRollCanvasFrame(params: PianoRollRenderParams): void {
  const {
    ctx,
    width,
    height,
    curTime,
    midiData,
    filteredNotes,
    noteRange,
    pixelsPerSec,
    rowHeight,
    autoFollow,
    isPlaying,
    userScrolledManuallyRef,
    viewScrollXRef,
    viewScrollYRef,
    activeKeyColors,
    trackColorMap,
    rulerCanvas,
    leftKeysCanvas,
  } = params;

  const pedalStripH = 16;
  const gridH = Math.max(40, height - pedalStripH);
  const totalKeys = noteRange.maxMidi - noteRange.minMidi + 1;
  const totalContentW = Math.max(width, (midiData.durationSec + 2) * pixelsPerSec);
  const totalContentH = totalKeys * rowHeight;

  if (autoFollow && !userScrolledManuallyRef.current && isPlaying) {
    const playX = curTime * pixelsPerSec;
    const anchorX = width * 0.28;
    if (playX > viewScrollXRef.current + width * 0.72 || playX < viewScrollXRef.current + 20) {
      viewScrollXRef.current = Math.max(0, Math.min(totalContentW - width, playX - anchorX));
    } else if (playX > anchorX) {
      viewScrollXRef.current = Math.max(0, Math.min(totalContentW - width, playX - anchorX));
    }
  }

  viewScrollXRef.current = Math.max(0, Math.min(Math.max(0, totalContentW - width), viewScrollXRef.current));
  viewScrollYRef.current = Math.max(0, Math.min(Math.max(0, totalContentH - gridH), viewScrollYRef.current));

  const sx = viewScrollXRef.current;
  const sy = viewScrollYRef.current;

  // --- Background Key Lanes ---
  ctx.fillStyle = '#14171d';
  ctx.fillRect(0, 0, width, height);

  for (let m = noteRange.maxMidi; m >= noteRange.minMidi; m--) {
    const idx = noteRange.maxMidi - m;
    const y = idx * rowHeight - sy;
    if (y + rowHeight < 0 || y > gridH) continue;

    const black = isBlackKey(m);
    const isActiveRow = activeKeyColors.has(m);

    if (isActiveRow) {
      ctx.fillStyle = 'rgba(34, 197, 94, 0.085)';
    } else if (black) {
      ctx.fillStyle = '#111318';
    } else {
      ctx.fillStyle = '#191c23';
    }
    ctx.fillRect(0, y, width, rowHeight);

    const isC = ((m % 12) + 12) % 12 === 0;
    ctx.fillStyle = isC ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.04)';
    ctx.fillRect(0, y + rowHeight - 1, width, 1);
  }

  // --- Vertical Bar & Beat Gridlines ---
  const visStartSec = sx / pixelsPerSec;
  const visEndSec = (sx + width) / pixelsPerSec;

  for (const mk of midiData.barMarkers) {
    if (mk.timeSec < visStartSec - 0.5) continue;
    if (mk.timeSec > visEndSec + 0.5) break;
    const x = Math.round(mk.timeSec * pixelsPerSec - sx) + 0.5;
    ctx.strokeStyle = mk.isBarStart
      ? 'rgba(255, 255, 255, 0.18)'
      : 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = mk.isBarStart ? 1.2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, gridH);
    ctx.stroke();
  }

  // --- Note Bars ---
  for (const n of filteredNotes) {
    if (n.endSec < visStartSec) continue;
    if (n.startSec > visEndSec) break;
    if (n.midi < noteRange.minMidi || n.midi > noteRange.maxMidi) continue;

    const y = (noteRange.maxMidi - n.midi) * rowHeight - sy + 1;
    if (y + rowHeight < 0 || y > gridH) continue;

    const x = n.startSec * pixelsPerSec - sx;
    const w = Math.max(3, (n.endSec - n.startSec) * pixelsPerSec - 1);
    const h = Math.max(3, rowHeight - 2);
    const isNowPlaying = n.startSec <= curTime && n.endSec >= curTime;
    const baseColor = trackColorMap.get(n.track) || '#22c55e';
    const velAlpha = 0.55 + (n.velocity / 127) * 0.45;

    ctx.save();
    if (isNowPlaying) {
      ctx.shadowColor = baseColor;
      ctx.shadowBlur = 12;
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = velAlpha;
    }

    ctx.fillStyle = isNowPlaying ? '#ffffff' : baseColor;
    drawRoundedRect(ctx, x, y, w, h, Math.min(4, h * 0.35));
    ctx.fill();

    if (isNowPlaying) {
      ctx.fillStyle = baseColor;
      drawRoundedRect(ctx, x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2), Math.min(3, h * 0.3));
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(x + 1, y + 1, Math.max(0, w - 2), Math.max(1, Math.min(3, h * 0.25)));
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(x + 1, y, Math.max(0, w - 2), Math.min(2, h * 0.22));
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    if (w >= 28 && h >= 11) {
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#07110a';
      ctx.font = `700 ${Math.min(10, Math.floor(h - 2))}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textBaseline = 'middle';
      ctx.fillText(n.name, x + 4, y + h / 2 + 0.5, w - 6);
    }
    ctx.restore();
  }

  // --- Sustain Pedal Strip ---
  ctx.fillStyle = '#0e1015';
  ctx.fillRect(0, gridH, width, pedalStripH);
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(0, gridH, width, 1);

  for (const seg of midiData.pedalSegments) {
    if (seg.endSec < visStartSec) continue;
    if (seg.startSec > visEndSec) break;
    const px = seg.startSec * pixelsPerSec - sx;
    const pw = Math.max(2, (seg.endSec - seg.startSec) * pixelsPerSec);
    ctx.fillStyle =
      seg.startSec <= curTime && seg.endSec >= curTime
        ? 'rgba(245, 158, 11, 0.88)'
        : 'rgba(245, 158, 11, 0.42)';
    ctx.fillRect(px, gridH + 3, pw, pedalStripH - 6);
  }

  ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
  ctx.font = '700 9px ui-monospace, monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText('PEDAL', 6, gridH + pedalStripH / 2 + 0.5);

  // --- Playhead Line ---
  const playheadX = curTime * pixelsPerSec - sx;
  if (playheadX >= -2 && playheadX <= width + 2) {
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(playheadX, 0);
    ctx.lineTo(playheadX, height);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(34, 197, 94, 0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(playheadX, 0);
    ctx.lineTo(playheadX, height);
    ctx.stroke();
  }

  // --- Top Time Ruler Canvas ---
  const rulerRes = resizeCanvasToDisplay(rulerCanvas);
  if (rulerRes && rulerRes.ctx) {
    const { ctx: rCtx, width: rW, height: rH } = rulerRes;
    rCtx.fillStyle = '#20232a';
    rCtx.fillRect(0, 0, rW, rH);
    rCtx.fillStyle = 'rgba(255,255,255,0.08)';
    rCtx.fillRect(0, rH - 1, rW, 1);

    let lastLabelX = -100;
    for (const mk of midiData.barMarkers) {
      if (mk.timeSec < visStartSec - 0.5) continue;
      if (mk.timeSec > visEndSec + 0.5) break;
      const x = Math.round(mk.timeSec * pixelsPerSec - sx);

      if (mk.isBarStart) {
        rCtx.fillStyle = 'rgba(255,255,255,0.35)';
        rCtx.fillRect(x, rH - 10, 1, 10);
        if (x - lastLabelX >= 28) {
          rCtx.fillStyle = '#cbd5e1';
          rCtx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
          rCtx.textBaseline = 'top';
          rCtx.fillText(String(mk.bar), x + 4, 4);
          lastLabelX = x;
        }
      } else if (pixelsPerSec >= 90) {
        rCtx.fillStyle = 'rgba(255,255,255,0.14)';
        rCtx.fillRect(x, rH - 5, 1, 5);
      }
    }

    if (playheadX >= -10 && playheadX <= rW + 10) {
      rCtx.fillStyle = '#22c55e';
      rCtx.beginPath();
      rCtx.moveTo(playheadX - 6, 0);
      rCtx.lineTo(playheadX + 6, 0);
      rCtx.lineTo(playheadX + 6, 10);
      rCtx.lineTo(playheadX, rH - 1);
      rCtx.lineTo(playheadX - 6, 10);
      rCtx.closePath();
      rCtx.fill();
    }
  }

  // --- Left Vertical Piano Keys Canvas ---
  const leftRes = resizeCanvasToDisplay(leftKeysCanvas);
  if (leftRes && leftRes.ctx) {
    const { ctx: lCtx, width: lW } = leftRes;
    lCtx.fillStyle = '#181a20';
    lCtx.fillRect(0, 0, lW, height);

    for (let m = noteRange.maxMidi; m >= noteRange.minMidi; m--) {
      const idx = noteRange.maxMidi - m;
      const y = idx * rowHeight - sy;
      if (y + rowHeight < 0 || y > gridH) continue;

      const black = isBlackKey(m);
      const activeCol = activeKeyColors.get(m);

      if (activeCol) {
        lCtx.fillStyle = activeCol;
        lCtx.fillRect(0, y, lW - 1, rowHeight - 0.5);
      } else if (black) {
        lCtx.fillStyle = '#111318';
        lCtx.fillRect(0, y, lW * 0.64, rowHeight - 0.5);
        lCtx.fillStyle = '#d1d5db';
        lCtx.fillRect(lW * 0.64, y, lW * 0.36 - 1, rowHeight - 0.5);
      } else {
        lCtx.fillStyle = '#f1f5f9';
        lCtx.fillRect(0, y, lW - 1, rowHeight - 0.5);
      }

      lCtx.fillStyle = '#334155';
      lCtx.fillRect(0, y + rowHeight - 1, lW, 1);

      const isC = ((m % 12) + 12) % 12 === 0;
      if (isC && rowHeight >= 9) {
        lCtx.fillStyle = activeCol ? '#ffffff' : '#475569';
        lCtx.font = `800 ${Math.min(10, rowHeight - 1)}px ui-monospace, monospace`;
        lCtx.textAlign = 'right';
        lCtx.textBaseline = 'middle';
        lCtx.fillText(midiNumberToName(m), lW - 4, y + rowHeight / 2 + 0.5);
        lCtx.textAlign = 'left';
      }
    }

    lCtx.fillStyle = '#0e1015';
    lCtx.fillRect(0, gridH, lW, pedalStripH);
  }
}
