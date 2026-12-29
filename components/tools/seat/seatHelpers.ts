export type DelimiterType = 'newline' | 'comma' | 'space' | 'tab' | 'custom';
export type ViewMode = 'setup' | 'presentation';
export type PresentationType = 'lottery' | 'roulette';

export const EMPTY_SEAT_MARKER = '__EMPTY_SEAT__';

export interface StudentLotteryItem {
  name: string;
  originalIndex: number; // 0-based input index
  seatIndex: number; // 0-based seat index in grid
}

export interface StickLayout {
  angle: number;
  xShift: number;
  yShift: number;
  isBackRow: boolean;
}

export interface LotteryRevealResult {
  student: StudentLotteryItem;
  rowNumber: number;
  colNumber: number;
  seatNumber: number;
}

export const getStickFanLayout = (count: number, idx: number): StickLayout => {
  if (count <= 1) {
    return { angle: 0, xShift: 0, yShift: 0, isBackRow: false };
  }

  // Use 2 staggered rows when remaining sticks > 22 so every single stick stays distinct & clickable
  if (count > 22) {
    const backCount = Math.ceil(count / 2);
    const isBackRow = idx < backCount;
    const rowCount = isBackRow ? backCount : count - backCount;
    const posInRow = isBackRow ? idx : idx - backCount;
    const t = rowCount <= 1 ? 0.5 : posInRow / (rowCount - 1);
    const spread = 34;
    const angle = -spread + t * spread * 2;
    const xShift = (t - 0.5) * 110;
    const yShift = isBackRow ? 18 : 0;
    return { angle, xShift, yShift, isBackRow };
  }

  const t = idx / (count - 1);
  const spread = Math.min(34, Math.max(10, (count - 1) * 3.1));
  const angle = -spread + t * spread * 2;
  const xShift = (t - 0.5) * Math.min(130, count * 10);
  const archBoost = (1 - Math.abs(t - 0.5) * 2) * 8;
  const stagger = count > 12 && idx % 2 === 1 ? -6 : 0;

  return {
    angle,
    xShift,
    yShift: archBoost + stagger,
    isBackRow: false,
  };
};

export const getStickWidthClass = (count: number): string => {
  if (count <= 1) return 'w-10 sm:w-12';
  if (count <= 8) return 'w-7 sm:w-9';
  if (count <= 16) return 'w-5 sm:w-6';
  if (count <= 24) return 'w-4 sm:w-4.5';
  return 'w-3 sm:w-3.5';
};

export const getNameFontClass = (name: string): string => {
  const len = name.length;
  if (len <= 2) return 'text-xl sm:text-2xl md:text-3xl lg:text-4xl';
  if (len <= 4) return 'text-base sm:text-lg md:text-2xl lg:text-3xl';
  if (len <= 6) return 'text-sm sm:text-base md:text-lg lg:text-2xl';
  return 'text-xs sm:text-sm md:text-base lg:text-xl';
};

export const parseValidNames = (
  namesText: string,
  delimiterType: DelimiterType,
  customDelimiter: string
): string[] => {
  let splitPattern: string | RegExp = '\n';
  switch (delimiterType) {
    case 'comma':
      splitPattern = /,|、/;
      break;
    case 'space':
      splitPattern = /\s+/;
      break;
    case 'tab':
      splitPattern = '\t';
      break;
    case 'custom':
      splitPattern = customDelimiter || '\n';
      break;
    case 'newline':
    default:
      splitPattern = '\n';
      break;
  }
  return namesText
    .split(splitPattern)
    .map((n) => n.trim())
    .filter((n) => n !== '');
};

export const buildLotteryOrderList = (
  validNames: string[],
  seatArray: string[]
): StudentLotteryItem[] => {
  if (!seatArray.length) return [];
  const usedSeats = new Set<number>();
  const list: StudentLotteryItem[] = [];

  validNames.forEach((name, origIdx) => {
    const seatIdx = seatArray.findIndex((seatName, idx) => seatName === name && !usedSeats.has(idx));
    if (seatIdx !== -1) {
      usedSeats.add(seatIdx);
      list.push({
        name,
        originalIndex: origIdx,
        seatIndex: seatIdx,
      });
    }
  });
  return list;
};
