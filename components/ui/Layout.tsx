import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ToolType, ToolCategory } from '../../types';
import PWAInstallButton from './PWAInstallButton';
import OfflineIndicator from './OfflineIndicator';
import { BrandIcon, NAV_ITEMS } from './layout/navItems';
import MobileTabsSheet from './layout/MobileTabsSheet';
import LicenseModal from './layout/LicenseModal';
import LayoutSidebar from './layout/LayoutSidebar';
import MobileBottomNav from './layout/MobileBottomNav';

export { NAV_ITEMS };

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

  const [containerWidth, setContainerWidth] = useState<number>(0);
  const [isTabMenuOpen, setIsTabMenuOpen] = useState(false);
  const tabMenuRef = useRef<HTMLDivElement>(null);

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

  const tabWidth = useMemo(() => {
    if (!containerWidth || tabs.length === 0) return 180;
    const totalGap = Math.max(0, (tabs.length - 1) * 4);
    return Math.max(28, (containerWidth - totalGap) / tabs.length);
  }, [containerWidth, tabs.length]);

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

  const filteredNavItems = useMemo<typeof NAV_ITEMS>(() => {
    if (!searchQuery) return NAV_ITEMS;
    return NAV_ITEMS.filter((item) =>
      item.label.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [searchQuery]);

  const groupedItems = useMemo<Record<string, typeof NAV_ITEMS>>(() => {
    const groups: Record<string, typeof NAV_ITEMS> = {
      [ToolCategory.SCHOOL]: [],
      [ToolCategory.TECH]: [],
      [ToolCategory.GENERAL]: [],
    };

    filteredNavItems.forEach((item) => {
      if (item.id === ToolType.HOME) {
        groups[ToolCategory.GENERAL].unshift(item);
      } else if (groups[item.category]) {
        groups[item.category].push(item);
      }
    });

    return groups;
  }, [filteredNavItems]);

  const handleTabPointerDown = (e: React.PointerEvent, tabId: string) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (isMobile) return;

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
      height: rect.height,
    });
  };

  const handleTabPointerMove = (e: React.PointerEvent) => {
    if (!draggingTabId || !dragState) return;
    e.preventDefault();
    setDragState((prev) => (prev ? { ...prev, currentX: e.clientX } : null));

    if (tabsContainerRef.current) {
      const draggingIndex = tabs.findIndex((t) => t.id === draggingTabId);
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
    const itemDef = NAV_ITEMS.find((i) => i.id === tab.tool);
    const isDragging = draggingTabId === tab.id;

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
    } else if (isDragging) {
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
            boxSizing: 'border-box',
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

  const draggingTabObj = draggingTabId ? tabs.find((t) => t.id === draggingTabId) : null;
  const activeTabObj = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activeTabDef = NAV_ITEMS.find((i) => i.id === activeTabObj?.tool);

  return (
    <div className="min-h-[100dvh] text-slate-800 dark:text-slate-100 font-sans print:bg-white print:text-black print:block relative overflow-x-hidden bg-slate-50 dark:bg-slate-950 transition-colors duration-200">
      {/* Sidebar / Mobile Slide-over Drawer */}
      <LayoutSidebar
        activeTool={activeTool}
        isSidebarOpen={isSidebarOpen}
        isMobile={isMobile}
        searchQuery={searchQuery}
        groupedItems={groupedItems}
        filteredCount={filteredNavItems.length}
        onToggleSidebar={toggleSidebar}
        onCloseSidebar={() => setIsSidebarOpen(false)}
        onSelectTool={onSelectTool}
        onSearchQueryChange={setSearchQuery}
      />

      <div
        className={`flex-1 flex flex-col min-h-[100dvh] transition-all duration-300 relative z-10 print:ml-0 print:w-full ${
          !isMobile ? (isSidebarOpen ? 'ml-64' : 'ml-20') : ''
        }`}
      >
        <header className="bg-slate-100/92 dark:bg-slate-900/92 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800 sticky top-0 z-30 print:hidden w-full shrink-0 safe-pt safe-pl safe-pr">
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
            <div className="flex items-end pt-2 px-3 sm:px-4 gap-1.5">
              <div
                ref={tabsContainerRef}
                className="flex-1 flex items-end gap-1 w-full min-w-0 overflow-hidden pb-0 h-11"
              >
                {tabs.map((tab) => renderTab(tab))}
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 mb-1.5 shrink-0 z-20">
                <PWAInstallButton variant="compact" />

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
                            const def = NAV_ITEMS.find((i) => i.id === t.tool);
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

                <button
                  type="button"
                  role="switch"
                  aria-checked={isDarkMode}
                  aria-label={isDarkMode ? 'ライトモードに切り替え' : 'ダークモードに切り替え'}
                  title={isDarkMode ? 'ライトモードに切り替え' : 'ダークモードに切り替え'}
                  onClick={onToggleDarkMode}
                  className="min-h-[36px] px-2 sm:px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500 transition-all flex items-center gap-1.5 cursor-pointer shrink-0 shadow-2xs"
                >
                  <span className="text-amber-500 dark:text-indigo-400 flex items-center justify-center">
                    {isDarkMode ? (
                      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
                    )}
                  </span>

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

        {isMobile && (
          <MobileBottomNav
            activeTool={activeTool}
            isSidebarOpen={isSidebarOpen}
            isTabMenuOpen={isTabMenuOpen}
            tabCount={tabs.length}
            isDarkMode={isDarkMode}
            onSelectHome={() => onSelectTool(ToolType.HOME)}
            onOpenSidebar={() => setIsSidebarOpen(true)}
            onOpenTabMenu={() => setIsTabMenuOpen(true)}
            onToggleDarkMode={onToggleDarkMode}
          />
        )}

        {isMobile && isTabMenuOpen && (
          <MobileTabsSheet
            tabs={tabs}
            activeTabId={activeTabId}
            onClose={() => setIsTabMenuOpen(false)}
            onSwitchTab={onSwitchTab}
            onCloseTab={onCloseTab}
            onCloseOtherTabs={onCloseOtherTabs}
            onCloseAllTabs={onCloseAllTabs}
          />
        )}

        <OfflineIndicator />

        {isLicenseOpen && (
          <LicenseModal
            licenseTab={licenseTab}
            onChangeTab={setLicenseTab}
            onClose={() => setIsLicenseOpen(false)}
          />
        )}
      </div>
    </div>
  );
};

export default Layout;
