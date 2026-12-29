import React from 'react';
import { Download, Sparkles } from 'lucide-react';

interface SequencePreviewPanelProps {
  canvasSize: number;
  fontSize: number;
  fontFamily: string;
  textColor: string;
  bgColor: string;
  isTransparent: boolean;
  format: 'png' | 'svg';
  previewChar: string;
  currentSequence: string[];
  previewFilenames: string[];
  errorMsg: string | null;
  isGenerating: boolean;
  progress: { current: number; total: number };
  onSetPreviewChar: (c: string) => void;
  onDownloadZip: () => void;
}

const SequencePreviewPanel: React.FC<SequencePreviewPanelProps> = ({
  canvasSize,
  fontSize,
  fontFamily,
  textColor,
  bgColor,
  isTransparent,
  format,
  previewChar,
  currentSequence,
  previewFilenames,
  errorMsg,
  isGenerating,
  progress,
  onSetPreviewChar,
  onDownloadZip,
}) => {
  return (
    <div className="lg:col-span-5 flex flex-col space-y-6">
      <div className="sticky top-6 space-y-6">
        <div className="bg-slate-50 dark:bg-slate-800/50 p-5 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 flex flex-col items-center">
          <div className="w-full flex items-center justify-between mb-4">
            <h3 className="text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
              <Sparkles size={14} className="text-indigo-500 dark:text-indigo-400" /> リアルタイムプレビュー
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
              {canvasSize} × {canvasSize} px
            </span>
          </div>

          <div className="relative border-4 border-white dark:border-slate-700 rounded-3xl overflow-hidden shadow-xl bg-slate-200 dark:bg-slate-900 flex items-center justify-center transition-all w-full max-w-[260px] sm:max-w-[280px] aspect-square mx-auto">
            {isTransparent && (
              <div
                className="absolute inset-0 opacity-20 pointer-events-none"
                style={{
                  backgroundImage: 'radial-gradient(#000 15%, transparent 15%)',
                  backgroundSize: '12px 12px',
                }}
              />
            )}

            <div
              className="w-full h-full flex items-center justify-center select-none"
              style={{
                backgroundColor: isTransparent ? 'transparent' : bgColor,
                color: textColor,
                fontFamily: fontFamily,
                fontSize: `min(${(fontSize / canvasSize) * 280}px, ${(fontSize / canvasSize) * 100}cqw)`,
                fontWeight: 'bold',
                lineHeight: 1,
              }}
            >
              {previewChar}
            </div>
          </div>

          <div className="mt-4 w-full">
            <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 block mb-2 text-center">
              表示プレビュー切替 (クリックで確認):
            </span>
            <div className="flex justify-center gap-2 max-w-full overflow-x-auto py-1">
              {currentSequence.slice(0, 7).map((c, i) => (
                <button
                  key={i}
                  onClick={() => onSetPreviewChar(c)}
                  className={`w-8 h-8 rounded-lg font-bold text-sm transition-all border shrink-0 ${
                    previewChar === c
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {c}
                </button>
              ))}
              {currentSequence.length > 7 && (
                <span className="text-xs text-slate-400 dark:text-slate-500 self-center">...</span>
              )}
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-indigo-900 to-slate-900 dark:from-indigo-950 dark:to-slate-950 border border-indigo-800/40 text-white p-5 sm:p-6 rounded-3xl shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-black text-lg">一括生成・ZIP保存</h4>
              <p className="text-xs text-indigo-200 mt-0.5">
                命名ルールを適用してまとめてアーカイブします
              </p>
            </div>
            <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center text-indigo-300 shrink-0">
              <Download size={20} />
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-500/20 border border-red-400/30 text-red-200 text-xs font-bold">
              {errorMsg}
            </div>
          )}

          {isGenerating && (
            <div className="space-y-1.5 animate-fade-in bg-black/20 p-3 rounded-2xl border border-white/10">
              <div className="flex justify-between text-xs font-bold text-indigo-200 tabular-nums">
                <span>生成処理中...</span>
                <span>
                  {progress.current} / {progress.total} 枚 ({Math.round((progress.current / (progress.total || 1)) * 100)}%)
                </span>
              </div>
              <div className="w-full bg-white/20 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-400 h-full transition-all duration-150"
                  style={{ width: `${(progress.current / (progress.total || 1)) * 100}%` }}
                />
              </div>
            </div>
          )}

          <button
            onClick={onDownloadZip}
            disabled={isGenerating || currentSequence.length === 0}
            className={`w-full py-4 rounded-2xl font-black text-sm sm:text-base shadow-lg flex items-center justify-center gap-3 transition-all tabular-nums ${
              isGenerating || currentSequence.length === 0
                ? 'bg-slate-600/50 text-slate-400 cursor-not-allowed'
                : 'bg-indigo-500 hover:bg-indigo-400 text-white shadow-indigo-500/30 hover:scale-[1.02] active:scale-95'
            }`}
          >
            {isGenerating ? (
              <>
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ZIPアーカイブを作成中...
              </>
            ) : (
              <>
                <Download size={20} className="shrink-0" />
                {currentSequence.length}枚の画像をZIPでダウンロード
              </>
            )}
          </button>

          <div className="text-[11px] text-slate-400 text-center leading-relaxed tabular-nums">
            形式: <span className="text-indigo-300 uppercase font-mono font-bold">{format}</span> / 解像度:{' '}
            <span className="text-indigo-300 font-mono font-bold">
              {canvasSize}×{canvasSize}px
            </span>
            <br />
            命名例: <span className="text-indigo-200 font-mono">{previewFilenames[0] || '001_あ.png'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SequencePreviewPanel;
