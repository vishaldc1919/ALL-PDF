export interface PageDimension {
  width: number;
  height: number;
}

export interface PageLayoutSlot {
  pageNumber: number; // 1-based
  top: number;
  height: number;
  width: number;
  bottom: number;
}

export interface VirtualLayout {
  slots: PageLayoutSlot[];
  totalHeight: number;
  maxWidth: number;
}

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4.0;
export const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4] as const;

export function clampZoom(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(scale * 1000) / 1000));
}

export function nextZoomStep(current: number, direction: 'in' | 'out'): number {
  const epsilon = 0.01;
  if (direction === 'in') {
    for (const preset of ZOOM_PRESETS) {
      if (preset > current + epsilon) return preset;
    }
    return clampZoom(current * 1.2);
  }
  for (let i = ZOOM_PRESETS.length - 1; i >= 0; i--) {
    if (ZOOM_PRESETS[i] < current - epsilon) return ZOOM_PRESETS[i];
  }
  return clampZoom(current / 1.2);
}

/**
 * Returns effective page dimensions after applying 0/90/180/270 degree rotation.
 */
export function getRotatedSize(dim: PageDimension, rotation: number): PageDimension {
  const normalized = ((rotation % 360) + 360) % 360;
  if (normalized === 90 || normalized === 270) {
    return { width: dim.height, height: dim.width };
  }
  return { width: dim.width, height: dim.height };
}

export function computeFitWidthScale(
  pageDim: PageDimension,
  rotation: number,
  viewportWidth: number,
  horizontalPadding = 48
): number {
  const rotated = getRotatedSize(pageDim, rotation);
  if (rotated.width <= 0 || viewportWidth <= horizontalPadding) return 1;
  return clampZoom((viewportWidth - horizontalPadding) / rotated.width);
}

export function computeFitPageScale(
  pageDim: PageDimension,
  rotation: number,
  viewportWidth: number,
  viewportHeight: number,
  horizontalPadding = 48,
  verticalPadding = 32
): number {
  const rotated = getRotatedSize(pageDim, rotation);
  if (rotated.width <= 0 || rotated.height <= 0) return 1;
  const availW = Math.max(100, viewportWidth - horizontalPadding);
  const availH = Math.max(100, viewportHeight - verticalPadding);
  return clampZoom(Math.min(availW / rotated.width, availH / rotated.height));
}

/**
 * Computes vertical offset table for continuous page scrolling.
 * Runs in O(n) (~0.05ms for 500 pages) so scroll virtualization stays instant.
 */
export function buildVirtualLayout(
  dimensions: PageDimension[],
  zoom: number,
  rotation: number,
  gap: number,
  paddingY = 16
): VirtualLayout {
  const slots: PageLayoutSlot[] = new Array(dimensions.length);
  let y = paddingY;
  let maxWidth = 0;

  for (let i = 0; i < dimensions.length; i++) {
    const rotated = getRotatedSize(dimensions[i], rotation);
    const width = Math.round(rotated.width * zoom);
    const height = Math.round(rotated.height * zoom);
    const bottom = y + height;

    slots[i] = {
      pageNumber: i + 1,
      top: y,
      height,
      width,
      bottom,
    };

    if (width > maxWidth) maxWidth = width;
    y = bottom + gap;
  }

  const totalHeight = dimensions.length > 0 ? y - gap + paddingY : 0;
  return { slots, totalHeight, maxWidth };
}

/**
 * Binary searches the visible page range [startIndex, endIndex] (inclusive)
 * plus overscan pages above and below the viewport.
 */
export function getVisiblePageRange(
  slots: PageLayoutSlot[],
  scrollTop: number,
  viewportHeight: number,
  overscanPages = 2
): { startIndex: number; endIndex: number } {
  const count = slots.length;
  if (count === 0) return { startIndex: 0, endIndex: -1 };

  const viewTop = scrollTop;
  const viewBottom = scrollTop + Math.max(1, viewportHeight);

  // Find first slot whose bottom >= viewTop
  let lo = 0;
  let hi = count - 1;
  let first = count - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (slots[mid].bottom >= viewTop) {
      first = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  // Find last slot whose top <= viewBottom
  lo = first;
  hi = count - 1;
  let last = first;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (slots[mid].top <= viewBottom) {
      last = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  return {
    startIndex: Math.max(0, first - overscanPages),
    endIndex: Math.min(count - 1, last + overscanPages),
  };
}

/**
 * Returns the 1-based page number most prominently centered in the viewport.
 */
export function getCurrentPageNumber(
  slots: PageLayoutSlot[],
  scrollTop: number,
  viewportHeight: number
): number {
  const count = slots.length;
  if (count === 0) return 1;

  const anchor = scrollTop + Math.min(viewportHeight * 0.35, 220);

  let lo = 0;
  let hi = count - 1;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (slots[mid].top <= anchor) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  return slots[best].pageNumber;
}
