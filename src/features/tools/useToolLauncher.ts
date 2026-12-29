import { useCallback } from 'react';
import { useAppStore } from '../../store/StoreContext';
import type { ToolDescriptor } from './ToolsCatalog';

export function useToolLauncher() {
  const { activeDocument, dispatch } = useAppStore();

  const launchTool = useCallback(
    (toolId: ToolDescriptor['iconKey']) => {
      // Tools that work without an open document
      if (toolId === 'create') {
        dispatch({ type: 'SET_ACTIVE_MODAL', modal: 'create-pdf' });
        return;
      }
      if (toolId === 'combine') {
        dispatch({ type: 'SET_ACTIVE_MODAL', modal: 'combine-files' });
        return;
      }

      // All remaining tools act on the active ready PDF
      if (!activeDocument || activeDocument.status !== 'ready') {
        dispatch({
          type: 'SET_NOTICE',
          tone: 'info',
          message: 'Open a PDF document first to use this tool.',
        });
        return;
      }

      // Ensure user is viewing the active document tab
      dispatch({
        type: 'SET_ACTIVE_TAB',
        tab: { kind: 'document', id: activeDocument.id },
      });

      switch (toolId) {
        case 'comment':
          dispatch({ type: 'SET_EDITOR_SUB_TOOL', id: activeDocument.id, tool: 'highlight' });
          dispatch({ type: 'FORCE_LEFT_RAIL_TAB', tab: 'comments' });
          break;
        case 'edit':
          dispatch({ type: 'SET_EDITOR_SUB_TOOL', id: activeDocument.id, tool: 'add-text' });
          break;
        case 'sign':
          dispatch({ type: 'FORCE_LEFT_RAIL_TAB', tab: 'forms' });
          break;
        case 'organize':
          dispatch({ type: 'SET_ACTIVE_MODAL', modal: 'organize-pages' });
          break;
        case 'protect':
          dispatch({ type: 'SET_ACTIVE_MODAL', modal: 'protect' });
          break;
        case 'ocr':
          dispatch({ type: 'SET_ACTIVE_MODAL', modal: 'ocr' });
          break;
        case 'export':
          dispatch({ type: 'SET_ACTIVE_MODAL', modal: 'export' });
          break;
      }
    },
    [activeDocument, dispatch]
  );

  return { launchTool };
}
