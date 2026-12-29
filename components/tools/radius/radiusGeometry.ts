export type AnchorEdge = 'top' | 'bottom' | 'left' | 'right' | 'center';
export type PresetGroup = 'standard' | 'small' | 'large';
export type RefDisplayMode = 'all' | 'nearby' | 'none';
export type CalibrationMethod = 'ruler' | 'screen' | 'card' | 'coin';
export type SliderScale = 'small' | 'medium' | 'large';
export type CoinType = '100yen' | '10yen' | '500yen';

export interface SavedMeasurement {
  id: string;
  radiusCm: number;
  note: string;
  timestamp: string;
}

export const STORAGE_KEY_PX_PER_CM = 'ukprs-radius-px-per-cm';
export const STORAGE_KEY_CALIBRATED = 'ukprs-radius-is-calibrated';
export const STORAGE_KEY_SAVED = 'ukprs-radius-saved-list';

export const PRESET_RADII: Record<PresetGroup, number[]> = {
  standard: [2, 5, 10, 20, 30, 50, 75, 100, 150],
  small: [0.5, 1, 2, 3, 5, 7.5, 10, 12.5, 15],
  large: [25, 50, 75, 100, 125, 150, 180, 200, 300],
};

export const SCREEN_INCH_PRESETS = [
  { label: '6.1" スマホ', inches: 6.1, type: 'mobile' },
  { label: '6.7" 大型スマホ', inches: 6.7, type: 'mobile' },
  { label: '10.9" タブレット', inches: 10.9, type: 'mobile' },
  { label: '13.3" ノートPC', inches: 13.3, type: 'pc' },
  { label: '14.0" ノートPC', inches: 14.0, type: 'pc' },
  { label: '15.6" ノートPC', inches: 15.6, type: 'pc' },
  { label: '21.5" モニター', inches: 21.5, type: 'pc' },
  { label: '23.8" モニター', inches: 23.8, type: 'pc' },
  { label: '24.0" モニター', inches: 24.0, type: 'pc' },
  { label: '27.0" モニター', inches: 27.0, type: 'pc' },
  { label: '31.5" モニター', inches: 31.5, type: 'pc' },
];

export const DEFAULT_CSS_PX_PER_CM = 96 / 2.54;

export function getCoinDiameterCm(coinType: CoinType): number {
  return coinType === '100yen' ? 2.26 : coinType === '10yen' ? 2.35 : 2.65;
}

export function getSliderConfig(sliderScale: SliderScale) {
  switch (sliderScale) {
    case 'small':
      return { min: 0.5, max: 20, step: 0.05, label: '小物 (0.5〜20cm)' };
    case 'medium':
      return { min: 2, max: 100, step: 0.1, label: '標準 (2〜100cm)' };
    case 'large':
      return { min: 10, max: 300, step: 0.5, label: '大型 (10〜300cm)' };
  }
}

export function computeVertexPosition(
  canvasSize: { width: number; height: number },
  anchorEdge: AnchorEdge,
  panOffset: { x: number; y: number },
  pxPerCm: number
): { x: number; y: number } {
  const { width, height } = canvasSize;
  const edgeMargin = Math.max(28, Math.round(pxPerCm * 0.8));
  switch (anchorEdge) {
    case 'top':
      return { x: width / 2 + panOffset.x, y: edgeMargin + panOffset.y };
    case 'bottom':
      return { x: width / 2 + panOffset.x, y: height - edgeMargin + panOffset.y };
    case 'left':
      return { x: edgeMargin + panOffset.x, y: height / 2 + panOffset.y };
    case 'right':
      return { x: width - edgeMargin + panOffset.x, y: height / 2 + panOffset.y };
    case 'center':
      return { x: width / 2 + panOffset.x, y: height / 2 + panOffset.y };
  }
}

export interface ArcGeometryResult {
  isFullCircle: boolean;
  cx: number;
  cy: number;
  rPx: number;
  pathD: string;
  closedD: string;
  labelPos: { x: number; y: number };
}

/**
 * Generates an exact mathematical SVG path for a circle/arc of physical radius `rCm`
 * tangent to `vertex` without large-coordinate precision issues even when R = 300cm+.
 */
