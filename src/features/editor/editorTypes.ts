import type { NormalizedPoint, NormalizedRect } from '../pdf-core/pdfEditorMath';

export type AnnotationKind =
  | 'highlight'
  | 'underline'
  | 'strikethrough'
  | 'note'
  | 'ink'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'textbox';

export interface AnnotationItem {
  id: string;
  pageNumber: number; // 1-based
  kind: AnnotationKind;
  rect: NormalizedRect;
  points?: NormalizedPoint[]; // ink strokes or line start/end
  color: string; // hex
  opacity: number; // 0..1
  strokeWidth: number; // px at scale 1
  text: string;
  author: string;
  createdAt: number;
}

export type EditElementKind = 'text' | 'image' | 'cover-text' | 'signature';

export interface EditElement {
  id: string;
  pageNumber: number; // 1-based
  kind: EditElementKind;
  rect: NormalizedRect;
  text?: string;
  fontSize?: number; // PDF points
  color?: string;
  bold?: boolean;
  imageDataUrl?: string; // PNG/JPG data URL for image & signature
  imageMime?: 'image/png' | 'image/jpeg';
}

export interface RedactionRect {
  id: string;
  pageNumber: number; // 1-based
  rect: NormalizedRect;
}

export interface DocHistorySnapshot {
  annotations: AnnotationItem[];
  edits: EditElement[];
  redactions: RedactionRect[];
}

export type EditorSubTool =
  | 'none'
  | 'highlight'
  | 'underline'
  | 'strikethrough'
  | 'note'
  | 'ink'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'textbox'
  | 'add-text'
  | 'cover-retype'
  | 'place-signature'
  | 'redact';

export const EDITOR_COLORS = [
  { name: 'Yellow', hex: '#FACC15' },
  { name: 'Indigo', hex: '#3F51B5' },
  { name: 'Green', hex: '#16A34A' },
  { name: 'Coral', hex: '#F97316' },
  { name: 'Crimson', hex: '#DC2626' },
  { name: 'Slate', hex: '#1E2028' },
] as const;

export function createEditorId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
