import { useState } from 'react';
import { Dismiss16Regular, Delete16Regular } from '@fluentui/react-icons';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { marked } from 'marked';
import { useAppStore } from '../../store/StoreContext';
import { platformService } from '../../platform/browserPlatform';
import { sanitizeFilename } from '../pdf-core/pdfValidation';
import { wrapTextSimple } from '../pdf-core/pdfEditorMath';
import { useDocumentOpener } from '../pdf-core/useDocumentOpener';

const IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'webp', 'bmp'];
const TEXT_EXTS = ['txt', 'md', 'markdown', 'html', 'htm'];
const OFFICE_EXTS = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];

function extractPlainTextFromSafeHtml(html: string): string {
  // Parse HTML inertly via DOMParser (scripts never execute, no network requests)
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,noscript,iframe,object,embed').forEach((el) => el.remove());
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
}

async function imageFileToPngOrJpg(file: File): Promise<{ bytes: Uint8Array; isPng: boolean }> {
  const buf = await file.arrayBuffer();
  if (file.type === 'image/jpeg') {
    return { bytes: new Uint8Array(buf), isPng: false };
  }
  if (file.type === 'image/png') {
    return { bytes: new Uint8Array(buf), isPng: true };
  }
  // Convert WebP / BMP via canvas to PNG
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error(`Could not decode image "${file.name}".`));
      i.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 800;
    canvas.height = img.naturalHeight || 600;
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(img, 0, 0);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas export failed'))), 'image/png');
    });
    return { bytes: new Uint8Array(await pngBlob.arrayBuffer()), isPng: true };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function appendTextPages(pdfDoc: PDFDocument, text: string, title: string): Promise<void> {
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const pageW = 612;
  const pageH = 792;
  const margin = 52;
  const fontSize = 11;
  const lineH = 15.5;
  const lines = wrapTextSimple(text || '(Empty file)', 84);

  let page = pdfDoc.addPage([pageW, pageH]);
  let y = pageH - margin;
  page.drawText(title.replace(/[^\x20-\x7E]/g, '?'), {
    x: margin,
    y,
    size: 14,
    font: bold,
    color: rgb(0.12, 0.14, 0.18),
  });
  y -= 26;

  for (const line of lines) {
    if (y < margin) {
      page = pdfDoc.addPage([pageW, pageH]);
      y = pageH - margin;
    }
    const safeLine = line.replace(/[^\x20-\x7E]/g, '?');
    page.drawText(safeLine, {
      x: margin,
      y,
      size: fontSize,
      font,
      color: rgb(0.15, 0.16, 0.2),
    });
    y -= lineH;
  }
}

