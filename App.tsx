import React, { useState, useEffect, useMemo } from 'react';
import Layout, { TabInfo, NAV_ITEMS } from './components/ui/Layout';
import MicrowaveCalculator from './components/tools/MicrowaveCalculator';
import DriveLinkConverter from './components/tools/DriveLinkConverter';
import SqliteManager from './components/tools/SqliteManager';
import ImageEditor from './components/tools/ImageEditor';
import ColorPaletteGenerator from './components/tools/ColorPaletteGenerator';
import MathDrillGenerator from './components/tools/MathDrillGenerator';
import SeatChangeHelper from './components/tools/SeatChangeHelper';
import SvgEditor from './components/tools/SvgEditor';
import SvgToPngConverter from './components/tools/SvgToPngConverter';
import PngToIcoConverter from './components/tools/PngToIcoConverter';
import TimeManager from './components/tools/TimeManager';
import SimpleCalendar from './components/tools/SimpleCalendar';
import GithubSyncGenerator from './components/tools/GithubSyncGenerator';
import KanjiPracticeGenerator from './components/tools/KanjiPracticeGenerator';
import PdfEditor from './components/tools/PdfEditor';
import StopMotionCreator from './components/tools/StopMotionCreator';
import SequenceImageGenerator from './components/tools/SequenceImageGenerator';
import MidiToTextConverter from './components/tools/MidiToTextConverter';
import MidiPianoPlayer from './components/tools/MidiPianoPlayer';
import RadiusMeasurer from './components/tools/RadiusMeasurer';
import { ToolType, ToolCategory } from './types';
import {
  getToolByPath,
  getToolPath,
  normalizePathname,
  syncDocumentSeo,
} from './utils/toolRoutes';

const THEME_STORAGE_KEY = 'ukprs-theme';

function resolveInitialTabs(): { tabs: TabInfo[]; activeTabId: string } {
  const base: TabInfo = { id: 'home', tool: ToolType.HOME, label: 'ホーム' };
  if (typeof window === 'undefined') {
    return { tabs: [base], activeTabId: 'home' };
  }
  const initialTool = getToolByPath(window.location.pathname);
  if (initialTool && initialTool !== ToolType.HOME) {
    const def = NAV_ITEMS.find((item) => item.id === initialTool);
    return {
      tabs: [base, { id: initialTool, tool: initialTool, label: def?.label || 'Tool' }],
      activeTabId: initialTool,
    };
  }
  return { tabs: [base], activeTabId: 'home' };
}

