import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Play, Pause, SkipBack, Minimize2 } from 'lucide-react';
import { ParsedPianoMidi, MidiNote } from '../../utils/midiPianoParser';
import {
  buildEngravedMeasures,
  detectKeySignature,
  ensureScoreFontsReady,
  getTimeForWorldX,
  getWorldXForTime,
  renderScoreStageFrame,
  RenderedMeasureBitmap,
} from '../../utils/scoreEngraver';
import {
  KeyboardLayout,
  drawBottomKeyboardCanvasFrame,
  drawWaterfallCanvasFrame,
  pickPianoKeyAtPointer,
  resizeCanvasToDisplay,
} from '../../utils/midi/keyboardCanvas';
import { formatTimeShort } from '../../utils/midi/pianoRollCanvas';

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

  const detectedKeySig = useMemo(
    () => detectKeySignature(filteredNotes),
    [filteredNotes]
  );

  const engravedMeasures = useMemo(
    () => buildEngravedMeasures(midiData, filteredNotes, detectedKeySig),
    [midiData, filteredNotes, detectedKeySig]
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

  const measureCacheRef = useRef<Map<string, RenderedMeasureBitmap>>(new Map());
  const headerCacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const [fontsVersion, setFontsVersion] = useState(0);

  useEffect(() => {
    measureCacheRef.current.clear();
    headerCacheRef.current = null;
  }, [engravedMeasures, timeSigLabel, fontsVersion]);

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

    const drawFrame = (nowMs: number) => {
      const curTime = isPlayingRef.current ? getExactCurrentSongTime() : playTimeRef.current;
      if (isPlayingRef.current) {
        playTimeRef.current = curTime;
      }

      if (timeTextRef.current && nowMs - lastTimeLabelMs > 120) {
        timeTextRef.current.textContent = `${formatTimeShort(curTime)} / ${formatTimeShort(midiData.durationSec)}`;
        lastTimeLabelMs = nowMs;
      }

      let pedalDownNow = false;
      for (const seg of midiData.pedalSegments) {
        if (seg.startSec <= curTime && seg.endSec >= curTime) {
          pedalDownNow = true;
          break;
        }
        if (seg.startSec > curTime) break;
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

      // 1. Top: Engraved Grand Staff
      const scoreRes = resizeCanvasToDisplay(scoreCanvasRef.current);
      if (scoreRes && scoreRes.ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        renderScoreStageFrame({
          ctx: scoreRes.ctx,
          width: scoreRes.width,
          height: scoreRes.height,
          dpr,
          curTime,
          pedalDownNow,
          engravedMeasures,
          pedalSegments: midiData.pedalSegments,
          trackColorMap,
          timeSigLabel,
          detectedKeySig,
          measureCache: measureCacheRef.current,
          headerCacheRef,
        });
      }

      // 2. Center: Falling Notes Waterfall
      const wfRes = resizeCanvasToDisplay(waterfallCanvasRef.current);
      if (wfRes && wfRes.ctx) {
        drawWaterfallCanvasFrame({
          ctx: wfRes.ctx,
          width: wfRes.width,
          height: wfRes.height,
          curTime,
          lookAhead: waterfallWindowSec,
          pedalDownNow,
          noteRange,
          keyboardLayout,
          barMarkers: midiData.barMarkers,
          filteredNotes,
          trackColorMap,
          variant: 'zen',
        });
      }

      // 3. Bottom: Interactive Grand Piano Keyboard
      const kbRes = resizeCanvasToDisplay(keyboardCanvasRef.current);
      if (kbRes && kbRes.ctx) {
        drawBottomKeyboardCanvasFrame({
          ctx: kbRes.ctx,
          width: kbRes.width,
          height: kbRes.height,
          noteRange,
          keyboardLayout,
          activeKeyColors,
          variant: 'zen',
        });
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
    detectedKeySig,
  ]);

  const handleScorePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    wakeControls();
    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const roundedH = Math.max(175, Math.round(rect.height));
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
      const targetTime = getTimeForWorldX(
        startWorldX - dx,
        engravedMeasures,
        measureOffsets,
        measureCacheRef.current,
        cacheKeyFor
      );
      onSeek(targetTime);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleKeyboardPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    wakeControls();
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

  return createPortal(
    <div
      ref={rootRef}
      onPointerMove={wakeControls}
      onPointerDown={wakeControls}
      className="fixed inset-0 z-[99999] bg-[#0b0d12] h-[100dvh] w-full flex flex-col overflow-hidden select-none safe-pt safe-pb safe-pl safe-pr"
    >
      {/* 1. SHEET MUSIC (GRAND STAFF) */}
      <div className="relative h-[40%] min-h-[205px] sm:h-[36%] sm:min-h-[225px] max-h-[300px] w-full shrink-0 bg-white">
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
