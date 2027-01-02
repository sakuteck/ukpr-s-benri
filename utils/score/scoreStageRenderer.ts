import { MidiPedalSegment } from '../midiPianoParser';
import {
  computeGrandStaffGeometry,
  computeHeaderWidth,
  getMeasureLocalXForTime,
  getMeasureTimeForLocalX,
} from './scoreLayout';
import { renderMeasureBitmap, renderPinnedScoreHeader } from './scoreRenderer';
import {
  EngravedMeasureMeta,
  KeySignatureInfo,
  RenderedMeasureBitmap,
} from './scoreTypes';

export type ScoreBarsMode = 'auto' | 2 | 3 | 4;

export interface ScoreSystemGroup {
  systemIndex: number;
  startIdx: number;
  endIdx: number;
  startSec: number;
  endSec: number;
}

export interface RenderedSystemMeasureItem {
  idx: number;
  drawX: number;
  drawW: number;
  bmp: RenderedMeasureBitmap;
}

export interface ScoreSystemRenderLayout {
  system: ScoreSystemGroup;
  baseH: number;
  uniformScale: number;
  measureXScale: number;
  headerDrawnX: number;
  headerDrawnW: number;
  drawnH: number;
  offsetY: number;
  totalDrawnEndX: number;
  items: RenderedSystemMeasureItem[];
}

export function findMeasureIndexAtTime(
  measures: EngravedMeasureMeta[],
  timeSec: number
): number {
  if (measures.length === 0) return -1;
  let lo = 0;
  let hi = measures.length - 1;
  let ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (measures[mid].startSec <= timeSec) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

export function buildScoreSystems(
  measures: EngravedMeasureMeta[],
  stageWidth: number,
  stageHeight: number,
  timeSigLabel: string,
  keySig: KeySignatureInfo,
  barsMode: ScoreBarsMode = 'auto'
): ScoreSystemGroup[] {
  const n = measures.length;
  if (n === 0) return [];
  if (n === 1) {
    return [
      {
        systemIndex: 0,
        startIdx: 0,
        endIdx: 0,
        startSec: measures[0].startSec,
        endSec: measures[0].endSec,
      },
    ];
  }

  const systems: ScoreSystemGroup[] = [];

  if (barsMode === 2 || barsMode === 3 || barsMode === 4) {
    const step = barsMode;
    for (let i = 0; i < n; i += step) {
      const endIdx = Math.min(n - 1, i + step - 1);
      systems.push({
        systemIndex: systems.length,
        startIdx: i,
        endIdx,
        startSec: measures[i].startSec,
        endSec: measures[endIdx].endSec,
      });
    }
    return systems;
  }

  // Variable 2–4 bar grouping driven by rhythmic/accidental density and viewport width
  const baseH = Math.max(114, Math.min(220, Math.round(stageHeight || 150)));
  const geom = computeGrandStaffGeometry(baseH);
  const spacingRatio = geom.spacing / 8.5;
  const headerW = computeHeaderWidth(stageWidth < 520, timeSigLabel, keySig, geom.spacing);
  const availW = Math.max(120, (stageWidth || 360) - headerW - 8);
  const minScale = stageWidth < 520 ? 0.50 : 0.62;
  const widthBudget = availW / minScale;

  let i = 0;
  while (i < n) {
    const remaining = n - i;
    if (remaining <= 2) {
      const endIdx = n - 1;
      systems.push({
        systemIndex: systems.length,
        startIdx: i,
        endIdx,
        startSec: measures[i].startSec,
        endSec: measures[endIdx].endSec,
      });
      break;
    }

    let count = 2;
    let accW =
      measures[i].width * spacingRatio +
      measures[i + 1].width * spacingRatio;

    const maxTry = Math.min(4, remaining);
    while (count < maxTry) {
      const nextW = measures[i + count].width * spacingRatio;
      if (accW + nextW <= widthBudget) {
        accW += nextW;
        count++;
      } else {
        break;
      }
    }

    // Prevent an awkward trailing 1-bar orphan page whenever possible (keep 2–4 bars per group)
    const afterRemaining = n - (i + count);
    if (afterRemaining === 1) {
      if (count >= 3) {
        count -= 1;
      } else if (remaining === 3) {
        count = 3;
      }
    }

    const endIdx = Math.min(n - 1, i + count - 1);
    systems.push({
      systemIndex: systems.length,
      startIdx: i,
      endIdx,
      startSec: measures[i].startSec,
      endSec: measures[endIdx].endSec,
    });
    i = endIdx + 1;
  }

  return systems;
}

export function findSystemIndexForMeasure(
  systems: ScoreSystemGroup[],
  measureIdx: number
): number {
  if (systems.length === 0) return -1;
  if (measureIdx <= 0) return 0;
  let lo = 0;
  let hi = systems.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const s = systems[mid];
    if (measureIdx < s.startIdx) {
      hi = mid - 1;
    } else if (measureIdx > s.endIdx) {
      lo = mid + 1;
    } else {
      return mid;
    }
  }
  return systems.length - 1;
}

