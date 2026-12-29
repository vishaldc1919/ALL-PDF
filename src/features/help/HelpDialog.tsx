import { useEffect } from 'react';
import { Dismiss16Regular } from '@fluentui/react-icons';
import { useAppStore } from '../../store/StoreContext';

const SHORTCUTS = [
  { keys: 'Ctrl + O', action: 'Open one or more PDF files' },
  { keys: 'Ctrl + F', action: 'Open Find bar in active PDF' },
  { keys: 'Ctrl + + / =', action: 'Zoom in' },
  { keys: 'Ctrl + -', action: 'Zoom out' },
  { keys: 'Ctrl + 0', action: 'Fit width' },
  { keys: 'Page Up / Down', action: 'Scroll to previous or next page' },
  { keys: 'Enter / Shift+Enter', action: 'Next or previous match (in Find bar)' },
  { keys: 'Escape', action: 'Close dialog or Find bar' },
];

export function HelpDialog() {
  const { state, dispatch } = useAppStore();

  useEffect(() => {
    if (!state.helpOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dispatch({ type: 'SET_HELP_OPEN', open: false });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.helpOpen, dispatch]);

  if (!state.helpOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="folio-help-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) dispatch({ type: 'SET_HELP_OPEN', open: false });
      }}
    >
      <div className="w-full max-w-[460px] rounded border border-[#C6CBD6] bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-[#E5E7EE] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <img
              src="./app-logo.png"
              alt="VISHALDC_PDFE logo"
              width={24}
              height={24}
              referrerPolicy="no-referrer"
              className="h-6 w-6 rounded-[5px] object-contain"
            />
            <h2 id="folio-help-title" className="text-[14px] font-semibold text-[#1E2028]">
              VISHALDC_PDFE — Help & shortcuts
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close help"
            onClick={() => dispatch({ type: 'SET_HELP_OPEN', open: false })}
            className="flex h-6 w-6 items-center justify-center rounded text-[#53596B] hover:bg-[#ECEDF2] hover:text-[#1E2028]"
          >
            <Dismiss16Regular className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4 text-[12.5px] text-[#1E2028]">
          <div>
            <h3 className="mb-2 text-[12px] font-semibold text-[#53596B]">Keyboard shortcuts</h3>
            <table className="w-full border-collapse">
              <tbody className="divide-y divide-[#ECEEF3]">
                {SHORTCUTS.map((row) => (
                  <tr key={row.keys}>
                    <td className="py-1.5 pr-3 font-medium text-[#1E2028] whitespace-nowrap">
                      <kbd className="rounded border border-[#D6D9E2] bg-[#F4F5F8] px-1.5 py-0.5 text-[11px] font-medium text-[#1E2028]">
                        {row.keys}
                      </kbd>
                    </td>
                    <td className="py-1.5 text-[#53596B]">{row.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-t border-[#E5E7EE] pt-3 text-[12px] leading-relaxed text-[#53596B]">
            <p className="font-semibold text-[#1E2028]">Local privacy</p>
            <p className="mt-1">
              VISHALDC_PDFE processes every PDF locally on your device. Files are never uploaded,
              and there are no accounts, ads, cloud storage, or analytics.
            </p>
            <p className="mt-2">
              Includes viewing, Save, annotations, editing, Fill & Sign, Organize & Combine, Create
              PDF, Protect (AES-256 & true redaction), OCR, and Export.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[#E5E7EE] px-4 py-2.5">
          <span className="text-[11.5px] text-[#6C7387]">
            App developed by <span className="font-medium text-[#53596B]">VISHAL_DC</span>
          </span>
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_HELP_OPEN', open: false })}
            className="h-8 rounded bg-[#3F51B5] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#354499]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
