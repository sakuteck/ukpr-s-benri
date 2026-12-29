import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Play, Pause, SkipBack, Minimize2 } from 'lucide-react';
import {
  ParsedPianoMidi,
  MidiNote,
  midiNumberToName,
} from '../../utils/midiPianoParser';
import {
  buildEngravedMeasures,
  computeGrandStaffGeometry,
  renderPinnedScoreHeader,
  renderMeasureBitmap,
  ensureScoreFontsReady,
  EngravedMeasureMeta,
  RenderedMeasureBitmap,
} from '../../utils/scoreEngraver';

interface KeyboardRect {
  x: number;
  w: number;
  isBlack: boolean;
}

interface KeyboardLayout {
  rects: Record<number, KeyboardRect>;
  whiteCount: number;
  whiteW: number;
  blackW: number;
}

interface MidiFullscreenStageProps {
  midiData: ParsedPianoMidi;
  filteredNotes: MidiNote[];
  noteRange: { minMidi: number; maxMidi: number };
  keyboardLayout: KeyboardLayout;
  trackColorMap: Map<number, string>;
  isPlaying: boolean;
  isPlayingRef: React.MutableRefObject<boolean>;
  playTimeRef: React.MutableRefObject<number>;
  manualActiveKeysRef: React.MutableRefObject<Set<number>>;
  waterfallWindowSec: number;
  getExactCurrentSongTime: () => number;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (timeSec: number) => void;
  onTriggerManualNote: (midi: number | null) => void;
  onExit: () => void;
}

