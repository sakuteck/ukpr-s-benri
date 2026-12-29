import tokyoJazzAlbum from '../../src/assets/images/tokyo_jazz_album_1798520926391.jpg';
import nocturnePianoAlbum from '../../src/assets/images/nocturne_piano_album_1798520927657.jpg';
import studioPianoAlbum from '../../src/assets/images/studio_piano_album_1798520925675.jpg';

export interface MidiTrackArtworkInfo {
  src: string;
  artist: string;
  album: string;
  subtitle: string;
}

export const DEMO_ALBUM_ARTWORKS = {
  ballad: tokyoJazzAlbum,
  prelude: nocturnePianoAlbum,
  default: studioPianoAlbum,
} as const;

export function getTrackArtworkInfo(fileName: string): MidiTrackArtworkInfo {
  if (fileName.includes('Midnight_Tokyo_Drive')) {
    return {
      src: tokyoJazzAlbum,
      artist: 'UKPR-S Jazz Ensemble',
      album: 'Midnight Tokyo Drive',
      subtitle: 'J-Pop Jazz Showcase',
    };
  }
  if (fileName.includes('Nocturne_Prelude') || fileName.includes('Nocturne')) {
    return {
      src: nocturnePianoAlbum,
      artist: 'UKPR-S Concert Grand',
      album: 'Nocturne in D Minor',
      subtitle: 'Concert Prelude',
    };
  }
  return {
    src: studioPianoAlbum,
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
