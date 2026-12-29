import React from 'react';
import { Check, Unlock, X } from 'lucide-react';
import { EMPTY_SEAT_MARKER } from './seatHelpers';

interface SeatLockModalProps {
  isOpen: boolean;
  selectedSeatIndex: number | null;
  lockedSeats: { [index: number]: string };
  validNames: string[];
  onClose: () => void;
  onSelectPerson: (name: string) => void;
  onUnlockSeat: () => void;
}

const SeatLockModal: React.FC<SeatLockModalProps> = ({
  isOpen,
  selectedSeatIndex,
  lockedSeats,
  validNames,
  onClose,
  onSelectPerson,
  onUnlockSeat,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in font-kiwi"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl w-full sm:max-w-md overflow-hidden flex flex-col max-h-[85dvh] border border-slate-200 dark:border-slate-700 animate-slide-up-sheet sm:animate-scale-up safe-pb"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-slate-50 dark:bg-slate-900/60 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
        </div>
        <div className="p-4 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-slate-50 dark:bg-slate-900/60">
          <h3 className="font-bold text-slate-800 dark:text-slate-100 tabular-nums">
            座席 No.{selectedSeatIndex !== null ? selectedSeatIndex + 1 : ''} の固定設定
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl cursor-pointer"
            aria-label="閉じる"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2">
          <button
            onClick={() => onSelectPerson(EMPTY_SEAT_MARKER)}
            className={`p-3 min-h-[44px] rounded-xl border-2 border-dashed font-bold text-xs flex items-center justify-center gap-1 transition-all ${
              selectedSeatIndex !== null && lockedSeats[selectedSeatIndex] === EMPTY_SEAT_MARKER
                ? 'bg-amber-100 dark:bg-amber-900/50 border-amber-500 text-amber-900 dark:text-amber-200 shadow-xs'
                : 'border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700/50'
            }`}
          >
            {selectedSeatIndex !== null && lockedSeats[selectedSeatIndex] === EMPTY_SEAT_MARKER && (
              <Check size={14} className="text-amber-600 dark:text-amber-400" />
            )}
            <span>[ 空席にする ]</span>
          </button>

          {validNames.map((name, i) => {
            const isCurrentLocked = selectedSeatIndex !== null && lockedSeats[selectedSeatIndex] === name;
            const lockedOtherEntry = Object.entries(lockedSeats).find(
              ([idxStr, val]) => val === name && Number(idxStr) !== selectedSeatIndex
            );

            return (
              <button
                key={i}
                onClick={() => onSelectPerson(name)}
                className={`p-2.5 min-h-[44px] rounded-xl border font-bold text-xs transition-all flex flex-col items-center justify-center relative ${
                  isCurrentLocked
                    ? 'bg-amber-500 text-stone-950 border-amber-500 shadow-xs ring-2 ring-amber-300'
                    : lockedOtherEntry
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-lime-500 dark:hover:border-lime-500 hover:bg-lime-50 dark:hover:bg-lime-950/30'
                }`}
              >
                <div className="flex items-center gap-1 max-w-full">
                  {isCurrentLocked && <Check size={13} className="shrink-0" />}
                  <span className="truncate">{name}</span>
                </div>
                {lockedOtherEntry && (
                  <span className="text-[9px] text-amber-600 dark:text-amber-400 font-normal tabular-nums">
                    (席{Number(lockedOtherEntry[0]) + 1}に固定中)
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="p-4 border-t border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 flex justify-between items-center">
          <button
            onClick={onUnlockSeat}
            className="text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 px-3 py-2 min-h-[40px] rounded-lg text-xs font-bold transition-colors flex items-center gap-1"
          >
            <Unlock size={14} /> 固定解除
          </button>
          <button
            onClick={onClose}
            className="text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 px-4 py-2 min-h-[40px] rounded-lg text-xs font-bold transition-colors"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};

export default SeatLockModal;