function getOrRenderCachedMeasure(
  idx: number,
  baseH: number,
  dpr: number,
  engravedMeasures: EngravedMeasureMeta[],
  measureCache: Map<string, RenderedMeasureBitmap>
): RenderedMeasureBitmap {
  const key = `${idx}:${baseH}:${dpr}`;
  const hit = measureCache.get(key);
  if (hit) {
    measureCache.delete(key);
    measureCache.set(key, hit);
    return hit;
  }
  const bmp = renderMeasureBitmap(engravedMeasures[idx], baseH, dpr);
  measureCache.set(key, bmp);
  if (measureCache.size > 32) {
    const oldestKey = measureCache.keys().next().value;
    if (oldestKey !== undefined) measureCache.delete(oldestKey);
  }
  return bmp;
}

export function computeScoreSystemLayout(params: {
  stageWidth: number;
  stageHeight: number;
  dpr: number;
  curTime: number;
  engravedMeasures: EngravedMeasureMeta[];
  systems: ScoreSystemGroup[];
  timeSigLabel: string;
  detectedKeySig: KeySignatureInfo;
  measureCache: Map<string, RenderedMeasureBitmap>;
}): ScoreSystemRenderLayout | null {
  const {
    stageWidth: sW,
    stageHeight: sH,
    dpr,
    curTime,
    engravedMeasures,
    systems,
    timeSigLabel,
    detectedKeySig,
    measureCache,
  } = params;

  if (engravedMeasures.length === 0 || systems.length === 0 || sW <= 0 || sH <= 0) {
    return null;
  }

  const curMeasureIdx = findMeasureIndexAtTime(engravedMeasures, curTime);
  const sysIdx = findSystemIndexForMeasure(systems, curMeasureIdx);
  const system = systems[Math.max(0, sysIdx)];

  const baseH = Math.max(114, Math.min(220, Math.round(sH)));
  const geom = computeGrandStaffGeometry(baseH);
  const headerNatW = computeHeaderWidth(sW < 520, timeSigLabel, detectedKeySig, geom.spacing);

  const bmps: { idx: number; bmp: RenderedMeasureBitmap }[] = [];
  let sumNatW = 0;
  for (let i = system.startIdx; i <= system.endIdx; i++) {
    const bmp = getOrRenderCachedMeasure(i, baseH, dpr, engravedMeasures, measureCache);
    bmps.push({ idx: i, bmp });
    sumNatW += bmp.width;
  }

  const rightPad = 6;
  const totalNatW = headerNatW + sumNatW;

  let uniformScale = 1;
  let measureXScale = 1;
  let offsetX = 0;

  if (totalNatW + rightPad <= sW) {
    uniformScale = 1;
    const availMeasuresW = Math.max(40, sW - rightPad - headerNatW);
    measureXScale = Math.min(1.24, Math.max(1, availMeasuresW / Math.max(1, sumNatW)));
    const totalDrawnW = headerNatW + sumNatW * measureXScale;
    offsetX = Math.max(0, Math.round((sW - totalDrawnW) * 0.5));
  } else {
    uniformScale = Math.max(0.35, (sW - rightPad) / Math.max(1, totalNatW));
    measureXScale = uniformScale;
    offsetX = 0;
  }

  const headerDrawnW = headerNatW * uniformScale;
  const drawnH = baseH * uniformScale;
  const offsetY = Math.round((sH - drawnH) * 0.5);

  let curDrawX = offsetX + headerDrawnW;
  const items: RenderedSystemMeasureItem[] = [];
  for (const entry of bmps) {
    const drawW = entry.bmp.width * measureXScale;
    items.push({
      idx: entry.idx,
      drawX: curDrawX,
      drawW,
      bmp: entry.bmp,
    });
    curDrawX += drawW;
  }

  return {
    system,
    baseH,
    uniformScale,
    measureXScale,
    headerDrawnX: offsetX,
    headerDrawnW,
    drawnH,
    offsetY,
    totalDrawnEndX: curDrawX,
    items,
  };
}

