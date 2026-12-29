import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowAutofitHeight20Regular,
  ArrowAutofitWidth20Regular,
  ArrowRotateClockwise20Regular,
  ChevronDown20Regular,
  ChevronUp20Regular,
  Comment20Regular,
  Cursor20Regular,
  Delete20Regular,
  Edit20Regular,
  HandLeft20Regular,
  Highlight20Regular,
  Print20Regular,
  Save20Regular,
  Search20Regular,
  Signature20Regular,
  ZoomIn20Regular,
  ZoomOut20Regular,
} from '@fluentui/react-icons';
import { useAppStore } from '../../store/StoreContext';
import {
  ZOOM_PRESETS,
  computeFitPageScale,
  computeFitWidthScale,
  nextZoomStep,
} from '../pdf-core/virtualLayout';
import { getPdfSession, startLoadingPdf } from '../pdf-core/pdfService';
import { saveDocumentChanges } from '../editor/pdfSaveService';
import { platformService } from '../../platform/browserPlatform';
import { sanitizeFilename } from '../pdf-core/pdfValidation';

interface DocumentToolbarProps {
  viewportSize: { width: number; height: number };
}

function ToolbarDivider() {
  return <div className="mx-1 h-5 w-px shrink-0 bg-[#D6D9E2]" aria-hidden="true" />;
}

