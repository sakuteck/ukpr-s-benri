import React from 'react';
import {
  Trash2,
  RotateCw,
  Download,
  Type,
  Highlighter,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Layers,
  Search,
  Copy,
  Check,
  Sparkles,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { Annotation, EditorMode, OcrLang, OcrScope, PageInfo } from './pdfTypes';

interface PdfSidebarPanelProps {
  mode: EditorMode;
  pdfFile: File;
  numPages: number;
  currentPage: number;
  pages: PageInfo[];
  annotations: Annotation[];
  isProcessing: boolean;
  // Page actions
  onRotatePage: (index: number) => void;
  onDeletePage: (index: number) => void;
  onDeleteAnnotation: (id: string) => void;
  // OCR state
  ocrResult: string;
  onChangeOcrResult: (val: string) => void;
  copied: boolean;
  ocrLang: OcrLang;
  onChangeOcrLang: (lang: OcrLang) => void;
  ocrEnhance: boolean;
  onChangeOcrEnhance: (val: boolean) => void;
  ocrScope: OcrScope;
  onChangeOcrScope: (scope: OcrScope) => void;
  showOcrSettings: boolean;
  onToggleOcrSettings: () => void;
  onExtractDirectText: (onlyCurrentPage: boolean) => void;
  onRunOcr: () => void;
  onCopyText: () => void;
  onDownloadText: () => void;
  // Security state
  password: string;
  onChangePassword: (val: string) => void;
  passwordConfirm: string;
  onChangePasswordConfirm: (val: string) => void;
  showPassword: boolean;
  onToggleShowPassword: () => void;
  onExportPdf: () => void;
}

const PdfSidebarPanel: React.FC<PdfSidebarPanelProps> = ({
  mode,
  pdfFile,
  numPages,
  currentPage,
  pages,
  annotations,
  isProcessing,
  onRotatePage,
  onDeletePage,
  onDeleteAnnotation,
  ocrResult,
  onChangeOcrResult,
  copied,
  ocrLang,
  onChangeOcrLang,
  ocrEnhance,
  onChangeOcrEnhance,
  ocrScope,
  onChangeOcrScope,
  showOcrSettings,
  onToggleOcrSettings,
  onExtractDirectText,
  onRunOcr,
  onCopyText,
  onDownloadText,
  password,
  onChangePassword,
  passwordConfirm,
  onChangePasswordConfirm,
  showPassword,
  onToggleShowPassword,
  onExportPdf,
}) => {
  return (
    <div className="w-full lg:w-80 max-h-64 lg:max-h-none border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-y-auto p-4 sm:p-5 shrink-0 flex flex-col justify-between">
      {mode === 'pages' ? (
        <div className="space-y-4">
          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">ページ整理</h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-3 sm:gap-4">
            {pages.map((page, i) => (
              <div
                key={i}
                className="group relative bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500 transition-all"
              >
                <img src={page.thumbnail} alt={`Page ${i + 1}`} className="w-full h-auto rounded-lg shadow-sm mb-2" />
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                    {i + 1} ページ
                  </span>
                  <div className="flex gap-1.5 opacity-95 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => onRotatePage(i)}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center bg-white dark:bg-slate-900 rounded-lg shadow-sm text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer"
                      title="右に90度回転"
                      aria-label={`${i + 1}ページ目を右に90度回転`}
                    >
                      <RotateCw size={15} />
                    </button>
                    <button
                      onClick={() => onDeletePage(i)}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center bg-white dark:bg-slate-900 rounded-lg shadow-sm text-slate-500 dark:text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer"
                      title="このページを削除"
                      aria-label={`${i + 1}ページ目を削除`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : mode === 'ocr' ? (
        <div className="space-y-4">
          <div>
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">テキスト抽出・高精度OCR</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              PDF内の文字を直接解析または高精度OCRで抽出します。
            </p>
          </div>

          <div className="space-y-2">
            <button
              onClick={() => onExtractDirectText(true)}
              disabled={isProcessing}
              className="w-full py-2.5 px-3 bg-indigo-600 text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-indigo-700 transition-all shadow-md shadow-indigo-100 dark:shadow-none disabled:bg-slate-300 dark:disabled:bg-slate-700 text-xs cursor-pointer"
            >
              <Sparkles size={16} />
              現在のページを直接抽出（最速・高精度）
            </button>
            <button
              onClick={() => onExtractDirectText(false)}
              disabled={isProcessing}
              className="w-full py-2.5 px-3 bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-all disabled:opacity-50 text-xs cursor-pointer"
            >
              <Layers size={16} />
              全ページを一括直接抽出（全{numPages}頁）
            </button>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-2xl border border-slate-200/80 dark:border-slate-700 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Search size={14} className="text-indigo-600 dark:text-indigo-400" />
                画像OCR（スキャン文書用）
              </span>
              <button
                onClick={onToggleOcrSettings}
                className="text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 flex items-center gap-1 cursor-pointer"
              >
                <SlidersHorizontal size={12} />
                {showOcrSettings ? '設定を閉じる' : '詳細設定'}
              </button>
            </div>

            {showOcrSettings && (
              <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-700 text-xs animate-fade-in">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">認識言語</label>
                  <select
                    value={ocrLang}
                    onChange={(e) => onChangeOcrLang(e.target.value as OcrLang)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg p-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="jpn+eng">日本語 ＋ 英語（横書き・標準）</option>
                    <option value="jpn_vert">日本語（縦書き文書）</option>
                    <option value="eng">英語・数字のみ</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">解析対象</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onChangeOcrScope('current')}
                      className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all ${
                        ocrScope === 'current'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      現在の頁 ({currentPage}P)
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeOcrScope('all')}
                      className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all ${
                        ocrScope === 'all'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      全ページ ({numPages}頁)
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={ocrEnhance}
                    onChange={(e) => onChangeOcrEnhance(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>300DPI高精細化＆二値化補正 (推奨)</span>
                </label>
              </div>
            )}

            <button
              onClick={onRunOcr}
              disabled={isProcessing}
              className="w-full py-2 px-3 bg-slate-800 dark:bg-slate-700 text-white hover:bg-slate-900 dark:hover:bg-slate-600 rounded-xl font-bold flex items-center justify-center gap-2 transition-all disabled:opacity-50 text-xs shadow-sm cursor-pointer"
            >
              <Search size={14} />
              高精度画像OCRを実行
            </button>
          </div>

          {ocrResult ? (
            <div className="space-y-2 animate-fade-in">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                  抽出結果 ({ocrResult.length.toLocaleString()}文字)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={onCopyText}
                    className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-600 dark:text-slate-300 hover:text-indigo-600 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                    title="クリップボードにコピー"
                  >
                    {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                    {copied ? 'コピー完了' : 'コピー'}
                  </button>
                  <button
                    onClick={onDownloadText}
                    className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-600 dark:text-slate-300 hover:text-indigo-600 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                    title="テキストファイルとして保存"
                  >
                    <Download size={14} />
                    .txt保存
                  </button>
                </div>
              </div>
              <textarea
                value={ocrResult}
                onChange={(e) => onChangeOcrResult(e.target.value)}
                placeholder="抽出されたテキストがここに表示されます"
                className="w-full h-44 lg:h-56 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl p-3 text-xs leading-relaxed outline-none focus:ring-2 focus:ring-indigo-200 resize-none font-sans"
              />
              <button
                onClick={() => onChangeOcrResult('')}
                className="text-xs text-slate-400 hover:text-red-500 font-medium underline cursor-pointer"
              >
                クリア
              </button>
            </div>
          ) : (
            <div className="p-3.5 bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100/80 dark:border-indigo-900/50 rounded-2xl text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed space-y-1.5">
              <div className="font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                <Sparkles size={13} />
                文字抽出の精度について
              </div>
              <p className="text-slate-500 dark:text-slate-400">
                文字データを含むPDF（OfficeやPDF作成ソフトで作られた文書）は、上の「直接抽出」をご利用ください。文字化け無しの最高精度で瞬時に取得できます。スキャン文書は「高精度画像OCR」をご利用ください。
              </p>
            </div>
          )}
        </div>
      ) : mode === 'security' ? (
        <div className="space-y-5">
          <div>
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">セキュリティ・暗号化</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              PDFにパスワードを設定して、許可された人のみが閲覧できるように暗号化します。
            </p>
          </div>

          <div className="space-y-4">
            <div
              className={`p-3 rounded-2xl border flex items-center gap-3 ${
                password.trim()
                  ? 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                  : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {password.trim() ? (
                <ShieldCheck size={20} className="text-amber-600 dark:text-amber-400 shrink-0" />
              ) : (
                <Unlock size={20} className="text-slate-400 shrink-0" />
              )}
              <div className="text-xs">
                <div className="font-bold">{password.trim() ? 'パスワード保護が有効' : '保護なし（通常保存）'}</div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  {password.trim()
                    ? '保存時にRC4 128-bitで暗号化されます'
                    : 'パスワードを入力すると暗号化が有効になります'}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300">閲覧パスワード</label>
              <div className="relative">
                <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="設定するパスワード"
                  value={password}
                  onChange={(e) => onChangePassword(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl py-2 pl-9 pr-9 text-xs outline-none focus:ring-2 focus:ring-indigo-100"
                />
                <button
                  type="button"
                  onClick={onToggleShowPassword}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {password.trim().length > 0 && (
              <div className="space-y-1.5 animate-fade-in">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">パスワード（確認用）</label>
                <div className="relative">
                  <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="もう一度入力してください"
                    value={passwordConfirm}
                    onChange={(e) => onChangePasswordConfirm(e.target.value)}
                    className={`w-full bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border rounded-xl py-2 pl-9 pr-3 text-xs outline-none focus:ring-2 ${
                      passwordConfirm && password !== passwordConfirm
                        ? 'border-red-300 focus:ring-red-100'
                        : 'border-slate-200 dark:border-slate-700 focus:ring-indigo-100'
                    }`}
                  />
                </div>
                {passwordConfirm && password !== passwordConfirm && (
                  <p className="text-[11px] text-red-500 font-bold">パスワードが一致していません</p>
                )}
              </div>
            )}

            <button
              onClick={onExportPdf}
              disabled={isProcessing || !password.trim() || (passwordConfirm.length > 0 && password !== passwordConfirm)}
              className="w-full py-3 bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-md shadow-amber-200/50 dark:shadow-none text-xs"
            >
              <Lock size={15} />
              パスワードを適用してダウンロード
            </button>

            {password.trim() && (
              <button
                onClick={() => {
                  onChangePassword('');
                  onChangePasswordConfirm('');
                }}
                className="w-full py-1.5 text-xs text-slate-400 hover:text-red-500 font-medium transition-colors"
              >
                パスワード保護を解除する
              </button>
            )}

            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              <div className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                <ShieldCheck size={14} className="text-indigo-600 dark:text-indigo-400" />
                暗号化の仕様について
              </div>
              <p>
                国際規格（ISO 32000-2）に準拠したRC4 128-bit暗号化を実施します。Adobe Acrobat、Chrome、Edge、Safari、Macプレビューなど主要な環境で確実にパスワード認証が行われます。
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">ドキュメント情報</h4>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500 dark:text-slate-400">ファイル名</span>
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[150px]">
                {pdfFile.name}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-500 dark:text-slate-400">総ページ数</span>
              <span className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">{numPages} ページ</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-500 dark:text-slate-400">暗号化状態</span>
              <span
                className={`font-bold ${
                  password.trim() ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {password.trim() ? 'パスワード設定中' : '未保護'}
              </span>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">注釈一覧</h4>
            {annotations.length === 0 ? (
              <p className="text-xs text-slate-400 italic">注釈はありません</p>
            ) : (
              <div className="space-y-2">
                {annotations.map((anno) => (
                  <div
                    key={anno.id}
                    className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                      {anno.type === 'text' ? <Type size={14} /> : <Highlighter size={14} />}
                      <span className="text-xs truncate max-w-[120px]">{anno.content || anno.type}</span>
                    </div>
                    <button
                      onClick={() => onDeleteAnnotation(anno.id)}
                      className="text-slate-400 hover:text-red-500"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default PdfSidebarPanel;
