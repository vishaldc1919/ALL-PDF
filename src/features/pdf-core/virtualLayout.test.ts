import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVirtualLayout,
  clampZoom,
  computeFitPageScale,
  computeFitWidthScale,
  getCurrentPageNumber,
  getRotatedSize,
  getVisiblePageRange,
  nextZoomStep,
} from './virtualLayout';

test('swaps dimensions on 90 and 270 degree rotation', () => {
  assert.deepEqual(getRotatedSize({ width: 600, height: 800 }, 0), { width: 600, height: 800 });
  assert.deepEqual(getRotatedSize({ width: 600, height: 800 }, 90), { width: 800, height: 600 });
  assert.deepEqual(getRotatedSize({ width: 600, height: 800 }, 180), { width: 600, height: 800 });
  assert.deepEqual(getRotatedSize({ width: 600, height: 800 }, 270), { width: 800, height: 600 });
});

test('builds accurate cumulative offsets for 500 pages', () => {
  const dims = Array.from({ length: 500 }, () => ({ width: 612, height: 792 }));
  const layout = buildVirtualLayout(dims, 1, 0, 16, 16);
  assert.equal(layout.slots.length, 500);
  assert.equal(layout.slots[0].top, 16);
  assert.equal(layout.slots[0].bottom, 808);
  assert.equal(layout.slots[1].top, 824);
  assert.equal(layout.totalHeight, 16 + 500 * 792 + 499 * 16 + 16);
});

test('binary search returns only visible pages plus overscan for 500-page PDF', () => {
  const dims = Array.from({ length: 500 }, () => ({ width: 612, height: 792 }));
  const layout = buildVirtualLayout(dims, 1, 0, 16, 16);

  const topRange = getVisiblePageRange(layout.slots, 0, 800, 2);
  assert.equal(topRange.startIndex, 0);
  assert.ok(topRange.endIndex <= 5, `expected small mounted range, got ${topRange.endIndex}`);

  const midScrollTop = layout.slots[250].top;
  const midRange = getVisiblePageRange(layout.slots, midScrollTop, 800, 2);
  assert.ok(midRange.startIndex >= 247 && midRange.startIndex <= 250);
  assert.ok(midRange.endIndex >= 251 && midRange.endIndex <= 255);

  const current = getCurrentPageNumber(layout.slots, midScrollTop, 800);
  assert.equal(current, 251);
});

test('zoom clamping and preset stepping work predictably', () => {
  assert.equal(clampZoom(0.05), 0.25);
  assert.equal(clampZoom(9), 4);
  assert.equal(nextZoomStep(1, 'in'), 1.25);
  assert.equal(nextZoomStep(1, 'out'), 0.75);
});

test('fit width and fit page compute correct scales', () => {
  assert.equal(computeFitWidthScale({ width: 600, height: 800 }, 0, 948, 48), 1.5);
  assert.equal(computeFitPageScale({ width: 600, height: 800 }, 0, 648, 432, 48, 32), 0.5);
});