export function buildArcGeometry(
  rCm: number,
  pxPerCm: number,
  canvasSize: { width: number; height: number },
  anchorEdge: AnchorEdge,
  vertex: { x: number; y: number }
): ArcGeometryResult {
  const rPx = rCm * pxPerCm;
  const { width, height } = canvasSize;

  if (anchorEdge === 'center') {
    return {
      isFullCircle: true,
      cx: vertex.x,
      cy: vertex.y,
      rPx,
      pathD: '',
      closedD: '',
      labelPos: {
        x: vertex.x + 6,
        y: Math.max(18, Math.min(height - 12, vertex.y - rPx + 14)),
      },
    };
  }

  const isHorizontalEdge = anchorEdge === 'top' || anchorEdge === 'bottom';
  const spanLimit = isHorizontalEdge ? width * 0.9 : height * 0.9;
  const maxSpan = isHorizontalEdge
    ? Math.max(Math.abs(vertex.x), Math.abs(width - vertex.x)) + 40
    : Math.max(Math.abs(vertex.y), Math.abs(height - vertex.y)) + 40;

  if (rPx * 2 <= Math.min(width, height) * 0.82) {
    let cx = vertex.x;
    let cy = vertex.y;
    if (anchorEdge === 'top') cy = vertex.y + rPx;
    if (anchorEdge === 'bottom') cy = vertex.y - rPx;
    if (anchorEdge === 'left') cx = vertex.x + rPx;
    if (anchorEdge === 'right') cx = vertex.x - rPx;

    let lx = cx;
    let ly = cy;
    if (anchorEdge === 'top') ly = vertex.y + rPx * 2 + 14;
    if (anchorEdge === 'bottom') ly = vertex.y - rPx * 2 - 6;
    if (anchorEdge === 'left') lx = vertex.x + rPx * 2 + 8;
    if (anchorEdge === 'right') lx = vertex.x - rPx * 2 - 42;

    return {
      isFullCircle: true,
      cx,
      cy,
      rPx,
      pathD: '',
      closedD: '',
      labelPos: {
        x: Math.max(36, Math.min(width - 54, lx)),
        y: Math.max(22, Math.min(height - 12, ly)),
      },
    };
  }

  const boundT = Math.min(maxSpan, rPx * 0.999);
  const stepPx = 3;
  const numSteps = Math.max(24, Math.ceil((boundT * 2) / stepPx));
  const points: { x: number; y: number }[] = [];

  for (let i = 0; i <= numSteps; i++) {
    const t = -boundT + (2 * boundT * i) / numSteps;
    const tSq = t * t;
    const radDiff = Math.max(0, rPx * rPx - tSq);
    const sagitta = tSq / (rPx + Math.sqrt(radDiff));

    let px = vertex.x;
    let py = vertex.y;
    if (anchorEdge === 'top') {
      px = vertex.x + t;
      py = vertex.y + sagitta;
    } else if (anchorEdge === 'bottom') {
      px = vertex.x + t;
      py = vertex.y - sagitta;
    } else if (anchorEdge === 'left') {
      px = vertex.x + sagitta;
      py = vertex.y + t;
    } else if (anchorEdge === 'right') {
      px = vertex.x - sagitta;
      py = vertex.y + t;
    }
    points.push({ x: px, y: py });
  }

  let finalPoints = points;
  if (rPx <= maxSpan * 1.15) {
    const angleSteps = 90;
    const semiPts: { x: number; y: number }[] = [];
    for (let i = 0; i <= angleSteps; i++) {
      const theta = -Math.PI / 2 + (Math.PI * i) / angleSteps;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const sag = rPx * (1 - cosT);
      const tang = rPx * sinT;
      if (anchorEdge === 'top') semiPts.push({ x: vertex.x + tang, y: vertex.y + sag });
      else if (anchorEdge === 'bottom') semiPts.push({ x: vertex.x + tang, y: vertex.y - sag });
      else if (anchorEdge === 'left') semiPts.push({ x: vertex.x + sag, y: vertex.y + tang });
      else if (anchorEdge === 'right') semiPts.push({ x: vertex.x - sag, y: vertex.y + tang });
    }
    finalPoints = semiPts;
  }

  const pathD = finalPoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
    .join(' ');

  const firstPt = finalPoints[0];
  const lastPt = finalPoints[finalPoints.length - 1];
  const closedD =
    firstPt && lastPt ? `${pathD} L ${firstPt.x.toFixed(2)} ${firstPt.y.toFixed(2)} Z` : '';

  const labelOffsetT = Math.min(boundT * 0.72, spanLimit * 0.36);
  const labelSagitta =
    (labelOffsetT * labelOffsetT) /
    (rPx + Math.sqrt(Math.max(0, rPx * rPx - labelOffsetT * labelOffsetT)));
  let lx = vertex.x;
  let ly = vertex.y;
  if (anchorEdge === 'top') {
    lx = vertex.x + labelOffsetT;
    ly = vertex.y + labelSagitta;
  } else if (anchorEdge === 'bottom') {
    lx = vertex.x + labelOffsetT;
    ly = vertex.y - labelSagitta;
  } else if (anchorEdge === 'left') {
    lx = vertex.x + labelSagitta;
    ly = vertex.y + labelOffsetT;
  } else if (anchorEdge === 'right') {
    lx = vertex.x - labelSagitta;
    ly = vertex.y + labelOffsetT;
  }

  return {
    isFullCircle: false,
    cx: 0,
    cy: 0,
    rPx,
    pathD,
    closedD,
    labelPos: {
      x: Math.max(36, Math.min(width - 62, lx)),
      y: Math.max(22, Math.min(height - 14, ly)),
    },
  };
}

export interface RulerTick {
  pos: number;
  isCm: boolean;
  is5mm: boolean;
  cmNum: number;
}

export function buildRulerTicks(lengthPx: number, pxPerCm: number): RulerTick[] {
  const mmPx = pxPerCm / 10;
  const totalMm = Math.floor(lengthPx / mmPx);
  const ticks: RulerTick[] = [];
  const stepMm = pxPerCm >= 25 ? 1 : 5;
  for (let m = 0; m <= totalMm; m += stepMm) {
    ticks.push({
      pos: m * mmPx,
      isCm: m % 10 === 0,
      is5mm: m % 5 === 0 && m % 10 !== 0,
      cmNum: m / 10,
    });
  }
  return ticks;
}

export function computeRadiusMetrics(radiusCm: number) {
  const diameterCm = radiusCm * 2;
  const radiusMm = radiusCm * 10;
  const chordCm = Math.min(10, diameterCm);
  const halfChord = chordCm / 2;
  const sagittaCm =
    radiusCm - Math.sqrt(Math.max(0, radiusCm * radiusCm - halfChord * halfChord));
  const sagittaMm = sagittaCm * 10;
  return { diameterCm, radiusMm, chordCm, sagittaMm };
}
