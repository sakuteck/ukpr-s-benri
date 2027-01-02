import 'vexflow/bravura';

export type {
  AccidentalKind,
  KeySignatureInfo,
  SpelledNote,
  EngravedEvent,
  StaffVoicePlan,
  BeatAnchor,
  EngravedMeasureMeta,
  MeasureHitNote,
  RenderedMeasureBitmap,
} from './score/scoreTypes';

export { detectKeySignature, buildKeySigFromFifths, spellMidiPitch } from './score/keySignature';
export { buildEngravedMeasures } from './score/scoreBuilder';
export {
  computeGrandStaffGeometry,
  computeHeaderWidth,
  getMeasureLocalXForTime,
  getMeasureTimeForLocalX,
  ensureScoreFontsReady,
} from './score/scoreLayout';
export { renderPinnedScoreHeader, renderMeasureBitmap } from './score/scoreRenderer';
export type {
  ScoreBarsMode,
  ScoreSystemGroup,
  ScoreSystemRenderLayout,
} from './score/scoreStageRenderer';
export {
  findMeasureIndexAtTime,
  buildScoreSystems,
  findSystemIndexForMeasure,
  computeScoreSystemLayout,
  getSystemTimeForX,
  getWorldXForTime,
  getTimeForWorldX,
  renderScoreStageFrame,
} from './score/scoreStageRenderer';
