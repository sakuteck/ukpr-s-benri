import React, { useState, useEffect, useMemo } from 'react';
import { Layers, PenTool } from 'lucide-react';
import { KANKEN_DATA } from '../../data/kankenKanji';
import {
  CharacterMode,
  CustomDelimiter,
  FilenamePattern,
  KanaScope,
  computeCharacterSequence,
  exportSequenceImagesZip,
  formatSequenceFilename,
} from './sequence/sequenceHelpers';
import SequenceConfigPanel from './sequence/SequenceConfigPanel';
import SequencePreviewPanel from './sequence/SequencePreviewPanel';

export const SequenceImageGenerator: React.FC = () => {
  const [mode, setMode] = useState<CharacterMode>('hiragana');
  const [startChar, setStartChar] = useState('あ');
  const [endChar, setEndChar] = useState('お');

  const [numberStart, setNumberStart] = useState<number>(1);
  const [numberEnd, setNumberEnd] = useState<number>(10);
  const [alphaCase, setAlphaCase] = useState<'upper' | 'lower'>('upper');
  const [kanaScope, setKanaScope] = useState<KanaScope>('gojuon');

  const [selectedKankenId, setSelectedKankenId] = useState<string>('10');
  const [kanjiSearchQuery, setKanjiSearchQuery] = useState('');
  const [selectedKanjiSet, setSelectedKanjiSet] = useState<Set<string>>(
    new Set(KANKEN_DATA[0].characters)
  );

  const [customText, setCustomText] = useState('春\n夏\n秋\n冬');
  const [customDelimiter, setCustomDelimiter] = useState<CustomDelimiter>('newline');

  const [format, setFormat] = useState<'png' | 'svg'>('png');
  const [textColor, setTextColor] = useState('#1e293b');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [fontSize, setFontSize] = useState(160);
  const [canvasSize, setCanvasSize] = useState(512);
  const [fontFamily, setFontFamily] = useState('sans-serif');
  const [isTransparent, setIsTransparent] = useState(false);

  const [filenamePattern, setFilenamePattern] = useState<FilenamePattern>('index_char');
  const [filePrefix, setFilePrefix] = useState('');
  const [paddingDigits, setPaddingDigits] = useState<number>(3);
  const [startNumber, setStartNumber] = useState<number>(1);
  const [customPattern, setCustomPattern] = useState('{index}_{char}');

  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number }>({ current: 0, total: 0 });
  const [previewChar, setPreviewChar] = useState('あ');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentKankenLevel = useMemo(
    () => KANKEN_DATA.find((k) => k.id === selectedKankenId) || KANKEN_DATA[0],
    [selectedKankenId]
  );

  const handleLevelChange = (levelId: string) => {
    setSelectedKankenId(levelId);
    const target = KANKEN_DATA.find((k) => k.id === levelId);
    if (target) setSelectedKanjiSet(new Set(target.characters));
  };

  const currentSequence = useMemo(
    () =>
      computeCharacterSequence({
        mode,
        numberStart,
        numberEnd,
        alphaCase,
        startChar,
        endChar,
        kanaScope,
        currentKankenLevel,
        selectedKanjiSet,
        customText,
        customDelimiter,
      }),
    [
      mode,
      numberStart,
      numberEnd,
      alphaCase,
      startChar,
      endChar,
      kanaScope,
      currentKankenLevel,
      selectedKanjiSet,
      customText,
      customDelimiter,
    ]
  );

  useEffect(() => {
    setPreviewChar(currentSequence.length > 0 ? currentSequence[0] : '-');
  }, [currentSequence]);

  const filenameRules = useMemo(
    () => ({ filenamePattern, filePrefix, paddingDigits, startNumber, customPattern, format }),
    [filenamePattern, filePrefix, paddingDigits, startNumber, customPattern, format]
  );

  const previewFilenames = useMemo(() => {
    if (currentSequence.length === 0) return [];
    return currentSequence.slice(0, 3).map((char, i) => formatSequenceFilename(i, char, filenameRules));
  }, [currentSequence, filenameRules]);

  const handleDownloadZip = async () => {
    if (currentSequence.length === 0) {
      setErrorMsg('書き出す文字が選択されていません。');
      return;
    }

    setErrorMsg(null);
    setIsGenerating(true);
    setProgress({ current: 0, total: currentSequence.length });

    let zipBaseName = 'sequence_images';
    if (mode === 'kanji') zipBaseName = `kanji_${currentKankenLevel.name}_${currentSequence.length}chars`;
    else if (mode === 'hiragana') zipBaseName = `hiragana_${currentSequence.length}chars`;
    else if (mode === 'katakana') zipBaseName = `katakana_${currentSequence.length}chars`;
    else if (mode === 'alphabet') zipBaseName = `alphabet_${alphaCase}_${currentSequence.length}chars`;
    else if (mode === 'numbers') zipBaseName = `numbers_${numberStart}_to_${numberEnd}`;

    try {
      await exportSequenceImagesZip({
        sequence: currentSequence,
        rules: filenameRules,
        style: { format, canvasSize, fontSize, fontFamily, textColor, bgColor, isTransparent },
        zipBaseName,
        onProgress: (current, total) => setProgress({ current, total }),
      });
    } catch (error) {
      console.error('Generation failed:', error);
      setErrorMsg('生成中にエラーが発生しました。');
    } finally {
      setIsGenerating(false);
      setProgress({ current: 0, total: 0 });
    }
  };

  const toggleKanji = (char: string) => {
    setSelectedKanjiSet((prev) => {
      const next = new Set(prev);
      if (next.has(char)) next.delete(char);
      else next.add(char);
      return next;
    });
  };

  const filteredKanji = useMemo(() => {
    if (!kanjiSearchQuery.trim()) return currentKankenLevel.characters;
    return currentKankenLevel.characters.filter((c) => c.includes(kanjiSearchQuery.trim()));
  }, [currentKankenLevel, kanjiSearchQuery]);

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 md:p-8 bg-white dark:bg-slate-900 rounded-3xl shadow-xl dark:shadow-black/30 border border-slate-100 dark:border-slate-800 animate-fade-in font-sans">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 pb-6 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start sm:items-center gap-4">
          <div className="w-12 h-12 sm:w-14 sm:h-14 bg-gradient-to-tr from-indigo-600 to-violet-500 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-indigo-100 dark:shadow-indigo-950/50 shrink-0">
            <Layers size={26} />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-800 dark:text-slate-100 tracking-tight flex flex-wrap items-center gap-2">
              連番画像メーカー
              <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">· 漢検・かな・英数対応</span>
            </h2>
            <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-1">
              ひらがな・カタカナ・アルファベット・漢検漢字や数字を、指定した命名ルールでまとめて画像生成・ZIP保存します。
            </p>
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-2xl px-5 py-3 text-right shrink-0 self-start md:self-auto">
          <span className="text-xs text-slate-400 dark:text-slate-500 block font-bold">出力予定枚数</span>
          <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
            {currentSequence.length} <span className="text-sm font-bold text-slate-500 dark:text-slate-400">枚</span>
          </span>
        </div>
      </div>

      <div className="mb-8">
        <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3">
          1. 文字の種類を選択
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {[
            { id: 'hiragana', label: 'ひらがな', renderIcon: () => <span className="font-bold text-base leading-none">あ</span>, desc: '五十音・全音' },
            { id: 'katakana', label: 'カタカナ', renderIcon: () => <span className="font-bold text-base leading-none">ア</span>, desc: '五十音・全音' },
            { id: 'alphabet', label: 'アルファベット', renderIcon: () => <span className="font-bold text-base leading-none">A-z</span>, desc: '大文字・小文字' },
            { id: 'kanji', label: '漢字（漢検）', renderIcon: () => <span className="font-bold text-base leading-none">漢</span>, desc: '10級〜2級' },
            { id: 'numbers', label: '数字', renderIcon: () => <span className="font-bold text-base leading-none">123</span>, desc: '連番・指定範囲' },
            { id: 'custom', label: '自由入力', renderIcon: () => <PenTool size={18} />, desc: '改行・リスト' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setMode(item.id as CharacterMode);
                setErrorMsg(null);
                if (item.id === 'hiragana') {
                  setStartChar('あ');
                  setEndChar('お');
                } else if (item.id === 'katakana') {
                  setStartChar('ア');
                  setEndChar('オ');
                } else if (item.id === 'alphabet') {
                  setStartChar(alphaCase === 'upper' ? 'A' : 'a');
                  setEndChar(alphaCase === 'upper' ? 'Z' : 'z');
                }
              }}
              className={`p-3 rounded-2xl border text-left transition-all relative overflow-hidden ${
                mode === item.id
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-200 dark:shadow-indigo-950/50 ring-2 ring-indigo-300 dark:ring-indigo-500/40 ring-offset-1 dark:ring-offset-slate-900'
                  : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <div className="h-6 flex items-center mb-1">{item.renderIcon()}</div>
              <div className="text-sm font-bold truncate">{item.label}</div>
              <div className={`text-[10px] truncate ${mode === item.id ? 'text-indigo-100' : 'text-slate-400 dark:text-slate-500'}`}>
                {item.desc}
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 sm:gap-8">
        <SequenceConfigPanel
          mode={mode}
          kanaScope={kanaScope}
          startChar={startChar}
          endChar={endChar}
          alphaCase={alphaCase}
          numberStart={numberStart}
          numberEnd={numberEnd}
          customText={customText}
          customDelimiter={customDelimiter}
          currentSequence={currentSequence}
          previewChar={previewChar}
          selectedKankenId={selectedKankenId}
          currentKankenLevel={currentKankenLevel}
          selectedKanjiSet={selectedKanjiSet}
          kanjiSearchQuery={kanjiSearchQuery}
          filteredKanji={filteredKanji}
          filenamePattern={filenamePattern}
          filePrefix={filePrefix}
          paddingDigits={paddingDigits}
          startNumber={startNumber}
          customPattern={customPattern}
          previewFilenames={previewFilenames}
          textColor={textColor}
          bgColor={bgColor}
          isTransparent={isTransparent}
          format={format}
          canvasSize={canvasSize}
          fontSize={fontSize}
          fontFamily={fontFamily}
          onSetKanaScope={setKanaScope}
          onSetStartChar={setStartChar}
          onSetEndChar={setEndChar}
          onSetAlphaCase={setAlphaCase}
          onSetNumberStart={setNumberStart}
          onSetNumberEnd={setNumberEnd}
          onSetCustomText={setCustomText}
          onSetCustomDelimiter={setCustomDelimiter}
          onSetPreviewChar={setPreviewChar}
          onLevelChange={handleLevelChange}
          onSetKanjiSearchQuery={setKanjiSearchQuery}
          onToggleKanji={toggleKanji}
          onSelectAllKanji={() => setSelectedKanjiSet(new Set(currentKankenLevel.characters))}
          onClearAllKanji={() => setSelectedKanjiSet(new Set())}
          onSelectFirstNKanji={(n) => setSelectedKanjiSet(new Set(currentKankenLevel.characters.slice(0, n)))}
          onSetFilenamePattern={setFilenamePattern}
          onSetFilePrefix={setFilePrefix}
          onSetPaddingDigits={setPaddingDigits}
          onSetStartNumber={setStartNumber}
          onSetCustomPattern={setCustomPattern}
          onSetTextColor={setTextColor}
          onSetBgColor={setBgColor}
          onSetIsTransparent={setIsTransparent}
          onSetFormat={setFormat}
          onSetCanvasSize={setCanvasSize}
          onSetFontSize={setFontSize}
          onSetFontFamily={setFontFamily}
        />

        <SequencePreviewPanel
          canvasSize={canvasSize}
          fontSize={fontSize}
          fontFamily={fontFamily}
          textColor={textColor}
          bgColor={bgColor}
          isTransparent={isTransparent}
          format={format}
          previewChar={previewChar}
          currentSequence={currentSequence}
          previewFilenames={previewFilenames}
          errorMsg={errorMsg}
          isGenerating={isGenerating}
          progress={progress}
          onSetPreviewChar={setPreviewChar}
          onDownloadZip={handleDownloadZip}
        />
      </div>
    </div>
  );
};

export default SequenceImageGenerator;
