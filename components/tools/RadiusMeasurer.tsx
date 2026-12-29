import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Ruler,
  Sliders,
  Maximize2,
  Minimize2,
  RotateCcw,
  Plus,
  Minus,
  Eye,
  EyeOff,
  CreditCard,
  Monitor,
  Smartphone,
  Bookmark,
  Trash2,
  Check,
  Compass,
  Move,
  Info
} from 'lucide-react';

type AnchorEdge = 'top' | 'bottom' | 'left' | 'right' | 'center';
type PresetGroup = 'standard' | 'small' | 'large';
type RefDisplayMode = 'all' | 'nearby' | 'none';
type CalibrationMethod = 'ruler' | 'screen' | 'card' | 'coin';
type SliderScale = 'small' | 'medium' | 'large';

interface SavedMeasurement {
  id: string;
  radiusCm: number;
  note: string;
  timestamp: string;
}

const STORAGE_KEY_PX_PER_CM = 'ukprs-radius-px-per-cm';
const STORAGE_KEY_CALIBRATED = 'ukprs-radius-is-calibrated';
const STORAGE_KEY_SAVED = 'ukprs-radius-saved-list';

const PRESET_RADII: Record<PresetGroup, number[]> = {
  standard: [2, 5, 10, 20, 30, 50, 75, 100, 150],
  small: [0.5, 1, 2, 3, 5, 7.5, 10, 12.5, 15],
  large: [25, 50, 75, 100, 125, 150, 180, 200, 300],
};

