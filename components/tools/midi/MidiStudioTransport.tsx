import React from 'react';
import {
  FileUp,
  Play,
  Pause,
  Square,
  SkipBack,
  Repeat,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
  Sliders,
  Eye,
  EyeOff,
  RotateCcw,
  Download,
  Maximize2,
  HardDrive,
  CheckCircle2,
  Loader2,
  Settings2,
  X,
} from 'lucide-react';
import { ParsedPianoMidi } from '../../../utils/midiPianoParser';
import { PianoCacheStats, PianoVoicing } from '../../../utils/pianoAudioEngine';
import { formatCacheSize, formatTimeMMSS } from '../../../utils/midi/pianoRollCanvas';

export type StudioViewMode = 'roll' | 'waterfall';
export type StudioRangeMode = 'auto' | 'full88';

interface MidiStudioTransportProps {
  midiData: ParsedPianoMidi;
  isPlaying: boolean;
  isAudioLoading: boolean;
  sampleLoadPercent: number;
  isLoop: boolean;
  uiTimeSec: number;
  viewMode: StudioViewMode;
  showSettings: boolean;
  voicing: PianoVoicing;
  playbackSpeed: number;
  reverb: number;
  volume: number;
  isMuted: boolean;
  hiddenTracks: Set<number>;
  excludeDrums: boolean;
  hasDrumNotes: boolean;
  rangeMode: StudioRangeMode;
  autoFollow: boolean;
  waterfallWindowSec: number;
  isPreloadingCache: boolean;
  cacheStats: PianoCacheStats | null;
  lcdBarRef: React.RefObject<HTMLSpanElement | null>;
  lcdTimeRef: React.RefObject<HTMLSpanElement | null>;
  lcdBpmRef: React.RefObject<HTMLSpanElement | null>;
  lcdPedalRef: React.RefObject<HTMLSpanElement | null>;
  onSeekStart: () => void;
  onTogglePlay: () => void;
  onStop: () => void;
  onToggleLoop: () => void;
  onSetViewMode: (mode: StudioViewMode) => void;
  onEnterZenMode: () => void;
  onToggleSettings: () => void;
  onSetVoicing: (voicing: PianoVoicing) => void;
  onSetPlaybackSpeed: (speed: number) => void;
  onSetReverb: (reverb: number) => void;
  onToggleMute: () => void;
  onSetVolume: (vol: number) => void;
  onToggleTrack: (trackIndex: number) => void;
  onToggleExcludeDrums: () => void;
  onToggleRangeMode: () => void;
  onToggleAutoFollow: () => void;
  onZoomOut: () => void;
  onZoomFit: () => void;
  onZoomIn: () => void;
  onAdjustWaterfallWindow: (delta: number) => void;
  onOpenFilePicker: () => void;
  onLoadDemo: (preset: 'prelude' | 'ballad') => void;
  onDownloadCurrent: () => void;
  onPreloadCache: () => void;
}

