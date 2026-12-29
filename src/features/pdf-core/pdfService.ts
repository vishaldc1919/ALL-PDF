import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PageDimension } from './virtualLayout';
import type { PdfAttachmentItem, PdfOutlineNode } from '../../store/types';
import { sanitizeFilename } from './pdfValidation';

// Local bundled worker (zero external CDN requests)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfSessionEntry {
  id: string;
  name: string;
  bytes: Uint8Array;
  proxy: PDFDocumentProxy | null;
  loadingTask: PDFDocumentLoadingTask | null;
  pendingPasswordCallback: ((password: string) => void) | null;
  pageTextCache: Map<number, string>;
  thumbnailCache: Map<number, string>;
  customFontBytes: Uint8Array | null;
  destroyed: boolean;
}

const sessionRegistry = new Map<string, PdfSessionEntry>();

export function getPdfSession(id: string): PdfSessionEntry | undefined {
  return sessionRegistry.get(id);
}

export function setCustomFontBytes(id: string, bytes: Uint8Array | null): void {
  const entry = sessionRegistry.get(id);
  if (entry) {
    entry.customFontBytes = bytes;
  }
}

export function destroyPdfSession(id: string): void {
  const entry = sessionRegistry.get(id);
  if (!entry) return;
  entry.destroyed = true;
  entry.pendingPasswordCallback = null;
  entry.pageTextCache.clear();
  entry.thumbnailCache.clear();
  try {
    entry.proxy?.cleanup();
  } catch {
    // Safe cleanup
  }
  try {
    entry.loadingTask?.destroy();
  } catch {
    // Safe cleanup
  }
  sessionRegistry.delete(id);
}

export interface LoadPdfCallbacks {
  onPasswordRequired: (incorrect: boolean) => void;
  onReady: (numPages: number, pageDimensions: PageDimension[]) => void;
  onError: (message: string) => void;
  onOutline: (outline: PdfOutlineNode[]) => void;
  onAttachments: (attachments: PdfAttachmentItem[]) => void;
}

function describePdfError(err: unknown, filename: string): string {
  const safeName = sanitizeFilename(filename);
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as { name: string }).name);
    if (name === 'InvalidPDFException') {
      return `"${safeName}" is damaged or not a valid PDF document.`;
    }
    if (name === 'MissingPDFException') {
      return `"${safeName}" could not be read.`;
    }
    if (name === 'UnexpectedResponseException') {
      return `Unexpected error while reading "${safeName}".`;
    }
    if (name === 'PasswordException') {
      return `"${safeName}" is password protected and could not be unlocked.`;
    }
  }
  const msg = err instanceof Error ? err.message : '';
  if (msg) {
    return `Could not open "${safeName}": ${msg}`;
  }
  return `Could not open "${safeName}". The file may be corrupted or use an unsupported PDF feature.`;
}

export function submitPdfPassword(id: string, password: string): boolean {
  const entry = sessionRegistry.get(id);
  if (!entry || !entry.pendingPasswordCallback) return false;
  const cb = entry.pendingPasswordCallback;
  entry.pendingPasswordCallback = null;
  cb(password);
  return true;
}

export function startLoadingPdf(
  id: string,
  name: string,
  bytes: Uint8Array,
  callbacks: LoadPdfCallbacks
): void {
  const prevFont = sessionRegistry.get(id)?.customFontBytes ?? null;
  destroyPdfSession(id);

  const entry: PdfSessionEntry = {
    id,
    name: sanitizeFilename(name),
    bytes,
    proxy: null,
    loadingTask: null,
    pendingPasswordCallback: null,
    pageTextCache: new Map(),
    thumbnailCache: new Map(),
    customFontBytes: prevFont,
    destroyed: false,
  };
  sessionRegistry.set(id, entry);

  // Always clone bytes before passing to pdf.js because the worker transfers the buffer.
  const dataCopy = bytes.slice();

  const loadingTask = pdfjsLib.getDocument({
    data: dataCopy,
    enableXfa: false, // Untrusted file hardening
    disableAutoFetch: true,
    disableStream: false,
    useSystemFonts: true,
  });

  entry.loadingTask = loadingTask;

  loadingTask.onPassword = (updatePassword: (password: string) => void, reason: number) => {
    if (entry.destroyed) return;
    entry.pendingPasswordCallback = updatePassword;
    const incorrect = reason === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD;
    callbacks.onPasswordRequired(incorrect);
  };

  loadingTask.promise
    .then(async (proxy) => {
      if (entry.destroyed) {
        try {
          proxy.cleanup();
        } catch {
          // ignore
        }
        return;
      }

      entry.proxy = proxy;
      entry.pendingPasswordCallback = null;

      const firstPage = await proxy.getPage(1);
      const firstViewport = firstPage.getViewport({ scale: 1 });
      const baseDim: PageDimension = {
        width: firstViewport.width || 612,
        height: firstViewport.height || 792,
      };
      const pageDimensions: PageDimension[] = Array.from(
        { length: proxy.numPages },
        () => ({ width: baseDim.width, height: baseDim.height })
      );

      if (entry.destroyed) return;
      callbacks.onReady(proxy.numPages, pageDimensions);

      void loadOutline(proxy).then((outline) => {
        if (!entry.destroyed) callbacks.onOutline(outline);
      });

      void loadAttachments(proxy).then((attachments) => {
        if (!entry.destroyed) callbacks.onAttachments(attachments);
      });
    })
    .catch((err) => {
      if (entry.destroyed) return;
      if (err && typeof err === 'object' && 'name' in err && String(err.name) === 'AbortException') {
        return;
      }
      callbacks.onError(describePdfError(err, name));
    });
}

