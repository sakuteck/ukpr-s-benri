import React, { useState, useEffect, useMemo } from 'react';
import { FileUp, Play, Pause, Square, Music, Settings } from 'lucide-react';
import {
  ExportFormat,
  StringEncoding,
  MidiHeader,
  MidiEvent,
  parseMidiHeader,
  parseMidiEvents,
  generateMidiTextOutput,
} from '../../utils/midiTextParser';
import MidiTextTable from './midiText/MidiTextTable';
import MidiExportPanel from './midiText/MidiExportPanel';
import { useMidiTextSynth } from './midiText/useMidiTextSynth';

const MidiToTextConverter: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Parse results
  const [header, setHeader] = useState<MidiHeader | null>(null);
  const [events, setEvents] = useState<MidiEvent[]>([]);

  // Filtering / Search States
  const [selectedTrack, setSelectedTrack] = useState<string>('all');
  const [selectedChannel, setSelectedChannel] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [encoding, setEncoding] = useState<StringEncoding>('utf-8');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(100);

  // Playback & Duration Limit States
  const [duration, setDuration] = useState(0);
  const [useMaxDurationLimit, setUseMaxDurationLimit] = useState(false);
  const [maxDurationLimit, setMaxDurationLimit] = useState<number>(30);

  const {
    isPlaying,
    playTime,
    setPlayTime,
    startPlayback,
    pausePlayback,
    stopPlayback,
    seekPlayback,
  } = useMidiTextSynth(events, duration, useMaxDurationLimit, maxDurationLimit);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFile(e.target.files[0]);
    }
  };

  useEffect(() => {
    if (file) {
      processFile(file);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encoding]);

  const processFile = async (selectedFile: File) => {
    if (
      !selectedFile.name.toLowerCase().endsWith('.mid') &&
      !selectedFile.name.toLowerCase().endsWith('.midi') &&
      selectedFile.type !== 'audio/midi'
    ) {
      setError('有効なMIDIファイル（.mid, .midi）を選択してください。');
      return;
    }

    setFile(selectedFile);
    setLoading(true);
    setError(null);
    stopPlayback();

    try {
      const arrayBuffer = await selectedFile.arrayBuffer();
      const view = new DataView(arrayBuffer);

      const parsedHeader = parseMidiHeader(view);
      setHeader(parsedHeader);

      const parsedEvents = parseMidiEvents(
        view,
        parsedHeader.ticksPerBeat,
        encoding,
        parsedHeader.numTracks
      );
      setEvents(parsedEvents);

      if (parsedEvents.length > 0) {
        const totalDuration = parsedEvents[parsedEvents.length - 1].timeSec;
        setDuration(totalDuration);
        setMaxDurationLimit(Math.ceil(totalDuration));
        setUseMaxDurationLimit(false);
      } else {
        setDuration(0);
        setMaxDurationLimit(30);
        setUseMaxDurationLimit(false);
      }

      setCurrentPage(1);
    } catch (err: any) {
      console.error(err);
      setError(`MIDI解析エラー: ${err.message || 'ファイルが壊れているか、サポートされていない形式です。'}`);
      setHeader(null);
      setEvents([]);
      setDuration(0);
    } finally {
      setLoading(false);
    }
  };

  const handleProgressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    seekPlayback(parseFloat(e.target.value));
  };

  const timeLimitedEvents = useMemo(() => {
    if (!useMaxDurationLimit) return events;
    return events.filter((ev) => ev.timeSec <= maxDurationLimit);
  }, [events, useMaxDurationLimit, maxDurationLimit]);

  const filterOptions = useMemo(() => {
    const tracksSet = new Set<number>();
    const channelsSet = new Set<number>();
    const typesSet = new Set<string>();

    events.forEach((ev) => {
      tracksSet.add(ev.track);
      if (ev.channel !== undefined) channelsSet.add(ev.channel);
      typesSet.add(ev.type);
    });

    return {
      tracks: Array.from(tracksSet).sort((a, b) => a - b),
      channels: Array.from(channelsSet).sort((a, b) => a - b),
      types: Array.from(typesSet).sort(),
    };
  }, [events]);

  const filteredEvents = useMemo(() => {
    return timeLimitedEvents.filter((ev) => {
      if (selectedTrack !== 'all' && ev.track !== parseInt(selectedTrack)) return false;

      if (selectedChannel !== 'all') {
        if (ev.channel === undefined || ev.channel !== parseInt(selectedChannel)) return false;
      }

      if (selectedType !== 'all') {
        const typeMatch =
          selectedType === 'meta'
            ? ev.type === 'meta'
            : selectedType === 'sysex'
            ? ev.type === 'sysex'
            : ev.type === selectedType;
        if (!typeMatch) return false;
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const typeString = ev.type.toLowerCase();
        const noteString = ev.note !== undefined ? `midi ${ev.note}` : '';
        const noteNameString = ev.noteName ? ev.noteName.toLowerCase() : '';
        const textString = ev.text ? ev.text.toLowerCase() : '';
        const metaNameString = ev.metaName ? ev.metaName.toLowerCase() : '';
        const chString = ev.channel !== undefined ? `ch${ev.channel}` : '';
        const trString = `t${ev.track}`;

        const matches =
          typeString.includes(query) ||
          noteString.includes(query) ||
          noteNameString.includes(query) ||
          textString.includes(query) ||
          metaNameString.includes(query) ||
          chString.includes(query) ||
          trString.includes(query);

        if (!matches) return false;
      }

      return true;
    });
  }, [timeLimitedEvents, selectedTrack, selectedChannel, selectedType, searchQuery]);

  const pageCount = Math.ceil(filteredEvents.length / itemsPerPage);
  const paginatedEvents = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredEvents.slice(start, start + itemsPerPage);
  }, [filteredEvents, currentPage, itemsPerPage]);

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= pageCount) {
      setCurrentPage(page);
    }
  };

  const handleDownload = (format: ExportFormat) => {
    const payload = generateMidiTextOutput({
      format,
      fileName: file?.name,
      header,
      events,
      filteredEvents,
      duration,
    });
    if (!payload) return;

    let mime = 'text/plain';
    let ext = '.txt';

    if (format === 'csv' || format === 'midicsv') {
      mime = 'text/csv';
      ext = '.csv';
    } else if (format === 'json') {
      mime = 'application/json';
      ext = '.json';
    } else if (format === 'yaml') {
      mime = 'text/yaml';
      ext = '.yaml';
    }

    const blob = new Blob([payload], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${file?.name ? file.name.replace(/\.[^/.]+$/, '') : 'midi_parsed'}_converted${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyClipboard = () => {
    const payload = generateMidiTextOutput({
      format: 'text',
      fileName: file?.name,
      header,
      events,
      filteredEvents,
      duration,
    });
    if (!payload) return;

    navigator.clipboard.writeText(payload);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const clearFile = () => {
    stopPlayback();
    setFile(null);
    setHeader(null);
    setEvents([]);
    setError(null);
    setPlayTime(0);
    setDuration(0);
  };

  const stats = useMemo(() => {
    if (timeLimitedEvents.length === 0) return { notes: 0, ccs: 0, tempos: 0, pcs: 0 };
    let notes = 0;
    let ccs = 0;
    let tempos = 0;
    let pcs = 0;

    timeLimitedEvents.forEach((ev) => {
      if (ev.type === 'note_on') notes++;
      if (ev.type === 'cc') ccs++;
      if (ev.type === 'pc') pcs++;
      if (ev.type === 'meta' && ev.metaType === 0x51) tempos++;
    });

    return { notes, ccs, tempos, pcs };
  }, [timeLimitedEvents]);

  const playerMax = useMaxDurationLimit ? Math.min(duration, maxDurationLimit) : duration;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-xl shadow-slate-200/70 dark:shadow-black/30 border border-slate-100 dark:border-slate-800 overflow-hidden animate-fade-in-up">
      {/* Banner */}
      <div className="p-4 sm:p-6 md:p-8 border-b border-indigo-50 dark:border-slate-800 bg-gradient-to-r from-indigo-50/50 via-purple-50/30 to-white dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-900 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-3">
            <span className="p-2.5 rounded-2xl bg-indigo-500 text-white shadow-lg shadow-indigo-500/20 shrink-0">
              <Music className="w-5 h-5 sm:w-6 sm:h-6" />
            </span>
            MIDI テキスト変換ツール
          </h2>
          <p className="text-slate-500 dark:text-slate-400 mt-2 text-xs sm:text-sm leading-relaxed">
            Standard MIDI File (.mid / .midi) を解析し、ミリ秒単位の正確なイベント内容を human-readable なテキストや CSV 形式に変換。ブラウザ完結の再生機能付き。
          </p>
        </div>

        {/* Encoding selector */}
        <div className="flex items-center gap-2 bg-slate-100/80 dark:bg-slate-800 p-2 rounded-xl border border-slate-200/50 dark:border-slate-700 text-xs font-bold leading-none select-none shrink-0">
          <span className="text-slate-500 dark:text-slate-400">文字コード:</span>
          <select
            value={encoding}
            onChange={(e) => setEncoding(e.target.value as StringEncoding)}
            className="bg-transparent border-none font-bold text-slate-700 dark:text-slate-200 outline-none cursor-pointer focus:ring-0"
          >
            <option value="utf-8" className="dark:bg-slate-900">
              UTF-8
            </option>
            <option value="shift-jis" className="dark:bg-slate-900">
              Shift-JIS (日本語)
            </option>
            <option value="ascii" className="dark:bg-slate-900">
              ASCII
            </option>
          </select>
        </div>
      </div>

      <div className="p-4 sm:p-6 md:p-8">
        {!file ? (
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`cursor-pointer group flex flex-col items-center justify-center border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-indigo-50/10 dark:hover:bg-indigo-950/20 rounded-3xl p-8 sm:p-12 md:p-16 transition-all relative ${
              isDragOver
                ? 'border-indigo-500 bg-indigo-50/20 dark:bg-indigo-950/30 scale-[0.99] text-indigo-500'
                : ''
            }`}
          >
            <input
              type="file"
              accept=".mid,.midi,audio/midi"
              onChange={handleFileChange}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <div className="w-16 h-16 sm:w-20 sm:h-20 bg-white dark:bg-slate-900 rounded-3xl shadow-md border border-slate-100 dark:border-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 group-hover:text-indigo-500 dark:group-hover:text-indigo-400 transition-colors mb-5 sm:mb-6 group-hover:scale-105 transform">
              <FileUp className="w-8 h-8 sm:w-10 sm:h-10 stroke-[1.5]" />
            </div>
            <h3 className="text-base sm:text-xl font-bold text-slate-700 dark:text-slate-200 mb-2 text-center group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
              MIDI ファイルをドラッグ＆ドロップ、または選択
            </h3>
            <p className="text-slate-400 dark:text-slate-500 text-xs sm:text-sm max-w-md text-center leading-relaxed">
              標準MIDIファイル (.mid または .midi 形式、Format 0/1) に対応しています。ファイルは収集されず、安全にブラウザ上で解析されます。
            </p>
          </div>
        ) : (
          <div className="space-y-6 sm:space-y-8">
            {/* Top Stats Cards & Controls */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 sm:gap-6">
              <div className="md:col-span-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                      FILE SUMMARY
                    </span>
                    <button
                      onClick={clearFile}
                      className="text-xs hover:text-red-500 dark:hover:text-red-400 font-bold text-slate-500 dark:text-slate-300 transition-colors flex items-center gap-1 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950/40 border border-slate-200 dark:border-slate-700 hover:border-red-100 px-2.5 py-1 rounded-lg"
                    >
                      別のファイルを選択
                    </button>
                  </div>
                  <h4 className="text-base sm:text-lg font-black text-slate-800 dark:text-slate-100 break-all leading-tight max-h-12 overflow-hidden mb-1">
                    {file.name}
                  </h4>
                  <p className="text-slate-500 dark:text-slate-400 text-xs tabular-nums">
                    サイズ: {(file.size / 1024).toFixed(1)} KB | フォーマット: Format {header?.format}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4 mt-6 pt-4 border-t border-slate-200/50 dark:border-slate-700/60">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">トラック数</span>
                    <p className="text-xl font-extrabold text-slate-700 dark:text-slate-200 tabular-nums">
                      {header?.numTracks}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">
                      分解能 (Division)
                    </span>
                    <p className="text-xl font-extrabold text-slate-700 dark:text-slate-200 tabular-nums">
                      {header?.ticksPerBeat} ppq
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 grid grid-cols-2 gap-4">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">総イベント</span>
                  <p className="text-xl font-extrabold text-slate-700 dark:text-slate-200 mt-1 tabular-nums">
                    {timeLimitedEvents.length}
                    {useMaxDurationLimit ? ` / ${events.length}` : ''}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">ノート音数</span>
                  <p className="text-xl font-extrabold text-slate-700 dark:text-slate-200 mt-1 tabular-nums">
                    {stats.notes}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">
                    コントロール(CC)
                  </span>
                  <p className="text-xl font-extrabold text-slate-700 dark:text-slate-200 mt-1 tabular-nums">
                    {stats.ccs}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">音色・テンポ</span>
                  <p className="text-xl font-extrabold text-slate-700 dark:text-slate-200 mt-1 tabular-nums">
                    {stats.pcs + stats.tempos}
                  </p>
                </div>
              </div>

              <div className="bg-indigo-50/30 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50 rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-bold text-indigo-500 dark:text-indigo-400 uppercase tracking-widest">
                      MIDI PLAYER
                    </span>
                    <span className="text-xs font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-300 bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-800/60 px-2 py-0.5 rounded-md shadow-sm">
                      {Math.floor(playTime / 60)}:{(playTime % 60).toFixed(1).padStart(4, '0')} /{' '}
                      {Math.floor(playerMax / 60)}:{(playerMax % 60).toFixed(0).padStart(2, '0')}
                    </span>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 text-xs leading-normal">
                    ブラウザに搭載された内蔵シンセサイザーを使用してMIDIを簡易再生できます。
                  </p>
                </div>

                <div className="space-y-3 mt-4">
                  <div className="relative">
                    <input
                      type="range"
                      min={0}
                      max={playerMax || 1}
                      step={0.1}
                      value={playTime}
                      onChange={handleProgressChange}
                      className="w-full h-1.5 bg-indigo-100 dark:bg-indigo-900/60 rounded-lg appearance-none cursor-pointer accent-indigo-500 outline-none"
                    />
                  </div>

                  <div className="flex gap-2">
                    {isPlaying ? (
                      <button
                        onClick={pausePlayback}
                        className="flex-1 bg-amber-500 hover:bg-amber-600 text-white font-bold py-2 px-3 rounded-xl transition-all shadow-md shadow-amber-500/10 flex items-center justify-center gap-1.5 text-xs"
                      >
                        <Pause className="w-3.5 h-3.5 fill-white" /> 一時停止
                      </button>
                    ) : (
                      <button
                        onClick={startPlayback}
                        className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-3 rounded-xl transition-all shadow-md shadow-indigo-600/20 flex items-center justify-center gap-1.5 text-xs"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" /> 再生開始
                      </button>
                    )}
                    <button
                      onClick={stopPlayback}
                      className="bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold py-2 px-3 rounded-xl transition-all flex items-center justify-center text-xs"
                      title="リセット"
                    >
                      <Square className="w-3.5 h-3.5 fill-slate-500 dark:fill-slate-400 stroke-none" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Conversion Duration Limit Config Bar */}
            <div className="bg-amber-50/40 dark:bg-amber-950/20 border border-amber-100/60 dark:border-amber-900/40 rounded-3xl p-4 sm:p-5 md:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm animate-fade-in-up">
              <div className="flex items-start sm:items-center gap-3">
                <span className="p-2.5 rounded-2xl bg-amber-500 text-white shadow-md shadow-amber-500/10 shrink-0">
                  <Settings className="w-5 h-5 stroke-[2]" />
                </span>
                <div>
                  <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-sm md:text-base flex items-center gap-1.5">
                    変換秒数の制限 (再生・出力範囲)
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-sans leading-relaxed">
                    変換してダンプ・表示・保存するMIDIイベントの最大秒数をコントロールします。長尺なMIDIの特定区間のみを取り出したいときに便利です。
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3.5 bg-white dark:bg-slate-900 px-4 py-2.5 rounded-2xl border border-slate-200/50 dark:border-slate-700 shadow-sm self-stretch md:self-auto justify-between md:justify-start">
                <label className="flex items-center gap-2.5 text-xs font-extrabold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={useMaxDurationLimit}
                    onChange={(e) => {
                      setUseMaxDurationLimit(e.target.checked);
                      setCurrentPage(1);
                    }}
                    className="rounded border-slate-300 text-amber-500 focus:ring-amber-200 w-4 h-4 cursor-pointer accent-amber-500"
                  />
                  <span>範囲制限を有効にする</span>
                </label>

                {useMaxDurationLimit && (
                  <div className="flex items-center gap-2 border-l border-slate-200/80 dark:border-slate-700 pl-3.5 animate-fade-in pb-0.5">
                    <input
                      type="number"
                      min={0.1}
                      max={Math.ceil(duration) || 9999}
                      step={1}
                      value={maxDurationLimit}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setMaxDurationLimit(isNaN(val) ? 0 : val);
                        setCurrentPage(1);
                      }}
                      className="w-20 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-mono tabular-nums font-black text-slate-800 dark:text-slate-100 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100 dark:focus:ring-amber-500/20 text-center"
                    />
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400">秒まで</span>
                  </div>
                )}
              </div>
            </div>

            {/* Event List Viewer & Export Controls */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
              <MidiTextTable
                selectedTrack={selectedTrack}
                onTrackChange={(val) => {
                  setSelectedTrack(val);
                  setCurrentPage(1);
                }}
                selectedChannel={selectedChannel}
                onChannelChange={(val) => {
                  setSelectedChannel(val);
                  setCurrentPage(1);
                }}
                selectedType={selectedType}
                onTypeChange={(val) => {
                  setSelectedType(val);
                  setCurrentPage(1);
                }}
                searchQuery={searchQuery}
                onSearchQueryChange={(val) => {
                  setSearchQuery(val);
                  setCurrentPage(1);
                }}
                filterOptions={filterOptions}
                filteredEventsCount={filteredEvents.length}
                paginatedEvents={paginatedEvents}
                currentPage={currentPage}
                pageCount={pageCount}
                itemsPerPage={itemsPerPage}
                onPageChange={handlePageChange}
                onItemsPerPageChange={(val) => {
                  setItemsPerPage(val);
                  setCurrentPage(1);
                }}
                isPlaying={isPlaying}
                playTime={playTime}
              />

              <MidiExportPanel
                filteredCount={filteredEvents.length}
                copied={copied}
                onDownload={handleDownload}
                onCopyClipboard={handleCopyClipboard}
              />
            </div>
          </div>
        )}

        {error && (
          <div className="mt-6 p-4 bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900/50 rounded-2xl flex items-center gap-3 text-red-700 dark:text-red-300 text-sm font-bold animate-fade-in">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>
            {error}
          </div>
        )}
      </div>

      {/* Helpful Instructions footer */}
      <div className="bg-slate-50 dark:bg-slate-800/40 p-5 sm:p-6 border-t border-slate-100 dark:border-slate-800">
        <h4 className="font-bold text-slate-700 dark:text-slate-200 mb-2 flex items-center gap-2 text-sm">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="16" y2="12"/><line x1="12" x2="12" y1="8" y2="8"/></svg>
          MIDI TEXT について
        </h4>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          MIDIファイル (.mid) は音声波形ではなく電子楽器の演奏情報を記録したバイナリデータです。本ツールは、このバイナリデータを「人間が読み書きできる文字列（テキスト）」へと逆パースします。シーケンサーのデバッグ、演奏情報のデータ抽出・解析、プログラムへの記述貼り付け、DTM用のイベントリスト分析にお役立てください。
        </p>
      </div>
    </div>
  );
};

export default MidiToTextConverter;
