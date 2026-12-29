import type { ParsedPianoMidi } from './midiPianoParser';
import { BuildParsedMidiFn, DemoRawEvent } from './demoSongs/scoreBuilder';
import { composeTokyoJazzPop } from './demoSongs/tokyoJazzDemo';
import { composeConcertPrelude } from './demoSongs/nocturneDemo';

export type { DemoRawEvent, BuildParsedMidiFn };

export function createDemoMidiComposition(
  preset: 'prelude' | 'ballad',
  buildParsedMidi: BuildParsedMidiFn
): ParsedPianoMidi {
  return preset === 'prelude'
    ? composeConcertPrelude(buildParsedMidi)
    : composeTokyoJazzPop(buildParsedMidi);
}
