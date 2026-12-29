import { useEffect } from 'react';
import { Dismiss16Regular } from '@fluentui/react-icons';
import { useAppStore } from '../../store/StoreContext';
import type { FitMode } from '../../store/types';

export function SettingsDialog() {
  const { state, dispatch } = useAppStore();

  useEffect(() => {
    if (!state.settingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dispatch({ type: 'SET_SETTINGS_OPEN', open: false });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.settingsOpen, dispatch]);

  if (!state.settingsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="folio-settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) dispatch({ type: 'SET_SETTINGS_OPEN', open: false });
      }}
    >
      <div className="w-full max-w-[440px] rounded border border-[#C6CBD6] bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-[#E5E7EE] px-4 py-3">
          <h2 id="folio-settings-title" className="text-[14px] font-semibold text-[#1E2028]">
            Settings
          </h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={() => dispatch({ type: 'SET_SETTINGS_OPEN', open: false })}
            className="flex h-6 w-6 items-center justify-center rounded text-[#53596B] hover:bg-[#ECEDF2] hover:text-[#1E2028]"
          >
            <Dismiss16Regular className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4 text-[12.5px]">
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="setting-default-fit" className="font-medium text-[#1E2028]">
              Default zoom for new PDFs
            </label>
            <select
              id="setting-default-fit"
              value={state.settings.defaultFitMode}
              onChange={(e) =>
                dispatch({
                  type: 'UPDATE_SETTINGS',
                  patch: { defaultFitMode: e.target.value as FitMode },
                })
              }
              className="h-8 rounded border border-[#C6CBD6] bg-white px-2 text-[12.5px] text-[#1E2028]"
            >
              <option value="fit-width">Fit width</option>
              <option value="fit-page">Fit page</option>
              <option value="manual">100%</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4">
            <label htmlFor="setting-page-gap" className="font-medium text-[#1E2028]">
              Space between pages
            </label>
            <select
              id="setting-page-gap"
              value={state.settings.pageGap}
              onChange={(e) =>
                dispatch({
                  type: 'UPDATE_SETTINGS',
                  patch: { pageGap: e.target.value as 'compact' | 'normal' },
                })
              }
              className="h-8 rounded border border-[#C6CBD6] bg-white px-2 text-[12.5px] text-[#1E2028]"
            >
              <option value="normal">Normal (16px)</option>
              <option value="compact">Compact (8px)</option>
            </select>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span className="font-medium text-[#1E2028]">Open Tools panel on launch</span>
            <input
              type="checkbox"
              checked={state.settings.openToolsPanelOnStart}
              onChange={(e) =>
                dispatch({
                  type: 'UPDATE_SETTINGS',
                  patch: { openToolsPanelOnStart: e.target.checked },
                })
              }
              className="h-4 w-4 accent-[#3F51B5]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span className="font-medium text-[#1E2028]">Smooth scroll on page jump</span>
            <input
              type="checkbox"
              checked={state.settings.smoothScrollOnJump}
              onChange={(e) =>
                dispatch({
                  type: 'UPDATE_SETTINGS',
                  patch: { smoothScrollOnJump: e.target.checked },
                })
              }
              className="h-4 w-4 accent-[#3F51B5]"
            />
          </label>

          <p className="border-t border-[#E5E7EE] pt-3 text-[11.5px] text-[#6C7387]">
            These display preferences are saved locally in your browser. No files or account data
            are stored.
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-[#E5E7EE] px-4 py-2.5">
          <span className="text-[11.5px] text-[#6C7387]">
            App developed by <span className="font-medium text-[#53596B]">VISHAL_DC</span>
          </span>
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_SETTINGS_OPEN', open: false })}
            className="h-8 rounded bg-[#3F51B5] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#354499]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
