import React from 'react';
import { FileText, Download, Layers, Copy, Check, Settings } from 'lucide-react';
import { ExportFormat } from '../../../utils/midiTextParser';

interface MidiExportPanelProps {
  filteredCount: number;
  copied: boolean;
  onDownload: (format: ExportFormat) => void;
  onCopyClipboard: () => void;
}

const MidiExportPanel: React.FC<MidiExportPanelProps> = ({
  filteredCount,
  copied,
  onDownload,
  onCopyClipboard,
}) => {
  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-br from-slate-900 to-indigo-950 text-white rounded-3xl p-5 sm:p-6 shadow-xl border border-slate-800">
        <h3 className="text-lg font-extrabold flex items-center gap-2 mb-4">
          <FileText className="w-5 h-5 text-indigo-400" />
          テキスト出力＆保存
        </h3>
        <p className="text-slate-300 text-xs leading-relaxed mb-6 tabular-nums">
          フィルタで絞り込んだ {filteredCount} 個のMIDIイベントを、ご希望のデータフォーマットで書き込み・出力します。
        </p>

        <div className="space-y-3">
          <button
            onClick={() => onDownload('text')}
            className="w-full bg-slate-800 hover:bg-slate-700/80 border border-slate-700/50 hover:border-indigo-500/50 text-white text-xs font-bold py-3.5 px-4 rounded-xl transition-all flex items-center justify-between group"
          >
            <div className="flex items-center gap-2.5">
              <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 group-hover:bg-indigo-500 group-hover:text-white transition-colors">
                <FileText className="w-4 h-4" />
              </span>
              <div>
                <p className="font-extrabold text-left">標準テキスト形式 (.txt)</p>
                <p className="text-[10px] text-slate-400 font-normal text-left">読みやすいタイムテーブル表記</p>
              </div>
            </div>
            <Download className="w-4 h-4 text-slate-500 group-hover:text-indigo-400 transition-colors shrink-0" />
          </button>

          <button
            onClick={() => onDownload('csv')}
            className="w-full bg-slate-800 hover:bg-slate-700/80 border border-slate-700/50 hover:border-indigo-500/50 text-white text-xs font-bold py-3.5 px-4 rounded-xl transition-all flex items-center justify-between group"
          >
            <div className="flex items-center gap-2.5">
              <span className="p-1.5 rounded-lg bg-green-500/10 text-green-400 group-hover:bg-green-500 group-hover:text-white transition-colors">
                <Download className="w-4 h-4" />
              </span>
              <div>
                <p className="font-extrabold text-left">互換CSVファイル (.csv)</p>
                <p className="text-[10px] text-slate-400 font-normal text-left">Excel、スプレッドシートへの貼り付けに</p>
              </div>
            </div>
            <Download className="w-4 h-4 text-slate-500 group-hover:text-green-400 transition-colors shrink-0" />
          </button>

          <button
            onClick={() => onDownload('midicsv')}
            className="w-full bg-slate-800 hover:bg-slate-700/80 border border-slate-700/50 hover:border-indigo-500/50 text-white text-xs font-bold py-3.5 px-4 rounded-xl transition-all flex items-center justify-between group"
          >
            <div className="flex items-center gap-2.5">
              <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 group-hover:bg-amber-500 group-hover:text-white transition-colors">
                <Layers className="w-4 h-4" />
              </span>
              <div>
                <p className="font-extrabold text-left">midicsv 互換フォーマット (.csv)</p>
                <p className="text-[10px] text-slate-400 font-normal text-left">一般的なMIDI/CSV相互変換ツール仕様</p>
              </div>
            </div>
            <Download className="w-4 h-4 text-slate-500 group-hover:text-amber-400 transition-colors shrink-0" />
          </button>

          <button
            onClick={() => onDownload('json')}
            className="w-full bg-slate-800 hover:bg-slate-700/80 border border-slate-700/50 hover:border-indigo-500/50 text-white text-xs font-bold py-3.5 px-4 rounded-xl transition-all flex items-center justify-between group"
          >
            <div className="flex items-center gap-2.5">
              <span className="p-1.5 rounded-lg bg-purple-500/10 text-purple-400 group-hover:bg-purple-500 group-hover:text-white transition-colors">
                <FileText className="w-4 h-4" />
              </span>
              <div>
                <p className="font-extrabold text-left">JSONオブジェクト配列 (.json)</p>
                <p className="text-[10px] text-slate-400 font-normal text-left">プログラミング・Web開発への組み込み用</p>
              </div>
            </div>
            <Download className="w-4 h-4 text-slate-500 group-hover:text-purple-400 transition-colors shrink-0" />
          </button>

          <button
            onClick={() => onDownload('yaml')}
            className="w-full bg-slate-800 hover:bg-slate-700/80 border border-slate-700/50 hover:border-indigo-500/50 text-white text-xs font-bold py-3.5 px-4 rounded-xl transition-all flex items-center justify-between group"
          >
            <div className="flex items-center gap-2.5">
              <span className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 group-hover:bg-rose-500 group-hover:text-white transition-colors">
                <FileText className="w-4 h-4" />
              </span>
              <div>
                <p className="font-extrabold text-left">YAML データファイル (.yaml)</p>
                <p className="text-[10px] text-slate-400 font-normal text-left">構造化されたキレイな文書定義形式</p>
              </div>
            </div>
            <Download className="w-4 h-4 text-slate-500 group-hover:text-rose-400 transition-colors shrink-0" />
          </button>
        </div>

        <div className="mt-6 pt-6 border-t border-slate-800 flex gap-4">
          <button
            onClick={onCopyClipboard}
            className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 px-4 rounded-xl transition-all flex items-center justify-center gap-2 text-xs"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" /> コピー完了！
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" /> テキストをコピー
              </>
            )}
          </button>
        </div>
      </div>

      {/* Technical Note / Explanation card */}
      <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 rounded-3xl p-5 sm:p-6">
        <h4 className="font-bold text-slate-700 dark:text-slate-200 mb-3 flex items-center gap-2 text-sm">
          <Settings className="w-4 h-4" />
          ツールチップ ＆ 技術情報
        </h4>
        <ul className="text-xs text-slate-500 dark:text-slate-400 space-y-2.5 list-disc list-inside leading-relaxed">
          <li>
            <span className="font-bold text-slate-700 dark:text-slate-200">再生ピッチ:</span> 内蔵シンセは標準平均律 (A4 = 440Hz) に準拠します。
          </li>
          <li>
            <span className="font-bold text-slate-700 dark:text-slate-200">変量長 quantity (VLQ):</span> MIDIでのデルタタイム計算に完全にネイティブ対応。テンポの追従はリアルタイムで行われます。
          </li>
          <li>
            <span className="font-bold text-slate-700 dark:text-slate-200">ファイルサイズ制限:</span> ブラウザ上での処理となるため、数MB、約数十万音までのファイルのロードを推奨します。
          </li>
          <li>
            <span className="font-bold text-slate-700 dark:text-slate-200">ランニング・ステータス:</span> SMFで頻出するイベント省略圧縮に完全対応、正確にバグなく復元します。
          </li>
        </ul>
      </div>
    </div>
  );
};

export default MidiExportPanel;
