import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '../../store/StoreContext';
import type { DocumentTabState } from '../../store/types';
import {
  buildVirtualLayout,
  computeFitPageScale,
  computeFitWidthScale,
  getCurrentPageNumber,
  getVisiblePageRange,
  type PageDimension,
} from '../pdf-core/virtualLayout';
import type { SearchMatch } from '../pdf-core/textSearch';
import { PdfPageView } from './PdfPageView';
import { FindBar } from './FindBar';
import { PasswordDialog } from './PasswordDialog';
import { ErrorState } from './ErrorState';

interface PdfViewportProps {
  doc: DocumentTabState;
  onViewportSizeChange: (size: { width: number; height: number }) => void;
}

export function PdfViewport({ doc, onViewportSizeChange }: PdfViewportProps) {
  const { state, dispatch } = useAppStore();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState({ width: 900, height: 700 });
  const [localScrollTop, setLocalScrollTop] = useState(doc.scrollTop);
  const initializedFitRef = useRef<Set<string>>(new Set());
  const panStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
  } | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const scrollRafRef = useRef<number | null>(null);
  const restoredDocIdRef = useRef<string | null>(null);

  const pageGap = state.settings.pageGap === 'compact' ? 8 : 16;

  // Observe container dimensions
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = (w: number, h: number) => {
      if (w > 0 && h > 0) {
        setContainerSize({ width: w, height: h });
        onViewportSizeChange({ width: w, height: h });
      }
    };
    update(el.clientWidth, el.clientHeight);
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        update(entry.contentRect.width, entry.contentRect.height);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [doc.id, doc.status, onViewportSizeChange]);

  // Apply initial Fit mode once when a document finishes loading
  useEffect(() => {
    if (doc.status !== 'ready') return;
    if (initializedFitRef.current.has(doc.id)) return;
    if (containerSize.width < 100) return;

    initializedFitRef.current.add(doc.id);
    const firstDim = doc.pageDimensions[0] ?? { width: 612, height: 792 };
    if (doc.fitMode === 'fit-width') {
      const scale = computeFitWidthScale(firstDim, doc.rotation, containerSize.width);
      dispatch({ type: 'SET_FIT_MODE', id: doc.id, fitMode: 'fit-width', computedZoom: scale });
    } else if (doc.fitMode === 'fit-page') {
      const scale = computeFitPageScale(
        firstDim,
        doc.rotation,
        containerSize.width,
        containerSize.height
      );
      dispatch({ type: 'SET_FIT_MODE', id: doc.id, fitMode: 'fit-page', computedZoom: scale });
    }
  }, [doc.id, doc.status, doc.fitMode, doc.pageDimensions, doc.rotation, containerSize, dispatch]);

  // Compute virtual page layout
  const layout = useMemo(
    () => buildVirtualLayout(doc.pageDimensions, doc.zoom, doc.rotation, pageGap, 16),
    [doc.pageDimensions, doc.zoom, doc.rotation, pageGap]
  );

  // Restore scroll position cleanly before paint when switching back to an open tab
  useLayoutEffect(() => {
    if (doc.status !== 'ready') return;
    const el = scrollRef.current;
    if (!el) return;
    if (restoredDocIdRef.current !== doc.id) {
      restoredDocIdRef.current = doc.id;
      const targetTop = doc.scrollTop;
      el.scrollTop = targetTop;
      setLocalScrollTop(targetTop);
    }
  }, [doc.id, doc.status, doc.scrollTop]);

  // Execute explicit jump-to-page or scroll requests (page box, prev/next, bookmarks, thumbnails, Find)
  const lastHandledReqRef = useRef<Record<string, number>>({});
  useEffect(() => {
    if (doc.status !== 'ready') return;
    if (doc.scrollTargetPage === null && doc.scrollTargetTop === null) return;
    if (lastHandledReqRef.current[doc.id] === doc.scrollRequestId) return;

    const el = scrollRef.current;
    if (!el) return;

    lastHandledReqRef.current[doc.id] = doc.scrollRequestId;
    const behavior: ScrollBehavior = state.settings.smoothScrollOnJump ? 'smooth' : 'auto';

    if (doc.scrollTargetPage !== null) {
      const slot = layout.slots[doc.scrollTargetPage - 1];
      if (slot) {
        const target = Math.max(0, slot.top - 12);
        el.scrollTo({ top: target, behavior });
        setLocalScrollTop(target);
        dispatch({ type: 'SET_SCROLL_TOP', id: doc.id, scrollTop: target });
      }
    } else if (doc.scrollTargetTop !== null) {
      el.scrollTo({ top: doc.scrollTargetTop, behavior });
      setLocalScrollTop(doc.scrollTargetTop);
      dispatch({ type: 'SET_SCROLL_TOP', id: doc.id, scrollTop: doc.scrollTargetTop });
    }
    dispatch({ type: 'CLEAR_SCROLL_REQUEST', id: doc.id });
  }, [
    doc.id,
    doc.status,
    doc.scrollRequestId,
    doc.scrollTargetPage,
    doc.scrollTargetTop,
    layout.slots,
    state.settings.smoothScrollOnJump,
    dispatch,
  ]);

  // Group find matches by page number for O(1) lookup per visible page
  const matchesByPage = useMemo(() => {
    const map = new Map<number, SearchMatch[]>();
    if (!doc.find.open || !doc.find.query) return map;
    for (const m of doc.find.matches) {
      const list = map.get(m.pageNumber);
      if (list) list.push(m);
      else map.set(m.pageNumber, [m]);
    }
    return map;
  }, [doc.find.open, doc.find.query, doc.find.matches]);

  const activeGlobalMatch =
    doc.find.open && doc.find.activeMatchIndex >= 0
      ? doc.find.matches[doc.find.activeMatchIndex] ?? null
      : null;

  const { startIndex, endIndex } = useMemo(
    () => getVisiblePageRange(layout.slots, localScrollTop, containerSize.height, 2),
    [layout.slots, localScrollTop, containerSize.height]
  );

  const visibleSlots =
    endIndex >= startIndex ? layout.slots.slice(startIndex, endIndex + 1) : [];

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nextTop = el.scrollTop;
    setLocalScrollTop(nextTop);

    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      dispatch({ type: 'SET_SCROLL_TOP', id: doc.id, scrollTop: nextTop });
      const pageNum = getCurrentPageNumber(layout.slots, nextTop, el.clientHeight);
      dispatch({ type: 'SET_CURRENT_PAGE', id: doc.id, page: pageNum });
    });
  }, [doc.id, layout.slots, dispatch]);

  const handleDimensionKnown = useCallback(
    (pageNumber: number, dim: PageDimension) => {
      dispatch({ type: 'UPDATE_PAGE_DIMENSION', id: doc.id, pageNumber, dim });
    },
    [doc.id, dispatch]
  );

  // Hand tool drag-to-pan handlers
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (doc.toolMode !== 'hand' || e.button !== 0) return;
    const el = scrollRef.current;
    if (!el) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    panStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: el.scrollLeft,
      startScrollTop: el.scrollTop,
    };
    setIsPanning(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    const el = scrollRef.current;
    if (!pan || !pan.active || !el) return;
    el.scrollLeft = pan.startScrollLeft - (e.clientX - pan.startX);
    el.scrollTop = pan.startScrollTop - (e.clientY - pan.startY);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (panStateRef.current?.active) {
      panStateRef.current = null;
      setIsPanning(false);
      try {
        scrollRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  if (doc.status === 'password-required') {
    return <PasswordDialog doc={doc} />;
  }

  if (doc.status === 'error') {
    return <ErrorState doc={doc} />;
  }

  if (doc.status === 'loading') {
    return (
      <div className="flex flex-1 items-center justify-center bg-[#E9EAEE] p-6">
        <div className="rounded border border-[#D6D9E2] bg-white px-5 py-4 text-[13px] text-[#53596B]">
          Opening &ldquo;{doc.name}&rdquo;…
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-w-0 flex-1 flex-col bg-[#E9EAEE]">
      <FindBar doc={doc} />

      <div
        ref={scrollRef}
        data-testid="pdf-viewport-scroll"
        data-current-page={doc.currentPage}
        data-num-pages={doc.numPages}
        data-zoom-percent={Math.round(doc.zoom * 100)}
        onScroll={handleScroll}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={`folio-scroll relative flex-1 overflow-auto bg-[#E9EAEE] ${
          doc.toolMode === 'hand'
            ? isPanning
              ? 'folio-hand-mode cursor-grabbing select-none'
              : 'folio-hand-mode cursor-grab select-none'
            : ''
        }`}
      >
        <div
          style={{
            height: `${layout.totalHeight}px`,
            minWidth: `${layout.maxWidth + 48}px`,
            position: 'relative',
          }}
        >
          {visibleSlots.map((slot) => {
            const pageMatches = matchesByPage.get(slot.pageNumber) ?? [];
            const activeLocalIndex =
              activeGlobalMatch && activeGlobalMatch.pageNumber === slot.pageNumber
                ? pageMatches.findIndex(
                    (m) => m.matchIndex === activeGlobalMatch.matchIndex
                  )
                : -1;

            return (
              <div
                key={slot.pageNumber}
                style={{
                  position: 'absolute',
                  top: `${slot.top}px`,
                  left: 0,
                  right: 0,
                  height: `${slot.height}px`,
                }}
              >
                <PdfPageView
                  doc={doc}
                  docId={doc.id}
                  pageNumber={slot.pageNumber}
                  width={slot.width}
                  height={slot.height}
                  zoom={doc.zoom}
                  rotation={doc.rotation}
                  findQuery={doc.find.open ? doc.find.query : ''}
                  findCaseSensitive={doc.find.caseSensitive}
                  activePageMatchLocalIndex={activeLocalIndex}
                  pageMatches={pageMatches}
                  onDimensionKnown={handleDimensionKnown}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
