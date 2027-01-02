import {
  computeGrandStaffGeometry,
  computeMeasureColumnWidths,
  isBravuraReady,
} from './scoreLayout';
import {
  diatonicToY,
  drawAccidentalGlyph,
  drawCurlyGrandBrace,
  drawCurvedTie,
  drawNoteheadGlyph,
  drawRestGlyph,
  drawVectorClefFallback,
} from './scorePrimitives';
import {
  AccidentalKind,
  BASS_FLAT_DIATONIC,
  BASS_SHARP_DIATONIC,
  EngravedEvent,
  EngravedMeasureMeta,
  KeySignatureInfo,
  MeasureHitNote,
  RenderedMeasureBitmap,
  SMUFL,
  StaffVoicePlan,
  TREBLE_FLAT_DIATONIC,
  TREBLE_SHARP_DIATONIC,
} from './scoreTypes';

export function renderPinnedScoreHeader(
  width: number,
  height: number,
  dpr: number,
  timeSig: string,
  keySig?: KeySignatureInfo
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { trebleY, bassY, spacing } = computeGrandStaffGeometry(height);
  const hasBravura = isBravuraReady();

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  const staveLeftX = Math.max(10, Math.round(spacing * 1.75));
  const staffEndX = width;

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1;
  for (let l = 0; l < 5; l++) {
    const ty = Math.round(trebleY + l * spacing) + 0.5;
    const by = Math.round(bassY + l * spacing) + 0.5;
    ctx.beginPath();
    ctx.moveTo(staveLeftX, ty);
    ctx.lineTo(staffEndX, ty);
    ctx.moveTo(staveLeftX, by);
    ctx.lineTo(staffEndX, by);
    ctx.stroke();
  }

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(1.15, spacing * 0.16);
  ctx.beginPath();
  ctx.moveTo(staveLeftX, trebleY);
  ctx.lineTo(staveLeftX, bassY + spacing * 4);
  ctx.stroke();
  drawCurlyGrandBrace(ctx, staveLeftX - 1.5, trebleY, bassY + spacing * 4);

  const clefX = staveLeftX + spacing * 0.45;
  if (hasBravura) {
    ctx.fillStyle = '#0f172a';
    ctx.font = `${spacing * 4}px Bravura`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(SMUFL.gClef, clefX, trebleY + spacing * 3);
    ctx.fillText(SMUFL.fClef, clefX, bassY + spacing * 1);
  } else {
    drawVectorClefFallback(ctx, 'treble', clefX, trebleY, spacing);
    drawVectorClefFallback(ctx, 'bass', clefX, bassY, spacing);
  }

  let cursorX = clefX + spacing * 2.85;

  if (keySig && keySig.count > 0 && keySig.accType) {
    const accStep = spacing * 0.88;
    const trebleOrder = keySig.accType === '#' ? TREBLE_SHARP_DIATONIC : TREBLE_FLAT_DIATONIC;
    const bassOrder = keySig.accType === '#' ? BASS_SHARP_DIATONIC : BASS_FLAT_DIATONIC;
    for (let k = 0; k < Math.min(6, keySig.count); k++) {
      const ty = diatonicToY(trebleOrder[k], 'treble', trebleY, bassY, spacing);
      const by = diatonicToY(bassOrder[k], 'bass', trebleY, bassY, spacing);
      drawAccidentalGlyph(ctx, keySig.accType, cursorX, ty, spacing, hasBravura, '#0f172a');
      drawAccidentalGlyph(ctx, keySig.accType, cursorX, by, spacing, hasBravura, '#0f172a');
      cursorX += accStep;
    }
    cursorX += spacing * 0.45;
  }

  const [numStr, denStr] = (timeSig || '4/4').split('/');
  const tsCenterX = Math.min(width - spacing * 1.15, cursorX + spacing * 0.85);
  const drawTs = (staffY: number) => {
    if (hasBravura && /^\d+$/.test(numStr) && /^\d+$/.test(denStr)) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `${spacing * 4}px Bravura`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const toSmuflDigits = (s: string) =>
        s
          .split('')
          .map((ch) => String.fromCodePoint(SMUFL.timeSigZero + Number(ch)))
          .join('');
      ctx.fillText(toSmuflDigits(numStr), tsCenterX, staffY + spacing * 1);
      ctx.fillText(toSmuflDigits(denStr), tsCenterX, staffY + spacing * 3);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(spacing * 1.95)}px Academico, Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(numStr || '4', tsCenterX, staffY + spacing * 1.0);
      ctx.fillText(denStr || '4', tsCenterX, staffY + spacing * 3.0);
    }
  };
  drawTs(trebleY);
  drawTs(bassY);

  return canvas;
}

