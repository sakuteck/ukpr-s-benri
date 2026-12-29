import React from 'react';
import ReactDOM from 'react-dom';
import { motion } from 'framer-motion';
import {
  Maximize,
  Minimize,
  Sparkles,
  Volume2,
  VolumeX,
  ArrowLeft,
  HelpCircle,
  Ticket,
  Dices,
  School,
  ArrowRight,
  ListOrdered,
} from 'lucide-react';
import { SeatSoundType } from '../../../utils/seatAudioEngine';
import {
  EMPTY_SEAT_MARKER,
  PresentationType,
  StudentLotteryItem,
  LotteryRevealResult,
  getNameFontClass,
} from './seatHelpers';
import SeatLotteryModal from './SeatLotteryModal';

interface SeatPresentationViewProps {
  presentationType: PresentationType;
  onChangePresentationType: (type: PresentationType) => void;
  rows: number;
  cols: number;
  seats: string[];
  revealedIndices: Set<number>;
  animatingIndices: Set<number>;
  justRevealedSeatIndex: number | null;
  tempNames: { [index: number]: string };
  lotteryOrderList: StudentLotteryItem[];
  unrevealedStudentsInInputOrder: StudentLotteryItem[];
  remainingSticksCount: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onReturnToSetup: () => void;
  onStartRoulette: (index: number) => void;
  onRevealAllRoulette: () => void;
  onOpenLotteryDraw: () => void;
  // Lottery Modal props
  isLotteryModalOpen: boolean;
  activeLotteryStudent: StudentLotteryItem | null;
  pulledStickIndex: number | null;
  isPullingAnim: boolean;
  shakeTrigger: number;
  revealedLotteryResult: LotteryRevealResult | null;
  nextStudentAfterActive: StudentLotteryItem | null;
  onCloseLotteryModal: () => void;
  onPullStick: (stickIdx: number) => void;
  onQuickPullStick: () => void;
  onShakeCylinder: () => void;
  onNextStudentDraw: () => void;
  onTriggerSound: (type: SeatSoundType) => void;
}

