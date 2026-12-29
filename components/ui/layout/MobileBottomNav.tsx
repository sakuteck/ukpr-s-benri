import React from 'react';
import { ToolType } from '../../../types';

interface MobileBottomNavProps {
  activeTool: ToolType;
  isSidebarOpen: boolean;
  isTabMenuOpen: boolean;
  tabCount: number;
  isDarkMode: boolean;
  onSelectHome: () => void;
  onOpenSidebar: () => void;
  onOpenTabMenu: () => void;
  onToggleDarkMode: () => void;
}

const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTool,
  isSidebarOpen,
  isTabMenuOpen,
  tabCount,
  isDarkMode,
  onSelectHome,
  onOpenSidebar,
  onOpenTabMenu,
  onToggleDarkMode,
}) => {
  return (
    <nav
      aria-label="モバイルナビゲーション"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/92 dark:bg-slate-900/92 backdrop-blur-lg border-t border-slate-200/90 dark:border-slate-800 print:hidden safe-pb safe-pl safe-pr"
    >
      <div className="h-14 flex items-center justify-around px-1">
        <button
          type="button"
          onClick={onSelectHome}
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
          onClick={onOpenSidebar}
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
          onClick={onOpenTabMenu}
          className={`relative flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
            isTabMenuOpen
              ? 'text-indigo-600 dark:text-indigo-400'
              : 'text-slate-500 dark:text-slate-400 active:bg-slate-100 dark:active:bg-slate-800'
          }`}
        >
          <div className="relative">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
            {tabCount > 1 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-indigo-600 text-white text-[9px] font-black font-mono tabular-nums flex items-center justify-center leading-none">
                {tabCount}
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
  );
};

export default MobileBottomNav;
