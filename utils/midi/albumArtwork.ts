import tokyoJazz256 from '../../src/assets/images/tokyo_jazz_256.jpg';
import tokyoJazz512 from '../../src/assets/images/tokyo_jazz_512.jpg';
import nocturnePiano256 from '../../src/assets/images/nocturne_piano_256.jpg';
import nocturnePiano512 from '../../src/assets/images/nocturne_piano_512.jpg';
import studioPiano256 from '../../src/assets/images/studio_piano_256.jpg';
import studioPiano512 from '../../src/assets/images/studio_piano_512.jpg';

export interface MidiTrackArtworkInfo {
  src: string;
  src256: string;
  src512: string;
  artist: string;
  album: string;
  subtitle: string;
}

export const DEMO_ALBUM_ARTWORKS = {
  ballad: tokyoJazz512,
  prelude: nocturnePiano512,
  default: studioPiano512,
} as const;

export function getTrackArtworkInfo(fileName: string): MidiTrackArtworkInfo {
  if (fileName.includes('Midnight_Tokyo_Drive')) {
    return {
      src: tokyoJazz512,
      src256: tokyoJazz256,
      src512: tokyoJazz512,
      artist: 'UKPR-S Jazz Ensemble',
      album: 'Midnight Tokyo Drive',
      subtitle: 'J-Pop Jazz Showcase',
    };
  }
  if (fileName.includes('Nocturne_Prelude') || fileName.includes('Nocturne')) {
    return {
      src: nocturnePiano512,
      src256: nocturnePiano256,
      src512: nocturnePiano512,
      artist: 'UKPR-S Concert Grand',
      album: 'Nocturne in D Minor',
      subtitle: 'Concert Prelude',
    };
  }
  return {
    src: studioPiano512,
    src256: studioPiano256,
    src512: studioPiano512,
    artist: 'UKPR-S Grand Piano',
    album: 'UKPR-S Studio Grand',
    subtitle: 'MIDI Performance',
  };
}

export function resolveAbsoluteAssetUrl(assetPath: string): string {
  if (!assetPath) return '';
  if (/^(https?:|data:|blob:)/i.test(assetPath)) {
    return assetPath;
  }
  if (typeof window !== 'undefined' && window.location) {
    try {
      return new URL(assetPath, window.location.origin).href;
    } catch {
      return assetPath;
    }
  }
  return assetPath;
}
