/**
 * Unthrottled Web Worker timer for MIDI lookahead scheduling so playback
 * continues accurately in background tabs and locked mobile screens.
 */
export interface BackgroundTimerHandle {
  stop: () => void;
}

export function startBackgroundInterval(
  callback: () => void,
  intervalMs = 25
): BackgroundTimerHandle {
  if (typeof window === 'undefined') {
    return { stop: () => {} };
  }

  let worker: Worker | null = null;
  let workerUrl: string | null = null;
  let fallbackId: number | null = null;

  try {
    const workerCode = `
      let timer = null;
      self.onmessage = function(e) {
        if (e.data && e.data.cmd === 'start') {
          if (timer !== null) clearInterval(timer);
          timer = setInterval(() => self.postMessage('tick'), e.data.interval || 25);
        } else if (e.data && e.data.cmd === 'stop') {
          if (timer !== null) clearInterval(timer);
          timer = null;
        }
      };
    `;
    const blob = new Blob([workerCode], { type: 'application/javascript' });
    workerUrl = URL.createObjectURL(blob);
    worker = new Worker(workerUrl);
    worker.onmessage = () => callback();
    worker.postMessage({ cmd: 'start', interval: intervalMs });
  } catch {
    fallbackId = window.setInterval(callback, intervalMs);
  }

  return {
    stop: () => {
      if (worker) {
        try {
          worker.postMessage({ cmd: 'stop' });
          worker.terminate();
        } catch {
          // ignore
        }
        worker = null;
      }
      if (workerUrl) {
        URL.revokeObjectURL(workerUrl);
        workerUrl = null;
      }
      if (fallbackId !== null) {
        window.clearInterval(fallbackId);
        fallbackId = null;
      }
    },
  };
}

/**
 * Generates a tiny valid silent WAV Blob URL (1s mono 8kHz 8-bit PCM silence)
 * used as an HTMLAudioElement keepalive so iOS Safari, Android Chrome, and
 * desktop OS media hubs keep Web Audio running in the background and display
 * lock-screen / home-screen media controls via navigator.mediaSession.
 */
let cachedSilentWavUrl: string | null = null;

export function getSilentWavDataUrl(): string {
  if (cachedSilentWavUrl) return cachedSilentWavUrl;

  const sampleRate = 8000;
  const numSamples = sampleRate; // 1 second
  const dataSize = numSamples;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // ByteRate
  view.setUint16(32, 1, true); // BlockAlign
  view.setUint16(34, 8, true); // BitsPerSample
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  // 8-bit unsigned PCM silence = 128
  for (let i = 0; i < numSamples; i++) {
    view.setUint8(44 + i, 128);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  cachedSilentWavUrl = URL.createObjectURL(blob);
  return cachedSilentWavUrl;
}

/**
 * Tells iOS Safari (16.4+) that this app is a media player so audio continues
 * playing in the background, when locked, and even when the ring/silent switch is on.
 */
export function setAudioSessionPlayback(): void {
  if (typeof navigator === 'undefined') return;
  try {
    const nav = navigator as unknown as { audioSession?: { type: string } };
    if (nav.audioSession && nav.audioSession.type !== 'playback') {
      nav.audioSession.type = 'playback';
    }
  } catch {
    // Unsupported browser
  }
}

export class BackgroundMediaKeepAlive {
  private audioEl: HTMLAudioElement | null = null;

  public getElement(): HTMLAudioElement | null {
    return this.ensureElement();
  }

  private ensureElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioEl) {
      const el = document.createElement('audio');
      el.src = getSilentWavDataUrl();
      el.loop = true;
      el.preload = 'auto';
      el.setAttribute('playsinline', 'true');
      el.setAttribute('webkit-playsinline', 'true');
      el.volume = 1.0;
      el.muted = false;
      this.audioEl = el;
    }
    return this.audioEl;
  }

  public async activate(): Promise<void> {
    setAudioSessionPlayback();
    const el = this.ensureElement();
    if (!el) return;
    try {
      if (el.paused) {
        await el.play();
      }
    } catch {
      // Autoplay policies may defer until next user gesture
    }
  }

  public deactivate(): void {
    if (!this.audioEl) return;
    try {
      this.audioEl.pause();
    } catch {
      // ignore
    }
  }

  public dispose(): void {
    this.deactivate();
    if (this.audioEl) {
      this.audioEl.removeAttribute('src');
      this.audioEl.load();
      this.audioEl = null;
    }
  }
}
