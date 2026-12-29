import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ToolType, ToolCategory } from '../../types';
import PWAInstallButton from './PWAInstallButton';
import OfflineIndicator from './OfflineIndicator';

export interface TabInfo {
  id: string;
  tool: ToolType;
  label: string;
}

interface LayoutProps {
  children: React.ReactNode;
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  tabs: TabInfo[];
  activeTabId: string;
  onSwitchTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onReorderTabs: (tabs: TabInfo[]) => void;
  onCloseOtherTabs?: (tabId: string) => void;
  onCloseAllTabs?: () => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
}

const BrandIcon: React.FC<{ size?: number; className?: string }> = ({ size = 24, className = '' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
    <rect x="4" y="4" width="16" height="16" rx="4" transform="rotate(-10 12 12)" className="fill-indigo-500" />
    <rect x="4" y="4" width="16" height="16" rx="4" transform="rotate(10 12 12)" className="fill-blue-600" />
    <path d="M12 8L13.5 11L16.5 12L13.5 13L12 16L10.5 13L7.5 12L10.5 11L12 8Z" className="fill-white" />
  </svg>
);

export const NAV_ITEMS = [
  {
    id: ToolType.HOME,
    label: 'ホーム',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
    color: 'text-indigo-600 dark:text-indigo-400',
    category: ToolCategory.GENERAL
  },
  {
    id: ToolType.RADIUS_MEASURER,
    label: '目視半径測定機',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="M16 3a6 6 0 0 1 5 5"/></svg>,
    color: 'text-emerald-600 dark:text-emerald-400',
    category: ToolCategory.GENERAL
  },
  {
    id: ToolType.CALENDAR,
    label: 'シンプルカレンダー',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>,
    color: 'text-violet-500 dark:text-violet-400',
    category: ToolCategory.SCHOOL
  },
  {
    id: ToolType.TIME_MANAGER,
    label: '時間管理ツール',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>,
    color: 'text-teal-500 dark:text-teal-400',
    category: ToolCategory.SCHOOL
  },
  {
    id: ToolType.MICROWAVE,
    label: 'レンジ計算機',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="14" x="3" y="4" rx="2" ry="2"/><line x1="16.95" x2="16.95" y1="9" y2="9.01"/><path d="M14 18v6"/><path d="M10 18v6"/><path d="M6 13h12"/></svg>,
    color: 'text-orange-500 dark:text-orange-400',
    category: ToolCategory.GENERAL
  },
  {
    id: ToolType.GITHUB_SYNC_GENERATOR,
    label: 'GitHub同期ツール',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/></svg>,
    color: 'text-slate-800 dark:text-slate-200',
    category: ToolCategory.TECH
  },
  {
    id: ToolType.MATH_DRILL,
    label: '100マス計算',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><path d="M8 7h6"/><path d="M11 5v4"/><path d="M8 12h6"/></svg>,
    color: 'text-cyan-500 dark:text-cyan-400',
    category: ToolCategory.SCHOOL
  },
  {
    id: ToolType.SEAT_CHANGE,
    label: '席替えお助け',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10h18"/><path d="M5 10v11"/><path d="M19 10v11"/><path d="M14 10v11"/><path d="M14 14h5"/></svg>,
    color: 'text-lime-600 dark:text-lime-400',
    category: ToolCategory.SCHOOL
  },
  {
    id: ToolType.DRIVE_CONVERTER,
    label: 'Google Drive URL変換',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>,
    color: 'text-blue-500 dark:text-blue-400',
    category: ToolCategory.TECH
  },
  {
    id: ToolType.SQLITE_MANAGER,
    label: 'SQLiteビューアー',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>,
    color: 'text-emerald-600 dark:text-emerald-400',
    category: ToolCategory.TECH
  },
  {
    id: ToolType.IMAGE_EDITOR,
    label: '画像エディター',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>,
    color: 'text-pink-500 dark:text-pink-400',
    category: ToolCategory.TECH
  },
  {
    id: ToolType.SVG_EDITOR,
    label: 'SVGエディター',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>,
    color: 'text-amber-500 dark:text-amber-400',
    category: ToolCategory.TECH
  },
  {
    id: ToolType.SVG_TO_PNG,
    label: 'SVG-PNG変換',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><path d="M5 12h14"/><path d="m15 8 4 4-4 4"/></svg>,
    color: 'text-orange-600 dark:text-orange-400',
    category: ToolCategory.TECH
  },
  {
    id: ToolType.PNG_TO_ICO,
    label: 'favicon作成',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3h12l4 4v14H2V7l4-4z"/><path d="M12 13v5"/><path d="m9 15 3 3 3-3"/><path d="M12 3v4"/><path d="M18 3v4"/><path d="M6 3v4"/></svg>,
    color: 'text-indigo-700 dark:text-indigo-400',
    category: ToolCategory.TECH
  },
  {
    id: ToolType.COLOR_PALETTE,
    label: 'カラーパレット',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>,
    color: 'text-purple-500 dark:text-purple-400',
    category: ToolCategory.GENERAL
  },
  {
    id: ToolType.KANJI_PRACTICE,
    label: '漢字練習帳作成',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>,
    color: 'text-red-600 dark:text-red-400',
    category: ToolCategory.SCHOOL
  },
  {
    id: ToolType.PDF_EDITOR,
    label: 'PDF万能エディター',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="M5 12h14"/><path d="M5 15h14"/><path d="M5 18h14"/><path d="M9 9h1"/></svg>,
    color: 'text-red-500 dark:text-red-400',
    category: ToolCategory.GENERAL
  },
  {
    id: ToolType.STOP_MOTION,
    label: 'こまどりアニメ作成',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M17 3v18"/><path d="M3 7h4"/><path d="M3 12h4"/><path d="M3 17h4"/><path d="M17 7h4"/><path d="M17 12h4"/><path d="M17 17h4"/></svg>,
    color: 'text-rose-500 dark:text-rose-400',
    category: ToolCategory.GENERAL
  },
  {
    id: ToolType.SEQUENCE_GENERATOR,
    label: '連番画像メーカー',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H7"/><path d="M12 2v20"/></svg>,
    color: 'text-indigo-500 dark:text-indigo-400',
    category: ToolCategory.GENERAL
  },
  {
    id: ToolType.MIDI_PIANO,
    label: 'MIDIピアノ再生',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="M6 4v7"/><path d="M10 4v7"/><path d="M14 4v7"/><path d="M18 4v7"/><path d="M8 11v9"/><path d="M12 11v9"/><path d="M16 11v9"/></svg>,
    color: 'text-emerald-600 dark:text-emerald-400',
    category: ToolCategory.GENERAL
  },
  {
    id: ToolType.MIDI_TO_TEXT,
    label: 'MIDIテキスト変換',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>,
    color: 'text-indigo-600 dark:text-indigo-400',
    category: ToolCategory.TECH
  }
];

const Layout: React.FC<LayoutProps> = ({
  children,
  activeTool,
  onSelectTool,
  tabs,
  activeTabId,
  onSwitchTab,
  onCloseTab,
  onReorderTabs,
  onCloseOtherTabs,
  onCloseAllTabs,
  isDarkMode,
  onToggleDarkMode,
}) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const prevMobileRef = useRef<boolean | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLicenseOpen, setIsLicenseOpen] = useState(false);
  const [licenseTab, setLicenseTab] = useState<'app' | 'oss'>('app');

  // Tab container auto-sizing & dropdown state
  const [containerWidth, setContainerWidth] = useState<number>(0);
  const [isTabMenuOpen, setIsTabMenuOpen] = useState(false);
  const tabMenuRef = useRef<HTMLDivElement>(null);

  // DnD States
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    startX: number;
    currentX: number;
    initialLeft: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  const tabsContainerRef = useRef<HTMLDivElement>(null);

  // Measure tab container width for dynamic automatic tab scaling
  useEffect(() => {
    if (!tabsContainerRef.current) return;
    const updateWidth = () => {
      if (tabsContainerRef.current) {
        setContainerWidth(tabsContainerRef.current.clientWidth);
      }
    };
    updateWidth();
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    ro.observe(tabsContainerRef.current);
    return () => ro.disconnect();
  }, []);

  // Close tab menu dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (tabMenuRef.current && !tabMenuRef.current.contains(e.target as Node)) {
        setIsTabMenuOpen(false);
      }
    };
    if (isTabMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isTabMenuOpen]);

  // Compute calculated width per tab
  const tabWidth = useMemo(() => {
    if (!containerWidth || tabs.length === 0) return 180;
    const totalGap = Math.max(0, (tabs.length - 1) * 4);
    return Math.max(28, (containerWidth - totalGap) / tabs.length);
  }, [containerWidth, tabs.length]);

  // Responsive check (only auto-toggle sidebar when crossing breakpoint, not on mobile keyboard open!)
  useEffect(() => {
    const checkSize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (prevMobileRef.current !== mobile) {
        prevMobileRef.current = mobile;
        if (mobile) {
          setIsSidebarOpen(false);
        } else {
          setIsSidebarOpen(window.innerWidth >= 1024);
        }
      }
    };
    checkSize();
    window.addEventListener('resize', checkSize);
    return () => window.removeEventListener('resize', checkSize);
  }, []);

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);

  // Filter items by search query
  const filteredNavItems = useMemo<typeof NAV_ITEMS>(() => {
    if (!searchQuery) return NAV_ITEMS;
    return NAV_ITEMS.filter(item =>
      item.label.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [searchQuery]);

  // Group items by category
  const groupedItems = useMemo<Record<string, typeof NAV_ITEMS>>(() => {
    const groups: Record<string, typeof NAV_ITEMS> = {
      [ToolCategory.SCHOOL]: [],
      [ToolCategory.TECH]: [],
      [ToolCategory.GENERAL]: []
    };

    filteredNavItems.forEach(item => {
      if (item.id === ToolType.HOME) {
        groups[ToolCategory.GENERAL].unshift(item);
      } else if (groups[item.category]) {
        groups[item.category].push(item);
      }
    });

    return groups;
  }, [filteredNavItems]);

  // --- Drag and Drop Handlers (Pointer Events) ---
  const handleTabPointerDown = (e: React.PointerEvent, tabId: string) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (isMobile) return; // Prefer crisp tap switching on touch screens

    e.preventDefault();
    const target = e.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();

    target.setPointerCapture(e.pointerId);

    setDraggingTabId(tabId);
    setDragState({
      startX: e.clientX,
      currentX: e.clientX,
      initialLeft: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height
    });
  };

  const handleTabPointerMove = (e: React.PointerEvent) => {
    if (!draggingTabId || !dragState) return;
    e.preventDefault();
    setDragState(prev => (prev ? { ...prev, currentX: e.clientX } : null));

    if (tabsContainerRef.current) {
      const draggingIndex = tabs.findIndex(t => t.id === draggingTabId);
      if (draggingIndex === -1) return;

      const containerRect = tabsContainerRef.current.getBoundingClientRect();
      const evalX = Math.max(containerRect.left + 5, Math.min(containerRect.right - 5, e.clientX));

      const nodes = Array.from(tabsContainerRef.current.children) as HTMLElement[];
      let swapTargetIndex = -1;

      for (let i = 0; i < tabs.length; i++) {
        if (i === draggingIndex) continue;
        const node = nodes[i];
        if (!node) continue;
        const rect = node.getBoundingClientRect();
        if (evalX >= rect.left && evalX <= rect.right) {
          swapTargetIndex = i;
          break;
        }
      }

      if (swapTargetIndex !== -1) {
        const newTabs = [...tabs];
        const [movedItem] = newTabs.splice(draggingIndex, 1);
        newTabs.splice(swapTargetIndex, 0, movedItem);
        onReorderTabs(newTabs);
      }
    }
  };

  const handleTabPointerUp = (e: React.PointerEvent) => {
    if (draggingTabId) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      setDraggingTabId(null);
      setDragState(null);
    }
  };

  const renderTab = (tab: TabInfo, isOverlay: boolean = false) => {
    const isActive = activeTabId === tab.id;
    const isHome = tab.tool === ToolType.HOME;
    const itemDef = NAV_ITEMS.find(i => i.id === tab.tool);
    const isDragging = draggingTabId === tab.id;

    // Dynamic sizing modes based on available width per tab
    const isUltraCompact = tabWidth < 46;
    const isCompact = tabWidth >= 46 && tabWidth < 82;
    const isMedium = tabWidth >= 82 && tabWidth < 130;

    let className = `
      group relative flex items-center rounded-t-xl transition-all flex-1 min-w-0 max-w-[200px] shrink h-full select-none overflow-hidden
    `;

    if (isUltraCompact) {
      className += ` px-1 justify-center `;
    } else if (isCompact) {
      className += ` px-1.5 justify-between gap-1 `;
    } else if (isMedium) {
      className += ` px-2 justify-between gap-1.5 `;
    } else {
      className += ` px-2.5 sm:px-3.5 justify-between gap-2 `;
    }

    if (isOverlay) {
      className += ` shadow-xl bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 ring-1 ring-slate-200 dark:ring-slate-700 cursor-grabbing rounded-t-xl z-[9999]`;
    } else {
      if (isDragging) {
        className += ` opacity-0`;
      } else if (isActive) {
        className += ` 
          bg-slate-50 dark:bg-slate-950
          text-slate-900 dark:text-slate-100
          z-10 
          border-t border-x border-slate-200 dark:border-slate-800
          cursor-default
        `;
      } else {
        className += ` 
          bg-slate-200/55 dark:bg-slate-800/60
          text-slate-500 dark:text-slate-400
          hover:bg-slate-200/90 dark:hover:bg-slate-800
          hover:text-slate-800 dark:hover:text-slate-200
          cursor-pointer 
          border-t border-x border-transparent 
        `;
      }
    }

    let clampedLeft = dragState ? dragState.initialLeft + (dragState.currentX - dragState.startX) : 0;
    if (isOverlay && dragState && tabsContainerRef.current) {
      const containerRect = tabsContainerRef.current.getBoundingClientRect();
      const minLeft = containerRect.left;
      const maxLeft = Math.max(minLeft, containerRect.right - dragState.width);
      clampedLeft = Math.max(minLeft, Math.min(maxLeft, clampedLeft));
    }

    const style: React.CSSProperties =
      isOverlay && dragState
        ? {
            position: 'fixed',
            top: `${dragState.top}px`,
            left: `${clampedLeft}px`,
            width: `${dragState.width}px`,
            height: `${dragState.height}px`,
            zIndex: 9999,
            pointerEvents: 'none',
            transition: 'none',
            boxSizing: 'border-box'
          }
        : {};

    return (
      <div
        key={isOverlay ? `overlay-${tab.id}` : tab.id}
        title={tab.label}
        onPointerDown={!isOverlay ? (e) => handleTabPointerDown(e, tab.id) : undefined}
        onPointerMove={!isOverlay ? handleTabPointerMove : undefined}
        onPointerUp={!isOverlay ? handleTabPointerUp : undefined}
        onClick={!isOverlay ? () => onSwitchTab(tab.id) : undefined}
        className={className}
        style={style}
      >
        {(isActive || isOverlay) && (
          <div className="absolute top-0 inset-x-0 h-0.5 bg-indigo-500 dark:bg-indigo-400 rounded-t-full" />
        )}

        <div className={`flex items-center min-w-0 ${isUltraCompact ? 'justify-center' : 'gap-1.5 flex-1 overflow-hidden'}`}>
          <span
            className={`relative z-10 shrink-0 transition-transform ${
              isActive || isOverlay ? itemDef?.color : 'text-slate-400 dark:text-slate-500 group-hover:scale-105'
            }`}
          >
            {itemDef?.icon}
          </span>

          {!isUltraCompact && (
            <span
              className={`relative z-10 overflow-hidden text-ellipsis whitespace-nowrap pointer-events-none tracking-tight font-bold ${
                isCompact ? 'text-[11px]' : isMedium ? 'text-xs' : 'text-xs sm:text-sm'
              }`}
            >
              {tab.label}
            </span>
          )}
        </div>

        {!isHome && !isOverlay && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onCloseTab(tab.id);
            }}
            title={`${tab.label}を閉じる`}
            className={`
              relative z-10 rounded-md hover:bg-slate-300/80 dark:hover:bg-slate-700 transition-colors flex items-center justify-center shrink-0 cursor-pointer
              ${
                isUltraCompact
                  ? isActive
                    ? 'absolute top-1 right-1 w-4 h-4 bg-slate-200/90 dark:bg-slate-700/90 text-slate-500 dark:text-slate-300 hover:text-red-500'
                    : 'hidden group-hover:flex absolute top-1 right-1 w-4 h-4 bg-slate-200/90 dark:bg-slate-700/90 text-slate-500 dark:text-slate-300 hover:text-red-500'
                  : isCompact
                  ? 'w-4 h-4 p-0 text-slate-400 hover:text-red-500'
                  : 'w-5 h-5 p-0.5 text-slate-400 hover:text-red-500'
              }
              ${isActive ? 'opacity-85 hover:opacity-100' : 'opacity-60 hover:opacity-100'}
            `}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width={isCompact || isUltraCompact ? '10' : '12'} height={isCompact || isUltraCompact ? '10' : '12'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        )}
      </div>
    );
  };

  const draggingTabObj = draggingTabId ? tabs.find(t => t.id === draggingTabId) : null;
  const activeTabObj = tabs.find(t => t.id === activeTabId) || tabs[0];
  const activeTabDef = NAV_ITEMS.find(i => i.id === activeTabObj?.tool);

  return (
    <div className="min-h-[100dvh] text-slate-800 dark:text-slate-100 font-sans print:bg-white print:text-black print:block relative overflow-x-hidden bg-slate-50 dark:bg-slate-950 transition-colors duration-200">
      {/* Sidebar / Mobile Slide-over Drawer */}
      <aside
        className={`
          fixed top-0 left-0 z-50 h-[100dvh] transition-all duration-300 ease-in-out print:hidden safe-pt safe-pb safe-pl
          bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-lg md:shadow-none flex flex-col
          ${isMobile ? (isSidebarOpen ? 'translate-x-0 w-72 max-w-[85vw]' : '-translate-x-full w-72 max-w-[85vw]') : (isSidebarOpen ? 'w-64' : 'w-20')}
        `}
      >
        <div className="h-14 sm:h-16 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 relative shrink-0 px-2">
          <div className="flex items-center min-w-0">
            <div className="w-16 shrink-0 flex items-center justify-center h-full">
              <button
                onClick={toggleSidebar}
                className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors flex items-center justify-center cursor-pointer"
                title={isSidebarOpen ? 'メニューを閉じる' : 'メニューを開く'}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" x2="21" y1="6" y2="6"/><line x1="3" x2="21" y1="12" y2="12"/><line x1="3" x2="21" y1="18" y2="18"/></svg>
              </button>
            </div>

            <div
              onClick={() => {
                onSelectTool(ToolType.HOME);
                if (isMobile) setIsSidebarOpen(false);
              }}
              className={`whitespace-nowrap overflow-hidden transition-all duration-300 cursor-pointer ${
                isSidebarOpen ? 'opacity-100 w-auto' : 'opacity-0 w-0'
              }`}
            >
              <div className="flex items-center gap-2 pr-2">
                <BrandIcon size={28} />
                <div className="flex flex-col justify-center leading-none">
                  <span className="font-black text-slate-800 dark:text-slate-100 text-base tracking-tight">UKPR-S</span>
                  <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 tracking-wider uppercase mt-0.5">Benri Tools</span>
                </div>
              </div>
            </div>
          </div>

          {isMobile && isSidebarOpen && (
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              aria-label="メニューを閉じる"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          )}
        </div>

        {/* Search Bar in Sidebar */}
        <div
          className={`p-3 border-b border-slate-100 dark:border-slate-800/80 transition-all duration-300 ${
            isSidebarOpen ? 'opacity-100' : 'opacity-0 h-0 p-0 overflow-hidden'
          }`}
        >
          <div className="relative">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input
              type="text"
              placeholder="ツールを検索..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-100 dark:bg-slate-800 border border-transparent focus:border-indigo-400 dark:focus:border-indigo-500 rounded-xl py-2.5 pl-9 pr-8 text-sm text-slate-800 dark:text-slate-100 outline-none placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                aria-label="検索クリア"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            )}
          </div>
        </div>

        <nav className="flex-1 p-2.5 space-y-4 overflow-y-auto no-scrollbar">
          {(Object.entries(groupedItems) as [string, typeof NAV_ITEMS][]).map(([category, items]) => {
            if (items.length === 0) return null;
            return (
              <div key={category} className="space-y-1">
                <div
                  className={`text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest px-3 mb-1 transition-all duration-300 ${
                    !isSidebarOpen && !isMobile ? 'opacity-0 h-0 overflow-hidden' : 'opacity-100'
                  }`}
                >
                  {category}
                </div>
                {items.map((item) => {
                  const isActive = activeTool === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        onSelectTool(item.id);
                        if (isMobile) setIsSidebarOpen(false);
                      }}
                      title={item.label}
                      className={`
                        w-full min-h-[44px] flex items-center px-3 py-2 rounded-xl transition-all duration-200 group relative cursor-pointer
                        ${
                          isActive
                            ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                        }
                        ${!isSidebarOpen && !isMobile ? 'justify-center gap-0' : 'gap-3'}
                      `}
                    >
                      <span
                        className={`shrink-0 transition-transform duration-200 relative z-10 ${
                          isActive ? 'scale-110' : 'group-hover:scale-105'
                        } ${item.color}`}
                      >
                        {item.icon}
                      </span>
                      <span
                        className={`whitespace-nowrap text-sm truncate transition-all duration-200 relative z-10 ${
                          !isSidebarOpen && !isMobile ? 'w-0 opacity-0 overflow-hidden' : 'w-auto opacity-100'
                        }`}
                      >
                        {item.label}
                      </span>

                      {!isSidebarOpen && !isMobile && (
                        <div className="absolute left-16 bg-slate-800 dark:bg-slate-700 text-white text-xs px-2.5 py-1.5 rounded-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50 whitespace-nowrap shadow-lg">
                          {item.label}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
          {filteredNavItems.length === 0 && searchQuery && (
            <div className="text-center py-10 px-4">
              <p className="text-xs text-slate-400 dark:text-slate-500">見つかりませんでした</p>
            </div>
          )}
        </nav>

        {/* Sidebar Footer: PWA Install CTA */}
        <div className="p-2.5 border-t border-slate-100 dark:border-slate-800 shrink-0 empty:hidden">
          <PWAInstallButton
            variant="sidebar"
            collapsed={!isSidebarOpen && !isMobile}
            onAction={() => {
              if (isMobile) setIsSidebarOpen(false);
            }}
          />
        </div>
      </aside>

      {/* Mobile Backdrop */}
      {isMobile && isSidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-40 print:hidden animate-fade-in"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Main Content Shell */}
      <div
        className={`flex-1 flex flex-col min-h-[100dvh] transition-all duration-300 relative z-10 print:ml-0 print:w-full ${
          !isMobile ? (isSidebarOpen ? 'ml-64' : 'ml-20') : ''
        }`}
      >
        {/* Top Sticky Header: compact app bar on mobile, full auto-scaling tab bar on tablet/desktop */}
        <header className="bg-slate-100/92 dark:bg-slate-900/92 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800 sticky top-0 z-30 print:hidden w-full shrink-0 safe-pt safe-pl safe-pr">
          {/* Mobile Compact Top Bar (<= 48px + safe-area top) */}
          {isMobile ? (
            <div className="h-12 flex items-center justify-between px-2 gap-1.5">
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label="メニューを開く"
                className="min-w-[40px] min-h-[40px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-800 active:bg-slate-200/70 dark:active:bg-slate-700 transition-colors shrink-0 flex items-center justify-center cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" x2="21" y1="6" y2="6"/><line x1="3" x2="21" y1="12" y2="12"/><line x1="3" x2="21" y1="18" y2="18"/></svg>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (tabs.length > 1) {
                    setIsTabMenuOpen(true);
                  } else {
                    onSelectTool(ToolType.HOME);
                  }
                }}
                className="flex-1 min-w-0 min-h-[40px] flex items-center justify-center gap-2 px-2 rounded-xl active:bg-slate-200/60 dark:active:bg-slate-800 transition-colors cursor-pointer"
                aria-label={tabs.length > 1 ? '開いているタブ一覧を表示' : 'ホーム'}
              >
                {activeTool === ToolType.HOME ? (
                  <>
                    <BrandIcon size={22} className="shrink-0" />
                    <span className="font-black text-slate-800 dark:text-slate-100 text-sm tracking-tight truncate">
                      UKPR-S便利ツール
                    </span>
                  </>
                ) : (
                  <>
                    <span className={`shrink-0 ${activeTabDef?.color || 'text-indigo-600'}`}>
                      {activeTabDef?.icon}
                    </span>
                    <span className="font-extrabold text-slate-800 dark:text-slate-100 text-sm tracking-tight truncate">
                      {activeTabObj?.label}
                    </span>
                    {tabs.length > 1 && (
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-slate-400 shrink-0"><path d="m6 9 6 6 6-6"/></svg>
                    )}
                  </>
                )}
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <PWAInstallButton variant="compact" />
                <button
                  type="button"
                  onClick={() => onSelectTool(ToolType.HOME)}
                  aria-label="ホームに戻る"
                  className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                    activeTool === ToolType.HOME
                      ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/80 dark:bg-indigo-950/60'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-white/80 dark:hover:bg-slate-800'
                  }`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                </button>
              </div>
            </div>
          ) : (
            /* Tablet & Desktop Tabbed Header */
            <div className="flex items-end pt-2 px-3 sm:px-4 gap-1.5">
              {/* Auto-scaling Tabs Bar */}
              <div
                ref={tabsContainerRef}
                className="flex-1 flex items-end gap-1 w-full min-w-0 overflow-hidden pb-0 h-11"
              >
                {tabs.map((tab) => renderTab(tab))}
              </div>

              {/* Right Header Controls: Tab Overview Menu + Install + Dark Mode Toggle Switch */}
              <div className="flex items-center gap-1.5 sm:gap-2 mb-1.5 shrink-0 z-20">
                <PWAInstallButton variant="compact" />

                {/* Quick Tab Menu Dropdown */}
                {tabs.length > 1 && (
                  <div className="relative shrink-0" ref={tabMenuRef}>
                    <button
                      onClick={() => setIsTabMenuOpen(!isTabMenuOpen)}
                      title={`開いているタブ一覧 (${tabs.length}個)`}
                      className={`min-h-[36px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                        isTabMenuOpen
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
                      <span className="font-mono text-[11px] font-black tabular-nums">{tabs.length}</span>
                    </button>

                    {isTabMenuOpen && (
                      <div className="absolute right-0 top-full mt-2 w-72 max-w-[88vw] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 p-2 z-[9999] animate-scale-up">
                        <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800 mb-1.5">
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                            <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-indigo-600 dark:text-indigo-400"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
                            開いているタブ ({tabs.length})
                          </span>
                          {tabs.length > 2 && onCloseOtherTabs && (
                            <button
                              onClick={() => {
                                onCloseOtherTabs(activeTabId);
                                setIsTabMenuOpen(false);
                              }}
                              className="text-[11px] text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
                            >
                              他を閉じる
                            </button>
                          )}
                        </div>

                        <div className="max-h-60 overflow-y-auto space-y-0.5 no-scrollbar py-1">
                          {tabs.map((t) => {
                            const def = NAV_ITEMS.find(i => i.id === t.tool);
                            const isCurrent = t.id === activeTabId;
                            return (
                              <div
                                key={t.id}
                                onClick={() => {
                                  onSwitchTab(t.id);
                                  setIsTabMenuOpen(false);
                                }}
                                className={`flex items-center justify-between px-2.5 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                                  isCurrent
                                    ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-bold'
                                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0 flex-1 truncate">
                                  <span className={`shrink-0 ${def?.color || 'text-slate-400'}`}>{def?.icon}</span>
                                  <span className="truncate">{t.label}</span>
                                </div>
                                {t.id !== 'home' && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onCloseTab(t.id);
                                    }}
                                    className="p-1 text-slate-400 hover:text-red-500 rounded transition-colors ml-1 cursor-pointer"
                                    title="タブを閉じる"
                                  >
                                    <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {onCloseAllTabs && (
                          <div className="pt-2 mt-1 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                            <button
                              onClick={() => {
                                onCloseAllTabs();
                                setIsTabMenuOpen(false);
                              }}
                              className="text-xs text-red-500 hover:text-red-600 dark:hover:text-red-400 font-bold px-2.5 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                            >
                              すべて閉じる (ホームに戻る)
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Header Dark Mode Toggle Switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={isDarkMode}
                  aria-label={isDarkMode ? 'ライトモードに切り替え' : 'ダークモードに切り替え'}
                  title={isDarkMode ? 'ライトモードに切り替え' : 'ダークモードに切り替え'}
                  onClick={onToggleDarkMode}
                  className="min-h-[36px] px-2 sm:px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500 transition-all flex items-center gap-1.5 cursor-pointer shrink-0 shadow-2xs"
                >
                  {/* Sun / Moon Icon */}
                  <span className="text-amber-500 dark:text-indigo-400 flex items-center justify-center">
                    {isDarkMode ? (
                      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
                    )}
                  </span>

                  {/* Visual Switch Track */}
                  <span
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                      isDarkMode ? 'bg-indigo-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                        isDarkMode ? 'translate-x-4.5' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              </div>
            </div>
          )}
        </header>

        {!isMobile && draggingTabObj && dragState && createPortal(renderTab(draggingTabObj, true), document.body)}

        <main className="flex-grow bg-slate-50 dark:bg-slate-950 print:bg-white relative min-h-[calc(100dvh-3.5rem)] transition-colors duration-200 safe-pl safe-pr">
          <div className="p-3 sm:p-5 md:p-6 lg:p-8 max-w-7xl mx-auto w-full print:p-0 print:max-w-none min-w-0">
            {children}
          </div>
        </main>

        <footer className="pt-5 pb-[calc(5rem+env(safe-area-inset-bottom,0px))] md:pb-5 px-4 bg-slate-50 dark:bg-slate-950 text-center text-slate-400 dark:text-slate-500 text-xs print:hidden font-sans border-t border-slate-200 dark:border-slate-800/80 transition-colors">
          <p className="text-[11px] text-slate-400/90 dark:text-slate-500">
            © 2026{' '}
            <a
              href="https://ukpr-s.pages.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
            >
              UKPR-S
            </a>{' '}
            &amp; Ys-tecks
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[10px] text-slate-400/60 dark:text-slate-600">
            <span>Created with Google AI Studio, Cloudflare &amp; Google Fonts</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                setLicenseTab('oss');
                setIsLicenseOpen(true);
              }}
              className="text-slate-400/60 dark:text-slate-600 hover:text-slate-500 dark:hover:text-slate-400 transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
            >
              利用規約・OSSライセンス
            </button>
          </div>
        </footer>

        {/* Mobile Bottom Navigation Bar (Thumb-zone ergonomic chrome) */}
        {isMobile && (
          <nav
            aria-label="モバイルナビゲーション"
            className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/92 dark:bg-slate-900/92 backdrop-blur-lg border-t border-slate-200/90 dark:border-slate-800 print:hidden safe-pb safe-pl safe-pr"
          >
            <div className="h-14 flex items-center justify-around px-1">
              <button
                type="button"
                onClick={() => onSelectTool(ToolType.HOME)}
                className={`flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
                  activeTool === ToolType.HOME
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400 active:bg-slate-100 dark:active:bg-slate-800'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={activeTool === ToolType.HOME ? '2.5' : '2'} strokeLinecap="round" strokeLinejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                <span className="text-[10px] font-bold leading-none">ホーム</span>
              </button>

              <button
                type="button"
                onClick={() => setIsSidebarOpen(true)}
                className={`flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
                  isSidebarOpen
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400 active:bg-slate-100 dark:active:bg-slate-800'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>
                <span className="text-[10px] font-bold leading-none">ツール</span>
              </button>

              <button
                type="button"
                onClick={() => setIsTabMenuOpen(true)}
                className={`relative flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
                  isTabMenuOpen
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400 active:bg-slate-100 dark:active:bg-slate-800'
                }`}
              >
                <div className="relative">
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
                  {tabs.length > 1 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-indigo-600 text-white text-[9px] font-black font-mono tabular-nums flex items-center justify-center leading-none">
                      {tabs.length}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-bold leading-none">タブ</span>
              </button>

              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label={isDarkMode ? 'ライトモードに切り替え' : 'ダークモードに切り替え'}
                className="flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-slate-500 dark:text-slate-400 active:bg-slate-100 dark:active:bg-slate-800 transition-colors cursor-pointer"
              >
                {isDarkMode ? (
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-indigo-400"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-amber-500"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
                )}
                <span className="text-[10px] font-bold leading-none">{isDarkMode ? 'ダーク' : 'ライト'}</span>
              </button>
            </div>
          </nav>
        )}

        {/* Mobile Open Tabs Bottom Sheet */}
        {isMobile && isTabMenuOpen && createPortal(
          <div
            className="fixed inset-0 z-[99990] flex items-end bg-slate-950/60 backdrop-blur-sm animate-fade-in"
            onClick={() => setIsTabMenuOpen(false)}
          >
            <div
              className="w-full bg-white dark:bg-slate-900 rounded-t-3xl border-t border-slate-200 dark:border-slate-800 shadow-2xl max-h-[78dvh] flex flex-col animate-slide-up-sheet safe-pb"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="開いているタブ一覧"
            >
              <div className="flex justify-center pt-2.5 pb-1 shrink-0">
                <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>

              <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                <span className="text-sm font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" className="text-indigo-600 dark:text-indigo-400"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
                  開いているタブ
                  <span className="text-xs font-mono text-slate-400 tabular-nums">({tabs.length})</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsTabMenuOpen(false)}
                  className="min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                  aria-label="閉じる"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
              </div>

              <div className="p-3 overflow-y-auto flex-1 space-y-1.5">
                {tabs.map((t) => {
                  const def = NAV_ITEMS.find(i => i.id === t.tool);
                  const isCurrent = t.id === activeTabId;
                  return (
                    <div
                      key={t.id}
                      onClick={() => {
                        onSwitchTab(t.id);
                        setIsTabMenuOpen(false);
                      }}
                      className={`min-h-[50px] flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl cursor-pointer transition-colors border ${
                        isCurrent
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800/80 text-indigo-700 dark:text-indigo-300 font-bold'
                          : 'bg-slate-50/70 dark:bg-slate-800/50 border-transparent text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className={`shrink-0 ${def?.color || 'text-slate-400'}`}>{def?.icon}</span>
                        <span className="text-sm truncate">{t.label}</span>
                      </div>
                      {t.id !== 'home' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCloseTab(t.id);
                          }}
                          className="min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                          aria-label={`${t.label}を閉じる`}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {(tabs.length > 1 && (onCloseAllTabs || onCloseOtherTabs)) && (
                <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 shrink-0">
                  {tabs.length > 2 && onCloseOtherTabs && (
                    <button
                      type="button"
                      onClick={() => {
                        onCloseOtherTabs(activeTabId);
                        setIsTabMenuOpen(false);
                      }}
                      className="flex-1 min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      他を閉じる
                    </button>
                  )}
                  {onCloseAllTabs && (
                    <button
                      type="button"
                      onClick={() => {
                        onCloseAllTabs();
                        setIsTabMenuOpen(false);
                      }}
                      className="flex-1 min-h-[44px] rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-xs font-bold cursor-pointer"
                    >
                      すべて閉じる
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

        {/* Global Offline Indicator Toast */}
        <OfflineIndicator />

        {isLicenseOpen && (
          <div
            className="fixed inset-0 z-[99999] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in"
            onClick={() => setIsLicenseOpen(false)}
          >
            <div
              className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 max-w-2xl w-full overflow-hidden animate-slide-up-sheet sm:animate-scale-up flex flex-col max-h-[85dvh] safe-pb"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
                <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>
              <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40 shrink-0">
                <h3 className="font-extrabold text-slate-800 dark:text-slate-100 text-sm sm:text-base flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-indigo-600 dark:text-indigo-400"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                  ライセンス情報・利用規約
                </h3>
                <button
                  onClick={() => setIsLicenseOpen(false)}
                  className="min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer flex items-center justify-center"
                  aria-label="閉じる"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
              </div>

              {/* Tab Selector */}
              <div className="flex border-b border-slate-100 dark:border-slate-800 px-5 sm:px-6 pt-2 bg-slate-50/30 dark:bg-slate-900 shrink-0 overflow-x-auto no-scrollbar">
                <button
                  onClick={() => setLicenseTab('app')}
                  className={`min-h-[40px] pb-2.5 px-3 text-xs font-bold whitespace-nowrap transition-all border-b-2 cursor-pointer ${
                    licenseTab === 'app'
                      ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                      : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                  }`}
                >
                  利用規約・利用許諾
                </button>
                <button
                  onClick={() => setLicenseTab('oss')}
                  className={`min-h-[40px] pb-2.5 px-3 text-xs font-bold whitespace-nowrap transition-all border-b-2 cursor-pointer ${
                    licenseTab === 'oss'
                      ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                      : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                  }`}
                >
                  サードパーティOSSライセンス
                </button>
              </div>

              <div className="p-6 overflow-y-auto flex-1 text-slate-600 dark:text-slate-300 text-left text-sm leading-relaxed space-y-5 font-sans">
                {licenseTab === 'app' ? (
                  <>
                    <div>
                      <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-sm mb-1.5">
                        1. 利用許諾
                      </h4>
                      <p className="text-slate-500 dark:text-slate-400">
                        本ツールは、個人利用・商用利用を問わず、どなたでも無料で自由にご利用いただけます。
                      </p>
                    </div>

                    <div>
                      <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-sm mb-1.5">
                        2. 生成物の扱い
                      </h4>
                      <p className="text-slate-500 dark:text-slate-400">
                        本ツールを使用して生成された成果物の権利は利用者に帰属します。成果物にクレジットやライセンス表記を記載するかどうかは任意（自由）です。
                      </p>
                    </div>

                    <div>
                      <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-sm mb-1.5">
                        3. 再配布の制限
                      </h4>
                      <ul className="space-y-1 list-disc list-inside text-slate-500 dark:text-slate-400">
                        <li>
                          本ツール自体（改変されたものを含む）を再配布する場合は、事前に開発者（
                          <a href="https://ukpr-s.pages.dev" target="_blank" rel="noopener noreferrer" className="text-slate-500 dark:text-slate-300 hover:text-indigo-600 font-semibold underline">
                            UKPR-S
                          </a>{' '}
                          &amp; Ys-tecks）の許可が必要です。
                        </li>
                        <li>本ツール自体の商用目的での再配布は、いかなる場合も禁止します。</li>
                      </ul>
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-xs font-mono font-bold text-slate-400">
                      <span>
                        著作権表示：© 2026{' '}
                        <a href="https://ukpr-s.pages.dev" target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-indigo-600 underline">
                          UKPR-S
                        </a>{' '}
                        &amp; Ys-tecks
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="space-y-4 text-xs">
                    <p className="text-slate-500 dark:text-slate-400 leading-relaxed bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                      本ウェブアプリケーションは、以下のオープンソースソフトウェア（OSS）およびフォントを使用しています。各ソフトウェアの著作権および使用許諾条件を以下に明記します。
                    </p>

                    <div className="space-y-2.5">
                      {[
                        {
                          name: 'React / React DOM',
                          license: 'MIT',
                          copyright: 'Copyright (c) Meta Platforms, Inc. and affiliates.',
                        },
                        {
                          name: 'Framer Motion',
                          license: 'MIT',
                          copyright: 'Copyright (c) 2018 Framer B.V.',
                        },
                        {
                          name: 'Tailwind CSS',
                          license: 'MIT',
                          copyright: 'Copyright (c) Tailwind Labs, Inc.',
                        },
                        {
                          name: 'Lucide React',
                          license: 'ISC',
                          copyright: 'Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2026 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2026.',
                        },
                        {
                          name: 'canvas-confetti',
                          license: 'ISC',
                          copyright: 'Copyright (c) 2020, Kiril Vatev',
                        },
                        {
                          name: 'jsPDF',
                          license: 'MIT',
                          copyright: 'Copyright (c) 2010-2025 James Hall, (c) 2015-2025 yWorks GmbH',
                        },
                        {
                          name: 'smplr',
                          license: 'MIT',
                          copyright: 'Copyright (c) 2022-present danigb (Dani Guerrero).',
                        },
                        {
                          name: 'SplendidGrandPiano Samples (Steinway Model D)',
                          license: 'Public Domain',
                          copyright: 'Public domain Akai Steinway grand piano samples mapped by sfzinstruments contributors.',
                        },
                        {
                          name: 'fflate',
                          license: 'MIT',
                          copyright: 'Copyright (c) 2023 Arjun Barrett',
                        },
                        {
                          name: 'pdf-lib',
                          license: 'MIT',
                          copyright: 'Copyright (c) 2019 Andrew Dillon',
                        },
                        {
                          name: '@pdfsmaller/pdf-encrypt-lite',
                          license: 'MIT',
                          copyright: 'Copyright (c) 2025 PDFSmaller.com',
                        },
                        {
                          name: 'sql.js',
                          license: 'MIT',
                          copyright: 'Copyright (c) 2012-2024 Alon Zakai and sql.js contributors',
                        },
                        {
                          name: 'pdfjs-dist (PDF.js)',
                          license: 'Apache-2.0',
                          copyright: 'Copyright Mozilla Foundation and PDF.js contributors. Licensed under the Apache License, Version 2.0.',
                        },
                        {
                          name: 'Tesseract.js',
                          license: 'Apache-2.0',
                          copyright: 'Copyright Tesseract.js contributors. Licensed under the Apache License, Version 2.0.',
                        },
                        {
                          name: 'VexFlow',
                          license: 'MIT',
                          copyright: 'Copyright (c) Mohit Muthanna Cheppudira and VexFlow contributors.',
                        },
                        {
                          name: 'vite-plugin-pwa',
                          license: 'MIT',
                          copyright: 'Copyright (c) 2020-present Anthony Fu and contributors.',
                        },
                        {
                          name: 'Google Fonts (Zen Maru Gothic / Kiwi Maru / Yomogi)',
                          license: 'SIL OFL 1.1',
                          copyright: 'Licensed under the SIL Open Font License, Version 1.1.',
                        },
                      ].map((item) => (
                        <div
                          key={item.name}
                          className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700"
                        >
                          <div className="flex items-center justify-between gap-2 font-bold text-slate-800 dark:text-slate-100 mb-1">
                            <span>{item.name}</span>
                            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                              {item.license}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.copyright}</p>
                        </div>
                      ))}
                    </div>

                    <details className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                      <summary className="cursor-pointer font-bold text-slate-700 dark:text-slate-200 select-none">
                        MIT / ISC / Apache-2.0 / OFL-1.1 ライセンス全文条項を表示
                      </summary>
                      <div className="mt-3 space-y-3 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed font-mono whitespace-pre-wrap">
{`[MIT License]
Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

[ISC License]
Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

[Apache License, Version 2.0]
Licensed under the Apache License, Version 2.0 (the "License"); you may not use these files except in compliance with the License. You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0. Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for the specific language governing permissions and limitations under the License.

[SIL Open Font License, Version 1.1]
Permission is hereby granted, free of charge, to any person obtaining a copy of the Font Software, to use, study, copy, merge, embed, modify, redistribute, and sell modified and unmodified copies of the Font Software, subject to the conditions of the SIL Open Font License 1.1 (https://openfontlicense.org/). THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.`}
                      </div>
                    </details>
                  </div>
                )}
              </div>

              <div className="px-5 sm:px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex justify-end shrink-0">
                <button
                  onClick={() => setIsLicenseOpen(false)}
                  className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 text-sm sm:text-xs font-extrabold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl transition-all shadow-md shadow-indigo-600/10 cursor-pointer"
                >
                  閉じる
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Layout;
