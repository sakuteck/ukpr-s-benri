import React, { useState, useRef, useEffect, useCallback } from 'react';
import { MidiEvent } from '../../../utils/midiTextParser';

export const useMidiTextSynth = (events: MidiEvent[], duration: number, useMaxDurationLimit: boolean, maxDurationLimit: number) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [playTime, setPlayTime] = useState(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeOscillatorsRef = useRef<Record<string, { osc: OscillatorNode; gain: GainNode }>>({});
  const playTimerRef = useRef<number | null>(null);
  const playTimeRef = useRef<number>(0);
  const nextEventIndexRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);

  const playNoteSound = useCallback((noteNum: number, velocity: number, channel: number) => {
    try {
      if (!audioCtxRef.current) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtxRef.current = new Ctx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const freq = 440 * Math.pow(2, (noteNum - 69) / 12);
      const key = `${channel}-${noteNum}`;

      if (activeOscillatorsRef.current[key]) {
        try {
          activeOscillatorsRef.current[key].osc.disconnect();
        } catch {}
        delete activeOscillatorsRef.current[key];
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      if (channel === 9) {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(80 + Math.random() * 40, ctx.currentTime);
      } else {
        const typeSelectNum = channel % 4;
        if (typeSelectNum === 0) osc.type = 'sine';
        else if (typeSelectNum === 1) osc.type = 'triangle';
        else if (typeSelectNum === 2) osc.type = 'square';
        else osc.type = 'sawtooth';

        osc.frequency.setValueAtTime(freq, ctx.currentTime);
      }

      const vol = (velocity / 127) * 0.08;
      gain.gain.setValueAtTime(vol, ctx.currentTime);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      activeOscillatorsRef.current[key] = { osc, gain };
    } catch (err) {
      console.error('Audio node play error:', err);
    }
  }, []);

  const stopNoteSound = useCallback((noteNum: number, channel: number) => {
    try {
      const key = `${channel}-${noteNum}`;
      const voice = activeOscillatorsRef.current[key];
      if (voice && audioCtxRef.current) {
        const ctx = audioCtxRef.current;
        const now = ctx.currentTime;
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
        voice.gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

        const osc = voice.osc;
        setTimeout(() => {
          try {
            osc.stop();
          } catch {}
        }, 150);

        delete activeOscillatorsRef.current[key];
      }
    } catch {}
  }, []);

  const stopAllNotes = useCallback(() => {
    Object.keys(activeOscillatorsRef.current).forEach((key) => {
      try {
        activeOscillatorsRef.current[key].osc.stop();
      } catch {}
    });
    activeOscillatorsRef.current = {};
  }, []);

  const stopPlayback = useCallback(() => {
    if (playTimerRef.current) {
      cancelAnimationFrame(playTimerRef.current);
      playTimerRef.current = null;
    }
    setIsPlaying(false);
    playTimeRef.current = 0;
    setPlayTime(0);
    stopAllNotes();
  }, [stopAllNotes]);

  const scheduleLoop = useCallback(() => {
    const tickHandler = () => {
      const now = performance.now();
      const elapsed = (now - startTimeRef.current) / 1000;

      playTimeRef.current = elapsed;
      setPlayTime(elapsed);

      let nextIdx = nextEventIndexRef.current;
      while (nextIdx < events.length && events[nextIdx].timeSec <= elapsed) {
        const ev = events[nextIdx];
        if (ev.type === 'note_on') {
          playNoteSound(ev.note || 0, ev.velocity || 0, ev.channel || 0);
        } else if (ev.type === 'note_off') {
          stopNoteSound(ev.note || 0, ev.channel || 0);
        }
        nextIdx++;
      }
      nextEventIndexRef.current = nextIdx;

      const currentEffectiveDuration = useMaxDurationLimit ? Math.min(duration, maxDurationLimit) : duration;
      if (elapsed >= currentEffectiveDuration || nextIdx >= events.length) {
        stopPlayback();
        playTimeRef.current = 0;
        setPlayTime(0);
      } else {
        playTimerRef.current = requestAnimationFrame(tickHandler);
      }
    };

    playTimerRef.current = requestAnimationFrame(tickHandler);
  }, [events, duration, useMaxDurationLimit, maxDurationLimit, playNoteSound, stopNoteSound, stopPlayback]);

  const startPlayback = useCallback(() => {
    if (events.length === 0) return;

    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new Ctx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume();
    }

    setIsPlaying(true);

    const effectiveDuration = useMaxDurationLimit ? Math.min(duration, maxDurationLimit) : duration;
    const currentPos = playTimeRef.current >= effectiveDuration ? 0 : playTimeRef.current;
    playTimeRef.current = currentPos;
    setPlayTime(currentPos);

    let idx = 0;
    while (idx < events.length && events[idx].timeSec < currentPos) {
      idx++;
    }

    nextEventIndexRef.current = idx;
    startTimeRef.current = performance.now() - currentPos * 1000;
    scheduleLoop();
  }, [events, duration, useMaxDurationLimit, maxDurationLimit, scheduleLoop]);

  const pausePlayback = useCallback(() => {
    if (playTimerRef.current) {
      cancelAnimationFrame(playTimerRef.current);
      playTimerRef.current = null;
    }
    setIsPlaying(false);
    stopAllNotes();
  }, [stopAllNotes]);

  const seekPlayback = useCallback(
    (newVal: number) => {
      playTimeRef.current = newVal;
      setPlayTime(newVal);
      stopAllNotes();

      if (isPlaying) {
        if (playTimerRef.current) cancelAnimationFrame(playTimerRef.current);
        startTimeRef.current = performance.now() - newVal * 1000;
        let idx = 0;
        while (idx < events.length && events[idx].timeSec < newVal) {
          idx++;
        }
        nextEventIndexRef.current = idx;
        scheduleLoop();
      }
    },
    [events, isPlaying, stopAllNotes, scheduleLoop]
  );

  useEffect(() => {
    return () => {
      if (playTimerRef.current) {
        cancelAnimationFrame(playTimerRef.current);
      }
      stopAllNotes();
      if (audioCtxRef.current) {
        audioCtxRef.current.close();
      }
    };
  }, [stopAllNotes]);

  return {
    isPlaying,
    playTime,
    setPlayTime,
    startPlayback,
    pausePlayback,
    stopPlayback,
    seekPlayback,
  };
};
