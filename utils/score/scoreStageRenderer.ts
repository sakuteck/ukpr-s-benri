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
  pedalSegments: MidiPedalSegment[];
  trackColorMap: Map<number, string>;
  timeSigLabel: string;
  detectedKeySig: KeySignatureInfo;
  measureCache: Map<string, RenderedMeasureBitmap>;
  headerCacheRef: { current: { key: string; canvas: HTMLCanvasElement } | null };
}

export function renderScoreStageFrame(params: ScoreStageRenderParams): void {
  const {
    ctx: sCtx,
    width: sW,
    height: sH,
    dpr,
    curTime,
    pedalDownNow,
    engravedMeasures,
    pedalSegments,
    trackColorMap,
    timeSigLabel,
    detectedKeySig,
    measureCache,
    headerCacheRef,
  } = params;

  const roundedH = Math.max(175, Math.round(sH));
  const { trebleY, bassY, spacing, staffHeight } = computeGrandStaffGeometry(roundedH);
  const headerW = computeHeaderWidth(sW < 520, timeSigLabel, detectedKeySig);
  const playheadX = Math.max(headerW + 18, Math.min(sW * 0.24, headerW + 120));

  sCtx.fillStyle = '#ffffff';
  sCtx.fillRect(0, 0, sW, sH);

  const cacheKeyFor = (idx: number) => `${idx}:${roundedH}:${dpr}`;

  const getOrRenderMeasure = (idx: number): RenderedMeasureBitmap => {
    const key = cacheKeyFor(idx);
    const hit = measureCache.get(key);
    if (hit) {
      measureCache.delete(key);
      measureCache.set(key, hit);
      return hit;
    }
    const bmp = renderMeasureBitmap(engravedMeasures[idx], roundedH, dpr);
    measureCache.set(key, bmp);
    if (measureCache.size > 16) {
      const oldestKey = measureCache.keys().next().value;
      if (oldestKey !== undefined) measureCache.delete(oldestKey);
    }
    return bmp;
  };

  if (engravedMeasures.length > 0) {
    const curIdx = findMeasureIndexAtTime(engravedMeasures, curTime);
    const curMeta = engravedMeasures[curIdx];
    const curBmp = getOrRenderMeasure(curIdx);
    const curLocalPlayhead = getMeasureLocalXForTime(curBmp, curMeta.startSec, curMeta.endSec, curTime);
    const curMeasureDrawX = Math.round(playheadX - curLocalPlayhead);

    sCtx.save();
    sCtx.beginPath();
    sCtx.rect(headerW, 0, sW - headerW, sH);
    sCtx.clip();

    const visibleItems: { idx: number; drawX: number; bmp: RenderedMeasureBitmap }[] = [
      { idx: curIdx, drawX: curMeasureDrawX, bmp: curBmp },
    ];

    let leftEdgeX = curMeasureDrawX;
    for (let i = curIdx - 1; i >= 0 && leftEdgeX > headerW - 24; i--) {
      const bmp = getOrRenderMeasure(i);
      leftEdgeX -= bmp.width;
      visibleItems.unshift({ idx: i, drawX: leftEdgeX, bmp });
    }

    let rightEdgeX = curMeasureDrawX + curBmp.width;
    for (let i = curIdx + 1; i < engravedMeasures.length && rightEdgeX < sW + 24; i++) {
      const bmp = getOrRenderMeasure(i);
      visibleItems.push({ idx: i, drawX: rightEdgeX, bmp });
      rightEdgeX += bmp.width;
    }

    for (const item of visibleItems) {
      sCtx.drawImage(item.bmp.canvas, item.drawX, 0, item.bmp.width, item.bmp.height);
    }

    const washGrad = sCtx.createLinearGradient(playheadX - 14, 0, playheadX + 14, 0);
    washGrad.addColorStop(0, 'rgba(16, 185, 129, 0)');
    washGrad.addColorStop(0.5, pedalDownNow ? 'rgba(245, 158, 11, 0.14)' : 'rgba(16, 185, 129, 0.14)');
    washGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    sCtx.fillStyle = washGrad;
    sCtx.fillRect(playheadX - 14, 0, 28, sH);

    for (const item of visibleItems) {
      for (const hit of item.bmp.hits) {
        if (hit.startSec <= curTime && hit.endSec >= curTime) {
          const col = trackColorMap.get(hit.track) || '#10b981';
          const hx = item.drawX + hit.x;
          const hy = hit.y;
          sCtx.save();
          sCtx.fillStyle = col;
          sCtx.globalAlpha = 0.25;
          sCtx.beginPath();
          sCtx.arc(hx, hy, Math.max(7.5, spacing * 1.15), 0, Math.PI * 2);
          sCtx.fill();

          sCtx.strokeStyle = col;
          sCtx.globalAlpha = 0.9;
          sCtx.lineWidth = 1.6;
          sCtx.beginPath();
          sCtx.ellipse(hx, hy, Math.max(5.5, spacing * 0.84), Math.max(4, spacing * 0.58), -0.25, 0, Math.PI * 2);
          sCtx.stroke();
          sCtx.restore();
        }
      }
    }

    sCtx.save();
    sCtx.strokeStyle = pedalDownNow ? 'rgba(217, 119, 6, 0.88)' : 'rgba(16, 185, 129, 0.88)';
    sCtx.lineWidth = 2;
    sCtx.beginPath();
    sCtx.moveTo(playheadX, Math.max(8, trebleY - spacing * 1.2));
    sCtx.lineTo(playheadX, Math.min(sH - 12, bassY + staffHeight + spacing * 1.1));
    sCtx.stroke();
    sCtx.restore();

    const pedY = Math.min(sH - 5, bassY + staffHeight + spacing * 1.9);
    const timeToDrawX = (t: number): number | null => {
      for (const item of visibleItems) {
        const m = engravedMeasures[item.idx];
        if (t >= m.startSec && t <= m.endSec) {
          return item.drawX + getMeasureLocalXForTime(item.bmp, m.startSec, m.endSec, t);
        }
      }
      const firstM = engravedMeasures[visibleItems[0].idx];
      const lastItem = visibleItems[visibleItems.length - 1];
      const lastM = engravedMeasures[lastItem.idx];
      if (t < firstM.startSec) return headerW - 10;
      if (t > lastM.endSec) return sW + 10;
      return null;
    };

    for (const seg of pedalSegments) {
      const firstVisM = engravedMeasures[visibleItems[0].idx];
      const lastVisM = engravedMeasures[visibleItems[visibleItems.length - 1].idx];
      if (seg.endSec < firstVisM.startSec) continue;
      if (seg.startSec > lastVisM.endSec) break;
      const px1 = timeToDrawX(seg.startSec);
      const px2 = timeToDrawX(seg.endSec);
      if (px1 === null || px2 === null) continue;

      const activeSeg = seg.startSec <= curTime && seg.endSec >= curTime;
      sCtx.strokeStyle = activeSeg ? 'rgba(217, 119, 6, 0.92)' : 'rgba(100, 116, 139, 0.42)';
      sCtx.lineWidth = activeSeg ? 1.8 : 1.1;
      const drawStart = Math.max(headerW, px1);
      sCtx.beginPath();
      sCtx.moveTo(drawStart, pedY - 4);
      sCtx.lineTo(drawStart, pedY);
      sCtx.lineTo(px2, pedY);
      sCtx.lineTo(px2, pedY - 4);
      sCtx.stroke();

      if (px2 - drawStart > 28) {
        sCtx.fillStyle = activeSeg ? '#b45309' : 'rgba(100, 116, 139, 0.72)';
        sCtx.font = `italic 700 ${Math.max(8, Math.round(spacing * 1.1))}px Georgia, "Times New Roman", serif`;
        sCtx.textBaseline = 'bottom';
        sCtx.fillText('Ped.', drawStart + 3, pedY - 1);
      }
    }

    sCtx.restore();
  }

  const hKey = `${headerW}:${roundedH}:${dpr}:${timeSigLabel}:${detectedKeySig.label}`;
  if (!headerCacheRef.current || headerCacheRef.current.key !== hKey) {
    headerCacheRef.current = {
      key: hKey,
      canvas: renderPinnedScoreHeader(headerW, roundedH, dpr, timeSigLabel, detectedKeySig),
    };
  }
  sCtx.drawImage(headerCacheRef.current.canvas, 0, 0, headerW, roundedH);

  sCtx.fillStyle = '#e2e8f0';
  sCtx.fillRect(headerW - 1, 0, 1, sH);

  const seamGrad = sCtx.createLinearGradient(0, sH - 6, 0, sH);
  seamGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
  seamGrad.addColorStop(1, 'rgba(15, 23, 42, 0.14)');
  sCtx.fillStyle = seamGrad;
  sCtx.fillRect(0, sH - 6, sW, 6);
}
