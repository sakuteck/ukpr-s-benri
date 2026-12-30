import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  ParsedPianoMidi,
  MidiNote,
  midiNumberToName,
} from '../../../utils/midiPianoParser';
import {
  ConcertGrandPianoEngine,
  PianoVoicing,
  getPianoCacheStats,
  PianoCacheStats,
  renderMidiToWavBlobUrl,
} from '../../../utils/pianoAudioEngine';
import {
  startBackgroundInterval,
  BackgroundTimerHandle,
  getSilentWavDataUrl,
  setAudioSessionPlayback,
} from '../../../utils/backgroundTimer';
import { SchedulerEvent } from '../../../utils/midi/pianoRollCanvas';
import { useMidiMediaSession } from './useMidiMediaSession';

interface UsePianoPlayerEngineOptions {
  midiData: ParsedPianoMidi | null;
  filteredNotes: MidiNote[];
  pedalSegments: { startSec: number; endSec: number }[];
  schedulerEvents: SchedulerEvent[];
  excludeDrums: boolean;
  hiddenTracks: Set<number>;
  voicing: PianoVoicing;
  volume: number;
  isMuted: boolean;
  reverb: number;
  playbackSpeed: number;
  isLoop: boolean;
  timelineInputRef: React.RefObject<HTMLInputElement | null>;
  viewScrollXRef: React.MutableRefObject<number>;
  userScrolledManuallyRef: React.MutableRefObject<boolean>;
  onKeyLabelChange: (label: string) => void;
}

function setAudioPreservesPitch(el: HTMLAudioElement): void {
  const extended = el as HTMLAudioElement & {
    preservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
    mozPreservesPitch?: boolean;
  };
  try {
    if ('preservesPitch' in extended) extended.preservesPitch = true;
    if ('webkitPreservesPitch' in extended) extended.webkitPreservesPitch = true;
    if ('mozPreservesPitch' in extended) extended.mozPreservesPitch = true;
  } catch {
    // ignore
  }
}

function seekNativeElementSafely(el: HTMLAudioElement, targetSec: number): void {
  const safeTarget = Math.max(0, targetSec);
  const applySeek = () => {
    try {
      const maxDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : safeTarget;
      el.currentTime = Math.min(safeTarget, maxDur);
    } catch {
      // ignore invalid seek state
    }
  };
  if (el.readyState >= 1) {
    applySeek();
  } else {
    el.addEventListener('loadedmetadata', applySeek, { once: true });
  }
}