export function CreatePdfModal() {
  const { state, dispatch } = useAppStore();
  const { openParsedFiles } = useDocumentOpener();
  const [files, setFiles] = useState<File[]>([]);
  const [combineAll, setCombineAll] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (state.activeModal !== 'create-pdf') return null;

  const close = () => {
    setError(null);
    dispatch({ type: 'SET_ACTIVE_MODAL', modal: null });
  };

  const handlePick = (list: FileList | null) => {
    if (!list) return;
    setError(null);
    const accepted: File[] = [];
    const rejected: string[] = [];
    for (const f of Array.from(list)) {
      const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
      if (IMAGE_EXTS.includes(ext) || TEXT_EXTS.includes(ext)) {
        accepted.push(f);
      } else if (OFFICE_EXTS.includes(ext)) {
        rejected.push(
          `"${f.name}" — Office files (.${ext}) require LibreOffice installed on the Windows desktop app (Step 2/5).`
        );
      } else if (ext === 'tiff' || ext === 'tif') {
        rejected.push(`"${f.name}" — TIFF decoding is not natively supported by this browser.`);
      } else {
        rejected.push(`"${f.name}" — unsupported file type.`);
      }
    }
    if (accepted.length > 0) setFiles((prev) => [...prev, ...accepted]);
    if (rejected.length > 0) setError(rejected.join(' '));
  };

  const convertOneInto = async (pdfDoc: PDFDocument, file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (IMAGE_EXTS.includes(ext)) {
      const { bytes, isPng } = await imageFileToPngOrJpg(file);
      const embedded = isPng ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
      const pad = 24;
      const pageW = Math.max(200, embedded.width + pad * 2);
      const pageH = Math.max(200, embedded.height + pad * 2);
      const page = pdfDoc.addPage([pageW, pageH]);
      page.drawImage(embedded, {
        x: pad,
        y: pad,
        width: embedded.width,
        height: embedded.height,
      });
    } else if (ext === 'md' || ext === 'markdown') {
      const raw = await file.text();
      const html = await marked.parse(raw);
      await appendTextPages(pdfDoc, extractPlainTextFromSafeHtml(html), sanitizeFilename(file.name));
    } else if (ext === 'html' || ext === 'htm') {
      const raw = await file.text();
      await appendTextPages(pdfDoc, extractPlainTextFromSafeHtml(raw), sanitizeFilename(file.name));
    } else {
      const raw = await file.text();
      await appendTextPages(pdfDoc, raw, sanitizeFilename(file.name));
    }
  };

  const handleConvert = async () => {
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      if (combineAll) {
        const doc = await PDFDocument.create();
        for (const f of files) {
          await convertOneInto(doc, f);
        }
        const bytes = await doc.save();
        const name = files.length === 1 ? `${files[0].name.replace(/\.[^.]+$/, '')}.pdf` : 'created-document.pdf';
        const safeName = sanitizeFilename(name);
        await platformService.saveFile({ suggestedName: safeName, bytes });
        openParsedFiles([{ id: `doc_${Date.now()}`, name: safeName, size: bytes.byteLength, bytes }]);
      } else {
        for (const f of files) {
          const doc = await PDFDocument.create();
          await convertOneInto(doc, f);
          const bytes = await doc.save();
          const safeName = sanitizeFilename(`${f.name.replace(/\.[^.]+$/, '')}.pdf`);
          await platformService.saveFile({ suggestedName: safeName, bytes });
        }
      }
      dispatch({
        type: 'SET_NOTICE',
        tone: 'success',
        message: `Created PDF from ${files.length} ${files.length === 1 ? 'file' : 'files'}.`,
      });
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create PDF.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-pdf-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="flex max-h-[85vh] w-full max-w-[540px] flex-col rounded border border-[#C6CBD6] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E5E7EE] px-4 py-3">
          <h2 id="create-pdf-title" className="text-[14px] font-semibold text-[#1E2028]">
            Create PDF
          </h2>
          <button
            type="button"
            aria-label="Close create PDF dialog"
            onClick={close}
            className="flex h-6 w-6 items-center justify-center rounded text-[#53596B] hover:bg-[#ECEDF2]"
          >
            <Dismiss16Regular className="h-4 w-4" />
          </button>
        </div>

        <div className="folio-scroll flex-1 overflow-y-auto p-4 space-y-3 text-[12.5px]">
          <p className="text-[12px] text-[#53596B]">
            Supported locally in browser: <strong>JPG, PNG, WebP, BMP, TXT, Markdown (.md), HTML</strong>{' '}
            (scripts and external requests stripped). Office files (.docx, .xlsx, .pptx) require
            LibreOffice in the desktop app.
          </p>

          <label className="inline-flex h-8 cursor-pointer items-center rounded border border-[#3F51B5] bg-white px-3 text-[12.5px] font-medium text-[#3F51B5] hover:bg-[#ECEFFA]">
            <span>+ Select files</span>
            <input
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,.bmp,.txt,.md,.markdown,.html,.htm,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.tif,.tiff"
              className="hidden"
              onChange={(e) => {
                handlePick(e.target.files);
                e.target.value = '';
              }}
            />
          </label>

          {error && (
            <p
              role="alert"
              className="rounded border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-[12px] text-[#B42318]"
            >
              {error}
            </p>
          )}

          {files.length > 0 && (
            <ul className="divide-y divide-[#E5E7EE] rounded border border-[#D6D9E2]">
              {files.map((f, idx) => (
                <li key={`${f.name}_${idx}`} className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <span className="truncate text-[#1E2028]">{f.name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${f.name}`}
                    onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#B42318] hover:bg-[#FEE4E2]"
                  >
                    <Delete16Regular className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#1E2028]">
            <input
              type="checkbox"
              checked={combineAll}
              onChange={(e) => setCombineAll(e.target.checked)}
              className="h-4 w-4 accent-[#3F51B5]"
            />
            <span>Combine all selected files into one PDF</span>
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#E5E7EE] px-4 py-2.5">
          <button
            type="button"
            onClick={close}
            className="h-8 rounded border border-[#C6CBD6] bg-white px-3 text-[12.5px] font-medium text-[#1E2028] hover:bg-[#F4F5F8]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || files.length === 0}
            onClick={() => void handleConvert()}
            className="h-8 rounded bg-[#3F51B5] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#354499] disabled:opacity-50"
          >
            {busy ? 'Creating…' : 'Create PDF'}
          </button>
        </div>
      </div>
    </div>
  );
}
