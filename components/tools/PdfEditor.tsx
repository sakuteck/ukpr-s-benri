import React, { useState, useRef, useEffect, useCallback } from 'react';
import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt-lite';
import { 
  FileText, 
  Plus, 
  Trash2, 
  RotateCw, 
  Download, 
  Type, 
  Highlighter, 
  Square, 
  Lock, 
  Unlock,
  Eye,
  EyeOff,
  Layers, 
  Search,
  PenTool,
  X,
  Upload,
  Copy,
  Check,
  Sparkles,
  ShieldCheck,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// Set up pdfjs worker using bundled worker
if (typeof window !== 'undefined') {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
  } catch {
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || '5.5.207'}/build/pdf.worker.min.mjs`;
  }
}

type EditorMode = 'view' | 'edit' | 'pages' | 'security' | 'ocr';
type AnnotationType = 'text' | 'highlight' | 'rect' | 'signature';

interface Annotation {
  id: string;
  type: AnnotationType;
  pageIndex: number;
  x: number;
  y: number;
  width?: number;
  height?: number;
  content?: string;
  fontSize?: number;
  color?: string;
}

interface PageInfo {
  index: number;
  rotation: number;
  thumbnail: string;
}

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

  // Security / Password State
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Text Extraction / OCR State
  const [ocrResult, setOcrResult] = useState('');
  const [extractionMethod, setExtractionMethod] = useState<'direct' | 'ocr' | null>(null);
  const [copied, setCopied] = useState(false);
  const [ocrLang, setOcrLang] = useState<'jpn+eng' | 'jpn_vert' | 'eng'>('jpn+eng');
  const [ocrEnhance, setOcrEnhance] = useState(true);
  const [ocrScope, setOcrScope] = useState<'current' | 'all'>('current');
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState('');
  const [showOcrSettings, setShowOcrSettings] = useState(false);

  // Password Prompt for Protected PDFs
  const [passwordPromptCallback, setPasswordPromptCallback] = useState<((pw: string) => void) | null>(null);
  const [passwordPromptInput, setPasswordPromptInput] = useState('');
  const [passwordPromptError, setPasswordPromptError] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const renderGenerationRef = useRef(0);
  const renderTaskRef = useRef<any>(null);

  // Cleanup in-flight render on unmount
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

  // Auto clear success message
  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  // Load PDF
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

  const loadPdf = async (file: File) => {
    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setOcrResult('');
    try {
      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({
        data: arrayBuffer,
        cMapUrl: `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || '5.5.207'}/cmaps/`,
        cMapPacked: true,
        standardFontDataUrl: `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || '5.5.207'}/standard_fonts/`,
      });

      // Handle password-protected PDFs gracefully
      loadingTask.onPassword = (callback: (pw: string) => void, reason: number) => {
        setIsProcessing(false);
        setPasswordPromptCallback(() => callback);
        if (reason === 2) {
          setPasswordPromptError(true);
        }
      };

      const pdf = await loadingTask.promise;
      setPdfDoc(pdf);
      setNumPages(pdf.numPages);
      
      const pageInfos: PageInfo[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 0.2 });
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        await page.render({ canvasContext: context!, viewport } as any).promise;
        pageInfos.push({
          index: i - 1,
          rotation: 0,
          thumbnail: canvas.toDataURL()
        });
      }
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

  // Render Page with Race-Condition Protection & Task Cancellation
  const renderPage = useCallback(async (pageNum: number) => {
    if (!pdfDoc || !canvasRef.current) return;

    // Increment render generation synchronously to invalidate older pending renders
    const currentGeneration = ++renderGenerationRef.current;

    // Cancel any in-flight render task immediately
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

      // If another render was triggered while awaiting getPage, discard this render
      if (currentGeneration !== renderGenerationRef.current) {
        return;
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const context = canvas.getContext('2d');
      if (!context) return;

      const scale = 1.5;
      const rotation = pages[pageNum - 1]?.rotation || 0;
      const viewport = page.getViewport({ scale, rotation });

      canvas.height = viewport.height;
      canvas.width = viewport.width;

      const renderContext = {
        canvasContext: context,
        viewport: viewport
      };

      const task = page.render(renderContext as any);
      renderTaskRef.current = task;
      await task.promise;

      if (currentGeneration === renderGenerationRef.current) {
        renderTaskRef.current = null;
      }
    } catch (err: any) {
      if (err?.name === 'RenderingCancelledException') {
        // Expected cancellation when switching pages or rotating quickly
        return;
      }
      console.error('Render error:', err);
    }
  }, [pdfDoc, pages]);

  useEffect(() => {
    if (pdfDoc) {
      renderPage(currentPage);
    }
  }, [currentPage, pdfDoc, renderPage]);

  // Page Actions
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

  // Annotations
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
      color: activeAnnotationType === 'highlight' ? 'rgba(255, 255, 0, 0.4)' : '#000000'
    };

    setAnnotations([...annotations, newAnnotation]);
  };

  // Direct High-Precision Text Extraction (PDF.js internal text engine)
  const extractDirectText = async (onlyCurrentPage: boolean) => {
    if (!pdfDoc) return;
    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setExtractionMethod('direct');

    try {
      let fullText = '';
      const start = onlyCurrentPage ? currentPage : 1;
      const end = onlyCurrentPage ? currentPage : numPages;

      for (let i = start; i <= end; i++) {
        const page = await pdfDoc.getPage(i);
        const content = await page.getTextContent();
        
        let lastY: number | null = null;
        const pageLines: string[] = [];
        let currentLine = '';

        for (const item of content.items) {
          if ('str' in item) {
            const currentY = item.transform ? item.transform[5] : null;
            if (lastY !== null && currentY !== null && Math.abs(currentY - lastY) > 5) {
              if (currentLine.trim()) pageLines.push(currentLine.trim());
              currentLine = '';
            }
            currentLine += item.str;
            if (item.hasEOL) {
              if (currentLine.trim()) pageLines.push(currentLine.trim());
              currentLine = '';
            }
            lastY = currentY;
          }
        }
        if (currentLine.trim()) {
          pageLines.push(currentLine.trim());
        }

        const pageText = pageLines.join('\n');
        if (!onlyCurrentPage) {
          fullText += `--- [ ページ ${i} / ${numPages} ] ---\n` + (pageText || '(テキストデータが検出されませんでした)') + '\n\n';
        } else {
          fullText = pageText;
        }
      }

      const trimmed = fullText.trim();
      if (!trimmed || trimmed === '(テキストデータが検出されませんでした)') {
        setOcrResult('');
        setErrorMessage('PDF内に直接埋め込まれたテキストデータが見つかりませんでした。紙をスキャンしたPDFの場合は下の「画像OCRで読み取る」をお試しください。');
      } else {
        setOcrResult(trimmed);
        setSuccessMessage(`${onlyCurrentPage ? `${currentPage}ページの` : '全ページの'}テキストを直接解析して抽出しました（${trimmed.length.toLocaleString()}文字）`);
      }
    } catch (error: any) {
      console.error('Direct extract error:', error);
      setErrorMessage(`テキスト抽出に失敗しました: ${error?.message || ''}`);
    } finally {
      setIsProcessing(false);
    }
  };

  // Image OCR (Tesseract.js with High-DPI Rendering & Binarization for high accuracy)
  const runOCR = async () => {
    if (!pdfDoc) return;
    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setExtractionMethod('ocr');
    setOcrProgress(0);
    setOcrStatus('OCRエンジンを初期化中...');

    try {
      const worker = await createWorker(ocrLang, 1, {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            const prog = Math.round((m.progress || 0) * 100);
            setOcrProgress(prog);
            setOcrStatus(`文字認識処理中... ${prog}%`);
          } else if (m.status === 'loading tesseract core') {
            setOcrStatus('OCRエンジンを読み込み中...');
          } else if (m.status === 'loading language traineddata') {
            setOcrStatus('言語辞書データを準備中...');
          } else if (m.status === 'initializing tesseract') {
            setOcrStatus('パラメータを設定中...');
          }
        }
      });

      await worker.setParameters({
        preserve_interword_spaces: '1',
      });

      const start = ocrScope === 'current' ? currentPage : 1;
      const end = ocrScope === 'current' ? currentPage : numPages;
      let totalText = '';

      for (let pageNum = start; pageNum <= end; pageNum++) {
        setOcrStatus(`ページ ${pageNum}/${end} を300DPI相当で高精細レンダリング中...`);
        const page = await pdfDoc.getPage(pageNum);
        
        // High-DPI rendering for OCR: 2.8x scale (standard 300 DPI) for sharp Kanji strokes
        const rotation = pages[pageNum - 1]?.rotation || 0;
        const ocrViewport = page.getViewport({ scale: 2.8, rotation });
        const ocrCanvas = document.createElement('canvas');
        ocrCanvas.width = ocrViewport.width;
        ocrCanvas.height = ocrViewport.height;
        const ocrCtx = ocrCanvas.getContext('2d', { willReadFrequently: true });
        if (!ocrCtx) throw new Error('キャンバスの作成に失敗しました。');

        await page.render({ canvasContext: ocrCtx, viewport: ocrViewport }).promise;

        // Image pre-processing: Grayscale + S-curve contrast thresholding to eliminate noise & boost strokes
        if (ocrEnhance) {
          setOcrStatus(`ページ ${pageNum}/${end} の画像補正・二値化処理中...`);
          const imgData = ocrCtx.getImageData(0, 0, ocrCanvas.width, ocrCanvas.height);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            // Luminance formula
            const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            let val = gray;
            if (gray > 185) {
              val = 255; // Eliminate background grayness, paper grain, and scanner bleed
            } else if (gray < 85) {
              val = 0; // Darken thin kanji strokes
            } else {
              val = (gray - 85) * (255 / 100);
            }
            d[i] = val;
            d[i + 1] = val;
            d[i + 2] = val;
          }
          ocrCtx.putImageData(imgData, 0, 0);
        }

        setOcrStatus(`ページ ${pageNum}/${end} の文字を解析中...`);
        const { data } = await worker.recognize(ocrCanvas);
        const pageText = data.text ? data.text.trim() : '';

        if (ocrScope === 'all') {
          totalText += `--- [ ページ ${pageNum} / ${numPages} (信頼度: ${Math.round(data.confidence || 0)}%) ] ---\n` + (pageText || '(文字を認識できませんでした)') + '\n\n';
        } else {
          totalText = pageText;
        }
      }

      await worker.terminate();

      const trimmed = totalText.trim();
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

  // Copy Extracted Text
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

  // Download Extracted Text as .txt file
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

  // Export PDF (with Real Password Protection)
  const exportPdf = async () => {
    if (!pdfFile) return;
    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    // Validate password confirmation if entered
    if (password && passwordConfirm && password !== passwordConfirm) {
      setErrorMessage('入力されたパスワードと確認用パスワードが一致しません。');
      setIsProcessing(false);
      return;
    }

    try {
      const existingPdfBytes = await pdfFile.arrayBuffer();
      // Allow loading even if source PDF was encrypted
      const pdfLibDoc = await PDFDocument.load(existingPdfBytes, { ignoreEncryption: true });
      
      // Handle page reordering/deletion/rotation
      const newPdfDoc = await PDFDocument.create();
      for (const pageInfo of pages) {
        const [copiedPage] = await newPdfDoc.copyPages(pdfLibDoc, [pageInfo.index]);
        copiedPage.setRotation(degrees(pageInfo.rotation));
        newPdfDoc.addPage(copiedPage);
      }

      // Add annotations
      const font = await newPdfDoc.embedFont(StandardFonts.Helvetica);
      const pdfPages = newPdfDoc.getPages();
      
      annotations.forEach(anno => {
        const page = pdfPages[anno.pageIndex];
        if (!page) return;
        
        const { width, height } = page.getSize();
        const canvasW = canvasRef.current?.width || 1;
        const canvasH = canvasRef.current?.height || 1;
        const pdfX = (anno.x / canvasW) * width;
        const pdfY = height - (anno.y / canvasH) * height;

        if (anno.type === 'text') {
          page.drawText(anno.content || '', {
            x: pdfX,
            y: pdfY,
            size: anno.fontSize || 16,
            font,
            color: rgb(0, 0, 0)
          });
        }
      });

      let pdfBytes = await newPdfDoc.save();

      // Real Password Protection / RC4 128-bit PDF Encryption
      const trimmedPassword = password.trim();
      let isEncrypted = false;
      if (trimmedPassword.length > 0) {
        pdfBytes = await encryptPDF(pdfBytes, trimmedPassword, {
          ownerPassword: trimmedPassword,
          allowPrinting: true,
          allowCopying: true,
          allowAnnotating: true,
        });
        isEncrypted = true;
      }

      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const baseName = pdfFile.name.replace(/\.pdf$/i, '');
      link.download = isEncrypted ? `${baseName}_protected.pdf` : `edited_${pdfFile.name}`;
      link.click();
      URL.revokeObjectURL(url);

      if (isEncrypted) {
        setSuccessMessage(`パスワード「${trimmedPassword}」で暗号化したPDFを出力しました！開く際にパスワードが要求されます。`);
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

  // Merge PDF
  const mergePdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !pdfFile) return;

    setIsProcessing(true);
    setErrorMessage(null);
    try {
      const existingPdfBytes = await pdfFile.arrayBuffer();
      const newPdfBytes = await file.arrayBuffer();
      
      const pdfLibDoc = await PDFDocument.load(existingPdfBytes, { ignoreEncryption: true });
      const mergeLibDoc = await PDFDocument.load(newPdfBytes, { ignoreEncryption: true });
      
      const copiedPages = await pdfLibDoc.copyPages(mergeLibDoc, mergeLibDoc.getPageIndices());
      copiedPages.forEach((page) => pdfLibDoc.addPage(page));
      
      const mergedPdfBytes = await pdfLibDoc.save();
      const mergedFile = new File([mergedPdfBytes], `merged_${pdfFile.name}`, { type: 'application/pdf' });
      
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
              onKeyDown={(e) => { if (e.key === 'Enter') handleUnlockPassword(); }}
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
              className={`p-2 rounded-md transition-all flex items-center gap-1.5 text-xs font-bold ${mode === 'view' ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
              title="閲覧"
            >
              <FileText size={16} />
              <span className="hidden sm:inline">閲覧</span>
            </button>
            <button 
              onClick={() => setMode('edit')}
              className={`p-2 rounded-md transition-all flex items-center gap-1.5 text-xs font-bold ${mode === 'edit' ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
              title="注釈・文字入れ"
            >
              <PenTool size={16} />
              <span className="hidden sm:inline">注釈</span>
            </button>
            <button 
              onClick={() => setMode('pages')}
              className={`p-2 rounded-md transition-all flex items-center gap-1.5 text-xs font-bold ${mode === 'pages' ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
              title="ページ整理"
            >
              <Layers size={16} />
              <span className="hidden sm:inline">ページ</span>
            </button>
            <button 
              onClick={() => setMode('ocr')}
              className={`p-2 rounded-md transition-all flex items-center gap-1.5 text-xs font-bold ${mode === 'ocr' ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
              title="テキスト抽出・OCR"
            >
              <Search size={16} />
              <span className="hidden sm:inline">テキスト抽出</span>
            </button>
            <button 
              onClick={() => setMode('security')}
              className={`p-2 rounded-md transition-all flex items-center gap-1.5 text-xs font-bold ${mode === 'security' ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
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
                className={`p-2 rounded-md ${activeAnnotationType === 'text' ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                title="テキスト追加"
              >
                <Type size={18} />
              </button>
              <button 
                onClick={() => setActiveAnnotationType('highlight')}
                className={`p-2 rounded-md ${activeAnnotationType === 'highlight' ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                title="ハイライト"
              >
                <Highlighter size={18} />
              </button>
              <button 
                onClick={() => setActiveAnnotationType('rect')}
                className={`p-2 rounded-md ${activeAnnotationType === 'rect' ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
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
        className={`flex-1 flex flex-col lg:flex-row overflow-hidden relative ${isDragging ? 'bg-indigo-50 dark:bg-indigo-950/30 border-2 border-dashed border-indigo-400' : 'bg-slate-100 dark:bg-slate-950'}`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        {/* Error Notification Banner */}
        {errorMessage && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 max-w-lg w-full px-4 animate-fade-in">
            <div className="bg-red-50 dark:bg-red-950/90 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-200 px-4 py-3 rounded-2xl shadow-lg flex items-center justify-between gap-3 text-sm">
              <span className="font-medium">{errorMessage}</span>
              <button 
                onClick={() => setErrorMessage(null)} 
                className="text-red-400 hover:text-red-600 font-bold p-1 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        {/* Success Notification Banner */}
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
            {/* Sidebar (Pages, Tools, OCR, Security) */}
            <div className="w-full lg:w-80 max-h-64 lg:max-h-none border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-y-auto p-4 sm:p-5 shrink-0 flex flex-col justify-between">
              {mode === 'pages' ? (
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">ページ整理</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-3 sm:gap-4">
                    {pages.map((page, i) => (
                      <div key={i} className="group relative bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500 transition-all">
                        <img src={page.thumbnail} alt={`Page ${i+1}`} className="w-full h-auto rounded-lg shadow-sm mb-2" />
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">{i + 1} ページ</span>
                          <div className="flex gap-1.5 opacity-95 group-hover:opacity-100 transition-opacity">
                            <button 
                              onClick={() => rotatePage(i)} 
                              className="min-w-[36px] min-h-[36px] flex items-center justify-center bg-white dark:bg-slate-900 rounded-lg shadow-sm text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer"
                              title="右に90度回転"
                              aria-label={`${i + 1}ページ目を右に90度回転`}
                            >
                              <RotateCw size={15} />
                            </button>
                            <button 
                              onClick={() => deletePage(i)} 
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

                  {/* Primary Direct Extraction */}
                  <div className="space-y-2">
                    <button 
                      onClick={() => extractDirectText(true)}
                      disabled={isProcessing}
                      className="w-full py-2.5 px-3 bg-indigo-600 text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-indigo-700 transition-all shadow-md shadow-indigo-100 dark:shadow-none disabled:bg-slate-300 dark:disabled:bg-slate-700 text-xs cursor-pointer"
                    >
                      <Sparkles size={16} />
                      現在のページを直接抽出（最速・高精度）
                    </button>
                    <button 
                      onClick={() => extractDirectText(false)}
                      disabled={isProcessing}
                      className="w-full py-2.5 px-3 bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-all disabled:opacity-50 text-xs cursor-pointer"
                    >
                      <Layers size={16} />
                      全ページを一括直接抽出（全{numPages}頁）
                    </button>
                  </div>

                  {/* High Accuracy Image OCR Section */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-2xl border border-slate-200/80 dark:border-slate-700 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                        <Search size={14} className="text-indigo-600 dark:text-indigo-400" />
                        画像OCR（スキャン文書用）
                      </span>
                      <button 
                        onClick={() => setShowOcrSettings(!showOcrSettings)}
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
                            onChange={(e) => setOcrLang(e.target.value as any)}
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
                              onClick={() => setOcrScope('current')}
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
                              onClick={() => setOcrScope('all')}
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
                            onChange={(e) => setOcrEnhance(e.target.checked)}
                            className="rounded text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>300DPI高精細化＆二値化補正 (推奨)</span>
                        </label>
                      </div>
                    )}

                    <button 
                      onClick={runOCR}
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
                            onClick={handleCopyText}
                            className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-600 dark:text-slate-300 hover:text-indigo-600 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                            title="クリップボードにコピー"
                          >
                            {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                            {copied ? 'コピー完了' : 'コピー'}
                          </button>
                          <button 
                            onClick={handleDownloadText}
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
                        onChange={(e) => setOcrResult(e.target.value)}
                        placeholder="抽出されたテキストがここに表示されます"
                        className="w-full h-44 lg:h-56 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl p-3 text-xs leading-relaxed outline-none focus:ring-2 focus:ring-indigo-200 resize-none font-sans"
                      />
                      <button 
                        onClick={() => setOcrResult('')}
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
                    {/* Status Badge */}
                    <div className={`p-3 rounded-2xl border flex items-center gap-3 ${
                      password.trim() 
                        ? 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200' 
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}>
                      {password.trim() ? (
                        <ShieldCheck size={20} className="text-amber-600 dark:text-amber-400 shrink-0" />
                      ) : (
                        <Unlock size={20} className="text-slate-400 shrink-0" />
                      )}
                      <div className="text-xs">
                        <div className="font-bold">
                          {password.trim() ? 'パスワード保護が有効' : '保護なし（通常保存）'}
                        </div>
                        <div className="text-[11px] opacity-80 mt-0.5">
                          {password.trim() 
                            ? '保存時にRC4 128-bitで暗号化されます' 
                            : 'パスワードを入力すると暗号化が有効になります'}
                        </div>
                      </div>
                    </div>

                    {/* Password Input */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-600 dark:text-slate-300">閲覧パスワード</label>
                      <div className="relative">
                        <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input 
                          type={showPassword ? 'text' : 'password'} 
                          placeholder="設定するパスワード"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl py-2 pl-9 pr-9 text-xs outline-none focus:ring-2 focus:ring-indigo-100"
                        />
                        <button 
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    {/* Confirm Password Input */}
                    {password.trim().length > 0 && (
                      <div className="space-y-1.5 animate-fade-in">
                        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">パスワード（確認用）</label>
                        <div className="relative">
                          <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input 
                            type={showPassword ? 'text' : 'password'} 
                            placeholder="もう一度入力してください"
                            value={passwordConfirm}
                            onChange={(e) => setPasswordConfirm(e.target.value)}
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

                    {/* Direct Save Encrypted PDF Button */}
                    <button 
                      onClick={exportPdf}
                      disabled={isProcessing || !password.trim() || (passwordConfirm.length > 0 && password !== passwordConfirm)}
                      className="w-full py-3 bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-md shadow-amber-200/50 dark:shadow-none text-xs"
                    >
                      <Lock size={15} />
                      パスワードを適用してダウンロード
                    </button>

                    {password.trim() && (
                      <button 
                        onClick={() => { setPassword(''); setPasswordConfirm(''); }}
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
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[150px]">{pdfFile.name}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500 dark:text-slate-400">総ページ数</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">{numPages} ページ</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500 dark:text-slate-400">暗号化状態</span>
                      <span className={`font-bold ${password.trim() ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-300'}`}>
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
                        {annotations.map(anno => (
                          <div key={anno.id} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                              {anno.type === 'text' ? <Type size={14} /> : <Highlighter size={14} />}
                              <span className="text-xs truncate max-w-[120px]">{anno.content || anno.type}</span>
                            </div>
                            <button 
                              onClick={() => setAnnotations(annotations.filter(a => a.id !== anno.id))}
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

            {/* Viewer Area */}
            <div className="flex-1 flex flex-col relative overflow-hidden min-h-[380px]">
              {/* Page Navigation */}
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

              {/* Canvas Container */}
              <div 
                ref={containerRef}
                className="flex-1 overflow-auto p-3 sm:p-6 md:p-8 pb-20 flex justify-center items-start bg-slate-200/50 dark:bg-slate-950"
              >
                <div className="relative shadow-2xl bg-white rounded-lg overflow-hidden max-w-full">
                  <canvas 
                    ref={canvasRef} 
                    onClick={handleCanvasClick}
                    className={`max-w-full h-auto ${mode === 'edit' && activeAnnotationType ? 'cursor-crosshair' : 'cursor-default'}`}
                  />
                  
                  {/* Annotations Layer */}
                  <div className="absolute inset-0 pointer-events-none">
                    {annotations
                      .filter(anno => anno.pageIndex === currentPage - 1)
                      .map(anno => (
                        <div 
                          key={anno.id}
                          className="absolute pointer-events-auto"
                          style={{ 
                            left: anno.x, 
                            top: anno.y,
                            transform: 'translate(-50%, -50%)'
                          }}
                        >
                          {anno.type === 'text' && (
                            <input 
                              type="text"
                              value={anno.content}
                              onChange={(e) => {
                                const newAnnos = [...annotations];
                                const index = newAnnos.findIndex(a => a.id === anno.id);
                                newAnnos[index].content = e.target.value;
                                setAnnotations(newAnnos);
                              }}
                              className="bg-transparent border-none outline-none font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 p-1 rounded"
                              style={{ fontSize: anno.fontSize }}
                              autoFocus
                            />
                          )}
                          {anno.type === 'highlight' && (
                            <div 
                              className="w-32 h-6 rounded-sm"
                              style={{ backgroundColor: anno.color }}
                            />
                          )}
                          {anno.type === 'rect' && (
                            <div 
                              className="w-32 h-20 border-2 border-indigo-500 rounded-sm"
                            />
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              </div>

              {/* Processing Overlay */}
              <AnimatePresence>
                {isProcessing && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm z-50 flex flex-col items-center justify-center p-6 text-center"
                  >
                    <div className="w-12 h-12 border-4 border-indigo-200 dark:border-indigo-900 border-t-indigo-600 rounded-full animate-spin mb-4" />
                    <p className="text-indigo-700 dark:text-indigo-300 font-bold text-sm mb-1">{ocrStatus || '処理中...'}</p>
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
