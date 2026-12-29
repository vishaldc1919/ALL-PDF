import { useRef, useState } from 'react';
import { Comment20Regular } from '@fluentui/react-icons';
import { useAppStore } from '../../store/StoreContext';
import type { DocumentTabState } from '../../store/types';
import {
  pageToViewportPoint,
  pageToViewportRect,
  viewportToPagePoint,
  viewportToPageRect,
  type NormalizedPoint,
  type NormalizedRect,
} from '../pdf-core/pdfEditorMath';
import { createEditorId } from './editorTypes';

interface PageEditorOverlayProps {
  doc: DocumentTabState;
  pageNumber: number;
  width: number;
  height: number;
}

export function PageEditorOverlay({ doc, pageNumber, width, height }: PageEditorOverlayProps) {
  const { dispatch } = useAppStore();
  const rootRef = useRef<HTMLDivElement>(null);

  const [draftRect, setDraftRect] = useState<NormalizedRect | null>(null);
  const [draftPoints, setDraftPoints] = useState<NormalizedPoint[]>([]);
  const [dragStart, setDragStart] = useState<NormalizedPoint | null>(null);
  const [movingItem, setMovingItem] = useState<{
    kind: 'annotation' | 'edit' | 'redaction';
    id: string;
    originX: number;
    originY: number;
    startRect: NormalizedRect;
    mode: 'move' | 'resize';
  } | null>(null);

  const pageAnnotations = doc.annotations.filter((a) => a.pageNumber === pageNumber);
  const pageEdits = doc.edits.filter((e) => e.pageNumber === pageNumber);
  const pageRedactions = doc.redactions.filter((r) => r.pageNumber === pageNumber);

  const activeTool = doc.editorSubTool;
  const isDrawingMode = activeTool !== 'none';

  const toNormViewport = (e: React.PointerEvent): NormalizedPoint => {
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (!isDrawingMode) {
      if (doc.selectedOverlayId) {
        dispatch({ type: 'SELECT_OVERLAY', id: doc.id, overlayId: null });
      }
      return;
    }

    e.stopPropagation();
    const vp = toNormViewport(e);
    const pp = viewportToPagePoint(vp.x, vp.y, doc.rotation);

    if (activeTool === 'note') {
      dispatch({
        type: 'ADD_ANNOTATION',
        id: doc.id,
        annotation: {
          id: createEditorId('note'),
          pageNumber,
          kind: 'note',
          rect: { x: pp.x, y: pp.y, w: 0.032, h: 0.028 },
          color: doc.editorColor,
          opacity: 1,
          strokeWidth: 1,
          text: 'New note',
          author: 'VISHALDC_PDFE User',
          createdAt: Date.now(),
        },
      });
      dispatch({ type: 'FORCE_LEFT_RAIL_TAB', tab: 'comments' });
      return;
    }

    if (activeTool === 'place-signature' && doc.pendingSignatureDataUrl) {
      const w = 0.24;
      const h = 0.09;
      dispatch({
        type: 'ADD_EDIT_ELEMENT',
        id: doc.id,
        element: {
          id: createEditorId('sig'),
          pageNumber,
          kind: 'signature',
          rect: {
            x: Math.max(0, Math.min(1 - w, pp.x - w / 2)),
            y: Math.max(0, Math.min(1 - h, pp.y - h / 2)),
            w,
            h,
          },
          imageDataUrl: doc.pendingSignatureDataUrl,
          imageMime: 'image/png',
        },
      });
      dispatch({ type: 'SET_PENDING_SIGNATURE', id: doc.id, dataUrl: null });
      return;
    }

    if (activeTool === 'add-text' || activeTool === 'cover-retype') {
      const w = 0.28;
      const h = 0.06;
      dispatch({
        type: 'ADD_EDIT_ELEMENT',
        id: doc.id,
        element: {
          id: createEditorId(activeTool === 'cover-retype' ? 'cov' : 'txt'),
          pageNumber,
          kind: activeTool === 'cover-retype' ? 'cover-text' : 'text',
          rect: {
            x: Math.max(0, Math.min(1 - w, pp.x)),
            y: Math.max(0, Math.min(1 - h, pp.y)),
            w,
            h,
          },
          text: 'Type text here',
          fontSize: doc.editorFontSize,
          color: doc.editorColor === '#FACC15' ? '#1E2028' : doc.editorColor,
        },
      });
      dispatch({ type: 'SET_EDITOR_SUB_TOOL', id: doc.id, tool: 'none' });
      return;
    }

    if (activeTool === 'textbox') {
      const w = 0.24;
      const h = 0.08;
      dispatch({
        type: 'ADD_ANNOTATION',
        id: doc.id,
        annotation: {
          id: createEditorId('tbx'),
          pageNumber,
          kind: 'textbox',
          rect: {
            x: Math.max(0, Math.min(1 - w, pp.x)),
            y: Math.max(0, Math.min(1 - h, pp.y)),
            w,
            h,
          },
          color: doc.editorColor === '#FACC15' ? '#3F51B5' : doc.editorColor,
          opacity: 1,
          strokeWidth: 1,
          text: 'Text box',
          author: 'VISHALDC_PDFE User',
          createdAt: Date.now(),
        },
      });
      dispatch({ type: 'SET_EDITOR_SUB_TOOL', id: doc.id, tool: 'none' });
      return;
    }

    // Drag-to-draw modes
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragStart(vp);
    if (activeTool === 'ink' || activeTool === 'line') {
      setDraftPoints([vp]);
    } else {
      setDraftRect({ x: vp.x, y: vp.y, w: 0, h: 0 });
    }
  };

  const handleSurfacePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movingItem) {
      e.stopPropagation();
      const vp = toNormViewport(e);
      const dx = vp.x - movingItem.originX;
      const dy = vp.y - movingItem.originY;
      const nr: NormalizedRect =
        movingItem.mode === 'move'
          ? {
              x: Math.max(0, Math.min(1 - movingItem.startRect.w, movingItem.startRect.x + dx)),
              y: Math.max(0, Math.min(1 - movingItem.startRect.h, movingItem.startRect.y + dy)),
              w: movingItem.startRect.w,
              h: movingItem.startRect.h,
            }
          : {
              x: movingItem.startRect.x,
              y: movingItem.startRect.y,
              w: Math.max(0.03, Math.min(1 - movingItem.startRect.x, movingItem.startRect.w + dx)),
              h: Math.max(0.025, Math.min(1 - movingItem.startRect.y, movingItem.startRect.h + dy)),
            };
      const pr = viewportToPageRect(nr, doc.rotation);
      if (movingItem.kind === 'edit') {
        dispatch({
          type: 'UPDATE_EDIT_ELEMENT',
          id: doc.id,
          elementId: movingItem.id,
          patch: { rect: pr },
        });
      } else if (movingItem.kind === 'annotation') {
        dispatch({
          type: 'UPDATE_ANNOTATION',
          id: doc.id,
          annotationId: movingItem.id,
          patch: { rect: pr },
        });
      }
      return;
    }

    if (!dragStart) return;
    e.stopPropagation();
    const vp = toNormViewport(e);

    if (activeTool === 'ink') {
      setDraftPoints((prev) => [...prev, vp]);
    } else if (activeTool === 'line') {
      setDraftPoints([dragStart, vp]);
    } else {
      setDraftRect({
        x: Math.min(dragStart.x, vp.x),
        y: Math.min(dragStart.y, vp.y),
        w: Math.abs(vp.x - dragStart.x),
        h: Math.abs(vp.y - dragStart.y),
      });
    }
  };

  const handleSurfacePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movingItem) {
      setMovingItem(null);
      return;
    }
    if (!dragStart) return;
    e.stopPropagation();

    if (activeTool === 'ink' && draftPoints.length >= 2) {
      const xs = draftPoints.map((p) => p.x);
      const ys = draftPoints.map((p) => p.y);
      const vpRect = {
        x: Math.min(...xs),
        y: Math.min(...ys),
        w: Math.max(0.01, Math.max(...xs) - Math.min(...xs)),
        h: Math.max(0.01, Math.max(...ys) - Math.min(...ys)),
      };
      dispatch({
        type: 'ADD_ANNOTATION',
        id: doc.id,
        annotation: {
          id: createEditorId('ink'),
          pageNumber,
          kind: 'ink',
          rect: viewportToPageRect(vpRect, doc.rotation),
          points: draftPoints.map((p) => viewportToPagePoint(p.x, p.y, doc.rotation)),
          color: doc.editorColor,
          opacity: 1,
          strokeWidth: doc.editorStrokeWidth,
          text: '',
          author: 'VISHALDC_PDFE User',
          createdAt: Date.now(),
        },
      });
    } else if (activeTool === 'line' && draftPoints.length >= 2) {
      const [a, b] = draftPoints;
      const vpRect = {
        x: Math.min(a.x, b.x),
        y: Math.min(a.y, b.y),
        w: Math.max(0.01, Math.abs(b.x - a.x)),
        h: Math.max(0.01, Math.abs(b.y - a.y)),
      };
      dispatch({
        type: 'ADD_ANNOTATION',
        id: doc.id,
        annotation: {
          id: createEditorId('line'),
          pageNumber,
          kind: 'line',
          rect: viewportToPageRect(vpRect, doc.rotation),
          points: [
            viewportToPagePoint(a.x, a.y, doc.rotation),
            viewportToPagePoint(b.x, b.y, doc.rotation),
          ],
          color: doc.editorColor,
          opacity: 1,
          strokeWidth: doc.editorStrokeWidth,
          text: '',
          author: 'VISHALDC_PDFE User',
          createdAt: Date.now(),
        },
      });
    } else if (draftRect && draftRect.w > 0.008 && draftRect.h > 0.006) {
      const pageRect = viewportToPageRect(draftRect, doc.rotation);
      if (activeTool === 'redact') {
        dispatch({
          type: 'ADD_REDACTION',
          id: doc.id,
          redaction: {
            id: createEditorId('red'),
            pageNumber,
            rect: pageRect,
          },
        });
      } else if (
        activeTool === 'highlight' ||
        activeTool === 'underline' ||
        activeTool === 'strikethrough' ||
        activeTool === 'rect' ||
        activeTool === 'ellipse'
      ) {
        dispatch({
          type: 'ADD_ANNOTATION',
          id: doc.id,
          annotation: {
            id: createEditorId(activeTool.slice(0, 3)),
            pageNumber,
            kind: activeTool,
            rect: pageRect,
            color: doc.editorColor,
            opacity: activeTool === 'highlight' ? 0.34 : 1,
            strokeWidth: doc.editorStrokeWidth,
            text: '',
            author: 'VISHALDC_PDFE User',
            createdAt: Date.now(),
          },
        });
      }
    }

    setDragStart(null);
    setDraftRect(null);
    setDraftPoints([]);
  };

  return (
    <div
      ref={rootRef}
      data-testid={`pdf-editor-overlay-${pageNumber}`}
      onPointerDown={handleSurfacePointerDown}
      onPointerMove={handleSurfacePointerMove}
      onPointerUp={handleSurfacePointerUp}
      className={`absolute inset-0 z-10 ${
        isDrawingMode ? 'cursor-crosshair' : 'pointer-events-none'
      }`}
    >
      {/* Vector SVG layer for ink, line, rect, ellipse */}
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="pointer-events-none absolute inset-0"
      >
        {pageAnnotations.map((ann) => {
          const vr = pageToViewportRect(ann.rect, doc.rotation);
          const x = vr.x * width;
          const y = vr.y * height;
          const w = vr.w * width;
          const h = vr.h * height;
          if (ann.kind === 'rect') {
            return (
              <rect
                key={ann.id}
                x={x}
                y={y}
                width={w}
                height={h}
                fill="none"
                stroke={ann.color}
                strokeWidth={ann.strokeWidth}
              />
            );
          }
          if (ann.kind === 'ellipse') {
            return (
              <ellipse
                key={ann.id}
                cx={x + w / 2}
                cy={y + h / 2}
                rx={w / 2}
                ry={h / 2}
                fill="none"
                stroke={ann.color}
                strokeWidth={ann.strokeWidth}
              />
            );
          }
          if (ann.kind === 'line' && ann.points && ann.points.length >= 2) {
            const p1 = pageToViewportPoint(ann.points[0].x, ann.points[0].y, doc.rotation);
            const p2 = pageToViewportPoint(ann.points[1].x, ann.points[1].y, doc.rotation);
            return (
              <line
                key={ann.id}
                x1={p1.x * width}
                y1={p1.y * height}
                x2={p2.x * width}
                y2={p2.y * height}
                stroke={ann.color}
                strokeWidth={ann.strokeWidth}
                strokeLinecap="round"
              />
            );
          }
          if (ann.kind === 'ink' && ann.points && ann.points.length >= 2) {
            const d = ann.points
              .map((pt, idx) => {
                const vp = pageToViewportPoint(pt.x, pt.y, doc.rotation);
                return `${idx === 0 ? 'M' : 'L'} ${vp.x * width} ${vp.y * height}`;
              })
              .join(' ');
            return (
              <path
                key={ann.id}
                d={d}
                fill="none"
                stroke={ann.color}
                strokeWidth={ann.strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          }
          return null;
        })}

        {/* Live draft SVG */}
        {draftPoints.length >= 2 && activeTool === 'ink' && (
          <path
            d={draftPoints
              .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x * width} ${p.y * height}`)
              .join(' ')}
            fill="none"
            stroke={doc.editorColor}
            strokeWidth={doc.editorStrokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {draftPoints.length === 2 && activeTool === 'line' && (
          <line
            x1={draftPoints[0].x * width}
            y1={draftPoints[0].y * height}
            x2={draftPoints[1].x * width}
            y2={draftPoints[1].y * height}
            stroke={doc.editorColor}
            strokeWidth={doc.editorStrokeWidth}
          />
        )}
      </svg>

      {/* Draft drag rectangle preview */}
      {draftRect && (
        <div
          style={{
            left: `${draftRect.x * 100}%`,
            top: `${draftRect.y * 100}%`,
            width: `${draftRect.w * 100}%`,
            height: `${draftRect.h * 100}%`,
            backgroundColor:
              activeTool === 'redact'
                ? 'rgba(0,0,0,0.82)'
                : activeTool === 'highlight'
                ? doc.editorColor
                : 'transparent',
            opacity: activeTool === 'highlight' ? 0.35 : 1,
            border:
              activeTool === 'redact'
                ? '1px solid #DC2626'
                : activeTool === 'rect' || activeTool === 'ellipse'
                ? `${doc.editorStrokeWidth}px solid ${doc.editorColor}`
                : activeTool === 'underline'
                ? undefined
                : `1px dashed ${doc.editorColor}`,
            borderBottom:
              activeTool === 'underline' ? `2px solid ${doc.editorColor}` : undefined,
            borderRadius: activeTool === 'ellipse' ? '9999px' : undefined,
          }}
          className="pointer-events-none absolute"
        />
      )}

      {/* Interactive Annotations (Highlight, Underline, Strike, Note, TextBox, selectable hit boxes) */}
      {pageAnnotations.map((ann) => {
        const vr = pageToViewportRect(ann.rect, doc.rotation);
        const selected = doc.selectedOverlayId === ann.id;
        return (
          <div
            key={ann.id}
            onPointerDown={(e) => {
              e.stopPropagation();
              dispatch({ type: 'SELECT_OVERLAY', id: doc.id, overlayId: ann.id });
            }}
            style={{
              left: `${vr.x * 100}%`,
              top: `${vr.y * 100}%`,
              width: `${vr.w * 100}%`,
              height: `${vr.h * 100}%`,
              backgroundColor: ann.kind === 'highlight' ? ann.color : ann.kind === 'textbox' ? 'rgba(255,255,255,0.92)' : 'transparent',
              opacity: ann.kind === 'highlight' ? 0.32 : 1,
              border: ann.kind === 'textbox' ? `1px solid ${ann.color}` : undefined,
            }}
            className={`pointer-events-auto absolute ${
              selected ? 'ring-2 ring-[#3F51B5] ring-offset-1' : ''
            }`}
          >
            {ann.kind === 'underline' && (
              <div
                style={{ backgroundColor: ann.color, height: `${Math.max(2, ann.strokeWidth)}px` }}
                className="absolute right-0 bottom-0 left-0"
              />
            )}
            {ann.kind === 'strikethrough' && (
              <div
                style={{
                  backgroundColor: ann.color,
                  height: `${Math.max(2, ann.strokeWidth)}px`,
                  top: '50%',
                }}
                className="absolute right-0 left-0 -translate-y-1/2"
              />
            )}
            {ann.kind === 'note' && (
              <button
                type="button"
                title={ann.text || 'Sticky note'}
                onClick={() => dispatch({ type: 'FORCE_LEFT_RAIL_TAB', tab: 'comments' })}
                style={{ backgroundColor: ann.color }}
                className="flex h-6 w-6 items-center justify-center rounded border border-black/20 text-[#1E2028] shadow-sm"
              >
                <Comment20Regular className="h-3.5 w-3.5" />
              </button>
            )}
            {ann.kind === 'textbox' && (
              <textarea
                aria-label="Text box annotation"
                value={ann.text}
                onChange={(e) =>
                  dispatch({
                    type: 'UPDATE_ANNOTATION',
                    id: doc.id,
                    annotationId: ann.id,
                    patch: { text: e.target.value },
                  })
                }
                style={{ color: ann.color }}
                className="h-full w-full resize-none bg-transparent p-1 text-[11px] leading-snug outline-none"
              />
            )}
          </div>
        );
      })}

      {/* Interactive Edit Elements (Add Text, Cover & Retype, Image, Signature) */}
      {pageEdits.map((el) => {
        const vr = pageToViewportRect(el.rect, doc.rotation);
        const selected = doc.selectedOverlayId === el.id;
        return (
          <div
            key={el.id}
            onPointerDown={(e) => {
              e.stopPropagation();
              dispatch({ type: 'SELECT_OVERLAY', id: doc.id, overlayId: el.id });
              const target = e.target as HTMLElement;
              if (target.tagName === 'TEXTAREA' || target.dataset.handle === 'resize') return;
              const vp = toNormViewport(e);
              setMovingItem({
                kind: 'edit',
                id: el.id,
                originX: vp.x,
                originY: vp.y,
                startRect: vr,
                mode: 'move',
              });
            }}
            style={{
              left: `${vr.x * 100}%`,
              top: `${vr.y * 100}%`,
              width: `${vr.w * 100}%`,
              height: `${vr.h * 100}%`,
              backgroundColor: el.kind === 'cover-text' ? '#FFFFFF' : 'transparent',
            }}
            className={`pointer-events-auto absolute ${
              selected
                ? 'cursor-move ring-2 ring-[#3F51B5]'
                : el.kind === 'text' || el.kind === 'cover-text'
                ? 'hover:ring-1 hover:ring-[#3F51B5]/60'
                : 'hover:ring-1 hover:ring-[#3F51B5]/60'
            }`}
          >
            {(el.kind === 'text' || el.kind === 'cover-text') && (
              <textarea
                aria-label={el.kind === 'cover-text' ? 'Cover and retype text' : 'Added text'}
                value={el.text ?? ''}
                onChange={(e) =>
                  dispatch({
                    type: 'UPDATE_EDIT_ELEMENT',
                    id: doc.id,
                    elementId: el.id,
                    patch: { text: e.target.value },
                  })
                }
                style={{
                  fontSize: `${(el.fontSize ?? 14) * doc.zoom}px`,
                  color: el.color ?? '#1E2028',
                }}
                className="h-full w-full resize-none bg-transparent p-0.5 leading-tight outline-none"
              />
            )}
            {(el.kind === 'image' || el.kind === 'signature') && el.imageDataUrl && (
              <img
                src={el.imageDataUrl}
                alt={el.kind === 'signature' ? 'Placed visual signature' : 'Placed image'}
                className="h-full w-full object-contain select-none"
                draggable={false}
              />
            )}
            {selected && (
              <div
                data-handle="resize"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const vp = toNormViewport(e);
                  setMovingItem({
                    kind: 'edit',
                    id: el.id,
                    originX: vp.x,
                    originY: vp.y,
                    startRect: vr,
                    mode: 'resize',
                  });
                }}
                className="absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize rounded-sm border border-white bg-[#3F51B5]"
              />
            )}
          </div>
        );
      })}

      {/* Redaction marks (solid black with crimson border until permanently applied) */}
      {pageRedactions.map((red) => {
        const vr = pageToViewportRect(red.rect, doc.rotation);
        const selected = doc.selectedOverlayId === red.id;
        return (
          <div
            key={red.id}
            onPointerDown={(e) => {
              e.stopPropagation();
              dispatch({ type: 'SELECT_OVERLAY', id: doc.id, overlayId: red.id });
            }}
            title="Pending redaction — apply in Protect → Redact to burn permanently"
            style={{
              left: `${vr.x * 100}%`,
              top: `${vr.y * 100}%`,
              width: `${vr.w * 100}%`,
              height: `${vr.h * 100}%`,
            }}
            className={`pointer-events-auto absolute border border-[#DC2626] bg-black/90 ${
              selected ? 'ring-2 ring-[#DC2626] ring-offset-1' : ''
            }`}
          />
        );
      })}
    </div>
  );
}