export function getSystemTimeForX(
  layout: ScoreSystemRenderLayout,
  clientLocalX: number,
  engravedMeasures: EngravedMeasureMeta[]
): number {
  const { items, measureXScale } = layout;
  if (items.length === 0) return 0;

  const first = items[0];
  if (clientLocalX <= first.drawX) {
    return engravedMeasures[first.idx].startSec;
  }
  const last = items[items.length - 1];
  if (clientLocalX >= last.drawX + last.drawW) {
    return engravedMeasures[last.idx].endSec;
  }

  for (const item of items) {
    if (clientLocalX >= item.drawX && clientLocalX <= item.drawX + item.drawW) {
      const m = engravedMeasures[item.idx];
      const localX = (clientLocalX - item.drawX) / Math.max(0.05, measureXScale);
      return getMeasureTimeForLocalX(item.bmp, m.startSec, m.endSec, localX);
    }
  }
  return engravedMeasures[last.idx].endSec;
}

export function getWorldXForTime(
  timeSec: number,
  measures: EngravedMeasureMeta[],
  measureOffsets: number[],
  measureCache: Map<string, RenderedMeasureBitmap>,
  cacheKeyFor: (idx: number) => string
): number {
  if (measures.length === 0) return 0;
  if (timeSec <= measures[0].startSec) return 0;
  const lastIdx = measures.length - 1;
  const lastCached = measureCache.get(cacheKeyFor(lastIdx));
  if (timeSec >= measures[lastIdx].endSec) {
    return measureOffsets[lastIdx] + (lastCached ? lastCached.width : measures[lastIdx].width);
  }
  const idx = findMeasureIndexAtTime(measures, timeSec);
  const m = measures[idx];
  const cached = measureCache.get(cacheKeyFor(idx));
  const localX = getMeasureLocalXForTime(cached ?? m, m.startSec, m.endSec, timeSec);
  return measureOffsets[idx] + localX;
}

export function getTimeForWorldX(
  worldX: number,
  measures: EngravedMeasureMeta[],
  measureOffsets: number[],
  measureCache: Map<string, RenderedMeasureBitmap>,
  cacheKeyFor: (idx: number) => string
): number {
  if (measures.length === 0) return 0;
  if (worldX <= 0) return measures[0].startSec;
  const lastIdx = measures.length - 1;
  const lastCached = measureCache.get(cacheKeyFor(lastIdx));
  const totalW = measureOffsets[lastIdx] + (lastCached ? lastCached.width : measures[lastIdx].width);
  if (worldX >= totalW) return measures[lastIdx].endSec;

  let lo = 0;
  let hi = lastIdx;
  let idx = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (measureOffsets[mid] <= worldX) {
      idx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const m = measures[idx];
  const cached = measureCache.get(cacheKeyFor(idx));
  const localX = worldX - measureOffsets[idx];
  return getMeasureTimeForLocalX(cached ?? m, m.startSec, m.endSec, localX);
}

export interface ScoreStageRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  dpr: number;
  curTime: number;
  pedalDownNow: boolean;
  engravedMeasures: EngravedMeasureMeta[];
  systems: ScoreSystemGroup[];
  pedalSegments: MidiPedalSegment[];
  trackColorMap: Map<number, string>;
  timeSigLabel: string;
  detectedKeySig: KeySignatureInfo;
  measureCache: Map<string, RenderedMeasureBitmap>;
  headerCacheRef: { current: { key: string; canvas: HTMLCanvasElement } | null };
}

