export interface NormalizedPoint {
  x: number; // 0..1 relative to unrotated PDF page width
  y: number; // 0..1 relative to unrotated PDF page height (0 = top, 1 = bottom)
}

export interface NormalizedRect {
  x: number; // 0..1 left
  y: number; // 0..1 top
  w: number; // 0..1 width
  h: number; // 0..1 height
}

/**
 * Converts a normalized top-left screen point (0..1) on a rotated viewport
 * back into unrotated PDF top-left coordinates (0..1).
 */
export function viewportToPagePoint(
  vx: number,
  vy: number,
  rotation: number
): NormalizedPoint {
  const norm = ((rotation % 360) + 360) % 360;
  if (norm === 90) return { x: vy, y: 1 - vx };
  if (norm === 180) return { x: 1 - vx, y: 1 - vy };
  if (norm === 270) return { x: 1 - vy, y: vx };
  return { x: vx, y: vy };
}

/**
 * Converts an unrotated PDF top-left point (0..1) into rotated viewport (0..1).
 */
export function pageToViewportPoint(
  px: number,
  py: number,
  rotation: number
): NormalizedPoint {
  const norm = ((rotation % 360) + 360) % 360;
  if (norm === 90) return { x: 1 - py, y: px };
  if (norm === 180) return { x: 1 - px, y: 1 - py };
  if (norm === 270) return { x: py, y: 1 - px };
  return { x: px, y: py };
}

export function pageToViewportRect(rect: NormalizedRect, rotation: number): NormalizedRect {
  const p1 = pageToViewportPoint(rect.x, rect.y, rotation);
  const p2 = pageToViewportPoint(rect.x + rect.w, rect.y + rect.h, rotation);
  const left = Math.min(p1.x, p2.x);
  const top = Math.min(p1.y, p2.y);
  return {
    x: left,
    y: top,
    w: Math.abs(p2.x - p1.x),
    h: Math.abs(p2.y - p1.y),
  };
}

export function viewportToPageRect(rect: NormalizedRect, rotation: number): NormalizedRect {
  const p1 = viewportToPagePoint(rect.x, rect.y, rotation);
  const p2 = viewportToPagePoint(rect.x + rect.w, rect.y + rect.h, rotation);
  const left = Math.min(p1.x, p2.x);
  const top = Math.min(p1.y, p2.y);
  return {
    x: clamp01(left),
    y: clamp01(top),
    w: clamp01(Math.abs(p2.x - p1.x)),
    h: clamp01(Math.abs(p2.y - p1.y)),
  };
}

export function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

/**
 * Parses a human page range like "1-3, 5, 8-10" into sorted unique 1-based page numbers.
 */
export function parsePageRange(input: string, maxPages: number): { pages: number[]; error?: string } {
  if (maxPages <= 0) return { pages: [], error: 'Document has no pages.' };
  const trimmed = input.trim();
  if (!trimmed) return { pages: [], error: 'Enter a page range such as 1-3, 5.' };

  const set = new Set<number>();
  const parts = trimmed.split(',');
  for (const part of parts) {
    const token = part.trim();
    if (!token) continue;
    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const a = parseInt(rangeMatch[1], 10);
      const b = parseInt(rangeMatch[2], 10);
      if (a < 1 || b < 1 || a > maxPages || b > maxPages) {
        return { pages: [], error: `Page range "${token}" is outside 1–${maxPages}.` };
      }
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      for (let p = start; p <= end; p++) set.add(p);
    } else if (/^\d+$/.test(token)) {
      const n = parseInt(token, 10);
      if (n < 1 || n > maxPages) {
        return { pages: [], error: `Page ${n} is outside 1–${maxPages}.` };
      }
      set.add(n);
    } else {
      return { pages: [], error: `Invalid page range entry "${token}".` };
    }
  }

  const pages = Array.from(set).sort((x, y) => x - y);
  if (pages.length === 0) return { pages: [], error: 'No valid pages selected.' };
  return { pages };
}

/**
 * Converts hex color like "#FACC15" into normalized PDF RGB [0..1, 0..1, 0..1].
 */
export function hexToRgbUnit(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0.247, 0.318, 0.71]; // fallback #3F51B5
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

/**
 * Splits text into wrapped lines fitting within maxWidth using approximate glyph width ratio.
 */
export function wrapTextSimple(text: string, maxCharsPerLine: number): string[] {
  const limit = Math.max(10, Math.floor(maxCharsPerLine));
  const out: string[] = [];
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  for (const para of paragraphs) {
    if (!para.trim()) {
      out.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let line = '';
    for (const word of words) {
      if (!line) {
        if (word.length <= limit) {
          line = word;
        } else {
          for (let i = 0; i < word.length; i += limit) {
            out.push(word.slice(i, i + limit));
          }
          line = '';
        }
      } else if (line.length + 1 + word.length <= limit) {
        line += ' ' + word;
      } else {
        out.push(line);
        if (word.length <= limit) {
          line = word;
        } else {
          for (let i = 0; i < word.length; i += limit) {
            out.push(word.slice(i, i + limit));
          }
          line = '';
        }
      }
    }
    if (line) out.push(line);
  }
  return out;
}
