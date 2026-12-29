import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownload20Regular,
  Attach20Regular,
  ChevronDown20Regular,
  ChevronRight20Regular,
  Dismiss16Regular,
} from '@fluentui/react-icons';
import { useAppStore } from '../../store/StoreContext';
import type { DocumentTabState, PdfOutlineNode } from '../../store/types';
import { getAttachmentBytes, getPdfSession } from '../pdf-core/pdfService';
import { formatFileSize } from '../pdf-core/pdfValidation';
import { platformService } from '../../platform/browserPlatform';
import { CommentsDrawer } from '../editor/CommentsDrawer';
import { FillFormDrawer } from '../editor/FillFormDrawer';

const THUMB_ITEM_HEIGHT = 178; // Fixed slot height for fast 500-page virtualization
const THUMB_OVERSCAN = 4;

function ThumbnailCell({
  docId,
  pageNumber,
  rotation,
  isCurrent,
  onSelect,
}: {
  docId: string;
  pageNumber: number;
  rotation: number;
  isCurrent: boolean;
  onSelect: (page: number) => void;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const session = getPdfSession(docId);
    if (!session || !session.proxy) return;

    const cacheKey = pageNumber * 10 + (rotation / 90);
    const cached = session.thumbnailCache.get(cacheKey);
    if (cached) {
      setDataUrl(cached);
      return;
    }

    setDataUrl(null);
    const timer = window.setTimeout(async () => {
      if (cancelled || session.destroyed || !session.proxy) return;
      try {
        const page = await session.proxy.getPage(pageNumber);
        if (cancelled) return;
        const baseViewport = page.getViewport({ scale: 1, rotation });
        const targetWidth = 112;
        const scale = targetWidth / Math.max(1, baseViewport.width);
        const viewport = page.getViewport({ scale, rotation });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const task = page.render({ canvas, viewport });
        await task.promise;
        if (cancelled) return;

        const url = canvas.toDataURL('image/jpeg', 0.72);
        // Keep thumbnail cache bounded to avoid excessive memory on huge docs
        if (session.thumbnailCache.size > 120) {
          const oldest = session.thumbnailCache.keys().next().value;
          if (oldest !== undefined) session.thumbnailCache.delete(oldest);
        }
        session.thumbnailCache.set(cacheKey, url);
        setDataUrl(url);
      } catch {
        // Ignore cancelled render
      }
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [docId, pageNumber, rotation]);

  return (
    <button
      type="button"
      onClick={() => onSelect(pageNumber)}
      aria-label={`Go to page ${pageNumber}`}
      aria-current={isCurrent ? 'page' : undefined}
      className="flex h-full w-full flex-col items-center justify-center gap-1.5 rounded px-2 py-2 transition-colors hover:bg-[#ECEDF2]"
    >
      <div
        className={`flex h-[136px] w-[112px] items-center justify-center overflow-hidden border bg-white ${
          isCurrent
            ? 'border-[#3F51B5] ring-2 ring-[#3F51B5]/35'
            : 'border-[#CFD3DD]'
        }`}
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`Page ${pageNumber} thumbnail`}
            className="max-h-full max-w-full object-contain"
            draggable={false}
          />
        ) : (
          <div className="text-[11px] text-[#8F96A8] tabular-nums">{pageNumber}</div>
        )}
      </div>
      <span
        className={`text-[11.5px] tabular-nums ${
          isCurrent ? 'font-semibold text-[#3F51B5]' : 'text-[#53596B]'
        }`}
      >
        {pageNumber}
      </span>
    </button>
  );
}

