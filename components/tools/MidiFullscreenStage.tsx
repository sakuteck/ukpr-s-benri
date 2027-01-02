import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Play, Pause, SkipBack, Minimize2, ChevronLeft, ChevronRight } from 'lucide-react';
import { ParsedPianoMidi, MidiNote } from '../../utils/midiPianoParser';
import {
  buildEngravedMeasures,
  buildScoreSystems,
  detectKeySignature,
  ensureScoreFontsReady,
  findMeasureIndexAtTime,
  findSystemIndexForMeasure,
  getSystemTimeForX,
  renderScoreStageFrame,
  RenderedMeasureBitmap,
  ScoreBarsMode,
  ScoreSystemRenderLayout,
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

const SCORE_BAR_OPTIONS: { value: ScoreBarsMode; label: string }[] = [
  { value: 'auto', label: '自動' },
  { value: 2, label: '2' },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
];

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
  const [scoreBarsMode, setScoreBarsMode] = useState<ScoreBarsMode>('auto');
  const [scoreStageSize, setScoreStageSize] = useState({ width: 375, height: 150 });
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
      }, 2800);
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

  useEffect(() => {
    const canvas = scoreCanvasRef.current;
    if (!canvas) return;
    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setScoreStageSize((prev) =>
          Math.abs(prev.width - rect.width) > 2 || Math.abs(prev.height - rect.height) > 2
            ? { width: Math.round(rect.width), height: Math.round(rect.height) }
            : prev
        );
      }
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  const detectedKeySig = useMemo(
    () => detectKeySignature(filteredNotes),
    [filteredNotes]
  );

  const engravedMeasures = useMemo(
    () => buildEngravedMeasures(midiData, filteredNotes, detectedKeySig),
    [midiData, filteredNotes, detectedKeySig]
  );

  const timeSigLabel = useMemo(() => {
    const first = midiData.timeSignatures[0];
    return `${first?.numerator || 4}/${first?.denominator || 4}`;
  }, [midiData.timeSignatures]);

  const scoreSystems = useMemo(
    () =>
      buildScoreSystems(
        engravedMeasures,
        scoreStageSize.width,
        scoreStageSize.height,
        timeSigLabel,
        detectedKeySig,
        scoreBarsMode
      ),
    [
      engravedMeasures,
      scoreStageSize.width,
      scoreStageSize.height,
      timeSigLabel,
      detectedKeySig,
      scoreBarsMode,
    ]
  );

  const measureCacheRef = useRef<Map<string, RenderedMeasureBitmap>>(new Map());
  const headerCacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const lastSystemLayoutRef = useRef<ScoreSystemRenderLayout | null>(null);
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

  const jumpSystem = useCallback(
    (delta: -1 | 1) => {
      wakeControls();
      if (scoreSystems.length === 0 || engravedMeasures.length === 0) return;
      const curTime = isPlayingRef.current ? getExactCurrentSongTime() : playTimeRef.current;
      const mIdx = findMeasureIndexAtTime(engravedMeasures, curTime);
      const sIdx = findSystemIndexForMeasure(scoreSystems, mIdx);
      const targetIdx = Math.max(0, Math.min(scoreSystems.length - 1, sIdx + delta));
      onSeek(scoreSystems[targetIdx].startSec);
    },
    [
      wakeControls,
      scoreSystems,
      engravedMeasures,
      isPlayingRef,
      getExactCurrentSongTime,
      playTimeRef,
      onSeek,
    ]
  );

  // 60FPS Pure Stage Render Loop (Paginated 2-4 Bar Score + Falling Notes + Grand Piano Keyboard)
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

      // 1. Top: Compact 2-4 Bar Engraved Grand Staff
      const scoreRes = resizeCanvasToDisplay(scoreCanvasRef.current);
      if (scoreRes && scoreRes.ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        lastSystemLayoutRef.current = renderScoreStageFrame({
          ctx: scoreRes.ctx,
          width: scoreRes.width,
          height: scoreRes.height,
          dpr,
          curTime,
          pedalDownNow,
          engravedMeasures,
          systems: scoreSystems,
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
    scoreSystems,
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
    const layout = lastSystemLayoutRef.current;
    if (!layout || engravedMeasures.length === 0) return;

    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();

    const seekAtClientX = (clientX: number) => {
      const localX = clientX - rect.left;
      const targetTime = getSystemTimeForX(layout, localX, engravedMeasures);
      onSeek(targetTime);
    };

    seekAtClientX(e.clientX);
    const onMove = (ev: PointerEvent) => seekAtClientX(ev.clientX);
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
      {/* 1. COMPACT SHEET MUSIC (2-4 VARIABLE BARS PER SECTION) */}
      <div className="relative h-[28%] min-h-[140px] sm:h-[27%] sm:min-h-[168px] max-h-[235px] w-full shrink-0 bg-white">
        <canvas
          ref={scoreCanvasRef}
          onPointerDown={handleScorePointerDown}
          className="w-full h-full block cursor-pointer touch-none"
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
          className={`absolute top-2.5 left-1/2 -translate-x-1/2 max-w-[calc(100vw-16px)] flex flex-wrap sm:flex-nowrap items-center justify-center gap-1 px-2 py-1.5 rounded-2xl bg-slate-950/80 border border-white/15 backdrop-blur-md shadow-2xl transition-opacity duration-300 ${
            controlsVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onRestart}
            aria-label="先頭に戻る"
            className="min-w-[36px] min-h-[36px] rounded-xl text-slate-200 hover:bg-white/15 flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => jumpSystem(-1)}
            aria-label="前の段へ"
            className="min-w-[34px] min-h-[36px] rounded-xl text-slate-200 hover:bg-white/15 flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? '一時停止' : '再生'}
            className="min-w-[40px] min-h-[36px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
          </button>
          <button
            type="button"
            onClick={() => jumpSystem(1)}
            aria-label="次の段へ"
            className="min-w-[34px] min-h-[36px] rounded-xl text-slate-200 hover:bg-white/15 flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <span
            ref={timeTextRef}
            className="px-1.5 text-[11px] sm:text-xs font-mono font-bold text-slate-200 tabular-nums whitespace-nowrap"
          >
            00:00 / {formatTimeShort(midiData.durationSec)}
          </span>

          <div className="hidden sm:block w-px h-5 bg-white/15 mx-0.5" />

          <div
            role="group"
            aria-label="表示小節数"
            className="flex items-center rounded-xl bg-white/5 border border-white/10 p-0.5 shrink-0"
          >
            {SCORE_BAR_OPTIONS.map((opt) => {
              const active = scoreBarsMode === opt.value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => {
                    wakeControls();
                    setScoreBarsMode(opt.value);
                  }}
                  className={`min-h-[30px] px-2 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'bg-emerald-500 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
            <span className="pl-1 pr-1.5 text-[10px] font-medium text-slate-400 whitespace-nowrap">
              小節
            </span>
          </div>

          <button
            type="button"
            onClick={onExit}
            aria-label="全画面を終了"
            className="min-w-[36px] min-h-[36px] rounded-xl text-slate-200 hover:bg-white/15 flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3. INTERACTIVE GRAND PIANO KEYBOARD */}
      <div className="h-[18%] min-h-[74px] max-h-[132px] w-full shrink-0 bg-[#07090d] border-t border-black">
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
