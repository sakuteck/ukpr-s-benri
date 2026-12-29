import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  Ticket,
  Trophy,
  ArrowRight,
  X,
  MapPin,
  RefreshCw,
  ListOrdered,
} from 'lucide-react';
import { SeatSoundType } from '../../../utils/seatAudioEngine';
import {
  EMPTY_SEAT_MARKER,
  StudentLotteryItem,
  LotteryRevealResult,
  getStickFanLayout,
  getStickWidthClass,
} from './seatHelpers';

interface SeatLotteryModalProps {
  isOpen: boolean;
  activeStudent: StudentLotteryItem | null;
  totalStudentsCount: number;
  remainingSticksCount: number;
  pulledStickIndex: number | null;
  isPullingAnim: boolean;
  shakeTrigger: number;
  revealedLotteryResult: LotteryRevealResult | null;
  nextStudentAfterActive: StudentLotteryItem | null;
  rows: number;
  cols: number;
  seats: string[];
  revealedIndices: Set<number>;
  onClose: () => void;
  onPullStick: (stickIdx: number) => void;
  onQuickPullStick: () => void;
  onShakeCylinder: () => void;
  onNextStudentDraw: () => void;
  onTriggerSound: (type: SeatSoundType) => void;
}

const SeatLotteryModal: React.FC<SeatLotteryModalProps> = ({
  isOpen,
  activeStudent,
  totalStudentsCount,
  remainingSticksCount,
  pulledStickIndex,
  isPullingAnim,
  shakeTrigger,
  revealedLotteryResult,
  nextStudentAfterActive,
  rows,
  cols,
  seats,
  revealedIndices,
  onClose,
  onPullStick,
  onQuickPullStick,
  onShakeCylinder,
  onNextStudentDraw,
  onTriggerSound,
}) => {
  const stickWidthClass = getStickWidthClass(remainingSticksCount);

  return (
    <AnimatePresence>
      {isOpen && activeStudent && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[100000] bg-black/90 backdrop-blur-lg flex flex-col items-center justify-center p-2.5 sm:p-4 md:p-6 font-kiwi select-none"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            className="relative w-full max-w-4xl bg-gradient-to-b from-[#2e2017] via-[#20150e] to-[#150d09] rounded-3xl p-4 sm:p-6 md:p-7 border border-amber-500/35 shadow-2xl text-center flex flex-col items-center justify-between min-h-[500px] sm:min-h-[600px] max-h-[94dvh] overflow-y-auto overflow-x-hidden"
          >
            {/* Close to full table */}
            <button
              onClick={onClose}
              className="absolute top-3 right-3 sm:top-4 sm:right-4 text-stone-400 hover:text-white p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-white/10 transition-colors cursor-pointer z-40"
              title="全体の座席表を見る"
            >
              <X size={20} />
            </button>

            {/* Header Banner */}
            <div className="space-y-1.5 shrink-0 px-8">
              <div className="inline-flex items-center gap-2 text-amber-300/90 text-xs font-bold tracking-wider tabular-nums">
                <ListOrdered size={14} className="text-amber-400 shrink-0" />
                <span>
                  名簿順 {activeStudent.originalIndex + 1} 人目 / 全 {totalStudentsCount} 人
                </span>
                <span className="text-stone-500">·</span>
                <span>残り {remainingSticksCount} 席</span>
              </div>

              <AnimatePresence mode="wait">
                {revealedLotteryResult ? (
                  <motion.div
                    key="header-revealed"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="space-y-1 pt-0.5"
                  >
                    <h3 className="text-xl sm:text-2xl md:text-3xl font-black text-white leading-snug">
                      【<span className="text-amber-400">{revealedLotteryResult.student.name}</span>】
                      さんの席はここです！
                    </h3>
                    <p className="text-sm sm:text-base font-bold text-amber-200 tabular-nums">
                      左から <span className="text-amber-400 text-lg sm:text-xl">{revealedLotteryResult.colNumber}</span> 列目 ・ 前から{' '}
                      <span className="text-amber-400 text-lg sm:text-xl">{revealedLotteryResult.rowNumber}</span> 番目
                      <span className="text-stone-400 text-xs sm:text-sm font-mono ml-2">
                        (座席 No.{revealedLotteryResult.seatNumber})
                      </span>
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key={`header-draw-${activeStudent.originalIndex}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="space-y-1 pt-0.5"
                  >
                    <h3 className="text-xl sm:text-2xl md:text-3xl font-black text-amber-100 leading-snug">
                      次は 【<span className="text-amber-400">{activeStudent.name}</span>】 さんの番です
                    </h3>
                    <p className="text-xs sm:text-sm text-stone-300 tabular-nums">
                      残りの席数と同じ <strong className="text-amber-300">{remainingSticksCount}本</strong> のくじから好きな1本を選んで引いてください
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* CENTER STAGE: Cylinder Stick Draw OR Live Classroom Seat Table Spotlight */}
            <div className="relative w-full flex-1 flex flex-col items-center justify-center py-3 min-h-[290px] sm:min-h-[340px]">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 36, repeat: Infinity, ease: 'linear' }}
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px] sm:w-[480px] h-[360px] sm:h-[480px] pointer-events-none opacity-20"
                style={{
                  background:
                    'conic-gradient(from 0deg, transparent 0deg 18deg, rgba(251,191,36,0.35) 18deg 32deg, transparent 32deg 60deg, rgba(251,191,36,0.28) 60deg 76deg, transparent 76deg 120deg, rgba(251,191,36,0.35) 120deg 136deg, transparent 136deg 180deg, rgba(251,191,36,0.3) 180deg 196deg, transparent 196deg 240deg, rgba(251,191,36,0.35) 240deg 255deg, transparent 255deg 300deg, rgba(251,191,36,0.28) 300deg 315deg, transparent 315deg 360deg)',
                  borderRadius: '9999px',
                  maskImage: 'radial-gradient(circle, black 10%, transparent 70%)',
                  WebkitMaskImage: 'radial-gradient(circle, black 10%, transparent 70%)',
                }}
              />

              <AnimatePresence mode="wait">
                {!revealedLotteryResult ? (
                  <motion.div
                    key="stage-cylinder"
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 1.04 }}
                    transition={{ duration: 0.25 }}
                    className="relative w-full flex flex-col items-center justify-end min-h-[280px] sm:min-h-[330px]"
                  >
                    <div className="relative w-full max-w-[20rem] sm:max-w-[26rem] h-52 sm:h-64 flex justify-center items-end z-10">
                      {Array.from({ length: remainingSticksCount }).map((_, stickIdx) => {
                        const layout = getStickFanLayout(remainingSticksCount, stickIdx);
                        const isThisPulled = pulledStickIndex === stickIdx;
                        const isOtherWhilePulling = isPullingAnim && !isThisPulled;

                        return (
                          <motion.button
                            type="button"
                            key={`${remainingSticksCount}-${stickIdx}`}
                            onClick={() => onPullStick(stickIdx)}
                            onMouseEnter={() => {
                              if (!isPullingAnim) onTriggerSound('hover');
                            }}
                            initial={{ y: 40, opacity: 0, rotate: layout.angle * 0.5 }}
                            animate={
                              isThisPulled
                                ? {
                                    x: 0,
                                    y: -145,
                                    rotate: [layout.angle, layout.angle * 0.3, -2, 0],
                                    scale: 1.22,
                                    opacity: 1,
                                  }
                                : isOtherWhilePulling
                                ? {
                                    x: layout.xShift,
                                    y: 42 + layout.yShift,
                                    rotate: layout.angle * 0.7,
                                    scale: 0.95,
                                    opacity: 0.45,
                                  }
                                : {
                                    x: layout.xShift,
                                    y: layout.yShift,
                                    rotate: layout.angle,
                                    scale: 1,
                                    opacity: 1,
                                  }
                            }
                            whileHover={
                              !isPullingAnim
                                ? {
                                    y: layout.yShift - 26,
                                    scale: 1.07,
                                    transition: { type: 'spring', stiffness: 420, damping: 20 },
                                  }
                                : undefined
                            }
                            whileTap={!isPullingAnim ? { scale: 0.96 } : undefined}
                            transition={
                              isThisPulled
                                ? { duration: 0.65, ease: [0.16, 1, 0.3, 1] }
                                : {
                                    type: 'spring',
                                    stiffness: 240,
                                    damping: 20,
                                    delay: Math.min(stickIdx * 0.014, 0.22),
                                  }
                            }
                            style={{
                              transformOrigin: 'bottom center',
                              zIndex: isThisPulled ? 40 : layout.isBackRow ? 8 : 16,
                            }}
                            disabled={isPullingAnim}
                            className={`absolute bottom-7 sm:bottom-9 ${stickWidthClass} h-44 sm:h-52 rounded-t-lg cursor-pointer border-x border-t border-[#e8bf84] shadow-lg flex flex-col items-center justify-start pt-1.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                              isThisPulled
                                ? 'bg-gradient-to-b from-red-600 via-[#f2d19c] to-[#c9985a] ring-4 ring-amber-300 shadow-[0_0_32px_rgba(251,191,36,0.75)]'
                                : layout.isBackRow
                                ? 'bg-gradient-to-b from-red-700 via-[#c9a16e] to-[#9b7242]'
                                : 'bg-gradient-to-b from-red-500 via-[#e4be8b] to-[#bc8f57]'
                            }`}
                            title={`くじ棒 #${stickIdx + 1} を引く`}
                          >
                            <div className="w-full h-5 sm:h-6 bg-red-600 rounded-t-md shadow-inner flex items-center justify-center shrink-0">
                              {remainingSticksCount <= 16 && (
                                <Sparkles size={10} className="text-amber-200" />
                              )}
                            </div>
                            <div className="w-px flex-1 bg-amber-950/20 my-1" />
                            {remainingSticksCount <= 16 && (
                              <span className="text-[10px] font-bold text-amber-950 font-serif rotate-90 mb-8 select-none opacity-55 group-hover:opacity-100 transition-opacity">
                                籤
                              </span>
                            )}
                          </motion.button>
                        );
                      })}
                    </div>

                    {/* Traditional Wooden Lottery Cylinder */}
                    <motion.div
                      key={`cylinder-${shakeTrigger}`}
                      onClick={onShakeCylinder}
                      initial={{ rotate: 0, y: 0 }}
                      animate={
                        isPullingAnim
                          ? {
                              rotate: [0, -3.5, 3.5, -2.5, 1.5, 0],
                              y: [0, -4, 2, -2, 0],
                            }
                          : {
                              rotate: [0, -4.5, 4.5, -3, 2, -1, 0],
                              y: [0, -5, 2, -3, 0],
                            }
                      }
                      transition={{ duration: 0.45, ease: 'easeOut' }}
                      className="w-60 sm:w-80 h-32 sm:h-36 bg-gradient-to-r from-[#5a381e] via-[#8a5731] to-[#4b2d16] rounded-b-3xl rounded-t-xl border-4 border-[#3a210f] shadow-2xl relative flex flex-col items-center justify-between p-3 z-20 shrink-0 cursor-pointer group"
                      title="クリックして筒を軽く振る"
                    >
                      <div className="w-full h-3 bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-500 rounded-sm shadow-md" />

                      <div className="flex flex-col items-center justify-center">
                        <div className="flex items-center gap-2">
                          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 border-amber-400/80 flex items-center justify-center bg-black/40 shadow-inner group-hover:scale-105 transition-transform">
                            <Ticket size={20} className="text-amber-300" />
                          </div>
                          <div className="text-left">
                            <span className="text-xs font-bold text-amber-200/95 tracking-widest block">
                              席 替 え 籤
                            </span>
                            <span className="text-[11px] font-bold text-amber-300/85 tabular-nums">
                              残り {remainingSticksCount} 本
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="w-full h-2 bg-gradient-to-r from-amber-500 via-yellow-200 to-amber-600 rounded-sm" />
                    </motion.div>

                    <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4 z-20">
                      <button
                        onClick={onShakeCylinder}
                        disabled={isPullingAnim}
                        className="px-3.5 py-2 min-h-[38px] rounded-xl bg-stone-800/90 hover:bg-stone-700 text-stone-200 border border-stone-600/80 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw size={13} /> 筒を軽く振る
                      </button>
                      <button
                        onClick={onQuickPullStick}
                        disabled={isPullingAnim}
                        className="px-4 py-2 min-h-[38px] rounded-xl bg-amber-500/95 hover:bg-amber-400 text-stone-950 text-xs font-black flex items-center gap-1.5 shadow-md transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles size={13} /> おまかせで1本引く
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key={`stage-revealed-${revealedLotteryResult.seatNumber}`}
                    initial={{ opacity: 0, scale: 0.9, y: 18 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 22 }}
                    className="relative z-30 w-full max-w-2xl bg-[#1a140f]/95 rounded-2xl p-3 sm:p-5 border border-amber-400/50 shadow-[0_18px_50px_rgba(0,0,0,0.65)] flex flex-col items-center gap-3"
                  >
                    <div className="w-2/3 max-w-sm h-7 sm:h-8 bg-[#1a3822] rounded-md border-2 border-[#78461f] flex items-center justify-center shadow-md shrink-0">
                      <span className="text-white/95 text-xs font-bold tracking-[0.45em]">
                        黒 板（前）
                      </span>
                    </div>

                    <div
                      className="w-full grid gap-1.5 sm:gap-2.5"
                      style={{
                        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                      }}
                    >
                      {Array.from({ length: rows * cols }).map((_, idx) => {
                        const seatName = seats[idx];
                        const isEmpty = seatName === EMPTY_SEAT_MARKER || !seatName;
                        const isTargetSeat = idx === revealedLotteryResult.student.seatIndex;
                        const isPreviouslyRevealed = !isTargetSeat && revealedIndices.has(idx);
                        const rNum = Math.floor(idx / cols) + 1;
                        const cNum = (idx % cols) + 1;

                        if (isEmpty) {
                          return (
                            <div
                              key={idx}
                              className="min-h-[46px] sm:min-h-[58px] rounded-xl border border-dashed border-stone-800/70 flex items-center justify-center opacity-35"
                            >
                              <span className="text-[10px] text-stone-500">空席</span>
                            </div>
                          );
                        }

                        if (isTargetSeat) {
                          return (
                            <motion.div
                              key={idx}
                              initial={{ scale: 0.75, rotateY: 90 }}
                              animate={{ scale: 1, rotateY: 0 }}
                              transition={{ type: 'spring', stiffness: 280, damping: 18, delay: 0.08 }}
                              className="relative min-h-[46px] sm:min-h-[58px] rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 border-2 border-yellow-100 shadow-[0_0_28px_rgba(251,191,36,0.7)] flex flex-col items-center justify-center p-1 sm:p-1.5 text-stone-950 z-20"
                            >
                              <motion.div
                                initial={{ scale: 0.9, opacity: 0.9 }}
                                animate={{ scale: [1, 1.18, 1.04], opacity: [0.9, 0.25, 0.9] }}
                                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                                className="absolute -inset-1 rounded-xl border-2 border-amber-200 pointer-events-none"
                              />
                              <motion.div
                                initial={{ y: -14, opacity: 0 }}
                                animate={{ y: [0, -4, 0], opacity: 1 }}
                                transition={{
                                  y: { duration: 1.2, repeat: Infinity, ease: 'easeInOut' },
                                  opacity: { duration: 0.25, delay: 0.15 },
                                }}
                                className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-red-600 text-white text-[9px] sm:text-[10px] font-black px-2 py-0.5 rounded-md shadow-md flex items-center gap-0.5 whitespace-nowrap border border-red-300/60"
                              >
                                <MapPin size={10} />
                                <span>ここ！</span>
                              </motion.div>

                              <span className="font-yomogi font-black text-xs sm:text-sm md:text-base truncate max-w-full leading-tight mt-1">
                                {revealedLotteryResult.student.name}
                              </span>
                              <span className="text-[9px] font-mono font-bold text-amber-950/80 tabular-nums">
                                左{cNum}・前{rNum}
                              </span>
                            </motion.div>
                          );
                        }

                        return (
                          <div
                            key={idx}
                            className={`min-h-[46px] sm:min-h-[58px] rounded-xl border flex flex-col items-center justify-center p-1 text-center transition-colors ${
                              isPreviouslyRevealed
                                ? 'bg-[#2c2118] border-amber-700/40 text-amber-100/80'
                                : 'bg-[#1f1914] border-stone-800 text-stone-500'
                            }`}
                          >
                            {isPreviouslyRevealed ? (
                              <span className="font-yomogi text-[11px] sm:text-xs font-bold truncate max-w-full px-0.5">
                                {seatName}
                              </span>
                            ) : (
                              <span className="text-xs font-bold text-stone-600">？</span>
                            )}
                            <span className="text-[8px] sm:text-[9px] font-mono text-stone-500/80 tabular-nums">
                              {idx + 1}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* BOTTOM ACTIONS */}
            {revealedLotteryResult ? (
              <div className="w-full space-y-3 pt-2 shrink-0">
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3">
                  {nextStudentAfterActive ? (
                    <button
                      onClick={onNextStudentDraw}
                      className="w-full sm:w-auto px-6 sm:px-8 py-3 sm:py-3.5 min-h-[48px] bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:brightness-110 active:scale-95 text-stone-950 font-black rounded-2xl shadow-xl transition-all text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Ticket size={18} className="shrink-0" />
                      <span>次のくじを引く（次は【{nextStudentAfterActive.name}】さん）</span>
                      <ArrowRight size={18} className="shrink-0" />
                    </button>
                  ) : (
                    <div className="px-5 py-3 bg-emerald-600/30 border border-emerald-500/50 rounded-2xl text-emerald-300 font-bold text-xs sm:text-sm flex items-center gap-2">
                      <Trophy size={18} className="shrink-0 text-amber-300" />
                      <span>全員の席が決定しました！</span>
                    </div>
                  )}

                  <button
                    onClick={onClose}
                    className="w-full sm:w-auto px-6 py-3 sm:py-3.5 min-h-[44px] bg-stone-800 hover:bg-stone-700 text-stone-200 font-bold rounded-2xl border border-stone-700 transition-colors text-xs sm:text-sm cursor-pointer"
                  >
                    全体の座席表を見る
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-[11px] sm:text-xs text-stone-400 mt-1 shrink-0 tabular-nums">
                残り {remainingSticksCount} 席に合わせて、筒の中のくじは {remainingSticksCount} 本になっています
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SeatLotteryModal;
