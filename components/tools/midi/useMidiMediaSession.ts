import React, { useEffect, useCallback, useRef } from 'react';
import { ParsedPianoMidi } from '../../../utils/midiPianoParser';
import { ConcertGrandPianoEngine } from '../../../utils/pianoAudioEngine';
import { getDisplayTrackTitle } from '../../../utils/midi/pianoRollCanvas';
import { getTrackArtworkInfo, resolveAbsoluteAssetUrl } from '../../../utils/midi/albumArtwork';

interface UseMidiMediaSessionOptions {
  midiData: ParsedPianoMidi | null;
  isPlayingRef: React.MutableRefObject<boolean>;
  playTimeRef: React.MutableRefObject<number>;
  speedRef: React.MutableRefObject<number>;
  usingNativeAudioRef: React.MutableRefObject<boolean>;
  bgAudioRef: React.RefObject<HTMLAudioElement | null>;
  engineRef: React.MutableRefObject<ConcertGrandPianoEngine | null>;
  getExactCurrentSongTime: () => number;
  startPlayback: () => Promise<void>;
  pausePlayback: () => void;
  stopPlayback: () => void;
  stepBar: (dir: -1 | 1) => void;
  seekToTime: (targetSec: number) => void;
}

export const useMidiMediaSession = ({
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
}: UseMidiMediaSessionOptions) => {
  const mediaDurationRef = useRef(0);

  useEffect(() => {
    mediaDurationRef.current = midiData?.durationSec || 0;
  }, [midiData]);

  const applyMediaMetadata = useCallback(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (!midiData) {
      ms.metadata = null;
      return;
    }
    if (typeof MediaMetadata === 'undefined') return;

    const info = getTrackArtworkInfo(midiData.fileName);
    const url256 = resolveAbsoluteAssetUrl(info.src256);
    const url512 = resolveAbsoluteAssetUrl(info.src512);

    // Pre-decode both sizes so Safari/WebKit holds warm bitmaps for compact + expanded Lock Screen cards
    if (typeof Image !== 'undefined') {
      [url256, url512].forEach((u) => {
        if (!u) return;
        const img = new Image();
        img.src = u;
        img.decode?.().catch(() => {});
      });
    }

    ms.metadata = new MediaMetadata({
      title: getDisplayTrackTitle(midiData.fileName),
      artist: info.artist,
      album: info.album,
      artwork: [
        { src: url256, sizes: '256x256', type: 'image/jpeg' },
        { src: url512, sizes: '512x512', type: 'image/jpeg' },
      ],
    });
  }, [midiData]);

  const syncMediaPositionState = useCallback(
    (overridePosSec?: number) => {
      if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
      const ms = navigator.mediaSession;
      if (typeof ms.setPositionState !== 'function') return;

      const el = bgAudioRef.current;
      const elDuration =
        usingNativeAudioRef.current && el && Number.isFinite(el.duration) && el.duration > 0
          ? el.duration
          : 0;
      const duration = Math.max(mediaDurationRef.current, elDuration);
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
    },
    [bgAudioRef, playTimeRef, speedRef, usingNativeAudioRef]
  );

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;

    if (!midiData) {
      ms.metadata = null;
      ms.playbackState = 'none';
      return;
    }

    applyMediaMetadata();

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

    safeSetHandler('play', () => startPlayback());
    safeSetHandler('pause', () => pausePlayback());
    safeSetHandler('stop', () => stopPlayback());
    safeSetHandler('previoustrack', () => stepBar(-1));
    safeSetHandler('nexttrack', () => stepBar(1));
    safeSetHandler('seekbackward', (details) => {
      seekToTime(getExactCurrentSongTime() - (details.seekOffset || 10));
    });
    safeSetHandler('seekforward', (details) => {
      seekToTime(getExactCurrentSongTime() + (details.seekOffset || 10));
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
    applyMediaMetadata,
    startPlayback,
    pausePlayback,
    stopPlayback,
    stepBar,
    seekToTime,
    getExactCurrentSongTime,
    syncMediaPositionState,
    playTimeRef,
  ]);

  // Refresh MediaMetadata when native audio takes ownership of iOS NowPlaying (fixes blank expanded art on iOS)
  useEffect(() => {
    const el = bgAudioRef.current;
    if (!el || !midiData) return;

    const handleAudioActive = () => {
      applyMediaMetadata();
      syncMediaPositionState();
    };

    el.addEventListener('playing', handleAudioActive);
    el.addEventListener('loadedmetadata', handleAudioActive);
    return () => {
      el.removeEventListener('playing', handleAudioActive);
      el.removeEventListener('loadedmetadata', handleAudioActive);
    };
  }, [bgAudioRef, midiData, applyMediaMetadata, syncMediaPositionState]);

  useEffect(() => {
    const onVisibility = () => {
      if (!isPlayingRef.current) return;
      applyMediaMetadata();
      if (usingNativeAudioRef.current && bgAudioRef.current) {
        const el = bgAudioRef.current;
        if (el.paused && isPlayingRef.current) {
          el.play().catch(() => {});
        }
        syncMediaPositionState(el.currentTime);
      } else {
        engineRef.current?.resumeIfSuspended().catch(() => {});
        syncMediaPositionState(getExactCurrentSongTime());
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [
    isPlayingRef,
    usingNativeAudioRef,
    bgAudioRef,
    engineRef,
    getExactCurrentSongTime,
    applyMediaMetadata,
    syncMediaPositionState,
  ]);

  return { syncMediaPositionState };
};