export function DocumentToolbar({ viewportSize }: DocumentToolbarProps) {
  const { activeDocument, dispatch } = useAppStore();
  const isReady = activeDocument?.status === 'ready';
  const [pageInput, setPageInput] = useState('1');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (activeDocument) {
      setPageInput(String(activeDocument.currentPage));
    } else {
      setPageInput('');
    }
  }, [activeDocument?.id, activeDocument?.currentPage]);

  const handleSave = useCallback(async () => {
    if (!activeDocument || !isReady || saving) return;
    const session = getPdfSession(activeDocument.id);
    if (!session) return;

    setSaving(true);
    try {
      const hasEdits =
        activeDocument.annotations.length > 0 ||
        activeDocument.edits.length > 0 ||
        Object.keys(activeDocument.formValues).length > 0 ||
        activeDocument.flattenOnSave;

      const bytesToSave = hasEdits
        ? await saveDocumentChanges(session.bytes, activeDocument, session.customFontBytes)
        : session.bytes;

      const safeName = sanitizeFilename(activeDocument.name);
      await platformService.saveFile({ suggestedName: safeName, bytes: bytesToSave });

      if (hasEdits) {
        // Reload session bytes so baked standard PDF annotations appear immediately inside pdf.js
        const id = activeDocument.id;
        dispatch({
          type: 'MARK_DOCUMENT_SAVED',
          id,
          fileSize: bytesToSave.byteLength,
          newName: safeName,
        });
        startLoadingPdf(id, safeName, bytesToSave, {
          onPasswordRequired: (incorrect) =>
            dispatch({ type: 'DOCUMENT_PASSWORD_REQUIRED', id, incorrect }),
          onReady: (numPages, pageDimensions) =>
            dispatch({ type: 'DOCUMENT_READY', id, numPages, pageDimensions }),
          onError: (message) => dispatch({ type: 'DOCUMENT_ERROR', id, message }),
          onOutline: (outline) => dispatch({ type: 'SET_OUTLINE', id, outline }),
          onAttachments: (attachments) => dispatch({ type: 'SET_ATTACHMENTS', id, attachments }),
        });
      }

      dispatch({
        type: 'SET_NOTICE',
        tone: 'success',
        message: hasEdits
          ? `Saved "${safeName}" with annotations and edits.`
          : `Downloaded a copy of "${safeName}".`,
      });
    } catch (err) {
      dispatch({
        type: 'SET_NOTICE',
        tone: 'error',
        message:
          err instanceof Error
            ? `Could not save PDF: ${err.message}`
            : 'Could not save PDF changes.',
      });
    } finally {
      setSaving(false);
    }
  }, [activeDocument, isReady, saving, dispatch]);

  useEffect(() => {
    const onSaveEvent = () => {
      void handleSave();
    };
    window.addEventListener('folio:save-document', onSaveEvent);
    return () => window.removeEventListener('folio:save-document', onSaveEvent);
  }, [handleSave]);

  const handlePageSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!activeDocument || !isReady) return;
    const parsed = parseInt(pageInput.trim(), 10);
    if (!Number.isNaN(parsed)) {
      const target = Math.max(1, Math.min(activeDocument.numPages, parsed));
      dispatch({ type: 'REQUEST_JUMP_TO_PAGE', id: activeDocument.id, page: target });
      setPageInput(String(target));
    } else {
      setPageInput(String(activeDocument.currentPage));
    }
  };

  const handlePrint = async () => {
    if (!activeDocument || !isReady) return;
    const session = getPdfSession(activeDocument.id);
    if (!session) return;
    const res = await platformService.printFile({
      name: activeDocument.name,
      bytes: session.bytes,
    });
    if (!res.printed && res.message) {
      dispatch({ type: 'SET_NOTICE', tone: 'error', message: res.message });
    }
  };

  const handleFitWidth = () => {
    if (!activeDocument || !isReady) return;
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
  };

  const handleFitPage = () => {
    if (!activeDocument || !isReady) return;
    const dim = activeDocument.pageDimensions[activeDocument.currentPage - 1] ?? {
      width: 612,
      height: 792,
    };
    const scale = computeFitPageScale(
      dim,
      activeDocument.rotation,
      viewportSize.width,
      viewportSize.height
    );
    dispatch({
      type: 'SET_FIT_MODE',
      id: activeDocument.id,
      fitMode: 'fit-page',
      computedZoom: scale,
    });
  };

  const zoomPercent = activeDocument ? Math.round(activeDocument.zoom * 100) : 100;
  const subTool = activeDocument?.editorSubTool ?? 'none';

  return (
    <div
      role="toolbar"
      aria-label="Document toolbar"
      className="no-print flex h-10 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-[#D6D9E2] bg-white px-2"
    >
      {/* Save, Print, Find */}
      <button
        type="button"
        disabled={!isReady || saving}
        onClick={() => void handleSave()}
        aria-label="Save"
        title={activeDocument?.dirty ? 'Save changes (Ctrl+S)' : 'Save PDF copy (Ctrl+S)'}
        className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
          !isReady
            ? 'cursor-not-allowed text-[#A8AEBD]'
            : activeDocument?.dirty
            ? 'bg-[#ECEFFA] text-[#3F51B5] hover:bg-[#DFE4F6]'
            : 'text-[#1E2028] hover:bg-[#ECEDF2]'
        }`}
      >
        <Save20Regular className="h-[18px] w-[18px]" />
      </button>

      <button
        type="button"
        disabled={!isReady}
        onClick={() => void handlePrint()}
        aria-label="Print"
        title="Print"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
          isReady ? 'text-[#1E2028] hover:bg-[#ECEDF2]' : 'cursor-not-allowed text-[#A8AEBD]'
        }`}
      >
        <Print20Regular className="h-[18px] w-[18px]" />
      </button>

      <button
        type="button"
        disabled={!isReady}
        aria-pressed={Boolean(isReady && activeDocument?.find.open)}
        onClick={() => {
          if (!activeDocument) return;
          dispatch({
            type: 'SET_FIND_OPEN',
            id: activeDocument.id,
            open: !activeDocument.find.open,
          });
        }}
        aria-label="Find"
        title="Find in document (Ctrl+F)"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
          !isReady
            ? 'cursor-not-allowed text-[#A8AEBD]'
            : activeDocument?.find.open
            ? 'bg-[#ECEFFA] text-[#3F51B5]'
            : 'text-[#1E2028] hover:bg-[#ECEDF2]'
        }`}
      >
        <Search20Regular className="h-[18px] w-[18px]" />
      </button>

      <ToolbarDivider />

      {/* Page navigation */}
      <button
        type="button"
        disabled={!isReady || (activeDocument?.currentPage ?? 1) <= 1}
        onClick={() => {
          if (!activeDocument) return;
          dispatch({
            type: 'REQUEST_JUMP_TO_PAGE',
            id: activeDocument.id,
            page: activeDocument.currentPage - 1,
          });
        }}
        aria-label="Previous page"
        title="Previous page (Page Up)"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
          isReady && (activeDocument?.currentPage ?? 1) > 1
            ? 'text-[#1E2028] hover:bg-[#ECEDF2]'
            : 'cursor-not-allowed text-[#A8AEBD]'
        }`}
      >
        <ChevronUp20Regular className="h-[18px] w-[18px]" />
      </button>

      <form onSubmit={handlePageSubmit} className="flex shrink-0 items-center gap-1.5 px-0.5">
        <input
          type="text"
          inputMode="numeric"
          aria-label="Current page number"
          title="Jump to page"
          disabled={!isReady}
          value={isReady ? pageInput : ''}
          placeholder="-"
          onChange={(e) => setPageInput(e.target.value)}
          onBlur={handlePageSubmit}
          className="h-6 w-12 rounded border border-[#C6CBD6] bg-white px-1 text-center text-[12px] text-[#1E2028] tabular-nums disabled:bg-[#F4F5F8] disabled:text-[#9AA1B2]"
        />
        <span className="text-[12px] text-[#53596B] whitespace-nowrap tabular-nums">
          / {isReady && activeDocument ? activeDocument.numPages : 0}
        </span>
      </form>

      <button
        type="button"
        disabled={
          !isReady || !activeDocument || activeDocument.currentPage >= activeDocument.numPages
        }
        onClick={() => {
          if (!activeDocument) return;
          dispatch({
            type: 'REQUEST_JUMP_TO_PAGE',
            id: activeDocument.id,
            page: activeDocument.currentPage + 1,
          });
        }}
        aria-label="Next page"
        title="Next page (Page Down)"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
          isReady && activeDocument && activeDocument.currentPage < activeDocument.numPages
            ? 'text-[#1E2028] hover:bg-[#ECEDF2]'
            : 'cursor-not-allowed text-[#A8AEBD]'
        }`}
      >
        <ChevronDown20Regular className="h-[18px] w-[18px]" />
      </button>

      <ToolbarDivider />

      {/* Pointer tools */}
      <button
        type="button"
        disabled={!isReady}
        aria-pressed={Boolean(isReady && activeDocument?.toolMode === 'select' && subTool === 'none')}
        onClick={() => {
          if (!activeDocument) return;
          dispatch({ type: 'SET_TOOL_MODE', id: activeDocument.id, toolMode: 'select' });
        }}
        aria-label="Select text tool"
        title="Select text"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
          !isReady
            ? 'cursor-not-allowed text-[#A8AEBD]'
            : activeDocument?.toolMode === 'select' && subTool === 'none'
            ? 'bg-[#ECEFFA] text-[#3F51B5]'
            : 'text-[#1E2028] hover:bg-[#ECEDF2]'
        }`}
      >
        <Cursor20Regular className="h-[18px] w-[18px]" />
      </button>

      <button
        type="button"
        disabled={!isReady}
        aria-pressed={Boolean(isReady && activeDocument?.toolMode === 'hand' && subTool === 'none')}
        onClick={() => {
          if (!activeDocument) return;
          dispatch({ type: 'SET_TOOL_MODE', id: activeDocument.id, toolMode: 'hand' });
        }}
        aria-label="Hand pan tool"
        title="Hand tool (drag to pan)"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
          !isReady
            ? 'cursor-not-allowed text-[#A8AEBD]'
            : activeDocument?.toolMode === 'hand' && subTool === 'none'
            ? 'bg-[#ECEFFA] text-[#3F51B5]'
            : 'text-[#1E2028] hover:bg-[#ECEDF2]'
        }`}
      >
        <HandLeft20Regular className="h-[18px] w-[18px]" />
      </button>

      <ToolbarDivider />

      {/* Zoom & rotate */}
      <button
        type="button"
        disabled={!isReady}
        onClick={() => {
          if (!activeDocument) return;
          dispatch({
            type: 'SET_ZOOM',
            id: activeDocument.id,
            zoom: nextZoomStep(activeDocument.zoom, 'out'),
            fitMode: 'manual',
          });
        }}
        aria-label="Zoom out"
        title="Zoom out (Ctrl+-)"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
          isReady ? 'text-[#1E2028] hover:bg-[#ECEDF2]' : 'cursor-not-allowed text-[#A8AEBD]'
        }`}
      >
        <ZoomOut20Regular className="h-[18px] w-[18px]" />
      </button>

      <select
        aria-label="Zoom level"
        title="Zoom level (Ctrl+0 resets to Fit width)"
        disabled={!isReady}
        value={
          ZOOM_PRESETS.some((p) => Math.abs(p - (activeDocument?.zoom ?? 1)) < 0.005)
            ? String(ZOOM_PRESETS.find((p) => Math.abs(p - (activeDocument?.zoom ?? 1)) < 0.005))
            : 'custom'
        }
        onChange={(e) => {
          if (!activeDocument || e.target.value === 'custom') return;
          dispatch({
            type: 'SET_ZOOM',
            id: activeDocument.id,
            zoom: parseFloat(e.target.value),
            fitMode: 'manual',
          });
        }}
        className="h-6 w-[74px] shrink-0 rounded border border-[#C6CBD6] bg-white px-1 text-[12px] text-[#1E2028] tabular-nums disabled:bg-[#F4F5F8] disabled:text-[#9AA1B2]"
      >
        {!ZOOM_PRESETS.some((p) => Math.abs(p - (activeDocument?.zoom ?? 1)) < 0.005) && (
          <option value="custom">{zoomPercent}%</option>
        )}
        {ZOOM_PRESETS.map((preset) => (
          <option key={preset} value={String(preset)}>
            {Math.round(preset * 100)}%
          </option>
        ))}
      </select>

      <button
        type="button"
        disabled={!isReady}
        onClick={() => {
          if (!activeDocument) return;
          dispatch({
            type: 'SET_ZOOM',
            id: activeDocument.id,
            zoom: nextZoomStep(activeDocument.zoom, 'in'),
            fitMode: 'manual',
          });
        }}
        aria-label="Zoom in"
        title="Zoom in (Ctrl++)"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
          isReady ? 'text-[#1E2028] hover:bg-[#ECEDF2]' : 'cursor-not-allowed text-[#A8AEBD]'
        }`}
      >
        <ZoomIn20Regular className="h-[18px] w-[18px]" />
      </button>

      <button
        type="button"
        disabled={!isReady}
        aria-pressed={Boolean(isReady && activeDocument?.fitMode === 'fit-width')}
        onClick={handleFitWidth}
        aria-label="Fit width"
        title="Fit width (Ctrl+0)"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
          !isReady
            ? 'cursor-not-allowed text-[#A8AEBD]'
            : activeDocument?.fitMode === 'fit-width'
            ? 'bg-[#ECEFFA] text-[#3F51B5]'
            : 'text-[#1E2028] hover:bg-[#ECEDF2]'
        }`}
      >
        <ArrowAutofitWidth20Regular className="h-[18px] w-[18px]" />
      </button>

      <button
        type="button"
        disabled={!isReady}
        aria-pressed={Boolean(isReady && activeDocument?.fitMode === 'fit-page')}
        onClick={handleFitPage}
        aria-label="Fit page"
        title="Fit page"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
          !isReady
            ? 'cursor-not-allowed text-[#A8AEBD]'
            : activeDocument?.fitMode === 'fit-page'
            ? 'bg-[#ECEFFA] text-[#3F51B5]'
            : 'text-[#1E2028] hover:bg-[#ECEDF2]'
        }`}
      >
        <ArrowAutofitHeight20Regular className="h-[18px] w-[18px]" />
      </button>

      <button
        type="button"
        disabled={!isReady}
        onClick={() => {
          if (!activeDocument) return;
          dispatch({ type: 'ROTATE_VIEW', id: activeDocument.id, delta: 90 });
        }}
        aria-label="Rotate view clockwise"
        title="Rotate view clockwise"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
          isReady ? 'text-[#1E2028] hover:bg-[#ECEDF2]' : 'cursor-not-allowed text-[#A8AEBD]'
        }`}
      >
        <ArrowRotateClockwise20Regular className="h-[18px] w-[18px]" />
      </button>

      <ToolbarDivider />

      {/* Enabled editing actions: Comment, Highlight, Sign, Edit, Delete */}
      <div className="flex shrink-0 items-center gap-0.5" aria-label="Editing tools">
        <button
          type="button"
          disabled={!isReady}
          aria-pressed={Boolean(isReady && subTool === 'note')}
          aria-label="Comment"
          title="Comment (sticky notes, shapes, ink, text boxes)"
          onClick={() => {
            if (!activeDocument) return;
            dispatch({ type: 'SET_EDITOR_SUB_TOOL', id: activeDocument.id, tool: 'note' });
            dispatch({ type: 'FORCE_LEFT_RAIL_TAB', tab: 'comments' });
          }}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
            !isReady
              ? 'cursor-not-allowed text-[#A8AEBD]'
              : subTool === 'note'
              ? 'bg-[#ECEFFA] text-[#3F51B5]'
              : 'text-[#1E2028] hover:bg-[#ECEDF2]'
          }`}
        >
          <Comment20Regular className="h-[18px] w-[18px]" />
        </button>

        <button
          type="button"
          disabled={!isReady}
          aria-pressed={Boolean(isReady && subTool === 'highlight')}
          aria-label="Highlight"
          title="Highlight text area"
          onClick={() => {
            if (!activeDocument) return;
            dispatch({
              type: 'SET_EDITOR_SUB_TOOL',
              id: activeDocument.id,
              tool: subTool === 'highlight' ? 'none' : 'highlight',
            });
          }}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
            !isReady
              ? 'cursor-not-allowed text-[#A8AEBD]'
              : subTool === 'highlight'
              ? 'bg-[#ECEFFA] text-[#3F51B5]'
              : 'text-[#1E2028] hover:bg-[#ECEDF2]'
          }`}
        >
          <Highlight20Regular className="h-[18px] w-[18px]" />
        </button>

        <button
          type="button"
          disabled={!isReady}
          aria-label="Sign"
          title="Add visual signature"
          onClick={() => {
            if (!activeDocument) return;
            dispatch({ type: 'SET_ACTIVE_MODAL', modal: 'sign' });
          }}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
            !isReady
              ? 'cursor-not-allowed text-[#A8AEBD]'
              : subTool === 'place-signature'
              ? 'bg-[#ECEFFA] text-[#3F51B5]'
              : 'text-[#1E2028] hover:bg-[#ECEDF2]'
          }`}
        >
          <Signature20Regular className="h-[18px] w-[18px]" />
        </button>

        <button
          type="button"
          disabled={!isReady}
          aria-pressed={Boolean(isReady && (subTool === 'add-text' || subTool === 'cover-retype'))}
          aria-label="Edit"
          title="Edit PDF (add text, images, cover & retype)"
          onClick={() => {
            if (!activeDocument) return;
            dispatch({
              type: 'SET_EDITOR_SUB_TOOL',
              id: activeDocument.id,
              tool: subTool === 'add-text' ? 'none' : 'add-text',
            });
          }}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
            !isReady
              ? 'cursor-not-allowed text-[#A8AEBD]'
              : subTool === 'add-text' || subTool === 'cover-retype'
              ? 'bg-[#ECEFFA] text-[#3F51B5]'
              : 'text-[#1E2028] hover:bg-[#ECEDF2]'
          }`}
        >
          <Edit20Regular className="h-[18px] w-[18px]" />
        </button>

        <button
          type="button"
          disabled={!isReady}
          aria-label="Delete"
          title={
            activeDocument?.selectedOverlayId
              ? 'Delete selected annotation or edit'
              : 'Delete or organize pages'
          }
          onClick={() => {
            if (!activeDocument) return;
            if (activeDocument.selectedOverlayId) {
              dispatch({ type: 'DELETE_SELECTED_OVERLAY', id: activeDocument.id });
            } else {
              dispatch({ type: 'SET_ACTIVE_MODAL', modal: 'organize-pages' });
            }
          }}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
            isReady ? 'text-[#1E2028] hover:bg-[#FEE4E2] hover:text-[#B42318]' : 'cursor-not-allowed text-[#A8AEBD]'
          }`}
        >
          <Delete20Regular className="h-[18px] w-[18px]" />
        </button>
      </div>
    </div>
  );
}