const SCREEN_INCH_PRESETS = [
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

const DEFAULT_CSS_PX_PER_CM = 96 / 2.54; // 37.7952755906

const RadiusMeasurer: React.FC = () => {
  // Calibration state (pixels per physical 1 cm)
  const [pxPerCm, setPxPerCm] = useState<number>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_PX_PER_CM);
    const parsed = saved ? parseFloat(saved) : NaN;
    return !isNaN(parsed) && parsed >= 15 && parsed <= 150 ? parsed : DEFAULT_CSS_PX_PER_CM;
  });
  const [isCalibrated, setIsCalibrated] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_KEY_CALIBRATED) === 'true';
  });
  const [isCalibOpen, setIsCalibOpen] = useState<boolean>(false);
  const [calibMethod, setCalibMethod] = useState<CalibrationMethod>('screen');
  const [diagonalInches, setDiagonalInches] = useState<string>('15.6');
  const [coinType, setCoinType] = useState<'100yen' | '10yen' | '500yen'>('100yen');

  // Target Radius State (cm)
  const [radiusCm, setRadiusCm] = useState<number>(25);
  const [radiusInput, setRadiusInput] = useState<string>('25');
  const [sliderScale, setSliderScale] = useState<SliderScale>('medium');

  // Reference & Visual Settings
  const [presetGroup, setPresetGroup] = useState<PresetGroup>('standard');
  const [refDisplayMode, setRefDisplayMode] = useState<RefDisplayMode>('all');
  const [anchorEdge, setAnchorEdge] = useState<AnchorEdge>('top');
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [strokeWidth, setStrokeWidth] = useState<number>(2);
  const [fillTargetArea, setFillTargetArea] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Pan offset for vertex positioning (in px)
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingCanvas, setIsDraggingCanvas] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);

  // Saved measurements
  const [savedList, setSavedList] = useState<SavedMeasurement[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SAVED);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [memoNote, setMemoNote] = useState<string>('');
  const [justSaved, setJustSaved] = useState<boolean>(false);

  // Viewport size observer
  const viewportRef = useRef<HTMLDivElement>(null);
  const fullscreenContainerRef = useRef<HTMLDivElement>(null);
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>({ width: 800, height: 480 });

  useEffect(() => {
    if (!viewportRef.current) return;
    const update = () => {
      if (viewportRef.current) {
        setCanvasSize({
          width: Math.max(240, viewportRef.current.clientWidth),
          height: Math.max(260, viewportRef.current.clientHeight),
        });
      }
    };
    update();
    const ro = new ResizeObserver(() => update());
    ro.observe(viewportRef.current);
    return () => ro.disconnect();
  }, [isFullscreen]);

  // Persist calibration
  const applyPxPerCm = (val: number, markCalibrated = true) => {
    const clamped = Math.round(Math.max(15, Math.min(150, val)) * 100) / 100;
    setPxPerCm(clamped);
    localStorage.setItem(STORAGE_KEY_PX_PER_CM, String(clamped));
    if (markCalibrated) {
      setIsCalibrated(true);
      localStorage.setItem(STORAGE_KEY_CALIBRATED, 'true');
    }
  };

  // Auto-calculate pxPerCm from screen diagonal inches
  const calculateFromScreenInches = (inchesVal: number) => {
    if (!inchesVal || inchesVal <= 1 || inchesVal > 120) return;
    const sw = window.screen.width || window.innerWidth;
    const sh = window.screen.height || window.innerHeight;
    const diagPx = Math.sqrt(sw * sw + sh * sh);
    const diagCm = inchesVal * 2.54;
    const computed = diagPx / diagCm;
    applyPxPerCm(computed, true);
  };

  // Update radius helper
  const updateRadius = (val: number) => {
    const clamped = Math.round(Math.max(0.1, Math.min(500, val)) * 100) / 100;
    setRadiusCm(clamped);
    setRadiusInput(String(clamped));
    // Auto-switch slider scale if needed
    if (clamped <= 20 && sliderScale !== 'small' && clamped < 5) {
      setSliderScale('small');
    } else if (clamped > 100 && sliderScale !== 'large') {
      setSliderScale('large');
    } else if (clamped > 20 && clamped <= 100 && sliderScale === 'small') {
      setSliderScale('medium');
    }
  };

  const handleRadiusInputChange = (raw: string) => {
    setRadiusInput(raw);
    const num = parseFloat(raw);
    if (!isNaN(num) && num >= 0.1 && num <= 500) {
      setRadiusCm(Math.round(num * 100) / 100);
    }
  };

  const handleRadiusInputBlur = () => {
    const num = parseFloat(radiusInput);
    if (isNaN(num) || num < 0.1) {
      updateRadius(0.1);
    } else if (num > 500) {
      updateRadius(500);
    } else {
      updateRadius(num);
    }
  };

  // Fullscreen toggle
  const toggleFullscreen = async () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      try {
        if (fullscreenContainerRef.current && fullscreenContainerRef.current.requestFullscreen) {
          await fullscreenContainerRef.current.requestFullscreen();
        }
      } catch {
        // Fallback CSS fullscreen overlay still works inside iframes
      }
    } else {
      setIsFullscreen(false);
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        // Only exit if browser fullscreen was active and exited; keep smooth state
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [isFullscreen]);

  // Save measurement
  const handleSaveMeasurement = () => {
    const item: SavedMeasurement = {
      id: `${Date.now()}`,
      radiusCm,
      note: memoNote.trim() || `測定 R=${radiusCm}cm`,
      timestamp: new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }),
    };
    const next = [item, ...savedList].slice(0, 8);
    setSavedList(next);
    localStorage.setItem(STORAGE_KEY_SAVED, JSON.stringify(next));
    setMemoNote('');
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1800);
  };

  const handleDeleteSaved = (id: string) => {
    const next = savedList.filter(s => s.id !== id);
    setSavedList(next);
    localStorage.setItem(STORAGE_KEY_SAVED, JSON.stringify(next));
  };

  // Drag handlers for moving the tangent anchor point
  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).dataset?.clickableArc === 'true') return;
    setIsDraggingCanvas(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: panOffset.x,
      origY: panOffset.y,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDraggingCanvas || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPanOffset({
      x: Math.round(dragStartRef.current.origX + dx),
      y: Math.round(dragStartRef.current.origY + dy),
    });
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isDraggingCanvas) {
      setIsDraggingCanvas(false);
      dragStartRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  // Compute vertex anchor coordinates
  const vertex = useMemo(() => {
    const { width, height } = canvasSize;
    const edgeMargin = Math.max(28, Math.round(pxPerCm * 0.8)); // ~0.8cm inside ruler margin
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
  }, [canvasSize, anchorEdge, panOffset, pxPerCm]);

  /**
   * Generates an exact mathematical SVG path for a circle/arc of physical radius `rCm`
   * tangent to `vertex` without large-coordinate precision issues even when R = 300cm+.
   */
  const buildArcGeometry = (rCm: number) => {
    const rPx = rCm * pxPerCm;
    const { width, height } = canvasSize;

    if (anchorEdge === 'center') {
      // Concentric circle centered at vertex
      // If rPx is very large compared to viewport, sample visible angles or use circle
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

    // Check if the full circle fits reasonably near viewport (rPx <= maxDim * 0.48)
    const isHorizontalEdge = anchorEdge === 'top' || anchorEdge === 'bottom';
    const spanLimit = isHorizontalEdge ? width * 0.9 : height * 0.9;

    // Sample points along tangent axis `t` from -maxSpan to +maxSpan
    const maxSpan = isHorizontalEdge
      ? Math.max(Math.abs(vertex.x), Math.abs(width - vertex.x)) + 40
      : Math.max(Math.abs(vertex.y), Math.abs(height - vertex.y)) + 40;

    // If full circle can be shown nicely when 2 * rPx <= max(width, height) * 0.85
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

    // Otherwise sample exact circular arc points using sagitta formula:
    // sagitta(t) = rPx - sqrt(rPx^2 - t^2) = t^2 / (rPx + sqrt(rPx^2 - t^2)) (numerically stable for huge R!)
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

    // Also if rPx <= maxSpan, append the rest of the semicircle smoothly using angle parameterization
    let finalPoints = points;
    if (rPx <= maxSpan * 1.15) {
      const angleSteps = 90;
      const semiPts: { x: number; y: number }[] = [];
      for (let i = 0; i <= angleSteps; i++) {
        const theta = -Math.PI / 2 + (Math.PI * i) / angleSteps; // -90deg to +90deg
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

    // Closed chord area for subtle fill on active target arc
    const firstPt = finalPoints[0];
    const lastPt = finalPoints[finalPoints.length - 1];
    const closedD = firstPt && lastPt ? `${pathD} L ${firstPt.x.toFixed(2)} ${firstPt.y.toFixed(2)} Z` : '';

    // Pick a visible point near 62% of viewport half-span for placing the R label cleanly
    const labelOffsetT = Math.min(boundT * 0.72, spanLimit * 0.36);
    const labelSagitta = (labelOffsetT * labelOffsetT) / (rPx + Math.sqrt(Math.max(0, rPx * rPx - labelOffsetT * labelOffsetT)));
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
  };

  // Filtered reference radii based on mode
  const visibleReferenceRadii = useMemo(() => {
    if (refDisplayMode === 'none') return [];
    const list = PRESET_RADII[presetGroup];
    if (refDisplayMode === 'all') return list;

    // 'nearby': find up to 2 smaller and 2 larger preset radii around current radiusCm
    const smaller = list.filter(r => r < radiusCm - 0.01).slice(-2);
    const larger = list.filter(r => r > radiusCm + 0.01).slice(0, 2);
    return [...smaller, ...larger];
  }, [presetGroup, refDisplayMode, radiusCm]);

  // Geometric helper metrics for precision verification
  const metrics = useMemo(() => {
    const diameterCm = radiusCm * 2;
    const radiusMm = radiusCm * 10;
    // Sagitta over 10cm chord (or max possible chord if diameter < 10cm)
    const chordCm = Math.min(10, diameterCm);
    const halfChord = chordCm / 2;
    const sagittaCm = radiusCm - Math.sqrt(Math.max(0, radiusCm * radiusCm - halfChord * halfChord));
    const sagittaMm = sagittaCm * 10;
    return {
      diameterCm,
      radiusMm,
      chordCm,
      sagittaMm,
    };
  }, [radiusCm]);

  // Slider bounds based on active scale
  const sliderConfig = useMemo(() => {
    switch (sliderScale) {
      case 'small':
        return { min: 0.5, max: 20, step: 0.05, label: '小物 (0.5〜20cm)' };
      case 'medium':
        return { min: 2, max: 100, step: 0.1, label: '標準 (2〜100cm)' };
      case 'large':
        return { min: 10, max: 300, step: 0.5, label: '大型 (10〜300cm)' };
    }
  }, [sliderScale]);

  // Grid ticks for 1cm physical ruler along top & left of canvas
  const horizontalTicks = useMemo(() => {
    const mmPx = pxPerCm / 10;
    const totalMm = Math.floor(canvasSize.width / mmPx);
    const ticks: { pos: number; isCm: boolean; is5mm: boolean; cmNum: number }[] = [];
    // Limit tick density if pxPerCm is tiny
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
  }, [canvasSize.width, pxPerCm]);

  const verticalTicks = useMemo(() => {
    const mmPx = pxPerCm / 10;
    const totalMm = Math.floor(canvasSize.height / mmPx);
    const ticks: { pos: number; isCm: boolean; is5mm: boolean; cmNum: number }[] = [];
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
  }, [canvasSize.height, pxPerCm]);

  const targetGeom = useMemo(() => buildArcGeometry(radiusCm), [radiusCm, pxPerCm, canvasSize, anchorEdge, vertex]);

  const coinDiameterCm = coinType === '100yen' ? 2.26 : coinType === '10yen' ? 2.35 : 2.65;

  return (
    <div
      ref={fullscreenContainerRef}
      className={`animate-fade-in ${
        isFullscreen
          ? 'fixed inset-0 z-[9999] bg-slate-50 dark:bg-slate-950 overflow-y-auto p-3 sm:p-5 safe-pt safe-pb safe-pl safe-pr flex flex-col'
          : 'space-y-5'
      }`}
    >
      {/* Header Banner */}
      {!isFullscreen && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-600/20">
              <Compass size={26} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-800 dark:text-slate-100">
                  目視半径測定機（実寸Rゲージ）
                </h2>
                <span
                  className={`px-2.5 py-0.5 text-xs font-bold rounded-md border tabular-nums ${
                    isCalibrated
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                  }`}
                >
                  {isCalibrated ? `実寸補正済 (${pxPerCm.toFixed(1)} px/cm)` : '未補正 (標準CSS比率)'}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                画面上に正確な<strong className="text-slate-700 dark:text-slate-200">実寸1cmグリッド</strong>と基準弧（10cm・75cmなど）を表示。目視でだいたいのカーブを絞り込み、手動の数値微調整でぴったりの半径(R)を特定できます。
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-stretch sm:self-auto shrink-0">
            <button
              onClick={() => setIsCalibOpen(!isCalibOpen)}
              className={`flex-1 sm:flex-initial min-h-[44px] px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer border ${
                isCalibOpen
                  ? 'bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-100'
                  : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
              }`}
            >
              <Ruler size={17} />
              <span>1cm実寸補正</span>
            </button>

            <button
              onClick={toggleFullscreen}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              title="画面いっぱいに広げて測定する"
            >
              <Maximize2 size={16} />
              <span className="hidden sm:inline">全画面測定</span>
            </button>
          </div>
        </div>
      )}

      {/* Calibration Drawer / Panel */}
      {isCalibOpen && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-6 border-2 border-emerald-500/60 dark:border-emerald-500/50 shadow-lg space-y-5 animate-fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Ruler size={20} className="text-emerald-600 dark:text-emerald-400" />
                画面の「実寸 1cm」を正確に合わせる
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                PCモニターやスマホによって1cmあたりのピクセル数が異なります。一度合わせると次回以降も自動保存されます。
              </p>
            </div>
            <button
              onClick={() => setIsCalibOpen(false)}
              className="self-end sm:self-auto px-4 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              補正を完了して閉じる
            </button>
          </div>

          {/* Method Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'screen', label: '画面インチから自動計算', icon: <Monitor size={15} /> },
              { id: 'ruler', label: '本物の定規を当てる', icon: <Ruler size={15} /> },
              { id: 'card', label: 'カードで合わせる', icon: <CreditCard size={15} /> },
              { id: 'coin', label: '硬貨(100円等)で合わせる', icon: <Smartphone size={15} /> },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setCalibMethod(tab.id as CalibrationMethod)}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                  calibMethod === tab.id
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.icon}
                <span className="truncate">{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Method 1: Screen Diagonal Inches */}
          {calibMethod === 'screen' && (
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-200 dark:border-slate-700/80 space-y-4">
              <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                お使いのPCモニターやスマホの<strong>画面サイズ（対角インチ）</strong>を選ぶだけで、現在の画面解像度（<span className="font-mono tabular-nums">{window.screen.width}×{window.screen.height}</span>）から実寸1cmを自動計算します（定規不要）。
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SCREEN_INCH_PRESETS.map(p => (
                  <button
                    key={p.label}
                    onClick={() => {
                      setDiagonalInches(String(p.inches));
                      calculateFromScreenInches(p.inches);
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer tabular-nums ${
                      parseFloat(diagonalInches) === p.inches
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">カスタム画面サイズ:</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.1"
                    min="3"
                    max="100"
                    value={diagonalInches}
                    onChange={e => setDiagonalInches(e.target.value)}
                    className="w-24 min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-bold font-mono tabular-nums text-center text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500"
                  />
                  <span className="text-xs font-bold text-slate-500">インチ</span>
                  <button
                    onClick={() => calculateFromScreenInches(parseFloat(diagonalInches))}
                    className="min-h-[40px] px-4 py-1.5 rounded-xl bg-slate-800 dark:bg-emerald-600 text-white text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    計算して適用
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Method 2: Direct Ruler */}
          {calibMethod === 'ruler' && (
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-200 dark:border-slate-700/80 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                お手元の定規を画面に当てて、下の目盛りがちょうど <strong>1cm〜5cm（または10cm）</strong> と一致するようにスライダーで調節してください。
              </p>
              <div className="overflow-x-auto py-3 px-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700">
                <div
                  className="relative h-14 border-l-2 border-emerald-600 select-none"
                  style={{ width: `${Math.max(100, pxPerCm * 10)}px` }}
                >
                  {Array.from({ length: 101 }).map((_, mm) => {
                    const isCm = mm % 10 === 0;
                    const is5mm = mm % 5 === 0 && !isCm;
                    return (
                      <div
                        key={mm}
                        className="absolute top-0"
                        style={{ left: `${(mm / 10) * pxPerCm}px` }}
                      >
                        <div
                          className={`${
                            isCm
                              ? 'h-7 w-[1.5px] bg-slate-800 dark:bg-slate-100'
                              : is5mm
                              ? 'h-4.5 w-px bg-slate-500 dark:bg-slate-400'
                              : 'h-2.5 w-px bg-slate-300 dark:bg-slate-600'
                          }`}
                        />
                        {isCm && (
                          <span className="absolute top-8 -translate-x-1/2 text-[11px] font-mono font-bold tabular-nums text-slate-700 dark:text-slate-200">
                            {mm / 10}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mt-1">
                  ↑ 実寸 0cm 〜 10cm スケール
                </div>
              </div>
            </div>
          )}

          {/* Method 3: Credit / IC Card */}
          {calibMethod === 'card' && (
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-200 dark:border-slate-700/80 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                クレジットカード・交通系ICカード・マイナンバーカード・運転免許証（国際規格 <strong>横 85.60mm × 縦 53.98mm</strong>）を画面の枠に重ねて、ぴったりの大きさになるよう調節してください。
              </p>
              <div className="overflow-x-auto py-2">
                <div
                  className="rounded-xl border-2 border-emerald-600 dark:border-emerald-400 bg-emerald-500/10 dark:bg-emerald-400/10 flex flex-col justify-between p-3 select-none shadow-inner"
                  style={{
                    width: `${8.56 * pxPerCm}px`,
                    height: `${5.398 * pxPerCm}px`,
                  }}
                >
                  <div className="flex justify-between items-center text-[11px] font-bold text-emerald-800 dark:text-emerald-200 tabular-nums">
                    <span>IC / クレジットカード実寸枠</span>
                    <span>8.56 cm</span>
                  </div>
                  <div className="w-8 h-6 rounded bg-amber-400/70 border border-amber-500/60" />
                  <div className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 tabular-nums">
                    85.60 mm × 53.98 mm
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Method 4: Japanese Coins */}
          {calibMethod === 'coin' && (
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-200 dark:border-slate-700/80 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  硬貨を画面の円の上に直接置いて、外周がぴったり重なるように調節してください（スマホに最適）。
                </p>
                <div className="flex gap-1.5">
                  {[
                    { id: '100yen', label: '100円玉 (22.6mm)' },
                    { id: '10yen', label: '10円玉 (23.5mm)' },
                    { id: '500yen', label: '500円玉 (26.5mm)' },
                  ].map(c => (
                    <button
                      key={c.id}
                      onClick={() => setCoinType(c.id as '100yen' | '10yen' | '500yen')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer tabular-nums ${
                        coinType === c.id
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-center py-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700">
                <div
                  className="rounded-full border-2 border-emerald-600 dark:border-emerald-400 bg-emerald-500/15 flex items-center justify-center text-[11px] font-mono font-bold text-emerald-800 dark:text-emerald-200 tabular-nums select-none"
                  style={{
                    width: `${coinDiameterCm * pxPerCm}px`,
                    height: `${coinDiameterCm * pxPerCm}px`,
                  }}
                >
                  {(coinDiameterCm * 10).toFixed(1)}mm
                </div>
              </div>
            </div>
          )}

          {/* Shared Fine-Tuning Slider for pxPerCm */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
              1cmの画面サイズ微調整:
            </span>
            <div className="flex items-center gap-2 flex-1">
              <button
                onClick={() => applyPxPerCm(pxPerCm - 0.2)}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                title="少し小さくする"
              >
                <Minus size={16} />
              </button>
              <input
                type="range"
                min="20"
                max="110"
                step="0.1"
                value={pxPerCm}
                onChange={e => applyPxPerCm(parseFloat(e.target.value))}
                className="flex-1 accent-emerald-600 cursor-pointer h-2"
              />
              <button
                onClick={() => applyPxPerCm(pxPerCm + 0.2)}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                title="少し大きくする"
              >
                <Plus size={16} />
              </button>
            </div>
            <div className="flex items-center justify-between sm:justify-end gap-2">
              <span className="text-xs font-mono font-bold tabular-nums text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-3 py-2 rounded-lg">
                1cm = {pxPerCm.toFixed(1)}px ({Math.round(pxPerCm * 2.54)} PPI)
              </span>
              <button
                onClick={() => applyPxPerCm(DEFAULT_CSS_PX_PER_CM, false)}
                className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                初期値に戻す
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Workspace: Responsive Split on PC, Clean Stack on Smartphone */}
      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 ${isFullscreen ? 'flex-1 min-h-0' : ''}`}>
        {/* Measurement Viewport (Left/Main 8 cols on PC) */}
        <div className="lg:col-span-8 flex flex-col gap-3 min-w-0">
          {/* Quick Canvas Toolbar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-2.5 sm:p-3 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shadow-sm">
            {/* Edge Orientation Selector */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl overflow-x-auto max-w-full no-scrollbar">
              {[
                { id: 'top', label: '上端合わせ' },
                { id: 'bottom', label: '下端合わせ' },
                { id: 'left', label: '左端合わせ' },
                { id: 'right', label: '右端合わせ' },
                { id: 'center', label: '同心円' },
              ].map(edge => (
                <button
                  key={edge.id}
                  onClick={() => {
                    setAnchorEdge(edge.id as AnchorEdge);
                    setPanOffset({ x: 0, y: 0 });
                  }}
                  className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    anchorEdge === edge.id
                      ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {edge.label}
                </button>
              ))}
            </div>

            {/* Grid, Offset Reset, Fullscreen */}
            <div className="flex items-center gap-1.5 ml-auto">
              <button
                onClick={() => setShowGrid(!showGrid)}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  showGrid
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                }`}
                title="実寸1cm方眼グリッドの表示切替"
              >
                {showGrid ? <Eye size={14} /> : <EyeOff size={14} />}
                <span>1cm方眼</span>
              </button>

              {(panOffset.x !== 0 || panOffset.y !== 0) && (
                <button
                  onClick={() => setPanOffset({ x: 0, y: 0 })}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="基準点の位置をリセット"
                >
                  <RotateCcw size={13} />
                  <span>位置リセット</span>
                </button>
              )}

              {isFullscreen && (
                <button
                  onClick={toggleFullscreen}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Minimize2 size={14} />
                  <span>全画面終了</span>
                </button>
              )}
            </div>
          </div>

          {/* Interactive 1:1 Physical Measurement Canvas */}
          <div
            ref={viewportRef}
            className={`relative w-full rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-950 border-2 border-slate-300 dark:border-slate-800 shadow-inner overflow-hidden select-none ${
              isFullscreen ? 'flex-1 min-h-[360px]' : 'h-[360px] sm:h-[460px] md:h-[540px]'
            }`}
          >
            <svg
              width={canvasSize.width}
              height={canvasSize.height}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              className={`w-full h-full block touch-none ${
                isDraggingCanvas ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              <defs>
                {/* 5mm Sub-Grid and 1cm Physical Grid */}
                <pattern
                  id="radius-subgrid-5mm"
                  width={pxPerCm / 2}
                  height={pxPerCm / 2}
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d={`M ${pxPerCm / 2} 0 L 0 0 0 ${pxPerCm / 2}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="0.5"
                    className="text-slate-200/70 dark:text-slate-800/70"
                  />
                </pattern>
                <pattern
                  id="radius-grid-1cm"
                  width={pxPerCm}
                  height={pxPerCm}
                  patternUnits="userSpaceOnUse"
                >
                  <rect width={pxPerCm} height={pxPerCm} fill="url(#radius-subgrid-5mm)" />
                  <path
                    d={`M ${pxPerCm} 0 L 0 0 0 ${pxPerCm}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1"
                    className="text-slate-300/80 dark:text-slate-800"
                  />
                </pattern>
              </defs>

              {/* Background 1cm Grid */}
              {showGrid && (
                <rect
                  x="0"
                  y="0"
                  width={canvasSize.width}
                  height={canvasSize.height}
                  fill="url(#radius-grid-1cm)"
                />
              )}

              {/* Center Guide Crosshair passing through Vertex */}
              <line
                x1={vertex.x}
                y1={0}
                x2={vertex.x}
                y2={canvasSize.height}
                stroke="currentColor"
                strokeDasharray="4 4"
                strokeWidth="1"
                className="text-slate-300 dark:text-slate-700"
              />
              <line
                x1={0}
                y1={vertex.y}
                x2={canvasSize.width}
                y2={vertex.y}
                stroke="currentColor"
                strokeDasharray="4 4"
                strokeWidth="1"
                className="text-slate-300 dark:text-slate-700"
              />

              {/* Reference Comparison Arcs (10cm, 75cm, etc.) */}
              {visibleReferenceRadii.map(refR => {
                // Skip if practically identical to active target radius
                if (Math.abs(refR - radiusCm) < 0.05) return null;
                const geom = buildArcGeometry(refR);
                const isHighlightPreset = refR === 10 || refR === 75;

                return (
                  <g
                    key={`ref-${refR}`}
                    onClick={e => {
                      e.stopPropagation();
                      updateRadius(refR);
                    }}
                    className="cursor-pointer group"
                  >
                    {geom.isFullCircle ? (
                      <>
                        {/* Invisible wider hit stroke for easy clicking/tapping */}
                        <circle
                          data-clickable-arc="true"
                          cx={geom.cx}
                          cy={geom.cy}
                          r={geom.rPx}
                          fill="none"
                          stroke="transparent"
                          strokeWidth="14"
                        />
                        <circle
                          data-clickable-arc="true"
                          cx={geom.cx}
                          cy={geom.cy}
                          r={geom.rPx}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={isHighlightPreset ? 1.6 : 1.15}
                          strokeDasharray={isHighlightPreset ? '6 3' : '3 3'}
                          className={
                            isHighlightPreset
                              ? 'text-indigo-500/80 dark:text-indigo-400/80 group-hover:text-indigo-600'
                              : 'text-slate-400/75 dark:text-slate-500/80 group-hover:text-indigo-500'
                          }
                        />
                      </>
                    ) : (
                      <>
                        <path
                          data-clickable-arc="true"
                          d={geom.pathD}
                          fill="none"
                          stroke="transparent"
                          strokeWidth="14"
                        />
                        <path
                          data-clickable-arc="true"
                          d={geom.pathD}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={isHighlightPreset ? 1.6 : 1.15}
                          strokeDasharray={isHighlightPreset ? '6 3' : '3 3'}
                          className={
                            isHighlightPreset
                              ? 'text-indigo-500/80 dark:text-indigo-400/80 group-hover:text-indigo-600'
                              : 'text-slate-400/75 dark:text-slate-500/80 group-hover:text-indigo-500'
                          }
                        />
                      </>
                    )}

                    {/* Reference Radius Label Tag */}
                    <g
                      transform={`translate(${geom.labelPos.x}, ${geom.labelPos.y})`}
                      data-clickable-arc="true"
                    >
                      <rect
                        data-clickable-arc="true"
                        x="-4"
                        y="-11"
                        width={refR >= 100 ? 52 : 44}
                        height="16"
                        rx="4"
                        className={
                          isHighlightPreset
                            ? 'fill-indigo-50/95 dark:fill-indigo-950/95 stroke-indigo-300 dark:stroke-indigo-700'
                            : 'fill-white/90 dark:fill-slate-900/90 stroke-slate-300 dark:stroke-slate-700'
                        }
                        strokeWidth="0.8"
                      />
                      <text
                        data-clickable-arc="true"
                        x="0"
                        y="0"
                        className={`text-[10px] font-mono font-bold select-none ${
                          isHighlightPreset
                            ? 'fill-indigo-700 dark:fill-indigo-300'
                            : 'fill-slate-600 dark:fill-slate-400'
                        }`}
                      >
                        R{refR}cm
                      </text>
                    </g>
                  </g>
                );
              })}

              {/* Active User Target Arc (Manual Fine-Tuned Radius) */}
              <g className="pointer-events-none">
                {targetGeom.isFullCircle ? (
                  <>
                    {fillTargetArea && (
                      <circle
                        cx={targetGeom.cx}
                        cy={targetGeom.cy}
                        r={targetGeom.rPx}
                        className="fill-emerald-500/10 dark:fill-emerald-400/10"
                      />
                    )}
                    <circle
                      cx={targetGeom.cx}
                      cy={targetGeom.cy}
                      r={targetGeom.rPx}
                      fill="none"
                      strokeWidth={strokeWidth}
                      className="stroke-emerald-600 dark:stroke-emerald-400"
                    />
                  </>
                ) : (
                  <>
                    {fillTargetArea && targetGeom.closedD && (
                      <path
                        d={targetGeom.closedD}
                        className="fill-emerald-500/10 dark:fill-emerald-400/10"
                      />
                    )}
                    <path
                      d={targetGeom.pathD}
                      fill="none"
                      strokeWidth={strokeWidth}
                      strokeLinecap="round"
                      className="stroke-emerald-600 dark:stroke-emerald-400"
                    />
                  </>
                )}

                {/* Tangent Vertex Anchor Marker */}
                <circle
                  cx={vertex.x}
                  cy={vertex.y}
                  r="4.5"
                  className="fill-emerald-600 dark:fill-emerald-400 stroke-white dark:stroke-slate-950"
                  strokeWidth="1.5"
                />
              </g>

              {/* Top Physical Millimeter / Centimeter Ruler Bar */}
              <g className="pointer-events-none">
                <rect
                  x="0"
                  y="0"
                  width={canvasSize.width}
                  height="22"
                  className="fill-slate-100/90 dark:fill-slate-900/90"
                />
                {horizontalTicks.map((t, idx) => (
                  <g key={`ht-${idx}`} transform={`translate(${t.pos}, 0)`}>
                    <line
                      x1="0"
                      y1="0"
                      x2="0"
                      y2={t.isCm ? 11 : t.is5mm ? 7 : 4}
                      stroke="currentColor"
                      strokeWidth={t.isCm ? 1.2 : 0.7}
                      className={
                        t.isCm
                          ? 'text-slate-700 dark:text-slate-200'
                          : 'text-slate-400 dark:text-slate-600'
                      }
                    />
                    {t.isCm && t.cmNum > 0 && (
                      <text
                        x="2"
                        y="19"
                        className="text-[9px] font-mono font-bold fill-slate-600 dark:fill-slate-300"
                      >
                        {t.cmNum}
                      </text>
                    )}
                  </g>
                ))}
              </g>

              {/* Left Physical Millimeter / Centimeter Ruler Bar */}
              <g className="pointer-events-none">
                <rect
                  x="0"
                  y="22"
                  width="22"
                  height={Math.max(0, canvasSize.height - 22)}
                  className="fill-slate-100/90 dark:fill-slate-900/90"
                />
                {verticalTicks.map((t, idx) => (
                  <g key={`vt-${idx}`} transform={`translate(0, ${t.pos})`}>
                    <line
                      x1="0"
                      y1="0"
                      x2={t.isCm ? 11 : t.is5mm ? 7 : 4}
                      y2="0"
                      stroke="currentColor"
                      strokeWidth={t.isCm ? 1.2 : 0.7}
                      className={
                        t.isCm
                          ? 'text-slate-700 dark:text-slate-200'
                          : 'text-slate-400 dark:text-slate-600'
                      }
                    />
                    {t.isCm && t.cmNum > 0 && (
                      <text
                        x="12"
                        y="3"
                        className="text-[9px] font-mono font-bold fill-slate-600 dark:fill-slate-300"
                      >
                        {t.cmNum}
                      </text>
                    )}
                  </g>
                ))}
                {/* Origin Unit Label */}
                <rect x="0" y="0" width="22" height="22" className="fill-slate-200 dark:fill-slate-800" />
                <text x="3" y="14" className="text-[8px] font-mono font-bold fill-slate-600 dark:fill-slate-300">
                  cm
                </text>
              </g>
            </svg>

            {/* Bottom-Left Physical 1cm Verification Badge (True 1cm x 1cm box + scale bar) */}
            <div className="absolute bottom-3 left-7 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 shadow-sm pointer-events-none flex items-center gap-3">
              <div className="flex flex-col items-center">
                <div
                  className="border-2 border-emerald-600 dark:border-emerald-400 bg-emerald-500/15 flex items-center justify-center text-[9px] font-mono font-bold text-emerald-800 dark:text-emerald-200 tabular-nums"
                  style={{
                    width: `${pxPerCm}px`,
                    height: `${pxPerCm}px`,
                  }}
                >
                  1cm
                </div>
              </div>
              <div className="text-[11px] leading-tight">
                <div className="font-bold text-slate-800 dark:text-slate-100">実寸 1cm 確認枠</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  ズレがある場合は「1cm実寸補正」へ
                </div>
              </div>
            </div>

            {/* Top-Right Active Radius Live Readout Overlay */}
            <div className="absolute top-8 right-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-emerald-300 dark:border-emerald-800 rounded-xl px-3.5 py-2 shadow-md pointer-events-none text-right">
              <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                現在の測定半径 (R)
              </div>
              <div className="text-xl sm:text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white leading-tight">
                {radiusCm.toFixed(2)} <span className="text-xs font-bold text-slate-500">cm</span>
              </div>
              <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {metrics.radiusMm.toFixed(1)} mm ({Math.round(metrics.radiusMm)}R)
              </div>
            </div>

            {/* Subtle Drag Hint */}
            <div className="hidden sm:flex absolute bottom-3 right-3 items-center gap-1 text-[10px] text-slate-400 dark:text-slate-500 bg-white/80 dark:bg-slate-900/80 px-2.5 py-1 rounded-lg pointer-events-none">
              <Move size={11} />
              <span>ドラッグで基準点を移動・比較弧クリックで選択</span>
            </div>
          </div>

          {/* Step 1 Quick Preset Bar: One-tap jump to 10cm, 75cm, etc. */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 sm:p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-md bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-[11px] font-black">
                  1
                </span>
                目視でだいたいの弧を絞り込む（タップでその半径にセット）
              </span>

              {/* Preset Group Switcher */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[11px] font-bold">
                {[
                  { id: 'small', label: '小物 (0.5〜15cm)' },
                  { id: 'standard', label: '標準 (2〜150cm)' },
                  { id: 'large', label: '大型 (25〜300cm)' },
                ].map(g => (
                  <button
                    key={g.id}
                    onClick={() => setPresetGroup(g.id as PresetGroup)}
                    className={`px-2 py-1 rounded-md transition-all cursor-pointer whitespace-nowrap ${
                      presetGroup === g.id
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PRESET_RADII[presetGroup].map(r => {
                const isSelected = Math.abs(radiusCm - r) < 0.01;
                return (
                  <button
                    key={r}
                    onClick={() => updateRadius(r)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-mono font-bold tabular-nums border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : r === 10 || r === 75
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/50'
                        : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {r}cm
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Step 2 Manual Fine-Tuning Panel (Right 4 cols on PC) */}
        <div className="lg:col-span-4 flex flex-col gap-4 min-w-0">
          {/* Manual Precision Controls Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-[11px] font-black">
                  2
                </span>
                手動で数値を微調整して合わせる
              </h3>
              <Sliders size={16} className="text-emerald-600 dark:text-emerald-400" />
            </div>

            {/* Direct Number Input */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700/80">
              <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                半径 R を直接数値入力 (0.1 〜 500 cm)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="500"
                  value={radiusInput}
                  onChange={e => handleRadiusInputChange(e.target.value)}
                  onBlur={handleRadiusInputBlur}
                  className="flex-1 min-h-[48px] bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 focus:border-emerald-500 dark:focus:border-emerald-400 rounded-xl px-3 text-2xl font-black font-mono tabular-nums text-center text-slate-900 dark:text-white outline-none transition-colors"
                />
                <span className="text-base font-extrabold text-slate-600 dark:text-slate-300 pr-1">
                  cm
                </span>
              </div>
            </div>

            {/* Step Adjustment Buttons (Coarse & Fine) */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                ステップ微調整ボタン
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { delta: -5, label: '-5' },
                  { delta: -1, label: '-1' },
                  { delta: -0.1, label: '-0.1' },
                  { delta: -0.05, label: '-0.05' },
                ].map(btn => (
                  <button
                    key={btn.label}
                    onClick={() => updateRadius(radiusCm + btn.delta)}
                    className="min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-300 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold tabular-nums transition-colors cursor-pointer"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { delta: 0.05, label: '+0.05' },
                  { delta: 0.1, label: '+0.1' },
                  { delta: 1, label: '+1' },
                  { delta: 5, label: '+5' },
                ].map(btn => (
                  <button
                    key={btn.label}
                    onClick={() => updateRadius(radiusCm + btn.delta)}
                    className="min-h-[44px] rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 text-xs font-mono font-bold tabular-nums transition-colors cursor-pointer"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Range-Adaptive Smooth Slider */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  スライダー範囲切替
                </span>
                <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[10px] font-bold">
                  {[
                    { id: 'small', label: '〜20cm' },
                    { id: 'medium', label: '〜100cm' },
                    { id: 'large', label: '〜300cm' },
                  ].map(sc => (
                    <button
                      key={sc.id}
                      onClick={() => setSliderScale(sc.id as SliderScale)}
                      className={`px-2 py-1 rounded-md cursor-pointer transition-all tabular-nums ${
                        sliderScale === sc.id
                          ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="range"
                min={sliderConfig.min}
                max={sliderConfig.max}
                step={sliderConfig.step}
                value={Math.max(sliderConfig.min, Math.min(sliderConfig.max, radiusCm))}
                onChange={e => updateRadius(parseFloat(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer h-2.5"
              />
              <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400">
                <span>{sliderConfig.min}cm</span>
                <span>{sliderConfig.label}</span>
                <span>{sliderConfig.max}cm</span>
              </div>
            </div>

            {/* Display Options for Easier Visual Matching */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                  比較ガイド弧（点線）の表示モード
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'all', label: 'すべて表示' },
                    { id: 'nearby', label: '前後のみ' },
                    { id: 'none', label: '測定弧のみ' },
                  ].map(m => (
                    <button
                      key={m.id}
                      onClick={() => setRefDisplayMode(m.id as RefDisplayMode)}
                      className={`min-h-[38px] px-2 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        refDisplayMode === m.id
                          ? 'bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-100'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">線の太さ:</span>
                  {[1, 2, 3].map(w => (
                    <button
                      key={w}
                      onClick={() => setStrokeWidth(w)}
                      className={`w-8 h-8 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                        strokeWidth === w
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => setFillTargetArea(!fillTargetArea)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                    fillTargetArea
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  内側塗り {fillTargetArea ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          </div>

          {/* Geometric Details & Quick Memo Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <h4 className="text-xs font-extrabold text-slate-700 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
              <Info size={14} className="text-emerald-600 dark:text-emerald-400" />
              詳細データ・記録メモ
            </h4>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block font-bold">直径 (2R)</span>
                <span className="font-mono font-black text-sm text-slate-800 dark:text-slate-100 tabular-nums">
                  {metrics.diameterCm.toFixed(2)} cm
                </span>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block font-bold">
                  幅{metrics.chordCm.toFixed(1)}cmでの膨らみ(矢高)
                </span>
                <span className="font-mono font-black text-sm text-slate-800 dark:text-slate-100 tabular-nums">
                  {metrics.sagittaMm.toFixed(2)} mm
                </span>
              </div>
            </div>

            {/* Pin / Save Memo */}
            <div className="flex gap-2">
              <input
                type="text"
                value={memoNote}
                onChange={e => setMemoNote(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') handleSaveMeasurement();
                }}
                placeholder="対象物メモ (例: マグカップ、机の角)"
                className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500"
              />
              <button
                onClick={handleSaveMeasurement}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  justSaved
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 dark:bg-emerald-600 text-white hover:opacity-90'
                }`}
              >
                {justSaved ? <Check size={14} /> : <Bookmark size={14} />}
                <span>{justSaved ? '記録済' : '記録'}</span>
              </button>
            </div>

            {savedList.length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {savedList.map(item => (
                  <div
                    key={item.id}
                    onClick={() => updateRadius(item.radiusCm)}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 border border-slate-200/70 dark:border-slate-700/70 cursor-pointer transition-colors text-xs"
                  >
                    <div className="min-w-0 flex-1 truncate">
                      <span className="font-mono font-black text-emerald-700 dark:text-emerald-400 tabular-nums mr-2">
                        R={item.radiusCm}cm
                      </span>
                      <span className="text-slate-600 dark:text-slate-300 truncate">{item.note}</span>
                    </div>
                    <button
                      onClick={e => {
                        e.stopPropagation();
                        handleDeleteSaved(item.id);
                      }}
                      className="p-1 text-slate-400 hover:text-red-500 ml-1 shrink-0 cursor-pointer"
                      title="削除"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RadiusMeasurer;
