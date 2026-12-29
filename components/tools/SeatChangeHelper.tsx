import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import ReactDOM from 'react-dom';
import confetti from 'canvas-confetti';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import {
  Maximize,
  Minimize,
  Sparkles,
  Volume2,
  VolumeX,
  Users,
  Check,
  Lock,
  Unlock,
  ArrowLeft,
  Tv,
  HelpCircle,
  Ticket,
  Dices,
  School,
  Trophy,
  ArrowRight,
  X,
  Shuffle,
  MapPin,
  RefreshCw,
  ListOrdered,
} from 'lucide-react';
import { seatAudioEngine, SeatSoundType } from '../../utils/seatAudioEngine';

type DelimiterType = 'newline' | 'comma' | 'space' | 'tab' | 'custom';
type ViewMode = 'setup' | 'presentation';
type PresentationType = 'lottery' | 'roulette';

const EMPTY_SEAT_MARKER = '__EMPTY_SEAT__';

export interface StudentLotteryItem {
  name: string;
  originalIndex: number; // 0-based input index
  seatIndex: number;     // 0-based seat index in grid
}

interface StickLayout {
  angle: number;
  xShift: number;
  yShift: number;
  isBackRow: boolean;
}

const getStickFanLayout = (count: number, idx: number): StickLayout => {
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

const getStickWidthClass = (count: number): string => {
  if (count <= 1) return 'w-10 sm:w-12';
  if (count <= 8) return 'w-7 sm:w-9';
  if (count <= 16) return 'w-5 sm:w-6';
  if (count <= 24) return 'w-4 sm:w-4.5';
  return 'w-3 sm:w-3.5';
};

const SeatChangeHelper: React.FC = () => {
  // Data State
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

  // Lock Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedSeatIndex, setSelectedSeatIndex] = useState<number | null>(null);

  // Presentation State
  const [viewMode, setViewMode] = useState<ViewMode>('setup');
  const [presentationType, setPresentationType] = useState<PresentationType>('lottery');
  const [revealedIndices, setRevealedIndices] = useState<Set<number>>(new Set());
  const [animatingIndices, setAnimatingIndices] = useState<Set<number>>(new Set());
  const [justRevealedSeatIndex, setJustRevealedSeatIndex] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Lottery Draw State Machine
  const [isLotteryModalOpen, setIsLotteryModalOpen] = useState(false);
  const [activeLotteryStudent, setActiveLotteryStudent] = useState<StudentLotteryItem | null>(null);
  const [pulledStickIndex, setPulledStickIndex] = useState<number | null>(null);
  const [isPullingAnim, setIsPullingAnim] = useState(false);
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const [revealedLotteryResult, setRevealedLotteryResult] = useState<{
    student: StudentLotteryItem;
    rowNumber: number;
    colNumber: number;
    seatNumber: number;
  } | null>(null);

  // Roulette Animation Ref
  const tempNamesRef = useRef<{ [index: number]: string }>({});
  const [, setForceUpdate] = useState(0);
  const lotteryTimeoutRef = useRef<number | null>(null);

  // Parse valid names (in exact input order)
  const getValidNames = useCallback((): string[] => {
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
  }, [namesText, delimiterType, customDelimiter]);

  const validNames = useMemo(() => getValidNames(), [getValidNames]);

  const triggerSound = useCallback(
    (type: SeatSoundType) => {
      if (soundEnabled) {
        seatAudioEngine.play(type);
      }
    },
    [soundEnabled]
  );

  // Fullscreen & body class sync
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

  // Auto layout calculation
  const handleAutoLayout = () => {
    const count = validNames.length;
    if (count === 0) return;
    const c = Math.ceil(Math.sqrt(count));
    const r = Math.ceil(count / c);
    setCols(Math.max(1, c));
    setRows(Math.max(1, r));
  };

  // Build ordered lottery list 1-to-1 matching validNames order
  const buildLotteryOrderList = useCallback(
    (seatArray: string[]): StudentLotteryItem[] => {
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
    },
    [validNames]
  );

  // Generate Seat Assignments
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
  }, []);

  const handleGenerate = () => {
    triggerSound('click');
    generateSeats();
  };

  const lotteryOrderList = useMemo(() => buildLotteryOrderList(seats), [buildLotteryOrderList, seats]);

  const unrevealedStudentsInInputOrder = useMemo(() => {
    return lotteryOrderList.filter((s) => !revealedIndices.has(s.seatIndex));
  }, [lotteryOrderList, revealedIndices]);

  // Strictly next unrevealed student in input order after active student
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

  // Enter presentation mode and automatically start sequential lottery from person #1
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
    const activeOrder = buildLotteryOrderList(activeSeats);
    const activeRevealed = needRegenerate ? new Set<number>() : revealedIndices;

    setViewMode('presentation');
    await requestFullscreen();

    // Start immediately in strict specified order from the first unrevealed student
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

  // Roulette reveal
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

  // Open lottery strictly for the next student in specified input order (never out of order)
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

  // Pull a stick from the remaining sticks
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

  // Lock Modal actions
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

  const getNameFontClass = (name: string) => {
    const len = name.length;
    if (len <= 2) return 'text-xl sm:text-2xl md:text-3xl lg:text-4xl';
    if (len <= 4) return 'text-base sm:text-lg md:text-2xl lg:text-3xl';
    if (len <= 6) return 'text-sm sm:text-base md:text-lg lg:text-2xl';
    return 'text-xs sm:text-sm md:text-base lg:text-xl';
  };

  // Exact number of remaining lottery sticks matching remaining unrevealed seats
  const remainingSticksCount = unrevealedStudentsInInputOrder.length;
  const stickWidthClass = getStickWidthClass(remainingSticksCount);

  return (
    <MotionConfig reducedMotion="user">
      <div className="font-kiwi relative w-full">
        {/* ========================================================
            SETUP MODE UI
            ======================================================== */}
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

        {/* ========================================================
            LOCK SELECTION MODAL
            ======================================================== */}
        {modalOpen && (
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in font-kiwi"
            onClick={() => setModalOpen(false)}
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
                  onClick={() => setModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl cursor-pointer"
                  aria-label="閉じる"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  onClick={() => selectLockPerson(EMPTY_SEAT_MARKER)}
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
                      onClick={() => selectLockPerson(name)}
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
                  onClick={unlockSeat}
                  className="text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 px-3 py-2 min-h-[40px] rounded-lg text-xs font-bold transition-colors flex items-center gap-1"
                >
                  <Unlock size={14} /> 固定解除
                </button>
                <button
                  onClick={() => setModalOpen(false)}
                  className="text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 px-4 py-2 min-h-[40px] rounded-lg text-xs font-bold transition-colors"
                >
                  閉じる
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            PRESENTATION MODE (FULLSCREEN PORTAL)
            ======================================================== */}
        {viewMode === 'presentation' &&
          ReactDOM.createPortal(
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
                      onClick={() => setPresentationType('lottery')}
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
                        setIsLotteryModalOpen(false);
                        setPresentationType('roulette');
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
                      onClick={openLotteryDraw}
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
                      onClick={revealAllRoulette}
                      className="px-3 sm:px-4 py-1.5 min-h-[36px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs md:text-sm transition-all flex items-center gap-1.5 shadow-md shadow-emerald-950 active:scale-95 cursor-pointer"
                    >
                      <Sparkles size={15} className="shrink-0" /> 全員ルーレット開始
                    </button>
                  )}

                  <button
                    onClick={() => setSoundEnabled(!soundEnabled)}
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
                    onClick={toggleFullscreen}
                    className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-stone-700 text-stone-300 hover:bg-stone-800 transition-colors cursor-pointer"
                    title={isFullscreen ? '全画面を解除' : '全画面表示'}
                  >
                    {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
                  </button>

                  <div className="hidden sm:block w-px h-6 bg-stone-800 mx-0.5"></div>

                  <button
                    onClick={returnToSetup}
                    className="px-2.5 sm:px-3 py-1.5 min-h-[36px] bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 rounded-xl font-bold text-xs transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft size={14} /> <span className="hidden sm:inline">設定に戻る</span>
                    <span className="sm:hidden">戻る</span>
                  </button>
                </div>
              </header>

              {/* Main Classroom Stage */}
              <div className="flex-1 w-full min-h-0 min-w-0 p-2 sm:p-4 md:p-6 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#2a1f16] via-[#1a140f] to-[#100c09] flex flex-col items-center justify-between overflow-hidden shadow-inner">
                {/* Blackboard Banner */}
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
                      else if (isAnimating) displayText = tempNamesRef.current[index] || '???';

                      const rowNum = Math.floor(index / cols) + 1;
                      const colNum = (index % cols) + 1;
                      const isClickableDesk = presentationType === 'roulette' && !isRevealed;

                      return (
                        <motion.div
                          key={index}
                          onClick={() => {
                            if (isClickableDesk) {
                              startRoulette(index);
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
                          {/* Highlight glow ring for most recently placed student */}
                          {isJustRevealed && (
                            <motion.div
                              initial={{ opacity: 0.9, scale: 0.95 }}
                              animate={{ opacity: [0.85, 0.25, 0.85], scale: [1, 1.03, 1] }}
                              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                              className="absolute -inset-1 rounded-2xl border-2 border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.55)] pointer-events-none z-10"
                            />
                          )}

                          {/* Desk 3D Graphic */}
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
                        onClick={openLotteryDraw}
                        className="ml-1 text-xs bg-amber-500 hover:bg-amber-400 text-stone-950 font-black px-3 py-1.5 min-h-[32px] rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <span>くじを引く</span>
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* ========================================================
                  SEQUENTIAL LOTTERY DRAW & LIVE SEAT TABLE REVEAL MODAL
                  ======================================================== */}
              <AnimatePresence>
                {isLotteryModalOpen && activeLotteryStudent && (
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
                        onClick={closeLotteryModal}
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
                            名簿順 {activeLotteryStudent.originalIndex + 1} 人目 / 全 {lotteryOrderList.length} 人
                          </span>
                          <span className="text-stone-500">·</span>
                          <span>
                            残り {revealedLotteryResult ? remainingSticksCount : remainingSticksCount} 席
                          </span>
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
                              key={`header-draw-${activeLotteryStudent.originalIndex}`}
                              initial={{ opacity: 0, y: 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -8 }}
                              className="space-y-1 pt-0.5"
                            >
                              <h3 className="text-xl sm:text-2xl md:text-3xl font-black text-amber-100 leading-snug">
                                次は 【<span className="text-amber-400">{activeLotteryStudent.name}</span>】 さんの番です
                              </h3>
                              <p className="text-xs sm:text-sm text-stone-300 tabular-nums">
                                残りの席数と同じ <strong className="text-amber-300">{remainingSticksCount}本</strong> のくじから好きな1本を選んで引いてください
                              </p>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                      {/* CENTER STAGE: Either Cylinder Stick Draw OR Live Classroom Seat Table Spotlight */}
                      <div className="relative w-full flex-1 flex flex-col items-center justify-center py-3 min-h-[290px] sm:min-h-[340px]">
                        {/* Ambient Spotlight Rays */}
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
                              {/* Exact Remaining Sticks Fan (Matches remainingSticksCount 1:1) */}
                              <div className="relative w-full max-w-[20rem] sm:max-w-[26rem] h-52 sm:h-64 flex justify-center items-end z-10">
                                {Array.from({ length: remainingSticksCount }).map((_, stickIdx) => {
                                  const layout = getStickFanLayout(remainingSticksCount, stickIdx);
                                  const isThisPulled = pulledStickIndex === stickIdx;
                                  const isOtherWhilePulling = isPullingAnim && !isThisPulled;

                                  return (
                                    <motion.button
                                      type="button"
                                      key={`${remainingSticksCount}-${stickIdx}`}
                                      onClick={() => handlePullStick(stickIdx)}
                                      onMouseEnter={() => {
                                        if (!isPullingAnim) triggerSound('hover');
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

                              {/* Traditional Wooden Lottery Cylinder (籤筒) with Spring Shake Animation */}
                              <motion.div
                                key={`cylinder-${shakeTrigger}`}
                                onClick={handleShakeCylinder}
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

                              {/* Quick Actions below cylinder */}
                              <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4 z-20">
                                <button
                                  onClick={handleShakeCylinder}
                                  disabled={isPullingAnim}
                                  className="px-3.5 py-2 min-h-[38px] rounded-xl bg-stone-800/90 hover:bg-stone-700 text-stone-200 border border-stone-600/80 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <RefreshCw size={13} /> 筒を軽く振る
                                </button>
                                <button
                                  onClick={handleQuickPullStick}
                                  disabled={isPullingAnim}
                                  className="px-4 py-2 min-h-[38px] rounded-xl bg-amber-500/95 hover:bg-amber-400 text-stone-950 text-xs font-black flex items-center gap-1.5 shadow-md transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <Sparkles size={13} /> おまかせで1本引く
                                </button>
                              </div>
                            </motion.div>
                          ) : (
                            /* ========================================================
                               REVEAL STAGE: LIVE CLASSROOM SEAT TABLE HIGHLIGHT
                               Shows blackboard + all seats & spotlights the drawn seat!
                               ======================================================== */
                            <motion.div
                              key={`stage-revealed-${revealedLotteryResult.seatNumber}`}
                              initial={{ opacity: 0, scale: 0.9, y: 18 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.95 }}
                              transition={{ type: 'spring', stiffness: 260, damping: 22 }}
                              className="relative z-30 w-full max-w-2xl bg-[#1a140f]/95 rounded-2xl p-3 sm:p-5 border border-amber-400/50 shadow-[0_18px_50px_rgba(0,0,0,0.65)] flex flex-col items-center gap-3"
                            >
                              {/* Blackboard on seat chart */}
                              <div className="w-2/3 max-w-sm h-7 sm:h-8 bg-[#1a3822] rounded-md border-2 border-[#78461f] flex items-center justify-center shadow-md shrink-0">
                                <span className="text-white/95 text-xs font-bold tracking-[0.45em]">
                                  黒 板（前）
                                </span>
                              </div>

                              {/* Live Classroom Seat Table */}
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
                                        {/* Expanding shockwave ring */}
                                        <motion.div
                                          initial={{ scale: 0.9, opacity: 0.9 }}
                                          animate={{ scale: [1, 1.18, 1.04], opacity: [0.9, 0.25, 0.9] }}
                                          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                                          className="absolute -inset-1 rounded-xl border-2 border-amber-200 pointer-events-none"
                                        />
                                        {/* Floating "ここ！" marker */}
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
                                onClick={handleNextStudentDraw}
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
                              onClick={closeLotteryModal}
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
            </div>,
            document.body
          )}
      </div>
    </MotionConfig>
  );
};

export default SeatChangeHelper;