export function renderScoreStageFrame(params: ScoreStageRenderParams): ScoreSystemRenderLayout | null {
  const {
    ctx: sCtx,
    width: sW,
    height: sH,
    dpr,
    curTime,
    pedalDownNow,
    engravedMeasures,
    systems,
    pedalSegments,
    trackColorMap,
    timeSigLabel,
    detectedKeySig,
    measureCache,
    headerCacheRef,
  } = params;

  sCtx.fillStyle = '#ffffff';
  sCtx.fillRect(0, 0, sW, sH);

  const layout = computeScoreSystemLayout({
    stageWidth: sW,
    stageHeight: sH,
    dpr,
    curTime,
    engravedMeasures,
    systems,
    timeSigLabel,
    detectedKeySig,
    measureCache,
  });

  if (!layout) {
    return null;
  }

  const {
    baseH,
    uniformScale,
    measureXScale,
    headerDrawnX,
    headerDrawnW,
    drawnH,
    offsetY,
    items,
  } = layout;

  const { trebleY, bassY, spacing, staffHeight } = computeGrandStaffGeometry(baseH);
  const headerNatW = Math.max(1, Math.round(headerDrawnW / uniformScale));

  const curMeasureIdx = findMeasureIndexAtTime(engravedMeasures, curTime);
  const activeItem =
    items.find((it) => it.idx === curMeasureIdx) ?? items[0];
  const activeMeta = engravedMeasures[activeItem.idx];
  const activeLocalX = getMeasureLocalXForTime(
    activeItem.bmp,
    activeMeta.startSec,
    activeMeta.endSec,
    curTime
  );
  const playheadX = activeItem.drawX + activeLocalX * measureXScale;

  sCtx.save();
  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = 'high';

  // Subtle wash over the currently active measure inside the 2–4 bar phrase
  const topStaffY = offsetY + Math.max(4, trebleY - spacing * 0.9) * uniformScale;
  const botStaffY = offsetY + Math.min(baseH - 8, bassY + staffHeight + spacing * 0.9) * uniformScale;
  sCtx.fillStyle = 'rgba(16, 185, 129, 0.032)';
  sCtx.fillRect(activeItem.drawX, topStaffY, activeItem.drawW, botStaffY - topStaffY);

  // Draw the 2–4 stationary measures cleanly across the system
  for (const item of items) {
    sCtx.drawImage(item.bmp.canvas, item.drawX, offsetY, item.drawW, drawnH);
  }

  // Draw crisp pinned header (Brace, Clef, Key Signature, Time Signature) aligned to system
  const hKey = `${headerNatW}:${baseH}:${dpr}:${timeSigLabel}:${detectedKeySig.label}`;
  if (!headerCacheRef.current || headerCacheRef.current.key !== hKey) {
    headerCacheRef.current = {
      key: hKey,
      canvas: renderPinnedScoreHeader(headerNatW, baseH, dpr, timeSigLabel, detectedKeySig),
    };
  }
  sCtx.drawImage(headerCacheRef.current.canvas, headerDrawnX, offsetY, headerDrawnW, drawnH);

  // Playhead moving left-to-right across the displayed 2–4 bars
  const washGrad = sCtx.createLinearGradient(playheadX - 11, 0, playheadX + 11, 0);
  washGrad.addColorStop(0, 'rgba(16, 185, 129, 0)');
  washGrad.addColorStop(0.5, pedalDownNow ? 'rgba(245, 158, 11, 0.16)' : 'rgba(16, 185, 129, 0.16)');
  washGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
  sCtx.fillStyle = washGrad;
  sCtx.fillRect(playheadX - 11, offsetY, 22, drawnH);

  // Highlight active noteheads in any of the displayed measures
  for (const item of items) {
    for (const hit of item.bmp.hits) {
      if (hit.startSec <= curTime && hit.endSec >= curTime) {
        const col = trackColorMap.get(hit.track) || '#10b981';
        const hx = item.drawX + hit.x * measureXScale;
        const hy = offsetY + hit.y * uniformScale;
        const r = Math.max(5.5, spacing * 1.1 * uniformScale);
        sCtx.save();
        sCtx.fillStyle = col;
        sCtx.globalAlpha = 0.28;
        sCtx.beginPath();
        sCtx.arc(hx, hy, r, 0, Math.PI * 2);
        sCtx.fill();

        sCtx.strokeStyle = col;
        sCtx.globalAlpha = 0.92;
        sCtx.lineWidth = Math.max(1.25, 1.55 * uniformScale);
        sCtx.beginPath();
        sCtx.ellipse(
          hx,
          hy,
          Math.max(4.2, spacing * 0.84 * uniformScale),
          Math.max(3.0, spacing * 0.58 * uniformScale),
          -0.25,
          0,
          Math.PI * 2
        );
        sCtx.stroke();
        sCtx.restore();
      }
    }
  }

  // Playhead cursor line
  sCtx.save();
  sCtx.strokeStyle = pedalDownNow ? 'rgba(217, 119, 6, 0.9)' : 'rgba(16, 185, 129, 0.92)';
  sCtx.lineWidth = 2;
  sCtx.beginPath();
  sCtx.moveTo(
    playheadX,
    Math.max(4, offsetY + (trebleY - spacing * 1.15) * uniformScale)
  );
  sCtx.lineTo(
    playheadX,
    Math.min(sH - 6, offsetY + (bassY + staffHeight + spacing * 1.1) * uniformScale)
  );
  sCtx.stroke();
  sCtx.restore();

  // Sustain pedal brackets spanning only the visible system measures
  const pedY = Math.min(
    sH - 4,
    offsetY + (bassY + staffHeight + spacing * 1.75) * uniformScale
  );
  const firstVisM = engravedMeasures[items[0].idx];
  const lastVisM = engravedMeasures[items[items.length - 1].idx];
  const systemLeftEdge = headerDrawnX + headerDrawnW;
  const systemRightEdge = layout.totalDrawnEndX;

  const timeToDrawX = (t: number): number => {
    if (t <= firstVisM.startSec) return systemLeftEdge;
    if (t >= lastVisM.endSec) return systemRightEdge;
    for (const item of items) {
      const m = engravedMeasures[item.idx];
      if (t >= m.startSec && t <= m.endSec) {
        return item.drawX + getMeasureLocalXForTime(item.bmp, m.startSec, m.endSec, t) * measureXScale;
      }
    }
    return systemRightEdge;
  };

  for (const seg of pedalSegments) {
    if (seg.endSec < firstVisM.startSec) continue;
    if (seg.startSec > lastVisM.endSec) break;
    const px1 = timeToDrawX(seg.startSec);
    const px2 = timeToDrawX(seg.endSec);
    if (px2 <= px1 + 1) continue;

    const activeSeg = seg.startSec <= curTime && seg.endSec >= curTime;
    sCtx.strokeStyle = activeSeg ? 'rgba(217, 119, 6, 0.92)' : 'rgba(100, 116, 139, 0.44)';
    sCtx.lineWidth = activeSeg ? 1.7 : 1.0;
    sCtx.beginPath();
    sCtx.moveTo(px1, pedY - 3.5);
    sCtx.lineTo(px1, pedY);
    sCtx.lineTo(px2, pedY);
    sCtx.lineTo(px2, pedY - 3.5);
    sCtx.stroke();

    if (px2 - px1 > 22) {
      sCtx.fillStyle = activeSeg ? '#b45309' : 'rgba(100, 116, 139, 0.72)';
      sCtx.font = `italic 700 ${Math.max(7.5, Math.round(spacing * 1.05 * uniformScale))}px Georgia, "Times New Roman", serif`;
      sCtx.textBaseline = 'bottom';
      sCtx.fillText('Ped.', px1 + 2.5, pedY - 1);
    }
  }

  // Quiet tabular bar-range label in top-right (zero pills)
  const totalBars = engravedMeasures[engravedMeasures.length - 1].bar;
  const barRangeLabel =
    firstVisM.bar === lastVisM.bar
      ? `m. ${firstVisM.bar} / ${totalBars}`
      : `mm. ${firstVisM.bar}–${lastVisM.bar} / ${totalBars}`;
  sCtx.fillStyle = '#64748b';
  sCtx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  sCtx.textAlign = 'right';
  sCtx.textBaseline = 'top';
  sCtx.fillText(barRangeLabel, Math.max(40, sW - 8), 5);

  sCtx.restore();

  const seamGrad = sCtx.createLinearGradient(0, sH - 5, 0, sH);
  seamGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
  seamGrad.addColorStop(1, 'rgba(15, 23, 42, 0.14)');
  sCtx.fillStyle = seamGrad;
  sCtx.fillRect(0, sH - 5, sW, 5);

  return layout;
}
