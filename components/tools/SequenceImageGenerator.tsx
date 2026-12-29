import React, { useState, useRef, useEffect, useMemo } from 'react';
import { zipSync, strToU8 } from 'fflate';
import { 
  Download, 
  Type, 
  Palette, 
  Settings, 
  Layers, 
  ArrowRight, 
  Search, 
  Check, 
  BookOpen, 
  Sparkles,
  FileText,
  RotateCcw,
  CheckSquare,
  Square,
  PenTool
} from 'lucide-react';
import { 
  KANKEN_DATA, 
  HIRAGANA_GOJUON, 
  HIRAGANA_ALL, 
  KATAKANA_GOJUON, 
  KATAKANA_ALL, 
  ALPHABET_UPPER, 
  ALPHABET_LOWER, 
  NUMBERS_0_9,
  KankenLevelInfo 
} from '../../data/kankenKanji';

type CharacterMode = 'numbers' | 'alphabet' | 'hiragana' | 'katakana' | 'kanji' | 'custom';
type FilenamePattern = 'index_char' | 'char_index' | 'char_only' | 'index_only' | 'prefix_index' | 'custom';

export const SequenceImageGenerator: React.FC = () => {
  // Mode selection
  const [mode, setMode] = useState<CharacterMode>('hiragana');

  // Range inputs for Numbers / Alphabet / Hiragana / Katakana
  const [startChar, setStartChar] = useState('あ');
  const [endChar, setEndChar] = useState('お');

  // Preset sub-options
  const [numberStart, setNumberStart] = useState<number>(1);
  const [numberEnd, setNumberEnd] = useState<number>(10);
  const [alphaCase, setAlphaCase] = useState<'upper' | 'lower'>('upper');
  const [kanaScope, setKanaScope] = useState<'gojuon' | 'all' | 'custom_range'>('gojuon');

  // Kanji / Kanken state
  const [selectedKankenId, setSelectedKankenId] = useState<string>('10');
  const [kanjiSearchQuery, setKanjiSearchQuery] = useState('');
  const [selectedKanjiSet, setSelectedKanjiSet] = useState<Set<string>>(
    new Set(KANKEN_DATA[0].characters)
  );

  // Custom text list
  const [customText, setCustomText] = useState('春\n夏\n秋\n冬');
  const [customDelimiter, setCustomDelimiter] = useState<'newline' | 'comma' | 'char'>('newline');

  // Design & Canvas settings
  const [format, setFormat] = useState<'png' | 'svg'>('png');
  const [textColor, setTextColor] = useState('#1e293b');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [fontSize, setFontSize] = useState(160);
  const [canvasSize, setCanvasSize] = useState(512);
  const [fontFamily, setFontFamily] = useState('sans-serif');
  const [isTransparent, setIsTransparent] = useState(false);

  // Filename Policy Settings
  const [filenamePattern, setFilenamePattern] = useState<FilenamePattern>('index_char');
  const [filePrefix, setFilePrefix] = useState('');
  const [paddingDigits, setPaddingDigits] = useState<number>(3);
  const [startNumber, setStartNumber] = useState<number>(1);
  const [customPattern, setCustomPattern] = useState('{index}_{char}');

  // Progress & Preview
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number }>({ current: 0, total: 0 });
  const [previewChar, setPreviewChar] = useState('あ');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Synchronize initial kanji selection when level changes
  const currentKankenLevel = useMemo(() => {
    return KANKEN_DATA.find(k => k.id === selectedKankenId) || KANKEN_DATA[0];
  }, [selectedKankenId]);

  const handleLevelChange = (levelId: string) => {
    setSelectedKankenId(levelId);
    const target = KANKEN_DATA.find(k => k.id === levelId);
    if (target) {
      setSelectedKanjiSet(new Set(target.characters));
    }
  };

  // Generate sequence items based on current mode
  const currentSequence = useMemo((): string[] => {
    switch (mode) {
      case 'numbers': {
        const seq: string[] = [];
        const start = Math.min(numberStart, numberEnd);
        const end = Math.max(numberStart, numberEnd);
        for (let i = start; i <= end; i++) {
          seq.push(i.toString());
        }
        return seq;
      }
      case 'alphabet': {
        const list = alphaCase === 'upper' ? ALPHABET_UPPER : ALPHABET_LOWER;
        const sIdx = list.indexOf(startChar.toUpperCase());
        const eIdx = list.indexOf(endChar.toUpperCase());
        if (sIdx !== -1 && eIdx !== -1) {
          const start = Math.min(sIdx, eIdx);
          const end = Math.max(sIdx, eIdx);
          return list.slice(start, end + 1).map(c => alphaCase === 'upper' ? c : c.toLowerCase());
        }
        return alphaCase === 'upper' ? ALPHABET_UPPER : ALPHABET_LOWER;
      }
      case 'hiragana': {
        if (kanaScope === 'all') return HIRAGANA_ALL;
        if (kanaScope === 'gojuon') return HIRAGANA_GOJUON;
        
        // Range search in Gojuon
        const sIdx = HIRAGANA_GOJUON.indexOf(startChar);
        const eIdx = HIRAGANA_GOJUON.indexOf(endChar);
        if (sIdx !== -1 && eIdx !== -1) {
          const start = Math.min(sIdx, eIdx);
          const end = Math.max(sIdx, eIdx);
          return HIRAGANA_GOJUON.slice(start, end + 1);
        }
        return HIRAGANA_GOJUON;
      }
      case 'katakana': {
        if (kanaScope === 'all') return KATAKANA_ALL;
        if (kanaScope === 'gojuon') return KATAKANA_GOJUON;
        
        const sIdx = KATAKANA_GOJUON.indexOf(startChar);
        const eIdx = KATAKANA_GOJUON.indexOf(endChar);
        if (sIdx !== -1 && eIdx !== -1) {
          const start = Math.min(sIdx, eIdx);
          const end = Math.max(sIdx, eIdx);
          return KATAKANA_GOJUON.slice(start, end + 1);
        }
        return KATAKANA_GOJUON;
      }
      case 'kanji': {
        // Return selected kanji in natural order
        return currentKankenLevel.characters.filter(c => selectedKanjiSet.has(c));
      }
      case 'custom': {
        if (!customText.trim()) return [];
        if (customDelimiter === 'newline') {
          return customText.split('\n').map(s => s.trim()).filter(Boolean);
        } else if (customDelimiter === 'comma') {
          return customText.split(/[,、]/).map(s => s.trim()).filter(Boolean);
        } else {
          // Each single character
          return Array.from(customText.replace(/\s+/g, ''));
        }
      }
      default:
        return ['1', '2', '3'];
    }
  }, [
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
    customDelimiter
  ]);

  // Update preview char whenever sequence changes
  useEffect(() => {
    if (currentSequence.length > 0) {
      setPreviewChar(currentSequence[0]);
    } else {
      setPreviewChar('-');
    }
  }, [currentSequence]);

  // Generate filename for a given index and character
  const getFileName = (indexInSeq: number, text: string): string => {
    const rawNum = startNumber + indexInSeq;
    const formattedIndex = paddingDigits > 0 ? String(rawNum).padStart(paddingDigits, '0') : String(rawNum);
    const prefixStr = filePrefix ? `${filePrefix}_` : '';

    let baseName = '';
    switch (filenamePattern) {
      case 'index_char':
        baseName = `${prefixStr}${formattedIndex}_${text}`;
        break;
      case 'char_index':
        baseName = `${prefixStr}${text}_${formattedIndex}`;
        break;
      case 'char_only':
        baseName = `${prefixStr}${text}`;
        break;
      case 'index_only':
        baseName = `${prefixStr}${formattedIndex}`;
        break;
      case 'prefix_index':
        baseName = `${filePrefix || 'img'}_${formattedIndex}`;
        break;
      case 'custom':
        baseName = customPattern
          .replace('{prefix}', filePrefix)
          .replace('{index}', formattedIndex)
          .replace('{char}', text)
          .replace(/__+/g, '_');
        break;
      default:
        baseName = `${formattedIndex}_${text}`;
    }

    // Sanitize illegal filename characters
    const sanitized = baseName.replace(/[/\\?%*:|"<>]/g, '_');
    return `${sanitized}.${format}`;
  };

  // Filename previews
  const previewFilenames = useMemo(() => {
    if (currentSequence.length === 0) return [];
    const sample = currentSequence.slice(0, 3);
    return sample.map((char, i) => getFileName(i, char));
  }, [currentSequence, filenamePattern, filePrefix, paddingDigits, startNumber, customPattern, format]);

  // Canvas drawing
  const drawToCanvas = (text: string, canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = canvasSize;
    canvas.height = canvasSize;

    // Background
    if (isTransparent && format === 'png') {
      ctx.clearRect(0, 0, canvasSize, canvasSize);
    } else {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, canvasSize, canvasSize);
    }

    // Text
    ctx.fillStyle = textColor;
    ctx.font = `bold ${fontSize}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvasSize / 2, canvasSize / 2);
  };

  // SVG generation
  const generateSvg = (text: string): string => {
    const bg = isTransparent ? 'none' : bgColor;
    return `
      <svg width="${canvasSize}" height="${canvasSize}" viewBox="0 0 ${canvasSize} ${canvasSize}" xmlns="http://www.w3.org/2000/svg">
        ${!isTransparent ? `<rect width="100%" height="100%" fill="${bg}" />` : ''}
        <text 
          x="50%" 
          y="50%" 
          font-family="${fontFamily}" 
          font-size="${fontSize}" 
          font-weight="bold" 
          fill="${textColor}" 
          text-anchor="middle" 
          dominant-baseline="central"
        >${text}</text>
      </svg>
    `.trim();
  };

  // Bulk ZIP download
  const handleDownloadZip = async () => {
    if (currentSequence.length === 0) {
      setErrorMsg('書き出す文字が選択されていません。');
      return;
    }

    setErrorMsg(null);
    setIsGenerating(true);
    setProgress({ current: 0, total: currentSequence.length });
    const zipFiles: Record<string, Uint8Array> = {};
    const canvas = document.createElement('canvas');

    try {
      for (let i = 0; i < currentSequence.length; i++) {
        const text = currentSequence[i];
        const fileName = getFileName(i, text);

        if (format === 'png') {
          drawToCanvas(text, canvas);
          const dataUrl = canvas.toDataURL('image/png');
          const base64Data = dataUrl.split(',')[1];
          const binaryStr = atob(base64Data);
          const bytes = new Uint8Array(binaryStr.length);
          for (let b = 0; b < binaryStr.length; b++) {
            bytes[b] = binaryStr.charCodeAt(b);
          }
          zipFiles[fileName] = bytes;
        } else {
          const svgContent = generateSvg(text);
          zipFiles[fileName] = strToU8(svgContent);
        }

        setProgress({ current: i + 1, total: currentSequence.length });
        
        // Give UI thread a breath every 15 items
        if (i % 15 === 0) {
          await new Promise(r => setTimeout(r, 0));
        }
      }

      const zipped = zipSync(zipFiles, { level: 6 });
      const content = new Blob([new Uint8Array(zipped)], { type: 'application/zip' });
      const url = URL.createObjectURL(content);
      const link = document.createElement('a');
      link.href = url;
      
      let zipName = 'sequence_images';
      if (mode === 'kanji') {
        zipName = `kanji_${currentKankenLevel.name}_${currentSequence.length}chars`;
      } else if (mode === 'hiragana') {
        zipName = `hiragana_${currentSequence.length}chars`;
      } else if (mode === 'katakana') {
        zipName = `katakana_${currentSequence.length}chars`;
      } else if (mode === 'alphabet') {
        zipName = `alphabet_${alphaCase}_${currentSequence.length}chars`;
      } else if (mode === 'numbers') {
        zipName = `numbers_${numberStart}_to_${numberEnd}`;
      }
      
      link.download = `${zipName}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Generation failed:', error);
      setErrorMsg('生成中にエラーが発生しました。');
    } finally {
      setIsGenerating(false);
      setProgress({ current: 0, total: 0 });
    }
  };

  // Kanji selection helpers
  const toggleKanji = (char: string) => {
    setSelectedKanjiSet(prev => {
      const next = new Set(prev);
      if (next.has(char)) {
        next.delete(char);
      } else {
        next.add(char);
      }
      return next;
    });
  };

  const selectAllKanji = () => {
    setSelectedKanjiSet(new Set(currentKankenLevel.characters));
  };

  const clearAllKanji = () => {
    setSelectedKanjiSet(new Set());
  };

  const selectFirstNKanji = (n: number) => {
    setSelectedKanjiSet(new Set(currentKankenLevel.characters.slice(0, n)));
  };

  const filteredKanji = useMemo(() => {
    if (!kanjiSearchQuery.trim()) return currentKankenLevel.characters;
    return currentKankenLevel.characters.filter(c => c.includes(kanjiSearchQuery.trim()));
  }, [currentKankenLevel, kanjiSearchQuery]);

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 md:p-8 bg-white dark:bg-slate-900 rounded-3xl shadow-xl dark:shadow-black/30 border border-slate-100 dark:border-slate-800 animate-fade-in font-sans">
      {/* Title Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 pb-6 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start sm:items-center gap-4">
          <div className="w-12 h-12 sm:w-14 sm:h-14 bg-gradient-to-tr from-indigo-600 to-violet-500 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-indigo-100 dark:shadow-indigo-950/50 shrink-0">
            <Layers size={26} />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-800 dark:text-slate-100 tracking-tight flex flex-wrap items-center gap-2">
              連番画像メーカー
              <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                · 漢検・かな・英数対応
              </span>
            </h2>
            <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-1">
              ひらがな・カタカナ・アルファベット・漢検漢字や数字を、指定した命名ルールでまとめて画像生成・ZIP保存します。
            </p>
          </div>
        </div>

        {/* Quick summary readout */}
        <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-2xl px-5 py-3 text-right shrink-0 self-start md:self-auto">
          <span className="text-xs text-slate-400 dark:text-slate-500 block font-bold">出力予定枚数</span>
          <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
            {currentSequence.length} <span className="text-sm font-bold text-slate-500 dark:text-slate-400">枚</span>
          </span>
        </div>
      </div>

      {/* Mode Selector Tabs */}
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
          ].map(item => (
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
        {/* Left Column: Source Configuration & Options */}
        <div className="lg:col-span-7 space-y-6">

          {/* MODE: HIRAGANA */}
          {mode === 'hiragana' && (
            <div className="bg-slate-50 dark:bg-slate-800/50 p-4 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4 animate-fade-in">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-sm font-black text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <Type size={16} className="text-indigo-600 dark:text-indigo-400" /> ひらがな設定
                </h3>
                <div className="flex flex-wrap bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-1 text-xs font-bold gap-1">
                  <button
                    onClick={() => setKanaScope('gojuon')}
                    className={`px-2.5 sm:px-3 py-1 rounded-lg transition-all ${
                      kanaScope === 'gojuon' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                    }`}
                  >
                    五十音 (46字)
                  </button>
                  <button
                    onClick={() => setKanaScope('all')}
                    className={`px-2.5 sm:px-3 py-1 rounded-lg transition-all ${
                      kanaScope === 'all' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                    }`}
                  >
                    濁音・全文字 (71字)
                  </button>
                  <button
                    onClick={() => setKanaScope('custom_range')}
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
                      onChange={(e) => setStartChar(e.target.value)}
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
                      onChange={(e) => setEndChar(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-4 py-2 font-bold text-center text-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {kanaScope === 'gojuon' 
                    ? '「あ」から「ん」までの清音46文字を五十音順（あ行〜わ行）で書き出します。' 
                    : '濁音（が・ざ・だ・ば）、半濁音（ぱ）、拗音（っ・ゃ・ゅ・ょ等）を含むすべてのひらがなを網羅します。'}
                </p>
              )}

              {/* Characters chip roll */}
              <div className="max-h-24 overflow-y-auto p-2.5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                {currentSequence.map((c, i) => (
                  <span 
                    key={i} 
                    onClick={() => setPreviewChar(c)}
                    className={`w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer transition-all ${
                      previewChar === c ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400'
                    }`}
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* MODE: KATAKANA */}
          {mode === 'katakana' && (
            <div className="bg-slate-50 dark:bg-slate-800/50 p-4 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4 animate-fade-in">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-sm font-black text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <Type size={16} className="text-indigo-600 dark:text-indigo-400" /> カタカナ設定
                </h3>
                <div className="flex flex-wrap bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-1 text-xs font-bold gap-1">
                  <button
                    onClick={() => setKanaScope('gojuon')}
                    className={`px-2.5 sm:px-3 py-1 rounded-lg transition-all ${
                      kanaScope === 'gojuon' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                    }`}
                  >
                    五十音 (46字)
                  </button>
                  <button
                    onClick={() => setKanaScope('all')}
                    className={`px-2.5 sm:px-3 py-1 rounded-lg transition-all ${
                      kanaScope === 'all' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                    }`}
                  >
                    濁音・全文字 (72字)
                  </button>
                  <button
                    onClick={() => setKanaScope('custom_range')}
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
                      onChange={(e) => setStartChar(e.target.value)}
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
                      onChange={(e) => setEndChar(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-4 py-2 font-bold text-center text-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {kanaScope === 'gojuon' 
                    ? '「ア」から「ン」までの清音46文字を五十音順で書き出します。' 
                    : '濁音（ガ・ザ・ダ・バ）、半濁音（パ）、長音符（ー）などを含むすべてのカタカナを網羅します。'}
                </p>
              )}

              {/* Characters chip roll */}
              <div className="max-h-24 overflow-y-auto p-2.5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                {currentSequence.map((c, i) => (
                  <span 
                    key={i} 
                    onClick={() => setPreviewChar(c)}
                    className={`w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer transition-all ${
                      previewChar === c ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400'
                    }`}
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* MODE: ALPHABET */}
          {mode === 'alphabet' && (
            <div className="bg-slate-50 dark:bg-slate-800/50 p-4 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4 animate-fade-in">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-sm font-black text-slate-700 dark:text-slate-200 flex items-center gap-2">
                  <Type size={16} className="text-indigo-600 dark:text-indigo-400" /> アルファベット設定
                </h3>
                <div className="flex flex-wrap bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-1 text-xs font-bold gap-1">
                  <button
                    onClick={() => {
                      setAlphaCase('upper');
                      setStartChar('A');
                      setEndChar('Z');
                    }}
                    className={`px-3 py-1 rounded-lg transition-all ${
                      alphaCase === 'upper' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                    }`}
                  >
                    大文字 (A〜Z)
                  </button>
                  <button
                    onClick={() => {
                      setAlphaCase('lower');
                      setStartChar('a');
                      setEndChar('z');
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
                    onChange={(e) => setStartChar(e.target.value)}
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
                    onChange={(e) => setEndChar(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-4 py-2 font-bold text-center text-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>

              <div className="max-h-24 overflow-y-auto p-2.5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                {currentSequence.map((c, i) => (
                  <span 
                    key={i} 
                    onClick={() => setPreviewChar(c)}
                    className={`w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer transition-all ${
                      previewChar === c ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400'
                    }`}
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* MODE: KANJI BY KANKEN LEVEL */}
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

              {/* Kanken Level Buttons */}
              <div className="flex flex-wrap gap-1.5">
                {KANKEN_DATA.map((lvl) => (
                  <button
                    key={lvl.id}
                    onClick={() => handleLevelChange(lvl.id)}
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

              {/* Level description banner */}
              <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-100">{currentKankenLevel.name}：</span>
                  <span className="text-indigo-600 dark:text-indigo-400 font-bold mr-2">{currentKankenLevel.target}</span>
                  <span className="text-slate-400 dark:text-slate-500">{currentKankenLevel.description}</span>
                </div>
              </div>

              {/* Search & batch selection tools */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="relative flex-1 min-w-[160px]">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="この級の漢字を検索..."
                    value={kanjiSearchQuery}
                    onChange={(e) => setKanjiSearchQuery(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl pl-9 pr-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                  <button
                    onClick={selectAllKanji}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors flex items-center gap-1"
                  >
                    <CheckSquare size={13} /> 全選択
                  </button>
                  <button
                    onClick={clearAllKanji}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1"
                  >
                    <Square size={13} /> 全解除
                  </button>
                  <button
                    onClick={() => selectFirstNKanji(20)}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                  >
                    先頭20字
                  </button>
                  <button
                    onClick={() => selectFirstNKanji(50)}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                  >
                    先頭50字
                  </button>
                </div>
              </div>

              {/* Kanji Grid Selection */}
              <div className="max-h-56 overflow-y-auto p-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 grid grid-cols-6 sm:grid-cols-10 md:grid-cols-12 gap-1.5">
                {filteredKanji.map((char) => {
                  const isSelected = selectedKanjiSet.has(char);
                  return (
                    <button
                      key={char}
                      onClick={() => {
                        toggleKanji(char);
                        setPreviewChar(char);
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

          {/* MODE: NUMBERS */}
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
                    onChange={(e) => setNumberStart(parseInt(e.target.value) || 0)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-4 py-2 font-bold tabular-nums text-center text-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
                <ArrowRight className="text-slate-300 dark:text-slate-600 mt-5 shrink-0" />
                <div className="flex-1">
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">終了番号</label>
                  <input
                    type="number"
                    value={numberEnd}
                    onChange={(e) => setNumberEnd(parseInt(e.target.value) || 0)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-4 py-2 font-bold tabular-nums text-center text-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* MODE: CUSTOM */}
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
                  ].map(opt => (
                    <button
                      key={opt.id}
                      onClick={() => setCustomDelimiter(opt.id as any)}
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
                onChange={(e) => setCustomText(e.target.value)}
                rows={4}
                placeholder="画像化したい文字や単語を入力してください..."
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-2xl p-4 text-sm outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed font-mono"
              />
            </div>
          )}

          {/* 2. FILENAME POLICY SETTINGS (User Request) */}
          <div className="bg-slate-50 dark:bg-slate-800/50 p-4 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4">
            <h3 className="text-sm font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
              <FileText size={16} className="text-indigo-600 dark:text-indigo-400" /> 2. ファイル名の方針（命名ルール）
            </h3>

            {/* Pattern preset tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                { id: 'index_char', label: '連番_文字', example: '001_あ.png' },
                { id: 'char_index', label: '文字_連番', example: 'あ_001.png' },
                { id: 'char_only', label: '文字のみ', example: 'あ.png' },
                { id: 'index_only', label: '連番のみ', example: '001.png' },
                { id: 'prefix_index', label: '接頭辞+連番', example: 'img_001.png' },
                { id: 'custom', label: 'カスタム書式', example: '{index}_{char}' },
              ].map(pat => (
                <button
                  key={pat.id}
                  onClick={() => setFilenamePattern(pat.id as FilenamePattern)}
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

            {/* Parameter inputs for naming */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">接頭辞 (プレフィックス)</label>
                <input
                  type="text"
                  value={filePrefix}
                  onChange={(e) => setFilePrefix(e.target.value)}
                  placeholder="例: kanji, item"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">ゼロ埋め桁数</label>
                <select
                  value={paddingDigits}
                  onChange={(e) => setPaddingDigits(Number(e.target.value))}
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
                  onChange={(e) => setStartNumber(parseInt(e.target.value) || 0)}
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
                  onChange={(e) => setCustomPattern(e.target.value)}
                  placeholder="{prefix}_{index}_{char}"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-1.5 text-xs font-mono outline-none"
                />
                <p className="text-[10px] text-slate-400 dark:text-slate-500">
                  利用可能なタグ: <code className="text-indigo-600 dark:text-indigo-400">&#123;index&#125;</code> (連番), <code className="text-indigo-600 dark:text-indigo-400">&#123;char&#125;</code> (文字), <code className="text-indigo-600 dark:text-indigo-400">&#123;prefix&#125;</code> (接頭辞)
                </p>
              </div>
            )}

            {/* Live Filename Preview */}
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
                    onChange={(e) => setTextColor(e.target.value)}
                    className="w-9 h-9 rounded-lg cursor-pointer border-none p-0 bg-transparent shrink-0"
                  />
                  <input 
                    type="text" 
                    value={textColor}
                    onChange={(e) => setTextColor(e.target.value)}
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
                    onChange={(e) => setBgColor(e.target.value)}
                    disabled={isTransparent}
                    className={`w-9 h-9 rounded-lg cursor-pointer border-none p-0 bg-transparent shrink-0 ${isTransparent ? 'opacity-30' : ''}`}
                  />
                  <input 
                    type="text" 
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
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
                onChange={(e) => setIsTransparent(e.target.checked)}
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
                  onChange={(e) => setFormat(e.target.value as 'png' | 'svg')}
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
                  onChange={(e) => setCanvasSize(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-xs tabular-nums focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">フォントサイズ (px)</label>
                <input 
                  type="number" 
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-xs tabular-nums focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">フォント書体</label>
                <select 
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value)}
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

        {/* Right Column: Live Preview & ZIP Bulk Download */}
        <div className="lg:col-span-5 flex flex-col space-y-6">
          <div className="sticky top-6 space-y-6">

            {/* Preview Card */}
            <div className="bg-slate-50 dark:bg-slate-800/50 p-5 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 flex flex-col items-center">
              <div className="w-full flex items-center justify-between mb-4">
                <h3 className="text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                  <Sparkles size={14} className="text-indigo-500 dark:text-indigo-400" /> リアルタイムプレビュー
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                  {canvasSize} × {canvasSize} px
                </span>
              </div>

              {/* Canvas Preview Box */}
              <div 
                className="relative border-4 border-white dark:border-slate-700 rounded-3xl overflow-hidden shadow-xl bg-slate-200 dark:bg-slate-900 flex items-center justify-center transition-all w-full max-w-[260px] sm:max-w-[280px] aspect-square mx-auto"
              >
                {/* Checkerboard for transparent background */}
                {isTransparent && (
                  <div 
                    className="absolute inset-0 opacity-20 pointer-events-none" 
                    style={{ 
                      backgroundImage: 'radial-gradient(#000 15%, transparent 15%)', 
                      backgroundSize: '12px 12px' 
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
                    lineHeight: 1
                  }}
                >
                  {previewChar}
                </div>
              </div>

              {/* Sample character picker */}
              <div className="mt-4 w-full">
                <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 block mb-2 text-center">
                  表示プレビュー切替 (クリックで確認):
                </span>
                <div className="flex justify-center gap-2 max-w-full overflow-x-auto py-1">
                  {currentSequence.slice(0, 7).map((c, i) => (
                    <button
                      key={i}
                      onClick={() => setPreviewChar(c)}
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

            {/* ZIP Download Card */}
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

              {/* Progress bar when generating */}
              {isGenerating && (
                <div className="space-y-1.5 animate-fade-in bg-black/20 p-3 rounded-2xl border border-white/10">
                  <div className="flex justify-between text-xs font-bold text-indigo-200 tabular-nums">
                    <span>生成処理中...</span>
                    <span>{progress.current} / {progress.total} 枚 ({Math.round((progress.current / (progress.total || 1)) * 100)}%)</span>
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
                onClick={handleDownloadZip}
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
                形式: <span className="text-indigo-300 uppercase font-mono font-bold">{format}</span> / 解像度: <span className="text-indigo-300 font-mono font-bold">{canvasSize}×{canvasSize}px</span>
                <br />
                命名例: <span className="text-indigo-200 font-mono">{previewFilenames[0] || '001_あ.png'}</span>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
};

export default SequenceImageGenerator;
