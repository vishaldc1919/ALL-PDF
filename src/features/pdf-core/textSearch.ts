export interface SearchMatch {
  matchIndex: number; // global 0-based index across document
  pageNumber: number; // 1-based
  startOffset: number; // char offset within page concatenated text
  length: number;
}

export interface PageTextIndex {
  pageNumber: number;
  text: string;
  itemOffsets: number[];
}

/**
 * Finds all non-overlapping occurrences of `query` in a single page's text.
 */
export function findMatchesInText(
  text: string,
  query: string,
  caseSensitive: boolean
): Array<{ startOffset: number; length: number }> {
  if (!query || !text) return [];

  const haystack = caseSensitive ? text : text.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  const matches: Array<{ startOffset: number; length: number }> = [];

  let cursor = 0;
  while (cursor <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, cursor);
    if (idx === -1) break;
    matches.push({ startOffset: idx, length: needle.length });
    cursor = idx + Math.max(1, needle.length);
  }

  return matches;
}

/**
 * Searches across all extracted page texts and returns ordered SearchMatch records.
 */
export function searchPages(
  pages: Array<{ pageNumber: number; text: string }>,
  query: string,
  caseSensitive: boolean
): SearchMatch[] {
  const trimmed = query;
  if (!trimmed) return [];

  const results: SearchMatch[] = [];
  for (const page of pages) {
    const pageHits = findMatchesInText(page.text, trimmed, caseSensitive);
    for (const hit of pageHits) {
      results.push({
        matchIndex: results.length,
        pageNumber: page.pageNumber,
        startOffset: hit.startOffset,
        length: hit.length,
      });
    }
  }
  return results;
}

/**
 * Cycles active match index forward or backward, wrapping cleanly around document bounds.
 */
export function stepMatchIndex(
  currentIndex: number,
  totalMatches: number,
  direction: 'next' | 'prev'
): number {
  if (totalMatches <= 0) return -1;
  if (currentIndex < 0 || currentIndex >= totalMatches) {
    return direction === 'next' ? 0 : totalMatches - 1;
  }
  if (direction === 'next') {
    return (currentIndex + 1) % totalMatches;
  }
  return (currentIndex - 1 + totalMatches) % totalMatches;
}
