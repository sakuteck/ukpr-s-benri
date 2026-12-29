import React from 'react';
import {
  Bookmark,
  Trash2,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  PRESET_RADII,
  PresetGroup,
  RefDisplayMode,
  SavedMeasurement,
  SliderScale,
  getSliderConfig,
} from './radiusGeometry';

interface RadiusControlPanelProps {
  radiusCm: number;
  radiusInput: string;
  sliderScale: SliderScale;
  presetGroup: PresetGroup;
  refDisplayMode: RefDisplayMode;
  strokeWidth: number;
  fillTargetArea: boolean;
  showDetails: boolean;
  metrics: {
    diameterCm: number;
    radiusMm: number;
    chordCm: number;
    sagittaMm: number;
  };
  memoNote: string;
  justSaved: boolean;
  savedList: SavedMeasurement[];
  onRadiusInputChange: (raw: string) => void;
  onRadiusInputBlur: () => void;
  onUpdateRadius: (val: number) => void;
  onSelectScale: (scale: SliderScale, presetGroup: PresetGroup) => void;
  onToggleDetails: () => void;
  onSetRefDisplayMode: (mode: RefDisplayMode) => void;
  onSetStrokeWidth: (w: number) => void;
  onToggleFillTargetArea: () => void;
  onSetMemoNote: (note: string) => void;
  onSaveMeasurement: () => void;
  onDeleteSaved: (id: string) => void;
}

const RadiusControlPanel: React.FC<RadiusControlPanelProps> = ({
  radiusCm,
  radiusInput,
  sliderScale,
  presetGroup,
  refDisplayMode,
  strokeWidth,
  fillTargetArea,
  showDetails,
  metrics,
  memoNote,
  justSaved,
  savedList,
  onRadiusInputChange,
  onRadiusInputBlur,
  onUpdateRadius,
  onSelectScale,
  onToggleDetails,
  onSetRefDisplayMode,
  onSetStrokeWidth,
  onToggleFillTargetArea,
  onSetMemoNote,
  onSaveMeasurement,
  onDeleteSaved,
}) => {
  const sliderConfig = getSliderConfig(sliderScale);

  return (
    <div className="lg:col-span-4 flex flex-col gap-3 min-w-0">
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/60 p-2 rounded-xl border border-slate-200 dark:border-slate-700/80">
          <span className="text-xs font-black text-emerald-700 dark:text-emerald-400 pl-1.5">R</span>
          <input
            type="number"
            step="0.1"
            min="0.1"
            max="500"
            value={radiusInput}
            onChange={(e) => onRadiusInputChange(e.target.value)}
            onBlur={onRadiusInputBlur}
            className="flex-1 min-h-[42px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-emerald-500 rounded-lg px-2 text-2xl font-black font-mono tabular-nums text-center text-slate-900 dark:text-white outline-none"
          />
          <div className="text-right pr-1.5 leading-tight shrink-0">
            <div className="text-xs font-extrabold text-slate-600 dark:text-slate-300">cm</div>
            <div className="text-[10px] font-mono tabular-nums text-slate-400">{Math.round(metrics.radiusMm)}R</div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {[
            { delta: -1, label: '-1' },
            { delta: -0.1, label: '-0.1' },
            { delta: 0.1, label: '+0.1' },
            { delta: 1, label: '+1' },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={() => onUpdateRadius(radiusCm + btn.delta)}
              className={`min-h-[40px] rounded-xl text-xs font-mono font-bold tabular-nums border transition-colors cursor-pointer ${
                btn.delta < 0
                  ? 'bg-slate-50 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  : 'bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/80'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[11px] font-bold">
            {[
              { sc: 'small' as SliderScale, pg: 'small' as PresetGroup, label: '〜20cm' },
              { sc: 'medium' as SliderScale, pg: 'standard' as PresetGroup, label: '〜100cm' },
              { sc: 'large' as SliderScale, pg: 'large' as PresetGroup, label: '〜300cm' },
            ].map((item) => (
              <button
                key={item.sc}
                type="button"
                onClick={() => onSelectScale(item.sc, item.pg)}
                className={`py-1.5 rounded-md cursor-pointer transition-all tabular-nums ${
                  sliderScale === item.sc
                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <input
            type="range"
            min={sliderConfig.min}
            max={sliderConfig.max}
            step={sliderConfig.step}
            value={Math.max(sliderConfig.min, Math.min(sliderConfig.max, radiusCm))}
            onChange={(e) => onUpdateRadius(parseFloat(e.target.value))}
            className="w-full accent-emerald-600 cursor-pointer h-2.5"
          />

          <div className="flex flex-wrap gap-1.5">
            {PRESET_RADII[presetGroup].map((r) => {
              const isSelected = Math.abs(radiusCm - r) < 0.01;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => onUpdateRadius(r)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-mono font-bold tabular-nums border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {r}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onToggleDetails}
            className="w-full min-h-[36px] flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <span>詳細・履歴 {savedList.length > 0 ? `(${savedList.length})` : ''}</span>
            {showDetails ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {showDetails && (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-3 gap-1">
                {[
                  { id: 'all', label: 'すべて' },
                  { id: 'nearby', label: '前後のみ' },
                  { id: 'none', label: 'なし' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSetRefDisplayMode(m.id as RefDisplayMode)}
                    className={`min-h-[34px] px-2 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                      refDisplayMode === m.id
                        ? 'bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-100'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-bold text-slate-500 mr-1">線幅</span>
                  {[1, 2, 3].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onSetStrokeWidth(w)}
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
                  type="button"
                  onClick={onToggleFillTargetArea}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                    fillTargetArea
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  塗り {fillTargetArea ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-slate-50 dark:bg-slate-800/60 p-2 rounded-lg">
                  <span className="text-[10px] text-slate-400 block">直径</span>
                  <span className="font-mono font-black text-slate-800 dark:text-slate-100 tabular-nums">
                    {metrics.diameterCm.toFixed(2)} cm
                  </span>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/60 p-2 rounded-lg">
                  <span className="text-[10px] text-slate-400 block">矢高 ({metrics.chordCm.toFixed(1)}cm)</span>
                  <span className="font-mono font-black text-slate-800 dark:text-slate-100 tabular-nums">
                    {metrics.sagittaMm.toFixed(2)} mm
                  </span>
                </div>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={memoNote}
                  onChange={(e) => onSetMemoNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onSaveMeasurement();
                  }}
                  placeholder="メモ (例: マグカップ)"
                  className="flex-1 min-h-[38px] px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={onSaveMeasurement}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                    justSaved ? 'bg-emerald-600 text-white' : 'bg-slate-800 dark:bg-emerald-600 text-white'
                  }`}
                >
                  {justSaved ? <Check size={13} /> : <Bookmark size={13} />}
                  <span>{justSaved ? '済' : '記録'}</span>
                </button>
              </div>

              {savedList.length > 0 && (
                <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                  {savedList.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => onUpdateRadius(item.radiusCm)}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 border border-slate-200/70 dark:border-slate-700/70 cursor-pointer text-xs"
                    >
                      <div className="min-w-0 flex-1 truncate">
                        <span className="font-mono font-black text-emerald-700 dark:text-emerald-400 tabular-nums mr-1.5">
                          R{item.radiusCm}
                        </span>
                        <span className="text-slate-600 dark:text-slate-300 truncate">{item.note}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSaved(item.id);
                        }}
                        className="p-1 text-slate-400 hover:text-red-500 shrink-0 cursor-pointer"
                        title="削除"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RadiusControlPanel;
