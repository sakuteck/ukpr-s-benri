import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Ruler,
  Maximize2,
  Minimize2,
  RotateCcw,
  Eye,
  EyeOff,
  Compass,
} from 'lucide-react';
import {
  AnchorEdge,
  CalibrationMethod,
  CoinType,
  DEFAULT_CSS_PX_PER_CM,
  PRESET_RADII,
  PresetGroup,
  RefDisplayMode,
  STORAGE_KEY_CALIBRATED,
  STORAGE_KEY_PX_PER_CM,
  STORAGE_KEY_SAVED,
  SavedMeasurement,
  SliderScale,
  buildArcGeometry,
  buildRulerTicks,
  computeRadiusMetrics,
  computeVertexPosition,
} from './radius/radiusGeometry';
import RadiusCalibrationDrawer from './radius/RadiusCalibrationDrawer';
import RadiusControlPanel from './radius/RadiusControlPanel';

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
  const [coinType, setCoinType] = useState<CoinType>('100yen');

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
  const [showDetails, setShowDetails] = useState<boolean>(false);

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

  const applyPxPerCm = (val: number, markCalibrated = true) => {
    const clamped = Math.round(Math.max(15, Math.min(150, val)) * 100) / 100;
    setPxPerCm(clamped);
    localStorage.setItem(STORAGE_KEY_PX_PER_CM, String(clamped));
    if (markCalibrated) {
      setIsCalibrated(true);
      localStorage.setItem(STORAGE_KEY_CALIBRATED, 'true');
    }
  };

  const calculateFromScreenInches = (inchesVal: number) => {
    if (!inchesVal || inchesVal <= 1 || inchesVal > 120) return;
    const sw = window.screen.width || window.innerWidth;
    const sh = window.screen.height || window.innerHeight;
    const diagPx = Math.sqrt(sw * sw + sh * sh);
    const diagCm = inchesVal * 2.54;
    applyPxPerCm(diagPx / diagCm, true);
  };

  const updateRadius = (val: number) => {
    const clamped = Math.round(Math.max(0.1, Math.min(500, val)) * 100) / 100;
    setRadiusCm(clamped);
    setRadiusInput(String(clamped));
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
    if (isNaN(num) || num < 0.1) updateRadius(0.1);
    else if (num > 500) updateRadius(500);
    else updateRadius(num);
  };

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
        // Keep smooth state
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [isFullscreen]);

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
    const next = savedList.filter((s) => s.id !== id);
    setSavedList(next);
    localStorage.setItem(STORAGE_KEY_SAVED, JSON.stringify(next));
  };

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

  const vertex = useMemo(
    () => computeVertexPosition(canvasSize, anchorEdge, panOffset, pxPerCm),
    [canvasSize, anchorEdge, panOffset, pxPerCm]
  );

  const visibleReferenceRadii = useMemo(() => {
    if (refDisplayMode === 'none') return [];
    const list = PRESET_RADII[presetGroup];
    if (refDisplayMode === 'all') return list;
    const smaller = list.filter((r) => r < radiusCm - 0.01).slice(-2);
    const larger = list.filter((r) => r > radiusCm + 0.01).slice(0, 2);
    return [...smaller, ...larger];
  }, [presetGroup, refDisplayMode, radiusCm]);

  const metrics = useMemo(() => computeRadiusMetrics(radiusCm), [radiusCm]);
  const horizontalTicks = useMemo(() => buildRulerTicks(canvasSize.width, pxPerCm), [canvasSize.width, pxPerCm]);
  const verticalTicks = useMemo(() => buildRulerTicks(canvasSize.height, pxPerCm), [canvasSize.height, pxPerCm]);

  const targetGeom = useMemo(
    () => buildArcGeometry(radiusCm, pxPerCm, canvasSize, anchorEdge, vertex),
    [radiusCm, pxPerCm, canvasSize, anchorEdge, vertex]
  );

  return (
    <div
      ref={fullscreenContainerRef}
      className={`animate-fade-in ${
        isFullscreen
          ? 'fixed inset-0 z-[9999] bg-slate-50 dark:bg-slate-950 overflow-y-auto p-3 sm:p-5 safe-pt safe-pb safe-pl safe-pr flex flex-col'
          : 'space-y-5'
      }`}
    >
      {!isFullscreen && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl px-4 py-3 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Compass size={20} />
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-800 dark:text-slate-100 truncate">
              目視半径測定機
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsCalibOpen(!isCalibOpen)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer border tabular-nums ${
                isCalibOpen
                  ? 'bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-100'
                  : isCalibrated
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
              }`}
            >
              <Ruler size={15} />
              <span>{isCalibrated ? `補正済 (${pxPerCm.toFixed(0)}px)` : '1cm補正'}</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl font-bold text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
              title="全画面表示"
            >
              <Maximize2 size={15} />
              <span className="hidden sm:inline">全画面</span>
            </button>
          </div>
        </div>
      )}

      {isCalibOpen && (
        <RadiusCalibrationDrawer
          pxPerCm={pxPerCm}
          calibMethod={calibMethod}
          diagonalInches={diagonalInches}
          coinType={coinType}
          onClose={() => setIsCalibOpen(false)}
          onSetCalibMethod={setCalibMethod}
          onSetDiagonalInches={setDiagonalInches}
          onSetCoinType={setCoinType}
          onCalculateFromScreenInches={calculateFromScreenInches}
          onApplyPxPerCm={applyPxPerCm}
        />
      )}

      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 ${isFullscreen ? 'flex-1 min-h-0' : ''}`}>
        <div className="lg:col-span-8 flex flex-col gap-3 min-w-0">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-2 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shadow-sm">
            <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl overflow-x-auto no-scrollbar">
              {[
                { id: 'top', label: '上' },
                { id: 'bottom', label: '下' },
                { id: 'left', label: '左' },
                { id: 'right', label: '右' },
                { id: 'center', label: '中央' },
              ].map((edge) => (
                <button
                  key={edge.id}
                  type="button"
                  onClick={() => {
                    setAnchorEdge(edge.id as AnchorEdge);
                    setPanOffset({ x: 0, y: 0 });
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    anchorEdge === edge.id
                      ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {edge.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowGrid(!showGrid)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold border transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  showGrid
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                }`}
              >
                {showGrid ? <Eye size={13} /> : <EyeOff size={13} />}
                <span>方眼</span>
              </button>

              {(panOffset.x !== 0 || panOffset.y !== 0) && (
                <button
                  type="button"
                  onClick={() => setPanOffset({ x: 0, y: 0 })}
                  className="min-h-[34px] px-2 py-1 rounded-lg text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1 cursor-pointer"
                  title="位置リセット"
                >
                  <RotateCcw size={13} />
                </button>
              )}

              {isFullscreen && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Minimize2 size={13} />
                  <span>終了</span>
                </button>
              )}
            </div>
          </div>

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
                <pattern id="radius-subgrid-5mm" width={pxPerCm / 2} height={pxPerCm / 2} patternUnits="userSpaceOnUse">
                  <path
                    d={`M ${pxPerCm / 2} 0 L 0 0 0 ${pxPerCm / 2}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="0.5"
                    className="text-slate-200/70 dark:text-slate-800/70"
                  />
                </pattern>
                <pattern id="radius-grid-1cm" width={pxPerCm} height={pxPerCm} patternUnits="userSpaceOnUse">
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

              {showGrid && (
                <rect x="0" y="0" width={canvasSize.width} height={canvasSize.height} fill="url(#radius-grid-1cm)" />
              )}

              <line x1={vertex.x} y1={0} x2={vertex.x} y2={canvasSize.height} stroke="currentColor" strokeDasharray="4 4" strokeWidth="1" className="text-slate-300 dark:text-slate-700" />
              <line x1={0} y1={vertex.y} x2={canvasSize.width} y2={vertex.y} stroke="currentColor" strokeDasharray="4 4" strokeWidth="1" className="text-slate-300 dark:text-slate-700" />

              {visibleReferenceRadii.map((refR) => {
                if (Math.abs(refR - radiusCm) < 0.05) return null;
                const geom = buildArcGeometry(refR, pxPerCm, canvasSize, anchorEdge, vertex);
                const isHighlightPreset = refR === 10 || refR === 75;

                return (
                  <g
                    key={`ref-${refR}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      updateRadius(refR);
                    }}
                    className="cursor-pointer group"
                  >
                    {geom.isFullCircle ? (
                      <>
                        <circle data-clickable-arc="true" cx={geom.cx} cy={geom.cy} r={geom.rPx} fill="none" stroke="transparent" strokeWidth="14" />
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
                        <path data-clickable-arc="true" d={geom.pathD} fill="none" stroke="transparent" strokeWidth="14" />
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

                    <g transform={`translate(${geom.labelPos.x}, ${geom.labelPos.y})`} data-clickable-arc="true">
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
                          isHighlightPreset ? 'fill-indigo-700 dark:fill-indigo-300' : 'fill-slate-600 dark:fill-slate-400'
                        }`}
                      >
                        R{refR}cm
                      </text>
                    </g>
                  </g>
                );
              })}

              <g className="pointer-events-none">
                {targetGeom.isFullCircle ? (
                  <>
                    {fillTargetArea && (
                      <circle cx={targetGeom.cx} cy={targetGeom.cy} r={targetGeom.rPx} className="fill-emerald-500/10 dark:fill-emerald-400/10" />
                    )}
                    <circle cx={targetGeom.cx} cy={targetGeom.cy} r={targetGeom.rPx} fill="none" strokeWidth={strokeWidth} className="stroke-emerald-600 dark:stroke-emerald-400" />
                  </>
                ) : (
                  <>
                    {fillTargetArea && targetGeom.closedD && (
                      <path d={targetGeom.closedD} className="fill-emerald-500/10 dark:fill-emerald-400/10" />
                    )}
                    <path d={targetGeom.pathD} fill="none" strokeWidth={strokeWidth} strokeLinecap="round" className="stroke-emerald-600 dark:stroke-emerald-400" />
                  </>
                )}

                <circle cx={vertex.x} cy={vertex.y} r="4.5" className="fill-emerald-600 dark:fill-emerald-400 stroke-white dark:stroke-slate-950" strokeWidth="1.5" />
              </g>

              <g className="pointer-events-none">
                <rect x="0" y="0" width={canvasSize.width} height="22" className="fill-slate-100/90 dark:fill-slate-900/90" />
                {horizontalTicks.map((t, idx) => (
                  <g key={`ht-${idx}`} transform={`translate(${t.pos}, 0)`}>
                    <line
                      x1="0"
                      y1="0"
                      x2="0"
                      y2={t.isCm ? 11 : t.is5mm ? 7 : 4}
                      stroke="currentColor"
                      strokeWidth={t.isCm ? 1.2 : 0.7}
                      className={t.isCm ? 'text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-600'}
                    />
                    {t.isCm && t.cmNum > 0 && (
                      <text x="2" y="19" className="text-[9px] font-mono font-bold fill-slate-600 dark:fill-slate-300">
                        {t.cmNum}
                      </text>
                    )}
                  </g>
                ))}
              </g>

              <g className="pointer-events-none">
                <rect x="0" y="22" width="22" height={Math.max(0, canvasSize.height - 22)} className="fill-slate-100/90 dark:fill-slate-900/90" />
                {verticalTicks.map((t, idx) => (
                  <g key={`vt-${idx}`} transform={`translate(0, ${t.pos})`}>
                    <line
                      x1="0"
                      y1="0"
                      x2={t.isCm ? 11 : t.is5mm ? 7 : 4}
                      y2="0"
                      stroke="currentColor"
                      strokeWidth={t.isCm ? 1.2 : 0.7}
                      className={t.isCm ? 'text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-600'}
                    />
                    {t.isCm && t.cmNum > 0 && (
                      <text x="12" y="3" className="text-[9px] font-mono font-bold fill-slate-600 dark:fill-slate-300">
                        {t.cmNum}
                      </text>
                    )}
                  </g>
                ))}
                <rect x="0" y="0" width="22" height="22" className="fill-slate-200 dark:fill-slate-800" />
                <text x="3" y="14" className="text-[8px] font-mono font-bold fill-slate-600 dark:fill-slate-300">
                  cm
                </text>
              </g>
            </svg>

            <div className="absolute top-7 right-2.5 bg-white/92 dark:bg-slate-900/92 backdrop-blur-sm border border-emerald-300/80 dark:border-emerald-800 rounded-xl px-3 py-1.5 shadow-sm pointer-events-none text-right">
              <div className="text-lg sm:text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white leading-tight">
                R {radiusCm.toFixed(2)} <span className="text-xs font-bold text-slate-500">cm</span>
              </div>
              <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {metrics.radiusMm.toFixed(1)} mm
              </div>
            </div>
          </div>
        </div>

        <RadiusControlPanel
          radiusCm={radiusCm}
          radiusInput={radiusInput}
          sliderScale={sliderScale}
          presetGroup={presetGroup}
          refDisplayMode={refDisplayMode}
          strokeWidth={strokeWidth}
          fillTargetArea={fillTargetArea}
          showDetails={showDetails}
          metrics={metrics}
          memoNote={memoNote}
          justSaved={justSaved}
          savedList={savedList}
          onRadiusInputChange={handleRadiusInputChange}
          onRadiusInputBlur={handleRadiusInputBlur}
          onUpdateRadius={updateRadius}
          onSelectScale={(sc, pg) => {
            setSliderScale(sc);
            setPresetGroup(pg);
          }}
          onToggleDetails={() => setShowDetails((v) => !v)}
          onSetRefDisplayMode={setRefDisplayMode}
          onSetStrokeWidth={setStrokeWidth}
          onToggleFillTargetArea={() => setFillTargetArea((v) => !v)}
          onSetMemoNote={setMemoNote}
          onSaveMeasurement={handleSaveMeasurement}
          onDeleteSaved={handleDeleteSaved}
        />
      </div>
    </div>
  );
};

export default RadiusMeasurer;
