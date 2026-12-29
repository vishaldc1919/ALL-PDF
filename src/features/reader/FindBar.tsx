import { useEffect, useRef } from 'react';
import {
  ChevronDown20Regular,
  ChevronUp20Regular,
  Dismiss16Regular,
} from '@fluentui/react-icons';
import { useAppStore } from '../../store/StoreContext';
import type { DocumentTabState } from '../../store/types';
import { getPageText } from '../pdf-core/pdfService';
import { findMatchesInText, type SearchMatch } from '../pdf-core/textSearch';

export function FindBar({ doc }: { doc: DocumentTabState }) {
  const { dispatch } = useAppStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const searchRunIdRef = useRef(0);

  const { open, query, caseSensitive, searching, progress, matches, activeMatchIndex } = doc.find;

  // Focus & select search box whenever Find opens
  useEffect(() => {
    if (open) {
      window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 0);
    }
  }, [open, doc.id]);

  // Run non-blocking incremental search across all pages when query/case changes
  useEffect(() => {
    if (!open || doc.status !== 'ready') return;

    const runId = ++searchRunIdRef.current;
    if (!query) {
      dispatch({ type: 'SET_FIND_RESULTS', id: doc.id, matches: [], activeIndex: -1 });
      return;
    }

    const timer = window.setTimeout(async () => {
      const allMatches: SearchMatch[] = [];
      const total = doc.numPages;

      dispatch({ type: 'SET_FIND_SEARCHING', id: doc.id, searching: true, progress: 0 });

      for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
        if (searchRunIdRef.current !== runId) return;

        try {
          const text = await getPageText(doc.id, pageNumber);
          if (searchRunIdRef.current !== runId) return;

          const hits = findMatchesInText(text, query, caseSensitive);
          for (const hit of hits) {
            allMatches.push({
              matchIndex: allMatches.length,
              pageNumber,
              startOffset: hit.startOffset,
              length: hit.length,
            });
          }
        } catch {
          // Skip unreadable page without breaking search
        }

        // Yield every 8 pages so UI stays responsive during large 500-page searches
        if (pageNumber % 8 === 0) {
          dispatch({
            type: 'SET_FIND_SEARCHING',
            id: doc.id,
            searching: true,
            progress: pageNumber / total,
          });
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      if (searchRunIdRef.current !== runId) return;

      // Pick first match on or after current page for ergonomic navigation
      let initialActive = -1;
      if (allMatches.length > 0) {
        const atOrAfter = allMatches.findIndex((m) => m.pageNumber >= doc.currentPage);
        initialActive = atOrAfter >= 0 ? atOrAfter : 0;
      }

      dispatch({
        type: 'SET_FIND_RESULTS',
        id: doc.id,
        matches: allMatches,
        activeIndex: initialActive,
      });

      if (initialActive >= 0) {
        dispatch({
          type: 'REQUEST_JUMP_TO_PAGE',
          id: doc.id,
          page: allMatches[initialActive].pageNumber,
        });
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
    };
  }, [doc.id, doc.status, doc.numPages, open, query, caseSensitive, dispatch]);

  if (!open) return null;

  const hasMatches = matches.length > 0;
  const statusLabel = searching
    ? `${Math.round(progress * 100)}%`
    : query
    ? hasMatches
      ? `${activeMatchIndex + 1} / ${matches.length}`
      : '0 / 0'
    : '';

  return (
    <div
      role="search"
      aria-label="Find in document"
      className="no-print absolute top-3 right-5 z-20 flex items-center gap-1 rounded border border-[#BFC4D1] bg-white px-2 py-1.5 shadow-md"
    >
      <input
        ref={inputRef}
        type="text"
        aria-label="Find text"
        placeholder="Find in document"
        value={query}
        onChange={(e) =>
          dispatch({ type: 'SET_FIND_QUERY', id: doc.id, query: e.target.value })
        }
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (hasMatches) {
              dispatch({
                type: 'STEP_FIND_MATCH',
                id: doc.id,
                direction: e.shiftKey ? 'prev' : 'next',
              });
            }
          } else if (e.key === 'Escape') {
            e.preventDefault();
            dispatch({ type: 'SET_FIND_OPEN', id: doc.id, open: false });
          }
        }}
        className="h-7 w-48 rounded border border-[#C6CBD6] bg-[#F8F9FB] px-2 text-[12.5px] text-[#1E2028] placeholder:text-[#6C7387] focus:border-[#3F51B5] focus:bg-white"
      />

      <span
        aria-live="polite"
        data-testid="find-match-count"
        className="min-w-[52px] px-1 text-center text-[11.5px] text-[#53596B] tabular-nums whitespace-nowrap"
      >
        {statusLabel}
      </span>

      <button
        type="button"
        aria-label="Match case"
        aria-pressed={caseSensitive}
        title="Match case"
        onClick={() => dispatch({ type: 'TOGGLE_FIND_CASE_SENSITIVE', id: doc.id })}
        className={`flex h-7 w-7 items-center justify-center rounded text-[11.5px] font-semibold transition-colors ${
          caseSensitive
            ? 'bg-[#ECEFFA] text-[#3F51B5]'
            : 'text-[#53596B] hover:bg-[#ECEDF2] hover:text-[#1E2028]'
        }`}
      >
        Aa
      </button>

      <div className="mx-0.5 h-4 w-px bg-[#D6D9E2]" aria-hidden="true" />

      <button
        type="button"
        disabled={!hasMatches}
        aria-label="Previous match"
        title="Previous match (Shift+Enter)"
        onClick={() =>
          dispatch({ type: 'STEP_FIND_MATCH', id: doc.id, direction: 'prev' })
        }
        className={`flex h-7 w-7 items-center justify-center rounded transition-colors ${
          hasMatches ? 'text-[#1E2028] hover:bg-[#ECEDF2]' : 'cursor-not-allowed text-[#A8AEBD]'
        }`}
      >
        <ChevronUp20Regular className="h-4 w-4" />
      </button>

      <button
        type="button"
        disabled={!hasMatches}
        aria-label="Next match"
        title="Next match (Enter)"
        onClick={() =>
          dispatch({ type: 'STEP_FIND_MATCH', id: doc.id, direction: 'next' })
        }
        className={`flex h-7 w-7 items-center justify-center rounded transition-colors ${
          hasMatches ? 'text-[#1E2028] hover:bg-[#ECEDF2]' : 'cursor-not-allowed text-[#A8AEBD]'
        }`}
      >
        <ChevronDown20Regular className="h-4 w-4" />
      </button>

      <button
        type="button"
        aria-label="Close find bar"
        title="Close (Esc)"
        onClick={() => dispatch({ type: 'SET_FIND_OPEN', id: doc.id, open: false })}
        className="flex h-7 w-7 items-center justify-center rounded text-[#53596B] hover:bg-[#ECEDF2] hover:text-[#1E2028]"
      >
        <Dismiss16Regular className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
