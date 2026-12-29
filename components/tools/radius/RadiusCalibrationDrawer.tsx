import React from 'react';
import {
  Ruler,
  Plus,
  Minus,
  CreditCard,
  Monitor,
  Smartphone,
} from 'lucide-react';
import {
  CalibrationMethod,
  CoinType,
  DEFAULT_CSS_PX_PER_CM,
  SCREEN_INCH_PRESETS,
  getCoinDiameterCm,
} from './radiusGeometry';

interface RadiusCalibrationDrawerProps {
  pxPerCm: number;
  calibMethod: CalibrationMethod;
  diagonalInches: string;
  coinType: CoinType;
  onClose: () => void;
  onSetCalibMethod: (method: CalibrationMethod) => void;
  onSetDiagonalInches: (inches: string) => void;
  onSetCoinType: (coin: CoinType) => void;
  onCalculateFromScreenInches: (inches: number) => void;
  onApplyPxPerCm: (val: number, markCalibrated?: boolean) => void;
}

const RadiusCalibrationDrawer: React.FC<RadiusCalibrationDrawerProps> = ({
  pxPerCm,
  calibMethod,
  diagonalInches,
  coinType,
  onClose,
  onSetCalibMethod,
  onSetDiagonalInches,
  onSetCoinType,
  onCalculateFromScreenInches,
  onApplyPxPerCm,
}) => {
  const coinDiameterCm = getCoinDiameterCm(coinType);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-emerald-500/50 shadow-md space-y-3.5 animate-fade-in">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
          <Ruler size={16} className="text-emerald-600 dark:text-emerald-400" />
          実寸 1cm 補正
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-1.5 min-h-[34px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
        >
          完了
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {[
          { id: 'screen', label: '画面インチ', icon: <Monitor size={14} /> },
          { id: 'ruler', label: '定規', icon: <Ruler size={14} /> },
          { id: 'card', label: 'カード', icon: <CreditCard size={14} /> },
          { id: 'coin', label: '硬貨', icon: <Smartphone size={14} /> },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSetCalibMethod(tab.id as CalibrationMethod)}
            className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 border transition-all cursor-pointer ${
              calibMethod === tab.id
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            {tab.icon}
            <span className="truncate">{tab.label}</span>
          </button>
        ))}
      </div>

      {calibMethod === 'screen' && (
        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-200 dark:border-slate-700/80 space-y-4">
          <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            お使いのPCモニターやスマホの<strong>画面サイズ（対角インチ）</strong>を選ぶだけで、現在の画面解像度（
            <span className="font-mono tabular-nums">
              {window.screen.width}×{window.screen.height}
            </span>
            ）から実寸1cmを自動計算します（定規不要）。
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SCREEN_INCH_PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => {
                  onSetDiagonalInches(String(p.inches));
                  onCalculateFromScreenInches(p.inches);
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
                onChange={(e) => onSetDiagonalInches(e.target.value)}
                className="w-24 min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-bold font-mono tabular-nums text-center text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500"
              />
              <span className="text-xs font-bold text-slate-500">インチ</span>
              <button
                onClick={() => onCalculateFromScreenInches(parseFloat(diagonalInches))}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-slate-800 dark:bg-emerald-600 text-white text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                計算して適用
              </button>
            </div>
          </div>
        </div>
      )}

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
              ].map((c) => (
                <button
                  key={c.id}
                  onClick={() => onSetCoinType(c.id as CoinType)}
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

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
          1cmの画面サイズ微調整:
        </span>
        <div className="flex items-center gap-2 flex-1">
          <button
            onClick={() => onApplyPxPerCm(pxPerCm - 0.2)}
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
            onChange={(e) => onApplyPxPerCm(parseFloat(e.target.value))}
            className="flex-1 accent-emerald-600 cursor-pointer h-2"
          />
          <button
            onClick={() => onApplyPxPerCm(pxPerCm + 0.2)}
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
            onClick={() => onApplyPxPerCm(DEFAULT_CSS_PX_PER_CM, false)}
            className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            初期値に戻す
          </button>
        </div>
      </div>
    </div>
  );
};

export default RadiusCalibrationDrawer;
