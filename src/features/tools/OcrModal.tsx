import { useRef, useState } from 'react';
import { Dismiss16Regular } from '@fluentui/react-icons';
import { PDFDocument, StandardFonts, PDFName, PDFNumber } from 'pdf-lib';
import { createWorker, type Worker } from 'tesseract.js';
import { useAppStore } from '../../store/StoreContext';
import { getPdfSession } from '../pdf-core/pdfService';
import { parsePageRange } from '../pdf-core/pdfEditorMath';
import { platformService } from '../../platform/browserPlatform';
import { sanitizeFilename } from '../pdf-core/pdfValidation';
import { useDocumentOpener } from '../pdf-core/useDocumentOpener';

export function OcrModal() {
  const { state, activeDocument, dispatch } = useAppStore();
  const { openParsedFiles } = useDocumentOpener();
  const [rangeMode, setRangeMode] = useState<'all' | 'current' | 'custom'>('current');
  const [customRange, setCustomRange] = useState('1');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef(false);
  const workerRef = useRef<Worker | null>(null);

  if (state.activeModal !== 'ocr' || !activeDocument) return null;

  const close = () => {
    if (busy) return;
    setError(null);
    setStatus('');
    setProgress(0);
    dispatch({ type: 'SET_ACTIVE_MODAL', modal: null });
  };

  const handleCancel = async () => {
    cancelRef.current = true;
    setStatus('Cancelling…');
    try {
      await workerRef.current?.terminate();
      workerRef.current = null;
    } catch {
      // ignore
    }
  };

  const handleRunOcr = async () => {
    const session = getPdfSession(activeDocument.id);
    if (!session || !session.proxy) return;

    let targetPages: number[] = [];
    if (rangeMode === 'all') {
      targetPages = Array.from({ length: activeDocument.numPages }, (_, i) => i + 1);
    } else if (rangeMode === 'current') {
      targetPages = [activeDocument.currentPage];
    } else {
      const parsed = parsePageRange(customRange, activeDocument.numPages);
      if (parsed.error) {
        setError(parsed.error);
        return;
      }
      targetPages = parsed.pages;
    }

    setBusy(true);
    setError(null);
    setProgress(0);
    cancelRef.current = false;

    try {
      setStatus('Starting OCR engine (English)…');
      const worker = await createWorker('eng', 1, {
        logger: (m) => {
          if (m.status === 'recognizing text' && typeof m.progress === 'number') {
            setStatus(`Recognizing text… ${Math.round(m.progress * 100)}%`);
          }
        },
      });
      workerRef.current = worker;

      const pdfDoc = await PDFDocument.load(session.bytes);
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const pdfPages = pdfDoc.getPages();

      for (let i = 0; i < targetPages.length; i++) {
        if (cancelRef.current) break;
        const pageNum = targetPages[i];
        setStatus(`Rendering page ${pageNum} (${i + 1} of ${targetPages.length})…`);
        setProgress(i / targetPages.length);

        const pdfjsPage = await session.proxy.getPage(pageNum);
        const vp = pdfjsPage.getViewport({ scale: 2.0 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        await pdfjsPage.render({ canvas, viewport: vp }).promise;

        if (cancelRef.current) break;
        const result = await worker.recognize(canvas);
        if (cancelRef.current) break;

        // Add invisible searchable text layer (PDF text rendering mode 3 = invisible)
        const outPage = pdfPages[pageNum - 1];
        if (outPage) {
          const { width: pageW, height: pageH } = outPage.getSize();
          const scaleX = pageW / Math.max(1, canvas.width);
          const scaleY = pageH / Math.max(1, canvas.height);

          const rawText = result.data.text ?? '';
          const ocrLines = (result.data as unknown as {
            lines?: Array<{ text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }>;
          }).lines;

          if (ocrLines && ocrLines.length > 0) {
            for (const line of ocrLines) {
              const safe = (line.text ?? '').replace(/[^\x20-\x7E]/g, ' ').trim();
              if (!safe) continue;
              const x = line.bbox.x0 * scaleX;
              const y = pageH - line.bbox.y1 * scaleY;
              const fontSize = Math.max(6, Math.min(48, (line.bbox.y1 - line.bbox.y0) * scaleY * 0.85));
              outPage.drawText(safe, {
                x,
                y,
                size: fontSize,
                font,
                opacity: 0, // Invisible searchable text overlay
              });
            }
          } else if (rawText.trim()) {
            const safe = rawText.replace(/[^\x20-\x7E]/g, ' ').slice(0, 4000);
            outPage.drawText(safe, {
              x: 24,
              y: pageH - 24,
              size: 8,
              font,
              opacity: 0,
            });
          }
          // Ensure page marks non-empty metadata note
          outPage.node.set(PDFName.of('Rotate'), PDFNumber.of(outPage.getRotation().angle));
        }

        setProgress((i + 1) / targetPages.length);
      }

      await worker.terminate();
      workerRef.current = null;

      if (cancelRef.current) {
        setStatus('OCR cancelled.');
        setBusy(false);
        return;
      }

      const outBytes = await pdfDoc.save();
      const base = activeDocument.name.replace(/\.pdf$/i, '');
      const safeName = sanitizeFilename(`${base}-ocr.pdf`);
      await platformService.saveFile({ suggestedName: safeName, bytes: outBytes });
      openParsedFiles([{ id: `doc_${Date.now()}`, name: safeName, size: outBytes.byteLength, bytes: outBytes }]);

      dispatch({
        type: 'SET_NOTICE',
        tone: 'success',
        message: `Added searchable OCR text layer to ${targetPages.length} page(s) in "${safeName}".`,
      });
      setBusy(false);
      dispatch({ type: 'SET_ACTIVE_MODAL', modal: null });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'OCR failed. Make sure the browser can fetch Tesseract English language data on first run.'
      );
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ocr-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="w-full max-w-[460px] rounded border border-[#C6CBD6] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E5E7EE] px-4 py-3">
          <h2 id="ocr-modal-title" className="text-[14px] font-semibold text-[#1E2028]">
            Scan & OCR — {activeDocument.name}
          </h2>
          <button
            type="button"
            disabled={busy}
            aria-label="Close OCR dialog"
            onClick={close}
            className="flex h-6 w-6 items-center justify-center rounded text-[#53596B] hover:bg-[#ECEDF2] disabled:opacity-50"
          >
            <Dismiss16Regular className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4 text-[12.5px]">
          <p className="text-[12px] text-[#53596B]">
            Uses <strong>Tesseract.js (Apache-2.0)</strong> to recognize scanned pages and add an
            invisible searchable text layer into a new PDF copy. In the browser preview, English
            language data downloads once on first use; the Windows desktop build will bundle it offline.
          </p>

          <fieldset className="space-y-2" disabled={busy}>
            <legend className="mb-1 text-[12px] font-medium text-[#1E2028]">Pages to scan</legend>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="ocr-range"
                checked={rangeMode === 'current'}
                onChange={() => setRangeMode('current')}
                className="accent-[#3F51B5]"
              />
              <span>Current page ({activeDocument.currentPage})</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="ocr-range"
                checked={rangeMode === 'all'}
                onChange={() => setRangeMode('all')}
                className="accent-[#3F51B5]"
              />
              <span>All pages (1–{activeDocument.numPages})</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="ocr-range"
                checked={rangeMode === 'custom'}
                onChange={() => setRangeMode('custom')}
                className="accent-[#3F51B5]"
              />
              <span>Range:</span>
              <input
                type="text"
                placeholder="e.g. 1-3, 5"
                value={customRange}
                onFocus={() => setRangeMode('custom')}
                onChange={(e) => setCustomRange(e.target.value)}
                className="h-7 w-28 rounded border border-[#C6CBD6] px-2 text-[12px]"
              />
            </label>
          </fieldset>

          {error && (
            <p role="alert" className="rounded border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-[12px] text-[#B42318]">
              {error}
            </p>
          )}

          {busy && (
            <div className="space-y-1.5 pt-1">
              <div className="h-2 w-full overflow-hidden rounded bg-[#E5E7EE]">
                <div
                  className="h-full bg-[#3F51B5] transition-all"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
              <p className="text-[11.5px] text-[#53596B]">{status}</p>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#E5E7EE] px-4 py-2.5">
          {busy ? (
            <button
              type="button"
              onClick={() => void handleCancel()}
              className="h-8 rounded border border-[#B42318] bg-white px-3 text-[12.5px] font-medium text-[#B42318] hover:bg-[#FEF3F2]"
            >
              Cancel OCR
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={close}
                className="h-8 rounded border border-[#C6CBD6] bg-white px-3 text-[12.5px] font-medium text-[#1E2028] hover:bg-[#F4F5F8]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleRunOcr()}
                className="h-8 rounded bg-[#3F51B5] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#354499]"
              >
                Run OCR
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
