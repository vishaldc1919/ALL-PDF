import { useEffect, useState } from 'react';
import { DocumentPdf20Regular, FolderOpen20Regular } from '@fluentui/react-icons';
import { useAppStore } from '../../store/StoreContext';
import { useDocumentOpener } from '../pdf-core/useDocumentOpener';
import { formatFileSize } from '../pdf-core/pdfValidation';
import { platformService } from '../../platform/browserPlatform';
import type { RecentFileEntry } from '../../platform/types';

export function HomeView() {
  const { state, dispatch } = useAppStore();
  const { openViaDialog, openParsedFiles } = useDocumentOpener();
  const [recentFiles, setRecentFiles] = useState<RecentFileEntry[]>([]);

  useEffect(() => {
    if (!platformService.getRecentFiles) return;
    let cancelled = false;
    void platformService.getRecentFiles().then((list) => {
      if (!cancelled) setRecentFiles(list);
    });
    return () => {
      cancelled = true;
    };
  }, [state.documents.length]);

  return (
    <main className="folio-scroll flex flex-1 flex-col overflow-y-auto bg-[#E9EAEE] p-6">
      <div className="mx-auto flex w-full max-w-[780px] flex-col gap-6 pt-4">
        {/* Local Open / Drop Zone (functional utility, not a marketing welcome page) */}
        <section
          aria-label="Open PDF"
          className="flex flex-col items-center justify-center rounded border border-dashed border-[#BFC4D1] bg-white px-6 py-12 text-center"
        >
          <img
            src="./app-logo.png"
            alt="VISHALDC_PDFE logo"
            width={56}
            height={56}
            referrerPolicy="no-referrer"
            className="mb-3 h-14 w-14 rounded-[12px] object-contain shadow-sm"
          />
          <p className="mb-1 text-[11.5px] font-semibold tracking-wide text-[#3F51B5]">
            VISHALDC_PDFE
          </p>
          <h1 className="text-[18px] font-semibold tracking-tight text-[#1E2028]">
            Open a PDF file
          </h1>
          <p className="mt-1.5 max-w-md text-[13px] text-[#53596B]">
            Drop one or more PDF files anywhere in this window, or choose files from your computer.
            Files stay on your device and are never uploaded.
          </p>
          <button
            type="button"
            onClick={openViaDialog}
            className="mt-5 inline-flex h-9 items-center gap-2 rounded bg-[#3F51B5] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#354499]"
          >
            <FolderOpen20Regular className="h-[18px] w-[18px]" />
            <span>Open PDF</span>
          </button>
          <p className="mt-4 text-[12px] text-[#6C7387]">
            Ctrl+O to open · Ctrl+F to find · Ctrl +/- to zoom · Ctrl+0 to fit width
          </p>
        </section>

        {/* Current session open tabs (only real files currently open in memory) */}
        {state.documents.length > 0 && (
          <section
            aria-label="Open in this session"
            className="rounded border border-[#D6D9E2] bg-white"
          >
            <div className="border-b border-[#E5E7EE] px-4 py-2.5">
              <h2 className="text-[13px] font-semibold text-[#1E2028]">
                Open in this session ({state.documents.length})
              </h2>
            </div>
            <ul className="divide-y divide-[#ECEEF3]" role="list">
              {state.documents.map((doc) => (
                <li key={doc.id}>
                  <button
                    type="button"
                    onClick={() =>
                      dispatch({
                        type: 'SET_ACTIVE_TAB',
                        tab: { kind: 'document', id: doc.id },
                      })
                    }
                    className="flex w-full items-center justify-between gap-4 px-4 py-2.5 text-left transition-colors hover:bg-[#F4F5F8]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <DocumentPdf20Regular className="h-[18px] w-[18px] shrink-0 text-[#3F51B5]" />
                      <span className="truncate text-[13px] font-medium text-[#1E2028]">
                        {doc.name}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12px] text-[#6C7387] tabular-nums">
                      {doc.status === 'ready'
                        ? `Page ${doc.currentPage} of ${doc.numPages} · ${Math.round(doc.zoom * 100)}% · ${formatFileSize(doc.fileSize)}`
                        : doc.status === 'password-required'
                        ? 'Password required'
                        : doc.status === 'error'
                        ? 'Error'
                        : 'Loading…'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Recent files (desktop Electron app only — real local paths persisted by main process) */}
        {platformService.kind === 'electron' && recentFiles.length > 0 && (
          <section
            aria-label="Recent files"
            className="rounded border border-[#D6D9E2] bg-white"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EE] px-4 py-2.5">
              <h2 className="text-[13px] font-semibold text-[#1E2028]">
                Recent files ({recentFiles.length})
              </h2>
              <button
                type="button"
                onClick={async () => {
                  await platformService.clearRecentFiles?.();
                  setRecentFiles([]);
                }}
                className="text-[12px] font-medium text-[#53596B] hover:text-[#1E2028]"
              >
                Clear list
              </button>
            </div>
            <ul className="divide-y divide-[#ECEEF3]" role="list">
              {recentFiles.map((entry) => (
                <li key={entry.path}>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!platformService.openRecentFile) return;
                      try {
                        const opened = await platformService.openRecentFile(entry.path);
                        openParsedFiles([opened]);
                      } catch (err) {
                        dispatch({
                          type: 'SET_NOTICE',
                          tone: 'error',
                          message:
                            err instanceof Error
                              ? err.message
                              : `Could not open "${entry.name}".`,
                        });
                      }
                    }}
                    className="flex w-full items-center justify-between gap-4 px-4 py-2.5 text-left transition-colors hover:bg-[#F4F5F8]"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-[13px] font-medium text-[#1E2028]">
                        {entry.name}
                      </span>
                      <span className="truncate text-[11px] text-[#6C7387]" title={entry.path}>
                        {entry.path}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12px] text-[#6C7387] tabular-nums">
                      {formatFileSize(entry.size)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="text-center text-[11.5px] text-[#6C7387]">
          App developed by <span className="font-medium text-[#53596B]">VISHAL_DC</span>
        </p>
      </div>
    </main>
  );
}