const MidiStudioTransport: React.FC<MidiStudioTransportProps> = ({
  midiData,
  isPlaying,
  isAudioLoading,
  sampleLoadPercent,
  isLoop,
  uiTimeSec,
  viewMode,
  showSettings,
  voicing,
  playbackSpeed,
  reverb,
  volume,
  isMuted,
  hiddenTracks,
  excludeDrums,
  hasDrumNotes,
  rangeMode,
  autoFollow,
  waterfallWindowSec,
  isPreloadingCache,
  cacheStats,
  lcdBarRef,
  lcdTimeRef,
  lcdBpmRef,
  lcdPedalRef,
  onSeekStart,
  onTogglePlay,
  onStop,
  onToggleLoop,
  onSetViewMode,
  onEnterZenMode,
  onToggleSettings,
  onSetVoicing,
  onSetPlaybackSpeed,
  onSetReverb,
  onToggleMute,
  onSetVolume,
  onToggleTrack,
  onToggleExcludeDrums,
  onToggleRangeMode,
  onToggleAutoFollow,
  onZoomOut,
  onZoomFit,
  onZoomIn,
  onAdjustWaterfallWindow,
  onOpenFilePicker,
  onLoadDemo,
  onDownloadCurrent,
  onPreloadCache,
}) => {
  return (
    <>
      {/* 1. SINGLE UNIFIED TRANSPORT BAR */}
      <div className="bg-gradient-to-b from-[#343841] to-[#262930] border-b border-black/70 px-2.5 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-0.5 bg-[#1b1d22] p-0.5 rounded-xl border border-white/10">
          <button
            type="button"
            onClick={onSeekStart}
            title="先頭へ"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            title={isPlaying ? '一時停止 (Space)' : '再生 (Space)'}
            disabled={isAudioLoading}
            className={`min-w-[44px] h-9 px-3 rounded-lg flex items-center justify-center gap-1.5 font-bold text-xs transition-all cursor-pointer tabular-nums ${
              isAudioLoading
                ? 'bg-amber-600/80 text-white cursor-wait'
                : isPlaying
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            {isAudioLoading && <span>{sampleLoadPercent}%</span>}
          </button>
          <button
            type="button"
            onClick={onStop}
            title="停止"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-red-400 hover:bg-white/10 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            title="ループ"
            className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer ${
              isLoop ? 'bg-sky-500/25 text-sky-300' : 'text-slate-400 hover:text-white hover:bg-white/10'
            }`}
          >
            <Repeat className="w-4 h-4" />
          </button>
        </div>

        {/* Compact LCD Readout */}
        <div className="bg-[#0b1016] border border-black/80 rounded-xl px-3 py-1 flex items-center gap-2.5 sm:gap-3.5 font-mono tabular-nums text-xs">
          <span ref={lcdBarRef} className="hidden sm:inline font-bold text-emerald-400">
            001 . 1
          </span>
          <span ref={lcdTimeRef} className="font-bold text-sky-300">
            {formatTimeMMSS(uiTimeSec)} / {formatTimeMMSS(midiData.durationSec)}
          </span>
          <span className="hidden md:inline text-slate-400">
            <span ref={lcdBpmRef}>{midiData.initialBpm.toFixed(0)} BPM</span> · {midiData.initialTimeSig}
          </span>
          <span
            ref={lcdPedalRef}
            data-active="false"
            title="サステインペダル"
            className="w-2 h-2 rounded-full bg-slate-700 data-[active=true]:bg-amber-400 data-[active=true]:shadow-[0_0_6px_rgba(251,191,36,0.9)] transition-colors shrink-0"
          />
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 ml-auto sm:ml-0">
          <div className="flex items-center bg-[#181a20] p-0.5 rounded-lg border border-white/10 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => onSetViewMode('roll')}
              className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors ${
                viewMode === 'roll' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              ロール
            </button>
            <button
              type="button"
              onClick={() => onSetViewMode('waterfall')}
              className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors ${
                viewMode === 'waterfall' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              フォール
            </button>
          </div>

          <button
            type="button"
            onClick={onEnterZenMode}
            title="全画面・楽譜"
            className="h-9 px-2.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 font-bold text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">全画面</span>
          </button>

          <button
            type="button"
            onClick={onToggleSettings}
            aria-label="設定"
            className={`h-9 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              showSettings
                ? 'bg-slate-100 text-slate-900 border-slate-100'
                : 'bg-[#1b1d22] text-slate-300 border-white/10 hover:text-white hover:bg-white/10'
            }`}
          >
            {showSettings ? <X className="w-3.5 h-3.5" /> : <Settings2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">設定</span>
          </button>
        </div>
      </div>

      {/* COLLAPSIBLE SETTINGS DRAWER */}
      {showSettings && (
        <div className="bg-[#23262e] border-b border-black/60 px-3 sm:px-4 py-3 space-y-3 text-xs">
          {/* Row 1: Voicing / Speed / Reverb / Volume */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 bg-[#181a20] px-2.5 py-1.5 rounded-lg border border-white/10">
              <Sliders className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <select
                value={voicing}
                onChange={(e) => onSetVoicing(e.target.value as PianoVoicing)}
                aria-label="音色"
                className="bg-transparent text-slate-200 font-bold outline-none cursor-pointer text-xs"
              >
                <option value="concert" className="bg-slate-900">Steinway Concert</option>
                <option value="warm" className="bg-slate-900">Warm Felt</option>
                <option value="studio" className="bg-slate-900">Bright CFX</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-[#181a20] px-2.5 py-1.5 rounded-lg border border-white/10 tabular-nums">
              <span className="text-slate-400">速度</span>
              <select
                value={playbackSpeed}
                onChange={(e) => onSetPlaybackSpeed(parseFloat(e.target.value))}
                aria-label="再生速度"
                className="bg-transparent text-slate-200 font-bold outline-none cursor-pointer text-xs"
              >
                <option value="0.5" className="bg-slate-900">0.5x</option>
                <option value="0.75" className="bg-slate-900">0.75x</option>
                <option value="1" className="bg-slate-900">1.0x</option>
                <option value="1.25" className="bg-slate-900">1.25x</option>
                <option value="1.5" className="bg-slate-900">1.5x</option>
              </select>
            </div>

            <label className="flex items-center gap-1.5 bg-[#181a20] px-2.5 py-1.5 rounded-lg border border-white/10 text-slate-400">
              <span>響き</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={reverb}
                onChange={(e) => onSetReverb(parseFloat(e.target.value))}
                className="w-16 accent-sky-400 cursor-pointer"
              />
            </label>

            <div className="flex items-center gap-1.5 bg-[#181a20] px-2.5 py-1.5 rounded-lg border border-white/10">
              <button
                type="button"
                onClick={onToggleMute}
                className="text-slate-300 hover:text-white cursor-pointer"
                title={isMuted ? 'ミュート解除' : 'ミュート'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-red-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                )}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.02"
                value={isMuted ? 0 : volume}
                onChange={(e) => onSetVolume(parseFloat(e.target.value))}
                className="w-20 accent-emerald-500 cursor-pointer"
              />
            </div>
          </div>

          {/* Row 2: View & Track Filters */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/5">
            {midiData.tracks.length > 1 &&
              midiData.tracks.map((tr) => {
                const isHidden = hiddenTracks.has(tr.index);
                if (excludeDrums && tr.isDrumOnly) return null;
                return (
                  <button
                    key={tr.index}
                    type="button"
                    onClick={() => onToggleTrack(tr.index)}
                    className={`px-2 py-1 rounded-md border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer max-w-[140px] ${
                      isHidden
                        ? 'bg-transparent border-white/10 text-slate-500 opacity-60'
                        : 'bg-[#181a20] border-white/15 text-slate-200'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: isHidden ? '#475569' : tr.color }}
                    />
                    <span className="truncate">{tr.name}</span>
                    {isHidden ? <EyeOff className="w-3 h-3 shrink-0" /> : <Eye className="w-3 h-3 shrink-0 opacity-60" />}
                  </button>
                );
              })}

            {hasDrumNotes && (
              <button
                type="button"
                onClick={onToggleExcludeDrums}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer ${
                  excludeDrums
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#181a20] border-white/10 text-slate-400'
                }`}
              >
                ドラム除外: {excludeDrums ? 'ON' : 'OFF'}
              </button>
            )}

            <button
              type="button"
              onClick={onToggleRangeMode}
              className="px-2.5 py-1 rounded-md bg-[#181a20] border border-white/10 text-slate-300 font-bold text-[11px] cursor-pointer"
            >
              {rangeMode === 'auto' ? '自動音域' : '88鍵'}
            </button>

            {viewMode === 'roll' ? (
              <>
                <button
                  type="button"
                  onClick={onToggleAutoFollow}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer ${
                    autoFollow
                      ? 'bg-sky-500/20 border-sky-400/40 text-sky-300'
                      : 'bg-[#181a20] border-white/10 text-slate-400'
                  }`}
                >
                  追従: {autoFollow ? 'ON' : 'OFF'}
                </button>
                <div className="flex items-center bg-[#181a20] rounded-md border border-white/10 overflow-hidden">
                  <button
                    type="button"
                    onClick={onZoomOut}
                    className="p-1.5 text-slate-300 hover:bg-white/10 cursor-pointer"
                    title="縮小"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onZoomFit}
                    className="px-2 py-1 text-[10px] font-mono text-slate-400 hover:text-white cursor-pointer"
                  >
                    FIT
                  </button>
                  <button
                    type="button"
                    onClick={onZoomIn}
                    className="p-1.5 text-slate-300 hover:bg-white/10 cursor-pointer"
                    title="拡大"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-1.5 bg-[#181a20] px-2.5 py-1 rounded-md border border-white/10 text-[11px]">
                <span className="text-slate-400">表示</span>
                <button
                  type="button"
                  onClick={() => onAdjustWaterfallWindow(-0.4)}
                  className="px-1 text-slate-200 font-bold cursor-pointer"
                >
                  -
                </button>
                <span className="font-mono tabular-nums text-slate-200">{waterfallWindowSec.toFixed(1)}s</span>
                <button
                  type="button"
                  onClick={() => onAdjustWaterfallWindow(0.4)}
                  className="px-1 text-slate-200 font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            )}
          </div>

          {/* Row 3: File & Cache Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenFilePicker}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>別のMIDI</span>
              </button>
              <button
                type="button"
                onClick={() => onLoadDemo(midiData.fileName.includes('Nocturne') ? 'ballad' : 'prelude')}
                className="px-2.5 py-1.5 rounded-lg bg-[#181a20] hover:bg-slate-800 border border-white/10 text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{midiData.fileName.includes('Nocturne') ? 'Jazzデモ' : 'Nocturneデモ'}</span>
              </button>
              <button
                type="button"
                onClick={onDownloadCurrent}
                className="px-2.5 py-1.5 rounded-lg bg-[#181a20] hover:bg-slate-800 border border-white/10 text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.mid保存</span>
              </button>
            </div>

            {isPreloadingCache || isAudioLoading ? (
              <span className="inline-flex items-center gap-1 text-amber-400 font-bold tabular-nums">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>音源保存中 {sampleLoadPercent}%</span>
              </span>
            ) : cacheStats && cacheStats.count >= 25 ? (
              <span className="inline-flex items-center gap-1 text-emerald-400 font-bold tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>音源保存済 ({formatCacheSize(cacheStats.totalBytes)})</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={onPreloadCache}
                className="px-2.5 py-1.5 rounded-lg bg-[#181a20] border border-white/10 text-slate-200 hover:text-emerald-300 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <HardDrive className="w-3.5 h-3.5" />
                <span>オフライン音源保存</span>
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default MidiStudioTransport;
