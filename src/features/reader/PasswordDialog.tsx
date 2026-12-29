import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LockClosed20Regular } from '@fluentui/react-icons';
import type { DocumentTabState } from '../../store/types';
import { submitPdfPassword } from '../pdf-core/pdfService';
import { useAppStore } from '../../store/StoreContext';
import { useDocumentOpener } from '../pdf-core/useDocumentOpener';

export function PasswordDialog({ doc }: { doc: DocumentTabState }) {
  const { dispatch } = useAppStore();
  const { closeDocument } = useDocumentOpener();
  const [password, setPassword] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, [doc.id, doc.passwordIncorrect]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!password) return;
    dispatch({ type: 'DOCUMENT_LOADING', id: doc.id });
    submitPdfPassword(doc.id, password);
    setPassword('');
  };

  return (
    <div className="flex flex-1 items-center justify-center bg-[#E9EAEE] p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`pwd-title-${doc.id}`}
        className="w-full max-w-[380px] rounded border border-[#C6CBD6] bg-white p-5 shadow-sm"
      >
        <div className="mb-3 flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[#D6D9E2] bg-[#ECEFFA] text-[#3F51B5]">
            <LockClosed20Regular className="h-[18px] w-[18px]" />
          </div>
          <div className="min-w-0">
            <h2
              id={`pwd-title-${doc.id}`}
              className="text-[14px] font-semibold text-[#1E2028]"
            >
              Password required
            </h2>
            <p className="truncate text-[12px] text-[#53596B]" title={doc.name}>
              {doc.name}
            </p>
          </div>
        </div>

        <p className="mb-3 text-[12.5px] text-[#53596B]">
          This PDF is protected. Enter its password to open it locally.
        </p>

        {doc.passwordIncorrect && (
          <p
            role="alert"
            className="mb-3 rounded border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-[12px] font-medium text-[#B42318]"
          >
            Incorrect password. Please try again.
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor={`pwd-input-${doc.id}`}
              className="mb-1 block text-[12px] font-medium text-[#1E2028]"
            >
              Password
            </label>
            <input
              ref={inputRef}
              id={`pwd-input-${doc.id}`}
              type="password"
              autoComplete="off"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-8 w-full rounded border border-[#BFC4D1] bg-white px-2.5 text-[13px] text-[#1E2028] focus:border-[#3F51B5]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => closeDocument(doc.id)}
              className="h-8 rounded border border-[#C6CBD6] bg-white px-3 text-[12.5px] font-medium text-[#1E2028] hover:bg-[#F4F5F8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!password}
              className="h-8 rounded bg-[#3F51B5] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#354499] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Unlock
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
