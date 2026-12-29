import type { PageDimension } from '../features/pdf-core/virtualLayout';
import type { SearchMatch } from '../features/pdf-core/textSearch';
import type {
  AnnotationItem,
  DocHistorySnapshot,
  EditElement,
  EditorSubTool,
  RedactionRect,
} from '../features/editor/editorTypes';

export type ActiveWorkspaceTab = 'home' | 'tools' | { kind: 'document'; id: string };

export type DocumentStatus = 'loading' | 'password-required' | 'ready' | 'error';

export type FitMode = 'manual' | 'fit-width' | 'fit-page';

export type ToolMode = 'select' | 'hand';

export type LeftRailTab = 'thumbnails' | 'bookmarks' | 'attachments' | 'comments' | 'forms' | null;

export type ActiveModalType =
  | null
  | 'create-pdf'
  | 'combine-files'
  | 'organize-pages'
  | 'sign'
  | 'protect'
  | 'ocr'
  | 'export';

export interface PdfOutlineNode {
  id: string;
  title: string;
  pageNumber: number | null;
  children: PdfOutlineNode[];
}

export interface PdfAttachmentItem {
  id: string;
  filename: string;
  description: string;
  size: number | null;
}

export interface FindState {
  open: boolean;
  query: string;
  caseSensitive: boolean;
  searching: boolean;
  progress: number; // 0..1
  matches: SearchMatch[];
  activeMatchIndex: number;
}

export interface DocumentTabState {
  id: string;
  name: string;
  fileSize: number;
  status: DocumentStatus;
  errorMessage: string | null;
  passwordIncorrect: boolean;
  numPages: number;
  pageDimensions: PageDimension[];
  currentPage: number;
  scrollTop: number;
  zoom: number;
  fitMode: FitMode;
  rotation: number; // 0 | 90 | 180 | 270
  toolMode: ToolMode;
  outline: PdfOutlineNode[];
  attachments: PdfAttachmentItem[];
  outlineLoaded: boolean;
  attachmentsLoaded: boolean;
  find: FindState;
  scrollRequestId: number;
  scrollTargetPage: number | null;
  scrollTargetTop: number | null;
  // Step 3–8 editing state (undo/redo + dirty tracking)
  annotations: AnnotationItem[];
  edits: EditElement[];
  redactions: RedactionRect[];
  formValues: Record<string, string | boolean | string[]>;
  flattenOnSave: boolean;
  undoStack: DocHistorySnapshot[];
  redoStack: DocHistorySnapshot[];
  dirty: boolean;
  selectedOverlayId: string | null;
  editorSubTool: EditorSubTool;
  editorColor: string;
  editorStrokeWidth: number;
  editorFontSize: number;
  pendingSignatureDataUrl: string | null;
  customFontName: string | null;
}

export interface SettingsState {
  defaultFitMode: FitMode;
  openToolsPanelOnStart: boolean;
  pageGap: 'compact' | 'normal';
  smoothScrollOnJump: boolean;
}

export interface AppState {
  activeTab: ActiveWorkspaceTab;
  documents: DocumentTabState[];
  leftRailTab: LeftRailTab;
  rightPanelOpen: boolean;
  toolsSearchQuery: string;
  helpOpen: boolean;
  settingsOpen: boolean;
  activeModal: ActiveModalType;
  settings: SettingsState;
  noticeMessage: string | null;
  noticeTone: 'error' | 'info' | 'success';
}

export const DEFAULT_SETTINGS: SettingsState = {
  defaultFitMode: 'fit-width',
  openToolsPanelOnStart: true,
  pageGap: 'normal',
  smoothScrollOnJump: false,
};

export function createInitialFindState(): FindState {
  return {
    open: false,
    query: '',
    caseSensitive: false,
    searching: false,
    progress: 0,
    matches: [],
    activeMatchIndex: -1,
  };
}
