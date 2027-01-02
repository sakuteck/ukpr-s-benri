import { AccidentalKind, SMUFL } from './scoreTypes';

export function diatonicToY(
  diatonicStep: number,
  staff: 'treble' | 'bass',
  trebleY: number,
  bassY: number,
  spacing: number
): number {
  const bottomStep = staff === 'treble' ? 30 : 18;
  const bottomLineY = (staff === 'treble' ? trebleY : bassY) + spacing * 4;
  return bottomLineY - (diatonicStep - bottomStep) * (spacing * 0.5);
}

export function drawCurlyGrandBrace(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  botY: number
) {
  const h = botY - topY;
  const w = Math.max(6.5, Math.min(14.5, h * 0.115));
  const x1 = x;
  const x3 = x1;
  const x2 = x1 - w;
  const y2 = topY + h * 0.5;
  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(x1, topY);
  ctx.bezierCurveTo(x2 - 0.9 * w, topY + 0.2 * h, x1 + 1.1 * w, y2 - 0.135 * h, x2, y2);
  ctx.bezierCurveTo(x1 + 1.1 * w, y2 + 0.135 * h, x2 - 0.9 * w, botY - 0.2 * h, x3, botY);
  ctx.bezierCurveTo(x2 - w, botY - 0.2 * h, x1 + 0.4 * w, y2 + 0.135 * h, x2, y2);
  ctx.bezierCurveTo(x1 + 0.4 * w, y2 - 0.135 * h, x2 - w, topY + 0.2 * h, x1, topY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawVectorClefFallback(
  ctx: CanvasRenderingContext2D,
  type: 'treble' | 'bass',
  x: number,
  staffY: number,
  spacing: number
) {
  ctx.save();
  ctx.strokeStyle = '#0f172a';
  ctx.fillStyle = '#0f172a';
  ctx.lineWidth = Math.max(1.5, spacing * 0.18);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (type === 'treble') {
    const gx = x + spacing * 1.15;
    const gy = staffY + spacing * 3;
    ctx.beginPath();
    ctx.arc(gx, gy, spacing * 0.8, 0, Math.PI * 1.65);
    ctx.bezierCurveTo(
      gx + spacing * 1.1,
      gy - spacing * 1.9,
      gx + spacing * 0.5,
      staffY - spacing * 1.1,
      gx - spacing * 0.1,
      staffY - spacing * 0.7
    );
    ctx.lineTo(gx + spacing * 0.12, staffY + spacing * 4.8);
    ctx.arc(gx - spacing * 0.3, staffY + spacing * 4.8, spacing * 0.4, 0, Math.PI, false);
    ctx.stroke();
  } else {
    const fx = x + spacing * 0.8;
    const fy = staffY + spacing * 1.05;
    ctx.beginPath();
    ctx.arc(fx, fy, spacing * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.bezierCurveTo(
      fx + spacing * 1.6,
      staffY - spacing * 0.2,
      fx + spacing * 1.6,
      staffY + spacing * 3.1,
      fx - spacing * 0.3,
      staffY + spacing * 3.6
    );
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(fx + spacing * 1.85, staffY + spacing * 0.55, spacing * 0.18, 0, Math.PI * 2);
    ctx.arc(fx + spacing * 1.85, staffY + spacing * 1.55, spacing * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawAccidentalGlyph(
  ctx: CanvasRenderingContext2D,
  kind: AccidentalKind,
  x: number,
  y: number,
  spacing: number,
  hasBravura: boolean,
  color = '#0f172a'
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  if (hasBravura) {
    ctx.font = `${spacing * 4}px Bravura`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const ch = kind === '#' ? SMUFL.accSharp : kind === 'b' ? SMUFL.accFlat : SMUFL.accNatural;
    ctx.fillText(ch, x, y);
  } else {
    const h = spacing * 1.55;
    const w = spacing * 0.68;
    ctx.lineWidth = Math.max(1.1, spacing * 0.14);
    if (kind === '#') {
      ctx.beginPath();
      ctx.moveTo(x + w * 0.25, y - h * 0.52);
      ctx.lineTo(x + w * 0.25, y + h * 0.55);
      ctx.moveTo(x + w * 0.72, y - h * 0.6);
      ctx.lineTo(x + w * 0.72, y + h * 0.48);
      ctx.stroke();
      ctx.lineWidth = Math.max(1.9, spacing * 0.25);
      ctx.beginPath();
      ctx.moveTo(x, y - h * 0.15);
      ctx.lineTo(x + w, y - h * 0.28);
      ctx.moveTo(x, y + h * 0.26);
      ctx.lineTo(x + w, y + h * 0.13);
      ctx.stroke();
    } else if (kind === 'b') {
      ctx.beginPath();
      ctx.moveTo(x + w * 0.18, y - h * 0.75);
      ctx.lineTo(x + w * 0.18, y + h * 0.35);
      ctx.bezierCurveTo(
        x + w * 0.95,
        y + h * 0.12,
        x + w * 0.85,
        y - h * 0.25,
        x + w * 0.18,
        y + h * 0.02
      );
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(x + w * 0.2, y - h * 0.58);
      ctx.lineTo(x + w * 0.2, y + h * 0.25);
      ctx.moveTo(x + w * 0.75, y - h * 0.25);
      ctx.lineTo(x + w * 0.75, y + h * 0.58);
      ctx.stroke();
      ctx.lineWidth = Math.max(1.8, spacing * 0.22);
      ctx.beginPath();
      ctx.moveTo(x + w * 0.2, y - h * 0.16);
      ctx.lineTo(x + w * 0.75, y - h * 0.26);
      ctx.moveTo(x + w * 0.2, y + h * 0.25);
      ctx.lineTo(x + w * 0.75, y + h * 0.15);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawNoteheadGlyph(
  ctx: CanvasRenderingContext2D,
  dur: 'w' | 'h' | 'q' | '8' | '16',
  centerX: number,
  y: number,
  spacing: number,
  hasBravura: boolean
) {
  const headW = dur === 'w' ? spacing * 1.56 : spacing * 1.18;
  const leftX = centerX - headW * 0.5;
  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#0f172a';
  if (hasBravura) {
    ctx.font = `${spacing * 4}px Bravura`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const ch = dur === 'w' ? SMUFL.noteheadWhole : dur === 'h' ? SMUFL.noteheadHalf : SMUFL.noteheadBlack;
    ctx.fillText(ch, leftX, y);
  } else {
    const rx = headW * 0.5;
    const ry = spacing * 0.46;
    ctx.translate(centerX, y);
    ctx.rotate(-0.32);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    if (dur === 'q' || dur === '8' || dur === '16') {
      ctx.fill();
    } else {
      ctx.lineWidth = Math.max(1.4, spacing * 0.2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawRestGlyph(
  ctx: CanvasRenderingContext2D,
  dur: 'w' | 'h' | 'q' | '8' | '16',
  dots: number,
  centerX: number,
  staffY: number,
  spacing: number,
  hasBravura: boolean
) {
  ctx.save();
  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = '#64748b';
  const color = '#64748b';
  if (dur === 'w' || dur === 'h') {
    const rw = spacing * 1.25;
    const rh = spacing * 0.46;
    const y = dur === 'w' ? staffY + spacing : staffY + spacing * 2 - rh;
    ctx.fillRect(centerX - rw * 0.5, y, rw, rh);
    if (dots > 0) {
      ctx.beginPath();
      ctx.arc(centerX + rw * 0.85, staffY + spacing * 1.5, spacing * 0.19, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  const cy = staffY + spacing * 2;
  if (hasBravura) {
    ctx.font = `${spacing * 4}px Bravura`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const ch = dur === 'q' ? SMUFL.restQuarter : dur === '8' ? SMUFL.rest8th : SMUFL.rest16th;
    ctx.fillText(ch, centerX, cy);
  } else {
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1.5, spacing * 0.2);
    if (dur === 'q') {
      ctx.beginPath();
      ctx.moveTo(centerX - spacing * 0.2, cy - spacing * 1.1);
      ctx.lineTo(centerX + spacing * 0.3, cy - spacing * 0.35);
      ctx.lineTo(centerX - spacing * 0.22, cy + spacing * 0.3);
      ctx.lineTo(centerX + spacing * 0.24, cy + spacing * 1.0);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(centerX - spacing * 0.22, cy - spacing * 0.45, spacing * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(centerX + spacing * 0.25, cy - spacing * 0.55);
      ctx.lineTo(centerX - spacing * 0.2, cy + spacing * 0.95);
      ctx.stroke();
    }
  }
  if (dots > 0) {
    ctx.beginPath();
    ctx.arc(centerX + spacing * 0.95, staffY + spacing * 1.5, spacing * 0.19, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawCurvedTie(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dir: 1 | -1,
  spacing: number
) {
  const span = x2 - x1;
  if (span < 4) return;
  const arcDepth = Math.min(spacing * 1.45, Math.max(spacing * 0.55, span * 0.16));
  const thickness = Math.max(1.3, spacing * 0.21);
  const midX = (x1 + x2) * 0.5;
  const midY = (y1 + y2) * 0.5;
  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(midX, midY + dir * arcDepth, x2, y2);
  ctx.quadraticCurveTo(midX, midY + dir * (arcDepth + thickness), x1, y1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
