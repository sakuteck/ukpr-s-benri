import React from 'react';
import { createPortal } from 'react-dom';
import { NAV_ITEMS } from './navItems';
import type { TabInfo } from '../Layout';

interface MobileTabsSheetProps {
  tabs: TabInfo[];
  activeTabId: string;
  onClose: () => void;
  onSwitchTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onCloseOtherTabs?: (tabId: string) => void;
  onCloseAllTabs?: () => void;
}

const MobileTabsSheet: React.FC<MobileTabsSheetProps> = ({
  tabs,
  activeTabId,
  onClose,
  onSwitchTab,
  onCloseTab,
  onCloseOtherTabs,
  onCloseAllTabs,
}) => {
  return createPortal(
    <div
      className="fixed inset-0 z-[99990] flex items-end bg-slate-950/60 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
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
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            aria-label="閉じる"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        <div className="p-3 overflow-y-auto flex-1 space-y-1.5">
          {tabs.map((t) => {
            const def = NAV_ITEMS.find((i) => i.id === t.tool);
            const isCurrent = t.id === activeTabId;
            return (
              <div
                key={t.id}
                onClick={() => {
                  onSwitchTab(t.id);
                  onClose();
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

        {tabs.length > 1 && (onCloseAllTabs || onCloseOtherTabs) && (
          <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 shrink-0">
            {tabs.length > 2 && onCloseOtherTabs && (
              <button
                type="button"
                onClick={() => {
                  onCloseOtherTabs(activeTabId);
                  onClose();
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
                  onClose();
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
  );
};

export default MobileTabsSheet;