const App: React.FC = () => {
  const initialRoute = React.useMemo(() => resolveInitialTabs(), []);
  const [tabs, setTabs] = useState<TabInfo[]>(initialRoute.tabs);
  const [activeTabId, setActiveTabId] = useState<string>(initialRoute.activeTabId);
  const isPopStateRef = React.useRef(false);

  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  useEffect(() => {
    const root = document.documentElement;
    const themeMeta = document.getElementById('theme-color-meta') as HTMLMetaElement | null;
    if (isDarkMode) {
      root.classList.add('dark');
      localStorage.setItem(THEME_STORAGE_KEY, 'dark');
      if (themeMeta) themeMeta.setAttribute('content', '#0f172a');
    } else {
      root.classList.remove('dark');
      localStorage.setItem(THEME_STORAGE_KEY, 'light');
      if (themeMeta) themeMeta.setAttribute('content', '#f8fafc');
    }
  }, [isDarkMode]);

  const activeTool = tabs.find(t => t.id === activeTabId)?.tool || ToolType.HOME;

  useEffect(() => {
    syncDocumentSeo(activeTool);
    if (typeof window === 'undefined') return;
    const targetPath = getToolPath(activeTool);
    const currentPath = normalizePathname(window.location.pathname);
    if (currentPath !== targetPath) {
      if (isPopStateRef.current) {
        isPopStateRef.current = false;
      } else {
        window.history.pushState({ tool: activeTool }, '', targetPath);
      }
    } else {
      isPopStateRef.current = false;
    }
  }, [activeTool]);

  useEffect(() => {
    const onPopState = () => {
      const targetTool = getToolByPath(window.location.pathname) ?? ToolType.HOME;
      isPopStateRef.current = true;
      if (targetTool === ToolType.HOME) {
        setActiveTabId('home');
        return;
      }
      setTabs((prev) => {
        if (prev.some((t) => t.tool === targetTool)) return prev;
        const toolDef = NAV_ITEMS.find((item) => item.id === targetTool);
        return [...prev, { id: targetTool, tool: targetTool, label: toolDef?.label || 'Tool' }];
      });
      setActiveTabId(targetTool);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && activeTool === ToolType.COLOR_PALETTE && e.target === document.body) {
        e.preventDefault();
        const buttons = document.querySelectorAll('button');
        buttons.forEach(b => {
          if (b.textContent?.includes('Generate')) (b as HTMLButtonElement).click();
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTool]);

  const handleSelectTool = (tool: ToolType) => {
    if (tool === ToolType.HOME) {
      setActiveTabId('home');
      return;
    }

    const existingTab = tabs.find(t => t.tool === tool);

    if (existingTab) {
      setActiveTabId(existingTab.id);
    } else {
      const toolDef = NAV_ITEMS.find(item => item.id === tool);
      const newTab: TabInfo = {
        id: tool,
        tool: tool,
        label: toolDef?.label || 'Tool'
      };
      setTabs([...tabs, newTab]);
      setActiveTabId(newTab.id);
    }
  };

  const handleCloseTab = (tabId: string) => {
    if (tabId === 'home') return;

    const newTabs = tabs.filter(t => t.id !== tabId);
    setTabs(newTabs);

    if (activeTabId === tabId) {
      const nextTab = newTabs[newTabs.length - 1];
      setActiveTabId(nextTab ? nextTab.id : 'home');
    }
  };

  const handleCloseOtherTabs = (currentTabId: string) => {
    const retained = tabs.filter(t => t.id === 'home' || t.id === currentTabId);
    setTabs(retained);
    setActiveTabId(currentTabId);
  };

  const handleCloseAllTabs = () => {
    setTabs([{ id: 'home', tool: ToolType.HOME, label: 'ホーム' }]);
    setActiveTabId('home');
  };

  const handleReorderTabs = (newTabs: TabInfo[]) => {
    setTabs(newTabs);
  };

  const renderContent = () => {
    return (
      <>
        {tabs.map(tab => (
          <div
            key={tab.id}
            className={activeTabId === tab.id ? 'block h-full' : 'hidden h-full'}
          >
            {tab.tool === ToolType.HOME && <Home onSelectTool={handleSelectTool} />}
            {tab.tool === ToolType.RADIUS_MEASURER && <RadiusMeasurer />}
            {tab.tool === ToolType.TIME_MANAGER && <TimeManager />}
            {tab.tool === ToolType.CALENDAR && <SimpleCalendar />}
            {tab.tool === ToolType.MICROWAVE && <MicrowaveCalculator />}
            {tab.tool === ToolType.MATH_DRILL && <MathDrillGenerator />}
            {tab.tool === ToolType.SEAT_CHANGE && <SeatChangeHelper />}
            {tab.tool === ToolType.DRIVE_CONVERTER && <DriveLinkConverter />}
            {tab.tool === ToolType.SQLITE_MANAGER && <SqliteManager />}
            {tab.tool === ToolType.IMAGE_EDITOR && <ImageEditor />}
            {tab.tool === ToolType.COLOR_PALETTE && <ColorPaletteGenerator />}
            {tab.tool === ToolType.SVG_EDITOR && <SvgEditor />}
            {tab.tool === ToolType.SVG_TO_PNG && <SvgToPngConverter />}
            {tab.tool === ToolType.PNG_TO_ICO && <PngToIcoConverter />}
            {tab.tool === ToolType.GITHUB_SYNC_GENERATOR && <GithubSyncGenerator />}
            {tab.tool === ToolType.KANJI_PRACTICE && <KanjiPracticeGenerator />}
            {tab.tool === ToolType.PDF_EDITOR && <PdfEditor />}
            {tab.tool === ToolType.STOP_MOTION && <StopMotionCreator />}
            {tab.tool === ToolType.SEQUENCE_GENERATOR && <SequenceImageGenerator />}
            {tab.tool === ToolType.MIDI_TO_TEXT && <MidiToTextConverter />}
            {tab.tool === ToolType.MIDI_PIANO && <MidiPianoPlayer />}
          </div>
        ))}
      </>
    );
  };

  return (
    <Layout
      activeTool={activeTool}
      onSelectTool={handleSelectTool}
      tabs={tabs}
      activeTabId={activeTabId}
      onSwitchTab={setActiveTabId}
      onCloseTab={handleCloseTab}
      onReorderTabs={handleReorderTabs}
      onCloseOtherTabs={handleCloseOtherTabs}
      onCloseAllTabs={handleCloseAllTabs}
      isDarkMode={isDarkMode}
      onToggleDarkMode={() => setIsDarkMode(prev => !prev)}
    >
      {renderContent()}
    </Layout>
  );
};

const Home: React.FC<{ onSelectTool: (tool: ToolType) => void }> = ({ onSelectTool }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<ToolCategory>(ToolCategory.ALL);

  const filteredItems = useMemo<typeof NAV_ITEMS>(() => {
    let items = NAV_ITEMS.filter(item => item.id !== ToolType.HOME);

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      items = items.filter(item => {
        const desc = NAV_DESCRIPTIONS[item.id] || '';
        return item.label.toLowerCase().includes(q) || desc.toLowerCase().includes(q);
      });
    }

    if (activeCategory !== ToolCategory.ALL) {
      items = items.filter(item => item.category === activeCategory);
    }

    return items;
  }, [searchQuery, activeCategory]);

  const groupedItems = useMemo<Record<string, typeof NAV_ITEMS>>(() => {
    const groups: Record<string, typeof NAV_ITEMS> = {
      [ToolCategory.GENERAL]: [],
      [ToolCategory.SCHOOL]: [],
      [ToolCategory.TECH]: []
    };

    filteredItems.forEach(item => {
      if (groups[item.category]) groups[item.category].push(item);
    });

    return groups;
  }, [filteredItems]);

  return (
    <div className="animate-fade-in">
      {/* Hero Header */}
      <div className="py-4 sm:py-7 md:py-10 mb-2 sm:mb-4">
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-purple-600 dark:from-indigo-400 dark:to-purple-400 inline-block mb-2 sm:mb-3 tracking-tight">
          UKPR-S便利ツール
        </h1>
        <p className="text-sm sm:text-base md:text-lg text-slate-600 dark:text-slate-400 leading-relaxed">
          日々の「ちょっと面倒」を解決する、PCでもスマホでも使いやすいシンプルツール集。
        </p>
      </div>

      {/* Search and Category Filter (sticky on desktop/tablet only to keep mobile chrome compact) */}
      <div className="flex flex-col md:flex-row gap-3 mb-6 sm:mb-8 items-stretch md:items-center justify-between md:sticky md:top-13 z-20 py-2 sm:py-2.5 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-md md:-mx-5 md:px-5">
        <div className="relative w-full md:w-80">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input
            type="search"
            placeholder="ツール名や機能で検索..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs rounded-xl py-2.5 pl-10 pr-11 text-base md:text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:focus:border-indigo-400 outline-none transition-all placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              aria-label="検索をクリア"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          )}
        </div>

        <div className="flex bg-white dark:bg-slate-900 p-1 rounded-xl shadow-2xs border border-slate-200/80 dark:border-slate-800 overflow-x-auto max-w-full no-scrollbar gap-1">
          {Object.values(ToolCategory).map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`min-h-[40px] px-3.5 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                activeCategory === cat
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Tool Grid */}
      <div className="space-y-10 sm:space-y-12">
        {(Object.entries(groupedItems) as [string, typeof NAV_ITEMS][]).map(([category, items]) => {
          if (items.length === 0) return null;
          if (activeCategory !== ToolCategory.ALL && category !== activeCategory) return null;

          return (
            <section key={category} className="animate-fade-in">
              <div className="flex items-center gap-3 mb-4 sm:mb-6">
                <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-slate-100 tracking-wide">
                  {category}
                </h2>
                <span className="text-xs font-mono font-bold text-slate-400 dark:text-slate-500 tabular-nums">
                  ({items.length})
                </span>
                <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1"></div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 md:gap-6">
                {items.map(item => {
                  const desc = NAV_DESCRIPTIONS[item.id] || '便利なツールです。';
                  const theme = getToolThemeClasses(item.id);
                  return (
                    <ToolCard
                      key={item.id}
                      href={getToolPath(item.id)}
                      title={item.label}
                      description={desc}
                      onClick={() => onSelectTool(item.id)}
                      badgeBg={theme.badgeBg}
                      glowBg={theme.glowBg}
                      hoverBorder={theme.hoverBorder}
                      icon={item.icon}
                    />
                  );
                })}
              </div>
            </section>
          );
        })}

        {filteredItems.length === 0 && (
          <div className="text-center py-16 px-4 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800">
            <div className="text-slate-300 dark:text-slate-700 mb-4 flex justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M15 8h.01"/><path d="M12 12h.01"/><path d="M8 8h.01"/></svg>
            </div>
            <p className="text-slate-600 dark:text-slate-300 font-bold">該当するツールが見つかりませんでした。</p>
            <button
              onClick={() => {
                setSearchQuery('');
                setActiveCategory(ToolCategory.ALL);
              }}
              className="mt-4 min-h-[40px] px-4 py-2 text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
            >
              検索条件をクリアする
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const NAV_DESCRIPTIONS: Record<string, string> = {
  [ToolType.RADIUS_MEASURER]: '実寸1cmグリッドと基準弧で曲率半径(R)を目視測定。',
  [ToolType.GITHUB_SYNC_GENERATOR]: 'AI Studioで作ったコードを自動でGitHubに送るPythonスクリプトを生成。',
  [ToolType.CALENDAR]: '予定や日記を記録。ブラウザ保存に加え、ファイル書き出しにも対応。',
  [ToolType.TIME_MANAGER]: '時計、タイマー、ストップウォッチをひとつに。プレゼンや勉強に最適。',
  [ToolType.MICROWAVE]: '500Wの時間を600W用に変換。お弁当や冷凍食品の温めに。',
  [ToolType.MATH_DRILL]: '算数の基礎練習用プリントを自動生成。PDF保存や印刷も可能。',
  [ToolType.SEAT_CHANGE]: '席の固定も可能。アニメーション付きの発表モード搭載。',
  [ToolType.DRIVE_CONVERTER]: '共有リンクを埋め込み用や直接ダウンロード用に変換。',
  [ToolType.SQLITE_MANAGER]: 'DBファイルをブラウザ上で閲覧・クエリ実行。',
  [ToolType.IMAGE_EDITOR]: '明るさ・コントラスト補正や回転が可能な簡易エディタ。',
  [ToolType.SVG_EDITOR]: '図形を描画してSVGコードを生成・保存。',
  [ToolType.SVG_TO_PNG]: 'SVGを任意の解像度（px/cm）のPNG画像に変換。',
  [ToolType.PNG_TO_ICO]: 'PNG画像からfavicon（.ico形式）を作成。マルチサイズ対応。',
  [ToolType.COLOR_PALETTE]: 'ランダムまたはロック機能付きで配色を生成。',
  [ToolType.KANJI_PRACTICE]: 'マス目や用紙サイズを自由に指定して、印刷用の漢字練習帳を作成。',
  [ToolType.PDF_EDITOR]: 'PDFの編集、結合、分割、OCR、セキュリティ設定など、あらゆる操作をブラウザ上で完結。',
  [ToolType.STOP_MOTION]: '複数の写真を繋げて、自分だけのストップモーションアニメーション（動画）を作成。',
  [ToolType.SEQUENCE_GENERATOR]: '数字や文字の連番画像をまとめて生成。PNG/SVG対応でZIP保存が可能。',
  [ToolType.MIDI_PIANO]: 'グランドピアノ音源でMIDI再生。楽譜・ピアノロール・鍵盤が連動。',
  [ToolType.MIDI_TO_TEXT]: 'MIDIファイルを読み込み、高精度なイベント情報を各種テキスト・CSV・JSON・YAML形式で出力・保存。',
};

const getToolThemeClasses = (tool: ToolType) => {
  switch (tool) {
    case ToolType.RADIUS_MEASURER:
    case ToolType.MIDI_PIANO:
      return {
        badgeBg: 'bg-emerald-600',
        glowBg: 'bg-emerald-100 dark:bg-emerald-900/30',
        hoverBorder: 'hover:border-emerald-300 dark:hover:border-emerald-700',
      };
    case ToolType.CALENDAR:
      return {
        badgeBg: 'bg-violet-500',
        glowBg: 'bg-violet-100 dark:bg-violet-900/30',
        hoverBorder: 'hover:border-violet-300 dark:hover:border-violet-700',
      };
    case ToolType.TIME_MANAGER:
      return {
        badgeBg: 'bg-teal-500',
        glowBg: 'bg-teal-100 dark:bg-teal-900/30',
        hoverBorder: 'hover:border-teal-300 dark:hover:border-teal-700',
      };
    case ToolType.MICROWAVE:
    case ToolType.SVG_TO_PNG:
      return {
        badgeBg: 'bg-orange-500',
        glowBg: 'bg-orange-100 dark:bg-orange-900/30',
        hoverBorder: 'hover:border-orange-300 dark:hover:border-orange-700',
      };
    case ToolType.GITHUB_SYNC_GENERATOR:
      return {
        badgeBg: 'bg-slate-700 dark:bg-slate-600',
        glowBg: 'bg-slate-200 dark:bg-slate-800/60',
        hoverBorder: 'hover:border-slate-400 dark:hover:border-slate-600',
      };
    case ToolType.MATH_DRILL:
      return {
        badgeBg: 'bg-cyan-500',
        glowBg: 'bg-cyan-100 dark:bg-cyan-900/30',
        hoverBorder: 'hover:border-cyan-300 dark:hover:border-cyan-700',
      };
    case ToolType.SEAT_CHANGE:
      return {
        badgeBg: 'bg-lime-600',
        glowBg: 'bg-lime-100 dark:bg-lime-900/30',
        hoverBorder: 'hover:border-lime-300 dark:hover:border-lime-700',
      };
    case ToolType.DRIVE_CONVERTER:
      return {
        badgeBg: 'bg-blue-500',
        glowBg: 'bg-blue-100 dark:bg-blue-900/30',
        hoverBorder: 'hover:border-blue-300 dark:hover:border-blue-700',
      };
    case ToolType.SQLITE_MANAGER:
      return {
        badgeBg: 'bg-emerald-600',
        glowBg: 'bg-emerald-100 dark:bg-emerald-900/30',
        hoverBorder: 'hover:border-emerald-300 dark:hover:border-emerald-700',
      };
    case ToolType.IMAGE_EDITOR:
      return {
        badgeBg: 'bg-pink-500',
        glowBg: 'bg-pink-100 dark:bg-pink-900/30',
        hoverBorder: 'hover:border-pink-300 dark:hover:border-pink-700',
      };
    case ToolType.SVG_EDITOR:
      return {
        badgeBg: 'bg-amber-500',
        glowBg: 'bg-amber-100 dark:bg-amber-900/30',
        hoverBorder: 'hover:border-amber-300 dark:hover:border-amber-700',
      };
    case ToolType.COLOR_PALETTE:
      return {
        badgeBg: 'bg-purple-500',
        glowBg: 'bg-purple-100 dark:bg-purple-900/30',
        hoverBorder: 'hover:border-purple-300 dark:hover:border-purple-700',
      };
    case ToolType.KANJI_PRACTICE:
    case ToolType.PDF_EDITOR:
      return {
        badgeBg: 'bg-red-500',
        glowBg: 'bg-red-100 dark:bg-red-900/30',
        hoverBorder: 'hover:border-red-300 dark:hover:border-red-700',
      };
    case ToolType.STOP_MOTION:
      return {
        badgeBg: 'bg-rose-500',
        glowBg: 'bg-rose-100 dark:bg-rose-900/30',
        hoverBorder: 'hover:border-rose-300 dark:hover:border-rose-700',
      };
    default:
      return {
        badgeBg: 'bg-indigo-600',
        glowBg: 'bg-indigo-100 dark:bg-indigo-900/30',
        hoverBorder: 'hover:border-indigo-300 dark:hover:border-indigo-700',
      };
  }
};

const ToolCard: React.FC<{
  href: string;
  title: string;
  description: string;
  onClick: () => void;
  badgeBg: string;
  glowBg: string;
  hoverBorder: string;
  icon: React.ReactNode;
}> = ({ href, title, description, onClick, badgeBg, glowBg, hoverBorder, icon }) => {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
          e.preventDefault();
          onClick();
        }
      }}
      className={`group relative bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-5 sm:p-6 md:p-7 shadow-sm hover:shadow-xl border border-slate-200/80 dark:border-slate-800 ${hoverBorder} transition-all duration-200 text-left overflow-hidden flex flex-col justify-between cursor-pointer active:scale-[0.99]`}
    >
      <div className={`absolute top-0 right-0 w-28 h-28 ${glowBg} rounded-full blur-2xl -mr-8 -mt-8 opacity-60 pointer-events-none transition-opacity group-hover:opacity-90`}></div>
      <div className="relative z-10 w-full">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className={`w-12 h-12 sm:w-13 sm:h-13 ${badgeBg} rounded-2xl flex items-center justify-center text-white shadow-md group-hover:scale-105 transition-transform shrink-0`}>
            {React.cloneElement(icon as React.ReactElement<any>, { width: 24, height: 24 })}
          </div>
          <span className="text-slate-300 dark:text-slate-600 group-hover:text-indigo-500 dark:group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all mt-1">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
          </span>
        </div>
        <h3 className="text-lg sm:text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-1.5 tracking-tight">
          {title}
        </h3>
        <p className="text-slate-500 dark:text-slate-400 leading-relaxed text-xs sm:text-sm">
          {description}
        </p>
      </div>
    </a>
  );
};

export default App;