function VirtualThumbnails({ doc }: { doc: DocumentTabState }) {
  const { dispatch } = useAppStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [height, setHeight] = useState(600);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setHeight(entry.contentRect.height);
      }
    });
    observer.observe(el);
    setHeight(el.clientHeight || 600);
    return () => observer.disconnect();
  }, []);

  // Keep active page thumbnail visible when navigating externally
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const itemTop = (doc.currentPage - 1) * THUMB_ITEM_HEIGHT;
    const itemBottom = itemTop + THUMB_ITEM_HEIGHT;
    if (itemTop < el.scrollTop || itemBottom > el.scrollTop + el.clientHeight) {
      el.scrollTop = Math.max(0, itemTop - el.clientHeight / 2 + THUMB_ITEM_HEIGHT / 2);
    }
  }, [doc.id, doc.currentPage]);

  const { start, end } = useMemo(() => {
    const s = Math.max(0, Math.floor(scrollTop / THUMB_ITEM_HEIGHT) - THUMB_OVERSCAN);
    const e = Math.min(
      doc.numPages - 1,
      Math.ceil((scrollTop + height) / THUMB_ITEM_HEIGHT) + THUMB_OVERSCAN
    );
    return { start: s, end: e };
  }, [scrollTop, height, doc.numPages]);

  const visiblePages: number[] = [];
  for (let i = start; i <= end; i++) {
    visiblePages.push(i + 1);
  }

  return (
    <div
      ref={containerRef}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      className="folio-scroll relative flex-1 overflow-y-auto px-2 py-2"
    >
      <div style={{ height: `${doc.numPages * THUMB_ITEM_HEIGHT}px`, position: 'relative' }}>
        {visiblePages.map((pageNumber) => (
          <div
            key={pageNumber}
            style={{
              position: 'absolute',
              top: `${(pageNumber - 1) * THUMB_ITEM_HEIGHT}px`,
              left: 0,
              right: 0,
              height: `${THUMB_ITEM_HEIGHT}px`,
            }}
          >
            <ThumbnailCell
              docId={doc.id}
              pageNumber={pageNumber}
              rotation={doc.rotation}
              isCurrent={doc.currentPage === pageNumber}
              onSelect={(page) =>
                dispatch({ type: 'REQUEST_JUMP_TO_PAGE', id: doc.id, page })
              }
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function BookmarkItem({
  node,
  depth,
  currentPage,
  onJump,
}: {
  node: PdfOutlineNode;
  depth: number;
  currentPage: number;
  onJump: (page: number) => void;
}) {
  const [expanded, setExpanded] = useState(depth === 0);
  const hasChildren = node.children.length > 0;
  const isCurrent = node.pageNumber !== null && node.pageNumber === currentPage;

  return (
    <li>
      <div
        className={`flex items-center rounded transition-colors hover:bg-[#ECEDF2] ${
          isCurrent ? 'bg-[#ECEFFA] text-[#3F51B5]' : 'text-[#1E2028]'
        }`}
        style={{ paddingLeft: `${Math.min(depth * 14, 56) + 4}px` }}
      >
        {hasChildren ? (
          <button
            type="button"
            aria-label={expanded ? `Collapse ${node.title}` : `Expand ${node.title}`}
            onClick={() => setExpanded((v) => !v)}
            className="flex h-6 w-5 shrink-0 items-center justify-center text-[#53596B] hover:text-[#1E2028]"
          >
            {expanded ? (
              <ChevronDown20Regular className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight20Regular className="h-3.5 w-3.5" />
            )}
          </button>
        ) : (
          <span className="w-5 shrink-0" />
        )}
        <button
          type="button"
          disabled={node.pageNumber === null}
          title={node.title}
          onClick={() => {
            if (node.pageNumber !== null) onJump(node.pageNumber);
          }}
          className="flex min-w-0 flex-1 items-center justify-between gap-2 py-1.5 pr-2 text-left text-[12.5px] disabled:cursor-default disabled:text-[#6C7387]"
        >
          <span className="truncate">{node.title}</span>
          {node.pageNumber !== null && (
            <span className="shrink-0 text-[11px] text-[#6C7387] tabular-nums">
              {node.pageNumber}
            </span>
          )}
        </button>
      </div>
      {hasChildren && expanded && (
        <ul className="mt-0.5" role="group">
          {node.children.map((child) => (
            <BookmarkItem
              key={child.id}
              node={child}
              depth={depth + 1}
              currentPage={currentPage}
              onJump={onJump}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function LeftDrawer() {
  const { state, activeDocument, dispatch } = useAppStore();

  if (!activeDocument || !state.leftRailTab) {
    return null;
  }

  const titleMap = {
    thumbnails: 'Thumbnails',
    bookmarks: 'Bookmarks',
    attachments: 'Attachments',
    comments: 'Comments',
    forms: 'Form Fields',
  } as const;

  const isReady = activeDocument.status === 'ready';

  return (
    <aside
      aria-label={titleMap[state.leftRailTab]}
      className="no-print flex w-[236px] shrink-0 flex-col border-r border-[#D6D9E2] bg-white"
    >
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#E5E7EE] px-3">
        <div className="flex items-center gap-2">
          <h2 className="text-[12.5px] font-semibold text-[#1E2028]">
            {titleMap[state.leftRailTab]}
          </h2>
          {state.leftRailTab === 'thumbnails' && isReady && (
            <span className="text-[11.5px] text-[#6C7387] tabular-nums">
              · {activeDocument.numPages}
            </span>
          )}
          {state.leftRailTab === 'comments' && isReady && (
            <span className="text-[11.5px] text-[#6C7387] tabular-nums">
              · {activeDocument.annotations.length}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_LEFT_RAIL_TAB', tab: null })}
          aria-label={`Close ${titleMap[state.leftRailTab]} panel`}
          title="Close panel"
          className="flex h-6 w-6 items-center justify-center rounded text-[#53596B] hover:bg-[#ECEDF2] hover:text-[#1E2028]"
        >
          <Dismiss16Regular className="h-3.5 w-3.5" />
        </button>
      </div>

      {!isReady ? (
        <div className="p-4 text-[12px] text-[#6C7387]">
          {activeDocument.status === 'password-required'
            ? 'Enter the password to view document contents.'
            : activeDocument.status === 'error'
            ? 'Unable to read this document.'
            : 'Loading document…'}
        </div>
      ) : state.leftRailTab === 'thumbnails' ? (
        <VirtualThumbnails doc={activeDocument} />
      ) : state.leftRailTab === 'bookmarks' ? (
        <div className="folio-scroll flex-1 overflow-y-auto p-2">
          {!activeDocument.outlineLoaded ? (
            <p className="px-2 py-3 text-[12px] text-[#6C7387]">Loading bookmarks…</p>
          ) : activeDocument.outline.length === 0 ? (
            <p className="px-2 py-4 text-[12px] text-[#6C7387]">
              This PDF does not contain bookmarks.
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5" role="tree">
              {activeDocument.outline.map((node) => (
                <BookmarkItem
                  key={node.id}
                  node={node}
                  depth={0}
                  currentPage={activeDocument.currentPage}
                  onJump={(page) =>
                    dispatch({ type: 'REQUEST_JUMP_TO_PAGE', id: activeDocument.id, page })
                  }
                />
              ))}
            </ul>
          )}
        </div>
      ) : state.leftRailTab === 'comments' ? (
        <CommentsDrawer doc={activeDocument} />
      ) : state.leftRailTab === 'forms' ? (
        <FillFormDrawer doc={activeDocument} />
      ) : (
        <div className="folio-scroll flex-1 overflow-y-auto p-2">
          {!activeDocument.attachmentsLoaded ? (
            <p className="px-2 py-3 text-[12px] text-[#6C7387]">Checking attachments…</p>
          ) : activeDocument.attachments.length === 0 ? (
            <p className="px-2 py-4 text-[12px] text-[#6C7387]">
              This PDF does not contain embedded attachments.
            </p>
          ) : (
            <ul className="flex flex-col gap-1" role="list">
              {activeDocument.attachments.map((att) => (
                <li
                  key={att.id}
                  className="flex items-start justify-between gap-2 rounded border border-[#E5E7EE] bg-[#F8F9FB] p-2"
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <Attach20Regular className="mt-0.5 h-4 w-4 shrink-0 text-[#53596B]" />
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-medium text-[#1E2028]" title={att.filename}>
                        {att.filename}
                      </p>
                      <p className="text-[11px] text-[#6C7387] tabular-nums">
                        {att.size !== null ? formatFileSize(att.size) : 'Embedded file'}
                      </p>
                      {att.description && (
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-[#53596B]">
                          {att.description}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Download ${att.filename}`}
                    title={`Save ${att.filename} locally`}
                    onClick={async () => {
                      const bytes = await getAttachmentBytes(activeDocument.id, att.id);
                      if (bytes) {
                        await platformService.downloadAttachment(att.filename, bytes);
                      } else {
                        dispatch({
                          type: 'SET_NOTICE',
                          message: `Could not extract attachment "${att.filename}".`,
                        });
                      }
                    }}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#3F51B5] hover:bg-[#ECEFFA]"
                  >
                    <ArrowDownload20Regular className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </aside>
  );
}
