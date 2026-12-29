import { useState } from 'react';
import { Dismiss16Regular } from '@fluentui/react-icons';
import JSZip from 'jszip';
import { useAppStore } from '../../store/StoreContext';
import { getPageText, getPdfSession } from '../pdf-core/pdfService';
import { parsePageRange } from '../pdf-core/pdfEditorMath';
import { triggerBlobDownload } from '../../platform/browserPlatform';
import { sanitizeFilename } from '../pdf-core/pdfValidation';

export function ExportModal() {
  const { state, activeDocument, dispatch } = useAppStore();
  const [format, setFormat] = useState<'png' | 'jpg' | 'txt'>('png');
  const [rangeMode, setRangeMode] = useState<'current' | 'all' | 'custom'>('current');
  const [customRange, setCustomRange] = useState('1');
  const [scale, setScale] = useState(2);
  const [jpgQuality, setJpgQuality] = useState(0.9);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  if (state.activeModal !== 'export' || !activeDocument) return null;

  const close = () => {
    if (busy) return;
    setError(null);
    setProgress(0);
    dispatch({ type: 'SET_ACTIVE_MODAL', modal: null });
  };

  const handleExport = async () => {
    const session = getPdfSession(activeDocument.id);
    if (!session || !session.proxy) return;

    let pages: number[];
    if (rangeMode === 'all') {
      pages = Array.from({ length: activeDocument.numPages }, (_, i) => i + 1);
    } else if (rangeMode === 'current') {
      pages = [activeDocument.currentPage];
    } else {
      const parsed = parsePageRange(customRange, activeDocument.numPages);
      if (parsed.error) {
        setError(parsed.error);
        return;
      }
      pages = parsed.pages;
    }

    setBusy(true);
    setError(null);
    setProgress(0);

    try {
      const base = activeDocument.name.replace(/\.pdf$/i, '');

      if (format === 'txt') {
        const chunks: string[] = [];
        for (let i = 0; i < pages.length; i++) {
          const p = pages[i];
          const text = await getPageText(activeDocument.id, p);
          chunks.push(`--- Page ${p} ---\n${text.trim()}`);
          setProgress((i + 1) / pages.length);
        }
        const bytes = new TextEncoder().encode(chunks.join('\n\n'));
        triggerBlobDownload(sanitizeFilename(`${base}.txt`), bytes, 'text/plain;charset=utf-8');
        dispatch({
          type: 'SET_NOTICE',
          tone: 'success',
          message: `Exported text from ${pages.length} page(s) to "${base}.txt".`,
        });
        close();
        return;
      }

      const mime = format === 'png' ? 'image/png' : 'image/jpeg';
      if (pages.length === 1) {
        const p = pages[0];
        const pdfjsPage = await session.proxy.getPage(p);
        const vp = pdfjsPage.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext('2d');
        if (ctx && format === 'jpg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        await pdfjsPage.render({ canvas, viewport: vp }).promise;
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Export failed'))),
            mime,
            format === 'jpg' ? jpgQuality : undefined
          );
        });
        triggerBlobDownload(
          sanitizeFilename(`${base}-page-${p}.${format}`),
          new Uint8Array(await blob.arrayBuffer()),
          mime
        );
      } else {
        const zip = new JSZip();
        for (let i = 0; i < pages.length; i++) {
          const p = pages[i];
          const pdfjsPage = await session.proxy.getPage(p);
          const vp = pdfjsPage.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(vp.width));
          canvas.height = Math.max(1, Math.round(vp.height));
          const ctx = canvas.getContext('2d');
          if (ctx && format === 'jpg') {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          await pdfjsPage.render({ canvas, viewport: vp }).promise;
          const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
              (b) => (b ? resolve(b) : reject(new Error('Export failed'))),
              mime,
              format === 'jpg' ? jpgQuality : undefined
            );
          });
          zip.file(`${base}-page-${String(p).padStart(3, '0')}.${format}`, await blob.arrayBuffer());
          setProgress((i + 1) / pages.length);
        }
        const zipBytes = await zip.generateAsync({ type: 'uint8array' });
        triggerBlobDownload(sanitizeFilename(`${base}-${format}.zip`), zipBytes, 'application/zip');
      }

      dispatch({
        type: 'SET_NOTICE',
        tone: 'success',
        message: `Exported ${pages.length} page(s) as ${format.toUpperCase()}.`,
      });
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="w-full max-w-[460px] rounded border border-[#C6CBD6] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E5E7EE] px-4 py-3">
          <h2 id="export-modal-title" className="text-[14px] font-semibold text-[#1E2028]">
            Export PDF — {activeDocument.name}
          </h2>
          <button
            type="button"
            disabled={busy}
            aria-label="Close export dialog"
            onClick={close}
            className="flex h-6 w-6 items-center justify-center rounded text-[#53596B] hover:bg-[#ECEDF2]"
          >
            <Dismiss16Regular className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4 text-[12.5px]">
          <div className="flex items-center gap-2">
            {(['png', 'jpg', 'txt'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormat(fmt)}
                className={`h-8 flex-1 rounded border text-[12.5px] font-medium uppercase transition-colors ${
                  format === fmt
                    ? 'border-[#3F51B5] bg-[#ECEFFA] text-[#3F51B5]'
                    : 'border-[#C6CBD6] bg-white text-[#1E2028] hover:bg-[#F4F5F8]'
                }`}
              >
                {fmt}
              </button>
            ))}
          </div>

          <fieldset className="space-y-1.5" disabled={busy}>
            <legend className="mb-1 text-[12px] font-medium text-[#1E2028]">Pages</legend>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="exp-range"
                checked={rangeMode === 'current'}
                onChange={() => setRangeMode('current')}
                className="accent-[#3F51B5]"
              />
              <span>Current page ({activeDocument.currentPage})</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="exp-range"
                checked={rangeMode === 'all'}
                onChange={() => setRangeMode('all')}
                className="accent-[#3F51B5]"
              />
              <span>
                All pages (1–{activeDocument.numPages})
                {format !== 'txt' && activeDocument.numPages > 1 ? ' — bundled as ZIP' : ''}
              </span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="exp-range"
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

          {format !== 'txt' && (
            <div className="flex items-center justify-between gap-4 border-t border-[#E5E7EE] pt-3">
              <label htmlFor="export-scale" className="text-[12px] font-medium text-[#1E2028]">
                Resolution scale
              </label>
              <select
                id="export-scale"
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
                className="h-7 rounded border border-[#C6CBD6] bg-white px-2 text-[12px]"
              >
                <option value={1}>1× (72 DPI)</option>
                <option value={1.5}>1.5× (108 DPI)</option>
                <option value={2}>2× (144 DPI)</option>
                <option value={3}>3× (216 DPI)</option>
              </select>
            </div>
          )}

          {format === 'jpg' && (
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="export-jpg-q" className="text-[12px] font-medium text-[#1E2028]">
                JPEG quality ({Math.round(jpgQuality * 100)}%)
              </label>
              <input
                id="export-jpg-q"
                type="range"
                min={0.5}
                max={1}
                step={0.05}
                value={jpgQuality}
                onChange={(e) => setJpgQuality(parseFloat(e.target.value))}
                className="w-36 accent-[#3F51B5]"
              />
            </div>
          )}

          <p className="rounded border border-[#D6D9E2] bg-[#F8F9FB] px-3 py-2 text-[11.5px] leading-relaxed text-[#53596B]">
            <strong className="text-[#1E2028]">About Word (.docx) export:</strong> PDF stores
            fixed coordinates, not Word paragraphs or tables. Free browser converters keep plain
            text accurately, while multi-column layouts, tables, and fonts typically shift and need
            manual cleanup. Word export is intentionally not faked here.
          </p>

          {error && (
            <p role="alert" className="rounded border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-[12px] text-[#B42318]">
              {error}
            </p>
          )}

          {busy && (
            <div className="h-2 w-full overflow-hidden rounded bg-[#E5E7EE]">
              <div
                className="h-full bg-[#3F51B5] transition-all"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#E5E7EE] px-4 py-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={close}
            className="h-8 rounded border border-[#C6CBD6] bg-white px-3 text-[12.5px] font-medium text-[#1E2028] hover:bg-[#F4F5F8]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleExport()}
            className="h-8 rounded bg-[#3F51B5] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#354499] disabled:opacity-50"
          >
            {busy ? 'Exporting…' : `Export ${format.toUpperCase()}`}
          </button>
        </div>
      </div>
    </div>
  );
}
