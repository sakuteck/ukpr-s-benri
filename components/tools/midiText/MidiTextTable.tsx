import React from 'react';
import { Filter, Search } from 'lucide-react';
import { MidiEvent, CC_NAMES, GM_INSTRUMENTS } from '../../../utils/midiTextParser';

interface MidiTextTableProps {
  selectedTrack: string;
  onTrackChange: (track: string) => void;
  selectedChannel: string;
  onChannelChange: (channel: string) => void;
  selectedType: string;
  onTypeChange: (type: string) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  filterOptions: {
    tracks: number[];
    channels: number[];
    types: string[];
  };
  filteredEventsCount: number;
  paginatedEvents: MidiEvent[];
  currentPage: number;
  pageCount: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
  onItemsPerPageChange: (items: number) => void;
  isPlaying: boolean;
  playTime: number;
}

const MidiTextTable: React.FC<MidiTextTableProps> = ({
  selectedTrack,
  onTrackChange,
  selectedChannel,
  onChannelChange,
  selectedType,
  onTypeChange,
  searchQuery,
  onSearchQueryChange,
  filterOptions,
  filteredEventsCount,
  paginatedEvents,
  currentPage,
  pageCount,
  itemsPerPage,
  onPageChange,
  onItemsPerPageChange,
  isPlaying,
  playTime,
}) => {
  return (
    <div className="lg:col-span-2 space-y-4 min-w-0">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-800/50 p-4 border border-slate-100 dark:border-slate-800 rounded-2xl">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-500 dark:text-slate-400" />
          <h3 className="font-bold text-slate-700 dark:text-slate-200 text-sm">イベントのフィルタ書き出し</h3>
        </div>

        <div className="flex gap-2 text-xs font-bold tabular-nums self-end sm:self-auto">
          <span className="text-slate-400 dark:text-slate-500 py-0.5">マッチ: {filteredEventsCount}件</span>
        </div>
      </div>

      {/* Filters Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 bg-white dark:bg-slate-900 p-4 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-sm">
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">トラック</label>
          <select
            value={selectedTrack}
            onChange={(e) => onTrackChange(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-xl px-2.5 py-2 text-xs focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-500/20 focus:border-indigo-400 outline-none"
          >
            <option value="all">すべて ({filterOptions.tracks.length}個)</option>
            {filterOptions.tracks.map((t) => (
              <option key={t} value={t}>
                トラック {t + 1}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">MIDI チャンネル</label>
          <select
            value={selectedChannel}
            onChange={(e) => onChannelChange(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-xl px-2.5 py-2 text-xs focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-500/20 focus:border-indigo-400 outline-none"
          >
            <option value="all">すべて ({filterOptions.channels.length}個)</option>
            {filterOptions.channels.map((ch) => (
              <option key={ch} value={ch}>
                チャンネル {ch === 9 ? '10 (ドラム)' : ch + 1}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">イベント種別</label>
          <select
            value={selectedType}
            onChange={(e) => onTypeChange(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-xl px-2.5 py-2 text-xs focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-500/20 focus:border-indigo-400 outline-none"
          >
            <option value="all">すべて</option>
            <option value="note_on">Note On (発音)</option>
            <option value="note_off">Note Off (消音)</option>
            <option value="cc">Control Change</option>
            <option value="pc">Program Change</option>
            <option value="pitch_bend">Pitch Bend</option>
            <option value="meta">Meta Event</option>
            <option value="sysex">System Exclusive</option>
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">フリー検索</label>
          <div className="relative">
            <input
              type="text"
              placeholder="C4, テンポ, テキスト等..."
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl pl-7 pr-2.5 py-2 text-xs focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-500/20 focus:border-indigo-400 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-600 text-slate-700 dark:text-slate-200"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          </div>
        </div>
      </div>

      {/* Render Table Events */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[540px]">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                <th className="py-3 px-4 w-20">タイム (秒)</th>
                <th className="py-3 px-3 w-16">TICK</th>
                <th className="py-3 px-2 w-12 text-center">TR</th>
                <th className="py-3 px-2 w-12 text-center">CH</th>
                <th className="py-3 px-4 w-28">種別</th>
                <th className="py-3 px-4">詳細内容</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
              {paginatedEvents.length > 0 ? (
                paginatedEvents.map((ev) => {
                  let detail = '';
                  let badgeClass = 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';

                  if (ev.type === 'note_on') {
                    detail = `ノートON: ${ev.noteName} (MIDI: ${ev.note}), ベロシティ: ${ev.velocity}`;
                    badgeClass = 'bg-green-100/70 dark:bg-green-950/60 text-green-700 dark:text-green-300 font-bold';
                  } else if (ev.type === 'note_off') {
                    detail = `ノートOFF: ${ev.noteName} (MIDI: ${ev.note})`;
                    badgeClass = 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400';
                  } else if (ev.type === 'cc') {
                    const ccName = CC_NAMES[ev.controller || 0] || 'Unknown CC';
                    detail = `コントロール#${ev.controller} (${ccName}): 値 ${ev.value}`;
                    badgeClass = 'bg-blue-100/70 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300';
                  } else if (ev.type === 'pc') {
                    const instName = GM_INSTRUMENTS[ev.program || 0] || 'Unknown Instrument';
                    detail = `音色変更: #${ev.program} (${instName})`;
                    badgeClass = 'bg-purple-100/70 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300';
                  } else if (ev.type === 'pitch_bend') {
                    detail = `ピッチベンド: ${ev.pitch} (中央: 8192)`;
                    badgeClass = 'bg-amber-100/70 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300';
                  } else if (ev.type === 'meta') {
                    detail = `「${ev.metaName}」 ${ev.text}`;
                    badgeClass = 'bg-pink-100/70 dark:bg-pink-950/60 text-pink-700 dark:text-pink-300';
                  } else if (ev.type === 'sysex') {
                    detail = `システム・エクスクルーシブ (${ev.data?.length || 0} bytes)`;
                    badgeClass = 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700';
                  }

                  const isAtPlayhead =
                    isPlaying && playTime >= ev.timeSec - 0.05 && playTime <= ev.timeSec + 0.15;

                  return (
                    <tr
                      key={ev.id}
                      className={`transition-colors hover:bg-slate-50/50 dark:hover:bg-slate-800/40 ${
                        isAtPlayhead
                          ? 'bg-indigo-50/60 dark:bg-indigo-950/50 font-bold border-l-2 border-indigo-500'
                          : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 font-bold">
                        {ev.timeSec.toFixed(4)}s
                      </td>
                      <td className="py-2.5 px-3 text-slate-400 dark:text-slate-500">{ev.tick}</td>
                      <td className="py-2.5 px-2 text-center text-slate-500 dark:text-slate-400">{ev.track + 1}</td>
                      <td className="py-2.5 px-2 text-center text-slate-400 dark:text-slate-500 font-bold">
                        {ev.channel !== undefined ? ev.channel + 1 : '-'}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wide whitespace-nowrap ${badgeClass}`}
                        >
                          {ev.type.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-200 break-words max-w-sm">
                        {detail}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 dark:text-slate-500 font-sans font-bold">
                    フィルタ条件に一致するMIDIイベントがありません
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination controller */}
        {pageCount > 1 && (
          <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 text-xs font-bold text-slate-500 dark:text-slate-400 font-sans tabular-nums">
            <span>
              全 {filteredEventsCount} 件 | {currentPage} / {pageCount} ページ
            </span>

            <div className="flex flex-wrap justify-center gap-1.5">
              <button
                disabled={currentPage === 1}
                onClick={() => onPageChange(1)}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400 disabled:opacity-40 transition-colors"
              >
                最初
              </button>
              <button
                disabled={currentPage === 1}
                onClick={() => onPageChange(currentPage - 1)}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400 disabled:opacity-40 transition-colors"
              >
                前へ
              </button>

              <input
                type="number"
                min={1}
                max={pageCount}
                value={currentPage}
                onChange={(e) => {
                  const val = parseInt(e.target.value);
                  if (val >= 1 && val <= pageCount) onPageChange(val);
                }}
                className="w-12 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg py-1 px-1.5 text-xs outline-none focus:border-indigo-400"
              />

              <button
                disabled={currentPage === pageCount}
                onClick={() => onPageChange(currentPage + 1)}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400 disabled:opacity-40 transition-colors"
              >
                次へ
              </button>
              <button
                disabled={currentPage === pageCount}
                onClick={() => onPageChange(pageCount)}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400 disabled:opacity-40 transition-colors"
              >
                最後
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 dark:text-slate-500">表示数:</span>
              <select
                value={itemsPerPage}
                onChange={(e) => onItemsPerPageChange(parseInt(e.target.value))}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg py-1 px-1.5 text-xs outline-none focus:border-indigo-400"
              >
                <option value={50}>50件</option>
                <option value={100}>100件</option>
                <option value={200}>200件</option>
                <option value={500}>500件</option>
              </select>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MidiTextTable;