export function renderMeasureBitmap(
  meta: EngravedMeasureMeta,
  height: number,
  dpr: number
): RenderedMeasureBitmap {
  const { trebleY, bassY, spacing } = computeGrandStaffGeometry(height);
  const hasBravura = isBravuraReady();

  const layout = computeMeasureColumnWidths(
    meta.treble.events,
    meta.bass.events,
    meta.keySig,
    meta.startSec,
    meta.endSec,
    spacing
  );
  const renderWidth = layout.totalWidth;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(renderWidth * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      canvas,
      width: renderWidth,
      height,
      contentStartX: layout.contentStartX,
      contentEndX: layout.contentEndX,
      beatAnchors: layout.beatAnchors,
      hits: [],
    };
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, renderWidth, height);

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1;
  for (let l = 0; l < 5; l++) {
    const ty = Math.round(trebleY + l * spacing) + 0.5;
    const by = Math.round(bassY + l * spacing) + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, ty);
    ctx.lineTo(renderWidth, ty);
    ctx.moveTo(0, by);
    ctx.lineTo(renderWidth, by);
    ctx.stroke();
  }

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(renderWidth - 0.75, trebleY);
  ctx.lineTo(renderWidth - 0.75, bassY + spacing * 4);
  ctx.stroke();

  ctx.save();
  ctx.fillStyle = '#64748b';
  ctx.font = `italic 600 ${Math.max(8, Math.round(spacing * 1.15))}px Academico, Georgia, serif`;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  ctx.fillText(String(meta.bar), 4, Math.max(10, trebleY - spacing * 0.45));

  if (meta.showTempoMark) {
    const tx = Math.max(22, layout.contentStartX - 2);
    const ty = Math.max(10, trebleY - spacing * 0.85);
    const noteR = Math.max(2.2, spacing * 0.34);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(tx + noteR, ty - noteR, noteR, noteR * 0.68, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(0.95, spacing * 0.13);
    ctx.strokeStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(tx + noteR * 1.8, ty - noteR);
    ctx.lineTo(tx + noteR * 1.8, Math.max(1, ty - spacing * 1.25));
    ctx.stroke();
    ctx.font = `700 ${Math.max(8.5, Math.round(spacing * 1.2))}px Academico, Georgia, serif`;
    ctx.textBaseline = 'bottom';
    ctx.fillText(`= ${meta.bpm}`, tx + noteR * 2.7, ty);
  }

  if (meta.dynamicMark) {
    const midY = (trebleY + spacing * 4 + bassY) * 0.5 + spacing * 0.35;
    ctx.fillStyle = '#0f172a';
    ctx.font = `italic 700 ${Math.max(9.5, Math.round(spacing * 1.45))}px Academico, Georgia, serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.dynamicMark, Math.max(5, layout.contentStartX - 2), midY);
  }
  ctx.restore();

  const beatXMap = new Map<number, number>();
  for (const c of layout.columns) {
    beatXMap.set(Math.round(c.slice.startBeat * 12), c.centerX);
  }
  const xForBeat = (b: number) =>
    beatXMap.get(Math.round(b * 12)) ??
    layout.contentStartX + (b / Math.max(1, meta.quarterBeats)) * (layout.contentEndX - layout.contentStartX);

  const hits: MeasureHitNote[] = [];

  const drawStaff = (staff: 'treble' | 'bass', plan: StaffVoicePlan) => {
    const staffY = staff === 'treble' ? trebleY : bassY;
    const headW = spacing * 1.18;
    const stemWidth = Math.max(1.15, spacing * 0.135);
    const baseStemLen = spacing * 3.35;

    if (plan.octaveShift !== 0 && plan.events.some((e) => !e.isRest)) {
      const label = plan.octaveShift === 1 ? '8va' : '8vb';
      const by = plan.octaveShift === 1 ? staffY - spacing * 1.65 : staffY + spacing * 5.65;
      const startX = Math.max(12, layout.contentStartX - spacing * 0.5);
      const endX = renderWidth - 6;
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#334155';
      ctx.font = `italic 700 ${Math.max(10, Math.round(spacing * 1.25))}px Academico, Georgia, serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText(label, startX, by);
      const textW = ctx.measureText(label).width + 4;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(startX + textW, by);
      ctx.lineTo(endX, by);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(endX, by);
      ctx.lineTo(endX, by + (plan.octaveShift === 1 ? spacing * 0.65 : -spacing * 0.65));
      ctx.stroke();
      ctx.restore();
    }

    const barAccState = new Map<number, AccidentalKind | null>();
    const getActiveAcc = (diatonicStep: number, letterIdx: number): AccidentalKind | null => {
      if (barAccState.has(diatonicStep)) return barAccState.get(diatonicStep) ?? null;
      return meta.keySig.letterAlterations[letterIdx];
    };

    interface PlacedEvent {
      ev: EngravedEvent;
      centerX: number;
      stemX: number;
      noteYs: number[];
      noteXs: number[];
      outerHeadY: number;
      innerHeadY: number;
      stemTipY: number;
    }

    const placedList: PlacedEvent[] = [];

    for (const ev of plan.events) {
      const centerX = xForBeat(ev.startBeat);
      if (ev.isRest || ev.notes.length === 0) {
        drawRestGlyph(ctx, ev.durType, ev.dots, centerX, staffY, spacing, hasBravura);
        continue;
      }

      const nhW = ev.durType === 'w' ? spacing * 1.56 : headW;
      const noteYs = ev.notes.map((n) => diatonicToY(n.diatonicStep, staff, trebleY, bassY, spacing));

      const displacedCols: number[] = new Array(ev.notes.length).fill(0);
      if (ev.stemDir === 1) {
        for (let i = 1; i < ev.notes.length; i++) {
          if (ev.notes[i].diatonicStep - ev.notes[i - 1].diatonicStep === 1 && displacedCols[i - 1] === 0) {
            displacedCols[i] = 1;
          }
        }
      } else {
        for (let i = ev.notes.length - 2; i >= 0; i--) {
          if (ev.notes[i + 1].diatonicStep - ev.notes[i].diatonicStep === 1 && displacedCols[i + 1] === 0) {
            displacedCols[i] = -1;
          }
        }
      }

      const noteXs = displacedCols.map((dc) => centerX + dc * (nhW - stemWidth));
      const stemX =
        ev.stemDir === 1
          ? centerX + nhW * 0.5 - stemWidth * 0.65
          : centerX - nhW * 0.5 + stemWidth * 0.65;

      const minStep = ev.notes[0].diatonicStep;
      const maxStep = ev.notes[ev.notes.length - 1].diatonicStep;
      const bottomStaffStep = staff === 'treble' ? 30 : 18;
      const topStaffStep = staff === 'treble' ? 38 : 26;

      ctx.save();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1, spacing * 0.12);
      const ledgerHalfW = nhW * 0.72;
      const minCenterX = Math.min(...noteXs);
      const maxCenterX = Math.max(...noteXs);

      for (let st = bottomStaffStep - 2; st >= minStep; st -= 2) {
        const ly = Math.round(diatonicToY(st, staff, trebleY, bassY, spacing)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(minCenterX - ledgerHalfW, ly);
        ctx.lineTo(maxCenterX + ledgerHalfW, ly);
        ctx.stroke();
      }
      for (let st = topStaffStep + 2; st <= maxStep; st += 2) {
        const ly = Math.round(diatonicToY(st, staff, trebleY, bassY, spacing)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(minCenterX - ledgerHalfW, ly);
        ctx.lineTo(maxCenterX + ledgerHalfW, ly);
        ctx.stroke();
      }
      ctx.restore();

      const neededAcc: { idx: number; kind: AccidentalKind; y: number }[] = [];
      for (let i = ev.notes.length - 1; i >= 0; i--) {
        const n = ev.notes[i];
        const prevState = getActiveAcc(n.diatonicStep, n.letterIdx);
        if (n.accidental !== prevState) {
          const drawKind: AccidentalKind = n.accidental ?? 'n';
          neededAcc.push({ idx: i, kind: drawKind, y: noteYs[i] });
          barAccState.set(n.diatonicStep, n.accidental);
        }
      }

      if (neededAcc.length > 0) {
        const colBoxes: number[][] = [];
        const leftmostHeadEdge = minCenterX - nhW * 0.5;
        const colStep = spacing * 0.92;
        for (const item of neededAcc) {
          let chosenCol = 0;
          while (chosenCol < 4) {
            const ys = colBoxes[chosenCol] || [];
            if (!ys.some((py) => Math.abs(py - item.y) < spacing * 1.45)) break;
            chosenCol++;
          }
          if (!colBoxes[chosenCol]) colBoxes[chosenCol] = [];
          colBoxes[chosenCol].push(item.y);
          const ax = leftmostHeadEdge - spacing * 0.35 - (chosenCol + 1) * colStep;
          drawAccidentalGlyph(ctx, item.kind, ax, item.y, spacing, hasBravura, '#0f172a');
        }
      }

      for (let i = 0; i < ev.notes.length; i++) {
        const n = ev.notes[i];
        const nx = noteXs[i];
        const ny = noteYs[i];
        drawNoteheadGlyph(ctx, ev.durType, nx, ny, spacing, hasBravura);

        if (ev.dots > 0) {
          const onLine = n.diatonicStep % 2 === 0;
          const dotY = onLine ? ny - spacing * 0.42 : ny;
          const dotX = maxCenterX + nhW * 0.5 + spacing * 0.42;
          ctx.save();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(dotX, dotY, spacing * 0.19, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        hits.push({
          midi: n.midi,
          startSec: ev.startSec,
          endSec: ev.endSec,
          x: nx,
          y: ny,
          staff,
          track: n.track,
        });

        if (n.tieIn && ev.startBeat < 0.15) {
          const tieDir: 1 | -1 = ev.stemDir === 1 ? 1 : -1;
          drawCurvedTie(
            ctx,
            2,
            ny + tieDir * spacing * 0.25,
            nx - nhW * 0.55,
            ny + tieDir * spacing * 0.25,
            tieDir,
            spacing
          );
        }
        if (n.tieOut && Math.abs(ev.endSec - meta.endSec) < 0.15) {
          const tieDir: 1 | -1 = ev.stemDir === 1 ? 1 : -1;
          drawCurvedTie(
            ctx,
            nx + nhW * 0.55,
            ny + tieDir * spacing * 0.25,
            renderWidth - 2,
            ny + tieDir * spacing * 0.25,
            tieDir,
            spacing
          );
        }
      }

      const outerHeadY = ev.stemDir === 1 ? noteYs[0] : noteYs[noteYs.length - 1];
      const innerHeadY = ev.stemDir === 1 ? noteYs[noteYs.length - 1] : noteYs[0];
      const midStaffY = staffY + spacing * 2;
      let stemTipY = innerHeadY - ev.stemDir * baseStemLen;
      if (ev.stemDir === 1 && stemTipY > midStaffY) stemTipY = midStaffY;
      if (ev.stemDir === -1 && stemTipY < midStaffY) stemTipY = midStaffY;

      placedList.push({
        ev,
        centerX,
        stemX,
        noteYs,
        noteXs,
        outerHeadY,
        innerHeadY,
        stemTipY,
      });
    }

    for (let i = 0; i < placedList.length - 1; i++) {
      const a = placedList[i];
      if (!a.ev.tieToNext) continue;
      let b: PlacedEvent | null = null;
      for (let j = i + 1; j < placedList.length; j++) {
        if (placedList[j].ev.voiceIndex === a.ev.voiceIndex && !placedList[j].ev.isRest) {
          b = placedList[j];
          break;
        }
      }
      if (!b) continue;
      for (let k = 0; k < a.ev.notes.length; k++) {
        const na = a.ev.notes[k];
        const bIdx = b.ev.notes.findIndex((nb) => nb.midi === na.midi);
        if (bIdx === -1) continue;
        const tieDir: 1 | -1 = a.ev.stemDir === 1 ? 1 : -1;
        const x1 = a.noteXs[k] + headW * 0.45;
        const x2 = b.noteXs[bIdx] - headW * 0.45;
        const y = a.noteYs[k] + tieDir * spacing * 0.25;
        drawCurvedTie(ctx, x1, y, x2, y, tieDir, spacing);
      }
    }

    const beamedGroups = new Map<number, PlacedEvent[]>();
    for (const p of placedList) {
      if (p.ev.durType === 'w') continue;
      if (p.ev.beamGroupId !== undefined) {
        const arr = beamedGroups.get(p.ev.beamGroupId) || [];
        arr.push(p);
        beamedGroups.set(p.ev.beamGroupId, arr);
        continue;
      }

      ctx.save();
      ctx.strokeStyle = '#0f172a';
      ctx.fillStyle = '#0f172a';
      ctx.lineWidth = stemWidth;
      ctx.beginPath();
      ctx.moveTo(p.stemX, p.outerHeadY);
      ctx.lineTo(p.stemX, p.stemTipY);
      ctx.stroke();

      if (p.ev.durType === '8' || p.ev.durType === '16') {
        if (hasBravura) {
          ctx.font = `${spacing * 4}px Bravura`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
          const flagGlyph =
            p.ev.stemDir === 1
              ? p.ev.durType === '16'
                ? SMUFL.flag16thUp
                : SMUFL.flag8thUp
              : p.ev.durType === '16'
                ? SMUFL.flag16thDown
                : SMUFL.flag8thDown;
          ctx.fillText(flagGlyph, p.stemX - stemWidth * 0.5, p.stemTipY);
        } else {
          const count = p.ev.durType === '16' ? 2 : 1;
          for (let f = 0; f < count; f++) {
            const fy = p.stemTipY + p.ev.stemDir * (f * spacing * 0.65);
            ctx.beginPath();
            ctx.lineWidth = Math.max(1.6, spacing * 0.24);
            ctx.moveTo(p.stemX, fy);
            ctx.quadraticCurveTo(
              p.stemX + spacing * 1.15,
              fy + p.ev.stemDir * spacing * 0.65,
              p.stemX + spacing * 0.85,
              fy + p.ev.stemDir * spacing * 1.75
            );
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    const primaryBeamH = Math.max(2.6, spacing * 0.48);
    const secondaryBeamH = Math.max(2.1, spacing * 0.36);
    const beamGap = spacing * 0.26;

    for (const grp of beamedGroups.values()) {
      if (grp.length < 2) continue;
      const dir = grp[0].ev.stemDir;
      const xFirst = grp[0].stemX;
      const xLast = grp[grp.length - 1].stemX;
      const dxSpan = Math.max(1, xLast - xFirst);

      const rawSlope = (grp[grp.length - 1].innerHeadY - grp[0].innerHeadY) / dxSpan;
      const slope = Math.max(-0.28, Math.min(0.28, rawSlope * 0.65));

      const minStem = spacing * 2.9;
      let yAtFirst = grp[0].stemTipY;
      for (const p of grp) {
        const lineYAtP = yAtFirst + slope * (p.stemX - xFirst);
        if (dir === 1) {
          const maxAllowedY = p.innerHeadY - minStem;
          if (lineYAtP > maxAllowedY) yAtFirst -= lineYAtP - maxAllowedY;
        } else {
          const minAllowedY = p.innerHeadY + minStem;
          if (lineYAtP < minAllowedY) yAtFirst += minAllowedY - lineYAtP;
        }
      }
      const beamYAt = (x: number) => yAtFirst + slope * (x - xFirst);

      ctx.save();
      ctx.strokeStyle = '#0f172a';
      ctx.fillStyle = '#0f172a';

      ctx.lineWidth = stemWidth;
      for (const p of grp) {
        ctx.beginPath();
        ctx.moveTo(p.stemX, p.outerHeadY);
        ctx.lineTo(p.stemX, beamYAt(p.stemX));
        ctx.stroke();
      }

      const y1Top = beamYAt(xFirst);
      const y2Top = beamYAt(xLast);
      const bOff = dir * primaryBeamH;
      ctx.beginPath();
      ctx.moveTo(xFirst - stemWidth * 0.5, y1Top);
      ctx.lineTo(xLast + stemWidth * 0.5, y2Top);
      ctx.lineTo(xLast + stemWidth * 0.5, y2Top + bOff);
      ctx.lineTo(xFirst - stemWidth * 0.5, y1Top + bOff);
      ctx.closePath();
      ctx.fill();

      const secOffset = dir * (primaryBeamH + beamGap);
      const sOff = dir * secondaryBeamH;
      const hookLen = Math.min(spacing * 1.05, dxSpan * 0.42);

      for (let i = 0; i < grp.length; i++) {
        if (grp[i].ev.durType !== '16') continue;
        let j = i;
        while (j + 1 < grp.length && grp[j + 1].ev.durType === '16') j++;
        if (j > i) {
          const sx1 = grp[i].stemX;
          const sx2 = grp[j].stemX;
          const sy1 = beamYAt(sx1) + secOffset;
          const sy2 = beamYAt(sx2) + secOffset;
          ctx.beginPath();
          ctx.moveTo(sx1 - stemWidth * 0.5, sy1);
          ctx.lineTo(sx2 + stemWidth * 0.5, sy2);
          ctx.lineTo(sx2 + stemWidth * 0.5, sy2 + sOff);
          ctx.lineTo(sx1 - stemWidth * 0.5, sy1 + sOff);
          ctx.closePath();
          ctx.fill();
        } else {
          const px = grp[i].stemX;
          const pointRight = i === 0;
          const hx1 = pointRight ? px : px - hookLen;
          const hx2 = pointRight ? px + hookLen : px;
          const hy1 = beamYAt(hx1) + secOffset;
          const hy2 = beamYAt(hx2) + secOffset;
          ctx.beginPath();
          ctx.moveTo(hx1, hy1);
          ctx.lineTo(hx2, hy2);
          ctx.lineTo(hx2, hy2 + sOff);
          ctx.lineTo(hx1, hy1 + sOff);
          ctx.closePath();
          ctx.fill();
        }
        i = j;
      }

      if (grp[0].ev.tuplet === 3) {
        const midX = (xFirst + xLast) * 0.5;
        const midY = beamYAt(midX) - dir * spacing * 0.95;
        ctx.font = `italic 700 ${Math.max(9.5, Math.round(spacing * 1.15))}px Academico, Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('3', midX, midY);
      }

      ctx.restore();
    }
  };

  drawStaff('treble', meta.treble);
  drawStaff('bass', meta.bass);

  return {
    canvas,
    width: renderWidth,
    height,
    contentStartX: layout.contentStartX,
    contentEndX: layout.contentEndX,
    beatAnchors: layout.beatAnchors,
    hits,
  };
}
