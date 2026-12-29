import test from 'node:test';
import assert from 'node:assert/strict';
import { formatFileSize, sanitizeFilename, validatePdfBytes } from './pdfValidation';

const encoder = new TextEncoder();

test('accepts bytes with valid %PDF- header', () => {
  const bytes = encoder.encode('%PDF-1.7\n%âãÏÓ\n');
  assert.deepEqual(validatePdfBytes(bytes, 'report.pdf'), { valid: true });
});

test('accepts %PDF- header after leading whitespace/BOM within 1024 bytes', () => {
  const bytes = encoder.encode('   \n  %PDF-1.5\n');
  assert.equal(validatePdfBytes(bytes, 'leading.pdf').valid, true);
});

test('rejects empty files clearly', () => {
  const result = validatePdfBytes(new Uint8Array(0), 'empty.pdf');
  assert.equal(result.valid, false);
  assert.equal(result.code, 'EMPTY_FILE');
});

test('rejects non-PDF files clearly', () => {
  const bytes = encoder.encode('Hello, I am just a plain text file.');
  const result = validatePdfBytes(bytes, 'notes.txt');
  assert.equal(result.valid, false);
  assert.equal(result.code, 'NOT_PDF');
  assert.match(result.message ?? '', /%PDF-/);
});

test('sanitizes untrusted filenames against path traversal and control chars', () => {
  assert.equal(sanitizeFilename('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeFilename('C:\\Temp\\bad:file?.pdf'), 'badfile.pdf');
  assert.equal(sanitizeFilename('\0\x07'), 'document.pdf');
});

test('formats file sizes cleanly', () => {
  assert.equal(formatFileSize(0), '0 B');
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(5 * 1024 * 1024), '5.00 MB');
});
