import { zipSync, strToU8 } from 'fflate';
import {
  HIRAGANA_GOJUON,
  HIRAGANA_ALL,
  KATAKANA_GOJUON,
  KATAKANA_ALL,
  ALPHABET_UPPER,
  ALPHABET_LOWER,
  KankenLevelInfo,
} from '../../../data/kankenKanji';

export type CharacterMode = 'numbers' | 'alphabet' | 'hiragana' | 'katakana' | 'kanji' | 'custom';
export type FilenamePattern = 'index_char' | 'char_index' | 'char_only' | 'index_only' | 'prefix_index' | 'custom';
export type KanaScope = 'gojuon' | 'all' | 'custom_range';
export type CustomDelimiter = 'newline' | 'comma' | 'char';

export interface SequenceSpecParams {
  mode: CharacterMode;
  numberStart: number;
  numberEnd: number;
  alphaCase: 'upper' | 'lower';
  startChar: string;
  endChar: string;
  kanaScope: KanaScope;
  currentKankenLevel: KankenLevelInfo;
  selectedKanjiSet: Set<string>;
  customText: string;
  customDelimiter: CustomDelimiter;
}

export function computeCharacterSequence(params: SequenceSpecParams): string[] {
  const {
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
  } = params;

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
        return list.slice(start, end + 1).map((c) => (alphaCase === 'upper' ? c : c.toLowerCase()));
      }
      return alphaCase === 'upper' ? ALPHABET_UPPER : ALPHABET_LOWER;
    }
    case 'hiragana': {
      if (kanaScope === 'all') return HIRAGANA_ALL;
      if (kanaScope === 'gojuon') return HIRAGANA_GOJUON;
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
      return currentKankenLevel.characters.filter((c) => selectedKanjiSet.has(c));
    }
    case 'custom': {
      if (!customText.trim()) return [];
      if (customDelimiter === 'newline') {
        return customText.split('\n').map((s) => s.trim()).filter(Boolean);
      }
      if (customDelimiter === 'comma') {
        return customText.split(/[,、]/).map((s) => s.trim()).filter(Boolean);
      }
      return Array.from(customText.replace(/\s+/g, ''));
    }
    default:
      return ['1', '2', '3'];
  }
}

export interface FilenameRuleParams {
  filenamePattern: FilenamePattern;
  filePrefix: string;
  paddingDigits: number;
  startNumber: number;
  customPattern: string;
  format: 'png' | 'svg';
}

export function formatSequenceFilename(
  indexInSeq: number,
  text: string,
  rules: FilenameRuleParams
): string {
  const { filenamePattern, filePrefix, paddingDigits, startNumber, customPattern, format } = rules;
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

  const sanitized = baseName.replace(/[/\\?%*:|"<>]/g, '_');
  return `${sanitized}.${format}`;
}

export interface RenderStyleParams {
  format: 'png' | 'svg';
  canvasSize: number;
  fontSize: number;
  fontFamily: string;
  textColor: string;
  bgColor: string;
  isTransparent: boolean;
}

export function drawSequenceCharToCanvas(
  text: string,
  canvas: HTMLCanvasElement,
  style: RenderStyleParams
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { canvasSize, isTransparent, format, bgColor, textColor, fontSize, fontFamily } = style;
  canvas.width = canvasSize;
  canvas.height = canvasSize;

  if (isTransparent && format === 'png') {
    ctx.clearRect(0, 0, canvasSize, canvasSize);
  } else {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvasSize, canvasSize);
  }

  ctx.fillStyle = textColor;
  ctx.font = `bold ${fontSize}px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvasSize / 2, canvasSize / 2);
}

export function generateSequenceCharSvg(text: string, style: RenderStyleParams): string {
  const { canvasSize, isTransparent, bgColor, fontFamily, fontSize, textColor } = style;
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
}

export async function exportSequenceImagesZip(params: {
  sequence: string[];
  rules: FilenameRuleParams;
  style: RenderStyleParams;
  zipBaseName: string;
  onProgress: (current: number, total: number) => void;
}): Promise<void> {
  const { sequence, rules, style, zipBaseName, onProgress } = params;
  const zipFiles: Record<string, Uint8Array> = {};
  const canvas = document.createElement('canvas');

  for (let i = 0; i < sequence.length; i++) {
    const text = sequence[i];
    const fileName = formatSequenceFilename(i, text, rules);

    if (style.format === 'png') {
      drawSequenceCharToCanvas(text, canvas, style);
      const dataUrl = canvas.toDataURL('image/png');
      const base64Data = dataUrl.split(',')[1];
      const binaryStr = atob(base64Data);
      const bytes = new Uint8Array(binaryStr.length);
      for (let b = 0; b < binaryStr.length; b++) {
        bytes[b] = binaryStr.charCodeAt(b);
      }
      zipFiles[fileName] = bytes;
    } else {
      zipFiles[fileName] = strToU8(generateSequenceCharSvg(text, style));
    }

    onProgress(i + 1, sequence.length);
    if (i % 15 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  const zipped = zipSync(zipFiles, { level: 6 });
  const content = new Blob([new Uint8Array(zipped)], { type: 'application/zip' });
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${zipBaseName}.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
