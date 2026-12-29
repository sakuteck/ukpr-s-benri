import React, { useState, useRef, useMemo, useCallback } from 'react';
import {
  ParsedPianoMidi,
  MidiNote,
  parseMidiBuffer,
  createDemoMidi,
  TRACK_COLORS,
} from '../../utils/midiPianoParser';
import { PianoVoicing } from '../../utils/pianoAudioEngine';
import { downloadMidiFile } from '../../utils/midiFileEncoder';
import { buildKeyboardLayout } from '../../utils/midi/keyboardCanvas';
import { SchedulerEvent } from '../../utils/midi/pianoRollCanvas';
import MidiEmptyStage from './midi/MidiEmptyStage';
import MidiStudioTransport, { StudioRangeMode, StudioViewMode } from './midi/MidiStudioTransport';
import MidiRollStage from './midi/MidiRollStage';
import { usePianoPlayerEngine } from './midi/usePianoPlayerEngine';
import MidiFullscreenStage from './MidiFullscreenStage';

const MidiPianoPlayer: React.FC = () => {
  const [midiData, setMidiData] = useState<ParsedPianoMidi | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Studio Settings
  const [viewMode, setViewMode] = useState<StudioViewMode>('roll');
  const [rangeMode, setRangeMode] = useState<StudioRangeMode>('auto');
  const [voicing, setVoicing] = useState<PianoVoicing>('concert');
  const [volume, setVolume] = useState(0.86);
  const [isMuted, setIsMuted] = useState(false);
  const [reverb, setReverb] = useState(0.35);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [isLoop, setIsLoop] = useState(false);
  const [autoFollow, setAutoFollow] = useState(true);
  const [excludeDrums, setExcludeDrums] = useState(true);
  const [hiddenTracks, setHiddenTracks] = useState<Set<number>>(new Set());

  // Zoom & Scroll States (Piano Roll)
  const [pixelsPerSec, setPixelsPerSec] = useState(125);
  const [rowHeight, setRowHeight] = useState(14);
  const [waterfallWindowSec, setWaterfallWindowSec] = useState(2.8);

  // UI Overlay States
  const [isZenMode, setIsZenMode] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [hoveredKeyLabel, setHoveredKeyLabel] = useState<string>('C4');

  // Shared Scroll & DOM Refs
  const viewScrollXRef = useRef(0);
  const userScrolledManuallyRef = useRef(false);
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lcdBarRef = useRef<HTMLSpanElement | null>(null);
  const lcdTimeRef = useRef<HTMLSpanElement | null>(null);
  const lcdBpmRef = useRef<HTMLSpanElement | null>(null);
  const lcdPedalRef = useRef<HTMLSpanElement | null>(null);
  const timelineInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const noteRange = useMemo(() => {
    if (!midiData || rangeMode === 'full88') {
      return { minMidi: 21, maxMidi: 108 };
    }
    let minOct = Math.max(21, Math.floor(midiData.minMidi / 12) * 12);
    let maxOct = Math.min(108, Math.ceil((midiData.maxMidi + 1) / 12) * 12 - 1);
    while (maxOct - minOct < 35) {
      if (minOct > 21) minOct = Math.max(21, minOct - 12);
      if (maxOct < 108 && maxOct - minOct < 35) maxOct = Math.min(108, maxOct + 12);
      if (minOct === 21 && maxOct === 108) break;
    }
    return { minMidi: Math.max(21, minOct), maxMidi: Math.min(108, maxOct) };
  }, [midiData, rangeMode]);

  const keyboardLayout = useMemo(
    () => buildKeyboardLayout(noteRange.minMidi, noteRange.maxMidi),
    [noteRange.minMidi, noteRange.maxMidi]
  );

  const trackColorMap = useMemo(() => {
    const map = new Map<number, string>();
    if (midiData) {
      midiData.tracks.forEach((t, idx) => {
        map.set(t.index, t.color || TRACK_COLORS[idx % TRACK_COLORS.length]);
      });
    }
    return map;
  }, [midiData]);

  const filteredNotes = useMemo<MidiNote[]>(() => {
    if (!midiData) return [];
    return midiData.notes.filter((n) => {
      if (excludeDrums && n.isDrum) return false;
      if (hiddenTracks.has(n.track)) return false;
      return true;
    });
  }, [midiData, excludeDrums, hiddenTracks]);

  const schedulerEvents = useMemo<SchedulerEvent[]>(() => {
    if (!midiData) return [];
    const evs: SchedulerEvent[] = [];

    for (const n of filteredNotes) {
      evs.push({
        timeSec: n.startSec,
        kind: 'note_on',
        track: n.track,
        channel: n.channel,
        midi: n.midi,
        velocity: n.velocity,
        controller: 0,
        value: 0,
        isDrum: n.isDrum,
      });
      evs.push({
        timeSec: n.endSec,
        kind: 'note_off',
        track: n.track,
        channel: n.channel,
        midi: n.midi,
        velocity: 0,
        controller: 0,
        value: 0,
        isDrum: n.isDrum,
      });
    }

    for (const cc of midiData.pedalEvents) {
      if (excludeDrums && cc.channel === 9) continue;
      if (hiddenTracks.has(cc.track)) continue;
      evs.push({
        timeSec: cc.timeSec,
        kind: 'cc',
        track: cc.track,
        channel: cc.channel,
        midi: 0,
        velocity: 0,
        controller: cc.controller,
        value: cc.value,
        isDrum: false,
      });
    }

    const orderVal = { cc: 0, note_off: 1, note_on: 2 };
    evs.sort((a, b) => {
      if (a.timeSec !== b.timeSec) return a.timeSec - b.timeSec;
      return orderVal[a.kind] - orderVal[b.kind];
    });

    return evs;
  }, [midiData, filteredNotes, excludeDrums, hiddenTracks]);

  const hasDrumNotes = useMemo(() => {
    return midiData ? midiData.notes.some((n) => n.isDrum) : false;
  }, [midiData]);

  const pedalSegments = useMemo(() => {
    if (!midiData) return [];
    const segs: { startSec: number; endSec: number }[] = [];
    let openStart: number | null = null;
    for (const cc of midiData.pedalEvents) {
      if (cc.controller !== 64) continue;
      if (excludeDrums && cc.channel === 9) continue;
      if (hiddenTracks.has(cc.track)) continue;
      if (cc.value >= 64) {
        if (openStart === null) openStart = cc.timeSec;
      } else if (openStart !== null) {
        if (cc.timeSec > openStart + 0.02) {
          segs.push({ startSec: openStart, endSec: cc.timeSec });
        }
        openStart = null;
      }
    }
    if (openStart !== null) {
      segs.push({ startSec: openStart, endSec: midiData.durationSec });
    }
    return segs;
  }, [midiData, excludeDrums, hiddenTracks]);

  const {
    bgAudioRef,
    isPlaying,
    isPlayingRef,
    playTimeRef,
    manualActiveKeysRef,
    isAudioLoading,
    sampleLoadPercent,
    cacheStats,
    isPreloadingCache,
    isPreparingBgAudio,
    bgAudioReady,
    uiTimeSec,
    getExactCurrentSongTime,
    ensureAudioInitialized,
    handlePreloadCache,
    seekToTime,
    stopPlayback,
    triggerManualNote,
    handleTogglePlay,
    resetPlaybackCursor,
    handleBgAudioPlay,
    handleBgAudioPause,
    handleBgAudioError,
    handleBgAudioTimeUpdate,
    handleBgAudioEnded,
  } = usePianoPlayerEngine({
    midiData,
    filteredNotes,
    pedalSegments,
    schedulerEvents,
    excludeDrums,
    hiddenTracks,
    voicing,
    volume,
    isMuted,
    reverb,
    playbackSpeed,
    isLoop,
    timelineInputRef,
    viewScrollXRef,
    userScrolledManuallyRef,
    onKeyLabelChange: setHoveredKeyLabel,
  });

  const loadMidiBuffer = useCallback(
    async (buffer: ArrayBuffer, name: string) => {
      stopPlayback();
      setErrorMsg(null);
      try {
        const parsed = parseMidiBuffer(buffer, name);
        if (parsed.notes.length === 0) {
          setErrorMsg('このMIDIファイルにはノート（音符）データが含まれていませんでした。');
          return;
        }
        setMidiData(parsed);
        setHiddenTracks(new Set());
        setExcludeDrums(true);
        resetPlaybackCursor();

        const span = Math.max(24, parsed.maxMidi - parsed.minMidi + 8);
        setRowHeight(span > 52 ? 11 : span > 36 ? 13 : 16);

        setTimeout(() => {
          ensureAudioInitialized(parsed.notes);
        }, 40);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? `MIDI読み込みエラー: ${err.message}`
            : 'MIDIファイルの解析に失敗しました。'
        );
      }
    },
    [stopPlayback, ensureAudioInitialized, resetPlaybackCursor]
  );

  const handleFileSelected = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.mid') && !lower.endsWith('.midi') && file.type !== 'audio/midi') {
      setErrorMsg('MIDIファイル (.mid または .midi) を選択してください。');
      return;
    }
    const buffer = await file.arrayBuffer();
    await loadMidiBuffer(buffer, file.name);
  };

  const handleLoadDemo = async (preset: 'prelude' | 'ballad') => {
    stopPlayback();
    setErrorMsg(null);
    const parsed = createDemoMidi(preset);
    setMidiData(parsed);
    setHiddenTracks(new Set());
    setExcludeDrums(true);
    resetPlaybackCursor();
    setRowHeight(14);
    await ensureAudioInitialized(parsed.notes);
  };

  const handleDownloadDemo = useCallback((preset: 'prelude' | 'ballad') => {
    try {
      const parsed = createDemoMidi(preset);
      downloadMidiFile(parsed);
    } catch {
      setErrorMsg('サンプルMIDIファイルの生成に失敗しました。');
    }
  }, []);

  const handleDownloadCurrent = useCallback(() => {
    if (!midiData) return;
    try {
      downloadMidiFile(midiData);
    } catch {
      setErrorMsg('MIDIファイルのダウンロードに失敗しました。');
    }
  }, [midiData]);

  const handleExitZenMode = useCallback(() => {
    setIsZenMode(false);
  }, []);

  const toggleTrackVisibility = (trackIdx: number) => {
    setHiddenTracks((prev) => {
      const next = new Set(prev);
      if (next.has(trackIdx)) next.delete(trackIdx);
      else next.add(trackIdx);
      return next;
    });
  };

  const handleFitZoom = () => {
    if (!midiData || !mainCanvasRef.current) return;
    const width = mainCanvasRef.current.clientWidth || 720;
    const targetPps = Math.max(25, Math.min(260, Math.round((width - 40) / Math.max(8, midiData.durationSec))));
    setPixelsPerSec(targetPps);
    viewScrollXRef.current = 0;
  };

  const onDropFile = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await handleFileSelected(e.dataTransfer.files[0]);
    }
  };

  return (
    <div
      className="animate-fade-in-up space-y-3"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={onDropFile}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".mid,.midi,audio/midi"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files[0]) {
            handleFileSelected(e.target.files[0]);
          }
          e.target.value = '';
        }}
      />

      <audio
        ref={bgAudioRef}
        playsInline
        preload="auto"
        className="hidden"
        onPlay={handleBgAudioPlay}
        onPause={handleBgAudioPause}
        onError={handleBgAudioError}
        onTimeUpdate={handleBgAudioTimeUpdate}
        onEnded={handleBgAudioEnded}
      />

      {errorMsg && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300 rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-bold flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            onClick={() => setErrorMsg(null)}
            className="text-xs underline hover:no-underline cursor-pointer shrink-0"
          >
            閉じる
          </button>
        </div>
      )}

      {!midiData ? (
        <MidiEmptyStage
          isDragOver={isDragOver}
          isPreloadingCache={isPreloadingCache}
          isAudioLoading={isAudioLoading}
          sampleLoadPercent={sampleLoadPercent}
          cacheStats={cacheStats}
          onOpenFilePicker={() => fileInputRef.current?.click()}
          onPreloadCache={handlePreloadCache}
          onLoadDemo={handleLoadDemo}
          onDownloadDemo={handleDownloadDemo}
        />
      ) : (
        <div
          className={`bg-[#1a1c22] text-slate-100 rounded-2xl sm:rounded-3xl border shadow-2xl overflow-hidden transition-colors ${
            isDragOver ? 'border-emerald-400 ring-2 ring-emerald-500/40' : 'border-slate-700/80 dark:border-slate-800'
          }`}
        >
          <MidiStudioTransport
            midiData={midiData}
            isPlaying={isPlaying}
            isAudioLoading={isAudioLoading}
            sampleLoadPercent={sampleLoadPercent}
            isLoop={isLoop}
            uiTimeSec={uiTimeSec}
            viewMode={viewMode}
            showSettings={showSettings}
            voicing={voicing}
            playbackSpeed={playbackSpeed}
            reverb={reverb}
            volume={volume}
            isMuted={isMuted}
            hiddenTracks={hiddenTracks}
            excludeDrums={excludeDrums}
            hasDrumNotes={hasDrumNotes}
            rangeMode={rangeMode}
            autoFollow={autoFollow}
            waterfallWindowSec={waterfallWindowSec}
            isPreloadingCache={isPreloadingCache}
            cacheStats={cacheStats}
            lcdBarRef={lcdBarRef}
            lcdTimeRef={lcdTimeRef}
            lcdBpmRef={lcdBpmRef}
            lcdPedalRef={lcdPedalRef}
            onSeekStart={() => seekToTime(0)}
            onTogglePlay={handleTogglePlay}
            onStop={stopPlayback}
            onToggleLoop={() => setIsLoop((l) => !l)}
            onSetViewMode={setViewMode}
            onEnterZenMode={() => setIsZenMode(true)}
            onToggleSettings={() => setShowSettings((v) => !v)}
            onSetVoicing={setVoicing}
            onSetPlaybackSpeed={setPlaybackSpeed}
            onSetReverb={setReverb}
            onToggleMute={() => setIsMuted((m) => !m)}
            onSetVolume={(v) => {
              setIsMuted(false);
              setVolume(v);
            }}
            onToggleTrack={toggleTrackVisibility}
            onToggleExcludeDrums={() => setExcludeDrums((v) => !v)}
            onToggleRangeMode={() => setRangeMode((r) => (r === 'auto' ? 'full88' : 'auto'))}
            onToggleAutoFollow={() => setAutoFollow((f) => !f)}
            onZoomOut={() => setPixelsPerSec((p) => Math.max(25, Math.round(p * 0.8)))}
            onZoomFit={handleFitZoom}
            onZoomIn={() => setPixelsPerSec((p) => Math.min(480, Math.round(p * 1.25)))}
            onAdjustWaterfallWindow={(delta) =>
              setWaterfallWindowSec((w) => Math.max(1.2, Math.min(6.0, +(w + delta).toFixed(1))))
            }
            onOpenFilePicker={() => fileInputRef.current?.click()}
            onLoadDemo={handleLoadDemo}
            onDownloadCurrent={handleDownloadCurrent}
            onPreloadCache={handlePreloadCache}
          />

          <MidiRollStage
            midiData={midiData}
            filteredNotes={filteredNotes}
            noteRange={noteRange}
            keyboardLayout={keyboardLayout}
            trackColorMap={trackColorMap}
            viewMode={viewMode}
            isZenMode={isZenMode}
            pixelsPerSec={pixelsPerSec}
            rowHeight={rowHeight}
            waterfallWindowSec={waterfallWindowSec}
            autoFollow={autoFollow}
            hoveredKeyLabel={hoveredKeyLabel}
            isPreparingBgAudio={isPreparingBgAudio}
            bgAudioReady={bgAudioReady}
            isPlayingRef={isPlayingRef}
            playTimeRef={playTimeRef}
            manualActiveKeysRef={manualActiveKeysRef}
            viewScrollXRef={viewScrollXRef}
            userScrolledManuallyRef={userScrolledManuallyRef}
            mainCanvasRef={mainCanvasRef}
            timelineInputRef={timelineInputRef}
            lcdBarRef={lcdBarRef}
            lcdTimeRef={lcdTimeRef}
            lcdBpmRef={lcdBpmRef}
            lcdPedalRef={lcdPedalRef}
            getExactCurrentSongTime={getExactCurrentSongTime}
            onSeekToTime={(t) => seekToTime(t)}
            onSetPixelsPerSec={setPixelsPerSec}
            onSetHoveredKeyLabel={setHoveredKeyLabel}
            onTriggerManualNote={triggerManualNote}
          />
        </div>
      )}

      {isZenMode && midiData && (
        <MidiFullscreenStage
          midiData={midiData}
          filteredNotes={filteredNotes}
          noteRange={noteRange}
          keyboardLayout={keyboardLayout}
          trackColorMap={trackColorMap}
          isPlaying={isPlaying}
          isPlayingRef={isPlayingRef}
          playTimeRef={playTimeRef}
          manualActiveKeysRef={manualActiveKeysRef}
          waterfallWindowSec={waterfallWindowSec}
          getExactCurrentSongTime={getExactCurrentSongTime}
          onTogglePlay={handleTogglePlay}
          onRestart={() => seekToTime(0)}
          onSeek={seekToTime}
          onTriggerManualNote={triggerManualNote}
          onExit={handleExitZenMode}
        />
      )}
    </div>
  );
};

export default MidiPianoPlayer;
