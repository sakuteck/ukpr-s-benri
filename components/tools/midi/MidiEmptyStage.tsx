import React from 'react';
import {
  FileUp,
  Piano,
  Download,
  HardDrive,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { PianoCacheStats } from '../../../utils/pianoAudioEngine';
import { formatCacheSize } from '../../../utils/midi/pianoRollCanvas';
import { DEMO_ALBUM_ARTWORKS } from '../../../utils/midi/albumArtwork';

interface MidiEmptyStageProps {
  isDragOver: boolean;
  isPreloadingCache: boolean;
  isAudioLoading: boolean;
  sampleLoadPercent: number;
  cacheStats: PianoCacheStats | null;
  onOpenFilePicker: () => void;
  onPreloadCache: () => void;
  onLoadDemo: (preset: 'prelude' | 'ballad') => void;
  onDownloadDemo: (preset: 'prelude' | 'ballad') => void;
}

const MidiEmptyStage: React.FC<MidiEmptyStageProps> = ({
  isDragOver,
  isPreloadingCache,
  isAudioLoading,
  sampleLoadPercent,
  cacheStats,
  onOpenFilePicker,
  onPreloadCache,
  onLoadDemo,
  onDownloadDemo,
}) => {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-8 shadow-sm space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <Piano className="w-5 h-5" />
          </span>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight truncate">
            MIDI ピアノ
          </h2>
        </div>

        {isPreloadingCache || isAudioLoading ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 font-bold tabular-nums shrink-0">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>保存中 {sampleLoadPercent}%</span>
          </span>
        ) : cacheStats && cacheStats.count >= 25 ? (
          <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-bold tabular-nums shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">音源保存済 ({formatCacheSize(cacheStats.totalBytes)})</span>
            <span className="sm:hidden">保存済</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={onPreloadCache}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
          >
            <HardDrive className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>音源保存</span>
          </button>
        )}
      </div>

      <div
        onClick={onOpenFilePicker}
        className={`cursor-pointer group flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-8 sm:p-14 transition-all ${
          isDragOver
            ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/30 scale-[0.99]'
            : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 hover:border-emerald-400 dark:hover:border-emerald-600'
        }`}
      >
        <div className="w-14 h-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 shadow-sm flex items-center justify-center text-slate-400 group-hover:text-emerald-600 transition-colors mb-4">
          <FileUp className="w-7 h-7 stroke-[1.6]" />
        </div>
        <p className="text-sm sm:text-base font-extrabold text-slate-800 dark:text-slate-100 text-center">
          MIDIファイル (.mid) を選択・ドロップ
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex items-stretch rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 group">
          <button
            type="button"
            onClick={() => onLoadDemo('ballad')}
            className="flex-1 min-h-[64px] p-2.5 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-slate-800 dark:text-slate-100 flex items-center gap-3 transition-colors cursor-pointer text-left min-w-0"
          >
            <img
              src={DEMO_ALBUM_ARTWORKS.ballad}
              alt="Midnight Tokyo Drive"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover shrink-0 shadow-sm border border-black/10 dark:border-white/10 group-hover:scale-105 transition-transform"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs sm:text-sm font-extrabold truncate">
                Midnight Tokyo Drive
              </div>
              <div className="text-[11px] font-bold text-sky-600 dark:text-sky-400 truncate mt-0.5">
                J-Pop Jazz · 約3分
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onDownloadDemo('ballad')}
            aria-label="Midnight Tokyo Drive をダウンロード"
            title=".mid 保存"
            className="min-w-[46px] flex items-center justify-center border-l border-slate-200 dark:border-slate-700 hover:bg-sky-50 dark:hover:bg-sky-950/60 text-sky-600 dark:text-sky-400 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-stretch rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 group">
          <button
            type="button"
            onClick={() => onLoadDemo('prelude')}
            className="flex-1 min-h-[64px] p-2.5 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-slate-800 dark:text-slate-100 flex items-center gap-3 transition-colors cursor-pointer text-left min-w-0"
          >
            <img
              src={DEMO_ALBUM_ARTWORKS.prelude}
              alt="Nocturne in D Minor"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover shrink-0 shadow-sm border border-black/10 dark:border-white/10 group-hover:scale-105 transition-transform"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs sm:text-sm font-extrabold truncate">
                Nocturne in D Minor
              </div>
              <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 truncate mt-0.5">
                Concert Prelude
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onDownloadDemo('prelude')}
            aria-label="Nocturne in D Minor をダウンロード"
            title=".mid 保存"
            className="min-w-[46px] flex items-center justify-center border-l border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default MidiEmptyStage;
