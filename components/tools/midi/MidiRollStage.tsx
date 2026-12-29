import React, { useRef, useEffect } from 'react';
import {
  ParsedPianoMidi,
  MidiNote,
  midiNumberToName,
} from '../../../utils/midiPianoParser';
import {
  KeyboardLayout,
  drawBottomKeyboardCanvasFrame,
  drawWaterfallCanvasFrame,
  pickPianoKeyAtPointer,
  resizeCanvasToDisplay,
} from '../../../utils/midi/keyboardCanvas';
import {
  drawPianoRollCanvasFrame,
  formatTimeMMSS,
  getDisplayTrackTitle,
} from '../../../utils/midi/pianoRollCanvas';
import { getTrackArtworkInfo } from '../../../utils/midi/albumArtwork';
import { StudioViewMode } from './MidiStudioTransport';

interface MidiRollStageProps {
  midiData: ParsedPianoMidi;
  filteredNotes: MidiNote[];
  noteRange: { minMidi: number; maxMidi: number };
  keyboardLayout: KeyboardLayout;
  trackColorMap: Map<number, string>;
  viewMode: StudioViewMode;
  isZenMode: boolean;
  pixelsPerSec: number;
  rowHeight: number;
  waterfallWindowSec: number;
  autoFollow: boolean;
  hoveredKeyLabel: string;
  isPreparingBgAudio: boolean;
  bgAudioReady: boolean;
  isPlayingRef: React.MutableRefObject<boolean>;
  playTimeRef: React.MutableRefObject<number>;
  manualActiveKeysRef: React.MutableRefObject<Set<number>>;
  viewScrollXRef: React.MutableRefObject<number>;
  userScrolledManuallyRef: React.MutableRefObject<boolean>;
  mainCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  timelineInputRef: React.RefObject<HTMLInputElement | null>;
  lcdBarRef: React.RefObject<HTMLSpanElement | null>;
  lcdTimeRef: React.RefObject<HTMLSpanElement | null>;
  lcdBpmRef: React.RefObject<HTMLSpanElement | null>;
  lcdPedalRef: React.RefObject<HTMLSpanElement | null>;
  getExactCurrentSongTime: () => number;
  onSeekToTime: (targetSec: number) => void;
  onSetPixelsPerSec: (pps: number) => void;
  onSetHoveredKeyLabel: (label: string) => void;
  onTriggerManualNote: (midi: number | null) => void;
}

