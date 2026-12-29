import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 -translate-x-1/2 bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:bottom-5 z-50 px-4 py-2.5 rounded-2xl bg-slate-900/95 dark:bg-slate-800/95 text-white border border-slate-700/80 shadow-xl backdrop-blur-md flex items-center gap-2.5 text-xs sm:text-sm font-bold whitespace-nowrap max-w-[92vw] animate-fade-in print:hidden"
    >
      <WifiOff size={16} className="text-amber-400 shrink-0" />
      <span className="truncate">オフラインモード — キャッシュを使用中</span>
    </div>
  );
};

export default OfflineIndicator;
