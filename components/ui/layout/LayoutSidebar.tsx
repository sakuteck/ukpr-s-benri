import React from 'react';
import { ToolType } from '../../../types';
import { getToolPath } from '../../../utils/toolRoutes';
import PWAInstallButton from '../PWAInstallButton';
import { BrandIcon, NAV_ITEMS } from './navItems';

interface LayoutSidebarProps {
  activeTool: ToolType;
  isSidebarOpen: boolean;
  isMobile: boolean;
  searchQuery: string;
  groupedItems: Record<string, typeof NAV_ITEMS>;
  filteredCount: number;
  onToggleSidebar: () => void;
  onCloseSidebar: () => void;
  onSelectTool: (tool: ToolType) => void;
  onSearchQueryChange: (q: string) => void;
}

const LayoutSidebar: React.FC<LayoutSidebarProps> = ({
  activeTool,
  isSidebarOpen,
  isMobile,
  searchQuery,
  groupedItems,
  filteredCount,
  onToggleSidebar,
  onCloseSidebar,
  onSelectTool,
  onSearchQueryChange,
}) => {
  return (
    <>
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
                onClick={onToggleSidebar}
                className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors flex items-center justify-center cursor-pointer"
                title={isSidebarOpen ? 'メニューを閉じる' : 'メニューを開く'}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" x2="21" y1="6" y2="6"/><line x1="3" x2="21" y1="12" y2="12"/><line x1="3" x2="21" y1="18" y2="18"/></svg>
              </button>
            </div>

            <a
              href={getToolPath(ToolType.HOME)}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  onSelectTool(ToolType.HOME);
                  if (isMobile) onCloseSidebar();
                }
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
            </a>
          </div>

          {isMobile && isSidebarOpen && (
            <button
              onClick={onCloseSidebar}
              className="min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              aria-label="メニューを閉じる"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          )}
        </div>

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
              onChange={(e) => onSearchQueryChange(e.target.value)}
              className="w-full bg-slate-100 dark:bg-slate-800 border border-transparent focus:border-indigo-400 dark:focus:border-indigo-500 rounded-xl py-2.5 pl-9 pr-8 text-sm text-slate-800 dark:text-slate-100 outline-none placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                onClick={() => onSearchQueryChange('')}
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
                    <a
                      key={item.id}
                      href={getToolPath(item.id)}
                      onClick={(e) => {
                        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                          e.preventDefault();
                          onSelectTool(item.id);
                          if (isMobile) onCloseSidebar();
                        }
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
                    </a>
                  );
                })}
              </div>
            );
          })}
          {filteredCount === 0 && searchQuery && (
            <div className="text-center py-10 px-4">
              <p className="text-xs text-slate-400 dark:text-slate-500">見つかりませんでした</p>
            </div>
          )}
        </nav>

        <div className="p-2.5 border-t border-slate-100 dark:border-slate-800 shrink-0 empty:hidden">
          <PWAInstallButton
            variant="sidebar"
            collapsed={!isSidebarOpen && !isMobile}
            onAction={() => {
              if (isMobile) onCloseSidebar();
            }}
          />
        </div>
      </aside>

      {isMobile && isSidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-40 print:hidden animate-fade-in"
          onClick={onCloseSidebar}
        />
      )}
    </>
  );
};

export default LayoutSidebar;
