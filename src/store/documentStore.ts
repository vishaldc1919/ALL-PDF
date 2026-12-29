import { clampZoom } from '../features/pdf-core/virtualLayout';
import type { PageDimension } from '../features/pdf-core/virtualLayout';
import { stepMatchIndex, type SearchMatch } from '../features/pdf-core/textSearch';
import type {
  AnnotationItem,
  DocHistorySnapshot,
  EditElement,
  EditorSubTool,
  RedactionRect,
} from '../features/editor/editorTypes';
import {
  DEFAULT_SETTINGS,
  createInitialFindState,
  type ActiveModalType,
  type ActiveWorkspaceTab,
  type AppState,
  type DocumentTabState,
  type FitMode,
  type LeftRailTab,
  type PdfAttachmentItem,
  type PdfOutlineNode,
  type SettingsState,
  type ToolMode,
} from './types';

export type AppAction =
  | { type: 'SET_ACTIVE_TAB'; tab: ActiveWorkspaceTab }
  | { type: 'OPEN_DOCUMENT_TAB'; id: string; name: string; fileSize: number }
  | {
      type: 'DOCUMENT_READY';
      id: string;
      numPages: number;
      pageDimensions: PageDimension[];
      initialZoom?: number;
    }
  | { type: 'DOCUMENT_PASSWORD_REQUIRED'; id: string; incorrect: boolean }
  | { type: 'DOCUMENT_LOADING'; id: string }
  | { type: 'DOCUMENT_ERROR'; id: string; message: string }
  | { type: 'CLOSE_DOCUMENT_TAB'; id: string }
  | { type: 'UPDATE_PAGE_DIMENSION'; id: string; pageNumber: number; dim: PageDimension }
  | { type: 'SET_CURRENT_PAGE'; id: string; page: number }
  | { type: 'SET_SCROLL_TOP'; id: string; scrollTop: number }
  | { type: 'REQUEST_JUMP_TO_PAGE'; id: string; page: number }
  | { type: 'REQUEST_SCROLL_TOP'; id: string; scrollTop: number }
  | { type: 'CLEAR_SCROLL_REQUEST'; id: string }
  | { type: 'SET_ZOOM'; id: string; zoom: number; fitMode?: FitMode }
  | { type: 'SET_FIT_MODE'; id: string; fitMode: FitMode; computedZoom?: number }
  | { type: 'ROTATE_VIEW'; id: string; delta: 90 | -90 }
  | { type: 'SET_TOOL_MODE'; id: string; toolMode: ToolMode }
  | { type: 'SET_OUTLINE'; id: string; outline: PdfOutlineNode[] }
  | { type: 'SET_ATTACHMENTS'; id: string; attachments: PdfAttachmentItem[] }
  | { type: 'SET_FIND_OPEN'; id: string; open: boolean }
  | { type: 'SET_FIND_QUERY'; id: string; query: string }
  | { type: 'TOGGLE_FIND_CASE_SENSITIVE'; id: string }
  | { type: 'SET_FIND_SEARCHING'; id: string; searching: boolean; progress: number }
  | { type: 'SET_FIND_RESULTS'; id: string; matches: SearchMatch[]; activeIndex: number }
  | { type: 'STEP_FIND_MATCH'; id: string; direction: 'next' | 'prev' }
  | { type: 'SET_LEFT_RAIL_TAB'; tab: LeftRailTab }
  | { type: 'FORCE_LEFT_RAIL_TAB'; tab: LeftRailTab }
  | { type: 'SET_RIGHT_PANEL_OPEN'; open: boolean }
  | { type: 'SET_TOOLS_SEARCH_QUERY'; query: string }
  | { type: 'SET_HELP_OPEN'; open: boolean }
  | { type: 'SET_SETTINGS_OPEN'; open: boolean }
  | { type: 'SET_ACTIVE_MODAL'; modal: ActiveModalType }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<SettingsState> }
  | { type: 'SET_NOTICE'; message: string | null; tone?: 'error' | 'info' | 'success' }
  // Editor actions
  | { type: 'SET_EDITOR_SUB_TOOL'; id: string; tool: EditorSubTool }
  | { type: 'SET_EDITOR_COLOR'; id: string; color: string }
  | { type: 'SET_EDITOR_STROKE_WIDTH'; id: string; width: number }
  | { type: 'SET_EDITOR_FONT_SIZE'; id: string; fontSize: number }
  | { type: 'SET_PENDING_SIGNATURE'; id: string; dataUrl: string | null }
  | { type: 'SET_CUSTOM_FONT_NAME'; id: string; name: string | null }
  | { type: 'SELECT_OVERLAY'; id: string; overlayId: string | null }
  | { type: 'ADD_ANNOTATION'; id: string; annotation: AnnotationItem }
  | { type: 'UPDATE_ANNOTATION'; id: string; annotationId: string; patch: Partial<AnnotationItem> }
  | { type: 'DELETE_ANNOTATION'; id: string; annotationId: string }
  | { type: 'ADD_EDIT_ELEMENT'; id: string; element: EditElement }
  | { type: 'UPDATE_EDIT_ELEMENT'; id: string; elementId: string; patch: Partial<EditElement> }
  | { type: 'DELETE_EDIT_ELEMENT'; id: string; elementId: string }
  | { type: 'ADD_REDACTION'; id: string; redaction: RedactionRect }
  | { type: 'DELETE_REDACTION'; id: string; redactionId: string }
  | { type: 'CLEAR_REDACTIONS'; id: string }
  | { type: 'DELETE_SELECTED_OVERLAY'; id: string }
  | { type: 'SET_FORM_VALUE'; id: string; fieldName: string; value: string | boolean | string[] }
  | { type: 'SET_FLATTEN_ON_SAVE'; id: string; flatten: boolean }
  | { type: 'UNDO_DOC'; id: string }
  | { type: 'REDO_DOC'; id: string }
  | { type: 'MARK_DOCUMENT_SAVED'; id: string; fileSize: number; newName?: string };

