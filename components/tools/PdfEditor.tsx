import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  FileText,
  Plus,
  Download,
  Type,
  Highlighter,
  Square,
  Lock,
  Layers,
  Search,
  PenTool,
  X,
  Upload,
  Check,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Annotation, AnnotationType, EditorMode, OcrLang, OcrScope, PageInfo } from './pdf/pdfTypes';
import {
  initPdfWorker,
  loadPdfDocument,
  extractPdfDirectText,
  runPdfOcr,
  buildAndEncryptPdf,
  mergePdfFiles,
} from './pdf/pdfOperations';
import PdfSidebarPanel from './pdf/PdfSidebarPanel';

initPdfWorker();

const PdfEditor: React.FC = () => {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [mode, setMode] = useState<EditorMode>('view');
  const [pages, setPages] = useState<PageInfo[]>([]);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [activeAnnotationType, setActiveAnnotationType] = useState<AnnotationType | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [ocrResult, setOcrResult] = useState('');
  const [copied, setCopied] = useState(false);
  const [ocrLang, setOcrLang] = useState<OcrLang>('jpn+eng');
  const [ocrEnhance, setOcrEnhance] = useState(true);
  const [ocrScope, setOcrScope] = useState<OcrScope>('current');
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState('');
  const [showOcrSettings, setShowOcrSettings] = useState(false);

  const [passwordPromptCallback, setPasswordPromptCallback] = useState<((pw: string) => void) | null>(null);
  const [passwordPromptInput, setPasswordPromptInput] = useState('');
  const [passwordPromptError, setPasswordPromptError] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const renderGenerationRef = useRef(0);
  const renderTaskRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  const loadPdf = async (file: File) => {
    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setOcrResult('');
    try {
      const { pdf, pageInfos } = await loadPdfDocument(file, (callback, reason) => {
        setIsProcessing(false);
        setPasswordPromptCallback(() => callback);
        if (reason === 2) {
          setPasswordPromptError(true);
        }
      });
      setPdfDoc(pdf);
      setNumPages(pdf.numPages);
      setPages(pageInfos);
      setCurrentPage(1);
    } catch (error: any) {
      console.error('Error loading PDF:', error);
      const msg = error?.message || 'PDFの読み込みに失敗しました。';
      setErrorMessage(`PDFの読み込みに失敗しました: ${msg}`);
      setPdfDoc(null);
      setPages([]);
    } finally {
      setIsProcessing(false);
    }
  };

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPdfFile(file);
      await loadPdf(file);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'))) {
      setPdfFile(file);
      await loadPdf(file);
    } else if (file) {
      setErrorMessage('PDFファイル（.pdf）を選択してください。');
    }
  };

  const handleUnlockPassword = () => {
    if (passwordPromptCallback) {
      setIsProcessing(true);
      passwordPromptCallback(passwordPromptInput);
      setPasswordPromptCallback(null);
      setPasswordPromptInput('');
      setPasswordPromptError(false);
    }
  };

  const handleCancelUnlock = () => {
    setPasswordPromptCallback(null);
    setPasswordPromptInput('');
    setPasswordPromptError(false);
    setIsProcessing(false);
    setPdfFile(null);
  };

  const renderPage = useCallback(
    async (pageNum: number) => {
      if (!pdfDoc || !canvasRef.current) return;

      const currentGeneration = ++renderGenerationRef.current;

      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }

      try {
        const page = await pdfDoc.getPage(pageNum);
        if (currentGeneration !== renderGenerationRef.current) return;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext('2d');
        if (!context) return;

        const scale = 1.5;
        const rotation = pages[pageNum - 1]?.rotation || 0;
        const viewport = page.getViewport({ scale, rotation });

        canvas.height = viewport.height;
        canvas.width = viewport.width;

        const task = page.render({ canvasContext: context, viewport } as any);
        renderTaskRef.current = task;
        await task.promise;

        if (currentGeneration === renderGenerationRef.current) {
          renderTaskRef.current = null;
        }
      } catch (err: any) {
        if (err?.name === 'RenderingCancelledException') return;
        console.error('Render error:', err);
      }
    },
    [pdfDoc, pages]
  );

  useEffect(() => {
    if (pdfDoc) {
      renderPage(currentPage);
    }
  }, [currentPage, pdfDoc, renderPage]);

  const rotatePage = (index: number) => {
    const newPages = [...pages];
    newPages[index].rotation = (newPages[index].rotation + 90) % 360;
    setPages(newPages);
  };

  const deletePage = (index: number) => {
    if (pages.length <= 1) return;
    const newPages = pages.filter((_, i) => i !== index);
    setPages(newPages.map((p, i) => ({ ...p, index: i })));
    setNumPages(newPages.length);
    if (currentPage > newPages.length) setCurrentPage(newPages.length);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (mode !== 'edit' || !activeAnnotationType) return;

    const rect = canvasRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const newAnnotation: Annotation = {
      id: Math.random().toString(36).substr(2, 9),
      type: activeAnnotationType,
      pageIndex: currentPage - 1,
      x,
      y,
      content: activeAnnotationType === 'text' ? 'テキストを入力' : '',
      fontSize: 16,
      color: activeAnnotationType === 'highlight' ? 'rgba(255, 255, 0, 0.4)' : '#000000',
    };

    setAnnotations([...annotations, newAnnotation]);
  };

  const handleExtractDirectText = async (onlyCurrentPage: boolean) => {
    if (!pdfDoc) return;
    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const trimmed = await extractPdfDirectText(pdfDoc, onlyCurrentPage, currentPage, numPages);
      if (!trimmed || trimmed === '(テキストデータが検出されませんでした)') {
        setOcrResult('');
        setErrorMessage(
          'PDF内に直接埋め込まれたテキストデータが見つかりませんでした。紙をスキャンしたPDFの場合は下の「画像OCRで読み取る」をお試しください。'
        );
      } else {
        setOcrResult(trimmed);
        setSuccessMessage(
          `${onlyCurrentPage ? `${currentPage}ページの` : '全ページの'}テキストを直接解析して抽出しました（${trimmed.length.toLocaleString()}文字）`
        );
      }
    } catch (error: any) {
      console.error('Direct extract error:', error);
      setErrorMessage(`テキスト抽出に失敗しました: ${error?.message || ''}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRunOcr = async () => {
    if (!pdfDoc) return;
    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setOcrProgress(0);
    setOcrStatus('OCRエンジンを初期化中...');

    try {
      const trimmed = await runPdfOcr({
        pdfDoc,
        pages,
        numPages,
        currentPage,
        ocrLang,
        ocrScope,
        ocrEnhance,
        onProgress: setOcrProgress,
        onStatus: setOcrStatus,
      });
      setOcrResult(trimmed);
      setSuccessMessage(`画像OCR認識が完了しました（${trimmed.length.toLocaleString()}文字抽出）`);
    } catch (error: any) {
      console.error('OCR Error:', error);
      setErrorMessage(`画像OCR処理に失敗しました: ${error?.message || ''}`);
    } finally {
      setIsProcessing(false);
      setOcrProgress(0);
      setOcrStatus('');
    }
  };

  const handleCopyText = async () => {
    if (!ocrResult) return;
    try {
      await navigator.clipboard.writeText(ocrResult);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMessage('クリップボードへのコピーに失敗しました。');
    }
  };

  const handleDownloadText = () => {
    if (!ocrResult) return;
    const blob = new Blob([ocrResult], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const baseName = pdfFile ? pdfFile.name.replace(/\.pdf$/i, '') : 'extracted';
    link.download = `${baseName}_text.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = async () => {
    if (!pdfFile) return;
    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    if (password && passwordConfirm && password !== passwordConfirm) {
      setErrorMessage('入力されたパスワードと確認用パスワードが一致しません。');
      setIsProcessing(false);
      return;
    }

    try {
      const { pdfBytes, isEncrypted } = await buildAndEncryptPdf({
        pdfFile,
        pages,
        annotations,
        canvasWidth: canvasRef.current?.width || 1,
        canvasHeight: canvasRef.current?.height || 1,
        password,
      });

      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const baseName = pdfFile.name.replace(/\.pdf$/i, '');
      link.download = isEncrypted ? `${baseName}_protected.pdf` : `edited_${pdfFile.name}`;
      link.click();
      URL.revokeObjectURL(url);

      if (isEncrypted) {
        setSuccessMessage(`パスワード「${password.trim()}」で暗号化したPDFを出力しました！開く際にパスワードが要求されます。`);
      } else {
        setSuccessMessage('PDFを正常に出力しました！');
      }
    } catch (error: any) {
      console.error('Export Error:', error);
      setErrorMessage(`PDFの書き出しに失敗しました: ${error?.message || ''}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const mergePdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !pdfFile) return;

    setIsProcessing(true);
    setErrorMessage(null);
    try {
      const mergedFile = await mergePdfFiles(pdfFile, file);
      setPdfFile(mergedFile);
      await loadPdf(mergedFile);
      setSuccessMessage('PDFを正常に結合しました！');
    } catch (error: any) {
      console.error('Merge Error:', error);
      setErrorMessage(`PDFの結合に失敗しました: ${error?.message || ''}`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex flex-col min-h-[550px] lg:h-[calc(100dvh-7rem)] bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
      {/* Password Prompt Modal for Protected PDFs */}
      {passwordPromptCallback && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 dark:border-slate-800">
            <div className="w-12 h-12 bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 rounded-2xl flex items-center justify-center mb-4">
              <Lock size={24} />
            </div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-2">パスワードで保護されています</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
              このPDFを開くには閲覧用パスワードを入力してください。
            </p>
            {passwordPromptError && (
              <p className="text-xs font-bold text-red-500 dark:text-red-400 mb-3 bg-red-50 dark:bg-red-950/40 p-2 rounded-lg">
                パスワードが正しくありません。再度入力してください。
              </p>
            )}
            <input
              type="password"
              placeholder="パスワードを入力"
              value={passwordPromptInput}
              onChange={(e) => setPasswordPromptInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleUnlockPassword();
              }}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-4 py-3 text-sm outline-none focus:ring-4 focus:ring-indigo-100 dark:focus:ring-indigo-900/50 focus:border-indigo-500 mb-4"
              autoFocus
            />
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={handleCancelUnlock}
                className="px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-medium"
              >
                キャンセル
              </button>
              <button
                onClick={handleUnlockPassword}
                disabled={!passwordPromptInput}
                className="px-5 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-bold transition-all shadow-md"
              >
                ロック解除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-6 py-2.5 sm:py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 shrink-0">
        <div className="flex items-center gap-2 sm:gap-4 overflow-x-auto max-w-full no-scrollbar">
          <div className="flex bg-white dark:bg-slate-900 rounded-lg p-1 shadow-sm border border-slate-200 dark:border-slate-700 shrink-0">
            <button
              onClick={() => setMode('view')}
              className={`p-2 rounded-md transition-all flex items-center gap-1.5 text-xs font-bold ${
                mode === 'view'
                  ? 'bg-indigo-500 text-white shadow-md'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title="閲覧"
            >
              <FileText size={16} />
              <span className="hidden sm:inline">閲覧</span>
            </button>
            <button
              onClick={() => setMode('edit')}
              className={`p-2 rounded-md transition-all flex items-center gap-1.5 text-xs font-bold ${
                mode === 'edit'
                  ? 'bg-indigo-500 text-white shadow-md'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title="注釈・文字入れ"
            >
              <PenTool size={16} />
              <span className="hidden sm:inline">注釈</span>
            </button>
            <button
              onClick={() => setMode('pages')}
              className={`p-2 rounded-md transition-all flex items-center gap-1.5 text-xs font-bold ${
                mode === 'pages'
                  ? 'bg-indigo-500 text-white shadow-md'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title="ページ整理"
            >
              <Layers size={16} />
              <span className="hidden sm:inline">ページ</span>
            </button>
            <button
              onClick={() => setMode('ocr')}
              className={`p-2 rounded-md transition-all flex items-center gap-1.5 text-xs font-bold ${
                mode === 'ocr'
                  ? 'bg-indigo-500 text-white shadow-md'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title="テキスト抽出・OCR"
            >
              <Search size={16} />
              <span className="hidden sm:inline">テキスト抽出</span>
            </button>
            <button
              onClick={() => setMode('security')}
              className={`p-2 rounded-md transition-all flex items-center gap-1.5 text-xs font-bold ${
                mode === 'security'
                  ? 'bg-indigo-500 text-white shadow-md'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title="パスワード暗号化"
            >
              {password.trim() ? <Lock size={16} className="text-amber-400" /> : <Lock size={16} />}
              <span className="hidden sm:inline">セキュリティ</span>
              {password.trim() && <span className="w-2 h-2 rounded-full bg-amber-400 ml-0.5"></span>}
            </button>
          </div>

          {mode === 'edit' && (
            <div className="flex items-center gap-1.5 px-2 sm:px-3 border-l border-slate-200 dark:border-slate-700 shrink-0">
              <button
                onClick={() => setActiveAnnotationType('text')}
                className={`p-2 rounded-md ${
                  activeAnnotationType === 'text'
                    ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="テキスト追加"
              >
                <Type size={18} />
              </button>
              <button
                onClick={() => setActiveAnnotationType('highlight')}
                className={`p-2 rounded-md ${
                  activeAnnotationType === 'highlight'
                    ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="ハイライト"
              >
                <Highlighter size={18} />
              </button>
              <button
                onClick={() => setActiveAnnotationType('rect')}
                className={`p-2 rounded-md ${
                  activeAnnotationType === 'rect'
                    ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="図形"
              >
                <Square size={18} />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3 ml-auto">
          {!pdfFile ? (
            <label className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold cursor-pointer hover:bg-indigo-700 transition-all shadow-md text-xs sm:text-sm">
              <Upload size={16} />
              PDFを開く
              <input type="file" accept=".pdf" onChange={onFileChange} className="hidden" />
            </label>
          ) : (
            <>
              <label className="flex items-center gap-1.5 sm:gap-2 px-3 py-2 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 rounded-xl font-bold cursor-pointer hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-all border border-indigo-100 dark:border-indigo-800 text-xs sm:text-sm">
                <Plus size={16} />
                結合
                <input type="file" accept=".pdf" onChange={mergePdf} className="hidden" />
              </label>
              <button
                onClick={exportPdf}
                disabled={isProcessing}
                className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-md disabled:bg-slate-300 dark:disabled:bg-slate-700 text-xs sm:text-sm"
              >
                <Download size={16} />
                <span>{password.trim() ? '暗号化して保存' : '保存'}</span>
              </button>
              <button
                onClick={() => {
                  setPdfFile(null);
                  setPdfDoc(null);
                  setPages([]);
                  setAnnotations([]);
                  setPassword('');
                  setPasswordConfirm('');
                  setOcrResult('');
                }}
                className="p-2 text-slate-400 hover:text-red-500 transition-colors"
                title="閉じる"
              >
                <X size={20} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col lg:flex-row overflow-hidden relative ${
          isDragging ? 'bg-indigo-50 dark:bg-indigo-950/30 border-2 border-dashed border-indigo-400' : 'bg-slate-100 dark:bg-slate-950'
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        {errorMessage && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 max-w-lg w-full px-4 animate-fade-in">
            <div className="bg-red-50 dark:bg-red-950/90 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-200 px-4 py-3 rounded-2xl shadow-lg flex items-center justify-between gap-3 text-sm">
              <span className="font-medium">{errorMessage}</span>
              <button onClick={() => setErrorMessage(null)} className="text-red-400 hover:text-red-600 font-bold p-1 cursor-pointer">
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        {successMessage && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 max-w-lg w-full px-4 animate-fade-in">
            <div className="bg-emerald-50 dark:bg-emerald-950/90 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 px-4 py-3 rounded-2xl shadow-lg flex items-center justify-between gap-3 text-sm">
              <div className="flex items-center gap-2">
                <Check size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="font-semibold">{successMessage}</span>
              </div>
              <button
                onClick={() => setSuccessMessage(null)}
                className="text-emerald-500 hover:text-emerald-700 font-bold p-1 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        {!pdfFile ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-12 text-center">
            <div className="w-20 h-20 sm:w-24 sm:h-24 bg-indigo-50 dark:bg-indigo-950/50 rounded-3xl flex items-center justify-center text-indigo-500 dark:text-indigo-400 mb-6">
              <FileText size={44} />
            </div>
            <h3 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 mb-2">UKPR-S PDF万能エディター</h3>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 max-w-md mb-8">
              高精度テキスト直接抽出、パスワード暗号化、ページ整理、結合、注釈付けをブラウザ完結で提供。
            </p>
            <label className="flex items-center gap-2 px-6 sm:px-8 py-3.5 sm:py-4 bg-indigo-600 text-white rounded-2xl font-bold cursor-pointer hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-200 dark:shadow-none text-sm sm:text-base">
              <Upload size={20} />
              ファイルを選択して開始
              <input type="file" accept=".pdf" onChange={onFileChange} className="hidden" />
            </label>
            <p className="mt-4 text-xs text-slate-400 dark:text-slate-500">PDFファイルをここにドラッグ＆ドロップしても開けます</p>
          </div>
        ) : (
          <>
            <PdfSidebarPanel
              mode={mode}
              pdfFile={pdfFile}
              numPages={numPages}
              currentPage={currentPage}
              pages={pages}
              annotations={annotations}
              isProcessing={isProcessing}
              onRotatePage={rotatePage}
              onDeletePage={deletePage}
              onDeleteAnnotation={(id) => setAnnotations(annotations.filter((a) => a.id !== id))}
              ocrResult={ocrResult}
              onChangeOcrResult={setOcrResult}
              copied={copied}
              ocrLang={ocrLang}
              onChangeOcrLang={setOcrLang}
              ocrEnhance={ocrEnhance}
              onChangeOcrEnhance={setOcrEnhance}
              ocrScope={ocrScope}
              onChangeOcrScope={setOcrScope}
              showOcrSettings={showOcrSettings}
              onToggleOcrSettings={() => setShowOcrSettings(!showOcrSettings)}
              onExtractDirectText={handleExtractDirectText}
              onRunOcr={handleRunOcr}
              onCopyText={handleCopyText}
              onDownloadText={handleDownloadText}
              password={password}
              onChangePassword={setPassword}
              passwordConfirm={passwordConfirm}
              onChangePasswordConfirm={setPasswordConfirm}
              showPassword={showPassword}
              onToggleShowPassword={() => setShowPassword(!showPassword)}
              onExportPdf={exportPdf}
            />

            {/* Viewer Area */}
            <div className="flex-1 flex flex-col relative overflow-hidden min-h-[380px]">
              <div className="absolute bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-3 sm:gap-4 bg-slate-800/90 backdrop-blur-md text-white px-4 py-2 rounded-full shadow-2xl z-20">
                <button
                  onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1}
                  className="p-1 hover:bg-white/10 rounded-full disabled:opacity-30 cursor-pointer"
                  title="前のページ"
                >
                  <ChevronLeft size={20} />
                </button>
                <span className="text-xs sm:text-sm font-bold min-w-[60px] text-center tabular-nums">
                  {currentPage} / {numPages}
                </span>
                <button
                  onClick={() => setCurrentPage(Math.min(numPages, currentPage + 1))}
                  disabled={currentPage === numPages}
                  className="p-1 hover:bg-white/10 rounded-full disabled:opacity-30 cursor-pointer"
                  title="次のページ"
                >
                  <ChevronRight size={20} />
                </button>
              </div>

              <div
                ref={containerRef}
                className="flex-1 overflow-auto p-3 sm:p-6 md:p-8 pb-20 flex justify-center items-start bg-slate-200/50 dark:bg-slate-950"
              >
                <div className="relative shadow-2xl bg-white rounded-lg overflow-hidden max-w-full">
                  <canvas
                    ref={canvasRef}
                    onClick={handleCanvasClick}
                    className={`max-w-full h-auto ${
                      mode === 'edit' && activeAnnotationType ? 'cursor-crosshair' : 'cursor-default'
                    }`}
                  />

                  <div className="absolute inset-0 pointer-events-none">
                    {annotations
                      .filter((anno) => anno.pageIndex === currentPage - 1)
                      .map((anno) => (
                        <div
                          key={anno.id}
                          className="absolute pointer-events-auto"
                          style={{
                            left: anno.x,
                            top: anno.y,
                            transform: 'translate(-50%, -50%)',
                          }}
                        >
                          {anno.type === 'text' && (
                            <input
                              type="text"
                              value={anno.content}
                              onChange={(e) => {
                                const newAnnos = [...annotations];
                                const index = newAnnos.findIndex((a) => a.id === anno.id);
                                newAnnos[index].content = e.target.value;
                                setAnnotations(newAnnos);
                              }}
                              className="bg-transparent border-none outline-none font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 p-1 rounded"
                              style={{ fontSize: anno.fontSize }}
                              autoFocus
                            />
                          )}
                          {anno.type === 'highlight' && (
                            <div className="w-32 h-6 rounded-sm" style={{ backgroundColor: anno.color }} />
                          )}
                          {anno.type === 'rect' && <div className="w-32 h-20 border-2 border-indigo-500 rounded-sm" />}
                        </div>
                      ))}
                  </div>
                </div>
              </div>

              <AnimatePresence>
                {isProcessing && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm z-50 flex flex-col items-center justify-center p-6 text-center"
                  >
                    <div className="w-12 h-12 border-4 border-indigo-200 dark:border-indigo-900 border-t-indigo-600 rounded-full animate-spin mb-4" />
                    <p className="text-indigo-700 dark:text-indigo-300 font-bold text-sm mb-1">
                      {ocrStatus || '処理中...'}
                    </p>
                    {ocrProgress > 0 && (
                      <div className="w-64 bg-slate-200 dark:bg-slate-700 rounded-full h-2.5 overflow-hidden mt-2 shadow-inner">
                        <div
                          className="bg-indigo-600 h-2.5 rounded-full transition-all duration-300"
                          style={{ width: `${ocrProgress}%` }}
                        />
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default PdfEditor;
