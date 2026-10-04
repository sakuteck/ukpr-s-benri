import React, { useState, useEffect, useRef, useMemo } from 'react';
import ReactDOM from 'react-dom';
import confetti from 'canvas-confetti';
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
  Shuffle
} from 'lucide-react';

type DelimiterType = 'newline' | 'comma' | 'space' | 'tab' | 'custom';
type ViewMode = 'setup' | 'presentation';
type PresentationType = 'lottery' | 'roulette';

const EMPTY_SEAT_MARKER = '__EMPTY_SEAT__';

export interface StudentLotteryItem {
  name: string;
  originalIndex: number; // 0-based input index
  seatIndex: number;     // 0-based seat index in grid
}

// Web Audio API Synthesizer for rich interactive feedback (Zero audio files needed)
const playSynthesizedSound = (type: 'pull' | 'fanfare' | 'click' | 'drumroll') => {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();

    if (type === 'click') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(780, ctx.currentTime + 0.05);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.06);
    } else if (type === 'pull') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.22);
      gain.gain.setValueAtTime(0.4, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } else if (type === 'drumroll') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(300 + Math.random() * 200, ctx.currentTime);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.06);
    } else if (type === 'fanfare') {
      const pitches = [523.25, 659.25, 783.99, 1046.5];
      pitches.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const start = ctx.currentTime + idx * 0.09;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.3, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.5);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(ctx.currentTime + 0.55);
      });
    }
  } catch {
    // Audio context policy
  }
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

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedSeatIndex, setSelectedSeatIndex] = useState<number | null>(null);

  // Presentation State
  const [viewMode, setViewMode] = useState<ViewMode>('setup');
  const [presentationType, setPresentationType] = useState<PresentationType>('lottery');
  const [revealedIndices, setRevealedIndices] = useState<Set<number>>(new Set());
  const [animatingIndices, setAnimatingIndices] = useState<Set<number>>(new Set());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Robust Lottery Draw State Machine
  const [isLotteryModalOpen, setIsLotteryModalOpen] = useState(false);
  const [activeLotteryStudent, setActiveLotteryStudent] = useState<StudentLotteryItem | null>(null);
  const [pulledStickIndex, setPulledStickIndex] = useState<number | null>(null);
  const [isPullingAnim, setIsPullingAnim] = useState(false);
  const [revealedLotteryResult, setRevealedLotteryResult] = useState<{
    student: StudentLotteryItem;
    rowNumber: number;
    colNumber: number;
    seatNumber: number;
  } | null>(null);

  // Roulette Animation Ref
  const tempNamesRef = useRef<{ [index: number]: string }>({});
  const [, setForceUpdate] = useState(0);

  // Parse valid names (in exact input order)
  const getValidNames = (): string[] => {
    let splitPattern: string | RegExp = '\n';
    switch (delimiterType) {
      case 'comma': splitPattern = /,|、/; break;
      case 'space': splitPattern = /\s+/; break;
      case 'tab': splitPattern = '\t'; break;
      case 'custom': splitPattern = customDelimiter || '\n'; break;
      case 'newline': default: splitPattern = '\n'; break;
    }
    return namesText.split(splitPattern).map(n => n.trim()).filter(n => n !== '');
  };

  const validNames = useMemo(() => getValidNames(), [namesText, delimiterType, customDelimiter]);

  // Fullscreen and Presentation Mode Body Class Management
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFsChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.body.classList.remove('presentation-mode');
    };
  }, []);

  // When viewMode changes, toggle body class to hide left sidebar and header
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
      } else if ((el as any).webkitRequestFullscreen) {
        await (el as any).webkitRequestFullscreen();
      }
    } catch (err) {
      console.warn('Auto fullscreen request notice:', err);
    }
  };

  const exitFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if ((document as any).webkitExitFullscreen) {
          await (document as any).webkitExitFullscreen();
        }
      }
    } catch (err) {
      console.warn('Exit fullscreen notice:', err);
    }
  };

  const toggleFullscreen = async () => {
    if (document.fullscreenElement) {
      await exitFullscreen();
    } else {
      await requestFullscreen();
    }
  };

  const triggerSound = (type: 'pull' | 'fanfare' | 'click' | 'drumroll') => {
    if (soundEnabled) {
      playSynthesizedSound(type);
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

  // Generate Seat Assignments (Core shuffle and lock placement)
  const generateSeats = (currentLocked = lockedSeats) => {
    const allNames = getValidNames();
    if (allNames.length === 0) {
      return [];
    }

    const totalSeats = rows * cols;
    const newSeats = new Array(totalSeats).fill(null);

    // 1. Place Locked seats first
    Object.entries(currentLocked).forEach(([indexStr, name]) => {
      const idx = parseInt(indexStr, 10);
      if (idx < totalSeats) {
        newSeats[idx] = name;
      }
    });

    // 2. Prepare pool of remaining unassigned names
    let availableNames = [...allNames];
    const lockedValues = Object.values(currentLocked) as string[];
    for (const lockedName of lockedValues) {
      if (lockedName === EMPTY_SEAT_MARKER) continue;
      const foundIdx = availableNames.indexOf(lockedName);
      if (foundIdx !== -1) {
        availableNames.splice(foundIdx, 1);
      }
    }

    // 3. Shuffle available names
    for (let i = availableNames.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [availableNames[i], availableNames[j]] = [availableNames[j], availableNames[i]];
    }

    // 4. Fill empty spots with shuffled names
    let nameIdx = 0;
    for (let i = 0; i < totalSeats; i++) {
      if (newSeats[i] === null) {
        if (nameIdx < availableNames.length) {
          newSeats[i] = availableNames[nameIdx];
          nameIdx++;
        } else {
          newSeats[i] = ''; // Blank if fewer students than desks
        }
      }
    }

    setSeats(newSeats);
    setIsGenerated(true);
    setRevealedIndices(new Set());
    setAnimatingIndices(new Set());
    return newSeats;
  };

  // Generate on initial load if needed
  useEffect(() => {
    if (seats.length === 0 && validNames.length > 0) {
      generateSeats();
    }
  }, []);

  const handleGenerate = () => {
    generateSeats();
  };

  // Enter presentation mode with automatic fullscreen
  const enterPresentationMode = async () => {
    // Verify that seats has all valid locked seats and matches grid size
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

    if (needRegenerate) {
      generateSeats();
    }

    setViewMode('presentation');
    await requestFullscreen();
  };

  const returnToSetup = async () => {
    await exitFullscreen();
    setViewMode('setup');
    setIsLotteryModalOpen(false);
  };

  // Roulette reveal
  const startRoulette = (index: number) => {
    if (!seats[index] || seats[index] === EMPTY_SEAT_MARKER || revealedIndices.has(index) || animatingIndices.has(index)) return;

    const newAnimating = new Set(animatingIndices);
    newAnimating.add(index);
    setAnimatingIndices(newAnimating);

    const duration = 1400 + Math.random() * 800;
    const startTime = Date.now();
    const dummyNames = validNames.length > 0 ? validNames : ['???', '...'];

    const interval = setInterval(() => {
      const randomName = dummyNames[Math.floor(Math.random() * dummyNames.length)];
      tempNamesRef.current[index] = randomName;
      setForceUpdate(n => n + 1);
      triggerSound('drumroll');

      if (Date.now() - startTime > duration) {
        clearInterval(interval);
        finalizeReveal(index);
        triggerSound('fanfare');
        confetti({
          particleCount: 50,
          spread: 60,
          origin: { y: 0.7 }
        });
      }
    }, 70);
  };

  const finalizeReveal = (index: number) => {
    setAnimatingIndices(prev => {
      const next = new Set(prev);
      next.delete(index);
      return next;
    });
    setRevealedIndices(prev => {
      const next = new Set(prev);
      next.add(index);
      return next;
    });
  };

  const revealAllRoulette = () => {
    const unrevealedIndices: number[] = [];
    seats.forEach((s, i) => {
      if (s && s !== EMPTY_SEAT_MARKER && !revealedIndices.has(i)) unrevealedIndices.push(i);
    });

    unrevealedIndices.forEach((idx, i) => {
      setTimeout(() => {
        startRoulette(idx);
      }, i * 250);
    });
  };

  // --- STABLE LOTTERY DRAW STATE MACHINE (名簿の入力順を厳密に管理) ---
  // The complete ordered list of students strictly following the original input order
  const lotteryOrderList = useMemo((): StudentLotteryItem[] => {
    if (!seats.length) return [];
    const list: StudentLotteryItem[] = [];
    
    validNames.forEach((name, origIdx) => {
      const seatIdx = seats.indexOf(name);
      if (seatIdx !== -1) {
        list.push({
          name,
          originalIndex: origIdx,
          seatIndex: seatIdx
        });
      }
    });

    return list;
  }, [validNames, seats]);

  // Unrevealed students in input order
  const unrevealedStudentsInInputOrder = useMemo(() => {
    return lotteryOrderList.filter(s => !revealedIndices.has(s.seatIndex));
  }, [lotteryOrderList, revealedIndices]);

  // Next student in line after the currently active one
  const nextStudentAfterActive = useMemo(() => {
    if (!activeLotteryStudent) return unrevealedStudentsInInputOrder[0] || null;
    
    // Find the next student strictly after activeLotteryStudent in the original input order
    const nextInList = lotteryOrderList.slice(activeLotteryStudent.originalIndex + 1).find(
      s => !revealedIndices.has(s.seatIndex) && s.seatIndex !== activeLotteryStudent.seatIndex
    );
    return nextInList || null;
  }, [lotteryOrderList, activeLotteryStudent, revealedIndices, unrevealedStudentsInInputOrder]);

  // Open the lottery draw modal (Starts with the next unrevealed student in input order)
  const openLotteryDraw = (specificStudent?: StudentLotteryItem) => {
    const studentToDraw = specificStudent || unrevealedStudentsInInputOrder[0];
    if (!studentToDraw) {
      alert('すべての生徒の座席がすでに決定・発表されています！');
      return;
    }

    setActiveLotteryStudent(studentToDraw);
    setPulledStickIndex(null);
    setIsPullingAnim(false);
    setRevealedLotteryResult(null);
    setIsLotteryModalOpen(true);
  };

  // Student pulls any stick of their choice!
  const handlePullStick = (stickNum: number) => {
    if (isPullingAnim || pulledStickIndex !== null || !activeLotteryStudent) return;

    setPulledStickIndex(stickNum);
    setIsPullingAnim(true);
    triggerSound('pull');

    const seatIdx = activeLotteryStudent.seatIndex;
    const row = Math.floor(seatIdx / cols) + 1; // 1-based from front (blackboard)
    const col = (seatIdx % cols) + 1;           // 1-based from left

    setTimeout(() => {
      setIsPullingAnim(false);
      setRevealedLotteryResult({
        student: activeLotteryStudent,
        rowNumber: row,
        colNumber: col,
        seatNumber: seatIdx + 1,
      });

      triggerSound('fanfare');
      confetti({
        particleCount: 110,
        spread: 85,
        origin: { y: 0.6 }
      });

      // Mark seat as revealed on the classroom layout
      finalizeReveal(seatIdx);
    }, 600);
  };

  // Transition to next student's draw immediately! ("次のくじを引く" -> "次は〇〇さん引いてください")
  const handleNextStudentDraw = () => {
    if (nextStudentAfterActive) {
      setActiveLotteryStudent(nextStudentAfterActive);
      setPulledStickIndex(null);
      setIsPullingAnim(false);
      setRevealedLotteryResult(null);
    } else {
      closeLotteryModal();
    }
  };

  const closeLotteryModal = () => {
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

    // 1. Update lockedSeats (remove duplicate if this person was locked elsewhere)
    const newLocked = { ...lockedSeats };
    if (name !== EMPTY_SEAT_MARKER) {
      Object.keys(newLocked).forEach(key => {
        if (newLocked[Number(key)] === name) {
          delete newLocked[Number(key)];
        }
      });
    }
    newLocked[selectedSeatIndex] = name;
    setLockedSeats(newLocked);

    // 2. Synchronize seats array immediately so preview and presentation mode reflect this person
    setSeats(prev => {
      const current = prev.length === rows * cols ? [...prev] : new Array(rows * cols).fill('');
      if (name === EMPTY_SEAT_MARKER) {
        current[selectedSeatIndex] = EMPTY_SEAT_MARKER;
      } else {
        const prevSeatIdx = current.indexOf(name);
        const occupantAtSelected = current[selectedSeatIndex];

        // If person was already seated at another seat, swap them cleanly
        if (prevSeatIdx !== -1 && prevSeatIdx !== selectedSeatIndex) {
          current[prevSeatIdx] = (occupantAtSelected && occupantAtSelected !== EMPTY_SEAT_MARKER && !newLocked[prevSeatIdx])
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

  // Dynamic font sizing for seats
  const getNameFontClass = (name: string) => {
    const len = name.length;
    if (len <= 2) return 'text-xl sm:text-2xl md:text-3xl lg:text-4xl';
    if (len <= 4) return 'text-base sm:text-lg md:text-2xl lg:text-3xl';
    if (len <= 6) return 'text-sm sm:text-base md:text-lg lg:text-2xl';
    return 'text-xs sm:text-sm md:text-base lg:text-xl';
  };

  return (
    <div className="font-kiwi relative w-full">
      {/* ========================================================
          SETUP MODE UI (Zero Emojis, Pure SVGs)
          ======================================================== */}
      {viewMode === 'setup' && (
        <div className="max-w-6xl mx-auto p-4 md:p-8 animate-fade-in font-sans">
          {/* Header */}
          <div className="text-center mb-8">
            <h2 className="text-3xl md:text-4xl font-black text-slate-800 mb-2 flex items-center justify-center gap-3">
              <School className="text-lime-600" size={32} />
              <span>席替えお助けツール</span>
              <span className="text-xs px-3 py-1 bg-lime-100 text-lime-800 font-bold rounded-full border border-lime-200">
                発表全画面・くじ引き対応
              </span>
            </h2>
            <p className="text-slate-500 font-kiwi text-sm max-w-xl mx-auto">
              座席の固定（ロック）や自動配置に対応。発表モードでは左のツールバーも完全に隠して全画面表示し、
              名簿の入力順で大きな竹くじを引いて決定するリアルな演出が楽しめます。
            </p>
          </div>

          <div className="grid lg:grid-cols-12 gap-8">
            {/* Setup Controls Left Column */}
            <div className="lg:col-span-4 space-y-6">
              <div className="bg-white rounded-3xl p-6 shadow-xl shadow-slate-100 border border-slate-200 relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-2 bg-lime-500"></div>

                {/* 1. Name list input */}
                <div className="mb-6">
                  <label className="block text-base font-bold text-slate-700 mb-2 flex items-center gap-2">
                    <span className="bg-lime-100 text-lime-700 w-6 h-6 rounded flex items-center justify-center text-xs font-kiwi font-bold">1</span>
                    名簿の入力（上から順番にくじを引きます）
                  </label>

                  <div className="mb-3">
                    <p className="text-xs text-slate-400 mb-1.5">区切り文字:</p>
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
                          className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-all ${
                            delimiterType === opt.id
                              ? 'bg-lime-500 text-white border-lime-500 shadow-xs'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea
                    value={namesText}
                    onChange={(e) => setNamesText(e.target.value)}
                    className="w-full h-36 p-3 rounded-xl border border-slate-200 focus:border-lime-500 focus:ring-4 focus:ring-lime-100 outline-none transition-all resize-none text-sm font-kiwi leading-relaxed bg-slate-50"
                    placeholder="佐藤 健太&#10;鈴木 陽菜&#10;高橋 蓮..."
                  />
                  <div className="flex justify-between items-center text-xs text-slate-400 mt-1">
                    <span>入力人数: <strong className="text-lime-600 font-bold">{validNames.length}</strong> 人</span>
                    <span>総座席数: <strong className="text-slate-600 font-bold">{rows * cols}</strong> 席</span>
                  </div>
                </div>

                {/* 2. Grid Size Setting */}
                <div className="mb-6">
                  <label className="block text-base font-bold text-slate-700 mb-2 flex items-center gap-2">
                    <span className="bg-lime-100 text-lime-700 w-6 h-6 rounded flex items-center justify-center text-xs font-kiwi font-bold">2</span>
                    座席の配置（列 × 行）
                  </label>
                  <div className="flex gap-3 items-center">
                    <div className="flex-1">
                      <span className="text-[11px] text-slate-400 block mb-1 text-center font-bold">横 (列数)</span>
                      <input
                        type="number"
                        min="1"
                        max="12"
                        value={cols}
                        onChange={(e) => setCols(Math.max(1, parseInt(e.target.value, 10) || 1))}
                        className="w-full p-2.5 rounded-xl border border-slate-200 text-center font-bold text-lg focus:border-lime-500 outline-none"
                      />
                    </div>
                    <div className="text-slate-300 text-lg font-bold">×</div>
                    <div className="flex-1">
                      <span className="text-[11px] text-slate-400 block mb-1 text-center font-bold">縦 (行数)</span>
                      <input
                        type="number"
                        min="1"
                        max="12"
                        value={rows}
                        onChange={(e) => setRows(Math.max(1, parseInt(e.target.value, 10) || 1))}
                        className="w-full p-2.5 rounded-xl border border-slate-200 text-center font-bold text-lg focus:border-lime-500 outline-none"
                      />
                    </div>
                  </div>

                  {validNames.length > 0 && (
                    <button
                      onClick={handleAutoLayout}
                      className="mt-3 w-full text-xs text-lime-700 bg-lime-50 hover:bg-lime-100 font-bold py-2 rounded-xl border border-lime-200 flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Users size={14} /> 人数に合わせて自動調整 ({validNames.length}人)
                    </button>
                  )}
                </div>

                {/* Shuffle / Generate button */}
                <button
                  onClick={handleGenerate}
                  className="w-full bg-slate-800 text-white font-bold py-3.5 rounded-xl hover:bg-slate-700 transition-all shadow-md flex items-center justify-center gap-2"
                >
                  <Shuffle size={18} className="text-amber-400" />
                  席順を決定（シャッフル）
                </button>
              </div>

              {/* Start Presentation Card */}
              <div className="bg-gradient-to-br from-lime-500 to-emerald-600 text-white rounded-3xl p-6 shadow-xl shadow-lime-200/50 border border-lime-400 text-center">
                <h3 className="text-xl font-bold mb-1 flex items-center justify-center gap-2">
                  <Tv size={22} /> 発表モードで投影
                </h3>
                <p className="text-lime-100 text-xs mb-4">
                  左のツールバーも隠して全画面表示します。
                  <br />
                  名簿順に大きな竹くじを引いて座席を発表！
                </p>
                <button
                  onClick={enterPresentationMode}
                  className="w-full bg-white text-emerald-800 font-black py-4 rounded-2xl shadow-lg hover:bg-lime-50 transition-all transform hover:scale-[1.02] active:scale-95 flex items-center justify-center gap-2 text-base"
                >
                  <Maximize size={18} /> 全画面で発表を開始
                </button>
              </div>
            </div>

            {/* Setup Preview Right Column */}
            <div className="lg:col-span-8">
              <div className="bg-amber-50/70 rounded-3xl p-6 md:p-8 shadow-inner border border-amber-200/60 min-h-[520px] flex flex-col items-center justify-start relative">
                {/* Blackboard Graphic */}
                <div className="w-full max-w-xl bg-[#1a3c28] rounded-md p-2.5 text-center mb-6 shadow-md border-4 border-[#8b5a2b] shrink-0">
                  <span className="text-white/95 font-bold tracking-[0.4em] text-base">黒 板（教壇・前）</span>
                </div>

                {/* Seat layout preview */}
                <div className="w-full overflow-x-auto pb-4 -mx-1 px-1">
                  <div
                    className="grid gap-2 sm:gap-3 mx-auto min-w-[280px]"
                    style={{
                      gridTemplateColumns: `repeat(${cols}, minmax(56px, 1fr))`,
                    }}
                  >
                    {Array.from({ length: rows * cols }).map((_, index) => {
                      const lockedValue = lockedSeats[index];
                      const isLocked = lockedValue !== undefined;
                      const name = isLocked ? lockedValue : (seats[index] || '');
                      const isEmpty = name === EMPTY_SEAT_MARKER;

                      return (
                        <button
                          key={index}
                          onClick={() => openLockModal(index)}
                          className={`aspect-[4/3] rounded-xl flex flex-col items-center justify-center p-1 sm:p-2 text-center shadow-xs border transition-all relative font-kiwi ${
                            isEmpty
                              ? 'bg-slate-100/70 border-slate-300 border-dashed text-slate-400'
                              : isLocked
                              ? 'bg-amber-200 border-amber-400 text-amber-900 font-bold'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-lime-500 hover:bg-lime-50'
                          }`}
                          title="クリックしてこの席をロック/空席設定"
                        >
                          {isLocked && !isEmpty && (
                            <div className="absolute top-1 right-1 text-amber-600">
                              <Lock size={11} />
                            </div>
                          )}
                          {isEmpty ? (
                            <span className="text-[10px] sm:text-xs text-slate-400">空席</span>
                          ) : (
                            <>
                              <span className="truncate w-full font-bold text-xs sm:text-sm md:text-base text-slate-800 px-0.5">
                                {name || <span className="text-slate-300">-</span>}
                              </span>
                              <span className="text-[9px] sm:text-[10px] text-slate-400 absolute bottom-0.5 sm:bottom-1">
                                {index + 1}
                              </span>
                            </>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <p className="mt-auto pt-4 text-slate-400 text-xs text-center font-kiwi">
                  ※ 席をクリックすると特定の人を固定（ロック）または空席にできます。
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
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in font-kiwi">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[80vh]">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-slate-800">
                座席 No.{selectedSeatIndex !== null ? selectedSeatIndex + 1 : ''} の固定設定
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X size={18} />
              </button>
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2">
              <button
                onClick={() => selectLockPerson(EMPTY_SEAT_MARKER)}
                className={`p-3 rounded-xl border-2 border-dashed font-bold text-xs flex items-center justify-center gap-1 transition-all ${
                  selectedSeatIndex !== null && lockedSeats[selectedSeatIndex] === EMPTY_SEAT_MARKER
                    ? 'bg-amber-100 border-amber-500 text-amber-900 shadow-xs'
                    : 'border-slate-300 text-slate-500 hover:bg-slate-50'
                }`}
              >
                {selectedSeatIndex !== null && lockedSeats[selectedSeatIndex] === EMPTY_SEAT_MARKER && (
                  <Check size={14} className="text-amber-600" />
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
                    className={`p-2.5 rounded-xl border font-bold text-xs transition-all flex flex-col items-center justify-center relative ${
                      isCurrentLocked
                        ? 'bg-amber-500 text-stone-950 border-amber-500 shadow-xs ring-2 ring-amber-300'
                        : lockedOtherEntry
                        ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                        : 'border-slate-200 text-slate-700 hover:border-lime-500 hover:bg-lime-50'
                    }`}
                  >
                    <div className="flex items-center gap-1 max-w-full">
                      {isCurrentLocked && <Check size={13} className="shrink-0" />}
                      <span className="truncate">{name}</span>
                    </div>
                    {lockedOtherEntry && (
                      <span className="text-[9px] text-amber-600 font-normal">
                        (席{Number(lockedOtherEntry[0]) + 1}に固定中)
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-between">
              <button
                onClick={unlockSeat}
                className="text-red-500 hover:bg-red-50 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1"
              >
                <Unlock size={14} /> 固定解除
              </button>
              <button
                onClick={() => setModalOpen(false)}
                className="text-slate-500 hover:bg-slate-200 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors"
              >
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          PRESENTATION MODE (PORTAL MOUNTED DIRECTLY ON DOCUMENT.BODY)
          Completely hides the left toolbar & header, fills 100% of viewport
          ======================================================== */}
      {viewMode === 'presentation' && ReactDOM.createPortal(
        <div className="fixed inset-0 z-[99999] bg-[#161412] flex flex-col h-screen max-h-screen w-screen max-w-screen overflow-hidden font-kiwi select-none">
          {/* Top Presentation Navbar */}
          <header className="h-14 bg-stone-900/95 border-b border-stone-800 text-stone-200 flex items-center justify-between px-4 md:px-6 shrink-0 shadow-lg z-20">
            {/* Title & Mode Switcher */}
            <div className="flex items-center gap-3 md:gap-6">
              <h1 className="text-base md:text-lg font-black tracking-wider text-amber-300 flex items-center gap-2">
                <School size={20} className="text-amber-400" />
                <span>席替え発表会</span>
              </h1>

              {/* Mode Toggle Option: Roulette vs Realistic Lottery */}
              <div className="bg-stone-800 p-1 rounded-xl flex items-center gap-1 text-xs border border-stone-700">
                <button
                  onClick={() => setPresentationType('lottery')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
                    presentationType === 'lottery'
                      ? 'bg-amber-500 text-stone-950 shadow-sm'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  <Ticket size={14} />
                  <span>リアルくじ引き</span>
                  <span className="text-[10px] opacity-80">(名簿入力順)</span>
                </button>
                <button
                  onClick={() => setPresentationType('roulette')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
                    presentationType === 'roulette'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  <Dices size={14} />
                  <span>ルーレット</span>
                </button>
              </div>
            </div>

            {/* Actions: NO RESET BUTTON */}
            <div className="flex items-center gap-2 md:gap-3">
              {/* Trigger Main Action depending on mode */}
              {presentationType === 'lottery' ? (
                <button
                  onClick={() => openLotteryDraw()}
                  disabled={unrevealedStudentsInInputOrder.length === 0}
                  className={`px-4 py-1.5 rounded-xl font-bold text-xs md:text-sm flex items-center gap-2 shadow-md transition-all ${
                    unrevealedStudentsInInputOrder.length === 0
                      ? 'bg-stone-700 text-stone-500 cursor-not-allowed'
                      : 'bg-gradient-to-r from-amber-500 to-amber-600 text-stone-950 hover:brightness-110 active:scale-95 animate-pulse'
                  }`}
                >
                  <Ticket size={16} />
                  {unrevealedStudentsInInputOrder[0] ? (
                    <span>
                      【{unrevealedStudentsInInputOrder[0].name}】さんの番 (残り{unrevealedStudentsInInputOrder.length}人)
                    </span>
                  ) : (
                    <span>全員決定済み</span>
                  )}
                </button>
              ) : (
                <button
                  onClick={revealAllRoulette}
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs md:text-sm transition-all flex items-center gap-1.5 shadow-md shadow-emerald-950 active:scale-95"
                >
                  <Sparkles size={16} /> 全員ルーレット開始
                </button>
              )}

              {/* Sound toggle */}
              <button
                onClick={() => setSoundEnabled(!soundEnabled)}
                className={`p-2 rounded-xl border transition-colors ${
                  soundEnabled
                    ? 'border-stone-700 text-amber-400 hover:bg-stone-800'
                    : 'border-stone-800 text-stone-500 hover:bg-stone-800'
                }`}
                title={soundEnabled ? '効果音: オン' : '効果音: オフ'}
              >
                {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
              </button>

              {/* Fullscreen toggle button */}
              <button
                onClick={toggleFullscreen}
                className="p-2 rounded-xl border border-stone-700 text-stone-300 hover:bg-stone-800 transition-colors"
                title={isFullscreen ? '全画面を解除' : '全画面表示'}
              >
                {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
              </button>

              <div className="w-px h-6 bg-stone-800 mx-1"></div>

              {/* Return to setup button */}
              <button
                onClick={returnToSetup}
                className="px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 rounded-xl font-bold text-xs transition-colors flex items-center gap-1.5"
              >
                <ArrowLeft size={14} /> 設定に戻る
              </button>
            </div>
          </header>

          {/* Main Classroom Stage: Fills 100% of the screen height & width without scrolling */}
          <div className="flex-1 w-full min-h-0 min-w-0 p-2 sm:p-4 md:p-6 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#2a1f16] via-[#1a140f] to-[#100c09] flex flex-col items-center justify-between overflow-hidden shadow-inner">
            
            {/* Blackboard Banner: Sleek, compact and atmospheric */}
            <div className="w-full max-w-4xl h-9 sm:h-11 bg-[#1a3822] rounded-lg shadow-xl border-4 border-[#78461f] flex items-center justify-center relative overflow-hidden shrink-0 my-1">
              <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]"></div>
              <h2 className="text-white/95 text-sm sm:text-base md:text-lg font-bold tracking-[0.6em] drop-shadow-md font-kiwi">
                黒 板（教 壇）
              </h2>
            </div>

            {/* SEATS GRID: Occupies full available area edge-to-edge */}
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

                  return (
                    <div
                      key={index}
                      onClick={() => {
                        if (isRevealed) return;
                        if (presentationType === 'lottery') {
                          // Find this specific student in lotteryOrderList
                          const foundStudent = lotteryOrderList.find(s => s.seatIndex === index);
                          openLotteryDraw(foundStudent);
                        } else {
                          startRoulette(index);
                        }
                      }}
                      className="w-full h-full min-h-0 min-w-0 cursor-pointer group relative flex items-center justify-center"
                      title={
                        isRevealed
                          ? `${realName} さんの席（左から${colNum}列目、前から${rowNum}番目）`
                          : presentationType === 'lottery'
                          ? `クリックしてくじ引きで発表！`
                          : `クリックしてルーレット抽選！`
                      }
                    >
                      {/* Desk 3D Graphic */}
                      <div
                        className={`w-full h-full rounded-xl sm:rounded-2xl transition-all duration-300 flex items-center justify-center p-1.5 sm:p-2.5 relative overflow-hidden border-t-2 shadow-lg ${
                          isRevealed
                            ? 'bg-gradient-to-b from-[#e5a86d] to-[#b37337] border-[#ffd5a8] shadow-amber-950/60 ring-2 ring-amber-400/70'
                            : 'bg-gradient-to-b from-[#b88555] to-[#88572b] border-[#d89d6a] shadow-black/50 group-hover:brightness-110 group-hover:scale-[1.02] active:scale-95'
                        }`}
                      >
                        {/* Wood Grain Texture Detail */}
                        <div className="absolute inset-0 opacity-15 pointer-events-none bg-[radial-gradient(#000_1px,transparent_1px)] [background-size:8px_8px]" />

                        {/* Paper Nameplate (Uses maximum space of desk) */}
                        <div
                          className={`w-[92%] h-[82%] rounded-lg sm:rounded-xl flex items-center justify-center px-1.5 sm:px-2 relative transition-all duration-300 shadow-inner ${
                            isRevealed
                              ? 'bg-[#fffef7] shadow-amber-900/10'
                              : isAnimating
                              ? 'bg-amber-100 animate-pulse scale-105'
                              : 'bg-[#faebd7]/30 border border-amber-900/20'
                          }`}
                        >
                          {/* Top masking tape */}
                          <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-8 sm:w-12 h-3.5 bg-amber-200/50 backdrop-blur-xs border border-amber-300/40 rounded-xs -rotate-1 shadow-2xs" />

                          {/* Student Name or Hidden Indicator */}
                          {displayText ? (
                            <span
                              className={`font-yomogi font-bold text-slate-800 tracking-wider text-center truncate max-w-full leading-none ${getNameFontClass(
                                displayText
                              )} ${isAnimating ? 'text-amber-700' : ''}`}
                            >
                              {displayText}
                            </span>
                          ) : (
                            <div className="flex flex-col items-center justify-center text-amber-200/40 group-hover:text-amber-300 group-hover:scale-110 transition-all">
                              {presentationType === 'lottery' ? (
                                <Ticket size={24} className="opacity-60" />
                              ) : (
                                <HelpCircle size={24} className="opacity-50" />
                              )}
                            </div>
                          )}

                          {/* Desk coordinate label: Left-Col and Front-Row */}
                          <span className="absolute bottom-1 right-2 text-[9px] sm:text-[10px] text-amber-950/40 font-mono font-bold">
                            左{colNum}・前{rowNum}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Status & Next Drawer Prompt (Input Order Followed Strictly) */}
            <div className="w-full flex items-center justify-between px-4 py-1 text-xs text-stone-400 shrink-0">
              <div className="flex items-center gap-2">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping"></span>
                <span>
                  確定済み: <strong className="text-amber-400">{revealedIndices.size}</strong> / {lotteryOrderList.length} 席
                </span>
              </div>

              {presentationType === 'lottery' && unrevealedStudentsInInputOrder.length > 0 && (
                <div className="flex items-center gap-2 bg-stone-800/90 px-3.5 py-1.5 rounded-full border border-stone-700/80 shadow-md">
                  <span className="text-stone-300 font-bold">次のくじ引き者:</span>
                  <span className="text-amber-300 font-black text-sm">
                    {unrevealedStudentsInInputOrder[0].name} さん
                  </span>
                  <button
                    onClick={() => openLotteryDraw(unrevealedStudentsInInputOrder[0])}
                    className="ml-2 text-xs bg-amber-500 hover:bg-amber-400 text-stone-950 font-black px-3 py-1 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <span>くじを引く</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              )}
            </div>

          </div>

          {/* ========================================================
              ACCURATE, SYNCHRONIZED LOTTERY DRAW MODAL (引きやすい大きいくじ引き)
              - 100% synchronized input order without off-by-one errors
              - Explains seat in natural Japanese: 「左から〇列目、前から〇番目」
              - "次のくじを引く" accurately prepares the next student
              - Zero Emojis (Pure SVGs)
              ======================================================== */}
          {isLotteryModalOpen && activeLotteryStudent && (
            <div className="fixed inset-0 z-[100000] bg-black/90 backdrop-blur-lg flex flex-col items-center justify-center p-4 md:p-6 animate-fade-in font-kiwi select-none">
              
              {/* Grand theatrical card */}
              <div className="relative w-full max-w-3xl bg-gradient-to-b from-[#2e2017] via-[#20150e] to-[#150d09] rounded-3xl p-6 md:p-8 border-2 border-amber-500/40 shadow-2xl text-center flex flex-col items-center justify-between min-h-[580px] max-h-[92vh] overflow-y-auto">
                
                {/* Close modal */}
                <button
                  onClick={closeLotteryModal}
                  className="absolute top-4 right-4 text-stone-400 hover:text-white p-2.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                  title="座席表に戻る"
                >
                  <X size={20} />
                </button>

                {/* Subtitle / Student Banner in Exact Input Order */}
                <div className="space-y-1.5 shrink-0">
                  <div className="inline-flex items-center gap-1.5 bg-amber-500/20 text-amber-300 border border-amber-500/40 px-4 py-1 rounded-full text-xs font-bold tracking-wider">
                    <Ticket size={14} className="text-amber-400" />
                    <span>
                      席替えくじ引き（名簿順 {activeLotteryStudent.originalIndex + 1} 人目 / 全 {lotteryOrderList.length} 人）
                    </span>
                  </div>

                  {revealedLotteryResult ? (
                    <div className="space-y-1 pt-1 animate-fade-in">
                      <div className="flex items-center justify-center gap-2 text-amber-300 font-bold text-sm">
                        <Sparkles size={18} className="text-amber-400" />
                        <span>座席が決定しました！</span>
                      </div>
                      <h3 className="text-2xl sm:text-3xl font-black text-white">
                        【<span className="text-amber-400 underline decoration-amber-500">{revealedLotteryResult.student.name}</span>】 さんの席はここです！
                      </h3>
                    </div>
                  ) : (
                    <div className="space-y-1 pt-1">
                      <h3 className="text-2xl sm:text-3xl font-black text-amber-100">
                        次は 【<span className="text-amber-400 underline decoration-amber-500">{activeLotteryStudent.name}</span>】 さん、くじを引いてください！
                      </h3>
                      <p className="text-xs sm:text-sm text-stone-300">
                        下の籤筒から好きな棒を1本選んで、上に引っこ抜いてください
                      </p>
                    </div>
                  )}
                </div>

                {/* LARGE, EASY-TO-PULL LOTTERY CYLINDER & STICKS (引きやすい大きいくじ引き) */}
                <div className="relative w-full flex-1 flex flex-col items-center justify-end py-4 min-h-[300px]">
                  
                  {/* Spotlight glow behind cylinder */}
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

                  {/* Pullable Wooden/Bamboo Sticks: LARGE CLICK TARGETS */}
                  {!revealedLotteryResult && (
                    <div className="relative w-80 sm:w-96 h-64 flex justify-center items-end z-10">
                      {[-24, -17, -10, -4, 4, 10, 17, 24].map((deg, stickIdx) => {
                        const isThisPulled = pulledStickIndex === stickIdx;
                        return (
                          <div
                            key={stickIdx}
                            onClick={() => handlePullStick(stickIdx)}
                            style={{
                              transform: isThisPulled 
                                ? `translateY(-220px) rotate(${deg * 0.4}deg) scale(1.15)`
                                : `rotate(${deg}deg) translateY(0px)`,
                              transformOrigin: 'bottom center',
                              transition: 'transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.25s',
                            }}
                            className={`absolute bottom-8 w-8 sm:w-9 h-56 rounded-t-lg cursor-pointer border-x-2 border-t-2 border-[#d8aa72] shadow-lg flex flex-col items-center justify-start pt-2 transition-all group ${
                              isThisPulled
                                ? 'bg-gradient-to-b from-red-600 via-[#e0ba88] to-[#c29660] shadow-2xl ring-4 ring-amber-400 z-30'
                                : 'bg-gradient-to-b from-red-500 via-[#e0ba88] to-[#c29660] hover:-translate-y-6 hover:brightness-110 active:scale-95 z-10'
                            }`}
                            title="クリックしてこのくじ棒を引っこ抜く！"
                          >
                            {/* Red tip of Japanese lottery stick with star accent (SVG) */}
                            <div className="w-full h-8 bg-red-600 rounded-t-md shadow-inner flex items-center justify-center">
                              <Sparkles size={12} className="text-amber-200" />
                            </div>
                            
                            {/* Wood grain markings on stick */}
                            <div className="w-0.5 h-full bg-amber-900/20 mx-auto" />
                            
                            <span className="text-[11px] font-bold text-amber-950 font-serif rotate-90 mt-5 select-none opacity-50 group-hover:opacity-100 transition-opacity">
                              籤
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* REVEALED STICK IN FOREGROUND: Shows natural classroom seat position */}
                  {revealedLotteryResult && (
                    <div className="relative z-30 flex flex-col items-center animate-bounce-subtle my-2">
                      <div className="w-48 sm:w-56 bg-gradient-to-b from-red-600 via-[#fceed1] to-[#ddab6c] rounded-2xl border-4 border-amber-300 shadow-[0_12px_40px_rgba(0,0,0,0.6)] flex flex-col items-center p-3 relative transform rotate-1">
                        
                        <div className="w-full py-1.5 bg-red-600 text-white font-black text-sm rounded-t-lg tracking-widest shadow-xs flex items-center justify-center gap-1">
                          <Trophy size={16} />
                          <span>決 定 証</span>
                        </div>

                        <div className="flex-1 flex flex-col items-center justify-center my-3 space-y-1">
                          <span className="text-xs font-bold text-amber-900">
                            {revealedLotteryResult.student.name} さんの座席
                          </span>
                          
                          <div className="bg-amber-950/10 px-4 py-2 rounded-xl my-1 text-center">
                            <div className="text-2xl sm:text-3xl font-black text-red-700 leading-tight">
                              左から {revealedLotteryResult.colNumber} 列目
                            </div>
                            <div className="text-2xl sm:text-3xl font-black text-red-700 leading-tight">
                              前から {revealedLotteryResult.rowNumber} 番目
                            </div>
                          </div>

                          <span className="text-xs text-amber-900/70 font-bold font-mono">
                            （座席番号 No.{revealedLotteryResult.seatNumber}）
                          </span>
                        </div>

                        <div className="w-full py-1.5 bg-amber-950/20 text-amber-950 text-xs font-bold text-center rounded-b-md">
                          黒板に向かって 左から{revealedLotteryResult.colNumber}列目・前から{revealedLotteryResult.rowNumber}番目
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Japanese Traditional Large Lottery Cylinder (籤筒) */}
                  <div className="w-72 sm:w-80 h-40 bg-gradient-to-r from-[#5a381e] via-[#85532d] to-[#4e2f18] rounded-b-3xl rounded-t-xl border-4 border-[#3e2411] shadow-2xl relative flex flex-col items-center justify-between p-3.5 z-20 shrink-0">
                    <div className="w-full h-3.5 bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-500 rounded-sm shadow-md" />
                    
                    <div className="flex flex-col items-center justify-center">
                      <div className="w-14 h-14 rounded-full border-2 border-amber-400/80 flex items-center justify-center bg-black/40 shadow-inner">
                        <Ticket size={24} className="text-amber-300" />
                      </div>
                      <span className="text-xs font-bold text-amber-200/90 tracking-widest mt-1">
                        席 替 え 籤
                      </span>
                    </div>

                    <div className="w-full h-2.5 bg-gradient-to-r from-amber-500 via-yellow-200 to-amber-600 rounded-sm" />
                  </div>

                </div>

                {/* BOTTOM ACTIONS: Next draw button or Completion */}
                {revealedLotteryResult ? (
                  <div className="w-full space-y-4 pt-2 animate-fade-in shrink-0">
                    {/* Next Student Draw Button ("そして次のくじをひく -> 次はないなにさん引いてください") */}
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                      {nextStudentAfterActive ? (
                        <button
                          onClick={handleNextStudentDraw}
                          className="w-full sm:w-auto px-8 py-3.5 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:brightness-110 active:scale-95 text-stone-950 font-black rounded-2xl shadow-xl transition-all text-base flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Ticket size={18} />
                          <span>次のくじを引く（次は【{nextStudentAfterActive.name}】さん！）</span>
                          <ArrowRight size={18} />
                        </button>
                      ) : (
                        <div className="px-6 py-3 bg-emerald-600/30 border border-emerald-500/50 rounded-2xl text-emerald-300 font-bold text-sm flex items-center gap-2">
                          <Check size={18} />
                          <span>全員のくじ引きが完了しました！全座席が確定しました。</span>
                        </div>
                      )}

                      <button
                        onClick={closeLotteryModal}
                        className="w-full sm:w-auto px-6 py-3.5 bg-stone-800 hover:bg-stone-700 text-stone-300 font-bold rounded-2xl border border-stone-700 transition-colors text-sm cursor-pointer"
                      >
                        座席表で全体を確認
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-stone-400 mt-2 shrink-0">
                    ※ どのくじ棒を引いても、自らの手で選んで引いた演出で決定されます
                  </div>
                )}

              </div>
            </div>
          )}

        </div>,
        document.body
      )}
    </div>
  );
};

export default SeatChangeHelper;
