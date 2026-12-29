import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hexToRgbUnit,
  pageToViewportPoint,
  pageToViewportRect,
  parsePageRange,
  viewportToPagePoint,
  viewportToPageRect,
  wrapTextSimple,
} from './pdfEditorMath';

test('viewportToPagePoint and pageToViewportPoint round-trip for all rotations', () => {
  const pts = [
    { x: 0.15, y: 0.25 },
    { x: 0.8, y: 0.12 },
    { x: 0.5, y: 0.5 },
  ];
  for (const rot of [0, 90, 180, 270, 360]) {
    for (const pt of pts) {
      const vp = pageToViewportPoint(pt.x, pt.y, rot);
      const back = viewportToPagePoint(vp.x, vp.y, rot);
      assert.ok(Math.abs(back.x - pt.x) < 1e-9, `x mismatch at rot=${rot}`);
      assert.ok(Math.abs(back.y - pt.y) < 1e-9, `y mismatch at rot=${rot}`);
    }
  }
});

test('pageToViewportRect and viewportToPageRect round-trip for all rotations', () => {
  const rect = { x: 0.1, y: 0.2, w: 0.35, h: 0.15 };
  for (const rot of [0, 90, 180, 270]) {
    const vr = pageToViewportRect(rect, rot);
    const back = viewportToPageRect(vr, rot);
    assert.ok(Math.abs(back.x - rect.x) < 1e-9);
    assert.ok(Math.abs(back.y - rect.y) < 1e-9);
    assert.ok(Math.abs(back.w - rect.w) < 1e-9);
    assert.ok(Math.abs(back.h - rect.h) < 1e-9);
  }
});

test('parsePageRange handles valid ranges, reversed ranges, duplicates, and errors', () => {
  assert.deepEqual(parsePageRange('1-3, 5, 2', 10), { pages: [1, 2, 3, 5] });
  assert.deepEqual(parsePageRange('4-2', 6), { pages: [2, 3, 4] });
  assert.ok(parsePageRange('', 5).error);
  assert.ok(parsePageRange('0-2', 5).error);
  assert.ok(parsePageRange('1-8', 5).error);
  assert.ok(parsePageRange('abc', 5).error);
});

test('hexToRgbUnit converts hex strings accurately with fallback', () => {
  const [r, g, b] = hexToRgbUnit('#FF0080');
  assert.equal(r, 1);
  assert.equal(g, 0);
  assert.ok(Math.abs(b - 128 / 255) < 1e-6);
  const fallback = hexToRgbUnit('bad');
  assert.equal(fallback.length, 3);
});

test('wrapTextSimple breaks lines and preserves blank paragraphs', () => {
  const lines = wrapTextSimple('one two three four five six\n\nlast line', 12);
  assert.deepEqual(lines, ['one two', 'three four', 'five six', '', 'last line']);
});
