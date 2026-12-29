import { memo, useEffect, useRef, useState } from 'react';
import { TextLayer, type RenderTask } from 'pdfjs-dist';
import { getPdfSession } from '../pdf-core/pdfService';
import type { PageDimension } from '../pdf-core/virtualLayout';
import type { SearchMatch } from '../pdf-core/textSearch';
import type { DocumentTabState } from '../../store/types';
import { PageEditorOverlay } from '../editor/PageEditorOverlay';

interface HighlightBox {
  key: string;
  left: number;
  top: number;
  width: number;
  height: number;
  active: boolean;
}

interface PdfPageViewProps {
  doc: DocumentTabState;
  docId: string;
  pageNumber: number;
  width: number;
  height: number;
  zoom: number;
  rotation: number;
  findQuery: string;
  findCaseSensitive: boolean;
  activePageMatchLocalIndex: number; // -1 if no active match on this page
  pageMatches: SearchMatch[];
  onDimensionKnown: (pageNumber: number, dim: PageDimension) => void;
}

/**
 * Walks text nodes inside pdf.js TextLayer to compute exact highlight rectangles
 * matching `query` visually on top of the canvas.
 */
function computeDomHighlights(
  textLayerEl: HTMLElement,
  pageEl: HTMLElement,
  query: string,
  caseSensitive: boolean,
  activeLocalIndex: number
): HighlightBox[] {
  if (!query) return [];

  const walker = document.createTreeWalker(textLayerEl, NodeFilter.SHOW_TEXT);
  const segments: Array<{ node: Text; start: number; end: number }> = [];
  let fullText = '';

  let node = walker.nextNode();
  while (node) {
    const textNode = node as Text;
    const raw = textNode.nodeValue ?? '';
    if (raw.length > 0) {
      // Insert a single space separator between adjacent spans if neither ends/starts with whitespace
      if (
        fullText.length > 0 &&
        !/\s$/.test(fullText) &&
        !/^\s/.test(raw)
      ) {
        fullText += ' ';
      }
      const start = fullText.length;
      fullText += raw;
      segments.push({ node: textNode, start, end: fullText.length });
    }
    node = walker.nextNode();
  }

  if (segments.length === 0 || fullText.length === 0) return [];

  // Normalize query whitespace to match space-joined spans reasonably
  const haystack = caseSensitive ? fullText : fullText.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  const pageRect = pageEl.getBoundingClientRect();
  const boxes: HighlightBox[] = [];

  const locate = (charOffset: number): { node: Text; offset: number } | null => {
    for (const seg of segments) {
      if (charOffset >= seg.start && charOffset <= seg.end) {
        return { node: seg.node, offset: charOffset - seg.start };
      }
    }
    return null;
  };

  let cursor = 0;
  let occurrenceIndex = 0;
  while (cursor <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, cursor);
    if (idx === -1) break;

    const matchStart = idx;
    const matchEnd = idx + needle.length;
    const startPos = locate(matchStart);
    const endPos = locate(matchEnd);

    if (startPos && endPos) {
      try {
        const range = document.createRange();
        range.setStart(startPos.node, startPos.offset);
        range.setEnd(endPos.node, endPos.offset);
        const rects = range.getClientRects();
        const isActive = occurrenceIndex === activeLocalIndex;
        for (let r = 0; r < rects.length; r++) {
          const rect = rects[r];
          if (rect.width < 1 || rect.height < 1) continue;
          boxes.push({
            key: `${occurrenceIndex}_${r}`,
            left: rect.left - pageRect.left,
            top: rect.top - pageRect.top,
            width: rect.width,
            height: rect.height,
            active: isActive,
          });
        }
      } catch {
        // Ignore invalid range edge cases on unusual font spans
      }
    }

    occurrenceIndex++;
    cursor = idx + Math.max(1, needle.length);
  }

  return boxes;
}

