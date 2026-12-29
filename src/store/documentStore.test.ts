import test from 'node:test';
import assert from 'node:assert/strict';
import { appReducer, createInitialState, getActiveDocument } from './documentStore';

test('three open PDF tabs independently remember page, scrollTop, and zoom', () => {
  let state = createInitialState();

  state = appReducer(state, { type: 'OPEN_DOCUMENT_TAB', id: 'a', name: 'one.pdf', fileSize: 100 });
  state = appReducer(state, {
    type: 'DOCUMENT_READY',
    id: 'a',
    numPages: 10,
    pageDimensions: Array.from({ length: 10 }, () => ({ width: 612, height: 792 })),
  });
  state = appReducer(state, { type: 'SET_CURRENT_PAGE', id: 'a', page: 4 });
  state = appReducer(state, { type: 'SET_SCROLL_TOP', id: 'a', scrollTop: 2400 });
  state = appReducer(state, { type: 'SET_ZOOM', id: 'a', zoom: 1.5 });

  state = appReducer(state, { type: 'OPEN_DOCUMENT_TAB', id: 'b', name: 'two.pdf', fileSize: 200 });
  state = appReducer(state, {
    type: 'DOCUMENT_READY',
    id: 'b',
    numPages: 5,
    pageDimensions: Array.from({ length: 5 }, () => ({ width: 612, height: 792 })),
  });
  state = appReducer(state, { type: 'SET_CURRENT_PAGE', id: 'b', page: 2 });
  state = appReducer(state, { type: 'SET_ZOOM', id: 'b', zoom: 0.75 });

  state = appReducer(state, { type: 'OPEN_DOCUMENT_TAB', id: 'c', name: 'three.pdf', fileSize: 300 });
  state = appReducer(state, {
    type: 'DOCUMENT_READY',
    id: 'c',
    numPages: 20,
    pageDimensions: Array.from({ length: 20 }, () => ({ width: 612, height: 792 })),
  });

  // Switch back to tab A
  state = appReducer(state, { type: 'SET_ACTIVE_TAB', tab: { kind: 'document', id: 'a' } });
  const docA = getActiveDocument(state);
  assert.equal(docA?.currentPage, 4);
  assert.equal(docA?.scrollTop, 2400);
  assert.equal(docA?.zoom, 1.5);

  // Check tab B untouched
  const docB = state.documents.find((d) => d.id === 'b');
  assert.equal(docB?.currentPage, 2);
  assert.equal(docB?.zoom, 0.75);
});

test('closing active tab selects neighbor or Home when last tab closes', () => {
  let state = createInitialState();
  state = appReducer(state, { type: 'OPEN_DOCUMENT_TAB', id: 'a', name: 'one.pdf', fileSize: 100 });
  state = appReducer(state, { type: 'OPEN_DOCUMENT_TAB', id: 'b', name: 'two.pdf', fileSize: 200 });

  state = appReducer(state, { type: 'CLOSE_DOCUMENT_TAB', id: 'b' });
  assert.deepEqual(state.activeTab, { kind: 'document', id: 'a' });

  state = appReducer(state, { type: 'CLOSE_DOCUMENT_TAB', id: 'a' });
  assert.equal(state.activeTab, 'home');
});

test('stepping find match updates active match index and jump page', () => {
  let state = createInitialState();
  state = appReducer(state, { type: 'OPEN_DOCUMENT_TAB', id: 'a', name: 'one.pdf', fileSize: 100 });
  state = appReducer(state, {
    type: 'DOCUMENT_READY',
    id: 'a',
    numPages: 10,
    pageDimensions: Array.from({ length: 10 }, () => ({ width: 612, height: 792 })),
  });
  state = appReducer(state, {
    type: 'SET_FIND_RESULTS',
    id: 'a',
    matches: [
      { matchIndex: 0, pageNumber: 2, startOffset: 10, length: 5 },
      { matchIndex: 1, pageNumber: 7, startOffset: 4, length: 5 },
    ],
    activeIndex: 0,
  });

  state = appReducer(state, { type: 'STEP_FIND_MATCH', id: 'a', direction: 'next' });
  const doc = getActiveDocument(state);
  assert.equal(doc?.find.activeMatchIndex, 1);
  assert.equal(doc?.currentPage, 7);
  assert.equal(doc?.scrollTargetPage, 7);
});

test('annotations and edits support undo, redo, delete selected, and save reset', () => {
  let state = createInitialState();
  state = appReducer(state, { type: 'OPEN_DOCUMENT_TAB', id: 'a', name: 'edit.pdf', fileSize: 100 });
  state = appReducer(state, {
    type: 'DOCUMENT_READY',
    id: 'a',
    numPages: 3,
    pageDimensions: Array.from({ length: 3 }, () => ({ width: 612, height: 792 })),
  });

  state = appReducer(state, {
    type: 'ADD_ANNOTATION',
    id: 'a',
    annotation: {
      id: 'ann_1',
      pageNumber: 1,
      kind: 'highlight',
      rect: { x: 0.1, y: 0.1, w: 0.3, h: 0.04 },
      color: '#FACC15',
      opacity: 0.34,
      strokeWidth: 2,
      text: '',
      author: 'Folio User',
      createdAt: 1,
    },
  });
  state = appReducer(state, {
    type: 'ADD_EDIT_ELEMENT',
    id: 'a',
    element: {
      id: 'edt_1',
      pageNumber: 1,
      kind: 'text',
      rect: { x: 0.2, y: 0.3, w: 0.25, h: 0.05 },
      text: 'Hello PDF',
      fontSize: 14,
      color: '#1E2028',
    },
  });

  let doc = getActiveDocument(state)!;
  assert.equal(doc.dirty, true);
  assert.equal(doc.annotations.length, 1);
  assert.equal(doc.edits.length, 1);
  assert.equal(doc.selectedOverlayId, 'edt_1');

  // Undo last edit
  state = appReducer(state, { type: 'UNDO_DOC', id: 'a' });
  doc = getActiveDocument(state)!;
  assert.equal(doc.edits.length, 0);
  assert.equal(doc.annotations.length, 1);
  assert.equal(doc.redoStack.length, 1);

  // Redo edit
  state = appReducer(state, { type: 'REDO_DOC', id: 'a' });
  doc = getActiveDocument(state)!;
  assert.equal(doc.edits.length, 1);

  // Delete selected overlay
  state = appReducer(state, { type: 'SELECT_OVERLAY', id: 'a', overlayId: 'ann_1' });
  state = appReducer(state, { type: 'DELETE_SELECTED_OVERLAY', id: 'a' });
  doc = getActiveDocument(state)!;
  assert.equal(doc.annotations.length, 0);
  assert.equal(doc.selectedOverlayId, null);

  // Save clears dirty flag and pending overlay stacks
  state = appReducer(state, {
    type: 'MARK_DOCUMENT_SAVED',
    id: 'a',
    fileSize: 2048,
    newName: 'edit-saved.pdf',
  });
  doc = getActiveDocument(state)!;
  assert.equal(doc.dirty, false);
  assert.equal(doc.name, 'edit-saved.pdf');
  assert.equal(doc.fileSize, 2048);
  assert.equal(doc.edits.length, 0);
  assert.equal(doc.annotations.length, 0);
});

