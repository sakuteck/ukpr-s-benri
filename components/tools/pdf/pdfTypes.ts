export type EditorMode = 'view' | 'edit' | 'pages' | 'security' | 'ocr';
export type AnnotationType = 'text' | 'highlight' | 'rect' | 'signature';
export type OcrLang = 'jpn+eng' | 'jpn_vert' | 'eng';
export type OcrScope = 'current' | 'all';

export interface Annotation {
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

export interface PageInfo {
  index: number;
  rotation: number;
  thumbnail: string;
}