export const PdfPageView = memo(function PdfPageView({
  doc,
  docId,
  pageNumber,
  width,
  height,
  zoom,
  rotation,
  findQuery,
  findCaseSensitive,
  activePageMatchLocalIndex,
  pageMatches,
  onDimensionKnown,
}: PdfPageViewProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [textReadyVersion, setTextReadyVersion] = useState(0);
  const [highlights, setHighlights] = useState<HighlightBox[]>([]);

  useEffect(() => {
    const session = getPdfSession(docId);
    const canvas = canvasRef.current;
    const textLayerContainer = textLayerRef.current;
    if (!session || !session.proxy || !canvas || !textLayerContainer) return;

    let cancelled = false;
    let renderTask: RenderTask | null = null;
    let textLayerInstance: TextLayer | null = null;

    const draw = async () => {
      try {
        const page = await session.proxy!.getPage(pageNumber);
        if (cancelled) return;

        // Report actual unrotated PDF page dimension so mixed-size PDFs size accurately
        const baseViewport = page.getViewport({ scale: 1, rotation: 0 });
        onDimensionKnown(pageNumber, {
          width: baseViewport.width,
          height: baseViewport.height,
        });

        const viewport = page.getViewport({ scale: zoom, rotation });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const transform = dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined;
        renderTask = page.render({
          canvas,
          viewport,
          transform,
        });

        await renderTask.promise;
        if (cancelled) return;

        // Build selectable text layer
        textLayerContainer.innerHTML = '';
        textLayerContainer.style.width = `${Math.floor(viewport.width)}px`;
        textLayerContainer.style.height = `${Math.floor(viewport.height)}px`;
        textLayerContainer.style.setProperty('--total-scale-factor', String(viewport.scale));

        const textContentSource = await page.getTextContent();
        if (cancelled) return;

        textLayerInstance = new TextLayer({
          textContentSource,
          container: textLayerContainer,
          viewport,
        });

        await textLayerInstance.render();
        if (cancelled) return;

        setTextReadyVersion((v) => v + 1);
      } catch {
        // Ignore expected render cancellation when scrolling quickly
      }
    };

    void draw();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // ignore
      }
      try {
        textLayerInstance?.cancel();
      } catch {
        // ignore
      }
    };
  }, [docId, pageNumber, zoom, rotation, onDimensionKnown]);

  // Update Find highlight overlays whenever search query, active match, or rendered text changes
  useEffect(() => {
    const textLayerEl = textLayerRef.current;
    const pageEl = wrapperRef.current;
    if (!textLayerEl || !pageEl || !findQuery || pageMatches.length === 0) {
      setHighlights([]);
      return;
    }

    const boxes = computeDomHighlights(
      textLayerEl,
      pageEl,
      findQuery,
      findCaseSensitive,
      activePageMatchLocalIndex
    );
    setHighlights(boxes);

    // Ensure the active match mark scrolls visibly into the viewport
    if (activePageMatchLocalIndex >= 0) {
      const firstActive = pageEl.querySelector('.folio-match-mark--active');
      if (firstActive && typeof firstActive.scrollIntoView === 'function') {
        firstActive.scrollIntoView({ block: 'center', inline: 'nearest' });
      }
    }
  }, [findQuery, findCaseSensitive, activePageMatchLocalIndex, pageMatches.length, textReadyVersion]);

  return (
    <div
      ref={wrapperRef}
      data-testid={`pdf-page-${pageNumber}`}
      data-page-number={pageNumber}
      style={{ width: `${width}px`, height: `${height}px` }}
      className="relative mx-auto overflow-hidden bg-white shadow-[0_1px_4px_rgba(0,0,0,0.16)]"
    >
      <canvas ref={canvasRef} className="block" />
      <div
        ref={textLayerRef}
        className={`textLayer ${doc.editorSubTool !== 'none' ? 'pointer-events-none' : ''}`}
      />
      {highlights.length > 0 && (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {highlights.map((box) => (
            <div
              key={box.key}
              className={
                box.active
                  ? 'folio-match-mark folio-match-mark--active'
                  : 'folio-match-mark'
              }
              style={{
                left: `${box.left}px`,
                top: `${box.top}px`,
                width: `${box.width}px`,
                height: `${box.height}px`,
              }}
            />
          ))}
        </div>
      )}
      <PageEditorOverlay doc={doc} pageNumber={pageNumber} width={width} height={height} />
    </div>
  );
});