const SeatPresentationView: React.FC<SeatPresentationViewProps> = ({
  presentationType,
  onChangePresentationType,
  rows,
  cols,
  seats,
  revealedIndices,
  animatingIndices,
  justRevealedSeatIndex,
  tempNames,
  lotteryOrderList,
  unrevealedStudentsInInputOrder,
  remainingSticksCount,
  soundEnabled,
  onToggleSound,
  isFullscreen,
  onToggleFullscreen,
  onReturnToSetup,
  onStartRoulette,
  onRevealAllRoulette,
  onOpenLotteryDraw,
  isLotteryModalOpen,
  activeLotteryStudent,
  pulledStickIndex,
  isPullingAnim,
  shakeTrigger,
  revealedLotteryResult,
  nextStudentAfterActive,
  onCloseLotteryModal,
  onPullStick,
  onQuickPullStick,
  onShakeCylinder,
  onNextStudentDraw,
  onTriggerSound,
}) => {
  return ReactDOM.createPortal(
    <div className="fixed inset-0 z-[99999] bg-[#161412] flex flex-col h-[100dvh] max-h-[100dvh] w-full max-w-full overflow-hidden font-kiwi select-none safe-pb safe-pl safe-pr">
      {/* Top Presentation Navbar */}
      <header className="min-h-[3.5rem] py-1.5 safe-pt bg-stone-900/95 border-b border-stone-800 text-stone-200 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 md:px-6 shrink-0 shadow-lg z-20">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 md:gap-6">
          <h1 className="text-sm sm:text-base md:text-lg font-black tracking-wider text-amber-300 flex items-center gap-1.5 sm:gap-2 shrink-0">
            <School size={19} className="text-amber-400 shrink-0" />
            <span>席替え発表会</span>
          </h1>

          {/* Mode Toggle */}
          <div className="bg-stone-800 p-1 rounded-xl flex items-center gap-1 text-xs border border-stone-700">
            <button
              onClick={() => onChangePresentationType('lottery')}
              className={`px-2.5 sm:px-3 py-1 min-h-[32px] rounded-lg font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                presentationType === 'lottery'
                  ? 'bg-amber-500 text-stone-950 shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <Ticket size={14} className="shrink-0" />
              <span>順番くじ引き</span>
            </button>
            <button
              onClick={() => {
                onCloseLotteryModal();
                onChangePresentationType('roulette');
              }}
              className={`px-2.5 sm:px-3 py-1 min-h-[32px] rounded-lg font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                presentationType === 'roulette'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <Dices size={14} className="shrink-0" />
              <span>ルーレット</span>
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 md:gap-3 ml-auto">
          {presentationType === 'lottery' ? (
            <button
              onClick={onOpenLotteryDraw}
              disabled={remainingSticksCount === 0}
              className={`px-3 sm:px-4 py-1.5 min-h-[36px] rounded-xl font-bold text-xs md:text-sm flex items-center gap-1.5 sm:gap-2 shadow-md transition-all tabular-nums ${
                remainingSticksCount === 0
                  ? 'bg-stone-700 text-stone-500 cursor-not-allowed'
                  : 'bg-gradient-to-r from-amber-400 to-amber-500 text-stone-950 hover:brightness-110 active:scale-95 cursor-pointer'
              }`}
            >
              <Ticket size={15} className="shrink-0" />
              {unrevealedStudentsInInputOrder[0] ? (
                <span className="truncate max-w-[200px] sm:max-w-none">
                  次は【{unrevealedStudentsInInputOrder[0].name}】さん · くじを引く (残{remainingSticksCount}席)
                </span>
              ) : (
                <span>全員決定済み</span>
              )}
            </button>
          ) : (
            <button
              onClick={onRevealAllRoulette}
              className="px-3 sm:px-4 py-1.5 min-h-[36px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs md:text-sm transition-all flex items-center gap-1.5 shadow-md shadow-emerald-950 active:scale-95 cursor-pointer"
            >
              <Sparkles size={15} className="shrink-0" /> 全員ルーレット開始
            </button>
          )}

          <button
            onClick={onToggleSound}
            className={`p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
              soundEnabled
                ? 'border-stone-700 text-amber-400 hover:bg-stone-800'
                : 'border-stone-800 text-stone-500 hover:bg-stone-800'
            }`}
            title={soundEnabled ? '効果音: オン' : '効果音: オフ'}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>

          <button
            onClick={onToggleFullscreen}
            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-stone-700 text-stone-300 hover:bg-stone-800 transition-colors cursor-pointer"
            title={isFullscreen ? '全画面を解除' : '全画面表示'}
          >
            {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
          </button>

          <div className="hidden sm:block w-px h-6 bg-stone-800 mx-0.5"></div>

          <button
            onClick={onReturnToSetup}
            className="px-2.5 sm:px-3 py-1.5 min-h-[36px] bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 rounded-xl font-bold text-xs transition-colors flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft size={14} /> <span className="hidden sm:inline">設定に戻る</span>
            <span className="sm:hidden">戻る</span>
          </button>
        </div>
      </header>

      {/* Main Classroom Stage */}
      <div className="flex-1 w-full min-h-0 min-w-0 p-2 sm:p-4 md:p-6 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#2a1f16] via-[#1a140f] to-[#100c09] flex flex-col items-center justify-between overflow-hidden shadow-inner">
        <div className="w-full max-w-4xl h-9 sm:h-11 bg-[#1a3822] rounded-lg shadow-xl border-4 border-[#78461f] flex items-center justify-center relative overflow-hidden shrink-0 my-1">
          <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]"></div>
          <h2 className="text-white/95 text-sm sm:text-base md:text-lg font-bold tracking-[0.6em] drop-shadow-md font-kiwi">
            黒 板（教 壇）
          </h2>
        </div>

        {/* SEATS GRID */}
        <div className="flex-1 w-full min-h-0 min-w-0 flex items-center justify-center p-1 sm:p-2">
          <div
            className="w-full h-full grid gap-2 sm:gap-3 md:gap-4 place-items-stretch"
            style={{
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: rows * cols }).map((_, index) => {
              const realName = seats[index];
              const isEmpty = realName === EMPTY_SEAT_MARKER || !realName;
              const isRevealed = revealedIndices.has(index);
              const isAnimating = animatingIndices.has(index);
              const isJustRevealed = justRevealedSeatIndex === index;

              if (isEmpty) {
                return (
                  <div
                    key={index}
                    className="w-full h-full rounded-2xl border-2 border-stone-800/40 border-dashed flex items-center justify-center opacity-25"
                  >
                    <span className="text-stone-500 font-bold text-xs select-none">空席</span>
                  </div>
                );
              }

              let displayText = '';
              if (isRevealed) displayText = realName;
              else if (isAnimating) displayText = tempNames[index] || '???';

              const rowNum = Math.floor(index / cols) + 1;
              const colNum = (index % cols) + 1;
              const isClickableDesk = presentationType === 'roulette' && !isRevealed;

              return (
                <motion.div
                  key={index}
                  onClick={() => {
                    if (isClickableDesk) {
                      onStartRoulette(index);
                    }
                  }}
                  animate={
                    isJustRevealed
                      ? { scale: [0.92, 1.05, 1], rotateY: [90, -6, 0] }
                      : isRevealed
                      ? { scale: 1, rotateY: 0 }
                      : { scale: 1 }
                  }
                  transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                  className={`w-full h-full min-h-0 min-w-0 relative flex items-center justify-center ${
                    isClickableDesk ? 'cursor-pointer group' : 'cursor-default'
                  }`}
                  title={
                    isRevealed
                      ? `${realName} さんの席（左から${colNum}列目・前から${rowNum}番目）`
                      : presentationType === 'lottery'
                      ? '順番にくじを引くと自動で発表されます'
                      : 'クリックしてルーレット抽選'
                  }
                >
                  {isJustRevealed && (
                    <motion.div
                      initial={{ opacity: 0.9, scale: 0.95 }}
                      animate={{ opacity: [0.85, 0.25, 0.85], scale: [1, 1.03, 1] }}
                      transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute -inset-1 rounded-2xl border-2 border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.55)] pointer-events-none z-10"
                    />
                  )}

                  <div
                    className={`w-full h-full rounded-xl sm:rounded-2xl transition-all duration-300 flex items-center justify-center p-1.5 sm:p-2.5 relative overflow-hidden border-t-2 shadow-lg ${
                      isJustRevealed
                        ? 'bg-gradient-to-b from-[#f3bc7c] to-[#c27d38] border-[#ffe8c2] ring-2 ring-amber-300 shadow-amber-500/30'
                        : isRevealed
                        ? 'bg-gradient-to-b from-[#e5a86d] to-[#b37337] border-[#ffd5a8] shadow-amber-950/60 ring-1 ring-amber-400/50'
                        : isClickableDesk
                        ? 'bg-gradient-to-b from-[#b88555] to-[#88572b] border-[#d89d6a] shadow-black/50 group-hover:brightness-110 group-hover:scale-[1.02] active:scale-95'
                        : 'bg-gradient-to-b from-[#966a42] to-[#6e4624] border-[#b88659] shadow-black/50 opacity-90'
                    }`}
                  >
                    <div className="absolute inset-0 opacity-15 pointer-events-none bg-[radial-gradient(#000_1px,transparent_1px)] [background-size:8px_8px]" />

                    <div
                      className={`w-[92%] h-[82%] rounded-lg sm:rounded-xl flex items-center justify-center px-1.5 sm:px-2 relative transition-all duration-300 shadow-inner ${
                        isRevealed
                          ? 'bg-[#fffef7] shadow-amber-900/10'
                          : isAnimating
                          ? 'bg-amber-100 scale-105'
                          : 'bg-[#faebd7]/20 border border-amber-900/20'
                      }`}
                    >
                      <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-8 sm:w-12 h-3.5 bg-amber-200/45 backdrop-blur-xs border border-amber-300/35 rounded-xs -rotate-1 shadow-2xs" />

                      {displayText ? (
                        <span
                          className={`font-yomogi font-bold text-slate-800 tracking-wider text-center truncate max-w-full leading-none ${getNameFontClass(
                            displayText
                          )} ${isAnimating ? 'text-amber-700' : ''}`}
                        >
                          {displayText}
                        </span>
                      ) : (
                        <div className="flex flex-col items-center justify-center text-amber-200/40">
                          {presentationType === 'lottery' ? (
                            <span className="text-base sm:text-xl font-bold tracking-widest text-amber-200/40">
                              ？
                            </span>
                          ) : (
                            <HelpCircle size={22} className="opacity-50 group-hover:scale-110 transition-transform" />
                          )}
                        </div>
                      )}

                      <span className="absolute bottom-1 right-2 text-[9px] sm:text-[10px] text-amber-950/45 font-mono font-bold">
                        左{colNum}・前{rowNum}
                      </span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Bottom Status & Strict Input-Order CTA */}
        <div className="w-full flex flex-wrap items-center justify-between gap-2 px-2 sm:px-4 py-1.5 text-xs text-stone-400 shrink-0 tabular-nums">
          <div className="flex items-center gap-3">
            <span>
              確定済み: <strong className="text-amber-400">{revealedIndices.size}</strong> / {lotteryOrderList.length} 席
            </span>
            <span className="text-stone-600">·</span>
            <span>
              残りの席・くじ: <strong className="text-stone-200">{remainingSticksCount}</strong>
            </span>
          </div>

          {presentationType === 'lottery' && unrevealedStudentsInInputOrder.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 bg-stone-800/90 px-3 py-1.5 rounded-xl border border-stone-700/80 shadow-md">
              <ListOrdered size={14} className="text-amber-400 shrink-0" />
              <span className="text-stone-300 font-bold hidden sm:inline">次の順番:</span>
              <span className="text-amber-300 font-black text-xs sm:text-sm">
                {unrevealedStudentsInInputOrder[0].name} さん
              </span>
              <button
                onClick={onOpenLotteryDraw}
                className="ml-1 text-xs bg-amber-500 hover:bg-amber-400 text-stone-950 font-black px-3 py-1.5 min-h-[32px] rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span>くじを引く</span>
                <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      </div>

      <SeatLotteryModal
        isOpen={isLotteryModalOpen}
        activeStudent={activeLotteryStudent}
        totalStudentsCount={lotteryOrderList.length}
        remainingSticksCount={remainingSticksCount}
        pulledStickIndex={pulledStickIndex}
        isPullingAnim={isPullingAnim}
        shakeTrigger={shakeTrigger}
        revealedLotteryResult={revealedLotteryResult}
        nextStudentAfterActive={nextStudentAfterActive}
        rows={rows}
        cols={cols}
        seats={seats}
        revealedIndices={revealedIndices}
        onClose={onCloseLotteryModal}
        onPullStick={onPullStick}
        onQuickPullStick={onQuickPullStick}
        onShakeCylinder={onShakeCylinder}
        onNextStudentDraw={onNextStudentDraw}
        onTriggerSound={onTriggerSound}
      />
    </div>,
    document.body
  );
};

export default SeatPresentationView;