export const usePianoPlayerEngine = ({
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
  onKeyLabelChange,
}: UsePianoPlayerEngineOptions) => {
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [samplesReadyFlag, setSamplesReadyFlag] = useState(false);
  const [sampleLoadPercent, setSampleLoadPercent] = useState<number>(100);
  const [cacheStats, setCacheStats] = useState<PianoCacheStats | null>(null);
  const [isPreloadingCache, setIsPreloadingCache] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isPreparingBgAudio, setIsPreparingBgAudio] = useState(false);
  const [bgAudioReady, setBgAudioReady] = useState(false);
  const [uiTimeSec, setUiTimeSec] = useState(0);

  const manualActiveKeysRef = useRef<Set<number>>(new Set());
  const pointerPressedMidiRef = useRef<number | null>(null);

  const engineRef = useRef<ConcertGrandPianoEngine | null>(null);
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  const bgWavUrlRef = useRef<string | null>(null);
  const bgBounceKeyRef = useRef<string>('');
  const latestBounceKeyRef = useRef<string>('');
  const bgBouncePromiseRef = useRef<Promise<string | null> | null>(null);
  const usingNativeAudioRef = useRef(false);
  const internalAudioActionRef = useRef(false);
  const internalAudioTimerRef = useRef<number | null>(null);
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
  const eventCursorRef = useRef(0);
  const syncMediaPositionRef = useRef<(overridePosSec?: number) => void>(() => {});

  const markInternalAudioAction = useCallback(() => {
    internalAudioActionRef.current = true;
    if (internalAudioTimerRef.current !== null) {
      window.clearTimeout(internalAudioTimerRef.current);
    }
    internalAudioTimerRef.current = window.setTimeout(() => {
      internalAudioActionRef.current = false;
      internalAudioTimerRef.current = null;
    }, 260);
  }, []);

  const bounceKey = useMemo(() => {
    if (!midiData || filteredNotes.length === 0) return '';
    return `${midiData.fileName}|${filteredNotes.length}|${voicing}|${reverb.toFixed(2)}`;
  }, [midiData, filteredNotes.length, voicing, reverb]);

  latestBounceKeyRef.current = bounceKey;

  const syncMediaPositionState = useCallback((overridePosSec?: number) => {
    syncMediaPositionRef.current(overridePosSec);
  }, []);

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

  useEffect(() => {
    speedRef.current = playbackSpeed;
    if (bgAudioRef.current) {
      try {
        setAudioPreservesPitch(bgAudioRef.current);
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
    if (bgAudioRef.current && (usingNativeAudioRef.current || !isPlayingRef.current)) {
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

  useEffect(() => {
    const el = bgAudioRef.current;
    if (!el) return;
    el.setAttribute('playsinline', 'true');
    el.setAttribute('webkit-playsinline', 'true');
    el.setAttribute('x-webkit-airplay', 'allow');
    setAudioPreservesPitch(el);
  }, []);

  const ensureAudioInitialized = useCallback(
    async (notesSubset?: MidiNote[]) => {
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
        if (engineRef.current.isLoaded()) {
          setSamplesReadyFlag(true);
        }
        getPianoCacheStats().then(setCacheStats).catch(() => {});
      } finally {
        setIsAudioLoading(false);
      }
    },
    [isMuted, volume, reverb, voicing]
  );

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
      markInternalAudioAction();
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
  }, [stopSchedulerOnly, markInternalAudioAction]);

  const configureNativeAudioElement = useCallback((el: HTMLAudioElement, src: string, seekSec: number) => {
    if (el.src !== src) {
      el.src = src;
    }
    el.loop = loopRef.current;
    setAudioPreservesPitch(el);
    el.playbackRate = speedRef.current;
    el.volume = mutedRef.current ? 0 : Math.max(0, Math.min(1, volumeRef.current));
    el.muted = mutedRef.current;
    seekNativeElementSafely(el, seekSec);
  }, []);

  const restoreSilentKeepalive = useCallback((el: HTMLAudioElement) => {
    try {
      markInternalAudioAction();
      el.src = getSilentWavDataUrl();
      el.loop = true;
      el.playbackRate = 1.0;
      el.volume = 1.0;
      el.muted = false;
      el.play().catch(() => {});
    } catch {
      // ignore
    }
  }, [markInternalAudioAction]);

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

          const el = bgAudioRef.current;
          if (!el) return url;

          // If idle, pre-load WAV into <audio> so next tap starts synchronously without metadata delay
          if (!isPlayingRef.current) {
            configureNativeAudioElement(el, url, playTimeRef.current);
            el.load();
            return url;
          }

          // If Web Audio is actively playing, attempt atomic handoff to native <audio>
          if (isPlayingRef.current && !usingNativeAudioRef.current) {
            const handoffSec = Math.max(0, Math.min(midiData.durationSec, getExactCurrentSongTime()));
            markInternalAudioAction();
            configureNativeAudioElement(el, url, handoffSec);

            const trySwap = () => {
              if (!isPlayingRef.current || latestBounceKeyRef.current !== key) return;
              const liveSec = Math.max(0, Math.min(midiData.durationSec, getExactCurrentSongTime()));
              markInternalAudioAction();
              seekNativeElementSafely(el, liveSec);
              el.play()
                .then(() => {
                  if (isPlayingRef.current && latestBounceKeyRef.current === key && !el.paused) {
                    usingNativeAudioRef.current = true;
                    stopSchedulerOnly();
                    syncMediaPositionState(el.currentTime);
                  } else if (!isPlayingRef.current) {
                    markInternalAudioAction();
                    el.pause();
                  }
                })
                .catch(() => {
                  // Restore silent WAV keepalive immediately so iOS Web Audio keeps running in background
                  if (isPlayingRef.current && !usingNativeAudioRef.current) {
                    restoreSilentKeepalive(el);
                  }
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
    [
      midiData,
      filteredNotes,
      pedalSegments,
      voicing,
      reverb,
      getExactCurrentSongTime,
      stopSchedulerOnly,
      syncMediaPositionState,
      configureNativeAudioElement,
      markInternalAudioAction,
      restoreSilentKeepalive,
    ]
  );

  // Automatically pre-render native WAV audio in background once song & samples are loaded
  useEffect(() => {
    if (!bounceKey || !samplesReadyFlag) return;
    if (bgWavUrlRef.current && bgBounceKeyRef.current === bounceKey) return;

    const timer = window.setTimeout(() => {
      if (latestBounceKeyRef.current === bounceKey) {
        startBgBounce(bounceKey);
      }
    }, 320);

    return () => window.clearTimeout(timer);
  }, [bounceKey, samplesReadyFlag, startBgBounce]);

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
          markInternalAudioAction();
          el.pause();
        }
        if (isPlayingRef.current) {
          startPlaybackRef.current?.();
        }
      }
    }
  }, [bounceKey, getExactCurrentSongTime, markInternalAudioAction]);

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

      if (bgAudioRef.current && (usingNativeAudioRef.current || bgBounceKeyRef.current === bounceKey)) {
        seekNativeElementSafely(bgAudioRef.current, clamped);
      }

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

      userScrolledManuallyRef.current = false;
      syncMediaPositionState(clamped);
    },
    [midiData, bounceKey, schedulerEvents, restorePedalsAtTime, syncMediaPositionState, timelineInputRef, userScrolledManuallyRef]
  );

  const startLiveSchedulerLoop = useCallback(
    (startFrom: number) => {
      if (!engineRef.current || !midiData) return;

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

      if (bounceKey) {
        startBgBounce(bounceKey);
      }

      if (schedulerIntervalRef.current !== null) {
        schedulerIntervalRef.current.stop();
      }

      const LOOKAHEAD_SEC = 0.16;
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
            // Avoid loud burst of queued notes if background tab/CPU briefly stalled
            if (targetAudioTime >= ctxNow - 0.07) {
              engineRef.current.noteOn(ev.midi, ev.velocity, ev.channel, targetAudioTime);
            }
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
    },
    [
      midiData,
      schedulerEvents,
      bounceKey,
      restorePedalsAtTime,
      startBgBounce,
      stopScheduler,
      syncMediaPositionState,
      timelineInputRef,
      userScrolledManuallyRef,
    ]
  );

  const startPlayback = useCallback(async () => {
    if (!midiData) return;
    setAudioSessionPlayback();
    engineRef.current?.resumeIfSuspended().catch(() => {});

    let startFrom = playTimeRef.current;
    if (startFrom >= midiData.durationSec - 0.05) {
      startFrom = 0;
      playTimeRef.current = 0;
    }

    const el = bgAudioRef.current;
    const hasReadyWav = Boolean(bgWavUrlRef.current && bgBounceKeyRef.current === bounceKey);

    if (el && hasReadyWav && bgWavUrlRef.current) {
      stopSchedulerOnly();
      markInternalAudioAction();
      configureNativeAudioElement(el, bgWavUrlRef.current, startFrom);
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
        // Fall through to silent keepalive + live Web Audio if native play fails
      }
    }

    if (el) {
      restoreSilentKeepalive(el);
    }

    await ensureAudioInitialized(filteredNotes);
    if (!engineRef.current) return;
    await engineRef.current.resumeIfSuspended();

    if (el && bgWavUrlRef.current && bgBounceKeyRef.current === bounceKey) {
      markInternalAudioAction();
      configureNativeAudioElement(el, bgWavUrlRef.current, startFrom);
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
        restoreSilentKeepalive(el);
      }
    }

    startLiveSchedulerLoop(startFrom);
  }, [
    midiData,
    filteredNotes,
    bounceKey,
    ensureAudioInitialized,
    stopSchedulerOnly,
    syncMediaPositionState,
    userScrolledManuallyRef,
    configureNativeAudioElement,
    markInternalAudioAction,
    restoreSilentKeepalive,
    startLiveSchedulerLoop,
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
      markInternalAudioAction();
      try {
        el.pause();
        if (el.readyState >= 1) el.currentTime = 0;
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
  }, [stopScheduler, syncMediaPositionState, timelineInputRef, userScrolledManuallyRef, markInternalAudioAction]);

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
        onKeyLabelChange(midiNumberToName(midi));
        await ensureAudioInitialized();
        manualActiveKeysRef.current.add(midi);
        engineRef.current?.noteOn(midi, 96, 15);
      }
    },
    [ensureAudioInitialized, onKeyLabelChange]
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlayingRef.current) pausePlayback();
    else startPlayback();
  }, [pausePlayback, startPlayback]);

  const resetPlaybackCursor = useCallback(() => {
    playTimeRef.current = 0;
    setUiTimeSec(0);
    viewScrollXRef.current = 0;
    userScrolledManuallyRef.current = false;
  }, [viewScrollXRef, userScrolledManuallyRef]);

  const { syncMediaPositionState: syncedMediaPosFn } = useMidiMediaSession({
    midiData,
    isPlayingRef,
    playTimeRef,
    speedRef,
    usingNativeAudioRef,
    bgAudioRef,
    engineRef,
    getExactCurrentSongTime,
    startPlayback,
    pausePlayback,
    stopPlayback,
    stepBar,
    seekToTime,
  });

  syncMediaPositionRef.current = syncedMediaPosFn;

  useEffect(() => {
    return () => {
      if (internalAudioTimerRef.current !== null) {
        window.clearTimeout(internalAudioTimerRef.current);
        internalAudioTimerRef.current = null;
      }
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
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'none';
      }
      engineRef.current?.dispose();
    };
  }, []);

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

  const handleBgAudioPlay = useCallback(
    (e: React.SyntheticEvent<HTMLAudioElement>) => {
      if (!usingNativeAudioRef.current || internalAudioActionRef.current) return;
      if (!isPlayingRef.current) {
        isPlayingRef.current = true;
        setIsPlaying(true);
        if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
          navigator.mediaSession.playbackState = 'playing';
        }
        syncMediaPositionState(e.currentTarget.currentTime);
      }
    },
    [syncMediaPositionState]
  );

  const handleBgAudioPause = useCallback(
    (e: React.SyntheticEvent<HTMLAudioElement>) => {
      if (!usingNativeAudioRef.current || internalAudioActionRef.current) return;
      const el = e.currentTarget;
      if (el.ended) return;
      if (isPlayingRef.current) {
        const cur = Math.max(0, el.currentTime);
        playTimeRef.current = cur;
        setUiTimeSec(cur);
        isPlayingRef.current = false;
        setIsPlaying(false);
        if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
          navigator.mediaSession.playbackState = 'paused';
        }
        syncMediaPositionState(cur);
      }
    },
    [syncMediaPositionState]
  );

  const handleBgAudioError = useCallback(() => {
    if (!usingNativeAudioRef.current || !isPlayingRef.current) return;
    // Recover seamlessly back to live Web Audio engine if OS drops the native WAV stream
    const el = bgAudioRef.current;
    const resumeAt = Math.max(0, el?.currentTime || playTimeRef.current);
    usingNativeAudioRef.current = false;
    if (el) {
      restoreSilentKeepalive(el);
    }
    ensureAudioInitialized(filteredNotes)
      .then(() => {
        if (isPlayingRef.current && !usingNativeAudioRef.current) {
          startLiveSchedulerLoop(resumeAt);
        }
      })
      .catch(() => {});
  }, [ensureAudioInitialized, filteredNotes, restoreSilentKeepalive, startLiveSchedulerLoop]);

  const handleBgAudioTimeUpdate = useCallback(
    (e: React.SyntheticEvent<HTMLAudioElement>) => {
      if (!usingNativeAudioRef.current || !isPlayingRef.current) return;
      const t = e.currentTarget.currentTime;
      playTimeRef.current = Math.min(midiData?.durationSec || t, t);
      const now = performance.now();
      if (now - lastMediaPosSyncRef.current >= 950) {
        lastMediaPosSyncRef.current = now;
        syncMediaPositionState(t);
      }
    },
    [midiData, syncMediaPositionState]
  );

  const handleBgAudioEnded = useCallback(() => {
    if (!usingNativeAudioRef.current) return;
    if (!loopRef.current) {
      playTimeRef.current = 0;
      stopScheduler();
      setUiTimeSec(0);
      if (timelineInputRef.current) timelineInputRef.current.value = '0';
      syncMediaPositionState(0);
    }
  }, [stopScheduler, syncMediaPositionState, timelineInputRef]);

  return {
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
    startPlayback,
    pausePlayback,
    stopPlayback,
    triggerManualNote,
    handleTogglePlay,
    resetPlaybackCursor,
    handleBgAudioPlay,
    handleBgAudioPause,
    handleBgAudioError,
    handleBgAudioTimeUpdate,
    handleBgAudioEnded,
  };
};
