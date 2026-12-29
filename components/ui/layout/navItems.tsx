import React from 'react';
import { ToolType, ToolCategory } from '../../../types';

export const BrandIcon: React.FC<{ size?: number; className?: string }> = ({
  size = 24,
  className = '',
}) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
    <rect x="4" y="4" width="16" height="16" rx="4" transform="rotate(-10 12 12)" className="fill-indigo-500" />
    <rect x="4" y="4" width="16" height="16" rx="4" transform="rotate(10 12 12)" className="fill-blue-600" />
    <path d="M12 8L13.5 11L16.5 12L13.5 13L12 16L10.5 13L7.5 12L10.5 11L12 8Z" className="fill-white" />
  </svg>
);

export const NAV_ITEMS = [
  {
    id: ToolType.HOME,
    label: 'ホーム',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
    color: 'text-indigo-600 dark:text-indigo-400',
    category: ToolCategory.GENERAL,
  },
  {
    id: ToolType.RADIUS_MEASURER,
    label: '目視半径測定機',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="M16 3a6 6 0 0 1 5 5"/></svg>,
    color: 'text-emerald-600 dark:text-emerald-400',
    category: ToolCategory.GENERAL,
  },
  {
    id: ToolType.CALENDAR,
    label: 'シンプルカレンダー',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>,
    color: 'text-violet-500 dark:text-violet-400',
    category: ToolCategory.SCHOOL,
  },
  {
    id: ToolType.TIME_MANAGER,
    label: '時間管理ツール',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>,
    color: 'text-teal-500 dark:text-teal-400',
    category: ToolCategory.SCHOOL,
  },
  {
    id: ToolType.MICROWAVE,
    label: 'レンジ計算機',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="14" x="3" y="4" rx="2" ry="2"/><line x1="16.95" x2="16.95" y1="9" y2="9.01"/><path d="M14 18v6"/><path d="M10 18v6"/><path d="M6 13h12"/></svg>,
    color: 'text-orange-500 dark:text-orange-400',
    category: ToolCategory.GENERAL,
  },
  {
    id: ToolType.GITHUB_SYNC_GENERATOR,
    label: 'GitHub同期ツール',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/></svg>,
    color: 'text-slate-800 dark:text-slate-200',
    category: ToolCategory.TECH,
  },
  {
    id: ToolType.MATH_DRILL,
    label: '100マス計算',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><path d="M8 7h6"/><path d="M11 5v4"/><path d="M8 12h6"/></svg>,
    color: 'text-cyan-500 dark:text-cyan-400',
    category: ToolCategory.SCHOOL,
  },
  {
    id: ToolType.SEAT_CHANGE,
    label: '席替えお助け',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10h18"/><path d="M5 10v11"/><path d="M19 10v11"/><path d="M14 10v11"/><path d="M14 14h5"/></svg>,
    color: 'text-lime-600 dark:text-lime-400',
    category: ToolCategory.SCHOOL,
  },
  {
    id: ToolType.DRIVE_CONVERTER,
    label: 'Google Drive URL変換',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>,
    color: 'text-blue-500 dark:text-blue-400',
    category: ToolCategory.TECH,
  },
  {
    id: ToolType.SQLITE_MANAGER,
    label: 'SQLiteビューアー',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>,
    color: 'text-emerald-600 dark:text-emerald-400',
    category: ToolCategory.TECH,
  },
  {
    id: ToolType.IMAGE_EDITOR,
    label: '画像エディター',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>,
    color: 'text-pink-500 dark:text-pink-400',
    category: ToolCategory.TECH,
  },
  {
    id: ToolType.SVG_EDITOR,
    label: 'SVGエディター',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>,
    color: 'text-amber-500 dark:text-amber-400',
    category: ToolCategory.TECH,
  },
  {
    id: ToolType.SVG_TO_PNG,
    label: 'SVG-PNG変換',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><path d="M5 12h14"/><path d="m15 8 4 4-4 4"/></svg>,
    color: 'text-orange-600 dark:text-orange-400',
    category: ToolCategory.TECH,
  },
  {
    id: ToolType.PNG_TO_ICO,
    label: 'favicon作成',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3h12l4 4v14H2V7l4-4z"/><path d="M12 13v5"/><path d="m9 15 3 3 3-3"/><path d="M12 3v4"/><path d="M18 3v4"/><path d="M6 3v4"/></svg>,
    color: 'text-indigo-700 dark:text-indigo-400',
    category: ToolCategory.TECH,
  },
  {
    id: ToolType.COLOR_PALETTE,
    label: 'カラーパレット',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>,
    color: 'text-purple-500 dark:text-purple-400',
    category: ToolCategory.GENERAL,
  },
  {
    id: ToolType.KANJI_PRACTICE,
    label: '漢字練習帳作成',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>,
    color: 'text-red-600 dark:text-red-400',
    category: ToolCategory.SCHOOL,
  },
  {
    id: ToolType.PDF_EDITOR,
    label: 'PDF万能エディター',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="M5 12h14"/><path d="M5 15h14"/><path d="M5 18h14"/><path d="M9 9h1"/></svg>,
    color: 'text-red-500 dark:text-red-400',
    category: ToolCategory.GENERAL,
  },
  {
    id: ToolType.STOP_MOTION,
    label: 'こまどりアニメ作成',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M17 3v18"/><path d="M3 7h4"/><path d="M3 12h4"/><path d="M3 17h4"/><path d="M17 7h4"/><path d="M17 12h4"/><path d="M17 17h4"/></svg>,
    color: 'text-rose-500 dark:text-rose-400',
    category: ToolCategory.GENERAL,
  },
  {
    id: ToolType.SEQUENCE_GENERATOR,
    label: '連番画像メーカー',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H7"/><path d="M12 2v20"/></svg>,
    color: 'text-indigo-500 dark:text-indigo-400',
    category: ToolCategory.GENERAL,
  },
  {
    id: ToolType.MIDI_PIANO,
    label: 'MIDIピアノ再生',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="M6 4v7"/><path d="M10 4v7"/><path d="M14 4v7"/><path d="M18 4v7"/><path d="M8 11v9"/><path d="M12 11v9"/><path d="M16 11v9"/></svg>,
    color: 'text-emerald-600 dark:text-emerald-400',
    category: ToolCategory.GENERAL,
  },
  {
    id: ToolType.MIDI_TO_TEXT,
    label: 'MIDIテキスト変換',
    icon: <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>,
    color: 'text-indigo-600 dark:text-indigo-400',
    category: ToolCategory.TECH,
  },
];
