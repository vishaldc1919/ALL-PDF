import { ErrorCircle20Regular, FolderOpen20Regular } from '@fluentui/react-icons';
import type { DocumentTabState } from '../../store/types';
import { useDocumentOpener } from '../pdf-core/useDocumentOpener';

export function ErrorState({ doc }: { doc: DocumentTabState }) {
  const { openViaDialog, closeDocument } = useDocumentOpener();

  return (
    <div className="flex flex-1 items-center justify-center bg-[#E9EAEE] p-6">
      <div
        role="alert"
        className="w-full max-w-[440px] rounded border border-[#FECDCA] bg-white p-5 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]">
            <ErrorCircle20Regular className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[14px] font-semibold text-[#1E2028]">
              Could not open PDF
            </h2>
            <p className="mt-1 break-words text-[12.5px] leading-relaxed text-[#53596B]">
              {doc.errorMessage ?? `Unable to read "${doc.name}". The file may be damaged or not a PDF.`}
            </p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={openViaDialog}
                className="inline-flex h-8 items-center gap-1.5 rounded bg-[#3F51B5] px-3 text-[12.5px] font-medium text-white hover:bg-[#354499]"
              >
                <FolderOpen20Regular className="h-4 w-4" />
                <span>Open another file</span>
              </button>
              <button
                type="button"
                onClick={() => closeDocument(doc.id)}
                className="h-8 rounded border border-[#C6CBD6] bg-white px-3 text-[12.5px] font-medium text-[#1E2028] hover:bg-[#F4F5F8]"
              >
                Close tab
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
