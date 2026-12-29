import test from 'node:test';
import assert from 'node:assert/strict';
import { findMatchesInText, searchPages, stepMatchIndex } from './textSearch';

test('finds case-insensitive and case-sensitive matches across pages', () => {
  const pages = [
    { pageNumber: 1, text: 'Folio reads PDF files fast. folio stays local.' },
    { pageNumber: 2, text: 'No uploads ever happen in Folio.' },
  ];

  const insensitive = searchPages(pages, 'folio', false);
  assert.equal(insensitive.length, 3);
  assert.equal(insensitive[0].pageNumber, 1);
  assert.equal(insensitive[1].pageNumber, 1);
  assert.equal(insensitive[2].pageNumber, 2);

  const sensitive = searchPages(pages, 'Folio', true);
  assert.equal(sensitive.length, 2);
});

test('returns empty array when query is empty or missing', () => {
  assert.deepEqual(findMatchesInText('hello world', '', false), []);
  assert.deepEqual(findMatchesInText('hello world', 'xyz', false), []);
});

test('steps match index forward and backward with wrap-around', () => {
  assert.equal(stepMatchIndex(-1, 3, 'next'), 0);
  assert.equal(stepMatchIndex(0, 3, 'next'), 1);
  assert.equal(stepMatchIndex(2, 3, 'next'), 0);
  assert.equal(stepMatchIndex(0, 3, 'prev'), 2);
  assert.equal(stepMatchIndex(1, 3, 'prev'), 0);
  assert.equal(stepMatchIndex(0, 0, 'next'), -1);
});
