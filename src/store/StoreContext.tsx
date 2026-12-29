import { createContext, useContext, useEffect, useReducer, type Dispatch, type ReactNode } from 'react';
import { appReducer, createInitialState, getActiveDocument, type AppAction } from './documentStore';
import { DEFAULT_SETTINGS, type AppState, type DocumentTabState, type SettingsState } from './types';

const SETTINGS_STORAGE_KEY = 'folio-pdf-settings-v1';

function loadSavedSettings(): SettingsState {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SettingsState>;
    return {
      defaultFitMode:
        parsed.defaultFitMode === 'fit-width' ||
        parsed.defaultFitMode === 'fit-page' ||
        parsed.defaultFitMode === 'manual'
          ? parsed.defaultFitMode
          : DEFAULT_SETTINGS.defaultFitMode,
      openToolsPanelOnStart:
        typeof parsed.openToolsPanelOnStart === 'boolean'
          ? parsed.openToolsPanelOnStart
          : DEFAULT_SETTINGS.openToolsPanelOnStart,
      pageGap:
        parsed.pageGap === 'compact' || parsed.pageGap === 'normal'
          ? parsed.pageGap
          : DEFAULT_SETTINGS.pageGap,
      smoothScrollOnJump:
        typeof parsed.smoothScrollOnJump === 'boolean'
          ? parsed.smoothScrollOnJump
          : DEFAULT_SETTINGS.smoothScrollOnJump,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

interface StoreContextValue {
  state: AppState;
  activeDocument: DocumentTabState | null;
  dispatch: Dispatch<AppAction>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, undefined, () =>
    createInitialState(loadSavedSettings())
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(state.settings));
    } catch {
      // Ignore storage quota or privacy-mode errors
    }
  }, [state.settings]);

  const activeDocument = getActiveDocument(state);

  return (
    <StoreContext.Provider value={{ state, activeDocument, dispatch }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useAppStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useAppStore must be used inside StoreProvider');
  }
  return ctx;
}
