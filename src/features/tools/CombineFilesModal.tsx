import { useState } from 'react';
import { Dismiss16Regular, ArrowUp16Regular, ArrowDown16Regular, Delete16Regular } from '@fluentui/react-icons';
import { PDFDocument } from 'pdf-lib';
import { useAppStore } from '../../store/StoreContext';
import { platformService } from '../../platform/browserPlatform';
import { sanitizeFilename, validatePdfBytes } from '../pdf-core/pdfValidation';
import { useDocumentOpener } from '../pdf-core/useDocumentOpener';

interface CombineEntry {
  id: string;
  name: string;
  bytes: Uint8Array;
  numPages: number;
}

export function CombineFilesModal() {
  const { state, dispatch } = useAppStore();
  const { openParsedFiles } = useDocumentOpener();
  const [entries, setEntries] = useState<CombineEntry[]>([]);
  const [outputName, setOutputName] = useState('combined.pdf');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (state.activeModal !== 'combine-files') return null;

  const close = () => {
    setError(null);
    dispatch({ type: 'SET_ACTIVE_MODAL', modal: null });
  };

  const addFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    const added: CombineEntry[] = [];
    for (const file of Array.from(files)) {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const check = validatePdfBytes(bytes, file.name);
      if (!check.valid) {
        setError(check.message ?? `"${file.name}" is not a valid PDF.`);
        continue;
      }
      try {
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
        added.push({
          id: `cmb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: sanitizeFilename(file.name),
          bytes,
          numPages: doc.getPageCount(),
        });
      } catch {
        setError(`"${file.name}" could not be combined (encrypted or damaged).`);
      }
    }
    if (added.length > 0) {
      setEntries((prev) => [...prev, ...added]);
    }
  };

  const move = (idx: number, delta: -1 | 1) => {
    setEntries((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = prev.slice();
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleCombine = async (openInTab: boolean) => {
    if (entries.length < 2) {
      setError('Add at least two PDF files to combine.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const merged = await PDFDocument.create();
      for (const entry of entries) {
        const src = await PDFDocument.load(entry.bytes);
        const copied = await merged.copyPages(src, src.getPageIndices());
        for (const p of copied) merged.addPage(p);
      }
      const outBytes = await merged.save();
      const safeName = sanitizeFilename(
        outputName.trim().endsWith('.pdf') ? outputName.trim() : `${outputName.trim() || 'combined'}.pdf`
      );
      await platformService.saveFile({ suggestedName: safeName, bytes: outBytes });
      if (openInTab) {
        openParsedFiles([
          {
            id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: safeName,
            size: outBytes.byteLength,
            bytes: outBytes,
          },
        ]);
      }
      dispatch({
        type: 'SET_NOTICE',
        tone: 'success',
        message: `Combined ${entries.length} files (${merged.getPageCount()} pages) into "${safeName}".`,
      });
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to combine PDF files.');
    } finally {
      setBusy(false);
    }
  };

  const totalPages = entries.reduce((sum, e) => sum + e.numPages, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="combine-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="flex max-h-[85vh] w-full max-w-[560px] flex-col rounded border border-[#C6CBD6] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E5E7EE] px-4 py-3">
          <h2 id="combine-modal-title" className="text-[14px] font-semibold text-[#1E2028]">
            Combine Files
          </h2>
          <button
            type="button"
            aria-label="Close combine dialog"
            onClick={close}
            className="flex h-6 w-6 items-center justify-center rounded text-[#53596B] hover:bg-[#ECEDF2]"
          >
            <Dismiss16Regular className="h-4 w-4" />
          </button>
        </div>

        <div className="folio-scroll flex-1 overflow-y-auto p-4 space-y-3 text-[12.5px]">
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex h-8 cursor-pointer items-center rounded border border-[#3F51B5] bg-white px-3 text-[12.5px] font-medium text-[#3F51B5] hover:bg-[#ECEFFA]">
              <span>+ Add PDF files</span>
              <input
                type="file"
                accept=".pdf,application/pdf"
                multiple
                className="hidden"
                onChange={(e) => {
                  void addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
            <span className="text-[12px] text-[#6C7387] tabular-nums">
              {entries.length} files · {totalPages} pages
            </span>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-[12px] text-[#B42318]"
            >
              {error}
            </p>
          )}

          {entries.length === 0 ? (
            <div className="rounded border border-dashed border-[#C6CBD6] bg-[#F8F9FB] px-4 py-8 text-center text-[#6C7387]">
              Add two or more PDFs, reorder them, and merge into a brand-new file. Originals stay untouched.
            </div>
          ) : (
            <ul className="divide-y divide-[#E5E7EE] rounded border border-[#D6D9E2]">
              {entries.map((entry, idx) => (
                <li key={entry.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-[#1E2028]">{entry.name}</p>
                    <p className="text-[11px] text-[#6C7387] tabular-nums">
                      {entry.numPages} {entry.numPages === 1 ? 'page' : 'pages'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`Move ${entry.name} up`}
                      onClick={() => move(idx, -1)}
                      className="flex h-6 w-6 items-center justify-center rounded hover:bg-[#ECEDF2] disabled:text-[#C0C5D1]"
                    >
                      <ArrowUp16Regular className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === entries.length - 1}
                      aria-label={`Move ${entry.name} down`}
                      onClick={() => move(idx, 1)}
                      className="flex h-6 w-6 items-center justify-center rounded hover:bg-[#ECEDF2] disabled:text-[#C0C5D1]"
                    >
                      <ArrowDown16Regular className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${entry.name}`}
                      onClick={() => setEntries((prev) => prev.filter((x) => x.id !== entry.id))}
                      className="flex h-6 w-6 items-center justify-center rounded text-[#B42318] hover:bg-[#FEE4E2]"
                    >
                      <Delete16Regular className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center gap-2 pt-1">
            <label htmlFor="combine-output-name" className="text-[12px] font-medium text-[#1E2028]">
              Output filename
            </label>
            <input
              id="combine-output-name"
              type="text"
              value={outputName}
              onChange={(e) => setOutputName(e.target.value)}
              className="h-7 flex-1 rounded border border-[#C6CBD6] px-2 text-[12px]"
            />
          </div>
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
            disabled={busy || entries.length < 2}
            onClick={() => void handleCombine(true)}
            className="h-8 rounded bg-[#3F51B5] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#354499] disabled:opacity-50"
          >
            {busy ? 'Combining…' : 'Combine & save'}
          </button>
        </div>
      </div>
    </div>
  );
}
