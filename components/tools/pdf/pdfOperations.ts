import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt-lite';
import { Annotation, OcrLang, OcrScope, PageInfo } from './pdfTypes';

export function initPdfWorker() {
  if (typeof window === 'undefined') return;
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
  } catch {
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || '5.5.207'}/build/pdf.worker.min.mjs`;
  }
}

export async function loadPdfDocument(
  file: File,
  onPasswordPrompt: (callback: (pw: string) => void, reason: number) => void
): Promise<{ pdf: any; pageInfos: PageInfo[] }> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: arrayBuffer,
    cMapUrl: `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || '5.5.207'}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || '5.5.207'}/standard_fonts/`,
  });

  loadingTask.onPassword = onPasswordPrompt;

  const pdf = await loadingTask.promise;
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
      thumbnail: canvas.toDataURL(),
    });
  }

  return { pdf, pageInfos };
}

export async function extractPdfDirectText(
  pdfDoc: any,
  onlyCurrentPage: boolean,
  currentPage: number,
  numPages: number
): Promise<string> {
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
      fullText +=
        `--- [ ページ ${i} / ${numPages} ] ---\n` +
        (pageText || '(テキストデータが検出されませんでした)') +
        '\n\n';
    } else {
      fullText = pageText;
    }
  }

  return fullText.trim();
}

export async function runPdfOcr(params: {
  pdfDoc: any;
  pages: PageInfo[];
  numPages: number;
  currentPage: number;
  ocrLang: OcrLang;
  ocrScope: OcrScope;
  ocrEnhance: boolean;
  onProgress: (progress: number) => void;
  onStatus: (status: string) => void;
}): Promise<string> {
  const { pdfDoc, pages, numPages, currentPage, ocrLang, ocrScope, ocrEnhance, onProgress, onStatus } = params;

  onStatus('OCRエンジンを初期化中...');
  const worker = await createWorker(ocrLang, 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        const prog = Math.round((m.progress || 0) * 100);
        onProgress(prog);
        onStatus(`文字認識処理中... ${prog}%`);
      } else if (m.status === 'loading tesseract core') {
        onStatus('OCRエンジンを読み込み中...');
      } else if (m.status === 'loading language traineddata') {
        onStatus('言語辞書データを準備中...');
      } else if (m.status === 'initializing tesseract') {
        onStatus('パラメータを設定中...');
      }
    },
  });

  await worker.setParameters({
    preserve_interword_spaces: '1',
  });

  const start = ocrScope === 'current' ? currentPage : 1;
  const end = ocrScope === 'current' ? currentPage : numPages;
  let totalText = '';

  try {
    for (let pageNum = start; pageNum <= end; pageNum++) {
      onStatus(`ページ ${pageNum}/${end} を300DPI相当で高精細レンダリング中...`);
      const page = await pdfDoc.getPage(pageNum);

      const rotation = pages[pageNum - 1]?.rotation || 0;
      const ocrViewport = page.getViewport({ scale: 2.8, rotation });
      const ocrCanvas = document.createElement('canvas');
      ocrCanvas.width = ocrViewport.width;
      ocrCanvas.height = ocrViewport.height;
      const ocrCtx = ocrCanvas.getContext('2d', { willReadFrequently: true });
      if (!ocrCtx) throw new Error('キャンバスの作成に失敗しました。');

      await page.render({ canvasContext: ocrCtx, viewport: ocrViewport }).promise;

      if (ocrEnhance) {
        onStatus(`ページ ${pageNum}/${end} の画像補正・二値化処理中...`);
        const imgData = ocrCtx.getImageData(0, 0, ocrCanvas.width, ocrCanvas.height);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          let val = gray;
          if (gray > 185) {
            val = 255;
          } else if (gray < 85) {
            val = 0;
          } else {
            val = (gray - 85) * (255 / 100);
          }
          d[i] = val;
          d[i + 1] = val;
          d[i + 2] = val;
        }
        ocrCtx.putImageData(imgData, 0, 0);
      }

      onStatus(`ページ ${pageNum}/${end} の文字を解析中...`);
      const { data } = await worker.recognize(ocrCanvas);
      const pageText = data.text ? data.text.trim() : '';

      if (ocrScope === 'all') {
        totalText +=
          `--- [ ページ ${pageNum} / ${numPages} (信頼度: ${Math.round(data.confidence || 0)}%) ] ---\n` +
          (pageText || '(文字を認識できませんでした)') +
          '\n\n';
      } else {
        totalText = pageText;
      }
    }
  } finally {
    await worker.terminate();
  }

  return totalText.trim();
}

export async function buildAndEncryptPdf(params: {
  pdfFile: File;
  pages: PageInfo[];
  annotations: Annotation[];
  canvasWidth: number;
  canvasHeight: number;
  password: string;
}): Promise<{ pdfBytes: Uint8Array; isEncrypted: boolean }> {
  const { pdfFile, pages, annotations, canvasWidth, canvasHeight, password } = params;
  const existingPdfBytes = await pdfFile.arrayBuffer();
  const pdfLibDoc = await PDFDocument.load(existingPdfBytes, { ignoreEncryption: true });

  const newPdfDoc = await PDFDocument.create();
  for (const pageInfo of pages) {
    const [copiedPage] = await newPdfDoc.copyPages(pdfLibDoc, [pageInfo.index]);
    copiedPage.setRotation(degrees(pageInfo.rotation));
    newPdfDoc.addPage(copiedPage);
  }

  const font = await newPdfDoc.embedFont(StandardFonts.Helvetica);
  const pdfPages = newPdfDoc.getPages();

  annotations.forEach((anno) => {
    const page = pdfPages[anno.pageIndex];
    if (!page) return;

    const { width, height } = page.getSize();
    const pdfX = (anno.x / canvasWidth) * width;
    const pdfY = height - (anno.y / canvasHeight) * height;

    if (anno.type === 'text') {
      page.drawText(anno.content || '', {
        x: pdfX,
        y: pdfY,
        size: anno.fontSize || 16,
        font,
        color: rgb(0, 0, 0),
      });
    }
  });

  let pdfBytes = await newPdfDoc.save();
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

  return { pdfBytes, isEncrypted };
}

export async function mergePdfFiles(baseFile: File, appendFile: File): Promise<File> {
  const existingPdfBytes = await baseFile.arrayBuffer();
  const newPdfBytes = await appendFile.arrayBuffer();

  const pdfLibDoc = await PDFDocument.load(existingPdfBytes, { ignoreEncryption: true });
  const mergeLibDoc = await PDFDocument.load(newPdfBytes, { ignoreEncryption: true });

  const copiedPages = await pdfLibDoc.copyPages(mergeLibDoc, mergeLibDoc.getPageIndices());
  copiedPages.forEach((page) => pdfLibDoc.addPage(page));

  const mergedPdfBytes = await pdfLibDoc.save();
  return new File([mergedPdfBytes], `merged_${baseFile.name}`, { type: 'application/pdf' });
}
