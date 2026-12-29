import React from 'react';
import {
  Type,
  Palette,
  ArrowRight,
  Search,
  BookOpen,
  FileText,
  CheckSquare,
  Square,
} from 'lucide-react';
import { KANKEN_DATA, KankenLevelInfo } from '../../../data/kankenKanji';
import {
  CharacterMode,
  CustomDelimiter,
  FilenamePattern,
  KanaScope,
} from './sequenceHelpers';

interface SequenceConfigPanelProps {
  mode: CharacterMode;
  kanaScope: KanaScope;
  startChar: string;
  endChar: string;
  alphaCase: 'upper' | 'lower';
  numberStart: number;
  numberEnd: number;
  customText: string;
  customDelimiter: CustomDelimiter;
  currentSequence: string[];
  previewChar: string;
  selectedKankenId: string;
  currentKankenLevel: KankenLevelInfo;
  selectedKanjiSet: Set<string>;
  kanjiSearchQuery: string;
  filteredKanji: string[];
  filenamePattern: FilenamePattern;
  filePrefix: string;
  paddingDigits: number;
  startNumber: number;
  customPattern: string;
  previewFilenames: string[];
  textColor: string;
  bgColor: string;
  isTransparent: boolean;
  format: 'png' | 'svg';
  canvasSize: number;
  fontSize: number;
  fontFamily: string;
  onSetKanaScope: (scope: KanaScope) => void;
  onSetStartChar: (c: string) => void;
  onSetEndChar: (c: string) => void;
  onSetAlphaCase: (c: 'upper' | 'lower') => void;
  onSetNumberStart: (n: number) => void;
  onSetNumberEnd: (n: number) => void;
  onSetCustomText: (t: string) => void;
  onSetCustomDelimiter: (d: CustomDelimiter) => void;
  onSetPreviewChar: (c: string) => void;
  onLevelChange: (id: string) => void;
  onSetKanjiSearchQuery: (q: string) => void;
  onToggleKanji: (c: string) => void;
  onSelectAllKanji: () => void;
  onClearAllKanji: () => void;
  onSelectFirstNKanji: (n: number) => void;
  onSetFilenamePattern: (p: FilenamePattern) => void;
  onSetFilePrefix: (p: string) => void;
  onSetPaddingDigits: (n: number) => void;
  onSetStartNumber: (n: number) => void;
  onSetCustomPattern: (p: string) => void;
  onSetTextColor: (c: string) => void;
  onSetBgColor: (c: string) => void;
  onSetIsTransparent: (t: boolean) => void;
  onSetFormat: (f: 'png' | 'svg') => void;
  onSetCanvasSize: (s: number) => void;
  onSetFontSize: (s: number) => void;
  onSetFontFamily: (f: string) => void;
}

