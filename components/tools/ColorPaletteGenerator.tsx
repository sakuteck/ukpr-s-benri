import React, { useState, useEffect } from 'react';

interface Color {
  hex: string;
  locked: boolean;
}

const ColorPaletteGenerator: React.FC = () => {
  const [palette, setPalette] = useState<Color[]>([]);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const generateRandomColor = (): string => {
    const letters = '0123456789ABCDEF';
    let color = '#';
    for (let i = 0; i < 6; i++) {
      color += letters[Math.floor(Math.random() * 16)];
    }
    return color;
  };

  const generatePalette = () => {
    setPalette(prev => {
      const newPalette = [];
      for (let i = 0; i < 5; i++) {
        if (prev[i] && prev[i].locked) {
          newPalette.push(prev[i]);
        } else {
          newPalette.push({ hex: generateRandomColor(), locked: false });
        }
      }
      return newPalette;
    });
  };

  useEffect(() => {
    generatePalette();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.code === 'Space' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'BUTTON') {
        e.preventDefault();
        generatePalette();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleLock = (index: number) => {
    setPalette(prev => prev.map((c, i) => i === index ? { ...c, locked: !c.locked } : c));
  };

  const copyToClipboard = (hex: string) => {
    navigator.clipboard.writeText(hex);
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(prev => (prev === hex ? null : prev)), 1500);
  };

  return (
    <div className="animate-fade-in-up flex flex-col">
       <div className="text-center mb-6 sm:mb-8 shrink-0">
        <h2 className="text-2xl sm:text-3xl font-bold text-slate-800 dark:text-slate-100 mb-2 flex items-center justify-center gap-3">
          カラーパレット
          <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-purple-500"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>
        </h2>
        <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
          スペースキーまたはボタンで新しい配色パターンを生成します。
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-3 sm:gap-4 min-h-[440px] md:h-96 w-full mb-8">
        {palette.map((color, index) => (
          <div 
            key={index} 
            className="flex-1 rounded-2xl shadow-lg border border-black/5 dark:border-white/10 relative group transition-all duration-300 flex flex-row md:flex-col items-center md:items-stretch justify-between md:justify-end p-4 overflow-hidden min-h-[84px] md:min-h-0"
            style={{ backgroundColor: color.hex }}
          >
             {/* Hover overlay */}
             <div className="absolute inset-0 bg-black/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
             
             <h3 className="relative z-10 md:order-2 text-center font-mono font-bold text-white/95 text-base sm:text-xl tracking-wider uppercase drop-shadow-md bg-black/25 rounded-lg px-3 py-1.5 sm:py-2 backdrop-blur-sm md:mx-1">
               {color.hex}
             </h3>

             {/* Controls */}
             <div className="relative z-10 md:order-1 flex flex-row md:flex-col items-center justify-center gap-2.5 sm:gap-4 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all translate-y-0 md:translate-y-4 md:group-hover:translate-y-0 md:mb-auto md:mt-auto py-1">
               <button 
                 onClick={() => copyToClipboard(color.hex)}
                 className="text-white text-xs sm:text-sm bg-black/35 backdrop-blur-md px-4 sm:px-6 py-1.5 sm:py-2 rounded-full font-bold hover:bg-black/55 transition-colors shadow-sm"
               >
                 {copiedHex === color.hex ? 'Copied!' : 'Copy'}
               </button>
               <button 
                 onClick={() => toggleLock(index)}
                 className={`p-2 sm:p-3 rounded-full backdrop-blur-md transition-colors shadow-sm ${color.locked ? 'bg-white/95 text-purple-600' : 'bg-black/35 text-white hover:bg-black/55'}`}
                 title={color.locked ? "固定解除" : "色を固定"}
               >
                 {color.locked ? (
                   <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                 ) : (
                   <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>
                 )}
               </button>
             </div>
          </div>
        ))}
      </div>

      <div className="text-center">
        <button 
          onClick={generatePalette}
          className="bg-slate-800 dark:bg-purple-600 text-white px-8 sm:px-10 py-3.5 sm:py-4 rounded-full font-bold shadow-lg hover:bg-slate-700 dark:hover:bg-purple-500 active:scale-95 transition-all inline-flex items-center gap-2"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 21h5v-5"/></svg>
          新しい配色を生成 (Space)
        </button>
      </div>
    </div>
  );
};

export default ColorPaletteGenerator;