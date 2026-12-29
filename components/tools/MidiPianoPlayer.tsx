import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  FileUp,
  Play,
  Pause,
  Square,
  SkipBack,
  Repeat,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
  Music,
  ChevronLeft,
  ChevronRight,
  Sliders,
  Eye,
  EyeOff,
  RotateCcw,
  Piano,
  Download,
  Maximize2,
  HardDrive,
  CheckCircle2,
  Loader2,
  Settings2,
  X,
} from 'lucide-react';
import {
  ParsedPianoMidi,
  MidiNote,
  parseMidiBuffer,
  createDemoMidi,
  isBlackKey,
  midiNumberToName,
  TRACK_COLORS,
} from '../../utils/midiPianoParser';
import {
  ConcertGrandPianoEngine,
  PianoVoicing,
  getPianoCacheStats,
  PianoCacheStats,
  renderMidiToWavBlobUrl,
} from '../../utils/pianoAudioEngine';
import { downloadMidiFile } from '../../utils/midiFileEncoder';
import {
  startBackgroundInterval,
  BackgroundTimerHandle,
  getSilentWavDataUrl,
  setAudioSessionPlayback,
} from '../../utils/backgroundTimer';
import MidiFullscreenStage from './MidiFullscreenStage';

type ViewMode = 'roll' | 'waterfall';
type RangeMode = 'auto' | 'full88';

interface SchedulerEvent {
  timeSec: number;
  kind: 'note_on' | 'note_off' | 'cc';
  track: number;
  channel: number;
  midi: number;
  velocity: number;
  controller: number;
  value: number;
  isDrum: boolean;
}