const MAX_UNDO_DEPTH = 40;

function takeSnapshot(doc: DocumentTabState): DocHistorySnapshot {
  return {
    annotations: doc.annotations.map((a) => ({ ...a, rect: { ...a.rect } })),
    edits: doc.edits.map((e) => ({ ...e, rect: { ...e.rect } })),
    redactions: doc.redactions.map((r) => ({ ...r, rect: { ...r.rect } })),
  };
}

function pushUndo(doc: DocumentTabState): DocHistorySnapshot[] {
  const next = [...doc.undoStack, takeSnapshot(doc)];
  return next.length > MAX_UNDO_DEPTH ? next.slice(next.length - MAX_UNDO_DEPTH) : next;
}

export function createInitialState(settings: SettingsState = DEFAULT_SETTINGS): AppState {
  return {
    activeTab: 'home',
    documents: [],
    leftRailTab: null,
    rightPanelOpen: settings.openToolsPanelOnStart,
    toolsSearchQuery: '',
    helpOpen: false,
    settingsOpen: false,
    activeModal: null,
    settings,
    noticeMessage: null,
    noticeTone: 'error',
  };
}

function updateDoc(
  state: AppState,
  id: string,
  updater: (doc: DocumentTabState) => DocumentTabState
): AppState {
  const index = state.documents.findIndex((d) => d.id === id);
  if (index === -1) return state;
  const next = state.documents.slice();
  next[index] = updater(state.documents[index]);
  return { ...state, documents: next };
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'SET_ACTIVE_TAB':
      return { ...state, activeTab: action.tab };

    case 'OPEN_DOCUMENT_TAB': {
      const existing = state.documents.find((d) => d.id === action.id);
      if (existing) {
        return { ...state, activeTab: { kind: 'document', id: existing.id } };
      }
      const newDoc: DocumentTabState = {
        id: action.id,
        name: action.name,
        fileSize: action.fileSize,
        status: 'loading',
        errorMessage: null,
        passwordIncorrect: false,
        numPages: 0,
        pageDimensions: [],
        currentPage: 1,
        scrollTop: 0,
        zoom: 1,
        fitMode: state.settings.defaultFitMode,
        rotation: 0,
        toolMode: 'select',
        outline: [],
        attachments: [],
        outlineLoaded: false,
        attachmentsLoaded: false,
        find: createInitialFindState(),
        scrollRequestId: 0,
        scrollTargetPage: null,
        scrollTargetTop: null,
        annotations: [],
        edits: [],
        redactions: [],
        formValues: {},
        flattenOnSave: false,
        undoStack: [],
        redoStack: [],
        dirty: false,
        selectedOverlayId: null,
        editorSubTool: 'none',
        editorColor: '#FACC15',
        editorStrokeWidth: 2,
        editorFontSize: 14,
        pendingSignatureDataUrl: null,
        customFontName: null,
      };
      return {
        ...state,
        documents: [...state.documents, newDoc],
        activeTab: { kind: 'document', id: newDoc.id },
        noticeMessage: null,
      };
    }

    case 'DOCUMENT_READY':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        status: 'ready',
        errorMessage: null,
        passwordIncorrect: false,
        numPages: action.numPages,
        pageDimensions: action.pageDimensions,
        currentPage: Math.min(doc.currentPage, action.numPages) || 1,
        zoom: action.initialZoom !== undefined ? clampZoom(action.initialZoom) : doc.zoom,
      }));

    case 'DOCUMENT_PASSWORD_REQUIRED':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        status: 'password-required',
        passwordIncorrect: action.incorrect,
        errorMessage: null,
      }));

    case 'DOCUMENT_LOADING':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        status: 'loading',
        errorMessage: null,
      }));

    case 'DOCUMENT_ERROR':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        status: 'error',
        errorMessage: action.message,
        passwordIncorrect: false,
      }));

    case 'CLOSE_DOCUMENT_TAB': {
      const idx = state.documents.findIndex((d) => d.id === action.id);
      if (idx === -1) return state;
      const nextDocs = state.documents.filter((d) => d.id !== action.id);
      let nextActive = state.activeTab;
      if (typeof state.activeTab === 'object' && state.activeTab.id === action.id) {
        if (nextDocs.length === 0) {
          nextActive = 'home';
        } else {
          const neighbor = nextDocs[Math.min(idx, nextDocs.length - 1)];
          nextActive = { kind: 'document', id: neighbor.id };
        }
      }
      return {
        ...state,
        documents: nextDocs,
        activeTab: nextActive,
      };
    }

    case 'UPDATE_PAGE_DIMENSION':
      return updateDoc(state, action.id, (doc) => {
        const idx = action.pageNumber - 1;
        if (idx < 0 || idx >= doc.pageDimensions.length) return doc;
        const cur = doc.pageDimensions[idx];
        if (
          Math.abs(cur.width - action.dim.width) < 0.5 &&
          Math.abs(cur.height - action.dim.height) < 0.5
        ) {
          return doc;
        }
        const nextDims = doc.pageDimensions.slice();
        nextDims[idx] = action.dim;
        return { ...doc, pageDimensions: nextDims };
      });

    case 'SET_CURRENT_PAGE':
      return updateDoc(state, action.id, (doc) => {
        const clamped = Math.max(1, Math.min(doc.numPages || 1, Math.round(action.page)));
        if (doc.currentPage === clamped) return doc;
        return { ...doc, currentPage: clamped };
      });

    case 'SET_SCROLL_TOP':
      return updateDoc(state, action.id, (doc) => {
        if (Math.abs(doc.scrollTop - action.scrollTop) < 1) return doc;
        return { ...doc, scrollTop: Math.max(0, action.scrollTop) };
      });

    case 'REQUEST_JUMP_TO_PAGE':
      return updateDoc(state, action.id, (doc) => {
        const clamped = Math.max(1, Math.min(doc.numPages || 1, Math.round(action.page)));
        return {
          ...doc,
          currentPage: clamped,
          scrollRequestId: doc.scrollRequestId + 1,
          scrollTargetPage: clamped,
          scrollTargetTop: null,
        };
      });

    case 'REQUEST_SCROLL_TOP':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        scrollRequestId: doc.scrollRequestId + 1,
        scrollTargetPage: null,
        scrollTargetTop: Math.max(0, action.scrollTop),
      }));

    case 'CLEAR_SCROLL_REQUEST':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        scrollTargetPage: null,
        scrollTargetTop: null,
      }));

    case 'SET_ZOOM':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        zoom: clampZoom(action.zoom),
        fitMode: action.fitMode ?? 'manual',
      }));

    case 'SET_FIT_MODE':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        fitMode: action.fitMode,
        zoom: action.computedZoom !== undefined ? clampZoom(action.computedZoom) : doc.zoom,
      }));

    case 'ROTATE_VIEW':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        rotation: ((doc.rotation + action.delta) % 360 + 360) % 360,
      }));

    case 'SET_TOOL_MODE':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        toolMode: action.toolMode,
        editorSubTool: 'none',
        selectedOverlayId: null,
      }));

    case 'SET_OUTLINE':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        outline: action.outline,
        outlineLoaded: true,
      }));

    case 'SET_ATTACHMENTS':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        attachments: action.attachments,
        attachmentsLoaded: true,
      }));

    case 'SET_FIND_OPEN':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        find: {
          ...doc.find,
          open: action.open,
        },
      }));

    case 'SET_FIND_QUERY':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        find: {
          ...doc.find,
          query: action.query,
          matches: action.query ? doc.find.matches : [],
          activeMatchIndex: action.query ? doc.find.activeMatchIndex : -1,
          searching: Boolean(action.query),
          progress: 0,
        },
      }));

    case 'TOGGLE_FIND_CASE_SENSITIVE':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        find: {
          ...doc.find,
          caseSensitive: !doc.find.caseSensitive,
          searching: Boolean(doc.find.query),
          progress: 0,
        },
      }));

    case 'SET_FIND_SEARCHING':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        find: {
          ...doc.find,
          searching: action.searching,
          progress: action.progress,
        },
      }));

    case 'SET_FIND_RESULTS':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        find: {
          ...doc.find,
          matches: action.matches,
          activeMatchIndex: action.activeIndex,
          searching: false,
          progress: 1,
        },
      }));

    case 'STEP_FIND_MATCH':
      return updateDoc(state, action.id, (doc) => {
        const nextIdx = stepMatchIndex(
          doc.find.activeMatchIndex,
          doc.find.matches.length,
          action.direction
        );
        if (nextIdx === -1) return doc;
        const match = doc.find.matches[nextIdx];
        return {
          ...doc,
          currentPage: match.pageNumber,
          scrollRequestId: doc.scrollRequestId + 1,
          scrollTargetPage: match.pageNumber,
          scrollTargetTop: null,
          find: {
            ...doc.find,
            activeMatchIndex: nextIdx,
          },
        };
      });

    case 'SET_LEFT_RAIL_TAB':
      return {
        ...state,
        leftRailTab: state.leftRailTab === action.tab ? null : action.tab,
      };

    case 'FORCE_LEFT_RAIL_TAB':
      return { ...state, leftRailTab: action.tab };

    case 'SET_RIGHT_PANEL_OPEN':
      return { ...state, rightPanelOpen: action.open };

    case 'SET_TOOLS_SEARCH_QUERY':
      return { ...state, toolsSearchQuery: action.query };

    case 'SET_HELP_OPEN':
      return { ...state, helpOpen: action.open };

    case 'SET_SETTINGS_OPEN':
      return { ...state, settingsOpen: action.open };

    case 'SET_ACTIVE_MODAL':
      return { ...state, activeModal: action.modal };

    case 'UPDATE_SETTINGS':
      return {
        ...state,
        settings: { ...state.settings, ...action.patch },
      };

    case 'SET_NOTICE':
      return {
        ...state,
        noticeMessage: action.message,
        noticeTone: action.tone ?? 'error',
      };

    case 'SET_EDITOR_SUB_TOOL':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        editorSubTool: action.tool,
        selectedOverlayId: action.tool === 'none' ? doc.selectedOverlayId : null,
      }));

    case 'SET_EDITOR_COLOR':
      return updateDoc(state, action.id, (doc) => ({ ...doc, editorColor: action.color }));

    case 'SET_EDITOR_STROKE_WIDTH':
      return updateDoc(state, action.id, (doc) => ({ ...doc, editorStrokeWidth: action.width }));

    case 'SET_EDITOR_FONT_SIZE':
      return updateDoc(state, action.id, (doc) => ({ ...doc, editorFontSize: action.fontSize }));

    case 'SET_PENDING_SIGNATURE':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        pendingSignatureDataUrl: action.dataUrl,
        editorSubTool: action.dataUrl ? 'place-signature' : 'none',
      }));

    case 'SET_CUSTOM_FONT_NAME':
      return updateDoc(state, action.id, (doc) => ({ ...doc, customFontName: action.name }));

    case 'SELECT_OVERLAY':
      return updateDoc(state, action.id, (doc) => ({ ...doc, selectedOverlayId: action.overlayId }));

    case 'ADD_ANNOTATION':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        undoStack: pushUndo(doc),
        redoStack: [],
        annotations: [...doc.annotations, action.annotation],
        selectedOverlayId: action.annotation.id,
        dirty: true,
      }));

    case 'UPDATE_ANNOTATION':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        undoStack: pushUndo(doc),
        redoStack: [],
        annotations: doc.annotations.map((a) =>
          a.id === action.annotationId ? { ...a, ...action.patch } : a
        ),
        dirty: true,
      }));

    case 'DELETE_ANNOTATION':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        undoStack: pushUndo(doc),
        redoStack: [],
        annotations: doc.annotations.filter((a) => a.id !== action.annotationId),
        selectedOverlayId:
          doc.selectedOverlayId === action.annotationId ? null : doc.selectedOverlayId,
        dirty: true,
      }));

    case 'ADD_EDIT_ELEMENT':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        undoStack: pushUndo(doc),
        redoStack: [],
        edits: [...doc.edits, action.element],
        selectedOverlayId: action.element.id,
        dirty: true,
      }));

    case 'UPDATE_EDIT_ELEMENT':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        undoStack: pushUndo(doc),
        redoStack: [],
        edits: doc.edits.map((el) =>
          el.id === action.elementId ? { ...el, ...action.patch } : el
        ),
        dirty: true,
      }));

    case 'DELETE_EDIT_ELEMENT':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        undoStack: pushUndo(doc),
        redoStack: [],
        edits: doc.edits.filter((el) => el.id !== action.elementId),
        selectedOverlayId:
          doc.selectedOverlayId === action.elementId ? null : doc.selectedOverlayId,
        dirty: true,
      }));

    case 'ADD_REDACTION':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        undoStack: pushUndo(doc),
        redoStack: [],
        redactions: [...doc.redactions, action.redaction],
        selectedOverlayId: action.redaction.id,
        dirty: true,
      }));

    case 'DELETE_REDACTION':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        undoStack: pushUndo(doc),
        redoStack: [],
        redactions: doc.redactions.filter((r) => r.id !== action.redactionId),
        selectedOverlayId:
          doc.selectedOverlayId === action.redactionId ? null : doc.selectedOverlayId,
        dirty: true,
      }));

    case 'CLEAR_REDACTIONS':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        undoStack: pushUndo(doc),
        redoStack: [],
        redactions: [],
        selectedOverlayId: null,
      }));

    case 'DELETE_SELECTED_OVERLAY':
      return updateDoc(state, action.id, (doc) => {
        if (!doc.selectedOverlayId) return doc;
        const target = doc.selectedOverlayId;
        const hasAnn = doc.annotations.some((a) => a.id === target);
        const hasEdit = doc.edits.some((e) => e.id === target);
        const hasRed = doc.redactions.some((r) => r.id === target);
        if (!hasAnn && !hasEdit && !hasRed) return doc;
        return {
          ...doc,
          undoStack: pushUndo(doc),
          redoStack: [],
          annotations: doc.annotations.filter((a) => a.id !== target),
          edits: doc.edits.filter((e) => e.id !== target),
          redactions: doc.redactions.filter((r) => r.id !== target),
          selectedOverlayId: null,
          dirty: true,
        };
      });

    case 'SET_FORM_VALUE':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        formValues: { ...doc.formValues, [action.fieldName]: action.value },
        dirty: true,
      }));

    case 'SET_FLATTEN_ON_SAVE':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        flattenOnSave: action.flatten,
      }));

    case 'UNDO_DOC':
      return updateDoc(state, action.id, (doc) => {
        if (doc.undoStack.length === 0) return doc;
        const prev = doc.undoStack[doc.undoStack.length - 1];
        return {
          ...doc,
          undoStack: doc.undoStack.slice(0, -1),
          redoStack: [...doc.redoStack, takeSnapshot(doc)],
          annotations: prev.annotations,
          edits: prev.edits,
          redactions: prev.redactions,
          selectedOverlayId: null,
          dirty: true,
        };
      });

    case 'REDO_DOC':
      return updateDoc(state, action.id, (doc) => {
        if (doc.redoStack.length === 0) return doc;
        const nextSnap = doc.redoStack[doc.redoStack.length - 1];
        return {
          ...doc,
          undoStack: [...doc.undoStack, takeSnapshot(doc)],
          redoStack: doc.redoStack.slice(0, -1),
          annotations: nextSnap.annotations,
          edits: nextSnap.edits,
          redactions: nextSnap.redactions,
          selectedOverlayId: null,
          dirty: true,
        };
      });

    case 'MARK_DOCUMENT_SAVED':
      return updateDoc(state, action.id, (doc) => ({
        ...doc,
        name: action.newName ?? doc.name,
        fileSize: action.fileSize,
        annotations: [],
        edits: [],
        redactions: [],
        undoStack: [],
        redoStack: [],
        dirty: false,
        selectedOverlayId: null,
        pendingSignatureDataUrl: null,
      }));

    default:
      return state;
  }
}

export function getActiveDocument(state: AppState): DocumentTabState | null {
  const activeTab = state.activeTab;
  if (typeof activeTab !== 'object') return null;
  return state.documents.find((d) => d.id === activeTab.id) ?? null;
}
