
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Upload, 
  Play, 
  Pause, 
  Download, 
  Trash2, 
  MoveUp, 
  MoveDown, 
  Film, 
  Settings, 
  Image as ImageIcon,
  Plus,
  Clock,
  RefreshCw,
  Layers
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface Frame {
  id: string;
  url: string;
  file: File;
}

const StopMotionCreator: React.FC = () => {
  const [frames, setFrames] = useState<Frame[]>([]);
  const [fps, setFps] = useState(12);
  const [format, setFormat] = useState<'webm' | 'mp4' | 'mov'>('webm');
  const [formatSupported, setFormatSupported] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    const checkSupport = () => {
      if (format === 'webm') setFormatSupported(MediaRecorder.isTypeSupported('video/webm'));
      else if (format === 'mp4') setFormatSupported(MediaRecorder.isTypeSupported('video/mp4'));
      else if (format === 'mov') setFormatSupported(MediaRecorder.isTypeSupported('video/quicktime') || MediaRecorder.isTypeSupported('video/mp4'));
    };
    checkSupport();
  }, [format]);
  const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [imagesCache, setImagesCache] = useState<Record<string, HTMLImageElement>>({});

  // Pre-load images for smooth playback
  useEffect(() => {
    frames.forEach(frame => {
      if (!imagesCache[frame.id]) {
        const img = new Image();
        img.onload = () => {
          setImagesCache(prev => ({ ...prev, [frame.id]: img }));
        };
        img.src = frame.url;
      }
    });
  }, [frames, imagesCache]);
  
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement>(null);
  const playIntervalRef = useRef<number | null>(null);

  // Handle file uploads
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    addFiles(files);
  };

  const addFiles = (files: File[]) => {
    const newFrames: Frame[] = files.map(file => ({
      id: Math.random().toString(36).substr(2, 9),
      url: URL.createObjectURL(file),
      file
    }));
    setFrames(prev => [...prev, ...newFrames]);
  };

  // Drag and drop handlers
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const files = (Array.from(e.dataTransfer.files) as File[]).filter(f => f.type.startsWith('image/'));
    addFiles(files);
  };

  // Frame management
  const removeFrame = (id: string) => {
    setFrames(prev => {
      const frame = prev.find(f => f.id === id);
      if (frame) URL.revokeObjectURL(frame.url);
      return prev.filter(f => f.id !== id);
    });
  };

  const moveFrame = (index: number, direction: 'up' | 'down') => {
    const newFrames = [...frames];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newFrames.length) return;
    
    [newFrames[index], newFrames[targetIndex]] = [newFrames[targetIndex], newFrames[index]];
    setFrames(newFrames);
  };

  // Animation logic
  const startPlayback = () => {
    if (frames.length === 0) return;
    setIsPlaying(true);
  };

  const stopPlayback = () => {
    setIsPlaying(false);
    if (playIntervalRef.current) {
      clearInterval(playIntervalRef.current);
      playIntervalRef.current = null;
    }
  };

  useEffect(() => {
    if (isPlaying && frames.length > 0) {
      playIntervalRef.current = window.setInterval(() => {
        setCurrentFrameIndex(prev => (prev + 1) % frames.length);
      }, 1000 / fps);
    } else {
      if (playIntervalRef.current) clearInterval(playIntervalRef.current);
    }
    return () => {
      if (playIntervalRef.current) clearInterval(playIntervalRef.current);
    };
  }, [isPlaying, frames.length, fps]);

  // Render current frame to canvas
  const drawFrame = useCallback((index: number, canvas: HTMLCanvasElement | null) => {
    if (!canvas || frames.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const frame = frames[index];
    if (!frame) return;

    const render = (img: HTMLImageElement) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const ratio = Math.min(canvas.width / img.width, canvas.height / img.height);
      const x = (canvas.width - img.width * ratio) / 2;
      const y = (canvas.height - img.height * ratio) / 2;
      ctx.drawImage(img, x, y, img.width * ratio, img.height * ratio);
    };

    if (imagesCache[frame.id]) {
      render(imagesCache[frame.id]);
    } else {
      const img = new Image();
      img.onload = () => render(img);
      img.src = frame.url;
    }
  }, [frames, imagesCache]);

  useEffect(() => {
    drawFrame(currentFrameIndex, previewCanvasRef.current);
  }, [currentFrameIndex, frames, drawFrame]);

  // Video Export logic
  const exportVideo = async () => {
    if (frames.length === 0) return;
    setIsExporting(true);
    setExportProgress(0);

    const canvas = exportCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    // Set canvas size to standard 1080p
    canvas.width = 1920;
    canvas.height = 1080;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Determine best mime type
    let mimeType = 'video/webm;codecs=vp9';
    let extension = 'webm';

    if (format === 'mp4') {
      if (MediaRecorder.isTypeSupported('video/mp4;codecs=h264')) {
        mimeType = 'video/mp4;codecs=h264';
        extension = 'mp4';
      } else if (MediaRecorder.isTypeSupported('video/mp4')) {
        mimeType = 'video/mp4';
        extension = 'mp4';
      }
    } else if (format === 'mov') {
      if (MediaRecorder.isTypeSupported('video/quicktime')) {
        mimeType = 'video/quicktime';
        extension = 'mov';
      } else if (MediaRecorder.isTypeSupported('video/mp4')) {
        mimeType = 'video/mp4';
        extension = 'mov';
      }
    }

    const stream = canvas.captureStream(fps);
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 50000000 // 50 Mbps for maximum quality
    });

    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `stop-motion-animation.${extension}`;
      a.click();
      setIsExporting(false);
    };

    // Pre-load all images for export to ensure no stuttering
    const loadedImages: HTMLImageElement[] = [];
    for (let i = 0; i < frames.length; i++) {
      setExportProgress(Math.round((i / frames.length) * 20)); // First 20% for pre-loading
      const img = await new Promise<HTMLImageElement>((resolve) => {
        if (imagesCache[frames[i].id]) {
          resolve(imagesCache[frames[i].id]);
        } else {
          const img = new Image();
          img.onload = () => resolve(img);
          img.src = frames[i].url;
        }
      });
      loadedImages.push(img);
    }

    // Draw first frame before starting to ensure the recorder sees it immediately
    const firstImg = loadedImages[0];
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const firstRatio = Math.min(canvas.width / firstImg.width, canvas.height / firstImg.height);
    const firstX = (canvas.width - firstImg.width * firstRatio) / 2;
    const firstY = (canvas.height - firstImg.height * firstRatio) / 2;
    ctx.drawImage(firstImg, firstX, firstY, firstImg.width * firstRatio, firstImg.height * firstRatio);

    recorder.start();

    const frameDuration = 1000 / fps;
    const startTime = performance.now();

    for (let i = 0; i < frames.length; i++) {
      if (i > 0) {
        const img = loadedImages[i];
        ctx.fillStyle = 'black';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const ratio = Math.min(canvas.width / img.width, canvas.height / img.height);
        const x = (canvas.width - img.width * ratio) / 2;
        const y = (canvas.height - img.height * ratio) / 2;
        ctx.drawImage(img, x, y, img.width * ratio, img.height * ratio);
      }

      setExportProgress(20 + Math.round(((i + 1) / frames.length) * 80));
      
      // Wait until the exact time for the next frame to ensure strict FPS
      const nextFrameTime = startTime + ((i + 1) * frameDuration);
      while (performance.now() < nextFrameTime) {
        await new Promise(r => setTimeout(r, 1));
      }
    }

    recorder.stop();
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden animate-fade-in flex flex-col min-h-[550px] md:h-[calc(100dvh-12rem)]">
      <div className="p-4 sm:p-6 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-r from-rose-50 to-white dark:from-rose-950/30 dark:to-slate-900 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shrink-0">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Film className="text-rose-500 dark:text-rose-400" />
            こまどりアニメ作成
          </h2>
          <p className="text-slate-500 dark:text-slate-400 mt-1 text-xs sm:text-sm">
            写真を並べて、自分だけのストップモーションアニメーションを作ろう。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto">
          <div className="flex items-center gap-2 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm relative">
            <Film size={16} className="text-slate-400 dark:text-slate-500" />
            <span className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300">形式:</span>
            <select 
              value={format} 
              onChange={(e) => setFormat(e.target.value as any)}
              className={`text-xs sm:text-sm font-bold outline-none bg-transparent ${formatSupported ? 'text-indigo-600 dark:text-indigo-400' : 'text-amber-500'}`}
            >
              <option value="webm" className="dark:bg-slate-900">WebM</option>
              <option value="mp4" className="dark:bg-slate-900">MP4</option>
              <option value="mov" className="dark:bg-slate-900">MOV</option>
            </select>
            {!formatSupported && (
              <div className="absolute -top-10 left-0 bg-amber-500 text-white text-[10px] px-2 py-1 rounded-md whitespace-nowrap shadow-lg z-20">
                ブラウザが{format.toUpperCase()}形式をサポートしていません。WebMで保存されます。
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
            <Clock size={16} className="text-slate-400 dark:text-slate-500" />
            <span className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300">FPS:</span>
            <input 
              type="number" 
              min="1" 
              max="60" 
              value={fps} 
              onChange={(e) => setFps(Number(e.target.value))}
              className="w-10 sm:w-12 text-center text-xs sm:text-sm font-bold tabular-nums outline-none bg-transparent text-indigo-600 dark:text-indigo-400"
            />
          </div>
          <button
            onClick={exportVideo}
            disabled={frames.length === 0 || isExporting}
            className="flex-1 md:flex-initial flex items-center justify-center gap-2 px-4 sm:px-6 py-2 sm:py-2.5 bg-rose-500 text-white rounded-xl font-bold hover:bg-rose-600 transition-all shadow-md sm:shadow-lg shadow-rose-200 dark:shadow-rose-950/40 disabled:bg-slate-300 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 disabled:shadow-none text-xs sm:text-sm tabular-nums"
          >
            {isExporting ? (
              <>
                <RefreshCw className="animate-spin" size={16} />
                書き出し中 ({exportProgress}%)
              </>
            ) : (
              <>
                <Download size={16} />
                動画として保存
              </>
            )}
          </button>
        </div>
      </div>

      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Preview Area */}
        <div className="flex-1 bg-slate-900 dark:bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-8 relative min-h-[260px] sm:min-h-[300px]">
          <div className="w-full max-w-4xl aspect-video bg-black rounded-2xl shadow-2xl overflow-hidden relative group">
            <canvas 
              ref={previewCanvasRef} 
              width={1920} 
              height={1080} 
              className="w-full h-full object-contain"
            />
            
            {frames.length === 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500 gap-3 sm:gap-4 p-4 text-center">
                <ImageIcon size={48} className="opacity-20" />
                <p className="text-xs sm:text-sm font-medium">タイムラインの「＋」から写真を追加してください</p>
              </div>
            )}

            <div className="absolute bottom-3 sm:bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-3 sm:gap-4 bg-black/60 backdrop-blur-md px-4 sm:px-6 py-2 sm:py-3 rounded-2xl opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
              <button 
                onClick={() => frames.length > 0 && setCurrentFrameIndex(prev => (prev - 1 + frames.length) % frames.length)}
                className="p-1.5 sm:p-2 text-white hover:bg-white/20 rounded-lg transition-colors"
                aria-label="前のフレーム"
              >
                <MoveUp className="-rotate-90" size={18} />
              </button>
              <button 
                onClick={isPlaying ? stopPlayback : startPlayback}
                className="w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center bg-rose-500 text-white rounded-full hover:scale-105 transition-transform"
                aria-label={isPlaying ? '一時停止' : '再生'}
              >
                {isPlaying ? <Pause fill="currentColor" size={18} /> : <Play fill="currentColor" size={18} className="ml-0.5" />}
              </button>
              <button 
                onClick={() => frames.length > 0 && setCurrentFrameIndex(prev => (prev + 1) % frames.length)}
                className="p-1.5 sm:p-2 text-white hover:bg-white/20 rounded-lg transition-colors"
                aria-label="次のフレーム"
              >
                <MoveDown className="-rotate-90" size={18} />
              </button>
            </div>
          </div>
          
          <div className="mt-3 sm:mt-6 text-slate-400 text-xs sm:text-sm font-medium tabular-nums">
            フレーム: {frames.length > 0 ? currentFrameIndex + 1 : 0} / {frames.length}
          </div>

          {/* Hidden canvas for exporting */}
          <canvas ref={exportCanvasRef} className="hidden" />
        </div>

        {/* Timeline / Frame List */}
        <div className="w-full md:w-80 border-t md:border-t-0 md:border-l border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 flex flex-col max-h-64 md:max-h-none shrink-0">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
            <h3 className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <Layers size={18} className="text-slate-400 dark:text-slate-500" />
              タイムライン
            </h3>
            <label className="cursor-pointer p-2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors" title="写真を追加">
              <Plus size={18} />
              <input type="file" multiple accept="image/*" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>

          <div 
            className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5 sm:space-y-3"
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDrop}
          >
            <AnimatePresence>
              {frames.map((frame, index) => (
                <motion.div 
                  key={frame.id}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className={`
                    flex items-center gap-3 p-2 rounded-xl border transition-all group cursor-pointer
                    ${currentFrameIndex === index
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-500/50 ring-2 ring-rose-100 dark:ring-rose-500/20'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'}
                  `}
                  onClick={() => setCurrentFrameIndex(index)}
                >
                  <div className="w-16 h-12 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700">
                    <img src={frame.url} alt={`Frame ${index}`} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-tighter tabular-nums">Frame {index + 1}</div>
                    <div className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">{frame.file.name}</div>
                  </div>
                  <div className="flex flex-col gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                    <button 
                      onClick={(e) => { e.stopPropagation(); moveFrame(index, 'up'); }}
                      className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-400 hover:text-indigo-500 dark:hover:text-indigo-400"
                      aria-label="上へ移動"
                    >
                      <MoveUp size={14} />
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); moveFrame(index, 'down'); }}
                      className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-400 hover:text-indigo-500 dark:hover:text-indigo-400"
                      aria-label="下へ移動"
                    >
                      <MoveDown size={14} />
                    </button>
                  </div>
                  <button 
                    onClick={(e) => { e.stopPropagation(); removeFrame(frame.id); }}
                    className="p-1.5 text-slate-300 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-all"
                    aria-label="削除"
                  >
                    <Trash2 size={16} />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>

            {frames.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 sm:p-8 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                <Upload size={32} className="text-slate-300 dark:text-slate-600 mb-3 sm:mb-4" />
                <p className="text-xs sm:text-sm text-slate-400 dark:text-slate-500 font-medium">
                  写真をドラッグ＆ドロップ<br/>または追加ボタンから
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default StopMotionCreator;
