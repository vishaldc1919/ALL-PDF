import { useEffect, useState } from 'react';
import {
  ArrowLeft16Regular,
  ArrowRight16Regular,
  ArrowRotateClockwise16Regular,
  Delete16Regular,
  Dismiss16Regular,
} from '@fluentui/react-icons';
import { PDFDocument, degrees } from 'pdf-lib';
import { useAppStore } from '../../store/StoreContext';
import { getPdfSession } from '../pdf-core/pdfService';
import { platformService } from '../../platform/browserPlatform';
import { sanitizeFilename } from '../pdf-core/pdfValidation';
import { useDocumentOpener } from '../pdf-core/useDocumentOpener';

interface PageEntry {
  id: string;
  sourceKind: 'original' | 'blank' | 'external';
  sourcePageIndex: number; // 0-based
  externalBytes?: Uint8Array;
  rotationDelta: number; // 0|90|180|270
  selected: boolean;
  label: string;
  thumbUrl?: string;
}

export function OrganizePagesModal() {
  const { state, activeDocument, dispatch } = useAppStore();
  const { openParsedFiles } = useDocumentOpener();
  const [pages, setPages] = useState<PageEntry[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [splitEvery, setSplitEvery] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (state.activeModal !== 'organize-pages' || !activeDocument) return;
    setError(null);
    const initial: PageEntry[] = Array.from({ length: activeDocument.numPages }, (_, i) => ({
      id: `orig_${i}`,
      sourceKind: 'original',
      sourcePageIndex: i,
      rotationDelta: 0,
      selected: false,
      label: `Page ${i + 1}`,
    }));
    setPages(initial);

    // Lazily render thumbnails for up to first 60 pages so dialog stays instant
    const session = getPdfSession(activeDocument.id);
    if (!session?.proxy) return;
    let cancelled = false;
    const renderThumbs = async () => {
      const cap = Math.min(activeDocument.numPages, 60);
      for (let i = 1; i <= cap; i++) {
        if (cancelled || !session.proxy) break;
        try {
          const p = await session.proxy.getPage(i);
          const vp = p.getViewport({ scale: 0.22 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(vp.width));
          canvas.height = Math.max(1, Math.round(vp.height));
          await p.render({ canvas, viewport: vp }).promise;
          const url = canvas.toDataURL('image/jpeg', 0.65);
          if (!cancelled) {
            setPages((prev) =>
              prev.map((item) =>
                item.sourceKind === 'original' && item.sourcePageIndex === i - 1
                  ? { ...item, thumbUrl: url }
                  : item
              )
            );
          }
        } catch {
          // ignore
        }
      }
    };
    void renderThumbs();
    return () => {
      cancelled = true;
    };
  }, [state.activeModal, activeDocument?.id, activeDocument?.numPages]);

  if (state.activeModal !== 'organize-pages' || !activeDocument) return null;

  const close = () => dispatch({ type: 'SET_ACTIVE_MODAL', modal: null });

  const move = (from: number, to: number) => {
    if (to < 0 || to >= pages.length || from === to) return;
    setPages((prev) => {
      const next = prev.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const rotatePage = (idx: number) => {
    setPages((prev) =>
      prev.map((p, i) =>
        i === idx ? { ...p, rotationDelta: (p.rotationDelta + 90) % 360 } : p
      )
    );
  };

  const deletePage = (idx: number) => {
    if (pages.length <= 1) {
      setError('A PDF must contain at least 1 page.');
      return;
    }
    setError(null);
    setPages((prev) => prev.filter((_, i) => i !== idx));
  };

  const insertBlank = () => {
    setPages((prev) => [
      ...prev,
      {
        id: `blank_${Date.now()}`,
        sourceKind: 'blank',
        sourcePageIndex: 0,
        rotationDelta: 0,
        selected: false,
        label: 'Blank page',
      },
    ]);
  };

  const insertExternalPdf = async (file: File) => {
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const extDoc = await PDFDocument.load(buf);
      const count = extDoc.getPageCount();
      const items: PageEntry[] = Array.from({ length: count }, (_, i) => ({
        id: `ext_${Date.now()}_${i}`,
        sourceKind: 'external',
        sourcePageIndex: i,
        externalBytes: buf,
        rotationDelta: 0,
        selected: false,
        label: `${file.name} (p.${i + 1})`,
      }));
      setPages((prev) => [...prev, ...items]);
    } catch {
      setError(`Could not read "${file.name}".`);
    }
  };

  const buildPdfFromList = async (list: PageEntry[]): Promise<Uint8Array> => {
    const session = getPdfSession(activeDocument.id);
    if (!session) throw new Error('Source document not found.');
    const srcDoc = await PDFDocument.load(session.bytes);
    const outDoc = await PDFDocument.create();
    const externalCache = new Map<Uint8Array, PDFDocument>();

    for (const item of list) {
      if (item.sourceKind === 'blank') {
        outDoc.addPage([612, 792]);
      } else if (item.sourceKind === 'original') {
        const [copied] = await outDoc.copyPages(srcDoc, [item.sourcePageIndex]);
        if (item.rotationDelta !== 0) {
          copied.setRotation(degrees((copied.getRotation().angle + item.rotationDelta) % 360));
        }
        outDoc.addPage(copied);
      } else if (item.externalBytes) {
        let extDoc = externalCache.get(item.externalBytes);
        if (!extDoc) {
          extDoc = await PDFDocument.load(item.externalBytes);
          externalCache.set(item.externalBytes, extDoc);
        }
        const [copied] = await outDoc.copyPages(extDoc, [item.sourcePageIndex]);
        if (item.rotationDelta !== 0) {
          copied.setRotation(degrees((copied.getRotation().angle + item.rotationDelta) % 360));
        }
        outDoc.addPage(copied);
      }
    }
    return await outDoc.save();
  };

  const handleSaveAsNew = async () => {
    setBusy(true);
    setError(null);
    try {
      const bytes = await buildPdfFromList(pages);
      const base = activeDocument.name.replace(/\.pdf$/i, '');
      const safeName = sanitizeFilename(`${base}-organized.pdf`);
      await platformService.saveFile({ suggestedName: safeName, bytes });
      openParsedFiles([{ id: `doc_${Date.now()}`, name: safeName, size: bytes.byteLength, bytes }]);
      dispatch({
        type: 'SET_NOTICE',
        tone: 'success',
        message: `Saved organized copy as "${safeName}" (original kept untouched).`,
      });
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save organized PDF.');
    } finally {
      setBusy(false);
    }
  };

  const handleExtractSelected = async () => {
    const selected = pages.filter((p) => p.selected);
    if (selected.length === 0) {
      setError('Select one or more pages to extract.');
      return;
    }
    setBusy(true);
    try {
      const bytes = await buildPdfFromList(selected);
      const base = activeDocument.name.replace(/\.pdf$/i, '');
      const safeName = sanitizeFilename(`${base}-extracted.pdf`);
      await platformService.saveFile({ suggestedName: safeName, bytes });
      openParsedFiles([{ id: `doc_${Date.now()}`, name: safeName, size: bytes.byteLength, bytes }]);
      dispatch({
        type: 'SET_NOTICE',
        tone: 'success',
        message: `Extracted ${selected.length} pages to "${safeName}".`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Extract failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSplit = async () => {
    const chunk = Math.max(1, splitEvery);
    setBusy(true);
    setError(null);
    try {
      const base = activeDocument.name.replace(/\.pdf$/i, '');
      let part = 1;
      for (let i = 0; i < pages.length; i += chunk) {
        const slice = pages.slice(i, i + chunk);
        const bytes = await buildPdfFromList(slice);
        await platformService.saveFile({
          suggestedName: sanitizeFilename(`${base}-part-${part}.pdf`),
          bytes,
        });
        part++;
      }
      dispatch({
        type: 'SET_NOTICE',
        tone: 'success',
        message: `Split into ${part - 1} PDF files.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Split failed.');
    } finally {
      setBusy(false);
    }
  };

  const selectedCount = pages.filter((p) => p.selected).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="organize-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-[920px] flex-col rounded border border-[#C6CBD6] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E5E7EE] px-4 py-3">
          <h2 id="organize-title" className="text-[14px] font-semibold text-[#1E2028]">
            Organize Pages — {activeDocument.name}
          </h2>
          <button
            type="button"
            aria-label="Close organize pages"
            onClick={close}
            className="flex h-6 w-6 items-center justify-center rounded text-[#53596B] hover:bg-[#ECEDF2]"
          >
            <Dismiss16Regular className="h-4 w-4" />
          </button>
        </div>

        {/* Action bar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EE] bg-[#F8F9FB] px-4 py-2 text-[12px]">
          <button
            type="button"
            onClick={insertBlank}
            className="h-7 rounded border border-[#C6CBD6] bg-white px-2.5 font-medium text-[#1E2028] hover:bg-[#ECEDF2]"
          >
            + Blank page
          </button>
          <label className="inline-flex h-7 cursor-pointer items-center rounded border border-[#C6CBD6] bg-white px-2.5 font-medium text-[#1E2028] hover:bg-[#ECEDF2]">
            <span>+ Insert PDF</span>
            <input
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void insertExternalPdf(f);
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            disabled={busy || selectedCount === 0}
            onClick={() => void handleExtractSelected()}
            className="h-7 rounded border border-[#C6CBD6] bg-white px-2.5 font-medium text-[#1E2028] hover:bg-[#ECEDF2] disabled:opacity-50"
          >
            Extract selected ({selectedCount})
          </button>
          <div className="flex items-center gap-1 pl-2 border-l border-[#D6D9E2]">
            <span className="text-[#53596B]">Split every</span>
            <input
              type="number"
              min={1}
              max={Math.max(1, pages.length)}
              value={splitEvery}
              onChange={(e) => setSplitEvery(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="h-7 w-14 rounded border border-[#C6CBD6] bg-white px-1.5 text-center tabular-nums"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSplit()}
              className="h-7 rounded border border-[#C6CBD6] bg-white px-2.5 font-medium text-[#1E2028] hover:bg-[#ECEDF2] disabled:opacity-50"
            >
              Split
            </button>
          </div>
          <span className="ml-auto text-[11.5px] text-[#6C7387] tabular-nums">
            {pages.length} pages · Drag cards to reorder
          </span>
        </div>

        {error && (
          <p role="alert" className="mx-4 mt-3 rounded border border-[#FECDCA] bg-[#FEF3F2] px-3 py-1.5 text-[12px] text-[#B42318]">
            {error}
          </p>
        )}

        <div className="folio-scroll flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {pages.map((item, idx) => (
              <div
                key={item.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null) move(dragIdx, idx);
                  setDragIdx(null);
                }}
                className={`flex flex-col rounded border p-2 transition-colors ${
                  item.selected
                    ? 'border-[#3F51B5] bg-[#ECEFFA]/60'
                    : 'border-[#D6D9E2] bg-white hover:border-[#BFC4D1]'
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#1E2028] tabular-nums">
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={(e) =>
                        setPages((prev) =>
                          prev.map((p, i) =>
                            i === idx ? { ...p, selected: e.target.checked } : p
                          )
                        )
                      }
                      className="h-3.5 w-3.5 accent-[#3F51B5]"
                    />
                    <span>{idx + 1}</span>
                  </label>
                  <button
                    type="button"
                    aria-label={`Delete page ${idx + 1}`}
                    onClick={() => deletePage(idx)}
                    className="flex h-5 w-5 items-center justify-center rounded text-[#B42318] hover:bg-[#FEE4E2]"
                  >
                    <Delete16Regular className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex h-28 cursor-grab items-center justify-center overflow-hidden rounded border border-[#E5E7EE] bg-[#F8F9FB]">
                  {item.thumbUrl ? (
                    <img
                      src={item.thumbUrl}
                      alt={item.label}
                      style={{ transform: `rotate(${item.rotationDelta}deg)` }}
                      className="max-h-full max-w-full object-contain transition-transform"
                      draggable={false}
                    />
                  ) : (
                    <span className="px-2 text-center text-[10.5px] text-[#6C7387]">
                      {item.label}
                    </span>
                  )}
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-1">
                  <div className="flex gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`Move page ${idx + 1} left`}
                      onClick={() => move(idx, idx - 1)}
                      className="flex h-6 w-6 items-center justify-center rounded hover:bg-[#ECEDF2] disabled:text-[#C0C5D1]"
                    >
                      <ArrowLeft16Regular className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === pages.length - 1}
                      aria-label={`Move page ${idx + 1} right`}
                      onClick={() => move(idx, idx + 1)}
                      className="flex h-6 w-6 items-center justify-center rounded hover:bg-[#ECEDF2] disabled:text-[#C0C5D1]"
                    >
                      <ArrowRight16Regular className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    aria-label={`Rotate page ${idx + 1}`}
                    onClick={() => rotatePage(idx)}
                    className="flex h-6 w-6 items-center justify-center rounded hover:bg-[#ECEDF2]"
                  >
                    <ArrowRotateClockwise16Regular className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[#E5E7EE] px-4 py-2.5">
          <span className="text-[11.5px] text-[#6C7387]">
            Saves as a new file so your original PDF stays safe.
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={close}
              className="h-8 rounded border border-[#C6CBD6] bg-white px-3 text-[12.5px] font-medium text-[#1E2028] hover:bg-[#F4F5F8]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveAsNew()}
              className="h-8 rounded bg-[#3F51B5] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#354499] disabled:opacity-50"
            >
              {busy ? 'Saving…' : 'Save as new PDF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
