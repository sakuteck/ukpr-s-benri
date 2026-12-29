import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, PlusSquare, X, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'compact' | 'drawer-full';
  collapsed?: boolean;
  onAction?: () => void;
}

const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'sidebar',
  collapsed = false,
  onAction,
}) => {
  const { isInstalled, canPromptNative, showIOSGuideOption, isIOSSafari, promptInstall } = usePWAInstall();
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  if (isInstalled || (!canPromptNative && !showIOSGuideOption)) {
    return null;
  }

  const handleClick = async () => {
    if (canPromptNative) {
      await promptInstall();
      onAction?.();
    } else if (showIOSGuideOption) {
      setIsGuideOpen(true);
    }
  };

  const modal = isGuideOpen
    ? createPortal(
        <div
          className="fixed inset-0 z-[100000] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in"
          onClick={() => setIsGuideOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 w-full sm:max-w-md overflow-hidden animate-slide-up-sheet sm:animate-scale-up safe-pb"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-ios-guide-title"
          >
            {/* Mobile Drag Handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1">
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            <div className="px-5 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Smartphone size={18} />
                </div>
                <h3 id="pwa-ios-guide-title" className="font-extrabold text-slate-800 dark:text-slate-100 text-base">
                  ホーム画面に追加
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsGuideOpen(false)}
                className="min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-colors"
                aria-label="閉じる"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm text-slate-600 dark:text-slate-300">
              <p className="text-xs sm:text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                アプリとして追加すると、フルスクリーン表示やオフライン起動が使えて快適です。
              </p>

              {!isIOSSafari && (
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                  iPhone / iPad では <strong>Safari</strong> で開くとホーム画面に追加できます。
                </div>
              )}

              <ol className="space-y-3">
                <li className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    1
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                      画面下の共有ボタン
                      <Share size={15} className="text-indigo-600 dark:text-indigo-400 inline" />
                      をタップ
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      四角から上向きの矢印が出ているアイコンです。
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    2
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                      「ホーム画面に追加」
                      <PlusSquare size={15} className="text-indigo-600 dark:text-indigo-400 inline" />
                      を選択
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      メニューを下にスクロールすると見つかります。
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    3
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-800 dark:text-slate-100">右上の「追加」をタップ</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      ホーム画面に「UKPR便利」のアイコンが作成されます。
                    </p>
                  </div>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setIsGuideOpen(false)}
                className="w-full min-h-[46px] rounded-2xl bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-bold text-sm transition-colors cursor-pointer shadow-sm"
              >
                わかりました
              </button>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  if (variant === 'compact') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          title="アプリをインストール"
          aria-label="アプリをインストール"
          className="min-h-[38px] min-w-[38px] sm:px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
        >
          <Download size={15} />
          <span className="hidden lg:inline whitespace-nowrap">アプリ追加</span>
        </button>
        {modal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="ホーム画面に追加 / インストール"
        className={`w-full min-h-[44px] flex items-center rounded-xl bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-bold text-sm transition-all cursor-pointer shadow-sm ${
          collapsed ? 'justify-center px-2' : 'justify-center gap-2 px-3'
        }`}
      >
        <Download size={17} className="shrink-0" />
        {!collapsed && <span className="truncate">アプリをインストール</span>}
      </button>
      {modal}
    </>
  );
};

export default PWAInstallButton;
