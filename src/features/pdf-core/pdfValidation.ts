export interface PdfValidationResult {
  valid: boolean;
  code?: 'EMPTY_FILE' | 'NOT_PDF' | 'TOO_LARGE';
  message?: string;
}

/**
 * Maximum file size allowed in browser preview memory (500 MB).
 * Prevents accidental browser tab crashes on untrusted giant blobs.
 */
export const MAX_PDF_BYTES = 500 * 1024 * 1024;

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
const HEADER_SCAN_LIMIT = 1024;

/**
 * Treats every file as untrusted: validates non-empty size, safe ceiling,
 * and checks for the "%PDF-" header signature within the first 1024 bytes
 * (per PDF spec, some producers prepend whitespace/comments before %PDF-).
 */
export function validatePdfBytes(bytes: Uint8Array, filename: string): PdfValidationResult {
  if (!bytes || bytes.byteLength === 0) {
    return {
      valid: false,
      code: 'EMPTY_FILE',
      message: `"${sanitizeFilename(filename)}" is empty (0 bytes) and cannot be opened as a PDF.`,
    };
  }

  if (bytes.byteLength > MAX_PDF_BYTES) {
    return {
      valid: false,
      code: 'TOO_LARGE',
      message: `"${sanitizeFilename(filename)}" is larger than 500 MB, which exceeds the browser memory limit.`,
    };
  }

  const limit = Math.min(bytes.byteLength - PDF_MAGIC.length + 1, HEADER_SCAN_LIMIT);
  for (let i = 0; i < limit; i++) {
    let matched = true;
    for (let j = 0; j < PDF_MAGIC.length; j++) {
      if (bytes[i + j] !== PDF_MAGIC[j]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      return { valid: true };
    }
  }

  return {
    valid: false,
    code: 'NOT_PDF',
    message: `"${sanitizeFilename(filename)}" is not a valid PDF file. The PDF header (%PDF-) was not found.`,
  };
}

/**
 * Strips path separators, control characters, and null bytes from untrusted filenames.
 */
export function sanitizeFilename(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() ?? 'document.pdf';
  let cleaned = '';
  for (let i = 0; i < base.length; i++) {
    const code = base.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f && !':*?"<>|'.includes(base[i])) {
      cleaned += base[i];
    }
  }
  const trimmed = cleaned.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 180) : 'document.pdf';
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
