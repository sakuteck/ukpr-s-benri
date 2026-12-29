import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Play, Pause, SkipBack, Minimize2 } from 'lucide-react';
import {
  ParsedPianoMidi,
  MidiNote,
  isBlackKey,
  midiNumberToName,
} from '../../utils/midiPianoParser';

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

const PC_TO_DIATONIC = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const PC_IS_SHARP = [false, true, false, true, false, false, true, false, true, false, true, false];

function midiToDiatonic(midi: number): { step: number; isSharp: boolean } {
  const oct = Math.floor(midi / 12) - 1;
  const pc = ((midi % 12) + 12) % 12;
  return { step: (oct - 4) * 7 + PC_TO_DIATONIC[pc], isSharp: PC_IS_SHARP[pc] };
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

/**
 * Draws a crisp vector Treble (G) Clef centered on the G4 line (2nd line from bottom).
 * Renders identically across all platforms without relying on Musical Unicode font glyphs.
 */
function drawTrebleClef(
  ctx: CanvasRenderingContext2D,
  cx: number,
  trebleBottomY: number,
  ls: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const gLineY = trebleBottomY - ls; // G4 line
  const topY = trebleBottomY - ls * 4; // F5 line

  // Main spine
  ctx.lineWidth = Math.max(1.5, ls * 0.24);
  ctx.beginPath();
  ctx.moveTo(cx + ls * 0.16, trebleBottomY + ls * 1.42);
  ctx.bezierCurveTo(
    cx + ls * 0.22,
    trebleBottomY + ls * 0.5,
    cx + ls * 0.08,
    topY - ls * 0.9,
    cx + ls * 0.36,
    topY - ls * 1.35
  );
  // Top loop curving down through staff
  ctx.bezierCurveTo(
    cx + ls * 0.95,
    topY - ls * 1.45,
    cx + ls * 0.95,
    topY + ls * 0.1,
    cx - ls * 0.02,
    topY + ls * 0.95
  );
  // Lower belly sweeping down to E4 and curling around G4
  ctx.bezierCurveTo(
    cx - ls * 1.15,
    gLineY - ls * 0.9,
    cx - ls * 1.08,
    trebleBottomY + ls * 0.22,
    cx + ls * 0.12,
    trebleBottomY + ls * 0.02
  );
  ctx.bezierCurveTo(
    cx + ls * 1.15,
    trebleBottomY - ls * 0.15,
    cx + ls * 1.08,
    gLineY - ls * 1.18,
    cx + ls * 0.08,
    gLineY - ls * 1.08
  );
  ctx.bezierCurveTo(
    cx - ls * 0.62,
    gLineY - ls * 0.98,
    cx - ls * 0.58,
    gLineY + ls * 0.06,
    cx + ls * 0.04,
    gLineY + ls * 0.08
  );
  ctx.stroke();

  // Bottom hook dot
  ctx.beginPath();
  ctx.arc(cx - ls * 0.18, trebleBottomY + ls * 1.48, Math.max(1.8, ls * 0.26), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a crisp vector Bass (F) Clef centered on the F3 line (4th line from bottom).
 */
function drawBassClef(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bassBottomY: number,
  ls: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';

  const fLineY = bassBottomY - ls * 3; // F3 line

  // Head dot on F3 line
  ctx.beginPath();
  ctx.arc(cx - ls * 0.48, fLineY + ls * 0.05, Math.max(2.1, ls * 0.34), 0, Math.PI * 2);
  ctx.fill();

  // Sweeping curve
  ctx.lineWidth = Math.max(1.7, ls * 0.3);
  ctx.beginPath();
  ctx.moveTo(cx - ls * 0.48, fLineY - ls * 0.18);
  ctx.bezierCurveTo(
    cx - ls * 0.2,
    fLineY - ls * 1.15,
    cx + ls * 0.72,
    fLineY - ls * 0.95,
    cx + ls * 0.72,
    fLineY + ls * 0.15
  );
  ctx.bezierCurveTo(
    cx + ls * 0.72,
    bassBottomY - ls * 0.9,
    cx - ls * 0.15,
    bassBottomY - ls * 0.1,
    cx - ls * 0.72,
    bassBottomY + ls * 0.18
  );
  ctx.stroke();

  // Twin colon dots flanking F3 line
  const dotR = Math.max(1.5, ls * 0.21);
  ctx.beginPath();
  ctx.arc(cx + ls * 1.15, fLineY - ls * 0.45, dotR, 0, Math.PI * 2);
  ctx.arc(cx + ls * 1.15, fLineY + ls * 0.45, dotR, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draws the Grand Staff curly brace connecting treble and bass staves.
 */
function drawGrandBrace(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  bottomY: number,
  color: string
) {
  const midY = (topY + bottomY) / 2;
  const h = bottomY - topY;
  const w = Math.max(6, h * 0.085);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, w * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + w, topY);
  ctx.bezierCurveTo(x - w * 0.2, topY + h * 0.04, x + w * 0.65, midY - h * 0.1, x - w * 0.35, midY);
  ctx.bezierCurveTo(x + w * 0.65, midY + h * 0.1, x - w * 0.2, bottomY - h * 0.04, x + w, bottomY);
  ctx.stroke();
  ctx.restore();
}

function getBpmAtTime(midi: ParsedPianoMidi, timeSec: number): number {
  let bpm = midi.initialBpm || 120;
  for (const tp of midi.tempoPoints) {
    if (tp.timeSec <= timeSec + 0.005) bpm = tp.bpm;
    else break;
  }
  return bpm;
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

  // Precompute diatonic mapping + hand assignment (Treble vs Bass) + duration class for fast 60fps score drawing
  const scoreNotes = useMemo(() => {
    // Check if track names explicitly hint Left Hand / Bass vs Right Hand / Melody
    const lhTracks = new Set<number>();
    const rhTracks = new Set<number>();
    if (midiData.tracks.length >= 2) {
      for (const tr of midiData.tracks) {
        const lower = tr.name.toLowerCase();
        if (/(left|lh|bass|伴奏|左手|comp|chord)/.test(lower)) lhTracks.add(tr.index);
        else if (/(right|rh|melody|lead|右手|主旋律)/.test(lower)) rhTracks.add(tr.index);
      }
    }

    const computed = filteredNotes.map((n) => {
      const { step, isSharp } = midiToDiatonic(n.midi);
      let isTreble: boolean;
      if (lhTracks.has(n.track) && !rhTracks.has(n.track)) {
        isTreble = n.midi >= 64; // rare high LH note moves up for readability
      } else if (rhTracks.has(n.track) && !lhTracks.has(n.track)) {
        isTreble = n.midi >= 55; // keep RH melody legible on treble staff
      } else {
        isTreble = n.midi >= 60;
      }

      const bpm = getBpmAtTime(midiData, n.startSec);
      const beats = (n.durationSec * bpm) / 60;
      const noteType: 'whole' | 'half' | 'quarter' | 'eighth' | 'sixteenth' =
        beats >= 3.2 ? 'whole' : beats >= 1.55 ? 'half' : beats >= 0.72 ? 'quarter' : beats >= 0.36 ? 'eighth' : 'sixteenth';

      return {
        ...n,
        step,
        isSharp,
        isTreble,
        noteType,
        xShift: 0,
      };
    });

    // Engraving collision check: nudge upper notehead slightly right for adjacent seconds in same staff & onset
    for (let i = 0; i < computed.length; i++) {
      const a = computed[i];
      for (let j = i + 1; j < computed.length; j++) {
        const b = computed[j];
        if (b.startSec - a.startSec > 0.035) break;
        if (a.isTreble === b.isTreble && Math.abs(b.step - a.step) === 1 && a.xShift === 0) {
          if (b.step > a.step) b.xShift = 1;
          else a.xShift = 1;
        }
      }
    }

    return computed;
  }, [midiData, filteredNotes]);

  const timeSigParts = useMemo(() => {
    const first = midiData.timeSignatures[0];
    return {
      num: String(first?.numerator || 4),
      den: String(first?.denominator || 4),
    };
  }, [midiData.timeSignatures]);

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
      // 1. TOP: AUTHENTIC GRAND STAFF SHEET MUSIC (楽譜)
      // ================================================================
      const scoreRes = resizeCanvas(scoreCanvasRef.current);
      if (scoreRes && scoreRes.ctx) {
        const { ctx: sCtx, width: sW, height: sH } = scoreRes;

        // Warm concert-hall sheet music ivory background
        const paperGrad = sCtx.createLinearGradient(0, 0, 0, sH);
        paperGrad.addColorStop(0, '#fcfaf4');
        paperGrad.addColorStop(1, '#f3efe6');
        sCtx.fillStyle = paperGrad;
        sCtx.fillRect(0, 0, sW, sH);

        // Compute responsive staff line spacing so both staves fit cleanly on both desktop and mobile
        const ls = Math.max(5.5, Math.min(10.5, sH / 20.5));
        const staffH = ls * 4;
        const staffGap = Math.max(ls * 3.4, Math.min(ls * 5.2, sH - staffH * 2 - ls * 4.4));
        const totalStavesH = staffH * 2 + staffGap;
        const trebleTopY = Math.max(ls * 2.2, (sH - totalStavesH) / 2 - ls * 0.15);
        const trebleBottomY = trebleTopY + staffH;
        const bassTopY = trebleBottomY + staffGap;
        const bassBottomY = bassTopY + staffH;

        const inkColor = '#27272a';
        const lineColor = 'rgba(39, 39, 42, 0.34)';
        const headerWidth = sW < 520 ? 74 : 98;
        const playheadX = Math.max(headerWidth + 28, Math.min(sW * 0.27, headerWidth + 160));
        const scorePixelsPerSec = sW < 520 ? 110 : sW < 900 ? 140 : 170;

        // Subtle horizontal staff lines across entire width
        sCtx.strokeStyle = lineColor;
        sCtx.lineWidth = 1;
        for (let i = 0; i < 5; i++) {
          const ty = Math.round(trebleTopY + i * ls) + 0.5;
          const by = Math.round(bassTopY + i * ls) + 0.5;
          sCtx.beginPath();
          sCtx.moveTo(14, ty);
          sCtx.lineTo(sW, ty);
          sCtx.stroke();
          sCtx.beginPath();
          sCtx.moveTo(14, by);
          sCtx.lineTo(sW, by);
          sCtx.stroke();
        }

        // Clip scrolling music region cleanly to the right of the clef/time-sig margin
        const visStartSec = curTime - (playheadX - headerWidth) / scorePixelsPerSec - 0.5;
        const visEndSec = curTime + (sW - playheadX) / scorePixelsPerSec + 0.8;

        sCtx.save();
        sCtx.beginPath();
        sCtx.rect(headerWidth - 4, 0, sW - headerWidth + 4, sH);
        sCtx.clip();

        // Barlines & Bar Numbers
        sCtx.font = `700 ${Math.max(9, Math.round(ls * 1.15))}px ui-monospace, SFMono-Regular, monospace`;
        sCtx.textBaseline = 'bottom';
        for (const mk of midiData.barMarkers) {
          if (mk.timeSec < visStartSec) continue;
          if (mk.timeSec > visEndSec) break;
          const bx = playheadX + (mk.timeSec - curTime) * scorePixelsPerSec;

          if (mk.isBarStart) {
            sCtx.strokeStyle = 'rgba(39, 39, 42, 0.36)';
            sCtx.lineWidth = 1.1;
            sCtx.beginPath();
            sCtx.moveTo(Math.round(bx) + 0.5, trebleTopY);
            sCtx.lineTo(Math.round(bx) + 0.5, bassBottomY);
            sCtx.stroke();

            sCtx.fillStyle = 'rgba(63, 63, 70, 0.58)';
            sCtx.fillText(String(mk.bar), bx + 3, trebleTopY - 4);
          } else {
            sCtx.strokeStyle = 'rgba(39, 39, 42, 0.08)';
            sCtx.lineWidth = 1;
            sCtx.beginPath();
            sCtx.moveTo(Math.round(bx) + 0.5, trebleTopY);
            sCtx.lineTo(Math.round(bx) + 0.5, trebleBottomY);
            sCtx.moveTo(Math.round(bx) + 0.5, bassTopY);
            sCtx.lineTo(Math.round(bx) + 0.5, bassBottomY);
            sCtx.stroke();
          }
        }

        // Sustain Pedal bracket strip below bass staff
        const pedY = Math.min(sH - 10, bassBottomY + ls * 1.85);
        for (const seg of midiData.pedalSegments) {
          if (seg.endSec < visStartSec) continue;
          if (seg.startSec > visEndSec) break;
          const px1 = Math.max(headerWidth, playheadX + (seg.startSec - curTime) * scorePixelsPerSec);
          const px2 = playheadX + (seg.endSec - curTime) * scorePixelsPerSec;
          const activeSeg = seg.startSec <= curTime && seg.endSec >= curTime;
          sCtx.strokeStyle = activeSeg ? 'rgba(217, 119, 6, 0.9)' : 'rgba(113, 113, 122, 0.42)';
          sCtx.lineWidth = activeSeg ? 1.8 : 1.1;
          sCtx.beginPath();
          sCtx.moveTo(px1, pedY - 4);
          sCtx.lineTo(px1, pedY);
          sCtx.lineTo(px2, pedY);
          sCtx.lineTo(px2, pedY - 4);
          sCtx.stroke();
          if (px2 - px1 > 28) {
            sCtx.fillStyle = activeSeg ? '#b45309' : 'rgba(82, 82, 91, 0.55)';
            sCtx.font = `italic 700 ${Math.max(8, Math.round(ls * 1.05))}px Georgia, serif`;
            sCtx.textBaseline = 'bottom';
            sCtx.fillText('Ped.', px1 + 3, pedY - 1);
          }
        }

        // Glowing subtle playhead vertical line
        const glowGrad = sCtx.createLinearGradient(playheadX - 16, 0, playheadX + 16, 0);
        glowGrad.addColorStop(0, 'rgba(16, 185, 129, 0)');
        glowGrad.addColorStop(0.5, pedalDownNow ? 'rgba(245, 158, 11, 0.16)' : 'rgba(16, 185, 129, 0.16)');
        glowGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
        sCtx.fillStyle = glowGrad;
        sCtx.fillRect(playheadX - 16, 0, 32, sH);

        sCtx.strokeStyle = pedalDownNow ? 'rgba(217, 119, 6, 0.85)' : 'rgba(16, 185, 129, 0.85)';
        sCtx.lineWidth = 2;
        sCtx.beginPath();
        sCtx.moveTo(playheadX, trebleTopY - ls * 1.4);
        sCtx.lineTo(playheadX, bassBottomY + ls * 1.4);
        sCtx.stroke();

        // Draw Notes (with ledger lines, stems, flags, accidentals & active glow)
        const noteRx = ls * 0.62;
        const noteRy = ls * 0.45;
        const stemLen = ls * 3.1;

        for (const n of scoreNotes) {
          if (n.endSec < visStartSec) continue;
          if (n.startSec > visEndSec) break;

          const nxBase = playheadX + (n.startSec - curTime) * scorePixelsPerSec;
          const nx = nxBase + n.xShift * noteRx * 1.75;
          const isNow = n.startSec <= curTime && n.endSec >= curTime;
          const isPast = n.endSec < curTime;
          const trackColor = trackColorMap.get(n.track) || '#10b981';

          const ny = n.isTreble
            ? trebleBottomY - (n.step - 2) * (ls / 2)
            : bassBottomY - (n.step + 10) * (ls / 2);

          // Skip extremely out-of-frame notes safely
          if (ny < 6 || ny > sH - 6) continue;

          sCtx.save();
          if (isPast) {
            sCtx.globalAlpha = 0.42;
          }

          // Subtle horizontal duration tie tail for long notes (>= half note)
          if (n.noteType === 'whole' || n.noteType === 'half' || n.endSec - n.startSec > 0.65) {
            const tailEnd = playheadX + (n.endSec - curTime) * scorePixelsPerSec;
            if (tailEnd > nx + noteRx + 4) {
              sCtx.fillStyle = isNow ? trackColor : 'rgba(39, 39, 42, 0.14)';
              sCtx.globalAlpha = isNow ? 0.34 : isPast ? 0.16 : 0.2;
              drawRoundedRect(sCtx, nx + noteRx * 0.5, ny - ls * 0.22, Math.max(4, tailEnd - nx - noteRx * 0.5), ls * 0.44, ls * 0.22);
              sCtx.fill();
              sCtx.globalAlpha = isPast ? 0.42 : 1;
            }
          }

          // Ledger lines
          sCtx.strokeStyle = isNow ? trackColor : 'rgba(39, 39, 42, 0.48)';
          sCtx.lineWidth = 1;
          if (n.isTreble) {
            // Above F5 (step >= 12)
            for (let lsStep = 12; lsStep <= n.step; lsStep += 2) {
              const ly = trebleBottomY - (lsStep - 2) * (ls / 2);
              sCtx.beginPath();
              sCtx.moveTo(nx - noteRx * 1.45, ly);
              sCtx.lineTo(nx + noteRx * 1.45, ly);
              sCtx.stroke();
            }
            // Below E4 (step <= 0)
            for (let lsStep = 0; lsStep >= n.step; lsStep -= 2) {
              const ly = trebleBottomY - (lsStep - 2) * (ls / 2);
              sCtx.beginPath();
              sCtx.moveTo(nx - noteRx * 1.45, ly);
              sCtx.lineTo(nx + noteRx * 1.45, ly);
              sCtx.stroke();
            }
          } else {
            // Above A3 (step >= 0)
            for (let lsStep = 0; lsStep <= n.step; lsStep += 2) {
              const ly = bassBottomY - (lsStep + 10) * (ls / 2);
              sCtx.beginPath();
              sCtx.moveTo(nx - noteRx * 1.45, ly);
              sCtx.lineTo(nx + noteRx * 1.45, ly);
              sCtx.stroke();
            }
            // Below G2 (step <= -12)
            for (let lsStep = -12; lsStep >= n.step; lsStep -= 2) {
              const ly = bassBottomY - (lsStep + 10) * (ls / 2);
              sCtx.beginPath();
              sCtx.moveTo(nx - noteRx * 1.45, ly);
              sCtx.lineTo(nx + noteRx * 1.45, ly);
              sCtx.stroke();
            }
          }

          // Active note halo
          if (isNow) {
            sCtx.fillStyle = trackColor;
            sCtx.globalAlpha = 0.28;
            sCtx.beginPath();
            sCtx.arc(nx, ny, noteRx * 1.9, 0, Math.PI * 2);
            sCtx.fill();
            sCtx.globalAlpha = 1;
          }

          const noteInk = isNow ? trackColor : '#18181b';

          // Sharp accidental symbol (♯)
          if (n.isSharp) {
            sCtx.fillStyle = noteInk;
            sCtx.font = `700 ${Math.max(10, Math.round(ls * 1.65))}px Georgia, "Times New Roman", serif`;
            sCtx.textAlign = 'right';
            sCtx.textBaseline = 'middle';
            sCtx.fillText('♯', nx - noteRx * 1.1, ny + 0.5);
            sCtx.textAlign = 'left';
          }

          // Slanted elliptical note head
          sCtx.save();
          sCtx.translate(nx, ny);
          sCtx.rotate(-0.28);
          sCtx.beginPath();
          sCtx.ellipse(0, 0, noteRx, noteRy, 0, 0, Math.PI * 2);
          if (n.noteType === 'whole' || n.noteType === 'half') {
            sCtx.fillStyle = '#fcfaf4';
            sCtx.fill();
            sCtx.strokeStyle = noteInk;
            sCtx.lineWidth = Math.max(1.4, ls * 0.22);
            sCtx.stroke();
          } else {
            sCtx.fillStyle = noteInk;
            sCtx.fill();
          }
          sCtx.restore();

          // Stem & Flag (except whole note)
          if (n.noteType !== 'whole') {
            const stemDown = n.isTreble ? n.step >= 6 : n.step >= -6;
            const stemX = stemDown ? nx - noteRx * 0.85 : nx + noteRx * 0.85;
            const stemY2 = stemDown ? ny + stemLen : ny - stemLen;

            sCtx.strokeStyle = noteInk;
            sCtx.lineWidth = Math.max(1.1, ls * 0.14);
            sCtx.beginPath();
            sCtx.moveTo(stemX, ny);
            sCtx.lineTo(stemX, stemY2);
            sCtx.stroke();

            // Eighth / Sixteenth flag curves
            if (n.noteType === 'eighth' || n.noteType === 'sixteenth') {
              const flagCount = n.noteType === 'sixteenth' ? 2 : 1;
              sCtx.lineWidth = Math.max(1.2, ls * 0.16);
              for (let f = 0; f < flagCount; f++) {
                const fy = stemDown ? stemY2 - f * ls * 0.65 : stemY2 + f * ls * 0.65;
                sCtx.beginPath();
                sCtx.moveTo(stemX, fy);
                if (stemDown) {
                  sCtx.quadraticCurveTo(stemX + ls * 0.95, fy - ls * 0.4, stemX + ls * 0.6, fy - ls * 1.35);
                } else {
                  sCtx.quadraticCurveTo(stemX + ls * 0.95, fy + ls * 0.4, stemX + ls * 0.6, fy + ls * 1.35);
                }
                sCtx.stroke();
              }
            }
          }

          sCtx.restore();
        }

        sCtx.restore();

        // Fixed Left Margin Panel (Brace + Treble/Bass Clefs + Time Signature)
        const marginGrad = sCtx.createLinearGradient(0, 0, headerWidth, 0);
        marginGrad.addColorStop(0, '#faf7f0');
        marginGrad.addColorStop(0.84, '#f6f2e8');
        marginGrad.addColorStop(1, 'rgba(246, 242, 232, 0)');
        sCtx.fillStyle = marginGrad;
        sCtx.fillRect(0, 0, headerWidth + 10, sH);

        // Redraw staff lines cleanly inside left margin
        sCtx.strokeStyle = lineColor;
        sCtx.lineWidth = 1;
        for (let i = 0; i < 5; i++) {
          const ty = Math.round(trebleTopY + i * ls) + 0.5;
          const by = Math.round(bassTopY + i * ls) + 0.5;
          sCtx.beginPath();
          sCtx.moveTo(14, ty);
          sCtx.lineTo(headerWidth - 4, ty);
          sCtx.moveTo(14, by);
          sCtx.lineTo(headerWidth - 4, by);
          sCtx.stroke();
        }

        // Left connecting vertical barline + curly grand brace
        sCtx.strokeStyle = inkColor;
        sCtx.lineWidth = 1.6;
        sCtx.beginPath();
        sCtx.moveTo(14.5, trebleTopY);
        sCtx.lineTo(14.5, bassBottomY);
        sCtx.stroke();

        drawGrandBrace(sCtx, 6, trebleTopY, bassBottomY, inkColor);

        const clefX = sW < 520 ? 34 : 40;
        drawTrebleClef(sCtx, clefX, trebleBottomY, ls, inkColor);
        drawBassClef(sCtx, clefX, bassBottomY, ls, inkColor);

        // Time signature numerals on both staves
        const tsX = sW < 520 ? 58 : 70;
        sCtx.fillStyle = inkColor;
        sCtx.font = `800 ${Math.round(ls * 2.15)}px Georgia, "Times New Roman", serif`;
        sCtx.textAlign = 'center';
        sCtx.textBaseline = 'middle';
        sCtx.fillText(timeSigParts.num, tsX, trebleTopY + ls * 1.05);
        sCtx.fillText(timeSigParts.den, tsX, trebleTopY + ls * 3.05);
        sCtx.fillText(timeSigParts.num, tsX, bassTopY + ls * 1.05);
        sCtx.fillText(timeSigParts.den, tsX, bassTopY + ls * 3.05);
        sCtx.textAlign = 'left';

        // Crisp dark stage shadow seam between Score and Falling Notes
        const seamGrad = sCtx.createLinearGradient(0, sH - 10, 0, sH);
        seamGrad.addColorStop(0, 'rgba(0,0,0,0)');
        seamGrad.addColorStop(1, 'rgba(0,0,0,0.22)');
        sCtx.fillStyle = seamGrad;
        sCtx.fillRect(0, sH - 10, sW, 10);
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
    scoreNotes,
    noteRange,
    keyboardLayout,
    trackColorMap,
    waterfallWindowSec,
    timeSigParts,
    isPlayingRef,
    playTimeRef,
    manualActiveKeysRef,
    getExactCurrentSongTime,
  ]);

  // Interactive score horizontal drag/tap seek
  const handleScorePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    wakeControls();
    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startTime = playTimeRef.current;
    const width = canvas.getBoundingClientRect().width || 600;
    const pps = width < 520 ? 110 : width < 900 ? 140 : 170;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      onSeek(startTime - dx / pps);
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