function formatTimeMMSS(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function getDisplayTrackTitle(fileName: string): string {
  if (fileName.includes('Midnight_Tokyo_Drive')) return 'Midnight Tokyo Drive (J-Pop Jazz)';
  if (fileName.includes('Nocturne_Prelude')) return 'Nocturne in D Minor';
  return fileName.replace(/\.(midi?|MID)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Piano Performance';
}

function formatCacheSize(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function computeWhiteKeySpan(minMidi: number, maxMidi: number): { firstWhite: number; whiteCount: number } {
  let count = 0;
  for (let m = minMidi; m <= maxMidi; m++) {
    if (!isBlackKey(m)) count++;
  }
  return { firstWhite: minMidi, whiteCount: Math.max(1, count) };
}

/**
 * Computes exact horizontal X fraction [0..1] for each MIDI key on a grand piano keyboard
 * across [rangeMin..rangeMax]. Used by both Waterfall view and Bottom Interactive Keyboard.
 */
function buildKeyboardLayout(rangeMin: number, rangeMax: number) {
  const { whiteCount } = computeWhiteKeySpan(rangeMin, rangeMax);
  const whiteW = 1 / whiteCount;
  const blackW = whiteW * 0.62;

  const rects: Record<number, { x: number; w: number; isBlack: boolean }> = {};
  let whiteIdx = 0;

  for (let m = rangeMin; m <= rangeMax; m++) {
    const black = isBlackKey(m);
    if (!black) {
      rects[m] = { x: whiteIdx * whiteW, w: whiteW, isBlack: false };
      whiteIdx++;
    } else {
      // Position black key centered slightly realistically on boundary before next white key
      const pc = ((m % 12) + 12) % 12;
      let offsetRatio = 0;
      if (pc === 1 || pc === 6) offsetRatio = -0.05; // C#, F# slightly left
      else if (pc === 3 || pc === 10) offsetRatio = 0.05; // D#, A# slightly right
      const cx = whiteIdx * whiteW + whiteW * offsetRatio;
      rects[m] = { x: cx - blackW / 2, w: blackW, isBlack: true };
    }
  }

  return { rects, whiteCount, whiteW, blackW };
}

const MidiPianoPlayer: React.FC = () => {
  const [midiData, setMidiData] = useState<ParsedPianoMidi | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [sampleLoadPercent, setSampleLoadPercent] = useState<number>(100);
  const [cacheStats, setCacheStats] = useState<PianoCacheStats | null>(null);
  const [isPreloadingCache, setIsPreloadingCache] = useState(false);

  // Studio Settings
  const [viewMode, setViewMode] = useState<ViewMode>('roll');
  const [rangeMode, setRangeMode] = useState<RangeMode>('auto');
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
  const [pixelsPerSec, setPixelsPerSec] = useState(125); // horizontal zoom
  const [rowHeight, setRowHeight] = useState(14); // vertical lane height
  const [waterfallWindowSec, setWaterfallWindowSec] = useState(2.8);

  // Playback State
  const [isPlaying, setIsPlaying] = useState(false);
  const [isZenMode, setIsZenMode] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [isPreparingBgAudio, setIsPreparingBgAudio] = useState(false);
  const [bgAudioReady, setBgAudioReady] = useState(false);
  const [uiTimeSec, setUiTimeSec] = useState(0);
  const [hoveredKeyLabel, setHoveredKeyLabel] = useState<string>('C4');

  // Interactive manual key presses (from mouse/touch)
  const manualActiveKeysRef = useRef<Set<number>>(new Set());
  const pointerPressedMidiRef = useRef<number | null>(null);

  // Audio Engine + Native <audio> Offline Bounce + Lookahead Scheduler Refs
  const engineRef = useRef<ConcertGrandPianoEngine | null>(null);
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  const bgWavUrlRef = useRef<string | null>(null);
  const bgBounceKeyRef = useRef<string>('');
  const latestBounceKeyRef = useRef<string>('');
  const bgBouncePromiseRef = useRef<Promise<string | null> | null>(null);
  const usingNativeAudioRef = useRef(false);
  const startPlaybackRef = useRef<(() => Promise<void>) | null>(null);
  const isPlayingRef = useRef(false);
  const playTimeRef = useRef(0);
  const baseAudioTimeRef = useRef(0);
  const baseSongTimeRef = useRef(0);
  const speedRef = useRef(1.0);
  const loopRef = useRef(false);
  const volumeRef = useRef(0.86);
  const mutedRef = useRef(false);
  const schedulerIntervalRef = useRef<BackgroundTimerHandle | null>(null);
  const lastMediaPosSyncRef = useRef(0);
  const mediaDurationRef = useRef(0);
  const eventCursorRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const viewScrollXRef = useRef(0);
  const viewScrollYRef = useRef(0);
  const userScrolledManuallyRef = useRef(false);
  const lastUiSyncRef = useRef(0);
  const isScrubbingRef = useRef(false);

  // Canvas & LCD DOM Refs (60fps updates without React re-render overhead)
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const leftKeysCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rulerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bottomKeysCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lcdBarRef = useRef<HTMLSpanElement | null>(null);
  const lcdTimeRef = useRef<HTMLSpanElement | null>(null);
  const lcdBpmRef = useRef<HTMLSpanElement | null>(null);
  const lcdPedalRef = useRef<HTMLSpanElement | null>(null);
  const timelineInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Derived active note range (either auto-fitted to song with clean C..B octave padding, or full 88-key A0..C8)
  const noteRange = useMemo(() => {
    if (!midiData || rangeMode === 'full88') {
      return { minMidi: 21, maxMidi: 108 };
    }
    // Pad smoothly to full octave edges (e.g. C below minMidi .. B above maxMidi) with minimum 3 octaves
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

  const bounceKey = useMemo(() => {
    if (!midiData || filteredNotes.length === 0) return '';
    return `${midiData.fileName}|${filteredNotes.length}|${voicing}|${reverb.toFixed(2)}`;
  }, [midiData, filteredNotes.length, voicing, reverb]);

  latestBounceKeyRef.current = bounceKey;

  const syncMediaPositionState = useCallback((overridePosSec?: number) => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (typeof ms.setPositionState !== 'function') return;
    const duration = mediaDurationRef.current;
    if (!duration || !Number.isFinite(duration) || duration <= 0) return;
    const rawPos = overridePosSec !== undefined ? overridePosSec : playTimeRef.current;
    const position = Math.max(0, Math.min(duration, rawPos));
    try {
      ms.setPositionState({
        duration,
        playbackRate: Math.max(0.25, Math.min(4, speedRef.current || 1)),
        position,
      });
    } catch {
      // Some browsers throw if metadata isn't ready yet
    }
  }, []);

  // Keep mediaDurationRef synced & inspect persistent sample cache on mount
  useEffect(() => {
    mediaDurationRef.current = midiData?.durationSec || 0;
  }, [midiData]);

  const refreshCacheStats = useCallback(async () => {
    const stats = await getPianoCacheStats();
    setCacheStats(stats);
  }, []);

  useEffect(() => {
    refreshCacheStats().catch(() => {});
  }, [refreshCacheStats]);

  const getExactCurrentSongTime = useCallback((): number => {
    if (!isPlayingRef.current) {
      return playTimeRef.current;
    }
    if (usingNativeAudioRef.current && bgAudioRef.current) {
      return Math.max(0, bgAudioRef.current.currentTime);
    }
    if (!engineRef.current) {
      return playTimeRef.current;
    }
    const ctxTime = engineRef.current.getCurrentTime();
    const elapsed = (ctxTime - baseAudioTimeRef.current) * speedRef.current;
    return Math.max(0, baseSongTimeRef.current + elapsed);
  }, []);

  // Keep refs synced with state
  useEffect(() => {
    speedRef.current = playbackSpeed;
    if (bgAudioRef.current) {
      try {
        bgAudioRef.current.playbackRate = playbackSpeed;
      } catch {
        // ignore unsupported playbackRate
      }
    }
    if (isPlayingRef.current) {
      if (usingNativeAudioRef.current && bgAudioRef.current) {
        syncMediaPositionState(bgAudioRef.current.currentTime);
      } else if (engineRef.current) {
        const ctxTime = engineRef.current.getCurrentTime();
        const curSong = getExactCurrentSongTime();
        baseSongTimeRef.current = curSong;
        baseAudioTimeRef.current = ctxTime;
        syncMediaPositionState(curSong);
      }
    }
  }, [playbackSpeed, syncMediaPositionState, getExactCurrentSongTime]);

  useEffect(() => {
    loopRef.current = isLoop;
    if (bgAudioRef.current && usingNativeAudioRef.current) {
      bgAudioRef.current.loop = isLoop;
    }
  }, [isLoop]);

  useEffect(() => {
    volumeRef.current = volume;
    mutedRef.current = isMuted;
    if (!engineRef.current) {
      engineRef.current = new ConcertGrandPianoEngine();
    }
    const effectiveVol = isMuted ? 0 : volume;
    engineRef.current.setVolume(effectiveVol);
    if (bgAudioRef.current) {
      bgAudioRef.current.volume = Math.max(0, Math.min(1, effectiveVol));
      bgAudioRef.current.muted = isMuted;
    }
  }, [volume, isMuted]);

  useEffect(() => {
    engineRef.current?.setReverbAmount(reverb);
  }, [reverb]);

  useEffect(() => {
    engineRef.current?.setVoicing(voicing);
  }, [voicing]);

  // Set webkit-playsinline for older iOS Safari so <audio> plays seamlessly inline & in background
  useEffect(() => {
    const el = bgAudioRef.current;
    if (!el) return;
    el.setAttribute('playsinline', 'true');
    el.setAttribute('webkit-playsinline', 'true');
  }, []);

  const ensureAudioInitialized = useCallback(async (notesSubset?: MidiNote[]) => {
    if (!engineRef.current) {
      engineRef.current = new ConcertGrandPianoEngine();
    }
    const needShowLoader = !engineRef.current.isLoaded();
    if (needShowLoader) {
      setIsAudioLoading(true);
      setSampleLoadPercent(0);
    }
    try {
      const uniqueMidis = notesSubset
        ? Array.from(new Set(notesSubset.map((n) => n.midi)))
        : undefined;
      await engineRef.current.ensureReady(uniqueMidis, ({ loaded, total }) => {
        if (total > 0) {
          setSampleLoadPercent(Math.min(100, Math.round((loaded / total) * 100)));
        }
      });
      engineRef.current.setVolume(isMuted ? 0 : volume);
      engineRef.current.setReverbAmount(reverb);
      engineRef.current.setVoicing(voicing);
      // Refresh persistent cache coverage after sample download
      getPianoCacheStats().then(setCacheStats).catch(() => {});
    } finally {
      setIsAudioLoading(false);
    }
  }, [isMuted, volume, reverb, voicing]);

  const handlePreloadCache = useCallback(async () => {
    if (isPreloadingCache || isAudioLoading) return;
    setIsPreloadingCache(true);
    try {
      await ensureAudioInitialized();
      await refreshCacheStats();
    } finally {
      setIsPreloadingCache(false);
    }
  }, [isPreloadingCache, isAudioLoading, ensureAudioInitialized, refreshCacheStats]);

  const stopSchedulerOnly = useCallback(() => {
    if (schedulerIntervalRef.current !== null) {
      schedulerIntervalRef.current.stop();
      schedulerIntervalRef.current = null;
    }
    engineRef.current?.allNotesOff();
  }, []);

  const stopScheduler = useCallback(() => {
    stopSchedulerOnly();
    const el = bgAudioRef.current;
    if (el) {
      try {
        el.pause();
      } catch {
        // ignore
      }
    }
    usingNativeAudioRef.current = false;
    isPlayingRef.current = false;
    setIsPlaying(false);
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = playTimeRef.current > 0 ? 'paused' : 'none';
    }
  }, [stopSchedulerOnly]);

  const startBgBounce = useCallback(
    (key: string): Promise<string | null> => {
      if (!midiData || !key || filteredNotes.length === 0) return Promise.resolve(null);
      if (bgWavUrlRef.current && bgBounceKeyRef.current === key) {
        return Promise.resolve(bgWavUrlRef.current);
      }
      if (bgBouncePromiseRef.current && latestBounceKeyRef.current === key) {
        return bgBouncePromiseRef.current;
      }

      setIsPreparingBgAudio(true);
      const input = {
        notes: filteredNotes.map((n) => ({
          midi: n.midi,
          velocity: n.velocity,
          channel: n.channel,
          startSec: n.startSec,
          endSec: n.endSec,
        })),
        pedalSegments,
        durationSec: midiData.durationSec,
        voicing,
        reverbAmount: reverb,
      };

      const promise = renderMidiToWavBlobUrl(input)
        .then((url) => {
          // Discard if song/settings changed while rendering
          if (latestBounceKeyRef.current !== key) {
            URL.revokeObjectURL(url);
            return null;
          }
          if (bgWavUrlRef.current && bgWavUrlRef.current !== url) {
            URL.revokeObjectURL(bgWavUrlRef.current);
          }
          bgWavUrlRef.current = url;
          bgBounceKeyRef.current = key;
          setBgAudioReady(true);

          // Seamlessly hand off active live playback onto native <audio> WAV for true OS background playback
          const el = bgAudioRef.current;
          if (el && isPlayingRef.current && !usingNativeAudioRef.current) {
            const handoffSec = Math.max(0, Math.min(midiData.durationSec, getExactCurrentSongTime()));
            el.src = url;
            el.loop = loopRef.current;
            el.playbackRate = speedRef.current;
            el.volume = mutedRef.current ? 0 : Math.max(0, Math.min(1, volumeRef.current));
            el.muted = mutedRef.current;
            try {
              el.currentTime = handoffSec;
            } catch {
              // Wait for metadata if needed
            }
            const trySwap = () => {
              if (!isPlayingRef.current || latestBounceKeyRef.current !== key) return;
              try {
                if (Math.abs(el.currentTime - handoffSec) > 0.25) {
                  el.currentTime = Math.max(0, Math.min(midiData.durationSec, getExactCurrentSongTime()));
                }
              } catch {
                // ignore
              }
              el.play()
                .then(() => {
                  if (isPlayingRef.current && latestBounceKeyRef.current === key) {
                    usingNativeAudioRef.current = true;
                    stopSchedulerOnly();
                    syncMediaPositionState(el.currentTime);
                  }
                })
                .catch(() => {
                  // Keep live Web Audio running gracefully if OS refuses swap
                });
            };
            if (el.readyState >= 1) {
              trySwap();
            } else {
              el.addEventListener('loadedmetadata', trySwap, { once: true });
            }
          }
          return url;
        })
        .catch(() => null)
        .finally(() => {
          if (bgBouncePromiseRef.current === promise) {
            bgBouncePromiseRef.current = null;
          }
          if (latestBounceKeyRef.current === key) {
            setIsPreparingBgAudio(false);
          }
        });

      bgBouncePromiseRef.current = promise;
      return promise;
    },
    [midiData, filteredNotes, pedalSegments, voicing, reverb, getExactCurrentSongTime, stopSchedulerOnly, syncMediaPositionState]
  );

  // If user changes voicing/reverb/track filter, invalidate old WAV bounce so new sound plays immediately
  useEffect(() => {
    if (!bounceKey) {
      setBgAudioReady(false);
      return;
    }
    if (bgBounceKeyRef.current && bgBounceKeyRef.current !== bounceKey) {
      setBgAudioReady(false);
      if (bgWavUrlRef.current) {
        URL.revokeObjectURL(bgWavUrlRef.current);
        bgWavUrlRef.current = null;
      }
      bgBounceKeyRef.current = '';
      if (usingNativeAudioRef.current) {
        const cur = getExactCurrentSongTime();
        playTimeRef.current = cur;
        usingNativeAudioRef.current = false;
        const el = bgAudioRef.current;
        if (el) {
          el.pause();
        }
        // Restart live Web Audio scheduler seamlessly so user hears updated voicing/reverb/tracks immediately
        if (isPlayingRef.current) {
          startPlaybackRef.current?.();
        }
      }
    }
  }, [bounceKey, getExactCurrentSongTime]);

  const restorePedalsAtTime = useCallback(
    (songTime: number) => {
      if (!midiData || !engineRef.current) return;
      const latest64 = new Map<number, number>();
      const latest67 = new Map<number, number>();
      for (const cc of midiData.pedalEvents) {
        if (cc.timeSec > songTime) break;
        if (excludeDrums && cc.channel === 9) continue;
        if (hiddenTracks.has(cc.track)) continue;
        if (cc.controller === 64) latest64.set(cc.channel, cc.value);
        if (cc.controller === 67) latest67.set(cc.channel, cc.value);
      }
      for (const [ch, val] of latest64.entries()) {
        engineRef.current.setControlChange(64, val, ch);
      }
      for (const [ch, val] of latest67.entries()) {
        engineRef.current.setControlChange(67, val, ch);
      }
    },
    [midiData, excludeDrums, hiddenTracks]
  );

  const seekToTime = useCallback(
    (targetSec: number, preservePlayback = true) => {
      if (!midiData) return;
      const clamped = Math.max(0, Math.min(midiData.durationSec, targetSec));
      playTimeRef.current = clamped;
      setUiTimeSec(clamped);

      if (timelineInputRef.current) {
        timelineInputRef.current.value = clamped.toString();
      }

      if (usingNativeAudioRef.current && bgAudioRef.current) {
        try {
          bgAudioRef.current.currentTime = clamped;
        } catch {
          // ignore if seeking before metadata
        }
      }

      // Advance cursor binary-search style
      let lo = 0;
      let hi = schedulerEvents.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (schedulerEvents[mid].timeSec < clamped - 0.005) {
          lo = mid + 1;
        } else {
          hi = mid;
        }
      }
      eventCursorRef.current = lo;

      if (isPlayingRef.current && !usingNativeAudioRef.current && engineRef.current) {
        engineRef.current.allNotesOff();
        if (preservePlayback) {
          const nowAudio = engineRef.current.getCurrentTime();
          baseSongTimeRef.current = clamped;
          baseAudioTimeRef.current = nowAudio + 0.025;
          restorePedalsAtTime(clamped);
        }
      }

      // Reset manual scroll lock if user explicitly seeks via ruler/transport
      userScrolledManuallyRef.current = false;
      syncMediaPositionState(clamped);
    },
    [midiData, schedulerEvents, restorePedalsAtTime, syncMediaPositionState]
  );

  const startPlayback = useCallback(async () => {
    if (!midiData) return;

    // 1. Tell iOS Safari 16.4+ to treat this tab as a true media player (mute-switch bypass + background)
    setAudioSessionPlayback();

    let startFrom = playTimeRef.current;
    if (startFrom >= midiData.durationSec - 0.05) {
      startFrom = 0;
      playTimeRef.current = 0;
    }

    const el = bgAudioRef.current;
    const hasReadyWav = Boolean(bgWavUrlRef.current && bgBounceKeyRef.current === bounceKey);

    // 2. FAST PATH: Native stereo <audio> WAV already rendered — 100% OS-native background playback!
    if (el && hasReadyWav && bgWavUrlRef.current) {
      stopSchedulerOnly();
      if (el.src !== bgWavUrlRef.current) {
        el.src = bgWavUrlRef.current;
      }
      el.loop = loopRef.current;
      el.playbackRate = speedRef.current;
      el.volume = mutedRef.current ? 0 : Math.max(0, Math.min(1, volumeRef.current));
      el.muted = mutedRef.current;
      try {
        el.currentTime = startFrom;
      } catch {
        // ignore before metadata
      }
      try {
        await el.play();
        usingNativeAudioRef.current = true;
        isPlayingRef.current = true;
        setIsPlaying(true);
        userScrolledManuallyRef.current = false;
        if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
          navigator.mediaSession.playbackState = 'playing';
        }
        syncMediaPositionState(startFrom);
        return;
      } catch {
        // Fall through to live Web Audio if native play fails
      }
    }

    // 3. Synchronously unlock the exact same <audio> element inside the tap gesture
    //    so iOS Safari allows the async WAV handoff once offline rendering finishes.
    if (el && !hasReadyWav) {
      el.src = getSilentWavDataUrl();
      el.loop = true;
      el.volume = 1.0;
      el.muted = false;
      el.play().catch(() => {});
    }

    await ensureAudioInitialized(filteredNotes);
    if (!engineRef.current) return;

    await engineRef.current.resumeIfSuspended();

    // Re-check after async sample load in case bounce finished
    if (el && bgWavUrlRef.current && bgBounceKeyRef.current === bounceKey) {
      el.src = bgWavUrlRef.current;
      el.loop = loopRef.current;
      el.playbackRate = speedRef.current;
      el.volume = mutedRef.current ? 0 : Math.max(0, Math.min(1, volumeRef.current));
      el.muted = mutedRef.current;
      try {
        el.currentTime = startFrom;
      } catch {
        // ignore
      }
      try {
        await el.play();
        usingNativeAudioRef.current = true;
        isPlayingRef.current = true;
        setIsPlaying(true);
        userScrolledManuallyRef.current = false;
        if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
          navigator.mediaSession.playbackState = 'playing';
        }
        syncMediaPositionState(startFrom);
        return;
      } catch {
        // Fall back to live Web Audio
      }
    }

    // Binary search cursor
    let lo = 0;
    let hi = schedulerEvents.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (schedulerEvents[mid].timeSec < startFrom - 0.005) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    eventCursorRef.current = lo;

    const nowAudio = engineRef.current.getCurrentTime();
    baseSongTimeRef.current = startFrom;
    baseAudioTimeRef.current = nowAudio + 0.045;
    usingNativeAudioRef.current = false;
    isPlayingRef.current = true;
    setIsPlaying(true);
    userScrolledManuallyRef.current = false;
    lastMediaPosSyncRef.current = performance.now();

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'playing';
    }
    syncMediaPositionState(startFrom);

    restorePedalsAtTime(startFrom);

    // Kick off background offline WAV bounce so iOS/OS lock-screen playback becomes rock solid
    if (bounceKey) {
      startBgBounce(bounceKey);
    }

    if (schedulerIntervalRef.current !== null) {
      schedulerIntervalRef.current.stop();
    }

    const LOOKAHEAD_SEC = 0.18;
    schedulerIntervalRef.current = startBackgroundInterval(() => {
      if (!isPlayingRef.current || usingNativeAudioRef.current || !engineRef.current || !midiData) return;

      const ctxNow = engineRef.current.getCurrentTime();
      const curSong = Math.max(
        0,
        baseSongTimeRef.current + (ctxNow - baseAudioTimeRef.current) * speedRef.current
      );
      playTimeRef.current = Math.min(midiData.durationSec, curSong);
      const scheduleUntilSong = curSong + LOOKAHEAD_SEC * speedRef.current;

      let cursor = eventCursorRef.current;
      while (cursor < schedulerEvents.length && schedulerEvents[cursor].timeSec <= scheduleUntilSong) {
        const ev = schedulerEvents[cursor];
        const targetAudioTime =
          baseAudioTimeRef.current + (ev.timeSec - baseSongTimeRef.current) / speedRef.current;

        if (ev.kind === 'note_on') {
          engineRef.current.noteOn(ev.midi, ev.velocity, ev.channel, targetAudioTime);
        } else if (ev.kind === 'note_off') {
          engineRef.current.noteOff(ev.midi, ev.channel, targetAudioTime);
        } else if (ev.kind === 'cc') {
          engineRef.current.setControlChange(ev.controller, ev.value, ev.channel, targetAudioTime);
        }
        cursor++;
      }
      eventCursorRef.current = cursor;

      const perfNow = performance.now();
      if (perfNow - lastMediaPosSyncRef.current >= 950) {
        lastMediaPosSyncRef.current = perfNow;
        syncMediaPositionState(curSong);
        engineRef.current.resumeIfSuspended().catch(() => {});
      }

      if (curSong >= midiData.durationSec + 0.25) {
        if (loopRef.current) {
          engineRef.current.allNotesOff();
          baseSongTimeRef.current = 0;
          baseAudioTimeRef.current = ctxNow + 0.05;
          eventCursorRef.current = 0;
          playTimeRef.current = 0;
          restorePedalsAtTime(0);
          syncMediaPositionState(0);
        } else {
          playTimeRef.current = 0;
          stopScheduler();
          setUiTimeSec(0);
          if (timelineInputRef.current) timelineInputRef.current.value = '0';
          syncMediaPositionState(0);
        }
      }
    }, 24);
  }, [
    midiData,
    filteredNotes,
    bounceKey,
    schedulerEvents,
    ensureAudioInitialized,
    restorePedalsAtTime,
    stopScheduler,
    stopSchedulerOnly,
    startBgBounce,
    syncMediaPositionState,
  ]);

  startPlaybackRef.current = startPlayback;

  const pausePlayback = useCallback(() => {
    const current = getExactCurrentSongTime();
    playTimeRef.current = current;
    setUiTimeSec(current);
    stopScheduler();
    syncMediaPositionState(current);
  }, [getExactCurrentSongTime, stopScheduler, syncMediaPositionState]);

  const stopPlayback = useCallback(() => {
    playTimeRef.current = 0;
    const el = bgAudioRef.current;
    if (el) {
      try {
        el.pause();
        el.currentTime = 0;
      } catch {
        // ignore
      }
    }
    stopScheduler();
    setUiTimeSec(0);
    userScrolledManuallyRef.current = false;
    if (timelineInputRef.current) timelineInputRef.current.value = '0';
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'none';
    }
    syncMediaPositionState(0);
  }, [stopScheduler, syncMediaPositionState]);

  // Step 1 bar back / forward
  const stepBar = useCallback(
    (dir: -1 | 1) => {
      if (!midiData || midiData.barMarkers.length === 0) return;
      const cur = getExactCurrentSongTime();
      const barsOnly = midiData.barMarkers.filter((m) => m.isBarStart);
      if (barsOnly.length === 0) return;

      let targetBarIdx = 0;
      for (let i = 0; i < barsOnly.length; i++) {
        if (barsOnly[i].timeSec <= cur + 0.08) {
          targetBarIdx = i;
        } else {
          break;
        }
      }

      if (dir === -1) {
        // If >0.35s into current bar, rewind to start of current bar; otherwise previous bar
        if (cur - barsOnly[targetBarIdx].timeSec > 0.35) {
          seekToTime(barsOnly[targetBarIdx].timeSec);
        } else {
          seekToTime(barsOnly[Math.max(0, targetBarIdx - 1)].timeSec);
        }
      } else {
        seekToTime(barsOnly[Math.min(barsOnly.length - 1, targetBarIdx + 1)].timeSec);
      }
    },
    [midiData, getExactCurrentSongTime, seekToTime]
  );

  // Load MIDI File or Demo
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
        playTimeRef.current = 0;
        setUiTimeSec(0);
        viewScrollXRef.current = 0;
        userScrolledManuallyRef.current = false;

        // Default rowHeight smoothly fits the song pitch range into the canvas
        const span = Math.max(24, parsed.maxMidi - parsed.minMidi + 8);
        setRowHeight(span > 52 ? 11 : span > 36 ? 13 : 16);

        // Pre-warm audio zones seamlessly on background microtask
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
    [stopPlayback, ensureAudioInitialized]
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
    playTimeRef.current = 0;
    setUiTimeSec(0);
    viewScrollXRef.current = 0;
    userScrolledManuallyRef.current = false;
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

  const handleTogglePlay = useCallback(() => {
    if (isPlayingRef.current) pausePlayback();
    else startPlayback();
  }, [pausePlayback, startPlayback]);

  // OS Lock-Screen / Home-Screen / Control Center Media Session Integration
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;

    if (!midiData) {
      ms.metadata = null;
      ms.playbackState = 'none';
      return;
    }

    if (typeof MediaMetadata !== 'undefined') {
      ms.metadata = new MediaMetadata({
        title: getDisplayTrackTitle(midiData.fileName),
        artist: 'UKPR-S Grand Piano',
        album: 'UKPR-S 便利ツール',
        artwork: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      });
    }

    const safeSetHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported action on current browser
      }
    };

    safeSetHandler('play', () => {
      startPlayback();
    });
    safeSetHandler('pause', () => {
      pausePlayback();
    });
    safeSetHandler('stop', () => {
      stopPlayback();
    });
    safeSetHandler('previoustrack', () => {
      stepBar(-1);
    });
    safeSetHandler('nexttrack', () => {
      stepBar(1);
    });
    safeSetHandler('seekbackward', (details) => {
      const offset = details.seekOffset || 10;
      seekToTime(getExactCurrentSongTime() - offset);
    });
    safeSetHandler('seekforward', (details) => {
      const offset = details.seekOffset || 10;
      seekToTime(getExactCurrentSongTime() + offset);
    });
    safeSetHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') {
        seekToTime(details.seekTime);
      }
    });

    syncMediaPositionState(playTimeRef.current);

    return () => {
      safeSetHandler('play', null);
      safeSetHandler('pause', null);
      safeSetHandler('stop', null);
      safeSetHandler('previoustrack', null);
      safeSetHandler('nexttrack', null);
      safeSetHandler('seekbackward', null);
      safeSetHandler('seekforward', null);
      safeSetHandler('seekto', null);
    };
  }, [
    midiData,
    startPlayback,
    pausePlayback,
    stopPlayback,
    stepBar,
    seekToTime,
    getExactCurrentSongTime,
    syncMediaPositionState,
  ]);

  // Auto-resume playback clock when returning to foreground
  useEffect(() => {
    const onVisibility = () => {
      if (!isPlayingRef.current) return;
      if (usingNativeAudioRef.current && bgAudioRef.current) {
        syncMediaPositionState(bgAudioRef.current.currentTime);
      } else {
        engineRef.current?.resumeIfSuspended().catch(() => {});
        syncMediaPositionState(getExactCurrentSongTime());
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [getExactCurrentSongTime, syncMediaPositionState]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (schedulerIntervalRef.current !== null) {
        schedulerIntervalRef.current.stop();
        schedulerIntervalRef.current = null;
      }
      if (bgAudioRef.current) {
        try {
          bgAudioRef.current.pause();
          bgAudioRef.current.removeAttribute('src');
          bgAudioRef.current.load();
        } catch {
          // ignore
        }
      }
      if (bgWavUrlRef.current) {
        URL.revokeObjectURL(bgWavUrlRef.current);
        bgWavUrlRef.current = null;
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'none';
      }
      engineRef.current?.dispose();
    };
  }, []);

  // Spacebar Play/Pause shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!midiData) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (isPlayingRef.current) pausePlayback();
        else startPlayback();
      } else if (e.code === 'Home') {
        e.preventDefault();
        seekToTime(0);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        stepBar(-1);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        stepBar(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [midiData, startPlayback, pausePlayback, seekToTime, stepBar]);

  // Center vertical scroll around middle of song's range when range/rowHeight loads
  useEffect(() => {
    if (!midiData || !mainCanvasRef.current) return;
    const totalKeys = noteRange.maxMidi - noteRange.minMidi + 1;
    const totalH = totalKeys * rowHeight;
    const viewH = mainCanvasRef.current.clientHeight || 380;
    const songCenterMidi = (midiData.minMidi + midiData.maxMidi) / 2;
    const centerIndexFromTop = noteRange.maxMidi - songCenterMidi;
    const targetY = centerIndexFromTop * rowHeight - viewH / 2;
    viewScrollYRef.current = Math.max(0, Math.min(Math.max(0, totalH - viewH), targetY));
  }, [midiData, noteRange, rowHeight]);

  // =========================================================================
  // 60FPS CANVAS RENDERING ENGINE (Piano Roll + Keys + Ruler + Bottom Grand)
  // =========================================================================
  useEffect(() => {
    if (!midiData || isZenMode) return;

    const keyboardLayout = buildKeyboardLayout(noteRange.minMidi, noteRange.maxMidi);

    const resizeCanvasToDisplay = (canvas: HTMLCanvasElement | null) => {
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
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return { ctx, width: rect.width, height: rect.height };
    };

    const drawRoundedRect = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      w: number,
      h: number,
      r: number
    ) => {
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
    };

    const renderFrame = (nowMs: number) => {
      const curTime = isPlayingRef.current
        ? getExactCurrentSongTime()
        : playTimeRef.current;

      if (isPlayingRef.current) {
        playTimeRef.current = curTime;
      }

      // 1. Update LCD Readouts & Scrubber cleanly without React re-render
      if (lcdTimeRef.current) {
        lcdTimeRef.current.textContent = `${formatTimeMMSS(curTime)} / ${formatTimeMMSS(midiData.durationSec)}`;
      }
      if (timelineInputRef.current && !isScrubbingRef.current && nowMs - lastUiSyncRef.current > 70) {
        timelineInputRef.current.value = Math.min(midiData.durationSec, curTime).toString();
        lastUiSyncRef.current = nowMs;
      }
      if (lcdBarRef.current) {
        // Binary search barMarker <= curTime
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

      // Check sustain pedal active right now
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

      // Collect currently sounding notes & colors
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

      // Auto-follow scroll in Piano Roll mode
      const mainRes = resizeCanvasToDisplay(mainCanvasRef.current);
      const totalKeys = noteRange.maxMidi - noteRange.minMidi + 1;
      const pedalStripH = viewMode === 'roll' ? 16 : 0;

      if (mainRes && mainRes.ctx) {
        const { ctx, width, height } = mainRes;
        const gridH = Math.max(40, height - pedalStripH);
        const totalContentW = Math.max(width, (midiData.durationSec + 2) * pixelsPerSec);
        const totalContentH = totalKeys * rowHeight;

        if (viewMode === 'roll') {
          if (autoFollow && !userScrolledManuallyRef.current && isPlayingRef.current) {
            const playX = curTime * pixelsPerSec;
            const anchorX = width * 0.28;
            if (playX > viewScrollXRef.current + width * 0.72 || playX < viewScrollXRef.current + 20) {
              viewScrollXRef.current = Math.max(0, Math.min(totalContentW - width, playX - anchorX));
            } else if (playX > anchorX) {
              viewScrollXRef.current = Math.max(
                0,
                Math.min(totalContentW - width, playX - anchorX)
              );
            }
          }

          viewScrollXRef.current = Math.max(0, Math.min(Math.max(0, totalContentW - width), viewScrollXRef.current));
          viewScrollYRef.current = Math.max(0, Math.min(Math.max(0, totalContentH - gridH), viewScrollYRef.current));

          const sx = viewScrollXRef.current;
          const sy = viewScrollYRef.current;

          // --- Background Key Lanes ---
          ctx.fillStyle = '#14171d';
          ctx.fillRect(0, 0, width, height);

          for (let m = noteRange.maxMidi; m >= noteRange.minMidi; m--) {
            const idx = noteRange.maxMidi - m;
            const y = idx * rowHeight - sy;
            if (y + rowHeight < 0 || y > gridH) continue;

            const black = isBlackKey(m);
            const isActiveRow = activeKeyColors.has(m);

            if (isActiveRow) {
              ctx.fillStyle = 'rgba(34, 197, 94, 0.085)';
            } else if (black) {
              ctx.fillStyle = '#111318';
            } else {
              ctx.fillStyle = '#191c23';
            }
            ctx.fillRect(0, y, width, rowHeight);

            // Lane hairline & stronger C-octave divider
            const isC = ((m % 12) + 12) % 12 === 0;
            ctx.fillStyle = isC ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.04)';
            ctx.fillRect(0, y + rowHeight - 1, width, 1);
          }

          // --- Vertical Bar & Beat Gridlines (Exact Musical Grid) ---
          const visStartSec = sx / pixelsPerSec;
          const visEndSec = (sx + width) / pixelsPerSec;

          for (const mk of midiData.barMarkers) {
            if (mk.timeSec < visStartSec - 0.5) continue;
            if (mk.timeSec > visEndSec + 0.5) break;
            const x = Math.round(mk.timeSec * pixelsPerSec - sx) + 0.5;
            ctx.strokeStyle = mk.isBarStart
              ? 'rgba(255, 255, 255, 0.18)'
              : 'rgba(255, 255, 255, 0.05)';
            ctx.lineWidth = mk.isBarStart ? 1.2 : 1;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, gridH);
            ctx.stroke();
          }

          // --- GarageBand Note Bars ---
          for (const n of filteredNotes) {
            if (n.endSec < visStartSec) continue;
            if (n.startSec > visEndSec) break;
            if (n.midi < noteRange.minMidi || n.midi > noteRange.maxMidi) continue;

            const y = (noteRange.maxMidi - n.midi) * rowHeight - sy + 1;
            if (y + rowHeight < 0 || y > gridH) continue;

            const x = n.startSec * pixelsPerSec - sx;
            const w = Math.max(3, (n.endSec - n.startSec) * pixelsPerSec - 1);
            const h = Math.max(3, rowHeight - 2);
            const isNowPlaying = n.startSec <= curTime && n.endSec >= curTime;
            const baseColor = trackColorMap.get(n.track) || '#22c55e';

            // Velocity modulation (subtle brightness)
            const velAlpha = 0.55 + (n.velocity / 127) * 0.45;

            ctx.save();
            if (isNowPlaying) {
              ctx.shadowColor = baseColor;
              ctx.shadowBlur = 12;
              ctx.globalAlpha = 1;
            } else {
              ctx.globalAlpha = velAlpha;
            }

            ctx.fillStyle = isNowPlaying ? '#ffffff' : baseColor;
            drawRoundedRect(ctx, x, y, w, h, Math.min(4, h * 0.35));
            ctx.fill();

            if (isNowPlaying) {
              // Colored inner core + crisp white edge
              ctx.fillStyle = baseColor;
              drawRoundedRect(ctx, x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2), Math.min(3, h * 0.3));
              ctx.fill();
              ctx.fillStyle = 'rgba(255,255,255,0.35)';
              ctx.fillRect(x + 1, y + 1, Math.max(0, w - 2), Math.max(1, Math.min(3, h * 0.25)));
            } else {
              // GarageBand top bevel highlight
              ctx.fillStyle = 'rgba(255,255,255,0.28)';
              ctx.fillRect(x + 1, y, Math.max(0, w - 2), Math.min(2, h * 0.22));
              ctx.strokeStyle = 'rgba(0,0,0,0.45)';
              ctx.lineWidth = 0.8;
              ctx.stroke();
            }

            // Note pitch text inside wider bars
            if (w >= 28 && h >= 11) {
              ctx.globalAlpha = 0.92;
              ctx.fillStyle = '#07110a';
              ctx.font = `700 ${Math.min(10, Math.floor(h - 2))}px ui-monospace, SFMono-Regular, monospace`;
              ctx.textBaseline = 'middle';
              ctx.fillText(n.name, x + 4, y + h / 2 + 0.5, w - 6);
            }
            ctx.restore();
          }

          // --- Sustain Pedal (CC #64) Automation Strip at Bottom ---
          ctx.fillStyle = '#0e1015';
          ctx.fillRect(0, gridH, width, pedalStripH);
          ctx.fillStyle = 'rgba(255,255,255,0.1)';
          ctx.fillRect(0, gridH, width, 1);

          for (const seg of midiData.pedalSegments) {
            if (seg.endSec < visStartSec) continue;
            if (seg.startSec > visEndSec) break;
            const px = seg.startSec * pixelsPerSec - sx;
            const pw = Math.max(2, (seg.endSec - seg.startSec) * pixelsPerSec);
            ctx.fillStyle =
              seg.startSec <= curTime && seg.endSec >= curTime
                ? 'rgba(245, 158, 11, 0.88)'
                : 'rgba(245, 158, 11, 0.42)';
            ctx.fillRect(px, gridH + 3, pw, pedalStripH - 6);
          }

          ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
          ctx.font = '700 9px ui-monospace, monospace';
          ctx.textBaseline = 'middle';
          ctx.fillText('PEDAL', 6, gridH + pedalStripH / 2 + 0.5);

          // --- Playhead Line ---
          const playheadX = curTime * pixelsPerSec - sx;
          if (playheadX >= -2 && playheadX <= width + 2) {
            ctx.strokeStyle = '#f8fafc';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(playheadX, 0);
            ctx.lineTo(playheadX, height);
            ctx.stroke();

            // Subtle playhead glow
            ctx.strokeStyle = 'rgba(34, 197, 94, 0.35)';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(playheadX, 0);
            ctx.lineTo(playheadX, height);
            ctx.stroke();
          }

          // --- Top Time Ruler Canvas ---
          const rulerRes = resizeCanvasToDisplay(rulerCanvasRef.current);
          if (rulerRes && rulerRes.ctx) {
            const { ctx: rCtx, width: rW, height: rH } = rulerRes;
            rCtx.fillStyle = '#20232a';
            rCtx.fillRect(0, 0, rW, rH);
            rCtx.fillStyle = 'rgba(255,255,255,0.08)';
            rCtx.fillRect(0, rH - 1, rW, 1);

            let lastLabelX = -100;
            for (const mk of midiData.barMarkers) {
              if (mk.timeSec < visStartSec - 0.5) continue;
              if (mk.timeSec > visEndSec + 0.5) break;
              const x = Math.round(mk.timeSec * pixelsPerSec - sx);

              if (mk.isBarStart) {
                rCtx.fillStyle = 'rgba(255,255,255,0.35)';
                rCtx.fillRect(x, rH - 10, 1, 10);
                if (x - lastLabelX >= 28) {
                  rCtx.fillStyle = '#cbd5e1';
                  rCtx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
                  rCtx.textBaseline = 'top';
                  rCtx.fillText(String(mk.bar), x + 4, 4);
                  lastLabelX = x;
                }
              } else if (pixelsPerSec >= 90) {
                rCtx.fillStyle = 'rgba(255,255,255,0.14)';
                rCtx.fillRect(x, rH - 5, 1, 5);
              }
            }

            // Playhead cap triangle on ruler
            if (playheadX >= -10 && playheadX <= rW + 10) {
              rCtx.fillStyle = '#22c55e';
              rCtx.beginPath();
              rCtx.moveTo(playheadX - 6, 0);
              rCtx.lineTo(playheadX + 6, 0);
              rCtx.lineTo(playheadX + 6, 10);
              rCtx.lineTo(playheadX, rH - 1);
              rCtx.lineTo(playheadX - 6, 10);
              rCtx.closePath();
              rCtx.fill();
            }
          }

          // --- Left Vertical Piano Keys Canvas ---
          const leftRes = resizeCanvasToDisplay(leftKeysCanvasRef.current);
          if (leftRes && leftRes.ctx) {
            const { ctx: lCtx, width: lW, height: lH } = leftRes;
            lCtx.fillStyle = '#181a20';
            lCtx.fillRect(0, 0, lW, lH);

            for (let m = noteRange.maxMidi; m >= noteRange.minMidi; m--) {
              const idx = noteRange.maxMidi - m;
              const y = idx * rowHeight - sy;
              if (y + rowHeight < 0 || y > gridH) continue;

              const black = isBlackKey(m);
              const activeCol = activeKeyColors.get(m);

              if (activeCol) {
                lCtx.fillStyle = activeCol;
                lCtx.fillRect(0, y, lW - 1, rowHeight - 0.5);
              } else if (black) {
                lCtx.fillStyle = '#111318';
                lCtx.fillRect(0, y, lW * 0.64, rowHeight - 0.5);
                lCtx.fillStyle = '#d1d5db';
                lCtx.fillRect(lW * 0.64, y, lW * 0.36 - 1, rowHeight - 0.5);
              } else {
                lCtx.fillStyle = '#f1f5f9';
                lCtx.fillRect(0, y, lW - 1, rowHeight - 0.5);
              }

              // Key border
              lCtx.fillStyle = '#334155';
              lCtx.fillRect(0, y + rowHeight - 1, lW, 1);

              // Label every C note
              const isC = ((m % 12) + 12) % 12 === 0;
              if (isC && rowHeight >= 9) {
                lCtx.fillStyle = activeCol ? '#ffffff' : '#475569';
                lCtx.font = `800 ${Math.min(10, rowHeight - 1)}px ui-monospace, monospace`;
                lCtx.textAlign = 'right';
                lCtx.textBaseline = 'middle';
                lCtx.fillText(midiNumberToName(m), lW - 4, y + rowHeight / 2 + 0.5);
                lCtx.textAlign = 'left';
              }
            }

            // Bottom corner matching pedal strip
            lCtx.fillStyle = '#0e1015';
            lCtx.fillRect(0, gridH, lW, pedalStripH);
          }
        } else {
          // --- WATERFALL (FALLING NOTES) MODE ---
          ctx.fillStyle = '#11141b';
          ctx.fillRect(0, 0, width, height);

          // Draw vertical octave / key background lanes matching bottom keyboard 1:1
          for (let m = noteRange.minMidi; m <= noteRange.maxMidi; m++) {
            const rect = keyboardLayout.rects[m];
            if (!rect || rect.isBlack) continue;
            const x = rect.x * width;
            const w = rect.w * width;
            const isC = ((m % 12) + 12) % 12 === 0;
            ctx.fillStyle = isC ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.01)';
            ctx.fillRect(x, 0, w, height);
            ctx.fillStyle = isC ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.04)';
            ctx.fillRect(x, 0, 1, height);
          }

          const lookAhead = waterfallWindowSec;
          const winEnd = curTime + lookAhead;

          // Horizontal bar & beat markers descending smoothly
          for (const mk of midiData.barMarkers) {
            if (mk.timeSec < curTime) continue;
            if (mk.timeSec > winEnd) break;
            const y = height - ((mk.timeSec - curTime) / lookAhead) * height;
            ctx.strokeStyle = mk.isBarStart
              ? 'rgba(255,255,255,0.2)'
              : 'rgba(255,255,255,0.05)';
            ctx.lineWidth = mk.isBarStart ? 1.2 : 1;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
            ctx.stroke();

            if (mk.isBarStart) {
              ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
              ctx.font = '700 10px ui-monospace, monospace';
              ctx.fillText(`Bar ${mk.bar}`, 8, Math.max(12, y - 4));
            }
          }

          // Draw falling note bars (white keys first, black keys on top for crisp overlap)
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
              const clampedTop = Math.max(-4, yTop);
              const barH = Math.max(4, clampedBottom - clampedTop);

              const baseColor = trackColorMap.get(n.track) || '#22c55e';
              const isNow = n.startSec <= curTime && n.endSec >= curTime;

              ctx.save();
              ctx.fillStyle = baseColor;
              ctx.globalAlpha = isNow ? 1 : 0.65 + (n.velocity / 127) * 0.35;
              if (isNow) {
                ctx.shadowColor = baseColor;
                ctx.shadowBlur = 14;
              }
              drawRoundedRect(ctx, x, clampedTop, w, barH, Math.min(5, w * 0.35));
              ctx.fill();

              // Crisp sheen
              ctx.fillStyle = isNow ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.22)';
              ctx.fillRect(x + 1, clampedTop + 1, Math.max(0, w - 2), Math.min(3, barH * 0.3));
              ctx.restore();
            }
          }

          // Bottom Strike Line glow
          ctx.fillStyle = pedalDownNow ? '#f59e0b' : '#22c55e';
          ctx.fillRect(0, height - 2, width, 2);
        }
      }

      // --- Bottom Interactive Grand Piano Keyboard Canvas ---
      const botRes = resizeCanvasToDisplay(bottomKeysCanvasRef.current);
      if (botRes && botRes.ctx) {
        const { ctx: bCtx, width: bW, height: bH } = botRes;
        bCtx.fillStyle = '#0f1116';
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
            grad.addColorStop(1, '#ffffff');
            bCtx.fillStyle = grad;
          } else {
            const grad = bCtx.createLinearGradient(0, 0, 0, bH);
            grad.addColorStop(0, '#e2e8f0');
            grad.addColorStop(0.14, '#ffffff');
            grad.addColorStop(1, '#cbd5e1');
            bCtx.fillStyle = grad;
          }

          drawRoundedRect(bCtx, x + 0.5, 1, Math.max(2, w - 1), bH - 2, 3);
          bCtx.fill();

          if (activeCol) {
            bCtx.fillStyle = activeCol;
            bCtx.globalAlpha = 0.72;
            bCtx.fillRect(x + 1, bH - 12, Math.max(1, w - 2), 9);
            bCtx.globalAlpha = 1;
          }

          bCtx.strokeStyle = '#334155';
          bCtx.lineWidth = 0.8;
          bCtx.stroke();

          // Octave label on C keys
          if (((m % 12) + 12) % 12 === 0 && w >= 10) {
            bCtx.fillStyle = activeCol ? '#0f172a' : '#64748b';
            bCtx.font = `700 ${Math.min(10, Math.floor(w * 0.58))}px ui-monospace, monospace`;
            bCtx.textAlign = 'center';
            bCtx.textBaseline = 'bottom';
            bCtx.fillText(midiNumberToName(m), x + w / 2, bH - 4);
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
            grad.addColorStop(0, '#090b0f');
            grad.addColorStop(0.85, '#1e222b');
            grad.addColorStop(1, '#333947');
            bCtx.fillStyle = grad;
          }

          drawRoundedRect(bCtx, x, 0, Math.max(2, w), blackH, 2.5);
          bCtx.fill();

          if (!activeCol) {
            // Subtle key lip highlight
            bCtx.fillStyle = 'rgba(255,255,255,0.14)';
            bCtx.fillRect(x + 1, blackH - 4, Math.max(0, w - 2), 2);
          }

          bCtx.strokeStyle = '#020617';
          bCtx.lineWidth = 0.8;
          bCtx.stroke();
        }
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
    viewMode,
    pixelsPerSec,
    rowHeight,
    waterfallWindowSec,
    autoFollow,
    trackColorMap,
    getExactCurrentSongTime,
  ]);

  // =========================================================================
  // INTERACTIVE CANVAS HANDLERS (Seek, Scroll, Zoom, Play Keys Live)
  // =========================================================================
  const handleRulerPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!midiData || viewMode !== 'roll') return;
    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);
    const updateFromClientX = (clientX: number) => {
      const rect = canvas.getBoundingClientRect();
      const localX = clientX - rect.left;
      const targetSec = (localX + viewScrollXRef.current) / pixelsPerSec;
      seekToTime(targetSec);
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

  // Attach non-passive wheel handler so Piano Roll horizontal scroll & Ctrl+Wheel zoom work without page scroll
  const pixelsPerSecRef = useRef(pixelsPerSec);
  useEffect(() => {
    pixelsPerSecRef.current = pixelsPerSec;
  }, [pixelsPerSec]);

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
        setPixelsPerSec(nextPps);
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
  }, [midiData, viewMode]);

  const handleMainCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!midiData) return;
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();

    if (viewMode === 'roll') {
      const startX = e.clientX;
      const startY = e.clientY;
      const initScrollX = viewScrollXRef.current;
      const initScrollY = viewScrollYRef.current;
      let moved = false;

      // Update hovered key
      const localY = e.clientY - rect.top + viewScrollYRef.current;
      const m = noteRange.maxMidi - Math.floor(localY / rowHeight);
      if (m >= noteRange.minMidi && m <= noteRange.maxMidi) {
        setHoveredKeyLabel(midiNumberToName(m));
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
          const clickSec = (ev.clientX - rect.left + viewScrollXRef.current) / pixelsPerSec;
          seekToTime(clickSec);
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    }
  };

  const triggerManualNote = useCallback(
    async (midi: number | null) => {
      const prev = pointerPressedMidiRef.current;
      if (prev === midi) return;

      if (prev !== null) {
        manualActiveKeysRef.current.delete(prev);
        engineRef.current?.noteOff(prev, 15);
      }

      pointerPressedMidiRef.current = midi;

      if (midi !== null) {
        setHoveredKeyLabel(midiNumberToName(midi));
        await ensureAudioInitialized();
        manualActiveKeysRef.current.add(midi);
        engineRef.current?.noteOn(midi, 96, 15);
      }
    },
    [ensureAudioInitialized]
  );

  const handleLeftKeysPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);

    const pickKey = (clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const y = clientY - rect.top + viewScrollYRef.current;
      const m = noteRange.maxMidi - Math.floor(y / rowHeight);
      if (m >= noteRange.minMidi && m <= noteRange.maxMidi) {
        triggerManualNote(m);
      } else {
        triggerManualNote(null);
      }
    };

    pickKey(e.clientY);

    const onMove = (ev: PointerEvent) => pickKey(ev.clientY);
    const onUp = () => {
      triggerManualNote(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleBottomKeyboardPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);
    const layout = buildKeyboardLayout(noteRange.minMidi, noteRange.maxMidi);

    const pickKey = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const nx = (clientX - rect.left) / rect.width;
      const ny = (clientY - rect.top) / rect.height;

      // Check black keys first if within upper 62% of keyboard
      if (ny <= 0.62) {
        for (let m = noteRange.minMidi; m <= noteRange.maxMidi; m++) {
          const r = layout.rects[m];
          if (r && r.isBlack && nx >= r.x && nx <= r.x + r.w) {
            triggerManualNote(m);
            return;
          }
        }
      }
      for (let m = noteRange.minMidi; m <= noteRange.maxMidi; m++) {
        const r = layout.rects[m];
        if (r && !r.isBlack && nx >= r.x && nx <= r.x + r.w) {
          triggerManualNote(m);
          return;
        }
      }
      triggerManualNote(null);
    };

    pickKey(e.clientX, e.clientY);

    const onMove = (ev: PointerEvent) => pickKey(ev.clientX, ev.clientY);
    const onUp = () => {
      triggerManualNote(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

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

  // Drag & Drop handlers on outer wrapper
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
      {/* Hidden shared file input */}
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

      {/* Native <audio> element playing offline-rendered stereo Steinway WAV for true iOS/OS background playback */}
      <audio
        ref={bgAudioRef}
        playsInline
        preload="auto"
        className="hidden"
        onTimeUpdate={(e) => {
          if (!usingNativeAudioRef.current || !isPlayingRef.current) return;
          const t = e.currentTarget.currentTime;
          playTimeRef.current = Math.min(midiData?.durationSec || t, t);
          const now = performance.now();
          if (now - lastMediaPosSyncRef.current >= 950) {
            lastMediaPosSyncRef.current = now;
            syncMediaPositionState(t);
          }
        }}
        onEnded={() => {
          if (!usingNativeAudioRef.current) return;
          if (!loopRef.current) {
            playTimeRef.current = 0;
            stopScheduler();
            setUiTimeSec(0);
            if (timelineInputRef.current) timelineInputRef.current.value = '0';
            syncMediaPositionState(0);
          }
        }}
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
        /* CLEAN EMPTY STAGE */
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <Piano className="w-5 h-5" />
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight truncate">
                MIDI ピアノ
              </h2>
            </div>

            {isPreloadingCache || isAudioLoading ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 font-bold tabular-nums shrink-0">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>保存中 {sampleLoadPercent}%</span>
              </span>
            ) : cacheStats && cacheStats.count >= 25 ? (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-bold tabular-nums shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">音源保存済 ({formatCacheSize(cacheStats.totalBytes)})</span>
                <span className="sm:hidden">保存済</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={handlePreloadCache}
                className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
              >
                <HardDrive className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>音源保存</span>
              </button>
            )}
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer group flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-8 sm:p-14 transition-all ${
              isDragOver
                ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/30 scale-[0.99]'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 hover:border-emerald-400 dark:hover:border-emerald-600'
            }`}
          >
            <div className="w-14 h-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 shadow-sm flex items-center justify-center text-slate-400 group-hover:text-emerald-600 transition-colors mb-4">
              <FileUp className="w-7 h-7 stroke-[1.6]" />
            </div>
            <p className="text-sm sm:text-base font-extrabold text-slate-800 dark:text-slate-100 text-center">
              MIDIファイル (.mid) を選択・ドロップ
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex items-stretch rounded-xl overflow-hidden border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => handleLoadDemo('ballad')}
                className="flex-1 min-h-[46px] px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer text-left"
              >
                <Music className="w-4 h-4 text-sky-500 shrink-0" />
                <span className="truncate">Midnight Tokyo Drive (J-Pop Jazz)</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadDemo('ballad')}
                aria-label="Midnight Tokyo Drive をダウンロード"
                title=".mid 保存"
                className="min-w-[44px] flex items-center justify-center border-l border-slate-200 dark:border-slate-700 hover:bg-sky-50 dark:hover:bg-sky-950/60 text-sky-600 dark:text-sky-400 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-stretch rounded-xl overflow-hidden border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => handleLoadDemo('prelude')}
                className="flex-1 min-h-[46px] px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer text-left"
              >
                <Music className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="truncate">Nocturne in D Minor</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadDemo('prelude')}
                aria-label="Nocturne in D Minor をダウンロード"
                title=".mid 保存"
                className="min-w-[44px] flex items-center justify-center border-l border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* STREAMLINED STUDIO WORKSPACE */
        <div
          className={`bg-[#1a1c22] text-slate-100 rounded-2xl sm:rounded-3xl border shadow-2xl overflow-hidden transition-colors ${
            isDragOver ? 'border-emerald-400 ring-2 ring-emerald-500/40' : 'border-slate-700/80 dark:border-slate-800'
          }`}
        >
          {/* 1. SINGLE UNIFIED TRANSPORT BAR */}
          <div className="bg-gradient-to-b from-[#343841] to-[#262930] border-b border-black/70 px-2.5 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
            {/* Transport Buttons */}
            <div className="flex items-center gap-0.5 bg-[#1b1d22] p-0.5 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => seekToTime(0)}
                title="先頭へ"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => (isPlaying ? pausePlayback() : startPlayback())}
                title={isPlaying ? '一時停止 (Space)' : '再生 (Space)'}
                disabled={isAudioLoading}
                className={`min-w-[44px] h-9 px-3 rounded-lg flex items-center justify-center gap-1.5 font-bold text-xs transition-all cursor-pointer tabular-nums ${
                  isAudioLoading
                    ? 'bg-amber-600/80 text-white cursor-wait'
                    : isPlaying
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                {isAudioLoading && <span>{sampleLoadPercent}%</span>}
              </button>
              <button
                type="button"
                onClick={stopPlayback}
                title="停止"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-red-400 hover:bg-white/10 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
              <button
                type="button"
                onClick={() => setIsLoop((l) => !l)}
                title="ループ"
                className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer ${
                  isLoop ? 'bg-sky-500/25 text-sky-300' : 'text-slate-400 hover:text-white hover:bg-white/10'
                }`}
              >
                <Repeat className="w-4 h-4" />
              </button>
            </div>

            {/* Compact LCD Readout */}
            <div className="bg-[#0b1016] border border-black/80 rounded-xl px-3 py-1 flex items-center gap-2.5 sm:gap-3.5 font-mono tabular-nums text-xs">
              <span ref={lcdBarRef} className="hidden sm:inline font-bold text-emerald-400">
                001 . 1
              </span>
              <span ref={lcdTimeRef} className="font-bold text-sky-300">
                {formatTimeMMSS(uiTimeSec)} / {formatTimeMMSS(midiData.durationSec)}
              </span>
              <span className="hidden md:inline text-slate-400">
                <span ref={lcdBpmRef}>{midiData.initialBpm.toFixed(0)} BPM</span> · {midiData.initialTimeSig}
              </span>
              <span
                ref={lcdPedalRef}
                data-active="false"
                title="サステインペダル"
                className="w-2 h-2 rounded-full bg-slate-700 data-[active=true]:bg-amber-400 data-[active=true]:shadow-[0_0_6px_rgba(251,191,36,0.9)] transition-colors shrink-0"
              />
            </div>

            {/* Right Actions: View Switch + Fullscreen + Settings Toggle */}
            <div className="flex items-center gap-1.5 ml-auto sm:ml-0">
              <div className="flex items-center bg-[#181a20] p-0.5 rounded-lg border border-white/10 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setViewMode('roll')}
                  className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors ${
                    viewMode === 'roll' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  ロール
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('waterfall')}
                  className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors ${
                    viewMode === 'waterfall' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  フォール
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsZenMode(true)}
                title="全画面・楽譜"
                className="h-9 px-2.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 font-bold text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">全画面</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSettings((v) => !v)}
                aria-label="設定"
                className={`h-9 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  showSettings
                    ? 'bg-slate-100 text-slate-900 border-slate-100'
                    : 'bg-[#1b1d22] text-slate-300 border-white/10 hover:text-white hover:bg-white/10'
                }`}
              >
                {showSettings ? <X className="w-3.5 h-3.5" /> : <Settings2 className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">設定</span>
              </button>
            </div>
          </div>

          {/* COLLAPSIBLE SETTINGS DRAWER (Default Closed) */}
          {showSettings && (
            <div className="bg-[#23262e] border-b border-black/60 px-3 sm:px-4 py-3 space-y-3 text-xs">
              {/* Row 1: Voicing / Speed / Reverb / Volume */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1.5 bg-[#181a20] px-2.5 py-1.5 rounded-lg border border-white/10">
                  <Sliders className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <select
                    value={voicing}
                    onChange={(e) => setVoicing(e.target.value as PianoVoicing)}
                    aria-label="音色"
                    className="bg-transparent text-slate-200 font-bold outline-none cursor-pointer text-xs"
                  >
                    <option value="concert" className="bg-slate-900">Steinway Concert</option>
                    <option value="warm" className="bg-slate-900">Warm Felt</option>
                    <option value="studio" className="bg-slate-900">Bright CFX</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5 bg-[#181a20] px-2.5 py-1.5 rounded-lg border border-white/10 tabular-nums">
                  <span className="text-slate-400">速度</span>
                  <select
                    value={playbackSpeed}
                    onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                    aria-label="再生速度"
                    className="bg-transparent text-slate-200 font-bold outline-none cursor-pointer text-xs"
                  >
                    <option value="0.5" className="bg-slate-900">0.5x</option>
                    <option value="0.75" className="bg-slate-900">0.75x</option>
                    <option value="1" className="bg-slate-900">1.0x</option>
                    <option value="1.25" className="bg-slate-900">1.25x</option>
                    <option value="1.5" className="bg-slate-900">1.5x</option>
                  </select>
                </div>

                <label className="flex items-center gap-1.5 bg-[#181a20] px-2.5 py-1.5 rounded-lg border border-white/10 text-slate-400">
                  <span>響き</span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={reverb}
                    onChange={(e) => setReverb(parseFloat(e.target.value))}
                    className="w-16 accent-sky-400 cursor-pointer"
                  />
                </label>

                <div className="flex items-center gap-1.5 bg-[#181a20] px-2.5 py-1.5 rounded-lg border border-white/10">
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    className="text-slate-300 hover:text-white cursor-pointer"
                    title={isMuted ? 'ミュート解除' : 'ミュート'}
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-4 h-4 text-red-400" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-emerald-400" />
                    )}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.02"
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      setIsMuted(false);
                      setVolume(parseFloat(e.target.value));
                    }}
                    className="w-20 accent-emerald-500 cursor-pointer"
                  />
                </div>
              </div>

              {/* Row 2: View & Track Filters */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/5">
                {midiData.tracks.length > 1 &&
                  midiData.tracks.map((tr) => {
                    const isHidden = hiddenTracks.has(tr.index);
                    if (excludeDrums && tr.isDrumOnly) return null;
                    return (
                      <button
                        key={tr.index}
                        type="button"
                        onClick={() => toggleTrackVisibility(tr.index)}
                        className={`px-2 py-1 rounded-md border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer max-w-[140px] ${
                          isHidden
                            ? 'bg-transparent border-white/10 text-slate-500 opacity-60'
                            : 'bg-[#181a20] border-white/15 text-slate-200'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: isHidden ? '#475569' : tr.color }}
                        />
                        <span className="truncate">{tr.name}</span>
                        {isHidden ? <EyeOff className="w-3 h-3 shrink-0" /> : <Eye className="w-3 h-3 shrink-0 opacity-60" />}
                      </button>
                    );
                  })}

                {hasDrumNotes && (
                  <button
                    type="button"
                    onClick={() => setExcludeDrums((v) => !v)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer ${
                      excludeDrums
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-[#181a20] border-white/10 text-slate-400'
                    }`}
                  >
                    ドラム除外: {excludeDrums ? 'ON' : 'OFF'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setRangeMode((r) => (r === 'auto' ? 'full88' : 'auto'))}
                  className="px-2.5 py-1 rounded-md bg-[#181a20] border border-white/10 text-slate-300 font-bold text-[11px] cursor-pointer"
                >
                  {rangeMode === 'auto' ? '自動音域' : '88鍵'}
                </button>

                {viewMode === 'roll' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setAutoFollow((f) => !f)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer ${
                        autoFollow
                          ? 'bg-sky-500/20 border-sky-400/40 text-sky-300'
                          : 'bg-[#181a20] border-white/10 text-slate-400'
                      }`}
                    >
                      追従: {autoFollow ? 'ON' : 'OFF'}
                    </button>
                    <div className="flex items-center bg-[#181a20] rounded-md border border-white/10 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setPixelsPerSec((p) => Math.max(25, Math.round(p * 0.8)))}
                        className="p-1.5 text-slate-300 hover:bg-white/10 cursor-pointer"
                        title="縮小"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleFitZoom}
                        className="px-2 py-1 text-[10px] font-mono text-slate-400 hover:text-white cursor-pointer"
                      >
                        FIT
                      </button>
                      <button
                        type="button"
                        onClick={() => setPixelsPerSec((p) => Math.min(480, Math.round(p * 1.25)))}
                        className="p-1.5 text-slate-300 hover:bg-white/10 cursor-pointer"
                        title="拡大"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center gap-1.5 bg-[#181a20] px-2.5 py-1 rounded-md border border-white/10 text-[11px]">
                    <span className="text-slate-400">表示</span>
                    <button
                      type="button"
                      onClick={() => setWaterfallWindowSec((w) => Math.max(1.2, +(w - 0.4).toFixed(1)))}
                      className="px-1 text-slate-200 font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <span className="font-mono tabular-nums text-slate-200">{waterfallWindowSec.toFixed(1)}s</span>
                    <button
                      type="button"
                      onClick={() => setWaterfallWindowSec((w) => Math.min(6.0, +(w + 0.4).toFixed(1)))}
                      className="px-1 text-slate-200 font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>

              {/* Row 3: File & Cache Actions (single place, zero duplicates) */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileUp className="w-3.5 h-3.5" />
                    <span>別のMIDI</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleLoadDemo(midiData.fileName.includes('Nocturne') ? 'ballad' : 'prelude')
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#181a20] hover:bg-slate-800 border border-white/10 text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{midiData.fileName.includes('Nocturne') ? 'Jazzデモ' : 'Nocturneデモ'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCurrent}
                    className="px-2.5 py-1.5 rounded-lg bg-[#181a20] hover:bg-slate-800 border border-white/10 text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>.mid保存</span>
                  </button>
                </div>

                {isPreloadingCache || isAudioLoading ? (
                  <span className="inline-flex items-center gap-1 text-amber-400 font-bold tabular-nums">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>音源保存中 {sampleLoadPercent}%</span>
                  </span>
                ) : cacheStats && cacheStats.count >= 25 ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-bold tabular-nums">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>音源保存済 ({formatCacheSize(cacheStats.totalBytes)})</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handlePreloadCache}
                    className="px-2.5 py-1.5 rounded-lg bg-[#181a20] border border-white/10 text-slate-200 hover:text-emerald-300 font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>オフライン音源保存</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 2. FULL-SONG TIMELINE SCRUBBER */}
          <div className="bg-[#181b21] px-3 sm:px-4 py-1.5 border-b border-black/60 flex items-center gap-2.5">
            <span className="text-[11px] font-bold text-slate-300 truncate max-w-[140px] sm:max-w-[220px] shrink-0">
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
              onChange={(e) => seekToTime(parseFloat(e.target.value))}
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
