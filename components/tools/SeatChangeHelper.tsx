import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { MotionConfig } from 'framer-motion';
import { Maximize, Users, Lock, Tv, School, Shuffle } from 'lucide-react';
import { seatAudioEngine, SeatSoundType } from '../../utils/seatAudioEngine';
import {
  DelimiterType,
  ViewMode,
  PresentationType,
  EMPTY_SEAT_MARKER,
  StudentLotteryItem,
  LotteryRevealResult,
  parseValidNames,
  buildLotteryOrderList,
} from './seat/seatHelpers';
import SeatLockModal from './seat/SeatLockModal';
import SeatPresentationView from './seat/SeatPresentationView';

export type { StudentLotteryItem } from './seat/seatHelpers';

const SeatChangeHelper: React.FC = () => {
  const [namesText, setNamesText] = useState(
    '佐藤 健太\n鈴木 陽菜\n高橋 蓮\n田中 結衣\n伊藤 陸\n渡辺 咲\n山本 悠人\n中村 葵\n小林 颯太\n加藤 芽衣\n吉田 大樹\n山田 凛\n佐々木 翼\n山口 紬\n松本 翔\n井上 美羽'
  );
  const [delimiterType, setDelimiterType] = useState<DelimiterType>('newline');
  const [customDelimiter, setCustomDelimiter] = useState('、');
  const [rows, setRows] = useState(4);
  const [cols, setCols] = useState(4);
  const [seats, setSeats] = useState<string[]>([]);
  const [lockedSeats, setLockedSeats] = useState<{ [index: number]: string }>({});
  const [isGenerated, setIsGenerated] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedSeatIndex, setSelectedSeatIndex] = useState<number | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('setup');
  const [presentationType, setPresentationType] = useState<PresentationType>('lottery');
  const [revealedIndices, setRevealedIndices] = useState<Set<number>>(new Set());
  const [animatingIndices, setAnimatingIndices] = useState<Set<number>>(new Set());
  const [justRevealedSeatIndex, setJustRevealedSeatIndex] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [isLotteryModalOpen, setIsLotteryModalOpen] = useState(false);
  const [activeLotteryStudent, setActiveLotteryStudent] = useState<StudentLotteryItem | null>(null);
  const [pulledStickIndex, setPulledStickIndex] = useState<number | null>(null);
  const [isPullingAnim, setIsPullingAnim] = useState(false);
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const [revealedLotteryResult, setRevealedLotteryResult] = useState<LotteryRevealResult | null>(null);

  const tempNamesRef = useRef<{ [index: number]: string }>({});
  const [, setForceUpdate] = useState(0);
  const lotteryTimeoutRef = useRef<number | null>(null);

  const getValidNames = useCallback(
    () => parseValidNames(namesText, delimiterType, customDelimiter),
    [namesText, delimiterType, customDelimiter]
  );

  const validNames = useMemo(() => getValidNames(), [getValidNames]);

  const triggerSound = useCallback(
    (type: SeatSoundType) => {
      if (soundEnabled) {
        seatAudioEngine.play(type);
      }
    },
    [soundEnabled]
  );

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFsChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.body.classList.remove('presentation-mode');
      if (lotteryTimeoutRef.current !== null) {
        window.clearTimeout(lotteryTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (viewMode === 'presentation') {
      document.body.classList.add('presentation-mode');
    } else {
      document.body.classList.remove('presentation-mode');
    }
  }, [viewMode]);

  const requestFullscreen = async () => {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if ((el as unknown as { webkitRequestFullscreen?: () => Promise<void> }).webkitRequestFullscreen) {
        await (el as unknown as { webkitRequestFullscreen: () => Promise<void> }).webkitRequestFullscreen();
      }
    } catch {
      // Fullscreen optional depending on browser permissions
    }
  };

  const exitFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if ((document as unknown as { webkitExitFullscreen?: () => Promise<void> }).webkitExitFullscreen) {
          await (document as unknown as { webkitExitFullscreen: () => Promise<void> }).webkitExitFullscreen();
        }
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  };

  const toggleFullscreen = async () => {
    if (document.fullscreenElement) {
      await exitFullscreen();
    } else {
      await requestFullscreen();
    }
  };

  const handleAutoLayout = () => {
    const count = validNames.length;
    if (count === 0) return;
    const c = Math.ceil(Math.sqrt(count));
    const r = Math.ceil(count / c);
    setCols(Math.max(1, c));
    setRows(Math.max(1, r));
  };

  const generateSeats = (currentLocked = lockedSeats): string[] => {
    const allNames = getValidNames();
    if (allNames.length === 0) {
      return [];
    }

    const totalSeats = rows * cols;
    const newSeats = new Array(totalSeats).fill(null);

    Object.entries(currentLocked).forEach(([indexStr, name]) => {
      const idx = parseInt(indexStr, 10);
      if (idx < totalSeats) {
        newSeats[idx] = name;
      }
    });

    const availableNames = [...allNames];
    const lockedValues = Object.values(currentLocked) as string[];
    for (const lockedName of lockedValues) {
      if (lockedName === EMPTY_SEAT_MARKER) continue;
      const foundIdx = availableNames.indexOf(lockedName);
      if (foundIdx !== -1) {
        availableNames.splice(foundIdx, 1);
      }
    }

    for (let i = availableNames.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [availableNames[i], availableNames[j]] = [availableNames[j], availableNames[i]];
    }

    let nameIdx = 0;
    for (let i = 0; i < totalSeats; i++) {
      if (newSeats[i] === null) {
        if (nameIdx < availableNames.length) {
          newSeats[i] = availableNames[nameIdx];
          nameIdx++;
        } else {
          newSeats[i] = '';
        }
      }
    }

    setSeats(newSeats);
    setIsGenerated(true);
    setRevealedIndices(new Set());
    setAnimatingIndices(new Set());
    setJustRevealedSeatIndex(null);
    return newSeats;
  };

  useEffect(() => {
    if (seats.length === 0 && validNames.length > 0) {
      generateSeats();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerate = () => {
    triggerSound('click');
    generateSeats();
  };

  const lotteryOrderList = useMemo(
    () => buildLotteryOrderList(validNames, seats),
    [validNames, seats]
  );

  const unrevealedStudentsInInputOrder = useMemo(() => {
    return lotteryOrderList.filter((s) => !revealedIndices.has(s.seatIndex));
  }, [lotteryOrderList, revealedIndices]);

  const nextStudentAfterActive = useMemo(() => {
    if (!activeLotteryStudent) return unrevealedStudentsInInputOrder[0] || null;
    const after = lotteryOrderList.find(
      (s) =>
        s.originalIndex > activeLotteryStudent.originalIndex &&
        !revealedIndices.has(s.seatIndex) &&
        s.seatIndex !== activeLotteryStudent.seatIndex
    );
    if (after) return after;
    return (
      unrevealedStudentsInInputOrder.find((s) => s.seatIndex !== activeLotteryStudent.seatIndex) || null
    );
  }, [lotteryOrderList, activeLotteryStudent, revealedIndices, unrevealedStudentsInInputOrder]);

  const enterPresentationMode = async () => {
    let needRegenerate = !isGenerated || seats.length !== rows * cols;
    if (!needRegenerate) {
      for (const [idxStr, lockedName] of Object.entries(lockedSeats)) {
        const idx = Number(idxStr);
        if (seats[idx] !== lockedName) {
          needRegenerate = true;
          break;
        }
      }
    }

    const activeSeats = needRegenerate ? generateSeats() : seats;
    const activeOrder = buildLotteryOrderList(validNames, activeSeats);
    const activeRevealed = needRegenerate ? new Set<number>() : revealedIndices;

    setViewMode('presentation');
    await requestFullscreen();

    if (presentationType === 'lottery') {
      const firstStudent = activeOrder.find((s) => !activeRevealed.has(s.seatIndex));
      if (firstStudent) {
        setActiveLotteryStudent(firstStudent);
        setPulledStickIndex(null);
        setIsPullingAnim(false);
        setRevealedLotteryResult(null);
        setIsLotteryModalOpen(true);
        setShakeTrigger((n) => n + 1);
        triggerSound('shake');
      }
    }
  };

  const returnToSetup = async () => {
    await exitFullscreen();
    setViewMode('setup');
    setIsLotteryModalOpen(false);
  };

  const finalizeReveal = (index: number) => {
    setAnimatingIndices((prev) => {
      const next = new Set(prev);
      next.delete(index);
      return next;
    });
    setRevealedIndices((prev) => {
      const next = new Set(prev);
      next.add(index);
      return next;
    });
    setJustRevealedSeatIndex(index);
  };

  const startRoulette = (index: number) => {
    if (!seats[index] || seats[index] === EMPTY_SEAT_MARKER || revealedIndices.has(index) || animatingIndices.has(index)) {
      return;
    }

    const newAnimating = new Set(animatingIndices);
    newAnimating.add(index);
    setAnimatingIndices(newAnimating);

    const duration = 1400 + Math.random() * 700;
    const startTime = Date.now();
    const dummyNames = validNames.length > 0 ? validNames : ['???', '...'];

    const interval = window.setInterval(() => {
      const randomName = dummyNames[Math.floor(Math.random() * dummyNames.length)];
      tempNamesRef.current[index] = randomName;
      setForceUpdate((n) => n + 1);
      triggerSound('drumroll');

      if (Date.now() - startTime > duration) {
        window.clearInterval(interval);
        finalizeReveal(index);
        triggerSound('fanfare');
        confetti({
          particleCount: 55,
          spread: 65,
          origin: { y: 0.7 },
        });
      }
    }, 75);
  };

  const revealAllRoulette = () => {
    const unrevealed: number[] = [];
    seats.forEach((s, i) => {
      if (s && s !== EMPTY_SEAT_MARKER && !revealedIndices.has(i)) unrevealed.push(i);
    });

    unrevealed.forEach((idx, i) => {
      window.setTimeout(() => {
        startRoulette(idx);
      }, i * 240);
    });
  };

  const openLotteryDraw = () => {
    const nextStudent = unrevealedStudentsInInputOrder[0];
    if (!nextStudent) return;

    setActiveLotteryStudent(nextStudent);
    setPulledStickIndex(null);
    setIsPullingAnim(false);
    setRevealedLotteryResult(null);
    setIsLotteryModalOpen(true);
    setShakeTrigger((n) => n + 1);
    triggerSound('shake');
  };

  const handleShakeCylinder = () => {
    if (isPullingAnim || revealedLotteryResult) return;
    setShakeTrigger((n) => n + 1);
    triggerSound('shake');
  };

  const handlePullStick = (stickNum: number) => {
    if (isPullingAnim || pulledStickIndex !== null || !activeLotteryStudent) return;

    setPulledStickIndex(stickNum);
    setIsPullingAnim(true);
    triggerSound('pull');

    const seatIdx = activeLotteryStudent.seatIndex;
    const row = Math.floor(seatIdx / cols) + 1;
    const col = (seatIdx % cols) + 1;

    if (lotteryTimeoutRef.current !== null) {
      window.clearTimeout(lotteryTimeoutRef.current);
    }

    lotteryTimeoutRef.current = window.setTimeout(() => {
      setIsPullingAnim(false);
      setRevealedLotteryResult({
        student: activeLotteryStudent,
        rowNumber: row,
        colNumber: col,
        seatNumber: seatIdx + 1,
      });

      triggerSound('fanfare');
      confetti({
        particleCount: 95,
        spread: 85,
        startVelocity: 36,
        origin: { y: 0.58 },
        colors: ['#f59e0b', '#fbbf24', '#fef08a', '#f97316', '#ffffff'],
      });

      finalizeReveal(seatIdx);
    }, 820);
  };

  const handleQuickPullStick = () => {
    const remaining = unrevealedStudentsInInputOrder.length;
    if (remaining <= 0 || isPullingAnim || pulledStickIndex !== null) return;
    const randomStickIdx = Math.floor(Math.random() * remaining);
    handlePullStick(randomStickIdx);
  };

  const closeLotteryModal = () => {
    if (lotteryTimeoutRef.current !== null) {
      window.clearTimeout(lotteryTimeoutRef.current);
      lotteryTimeoutRef.current = null;
    }
    setIsLotteryModalOpen(false);
    setPulledStickIndex(null);
    setIsPullingAnim(false);
    setRevealedLotteryResult(null);
    setActiveLotteryStudent(null);
  };

  const handleNextStudentDraw = () => {
    if (nextStudentAfterActive) {
      setActiveLotteryStudent(nextStudentAfterActive);
      setPulledStickIndex(null);
      setIsPullingAnim(false);
      setRevealedLotteryResult(null);
      setShakeTrigger((n) => n + 1);
      triggerSound('shake');
    } else {
      closeLotteryModal();
    }
  };

  const openLockModal = (index: number) => {
    setSelectedSeatIndex(index);
    setModalOpen(true);
  };

  const selectLockPerson = (name: string) => {
    if (selectedSeatIndex === null) return;

    const newLocked = { ...lockedSeats };
    if (name !== EMPTY_SEAT_MARKER) {
      Object.keys(newLocked).forEach((key) => {
        if (newLocked[Number(key)] === name) {
          delete newLocked[Number(key)];
        }
      });
    }
    newLocked[selectedSeatIndex] = name;
    setLockedSeats(newLocked);

    setSeats((prev) => {
      const current = prev.length === rows * cols ? [...prev] : new Array(rows * cols).fill('');
      if (name === EMPTY_SEAT_MARKER) {
        current[selectedSeatIndex] = EMPTY_SEAT_MARKER;
      } else {
        const prevSeatIdx = current.indexOf(name);
        const occupantAtSelected = current[selectedSeatIndex];

        if (prevSeatIdx !== -1 && prevSeatIdx !== selectedSeatIndex) {
          current[prevSeatIdx] =
            occupantAtSelected && occupantAtSelected !== EMPTY_SEAT_MARKER && !newLocked[prevSeatIdx]
              ? occupantAtSelected
              : '';
        }
        current[selectedSeatIndex] = name;
      }
      return current;
    });

    setIsGenerated(true);
    setModalOpen(false);
    setSelectedSeatIndex(null);
  };

  const unlockSeat = () => {
    if (selectedSeatIndex === null) return;
    const newLocked = { ...lockedSeats };
    delete newLocked[selectedSeatIndex];
    setLockedSeats(newLocked);
    setModalOpen(false);
    setSelectedSeatIndex(null);
  };

  const remainingSticksCount = unrevealedStudentsInInputOrder.length;

  return (
    <MotionConfig reducedMotion="user">
      <div className="font-kiwi relative w-full">
        {viewMode === 'setup' && (
          <div className="max-w-6xl mx-auto p-3 sm:p-5 md:p-8 animate-fade-in font-sans">
            <div className="text-center mb-6 sm:mb-8">
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-800 dark:text-slate-100 mb-2 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                <School className="text-lime-600 dark:text-lime-400 shrink-0" size={30} />
                <span>席替えお助けツール</span>
                <span className="text-xs font-bold text-lime-700 dark:text-lime-400">
                  · 順番くじ引き・座席表連動発表
                </span>
              </h2>
              <p className="text-slate-500 dark:text-slate-400 font-kiwi text-xs sm:text-sm max-w-2xl mx-auto leading-relaxed">
                名簿に入力した順番で最初からくじを引き、当たった場所を座席表上で光らせて発表できます。
                残りの席数と同じ本数の竹くじが筒に入るリアル演出付きです。
              </p>
            </div>

            <div className="grid lg:grid-cols-12 gap-6 lg:gap-8">
              {/* Setup Controls Left Column */}
              <div className="lg:col-span-4 space-y-5 sm:space-y-6">
                <div className="bg-white dark:bg-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl shadow-slate-100 dark:shadow-none border border-slate-200 dark:border-slate-700 relative overflow-hidden transition-colors">
                  <div className="absolute top-0 left-0 w-full h-2 bg-lime-500"></div>

                  {/* 1. Name list input */}
                  <div className="mb-6">
                    <label className="block text-sm sm:text-base font-bold text-slate-700 dark:text-slate-200 mb-2 flex items-center gap-2">
                      <span className="bg-lime-100 dark:bg-lime-900/50 text-lime-700 dark:text-lime-300 w-6 h-6 rounded flex items-center justify-center text-xs font-kiwi font-bold shrink-0">
                        1
                      </span>
                      <span>名簿の入力（この順にくじを引きます）</span>
                    </label>

                    <div className="mb-3">
                      <p className="text-xs text-slate-400 dark:text-slate-400 mb-1.5">区切り文字:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { id: 'newline', label: '改行' },
                          { id: 'space', label: 'スペース' },
                          { id: 'comma', label: 'カンマ' },
                          { id: 'tab', label: 'タブ' },
                          { id: 'custom', label: 'その他' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            onClick={() => setDelimiterType(opt.id as DelimiterType)}
                            className={`px-2.5 py-1.5 min-h-[34px] text-xs font-bold rounded-lg border transition-all ${
                              delimiterType === opt.id
                                ? 'bg-lime-500 text-white border-lime-500 shadow-xs'
                                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      {delimiterType === 'custom' && (
                        <div className="mt-2 flex items-center gap-2">
                          <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">区切り文字を指定:</span>
                          <input
                            type="text"
                            value={customDelimiter}
                            onChange={(e) => setCustomDelimiter(e.target.value)}
                            placeholder="例: 、 / ;"
                            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:border-lime-500 outline-none"
                          />
                        </div>
                      )}
                    </div>

                    <textarea
                      value={namesText}
                      onChange={(e) => setNamesText(e.target.value)}
                      className="w-full h-36 p-3 rounded-xl border border-slate-200 dark:border-slate-700 focus:border-lime-500 focus:ring-4 focus:ring-lime-100 dark:focus:ring-lime-900/40 outline-none transition-all resize-none text-sm font-kiwi leading-relaxed bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                      placeholder="佐藤 健太&#10;鈴木 陽菜&#10;高橋 蓮..."
                    />
                    <div className="flex justify-between items-center text-xs text-slate-400 dark:text-slate-400 mt-1.5 tabular-nums">
                      <span>
                        入力人数: <strong className="text-lime-600 dark:text-lime-400 font-bold">{validNames.length}</strong> 人
                      </span>
                      <span>
                        総座席数: <strong className="text-slate-600 dark:text-slate-200 font-bold">{rows * cols}</strong> 席
                      </span>
                    </div>
                  </div>

                  {/* 2. Grid Size Setting */}
                  <div className="mb-6">
                    <label className="block text-sm sm:text-base font-bold text-slate-700 dark:text-slate-200 mb-2 flex items-center gap-2">
                      <span className="bg-lime-100 dark:bg-lime-900/50 text-lime-700 dark:text-lime-300 w-6 h-6 rounded flex items-center justify-center text-xs font-kiwi font-bold shrink-0">
                        2
                      </span>
                      <span>座席の配置（列 × 行）</span>
                    </label>
                    <div className="flex gap-3 items-center">
                      <div className="flex-1">
                        <span className="text-[11px] text-slate-400 dark:text-slate-400 block mb-1 text-center font-bold">
                          横 (列数)
                        </span>
                        <input
                          type="number"
                          min="1"
                          max="12"
                          value={cols}
                          onChange={(e) => setCols(Math.max(1, parseInt(e.target.value, 10) || 1))}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-center font-bold text-lg tabular-nums focus:border-lime-500 outline-none"
                        />
                      </div>
                      <div className="text-slate-300 dark:text-slate-600 text-lg font-bold pt-4">×</div>
                      <div className="flex-1">
                        <span className="text-[11px] text-slate-400 dark:text-slate-400 block mb-1 text-center font-bold">
                          縦 (行数)
                        </span>
                        <input
                          type="number"
                          min="1"
                          max="12"
                          value={rows}
                          onChange={(e) => setRows(Math.max(1, parseInt(e.target.value, 10) || 1))}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-center font-bold text-lg tabular-nums focus:border-lime-500 outline-none"
                        />
                      </div>
                    </div>

                    {validNames.length > 0 && (
                      <button
                        onClick={handleAutoLayout}
                        className="mt-3 w-full min-h-[40px] text-xs text-lime-700 dark:text-lime-300 bg-lime-50 dark:bg-lime-950/40 hover:bg-lime-100 dark:hover:bg-lime-900/50 font-bold py-2 px-3 rounded-xl border border-lime-200 dark:border-lime-800/70 flex items-center justify-center gap-1.5 transition-colors tabular-nums"
                      >
                        <Users size={14} /> 人数に合わせて自動調整 ({validNames.length}人)
                      </button>
                    )}
                  </div>

                  {/* Shuffle / Generate button */}
                  <button
                    onClick={handleGenerate}
                    className="w-full min-h-[48px] bg-slate-800 dark:bg-slate-700 text-white font-bold py-3.5 px-4 rounded-xl hover:bg-slate-700 dark:hover:bg-slate-600 transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Shuffle size={18} className="text-amber-400 shrink-0" />
                    <span>席順を決定（シャッフル）</span>
                  </button>
                </div>

                {/* Start Presentation Card */}
                <div className="bg-gradient-to-br from-lime-500 to-emerald-600 dark:from-lime-600 dark:to-emerald-700 text-white rounded-3xl p-5 sm:p-6 shadow-xl shadow-lime-200/50 dark:shadow-none border border-lime-400 dark:border-lime-500/50 text-center">
                  <h3 className="text-lg sm:text-xl font-bold mb-1 flex items-center justify-center gap-2">
                    <Tv size={22} /> 発表モードで投影
                  </h3>
                  <p className="text-lime-100 text-xs mb-4 leading-relaxed">
                    開始すると1人目から順番にくじ引きが始まり、
                    <br />
                    当たった席を座席表上で大きくお知らせします。
                  </p>
                  <button
                    onClick={enterPresentationMode}
                    disabled={validNames.length === 0}
                    className="w-full min-h-[52px] bg-white text-emerald-800 font-black py-3.5 px-4 rounded-2xl shadow-lg hover:bg-lime-50 transition-all transform hover:scale-[1.02] active:scale-95 flex items-center justify-center gap-2 text-sm sm:text-base cursor-pointer disabled:opacity-50"
                  >
                    <Maximize size={18} /> 全画面で発表を開始
                  </button>
                </div>
              </div>

              {/* Setup Preview Right Column */}
              <div className="lg:col-span-8 min-w-0">
                <div className="bg-amber-50/70 dark:bg-slate-800/80 rounded-3xl p-4 sm:p-6 md:p-8 shadow-inner border border-amber-200/60 dark:border-slate-700 min-h-[420px] sm:min-h-[520px] flex flex-col items-center justify-start relative transition-colors">
                  <div className="w-full max-w-xl bg-[#1a3c28] rounded-md p-2.5 text-center mb-5 sm:mb-6 shadow-md border-4 border-[#8b5a2b] shrink-0">
                    <span className="text-white/95 font-bold tracking-[0.3em] sm:tracking-[0.4em] text-sm sm:text-base">
                      黒 板（教壇・前）
                    </span>
                  </div>

                  <div className="w-full overflow-x-auto pb-4 -mx-1 px-1">
                    <div
                      className="grid gap-2 sm:gap-3 mx-auto min-w-[260px]"
                      style={{
                        gridTemplateColumns: `repeat(${cols}, minmax(56px, 1fr))`,
                      }}
                    >
                      {Array.from({ length: rows * cols }).map((_, index) => {
                        const lockedValue = lockedSeats[index];
                        const isLocked = lockedValue !== undefined;
                        const name = isLocked ? lockedValue : seats[index] || '';
                        const isEmpty = name === EMPTY_SEAT_MARKER;

                        return (
                          <button
                            key={index}
                            onClick={() => openLockModal(index)}
                            className={`aspect-[4/3] min-h-[52px] rounded-xl flex flex-col items-center justify-center p-1 sm:p-2 text-center shadow-xs border transition-all relative font-kiwi cursor-pointer ${
                              isEmpty
                                ? 'bg-slate-100/70 dark:bg-slate-900/50 border-slate-300 dark:border-slate-700 border-dashed text-slate-400 dark:text-slate-500'
                                : isLocked
                                ? 'bg-amber-200 dark:bg-amber-900/50 border-amber-400 dark:border-amber-600 text-amber-900 dark:text-amber-100 font-bold'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-lime-500 dark:hover:border-lime-500 hover:bg-lime-50 dark:hover:bg-lime-950/30'
                            }`}
                            title="クリックしてこの席をロック/空席設定"
                          >
                            {isLocked && !isEmpty && (
                              <div className="absolute top-1 right-1 text-amber-600 dark:text-amber-400">
                                <Lock size={11} />
                              </div>
                            )}
                            {isEmpty ? (
                              <span className="text-[10px] sm:text-xs text-slate-400 dark:text-slate-500">空席</span>
                            ) : (
                              <>
                                <span className="truncate w-full font-bold text-xs sm:text-sm md:text-base text-slate-800 dark:text-slate-100 px-0.5">
                                  {name || <span className="text-slate-300 dark:text-slate-600">-</span>}
                                </span>
                                <span className="text-[9px] sm:text-[10px] text-slate-400 dark:text-slate-500 tabular-nums absolute bottom-0.5 sm:bottom-1">
                                  {index + 1}
                                </span>
                              </>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <p className="mt-auto pt-4 text-slate-400 dark:text-slate-400 text-xs text-center font-kiwi">
                    ※ 席をタップ・クリックすると特定の人を固定（ロック）または空席にできます。
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        <SeatLockModal
          isOpen={modalOpen}
          selectedSeatIndex={selectedSeatIndex}
          lockedSeats={lockedSeats}
          validNames={validNames}
          onClose={() => setModalOpen(false)}
          onSelectPerson={selectLockPerson}
          onUnlockSeat={unlockSeat}
        />

        {viewMode === 'presentation' && (
          <SeatPresentationView
            presentationType={presentationType}
            onChangePresentationType={setPresentationType}
            rows={rows}
            cols={cols}
            seats={seats}
            revealedIndices={revealedIndices}
            animatingIndices={animatingIndices}
            justRevealedSeatIndex={justRevealedSeatIndex}
            tempNames={tempNamesRef.current}
            lotteryOrderList={lotteryOrderList}
            unrevealedStudentsInInputOrder={unrevealedStudentsInInputOrder}
            remainingSticksCount={remainingSticksCount}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled(!soundEnabled)}
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
            onReturnToSetup={returnToSetup}
            onStartRoulette={startRoulette}
            onRevealAllRoulette={revealAllRoulette}
            onOpenLotteryDraw={openLotteryDraw}
            isLotteryModalOpen={isLotteryModalOpen}
            activeLotteryStudent={activeLotteryStudent}
            pulledStickIndex={pulledStickIndex}
            isPullingAnim={isPullingAnim}
            shakeTrigger={shakeTrigger}
            revealedLotteryResult={revealedLotteryResult}
            nextStudentAfterActive={nextStudentAfterActive}
            onCloseLotteryModal={closeLotteryModal}
            onPullStick={handlePullStick}
            onQuickPullStick={handleQuickPullStick}
            onShakeCylinder={handleShakeCylinder}
            onNextStudentDraw={handleNextStudentDraw}
            onTriggerSound={triggerSound}
          />
        )}
      </div>
    </MotionConfig>
  );
};

export default SeatChangeHelper;
