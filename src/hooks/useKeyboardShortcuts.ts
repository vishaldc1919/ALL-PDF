import { useEffect } from 'react';
import { useAppStore } from '../store/StoreContext';
import {
  computeFitWidthScale,
  nextZoomStep,
} from '../features/pdf-core/virtualLayout';
import { useDocumentOpener } from '../features/pdf-core/useDocumentOpener';

export function useKeyboardShortcuts(viewportSize: { width: number; height: number }) {
  const { state, activeDocument, dispatch } = useAppStore();
  const { openViaDialog } = useDocumentOpener();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const target = e.target as HTMLElement | null;
      const inTextInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      // Ctrl+O: Open PDF(s)
      if (mod && (e.key === 'o' || e.key === 'O')) {
        e.preventDefault();
        void openViaDialog();
        return;
      }

      // Ctrl+F: Find in active ready document
      if (mod && (e.key === 'f' || e.key === 'F')) {
        if (activeDocument && activeDocument.status === 'ready') {
          e.preventDefault();
          dispatch({ type: 'SET_FIND_OPEN', id: activeDocument.id, open: true });
        }
        return;
      }

      // Ctrl+S: Save active ready document
      if (mod && (e.key === 's' || e.key === 'S')) {
        if (activeDocument && activeDocument.status === 'ready') {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('folio:save-document'));
        }
        return;
      }

      // Escape: close dialogs, active tool mode, or find bar
      if (e.key === 'Escape') {
        if (state.activeModal) {
          dispatch({ type: 'SET_ACTIVE_MODAL', modal: null });
          return;
        }
        if (state.helpOpen) {
          dispatch({ type: 'SET_HELP_OPEN', open: false });
          return;
        }
        if (state.settingsOpen) {
          dispatch({ type: 'SET_SETTINGS_OPEN', open: false });
          return;
        }
        if (activeDocument?.editorSubTool && activeDocument.editorSubTool !== 'none') {
          dispatch({ type: 'SET_EDITOR_SUB_TOOL', id: activeDocument.id, tool: 'none' });
          return;
        }
        if (activeDocument?.find.open) {
          dispatch({ type: 'SET_FIND_OPEN', id: activeDocument.id, open: false });
          return;
        }
      }

      if (!activeDocument || activeDocument.status !== 'ready') return;

      // Ctrl+Z: Undo (when not editing text input)
      if (mod && !e.shiftKey && (e.key === 'z' || e.key === 'Z') && !inTextInput) {
        if (activeDocument.undoStack.length > 0) {
          e.preventDefault();
          dispatch({ type: 'UNDO_DOC', id: activeDocument.id });
        }
        return;
      }

      // Ctrl+Y or Ctrl+Shift+Z: Redo (when not editing text input)
      if (
        !inTextInput &&
        ((mod && (e.key === 'y' || e.key === 'Y')) ||
          (mod && e.shiftKey && (e.key === 'z' || e.key === 'Z')))
      ) {
        if (activeDocument.redoStack.length > 0) {
          e.preventDefault();
          dispatch({ type: 'REDO_DOC', id: activeDocument.id });
        }
        return;
      }

      // Delete / Backspace: delete selected overlay when not typing in an input
      if (
        !inTextInput &&
        !mod &&
        (e.key === 'Delete' || e.key === 'Backspace') &&
        activeDocument.selectedOverlayId
      ) {
        e.preventDefault();
        dispatch({ type: 'DELETE_SELECTED_OVERLAY', id: activeDocument.id });
        return;
      }

      // Ctrl++ / Ctrl+=: Zoom in
      if (mod && (e.key === '+' || e.key === '=')) {
        e.preventDefault();
        dispatch({
          type: 'SET_ZOOM',
          id: activeDocument.id,
          zoom: nextZoomStep(activeDocument.zoom, 'in'),
          fitMode: 'manual',
        });
        return;
      }

      // Ctrl+- / Ctrl+_: Zoom out
      if (mod && (e.key === '-' || e.key === '_')) {
        e.preventDefault();
        dispatch({
          type: 'SET_ZOOM',
          id: activeDocument.id,
          zoom: nextZoomStep(activeDocument.zoom, 'out'),
          fitMode: 'manual',
        });
        return;
      }

      // Ctrl+0: Reset zoom to Fit width
      if (mod && e.key === '0') {
        e.preventDefault();
        const dim = activeDocument.pageDimensions[activeDocument.currentPage - 1] ?? {
          width: 612,
          height: 792,
        };
        const scale = computeFitWidthScale(dim, activeDocument.rotation, viewportSize.width);
        dispatch({
          type: 'SET_FIT_MODE',
          id: activeDocument.id,
          fitMode: 'fit-width',
          computedZoom: scale,
        });
        return;
      }

      // Page Up / Page Down: jump previous / next page when not typing in inputs
      if (!inTextInput && !mod && !e.altKey) {
        if (e.key === 'PageDown') {
          e.preventDefault();
          if (activeDocument.currentPage < activeDocument.numPages) {
            dispatch({
              type: 'REQUEST_JUMP_TO_PAGE',
              id: activeDocument.id,
              page: activeDocument.currentPage + 1,
            });
          }
          return;
        }
        if (e.key === 'PageUp') {
          e.preventDefault();
          if (activeDocument.currentPage > 1) {
            dispatch({
              type: 'REQUEST_JUMP_TO_PAGE',
              id: activeDocument.id,
              page: activeDocument.currentPage - 1,
            });
          }
          return;
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    state.activeModal,
    state.helpOpen,
    state.settingsOpen,
    activeDocument,
    viewportSize.width,
    openViaDialog,
    dispatch,
  ]);
}