const MidiRollStage: React.FC<MidiRollStageProps> = ({
  midiData,
  filteredNotes,
  noteRange,
  keyboardLayout,
  trackColorMap,
  viewMode,
  isZenMode,
  pixelsPerSec,
  rowHeight,
  waterfallWindowSec,
  autoFollow,
  hoveredKeyLabel,
  isPreparingBgAudio,
  bgAudioReady,
  isPlayingRef,
  playTimeRef,
  manualActiveKeysRef,
  viewScrollXRef,
  userScrolledManuallyRef,
  mainCanvasRef,
  timelineInputRef,
  lcdBarRef,
  lcdTimeRef,
  lcdBpmRef,
  lcdPedalRef,
  getExactCurrentSongTime,
  onSeekToTime,
  onSetPixelsPerSec,
  onSetHoveredKeyLabel,
  onTriggerManualNote,
}) => {
  const leftKeysCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rulerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bottomKeysCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewScrollYRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastUiSyncRef = useRef(0);
  const isScrubbingRef = useRef(false);

  const pixelsPerSecRef = useRef(pixelsPerSec);
  useEffect(() => {
    pixelsPerSecRef.current = pixelsPerSec;
  }, [pixelsPerSec]);

  useEffect(() => {
    if (!midiData || !mainCanvasRef.current) return;
    const totalKeys = noteRange.maxMidi - noteRange.minMidi + 1;
    const totalH = totalKeys * rowHeight;
    const viewH = mainCanvasRef.current.clientHeight || 380;
    const songCenterMidi = (midiData.minMidi + midiData.maxMidi) / 2;
    const centerIndexFromTop = noteRange.maxMidi - songCenterMidi;
    const targetY = centerIndexFromTop * rowHeight - viewH / 2;
    viewScrollYRef.current = Math.max(0, Math.min(Math.max(0, totalH - viewH), targetY));
  }, [midiData, noteRange, rowHeight, mainCanvasRef]);

  // 60FPS Canvas Rendering Loop
  useEffect(() => {
    if (!midiData || isZenMode) return;

    const renderFrame = (nowMs: number) => {
      const curTime = isPlayingRef.current ? getExactCurrentSongTime() : playTimeRef.current;
      if (isPlayingRef.current) {
        playTimeRef.current = curTime;
      }

      if (lcdTimeRef.current) {
        lcdTimeRef.current.textContent = `${formatTimeMMSS(curTime)} / ${formatTimeMMSS(midiData.durationSec)}`;
      }
      if (timelineInputRef.current && !isScrubbingRef.current && nowMs - lastUiSyncRef.current > 70) {
        timelineInputRef.current.value = Math.min(midiData.durationSec, curTime).toString();
        lastUiSyncRef.current = nowMs;
      }
      if (lcdBarRef.current) {
        const markers = midiData.barMarkers;
        let lo = 0;
        let hi = markers.length - 1;
        let idx = 0;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (markers[mid].timeSec <= curTime + 0.002) {
            idx = mid;
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }
        const m = markers[idx];
        if (m) {
          lcdBarRef.current.textContent = `${String(m.bar).padStart(3, '0')} . ${m.beat}`;
        }
      }
      if (lcdBpmRef.current) {
        let curBpm = midiData.initialBpm;
        for (const tp of midiData.tempoPoints) {
          if (tp.timeSec <= curTime + 0.002) curBpm = tp.bpm;
          else break;
        }
        lcdBpmRef.current.textContent = `${curBpm.toFixed(1)} BPM`;
      }

      let pedalDownNow = false;
      for (const seg of midiData.pedalSegments) {
        if (seg.startSec <= curTime && seg.endSec >= curTime) {
          pedalDownNow = true;
          break;
        }
        if (seg.startSec > curTime) break;
      }
      if (lcdPedalRef.current) {
        lcdPedalRef.current.dataset.active = pedalDownNow ? 'true' : 'false';
      }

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

      const mainRes = resizeCanvasToDisplay(mainCanvasRef.current);
      if (mainRes && mainRes.ctx) {
        if (viewMode === 'roll') {
          drawPianoRollCanvasFrame({
            ctx: mainRes.ctx,
            width: mainRes.width,
            height: mainRes.height,
            curTime,
            midiData,
            filteredNotes,
            noteRange,
            pixelsPerSec,
            rowHeight,
            autoFollow,
            isPlaying: isPlayingRef.current,
            userScrolledManuallyRef,
            viewScrollXRef,
            viewScrollYRef,
            activeKeyColors,
            trackColorMap,
            rulerCanvas: rulerCanvasRef.current,
            leftKeysCanvas: leftKeysCanvasRef.current,
          });
        } else {
          drawWaterfallCanvasFrame({
            ctx: mainRes.ctx,
            width: mainRes.width,
            height: mainRes.height,
            curTime,
            lookAhead: waterfallWindowSec,
            pedalDownNow,
            noteRange,
            keyboardLayout,
            barMarkers: midiData.barMarkers,
            filteredNotes,
            trackColorMap,
            variant: 'studio',
          });
        }
      }

      const botRes = resizeCanvasToDisplay(bottomKeysCanvasRef.current);
      if (botRes && botRes.ctx) {
        drawBottomKeyboardCanvasFrame({
          ctx: botRes.ctx,
          width: botRes.width,
          height: botRes.height,
          noteRange,
          keyboardLayout,
          activeKeyColors,
          variant: 'studio',
        });
      }

      rafRef.current = requestAnimationFrame(renderFrame);
    };

    rafRef.current = requestAnimationFrame(renderFrame);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [
    midiData,
    isZenMode,
    filteredNotes,
    noteRange,
    keyboardLayout,
    viewMode,
    pixelsPerSec,
    rowHeight,
    waterfallWindowSec,
    autoFollow,
    trackColorMap,
    getExactCurrentSongTime,
    isPlayingRef,
    playTimeRef,
    manualActiveKeysRef,
    viewScrollXRef,
    userScrolledManuallyRef,
    mainCanvasRef,
    timelineInputRef,
    lcdBarRef,
    lcdTimeRef,
    lcdBpmRef,
    lcdPedalRef,
  ]);

  useEffect(() => {
    const canvas = mainCanvasRef.current;
    if (!canvas || !midiData || viewMode !== 'roll') return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const rect = canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const curPps = pixelsPerSecRef.current;
        const timeAtMouse = (mouseX + viewScrollXRef.current) / curPps;
        const factor = e.deltaY < 0 ? 1.15 : 0.87;
        const nextPps = Math.max(25, Math.min(480, Math.round(curPps * factor)));
        onSetPixelsPerSec(nextPps);
        viewScrollXRef.current = Math.max(0, timeAtMouse * nextPps - mouseX);
        return;
      }

      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
        const delta = e.shiftKey ? e.deltaY : e.deltaX;
        userScrolledManuallyRef.current = true;
        viewScrollXRef.current = Math.max(0, viewScrollXRef.current + delta);
      } else {
        viewScrollYRef.current = Math.max(0, viewScrollYRef.current + e.deltaY);
      }
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [midiData, viewMode, mainCanvasRef, onSetPixelsPerSec, viewScrollXRef, userScrolledManuallyRef]);

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!midiData || viewMode !== 'roll') return;
    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);
    const updateFromClientX = (clientX: number) => {
      const rect = canvas.getBoundingClientRect();
      const localX = clientX - rect.left;
      onSeekToTime((localX + viewScrollXRef.current) / pixelsPerSec);
    };
    updateFromClientX(e.clientX);
    const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleMainCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!midiData || viewMode !== 'roll') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const initScrollX = viewScrollXRef.current;
    const initScrollY = viewScrollYRef.current;
    let moved = false;

    const localY = e.clientY - rect.top + viewScrollYRef.current;
    const m = noteRange.maxMidi - Math.floor(localY / rowHeight);
    if (m >= noteRange.minMidi && m <= noteRange.maxMidi) {
      onSetHoveredKeyLabel(midiNumberToName(m));
    }

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      if (moved) {
        userScrolledManuallyRef.current = true;
        viewScrollXRef.current = Math.max(0, initScrollX - dx);
        viewScrollYRef.current = Math.max(0, initScrollY - dy);
      }
    };
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (!moved) {
        onSeekToTime((ev.clientX - rect.left + viewScrollXRef.current) / pixelsPerSec);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleLeftKeysPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);

    const pickKey = (clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const y = clientY - rect.top + viewScrollYRef.current;
      const m = noteRange.maxMidi - Math.floor(y / rowHeight);
      onTriggerManualNote(m >= noteRange.minMidi && m <= noteRange.maxMidi ? m : null);
    };

    pickKey(e.clientY);
    const onMove = (ev: PointerEvent) => pickKey(ev.clientY);
    const onUp = () => {
      onTriggerManualNote(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleBottomKeyboardPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);

    const pickKey = (clientX: number, clientY: number) => {
      onTriggerManualNote(pickPianoKeyAtPointer(canvas, clientX, clientY, noteRange, keyboardLayout));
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

  return (
    <>
      {/* 2. FULL-SONG TIMELINE SCRUBBER */}
      <div className="bg-[#181b21] px-3 sm:px-4 py-1.5 border-b border-black/60 flex items-center gap-2.5">
        <img
          src={getTrackArtworkInfo(midiData.fileName).src}
          alt={getDisplayTrackTitle(midiData.fileName)}
          referrerPolicy="no-referrer"
          className="w-6 h-6 rounded-md object-cover border border-white/15 shrink-0"
        />
        <span className="text-[11px] font-bold text-slate-300 truncate max-w-[130px] sm:max-w-[210px] shrink-0">
          {getDisplayTrackTitle(midiData.fileName)}
        </span>
        <input
          ref={timelineInputRef}
          type="range"
          min="0"
          max={midiData.durationSec}
          step="0.02"
          defaultValue={0}
          onPointerDown={() => {
            isScrubbingRef.current = true;
          }}
          onPointerUp={() => {
            isScrubbingRef.current = false;
          }}
          onChange={(e) => onSeekToTime(parseFloat(e.target.value))}
          aria-label="再生位置シークバー"
          className="w-full h-1.5 accent-emerald-500 cursor-pointer"
        />
      </div>

      {/* 3. PIANO ROLL OR WATERFALL CANVAS */}
      <div className="flex flex-col select-none">
        {viewMode === 'roll' && (
          <div className="flex h-[26px] border-b border-black/60 bg-[#20232a]">
            <div className="w-11 sm:w-[54px] shrink-0 border-r border-black/60 flex items-center justify-center text-[10px] font-mono font-bold text-slate-400 tabular-nums">
              {hoveredKeyLabel}
            </div>
            <canvas
              ref={rulerCanvasRef}
              onPointerDown={handleRulerPointerDown}
              className="flex-1 h-full cursor-ew-resize touch-none block"
            />
          </div>
        )}

        <div className="flex h-[300px] sm:h-[380px] lg:h-[440px] relative overflow-hidden">
          {viewMode === 'roll' && (
            <canvas
              ref={leftKeysCanvasRef}
              onPointerDown={handleLeftKeysPointerDown}
              className="w-11 sm:w-[54px] h-full shrink-0 border-r border-black/70 cursor-pointer touch-none block"
            />
          )}
          <canvas
            ref={mainCanvasRef}
            onPointerDown={handleMainCanvasPointerDown}
            className="flex-1 h-full min-w-0 cursor-crosshair touch-none block"
          />
        </div>
      </div>

      {/* 4. INTERACTIVE BOTTOM KEYBOARD */}
      <div className="border-t-2 border-black bg-[#0d0f14] p-1 sm:p-1.5">
        <canvas
          ref={bottomKeysCanvasRef}
          onPointerDown={handleBottomKeyboardPointerDown}
          className="w-full h-[68px] sm:h-[88px] rounded-b-lg cursor-pointer touch-none block"
        />
      </div>

      {/* Minimal 1-line bottom strip */}
      <div className="bg-[#16181e] px-3 sm:px-4 py-1.5 border-t border-white/5 flex items-center justify-between gap-2 text-[11px] text-slate-400 tabular-nums">
        <span className="truncate">
          {isPreparingBgAudio ? (
            <span className="text-amber-300 font-bold">BG再生準備中…</span>
          ) : bgAudioReady ? (
            <span className="text-emerald-400 font-bold">BG再生対応</span>
          ) : (
            <span>{filteredNotes.length.toLocaleString()} notes</span>
          )}
        </span>
        <span className="font-mono text-slate-500 shrink-0">
          {midiNumberToName(noteRange.minMidi)} – {midiNumberToName(noteRange.maxMidi)}
        </span>
      </div>
    </>
  );
};

export default MidiRollStage;
