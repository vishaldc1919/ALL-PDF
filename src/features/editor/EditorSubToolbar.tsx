import { useRef } from 'react';
import {
  ArrowRedo20Regular,
  ArrowUndo20Regular,
  Delete20Regular,
  Dismiss16Regular,
  ImageAdd20Regular,
  ShieldLock20Regular,
} from '@fluentui/react-icons';
import { useAppStore } from '../../store/StoreContext';
import { setCustomFontBytes } from '../pdf-core/pdfService';
import { createEditorId, EDITOR_COLORS, type EditorSubTool } from './editorTypes';

const COMMENT_TOOLS: Array<{ id: EditorSubTool; label: string }> = [
  { id: 'highlight', label: 'Highlight' },
  { id: 'underline', label: 'Underline' },
  { id: 'strikethrough', label: 'Strikethrough' },
  { id: 'note', label: 'Sticky Note' },
  { id: 'ink', label: 'Draw' },
  { id: 'rect', label: 'Rectangle' },
  { id: 'ellipse', label: 'Ellipse' },
  { id: 'line', label: 'Line' },
  { id: 'textbox', label: 'Text Box' },
];

export function EditorSubToolbar() {
  const { activeDocument, dispatch } = useAppStore();
  const imgInputRef = useRef<HTMLInputElement>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);

  if (!activeDocument || activeDocument.status !== 'ready') return null;

  const tool = activeDocument.editorSubTool;
  const isCommentGroup = COMMENT_TOOLS.some((t) => t.id === tool);
  const isEditGroup = tool === 'add-text' || tool === 'cover-retype';
  const isSignGroup = tool === 'place-signature';
  const isRedactGroup = tool === 'redact';

  const hasSelection = activeDocument.selectedOverlayId !== null;
  const hasAnyPending =
    activeDocument.annotations.length > 0 ||
    activeDocument.edits.length > 0 ||
    activeDocument.redactions.length > 0;

  if (!isCommentGroup && !isEditGroup && !isSignGroup && !isRedactGroup && !hasAnyPending) {
    return null;
  }

  const handleImagePick = async (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
        const w = 0.28;
        const h = Math.min(0.45, Math.max(0.08, w / Math.max(0.2, aspect) * 0.77));
        dispatch({
          type: 'ADD_EDIT_ELEMENT',
          id: activeDocument.id,
          element: {
            id: createEditorId('img'),
            pageNumber: activeDocument.currentPage,
            kind: 'image',
            rect: { x: 0.36, y: 0.35, w, h },
            imageDataUrl: dataUrl,
            imageMime: file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png',
          },
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleFontPick = async (file: File) => {
    const buf = await file.arrayBuffer();
    setCustomFontBytes(activeDocument.id, new Uint8Array(buf));
    dispatch({ type: 'SET_CUSTOM_FONT_NAME', id: activeDocument.id, name: file.name });
    dispatch({
      type: 'SET_NOTICE',
      tone: 'success',
      message: `Loaded Unicode font "${file.name}". It will be subset-embedded when saving.`,
    });
  };

  return (
    <div
      role="toolbar"
      aria-label="Editing tools"
      className="no-print flex min-h-9 shrink-0 flex-wrap items-center gap-1.5 border-b border-[#D6D9E2] bg-[#F4F5F9] px-2.5 py-1 text-[12px]"
    >
      {/* Mode sub-buttons */}
      {isCommentGroup && (
        <div className="flex flex-wrap items-center gap-0.5">
          {COMMENT_TOOLS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                dispatch({ type: 'SET_EDITOR_SUB_TOOL', id: activeDocument.id, tool: item.id })
              }
              className={`h-6.5 rounded px-2 text-[11.5px] font-medium whitespace-nowrap transition-colors ${
                tool === item.id
                  ? 'bg-[#3F51B5] text-white'
                  : 'text-[#1E2028] hover:bg-[#E2E5EE]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {isEditGroup && (
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() =>
              dispatch({ type: 'SET_EDITOR_SUB_TOOL', id: activeDocument.id, tool: 'add-text' })
            }
            className={`h-6.5 rounded px-2 text-[11.5px] font-medium whitespace-nowrap ${
              tool === 'add-text'
                ? 'bg-[#3F51B5] text-white'
                : 'text-[#1E2028] hover:bg-[#E2E5EE]'
            }`}
          >
            Add text
          </button>
          <button
            type="button"
            onClick={() =>
              dispatch({ type: 'SET_EDITOR_SUB_TOOL', id: activeDocument.id, tool: 'cover-retype' })
            }
            title="Covers existing text visually with a white box and new text. The original text stays in the file — use Protect → Redact for permanent removal."
            className={`h-6.5 rounded px-2 text-[11.5px] font-medium whitespace-nowrap ${
              tool === 'cover-retype'
                ? 'bg-[#3F51B5] text-white'
                : 'text-[#1E2028] hover:bg-[#E2E5EE]'
            }`}
          >
            Cover & retype
          </button>
          <button
            type="button"
            onClick={() => imgInputRef.current?.click()}
            className="inline-flex h-6.5 items-center gap-1 rounded border border-[#C6CBD6] bg-white px-2 text-[11.5px] font-medium text-[#1E2028] hover:bg-[#ECEDF2]"
          >
            <ImageAdd20Regular className="h-3.5 w-3.5" />
            <span>Add image</span>
          </button>
          <button
            type="button"
            onClick={() => fontInputRef.current?.click()}
            title="Upload a .ttf or .otf Unicode font for non-English text"
            className="h-6.5 rounded border border-[#C6CBD6] bg-white px-2 text-[11.5px] font-medium text-[#1E2028] hover:bg-[#ECEDF2]"
          >
            {activeDocument.customFontName ? `Font: ${activeDocument.customFontName}` : 'Load Unicode font'}
          </button>
          <input
            ref={imgInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImagePick(f);
              e.target.value = '';
            }}
          />
          <input
            ref={fontInputRef}
            type="file"
            accept=".ttf,.otf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFontPick(f);
              e.target.value = '';
            }}
          />
          {tool === 'cover-retype' && (
            <span className="ml-1 text-[11px] font-medium text-[#B42318]">
              Warning: original text stays inside the file. Use Protect → Redact to remove permanently.
            </span>
          )}
        </div>
      )}

      {isSignGroup && (
        <span className="text-[12px] font-medium text-[#3F51B5]">
          Click anywhere on a page to place your visual signature (not certificate-based).
        </span>
      )}

      {isRedactGroup && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-medium text-[#B42318]">
            Drag black boxes over sensitive areas ({activeDocument.redactions.length} marked).
          </span>
          <button
            type="button"
            disabled={activeDocument.redactions.length === 0}
            onClick={() => dispatch({ type: 'SET_ACTIVE_MODAL', modal: 'protect' })}
            className="inline-flex h-6.5 items-center gap-1 rounded bg-[#B42318] px-2.5 text-[11.5px] font-medium text-white hover:bg-[#912018] disabled:opacity-50"
          >
            <ShieldLock20Regular className="h-3.5 w-3.5" />
            <span>Apply redaction…</span>
          </button>
        </div>
      )}

      {/* Color & size controls */}
      {(isCommentGroup || isEditGroup) && (
        <>
          <div className="mx-1 h-4 w-px bg-[#D6D9E2]" aria-hidden="true" />
          <div className="flex items-center gap-1" role="group" aria-label="Color">
            {EDITOR_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                aria-label={c.name}
                title={c.name}
                onClick={() =>
                  dispatch({ type: 'SET_EDITOR_COLOR', id: activeDocument.id, color: c.hex })
                }
                style={{ backgroundColor: c.hex }}
                className={`h-4.5 w-4.5 rounded-full border transition-transform ${
                  activeDocument.editorColor === c.hex
                    ? 'scale-110 border-[#1E2028] ring-2 ring-[#3F51B5]/40'
                    : 'border-black/20'
                }`}
              />
            ))}
          </div>

          {isEditGroup ? (
            <label className="ml-1 flex items-center gap-1 text-[11.5px] text-[#53596B]">
              <span>Size</span>
              <select
                value={activeDocument.editorFontSize}
                onChange={(e) =>
                  dispatch({
                    type: 'SET_EDITOR_FONT_SIZE',
                    id: activeDocument.id,
                    fontSize: Number(e.target.value),
                  })
                }
                className="h-6 rounded border border-[#C6CBD6] bg-white px-1 text-[11.5px] text-[#1E2028]"
              >
                {[10, 12, 14, 16, 18, 22, 26, 32].map((s) => (
                  <option key={s} value={s}>
                    {s}pt
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="ml-1 flex items-center gap-1 text-[11.5px] text-[#53596B]">
              <span>Width</span>
              <select
                value={activeDocument.editorStrokeWidth}
                onChange={(e) =>
                  dispatch({
                    type: 'SET_EDITOR_STROKE_WIDTH',
                    id: activeDocument.id,
                    width: Number(e.target.value),
                  })
                }
                className="h-6 rounded border border-[#C6CBD6] bg-white px-1 text-[11.5px] text-[#1E2028]"
              >
                {[1, 2, 3, 5, 8].map((w) => (
                  <option key={w} value={w}>
                    {w}px
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}

      {/* Right actions: Undo / Redo / Delete / Done */}
      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          disabled={activeDocument.undoStack.length === 0}
          onClick={() => dispatch({ type: 'UNDO_DOC', id: activeDocument.id })}
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          className="flex h-6.5 w-6.5 items-center justify-center rounded text-[#1E2028] hover:bg-[#E2E5EE] disabled:text-[#A8AEBD]"
        >
          <ArrowUndo20Regular className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={activeDocument.redoStack.length === 0}
          onClick={() => dispatch({ type: 'REDO_DOC', id: activeDocument.id })}
          aria-label="Redo"
          title="Redo (Ctrl+Y)"
          className="flex h-6.5 w-6.5 items-center justify-center rounded text-[#1E2028] hover:bg-[#E2E5EE] disabled:text-[#A8AEBD]"
        >
          <ArrowRedo20Regular className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={!hasSelection}
          onClick={() => dispatch({ type: 'DELETE_SELECTED_OVERLAY', id: activeDocument.id })}
          aria-label="Delete selected item"
          title="Delete selected item (Del)"
          className="flex h-6.5 w-6.5 items-center justify-center rounded text-[#B42318] hover:bg-[#FEE4E2] disabled:text-[#A8AEBD]"
        >
          <Delete20Regular className="h-4 w-4" />
        </button>

        {tool !== 'none' && (
          <button
            type="button"
            onClick={() =>
              dispatch({ type: 'SET_EDITOR_SUB_TOOL', id: activeDocument.id, tool: 'none' })
            }
            className="ml-1 inline-flex h-6.5 items-center gap-1 rounded border border-[#C6CBD6] bg-white px-2 text-[11.5px] font-medium text-[#1E2028] hover:bg-[#ECEDF2]"
          >
            <Dismiss16Regular className="h-3 w-3" />
            <span>Done</span>
          </button>
        )}
      </div>
    </div>
  );
}