const SequenceConfigPanel: React.FC<SequenceConfigPanelProps> = (props) => {
  const {
    mode,
    kanaScope,
    startChar,
    endChar,
    alphaCase,
    numberStart,
    numberEnd,
    customText,
    customDelimiter,
    currentSequence,
    previewChar,
    selectedKankenId,
    currentKankenLevel,
    selectedKanjiSet,
    kanjiSearchQuery,
    filteredKanji,
    filenamePattern,
    filePrefix,
    paddingDigits,
    startNumber,
    customPattern,
    previewFilenames,
    textColor,
    bgColor,
    isTransparent,
    format,
    canvasSize,
    fontSize,
    fontFamily,
  } = props;

  return (
    <div className="lg:col-span-7 space-y-6">
      {(mode === 'hiragana' || mode === 'katakana') && (
        <div className="bg-slate-50 dark:bg-slate-800/50 p-4 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4 animate-fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <Type size={16} className="text-indigo-600 dark:text-indigo-400" />{' '}
              {mode === 'hiragana' ? 'ひらがな設定' : 'カタカナ設定'}
            </h3>
            <div className="flex flex-wrap bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-1 text-xs font-bold gap-1">
              <button
                onClick={() => props.onSetKanaScope('gojuon')}
                className={`px-2.5 sm:px-3 py-1 rounded-lg transition-all ${
                  kanaScope === 'gojuon' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                }`}
              >
                五十音 (46字)
              </button>
              <button
                onClick={() => props.onSetKanaScope('all')}
                className={`px-2.5 sm:px-3 py-1 rounded-lg transition-all ${
                  kanaScope === 'all' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                }`}
              >
                {mode === 'hiragana' ? '濁音・全文字 (71字)' : '濁音・全文字 (72字)'}
              </button>
              <button
                onClick={() => props.onSetKanaScope('custom_range')}
                className={`px-2.5 sm:px-3 py-1 rounded-lg transition-all ${
                  kanaScope === 'custom_range' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                }`}
              >
                範囲指定
              </button>
            </div>
          </div>

          {kanaScope === 'custom_range' ? (
            <div className="flex items-center gap-3 sm:gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">開始文字</label>
                <input
                  type="text"
                  maxLength={1}
                  value={startChar}
                  onChange={(e) => props.onSetStartChar(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-4 py-2 font-bold text-center text-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              <ArrowRight className="text-slate-300 dark:text-slate-600 mt-5 shrink-0" />
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">終了文字</label>
                <input
                  type="text"
                  maxLength={1}
                  value={endChar}
                  onChange={(e) => props.onSetEndChar(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-4 py-2 font-bold text-center text-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {mode === 'hiragana'
                ? kanaScope === 'gojuon'
                  ? '「あ」から「ん」までの清音46文字を五十音順（あ行〜わ行）で書き出します。'
                  : '濁音（が・ざ・だ・ば）、半濁音（ぱ）、拗音（っ・ゃ・ゅ・ょ等）を含むすべてのひらがなを網羅します。'
                : kanaScope === 'gojuon'
                ? '「ア」から「ン」までの清音46文字を五十音順で書き出します。'
                : '濁音（ガ・ザ・ダ・バ）、半濁音（パ）、長音符（ー）などを含むすべてのカタカナを網羅します。'}
            </p>
          )}

          <div className="max-h-24 overflow-y-auto p-2.5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            {currentSequence.map((c, i) => (
              <span
                key={i}
                onClick={() => props.onSetPreviewChar(c)}
                className={`w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer transition-all ${
                  previewChar === c
                    ? 'bg-indigo-600 text-white font-bold'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400'
                }`}
              >
                {c}
              </span>
            ))}
          </div>
        </div>
      )}

      {mode === 'alphabet' && (
        <div className="bg-slate-50 dark:bg-slate-800/50 p-4 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4 animate-fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <Type size={16} className="text-indigo-600 dark:text-indigo-400" /> アルファベット設定
            </h3>
            <div className="flex flex-wrap bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-1 text-xs font-bold gap-1">
              <button
                onClick={() => {
                  props.onSetAlphaCase('upper');
                  props.onSetStartChar('A');
                  props.onSetEndChar('Z');
                }}
                className={`px-3 py-1 rounded-lg transition-all ${
                  alphaCase === 'upper' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                }`}
              >
                大文字 (A〜Z)
              </button>
              <button
                onClick={() => {
                  props.onSetAlphaCase('lower');
                  props.onSetStartChar('a');
                  props.onSetEndChar('z');
                }}
                className={`px-3 py-1 rounded-lg transition-all ${
                  alphaCase === 'lower' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                }`}
              >
                小文字 (a〜z)
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">開始文字</label>
              <input
                type="text"
                maxLength={1}
                value={startChar}
                onChange={(e) => props.onSetStartChar(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-4 py-2 font-bold text-center text-lg focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <ArrowRight className="text-slate-300 dark:text-slate-600 mt-5 shrink-0" />
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">終了文字</label>
              <input
                type="text"
                maxLength={1}
                value={endChar}
                onChange={(e) => props.onSetEndChar(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-4 py-2 font-bold text-center text-lg focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
          </div>

          <div className="max-h-24 overflow-y-auto p-2.5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            {currentSequence.map((c, i) => (
              <span
                key={i}
                onClick={() => props.onSetPreviewChar(c)}
                className={`w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer transition-all ${
                  previewChar === c
                    ? 'bg-indigo-600 text-white font-bold'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400'
                }`}
              >
                {c}
              </span>
            ))}
          </div>
        </div>
      )}

      {mode === 'kanji' && (
        <div className="bg-slate-50 dark:bg-slate-800/50 p-4 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4 animate-fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <BookOpen size={16} className="text-indigo-600 dark:text-indigo-400" /> 漢検レベル別 漢字の絞り込み
            </h3>
            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums self-start sm:self-auto">
              {currentKankenLevel.characters.length}字中 {selectedKanjiSet.size}字 選択中
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {KANKEN_DATA.map((lvl) => (
              <button
                key={lvl.id}
                onClick={() => props.onLevelChange(lvl.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all tabular-nums ${
                  selectedKankenId === lvl.id
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {lvl.name} ({lvl.count}字)
              </button>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between">
            <div>
              <span className="font-bold text-slate-800 dark:text-slate-100">{currentKankenLevel.name}：</span>
              <span className="text-indigo-600 dark:text-indigo-400 font-bold mr-2">{currentKankenLevel.target}</span>
              <span className="text-slate-400 dark:text-slate-500">{currentKankenLevel.description}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="relative flex-1 min-w-[160px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="この級の漢字を検索..."
                value={kanjiSearchQuery}
                onChange={(e) => props.onSetKanjiSearchQuery(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl pl-9 pr-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
              <button
                onClick={props.onSelectAllKanji}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors flex items-center gap-1"
              >
                <CheckSquare size={13} /> 全選択
              </button>
              <button
                onClick={props.onClearAllKanji}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1"
              >
                <Square size={13} /> 全解除
              </button>
              <button
                onClick={() => props.onSelectFirstNKanji(20)}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
              >
                先頭20字
              </button>
              <button
                onClick={() => props.onSelectFirstNKanji(50)}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
              >
                先頭50字
              </button>
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto p-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 grid grid-cols-6 sm:grid-cols-10 md:grid-cols-12 gap-1.5">
            {filteredKanji.map((char) => {
              const isSelected = selectedKanjiSet.has(char);
              return (
                <button
                  key={char}
                  onClick={() => {
                    props.onToggleKanji(char);
                    props.onSetPreviewChar(char);
                  }}
                  title={`クリックで選択/解除: ${char}`}
                  className={`h-9 rounded-lg font-bold text-sm transition-all flex items-center justify-center relative ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-sm ring-1 ring-indigo-400'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200/60 dark:border-slate-700'
                  }`}
                >
                  {char}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {mode === 'numbers' && (
        <div className="bg-slate-50 dark:bg-slate-800/50 p-4 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4 animate-fade-in">
          <h3 className="text-sm font-black text-slate-700 dark:text-slate-200 flex items-center gap-2">
            <Type size={16} className="text-indigo-600 dark:text-indigo-400" /> 数字範囲設定
          </h3>
          <div className="flex items-center gap-3 sm:gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">開始番号</label>
              <input
                type="number"
                value={numberStart}
                onChange={(e) => props.onSetNumberStart(parseInt(e.target.value) || 0)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-4 py-2 font-bold tabular-nums text-center text-lg focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <ArrowRight className="text-slate-300 dark:text-slate-600 mt-5 shrink-0" />
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">終了番号</label>
              <input
                type="number"
                value={numberEnd}
                onChange={(e) => props.onSetNumberEnd(parseInt(e.target.value) || 0)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-4 py-2 font-bold tabular-nums text-center text-lg focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {mode === 'custom' && (
        <div className="bg-slate-50 dark:bg-slate-800/50 p-4 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4 animate-fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <Type size={16} className="text-indigo-600 dark:text-indigo-400" /> 自由入力・リスト設定
            </h3>
            <div className="flex flex-wrap bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-1 text-xs font-bold gap-1">
              {[
                { id: 'newline', label: '改行区切り' },
                { id: 'comma', label: 'カンマ区切り' },
                { id: 'char', label: '1文字ずつ' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => props.onSetCustomDelimiter(opt.id as CustomDelimiter)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    customDelimiter === opt.id ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            value={customText}
            onChange={(e) => props.onSetCustomText(e.target.value)}
            rows={4}
            placeholder="画像化したい文字や単語を入力してください..."
            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-2xl p-4 text-sm outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed font-mono"
          />
        </div>
      )}

      {/* 2. FILENAME POLICY SETTINGS */}
      <div className="bg-slate-50 dark:bg-slate-800/50 p-4 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4">
        <h3 className="text-sm font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
          <FileText size={16} className="text-indigo-600 dark:text-indigo-400" /> 2. ファイル名の方針（命名ルール）
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {[
            { id: 'index_char', label: '連番_文字', example: '001_あ.png' },
            { id: 'char_index', label: '文字_連番', example: 'あ_001.png' },
            { id: 'char_only', label: '文字のみ', example: 'あ.png' },
            { id: 'index_only', label: '連番のみ', example: '001.png' },
            { id: 'prefix_index', label: '接頭辞+連番', example: 'img_001.png' },
            { id: 'custom', label: 'カスタム書式', example: '{index}_{char}' },
          ].map((pat) => (
            <button
              key={pat.id}
              onClick={() => props.onSetFilenamePattern(pat.id as FilenamePattern)}
              className={`p-2.5 rounded-xl border text-left transition-all ${
                filenamePattern === pat.id
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <div className="text-xs font-bold">{pat.label}</div>
              <div className={`text-[10px] ${filenamePattern === pat.id ? 'text-indigo-200' : 'text-slate-400 dark:text-slate-500'}`}>
                例: {pat.example}
              </div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">接頭辞 (プレフィックス)</label>
            <input
              type="text"
              value={filePrefix}
              onChange={(e) => props.onSetFilePrefix(e.target.value)}
              placeholder="例: kanji, item"
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">ゼロ埋め桁数</label>
            <select
              value={paddingDigits}
              onChange={(e) => props.onSetPaddingDigits(Number(e.target.value))}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
            >
              <option value={0}>なし (1, 2, ...)</option>
              <option value={2}>2桁 (01, 02, ...)</option>
              <option value={3}>3桁 (001, 002, ...)</option>
              <option value={4}>4桁 (0001, 0002, ...)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">開始番号</label>
            <input
              type="number"
              value={startNumber}
              onChange={(e) => props.onSetStartNumber(parseInt(e.target.value) || 0)}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-xs tabular-nums focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
        </div>

        {filenamePattern === 'custom' && (
          <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-1">
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400">カスタムフォーマット (タグ使用可能)</label>
            <input
              type="text"
              value={customPattern}
              onChange={(e) => props.onSetCustomPattern(e.target.value)}
              placeholder="{prefix}_{index}_{char}"
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-1.5 text-xs font-mono outline-none"
            />
            <p className="text-[10px] text-slate-400 dark:text-slate-500">
              利用可能なタグ: <code className="text-indigo-600 dark:text-indigo-400">&#123;index&#125;</code> (連番), <code className="text-indigo-600 dark:text-indigo-400">&#123;char&#125;</code> (文字), <code className="text-indigo-600 dark:text-indigo-400">&#123;prefix&#125;</code> (接頭辞)
            </p>
          </div>
        )}

        <div className="bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50 rounded-2xl p-3.5">
          <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 block mb-1">
            生成されるファイル名プレビュー:
          </span>
          <div className="font-mono text-xs text-indigo-900 dark:text-indigo-200 flex flex-wrap gap-2">
            {previewFilenames.map((fn, i) => (
              <span key={i} className="bg-white dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-indigo-200/80 dark:border-indigo-800/70 shadow-2xs">
                {fn}
              </span>
            ))}
            {currentSequence.length > 3 && (
              <span className="text-indigo-400 py-1 font-bold tabular-nums">... 他 {currentSequence.length - 3} 件</span>
            )}
          </div>
        </div>
      </div>

      {/* 3. DESIGN & STYLING SETTINGS */}
      <div className="bg-slate-50 dark:bg-slate-800/50 p-4 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4">
        <h3 className="text-sm font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
          <Palette size={16} className="text-indigo-600 dark:text-indigo-400" /> 3. デザイン＆画像設定
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">文字色</label>
            <div className="flex gap-2">
              <input
                type="color"
                value={textColor}
                onChange={(e) => props.onSetTextColor(e.target.value)}
                className="w-9 h-9 rounded-lg cursor-pointer border-none p-0 bg-transparent shrink-0"
              />
              <input
                type="text"
                value={textColor}
                onChange={(e) => props.onSetTextColor(e.target.value)}
                className="flex-1 min-w-0 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 font-mono uppercase"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">背景色</label>
            <div className="flex gap-2">
              <input
                type="color"
                value={bgColor}
                onChange={(e) => props.onSetBgColor(e.target.value)}
                disabled={isTransparent}
                className={`w-9 h-9 rounded-lg cursor-pointer border-none p-0 bg-transparent shrink-0 ${isTransparent ? 'opacity-30' : ''}`}
              />
              <input
                type="text"
                value={bgColor}
                onChange={(e) => props.onSetBgColor(e.target.value)}
                disabled={isTransparent}
                className={`flex-1 min-w-0 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 font-mono uppercase ${isTransparent ? 'opacity-30' : ''}`}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="transparent"
            checked={isTransparent}
            onChange={(e) => props.onSetIsTransparent(e.target.checked)}
            className="w-4 h-4 text-indigo-600 rounded border-slate-300 dark:border-slate-600 accent-indigo-600"
          />
          <label htmlFor="transparent" className="text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
            背景を透過する (PNG書き出し時のみ有効)
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">保存形式</label>
            <select
              value={format}
              onChange={(e) => props.onSetFormat(e.target.value as 'png' | 'svg')}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
            >
              <option value="png">PNG画像</option>
              <option value="svg">SVGベクター</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">画像サイズ (px)</label>
            <input
              type="number"
              value={canvasSize}
              onChange={(e) => props.onSetCanvasSize(Number(e.target.value))}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-xs tabular-nums focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">フォントサイズ (px)</label>
            <input
              type="number"
              value={fontSize}
              onChange={(e) => props.onSetFontSize(Number(e.target.value))}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-xs tabular-nums focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">フォント書体</label>
            <select
              value={fontFamily}
              onChange={(e) => props.onSetFontFamily(e.target.value)}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
            >
              <option value="sans-serif">ゴシック体 (標準)</option>
              <option value="serif">明朝体</option>
              <option value="'Kiwi Maru', serif">丸ゴシック (Kiwi)</option>
              <option value="'Yomogi', cursive">手書き風 (Yomogi)</option>
              <option value="monospace">等幅フォント</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SequenceConfigPanel;