function formatTimeShort(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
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

function findMeasureIndexAtTime(measures: EngravedMeasureMeta[], timeSec: number): number {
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

function getWorldXForTime(
  timeSec: number,
  measures: EngravedMeasureMeta[],
  measureOffsets: number[],
  measureCache: Map<string, RenderedMeasureBitmap>,
  cacheKeyFor: (idx: number) => string
): number {
  if (measures.length === 0) return 0;
  if (timeSec <= measures[0].startSec) return 0;
  const lastIdx = measures.length - 1;
  if (timeSec >= measures[lastIdx].endSec) {
    return measureOffsets[lastIdx] + measures[lastIdx].width;
  }
  const idx = findMeasureIndexAtTime(measures, timeSec);
  const m = measures[idx];
  const cached = measureCache.get(cacheKeyFor(idx));
  const cStart = cached ? cached.contentStartX : m.contentStartX;
  const cEnd = cached ? cached.contentEndX : m.contentEndX;
  const dur = Math.max(0.05, m.endSec - m.startSec);
  const frac = Math.max(0, Math.min(1, (timeSec - m.startSec) / dur));
  return measureOffsets[idx] + cStart + frac * Math.max(10, cEnd - cStart);
}

function getTimeForWorldX(
  worldX: number,
  measures: EngravedMeasureMeta[],
  measureOffsets: number[]
): number {
  if (measures.length === 0) return 0;
  if (worldX <= 0) return measures[0].startSec;
  const lastIdx = measures.length - 1;
  const totalW = measureOffsets[lastIdx] + measures[lastIdx].width;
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
  const localX = worldX - measureOffsets[idx];
  const frac = Math.max(0, Math.min(1, (localX - m.contentStartX) / Math.max(10, m.contentEndX - m.contentStartX)));
  return m.startSec + frac * (m.endSec - m.startSec);
}

const MidiFullscreenStage: React.FC<MidiFullscreenStageProps> = ({
  midiData,
  filteredNotes,
  noteRange,
  keyboardLayout,
  trackColorMap,
  isPlaying,
  isPlayingRef,
  playTimeRef,
  manualActiveKeysRef,
  waterfallWindowSec,
  getExactCurrentSongTime,
  onTogglePlay,
  onRestart,
  onSeek,
  onTriggerManualNote,
  onExit,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scoreCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waterfallCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const keyboardCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeTextRef = useRef<HTMLSpanElement | null>(null);

  const [controlsVisible, setControlsVisible] = useState(true);
  const hideTimerRef = useRef<number | null>(null);
  const isPlayingStateRef = useRef(isPlaying);
  isPlayingStateRef.current = isPlaying;

  const wakeControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    if (isPlayingStateRef.current) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2600);
    }
  }, []);

  // Auto-hide controls smoothly during active playback
  useEffect(() => {
    if (isPlaying) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2400);
    } else {
      setControlsVisible(true);
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    }
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [isPlaying]);

  // Request native fullscreen where supported & lock body scroll
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const el = rootRef.current;
    if (el && el.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen().catch(() => {
        // Fallback gracefully to fixed 100dvh viewport overlay
      });
    }

    const onFsChange = () => {
      if (!document.fullscreenElement) {
        // User pressed ESC natively to leave browser fullscreen — exit Zen mode cleanly
        onExit();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onExit();
      }
    };

    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {
          // ignore
        });
      }
    };
  }, [onExit]);

  // Precompute publication-grade VexFlow Grand Staff measures + cumulative X offsets
  const engravedMeasures = useMemo(
    () => buildEngravedMeasures(midiData, filteredNotes),
    [midiData, filteredNotes]
  );

  const measureOffsets = useMemo(() => {
    const offsets: number[] = [];
    let acc = 0;
    for (const m of engravedMeasures) {
      offsets.push(acc);
      acc += m.width;
    }
    return offsets;
  }, [engravedMeasures]);

  const timeSigLabel = useMemo(() => {
    const first = midiData.timeSignatures[0];
    return `${first?.numerator || 4}/${first?.denominator || 4}`;
  }, [midiData.timeSignatures]);

  // Bounded LRU cache for 2x DPR offscreen engraved measure bitmaps + pinned clef header
  const measureCacheRef = useRef<Map<string, RenderedMeasureBitmap>>(new Map());
  const headerCacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const [fontsVersion, setFontsVersion] = useState(0);

  // Clear bitmap caches whenever engraved musical content changes
  useEffect(() => {
    measureCacheRef.current.clear();
    headerCacheRef.current = null;
  }, [engravedMeasures, timeSigLabel, fontsVersion]);

  // Guarantee Bravura / Academico fonts are ready before locking bitmaps
  useEffect(() => {
    let active = true;
    ensureScoreFontsReady().then(() => {
      if (active) setFontsVersion((v) => v + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  // 60FPS Pure Stage Render Loop (Score + Falling Notes + Grand Piano Keyboard)
  useEffect(() => {
    let rafId: number | null = null;
    let lastTimeLabelMs = 0;

    const resizeCanvas = (canvas: HTMLCanvasElement | null) => {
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
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { ctx, width: rect.width, height: rect.height };
    };

    const drawFrame = (nowMs: number) => {
      const curTime = isPlayingRef.current ? getExactCurrentSongTime() : playTimeRef.current;
      if (isPlayingRef.current) {
        playTimeRef.current = curTime;
      }

      if (timeTextRef.current && nowMs - lastTimeLabelMs > 120) {
        timeTextRef.current.textContent = `${formatTimeShort(curTime)} / ${formatTimeShort(midiData.durationSec)}`;
        lastTimeLabelMs = nowMs;
      }

      // Sustain pedal status
      let pedalDownNow = false;
      for (const seg of midiData.pedalSegments) {
        if (seg.startSec <= curTime && seg.endSec >= curTime) {
          pedalDownNow = true;
          break;
        }
        if (seg.startSec > curTime) break;
      }

      // Active keys map
      const activeKeyColors = new Map<number, string>();
      for (const n of filteredNotes) {
        if (n.startSec > curTime) break;
        if (n.endSec >= curTime) {
          activeKeyColors.set(n.midi, trackColorMap.get(n.track) || '#22c55e');
        }
      }
      for (const m of manualActiveKeysRef.current) {
        activeKeyColors.set(m, '#38bdf8');
      }

      // ================================================================
      // 1. TOP: ULTRA-MODERN ENGRAVED GRAND STAFF (VexFlow 5 + Bravura)
      // ================================================================
      const scoreRes = resizeCanvas(scoreCanvasRef.current);
      if (scoreRes && scoreRes.ctx) {
        const { ctx: sCtx, width: sW, height: sH } = scoreRes;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const roundedH = Math.max(130, Math.round(sH));
        const { trebleY, bassY, spacing, staffHeight } = computeGrandStaffGeometry(roundedH);
        const extraTsPad = timeSigLabel.length >= 4 ? 12 : 0;
        const headerW = (sW < 520 ? 88 : 106) + extraTsPad;
        const playheadX = Math.max(headerW + 24, Math.min(sW * 0.25, headerW + 135));

        // Crisp pure white modern notation canvas (Dorico / MuseScore 4 style)
        sCtx.fillStyle = '#ffffff';
        sCtx.fillRect(0, 0, sW, sH);

        const cacheKeyFor = (idx: number) => `${idx}:${roundedH}:${dpr}`;
        const cache = measureCacheRef.current;

        const getOrRenderMeasure = (idx: number): RenderedMeasureBitmap => {
          const key = cacheKeyFor(idx);
          const hit = cache.get(key);
          if (hit) {
            // Refresh LRU order
            cache.delete(key);
            cache.set(key, hit);
            return hit;
          }
          const bmp = renderMeasureBitmap(engravedMeasures[idx], roundedH, dpr);
          cache.set(key, bmp);
          if (cache.size > 28) {
            const oldestKey = cache.keys().next().value;
            if (oldestKey !== undefined) cache.delete(oldestKey);
          }
          return bmp;
        };

        if (engravedMeasures.length > 0) {
          // Compute exact interpolated scrollX anchored at playheadX
          const curWorldX = getWorldXForTime(
            curTime,
            engravedMeasures,
            measureOffsets,
            cache,
            cacheKeyFor
          );
          const scrollX = curWorldX - playheadX;
          const visLeft = scrollX - 40;
          const visRight = scrollX + sW + 40;

          // Clip scrolling engraved measures cleanly past the left clef header
          sCtx.save();
          sCtx.beginPath();
          sCtx.rect(headerW - 8, 0, sW - headerW + 8, sH);
          sCtx.clip();

          // Soft vertical playhead wash behind notation so notes stay razor-sharp
          const washGrad = sCtx.createLinearGradient(playheadX - 18, 0, playheadX + 18, 0);
          washGrad.addColorStop(0, 'rgba(16, 185, 129, 0)');
          washGrad.addColorStop(0.5, pedalDownNow ? 'rgba(245, 158, 11, 0.11)' : 'rgba(16, 185, 129, 0.11)');
          washGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
          sCtx.fillStyle = washGrad;
          sCtx.fillRect(playheadX - 18, 0, 36, sH);

          // Composite cached Bravura measure bitmaps + active notehead highlight rings
          let firstVisIdx = Math.max(0, findMeasureIndexAtTime(engravedMeasures, Math.max(0, curTime - 8)));
          while (
            firstVisIdx > 0 &&
            measureOffsets[firstVisIdx] + engravedMeasures[firstVisIdx].width > visLeft
          ) {
            firstVisIdx--;
          }
          while (
            firstVisIdx < engravedMeasures.length &&
            measureOffsets[firstVisIdx] + engravedMeasures[firstVisIdx].width < visLeft
          ) {
            firstVisIdx++;
          }

          for (let i = firstVisIdx; i < engravedMeasures.length; i++) {
            const mOffset = measureOffsets[i];
            if (mOffset > visRight) break;
            const bmp = getOrRenderMeasure(i);
            const drawX = mOffset - scrollX;

            // Draw engraved measure bitmap cleanly (logical CSS size, backing is 2x DPR)
            sCtx.drawImage(bmp.canvas, drawX, 0, bmp.width, bmp.height);

            // Overlay crisp active notehead highlights directly on the engraved Bravura heads
            for (const hit of bmp.hits) {
              if (hit.startSec <= curTime && hit.endSec >= curTime) {
                const col = trackColorMap.get(hit.track) || '#10b981';
                const hx = drawX + hit.x;
                const hy = hit.y;
                sCtx.save();
                sCtx.fillStyle = col;
                sCtx.globalAlpha = 0.24;
                sCtx.beginPath();
                sCtx.arc(hx, hy, Math.max(7, spacing * 1.15), 0, Math.PI * 2);
                sCtx.fill();

                sCtx.strokeStyle = col;
                sCtx.globalAlpha = 0.85;
                sCtx.lineWidth = 1.6;
                sCtx.beginPath();
                sCtx.ellipse(hx, hy, Math.max(5.5, spacing * 0.82), Math.max(4, spacing * 0.58), -0.25, 0, Math.PI * 2);
                sCtx.stroke();
                sCtx.restore();
              }
            }
          }

          // Re-tint soft playhead line across the staves (behind header)
          sCtx.save();
          sCtx.strokeStyle = pedalDownNow ? 'rgba(217, 119, 6, 0.82)' : 'rgba(16, 185, 129, 0.82)';
          sCtx.lineWidth = 1.8;
          sCtx.beginPath();
          sCtx.moveTo(playheadX, Math.max(8, trebleY - spacing * 1.4));
          sCtx.lineTo(playheadX, Math.min(sH - 14, bassY + staffHeight + spacing * 1.2));
          sCtx.stroke();
          sCtx.restore();

          // Sleek modern Ped. sustain bracket strip along bottom edge
          const pedY = Math.min(sH - 6, bassY + staffHeight + spacing * 2.2);
          for (const seg of midiData.pedalSegments) {
            const px1 =
              getWorldXForTime(seg.startSec, engravedMeasures, measureOffsets, cache, cacheKeyFor) -
              scrollX;
            const px2 =
              getWorldXForTime(seg.endSec, engravedMeasures, measureOffsets, cache, cacheKeyFor) -
              scrollX;
            if (px2 < headerW - 6) continue;
            if (px1 > sW + 6) break;

            const activeSeg = seg.startSec <= curTime && seg.endSec >= curTime;
            sCtx.strokeStyle = activeSeg ? 'rgba(217, 119, 6, 0.92)' : 'rgba(100, 116, 139, 0.35)';
            sCtx.lineWidth = activeSeg ? 1.8 : 1.1;
            const drawStart = Math.max(headerW - 4, px1);
            sCtx.beginPath();
            sCtx.moveTo(drawStart, pedY - 4);
            sCtx.lineTo(drawStart, pedY);
            sCtx.lineTo(px2, pedY);
            sCtx.lineTo(px2, pedY - 4);
            sCtx.stroke();

            if (px2 - drawStart > 28) {
              sCtx.fillStyle = activeSeg ? '#b45309' : 'rgba(100, 116, 139, 0.65)';
              sCtx.font = `italic 700 ${Math.max(8, Math.round(spacing * 1.15))}px Georgia, "Times New Roman", serif`;
              sCtx.textBaseline = 'bottom';
              sCtx.fillText('Ped.', drawStart + 3, pedY - 1);
            }
          }

          sCtx.restore();
        }

        // Stamp crisp pinned left Grand Staff header canvas (Brace + Bravura Clefs + Time Signature)
        const hKey = `${headerW}:${roundedH}:${dpr}:${timeSigLabel}`;
        if (!headerCacheRef.current || headerCacheRef.current.key !== hKey) {
          headerCacheRef.current = {
            key: hKey,
            canvas: renderPinnedScoreHeader(headerW, roundedH, dpr, timeSigLabel),
          };
        }
        sCtx.drawImage(headerCacheRef.current.canvas, 0, 0, headerW, roundedH);

        // Soft seamless feather edge so scrolling measures glide gently underneath the clefs
        const featherGrad = sCtx.createLinearGradient(headerW - 2, 0, headerW + 14, 0);
        featherGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
        featherGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        sCtx.fillStyle = featherGrad;
        sCtx.fillRect(headerW - 2, 0, 16, sH);

        // Crisp subtle seam shadow separating bright white sheet music from dark falling notes stage
        const seamGrad = sCtx.createLinearGradient(0, sH - 8, 0, sH);
        seamGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
        seamGrad.addColorStop(1, 'rgba(15, 23, 42, 0.16)');
        sCtx.fillStyle = seamGrad;
        sCtx.fillRect(0, sH - 8, sW, 8);
      }

      // ================================================================
      // 2. CENTER: PURE FALLING NOTES WATERFALL (ノート)
      // ================================================================
      const wfRes = resizeCanvas(waterfallCanvasRef.current);
      if (wfRes && wfRes.ctx) {
        const { ctx, width, height } = wfRes;

        const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
        bgGrad.addColorStop(0, '#090b10');
        bgGrad.addColorStop(1, '#12161f');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);

        // Subtle octave & key background lanes matched 1:1 with bottom piano keyboard
        for (let m = noteRange.minMidi; m <= noteRange.maxMidi; m++) {
          const rect = keyboardLayout.rects[m];
          if (!rect || rect.isBlack) continue;
          const x = rect.x * width;
          const w = rect.w * width;
          const isC = ((m % 12) + 12) % 12 === 0;
          ctx.fillStyle = isC ? 'rgba(255,255,255,0.032)' : 'rgba(255,255,255,0.006)';
          ctx.fillRect(x, 0, w, height);
          ctx.fillStyle = isC ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.035)';
          ctx.fillRect(x, 0, 1, height);
        }

        const lookAhead = waterfallWindowSec;
        const winEnd = curTime + lookAhead;

        // Subtle descending bar lines
        for (const mk of midiData.barMarkers) {
          if (mk.timeSec < curTime) continue;
          if (mk.timeSec > winEnd) break;
          const y = height - ((mk.timeSec - curTime) / lookAhead) * height;
          ctx.strokeStyle = mk.isBarStart
            ? 'rgba(255,255,255,0.16)'
            : 'rgba(255,255,255,0.04)';
          ctx.lineWidth = mk.isBarStart ? 1.2 : 1;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }

        // Falling Note Bars (white keys pass first, black keys on top)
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
            const clampedTop = Math.max(-6, yTop);
            const barH = Math.max(5, clampedBottom - clampedTop);

            const baseColor = trackColorMap.get(n.track) || '#22c55e';
            const isNow = n.startSec <= curTime && n.endSec >= curTime;

            ctx.save();
            ctx.fillStyle = baseColor;
            ctx.globalAlpha = isNow ? 1 : 0.68 + (n.velocity / 127) * 0.32;
            if (isNow) {
              ctx.shadowColor = baseColor;
              ctx.shadowBlur = 16;
            }
            drawRoundedRect(ctx, x, clampedTop, w, barH, Math.min(5, w * 0.35));
            ctx.fill();

            ctx.fillStyle = isNow ? 'rgba(255,255,255,0.52)' : 'rgba(255,255,255,0.22)';
            ctx.fillRect(x + 1, clampedTop + 1, Math.max(0, w - 2), Math.min(3, barH * 0.28));
            ctx.restore();
          }
        }

        // Luminous strike line glow at bottom edge
        const strikeGlow = ctx.createLinearGradient(0, height - 10, 0, height);
        strikeGlow.addColorStop(0, 'rgba(0,0,0,0)');
        strikeGlow.addColorStop(1, pedalDownNow ? 'rgba(245, 158, 11, 0.38)' : 'rgba(34, 197, 94, 0.28)');
        ctx.fillStyle = strikeGlow;
        ctx.fillRect(0, height - 10, width, 10);

        ctx.fillStyle = pedalDownNow ? '#f59e0b' : '#22c55e';
        ctx.fillRect(0, height - 2, width, 2);
      }

      // ================================================================
      // 3. BOTTOM: INTERACTIVE GRAND PIANO KEYBOARD (鍵盤)
      // ================================================================
      const kbRes = resizeCanvas(keyboardCanvasRef.current);
      if (kbRes && kbRes.ctx) {
        const { ctx: bCtx, width: bW, height: bH } = kbRes;
        bCtx.fillStyle = '#07090d';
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
            grad.addColorStop(0.75, activeCol);
            grad.addColorStop(1, '#ffffff');
            bCtx.fillStyle = grad;
          } else {
            const grad = bCtx.createLinearGradient(0, 0, 0, bH);
            grad.addColorStop(0, '#dbe2ea');
            grad.addColorStop(0.12, '#ffffff');
            grad.addColorStop(0.92, '#eef2f6');
            grad.addColorStop(1, '#cbd5e1');
            bCtx.fillStyle = grad;
          }

          drawRoundedRect(bCtx, x + 0.5, 1, Math.max(2, w - 1), bH - 2, 3);
          bCtx.fill();

          bCtx.strokeStyle = '#334155';
          bCtx.lineWidth = 0.8;
          bCtx.stroke();

          if (((m % 12) + 12) % 12 === 0 && w >= 12) {
            bCtx.fillStyle = activeCol ? '#0f172a' : '#64748b';
            bCtx.font = `700 ${Math.min(11, Math.floor(w * 0.54))}px ui-monospace, monospace`;
            bCtx.textAlign = 'center';
            bCtx.textBaseline = 'bottom';
            bCtx.fillText(midiNumberToName(m), x + w / 2, bH - 5);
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
            grad.addColorStop(0, '#07090d');
            grad.addColorStop(0.84, '#1b1f27');
            grad.addColorStop(1, '#333a48');
            bCtx.fillStyle = grad;
          }

          drawRoundedRect(bCtx, x, 0, Math.max(2, w), blackH, 2.5);
          bCtx.fill();

          if (!activeCol) {
            bCtx.fillStyle = 'rgba(255,255,255,0.16)';
            bCtx.fillRect(x + 1, blackH - 4, Math.max(0, w - 2), 2);
          }

          bCtx.strokeStyle = '#020617';
          bCtx.lineWidth = 0.8;
          bCtx.stroke();
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [
    midiData,
    filteredNotes,
    engravedMeasures,
    measureOffsets,
    timeSigLabel,
    noteRange,
    keyboardLayout,
    trackColorMap,
    waterfallWindowSec,
    isPlayingRef,
    playTimeRef,
    manualActiveKeysRef,
    getExactCurrentSongTime,
    fontsVersion,
  ]);

  // Interactive score horizontal drag seek mapped exactly to engraved measure coordinates
  const handleScorePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    wakeControls();
    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const roundedH = Math.max(130, Math.round(rect.height));
    const cacheKeyFor = (idx: number) => `${idx}:${roundedH}:${dpr}`;
    const startWorldX = getWorldXForTime(
      playTimeRef.current,
      engravedMeasures,
      measureOffsets,
      measureCacheRef.current,
      cacheKeyFor
    );

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const targetTime = getTimeForWorldX(startWorldX - dx, engravedMeasures, measureOffsets);
      onSeek(targetTime);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Interactive keyboard play in fullscreen
  const handleKeyboardPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    wakeControls();
    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);

    const pickKey = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const nx = (clientX - rect.left) / rect.width;
      const ny = (clientY - rect.top) / rect.height;

      if (ny <= 0.62) {
        for (let m = noteRange.minMidi; m <= noteRange.maxMidi; m++) {
          const r = keyboardLayout.rects[m];
          if (r && r.isBlack && nx >= r.x && nx <= r.x + r.w) {
            onTriggerManualNote(m);
            return;
          }
        }
      }
      for (let m = noteRange.minMidi; m <= noteRange.maxMidi; m++) {
        const r = keyboardLayout.rects[m];
        if (r && !r.isBlack && nx >= r.x && nx <= r.x + r.w) {
          onTriggerManualNote(m);
          return;
        }
      }
      onTriggerManualNote(null);
    };

    pickKey(e.clientX, e.clientY);
    const onMove = (ev: PointerEvent) => pickKey(ev.clientX, ev.clientY);
    const onUp = () => {
      onTriggerManualNote(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return createPortal(
    <div
      ref={rootRef}
      onPointerMove={wakeControls}
      onPointerDown={wakeControls}
      className="fixed inset-0 z-[99999] bg-[#0b0d12] h-[100dvh] w-full flex flex-col overflow-hidden select-none safe-pt safe-pb safe-pl safe-pr"
    >
      {/* 1. SHEET MUSIC (GRAND STAFF) */}
      <div className="relative h-[30%] min-h-[145px] max-h-[260px] w-full shrink-0">
        <canvas
          ref={scoreCanvasRef}
          onPointerDown={handleScorePointerDown}
          className="w-full h-full block cursor-ew-resize touch-none"
        />
      </div>

      {/* 2. FALLING NOTES WATERFALL */}
      <div className="relative flex-1 min-h-0 w-full">
        <canvas
          ref={waterfallCanvasRef}
          onClick={() => {
            if (!controlsVisible) {
              wakeControls();
            } else {
              onTogglePlay();
            }
          }}
          className="w-full h-full block cursor-pointer touch-none"
        />

        {/* Ultra-minimal auto-hiding floating pill controls */}
        <div
          className={`absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2 py-1.5 rounded-2xl bg-slate-950/75 border border-white/15 backdrop-blur-md shadow-2xl transition-opacity duration-300 ${
            controlsVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onRestart}
            aria-label="先頭に戻る"
            className="min-w-[38px] min-h-[38px] rounded-xl text-slate-200 hover:bg-white/15 flex items-center justify-center cursor-pointer transition-colors"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? '一時停止' : '再生'}
            className="min-w-[40px] min-h-[38px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center cursor-pointer transition-colors"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
          </button>
          <span
            ref={timeTextRef}
            className="px-2 text-[11px] sm:text-xs font-mono font-bold text-slate-200 tabular-nums whitespace-nowrap"
          >
            00:00 / {formatTimeShort(midiData.durationSec)}
          </span>
          <div className="w-px h-5 bg-white/15 mx-0.5" />
          <button
            type="button"
            onClick={onExit}
            aria-label="全画面を終了"
            className="min-w-[38px] min-h-[38px] rounded-xl text-slate-200 hover:bg-white/15 flex items-center justify-center cursor-pointer transition-colors"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3. INTERACTIVE GRAND PIANO KEYBOARD */}
      <div className="h-[18%] min-h-[76px] max-h-[136px] w-full shrink-0 bg-[#07090d] border-t border-black">
        <canvas
          ref={keyboardCanvasRef}
          onPointerDown={handleKeyboardPointerDown}
          className="w-full h-full block cursor-pointer touch-none"
        />
      </div>
    </div>,
    document.body
  );
};

export default MidiFullscreenStage;