async function resolveDestPageNumber(
  proxy: PDFDocumentProxy,
  dest: string | Array<unknown> | null | undefined
): Promise<number | null> {
  if (!dest) return null;
  try {
    const resolved = typeof dest === 'string' ? await proxy.getDestination(dest) : dest;
    if (!Array.isArray(resolved) || resolved.length === 0) return null;
    const ref = resolved[0];
    if (typeof ref === 'number') {
      return ref + 1;
    }
    if (ref && typeof ref === 'object') {
      const idx = await proxy.getPageIndex(ref as Parameters<PDFDocumentProxy['getPageIndex']>[0]);
      return idx + 1;
    }
  } catch {
    return null;
  }
  return null;
}

async function loadOutline(proxy: PDFDocumentProxy): Promise<PdfOutlineNode[]> {
  try {
    const raw = await proxy.getOutline();
    if (!raw || raw.length === 0) return [];

    let counter = 0;
    const mapItems = async (items: typeof raw): Promise<PdfOutlineNode[]> => {
      const out: PdfOutlineNode[] = [];
      for (const item of items) {
        const id = `bm_${counter++}`;
        const pageNumber = await resolveDestPageNumber(proxy, item.dest);
        const children = item.items && item.items.length > 0 ? await mapItems(item.items) : [];
        out.push({
          id,
          title: item.title?.trim() || '(Untitled bookmark)',
          pageNumber,
          children,
        });
      }
      return out;
    };

    return await mapItems(raw);
  } catch {
    return [];
  }
}

async function loadAttachments(proxy: PDFDocumentProxy): Promise<PdfAttachmentItem[]> {
  try {
    const raw = await proxy.getAttachments();
    if (!raw) return [];

    const items: PdfAttachmentItem[] = [];
    if (raw instanceof Map) {
      for (const [id, info] of raw.entries()) {
        items.push({
          id,
          filename: sanitizeFilename(info?.filename || id),
          description: typeof info?.description === 'string' ? info.description : '',
          size: info?.content instanceof Uint8Array ? info.content.byteLength : null,
        });
      }
    } else if (typeof raw === 'object') {
      for (const [id, info] of Object.entries(
        raw as Record<string, { filename?: string; description?: string; content?: Uint8Array }>
      )) {
        items.push({
          id,
          filename: sanitizeFilename(info?.filename || id),
          description: typeof info?.description === 'string' ? info.description : '',
          size: info?.content instanceof Uint8Array ? info.content.byteLength : null,
        });
      }
    }
    return items;
  } catch {
    return [];
  }
}

export async function getAttachmentBytes(
  docId: string,
  attachmentId: string
): Promise<Uint8Array | null> {
  const entry = sessionRegistry.get(docId);
  if (!entry || !entry.proxy) return null;
  try {
    if (typeof entry.proxy.getAttachmentContent === 'function') {
      const content = await entry.proxy.getAttachmentContent(attachmentId);
      return content instanceof Uint8Array ? content : null;
    }
    const raw = await entry.proxy.getAttachments();
    if (raw instanceof Map) {
      const item = raw.get(attachmentId);
      return item?.content instanceof Uint8Array ? item.content : null;
    }
    return null;
  } catch {
    return null;
  }
}

export async function getPageText(docId: string, pageNumber: number): Promise<string> {
  const entry = sessionRegistry.get(docId);
  if (!entry || !entry.proxy) return '';
  const cached = entry.pageTextCache.get(pageNumber);
  if (cached !== undefined) return cached;

  const page = await entry.proxy.getPage(pageNumber);
  const content = await page.getTextContent();
  let combined = '';
  for (const item of content.items) {
    if ('str' in item && typeof item.str === 'string') {
      combined += item.str;
      if ('hasEOL' in item && item.hasEOL) {
        combined += '\n';
      } else {
        combined += ' ';
      }
    }
  }
  const normalized = combined.replace(/\s+/g, ' ');
  entry.pageTextCache.set(pageNumber, normalized);
  return normalized;
}
