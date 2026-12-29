import {
  Add20Regular,
  Dismiss16Regular,
  DocumentPdf20Regular,
  Home20Regular,
  QuestionCircle20Regular,
  Settings20Regular,
  Toolbox20Regular,
} from '@fluentui/react-icons';
import { useAppStore } from '../../store/StoreContext';
import { useDocumentOpener } from '../pdf-core/useDocumentOpener';

export function TabBar() {
  const { state, dispatch } = useAppStore();
  const { openViaDialog, closeDocument } = useDocumentOpener();

  const isHome = state.activeTab === 'home';
  const isTools = state.activeTab === 'tools';
  const activeDocId = typeof state.activeTab === 'object' ? state.activeTab.id : null;

  return (
    <header
      className="no-print flex h-10 shrink-0 items-center justify-between border-b border-[#D6D9E2] bg-[#F1F2F6] select-none"
      aria-label="Workspace tabs"
    >
      {/* Tabs strip */}
      <div className="flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto px-2 pt-1.5" role="tablist">
        <button
          type="button"
          title="VISHALDC_PDFE — Home"
          aria-label="VISHALDC_PDFE"
          onClick={() => dispatch({ type: 'SET_ACTIVE_TAB', tab: 'home' })}
          className="mr-1 mb-1 flex h-7 shrink-0 items-center gap-1.5 rounded px-1.5 transition-opacity hover:opacity-85"
        >
          <img
            src="./app-logo.png"
            alt="VISHALDC_PDFE logo"
            width={20}
            height={20}
            referrerPolicy="no-referrer"
            className="h-5 w-5 rounded-[4px] object-contain"
          />
          <span className="hidden text-[12px] font-semibold tracking-tight text-[#1E2028] md:inline">
            VISHALDC_PDFE
          </span>
        </button>
        <div className="mr-1 mb-1.5 h-4 w-px shrink-0 bg-[#D6D9E2]" aria-hidden="true" />
        <button
          type="button"
          role="tab"
          aria-selected={isHome}
          title="Home"
          onClick={() => dispatch({ type: 'SET_ACTIVE_TAB', tab: 'home' })}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-t border border-b-0 px-3 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
            isHome
              ? 'border-[#D6D9E2] border-t-2 border-t-[#3F51B5] bg-white text-[#1E2028]'
              : 'border-transparent bg-transparent text-[#53596B] hover:bg-[#E4E6EE] hover:text-[#1E2028]'
          }`}
        >
          <Home20Regular className="h-4 w-4 shrink-0" />
          <span>Home</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={isTools}
          title="Tools"
          onClick={() => dispatch({ type: 'SET_ACTIVE_TAB', tab: 'tools' })}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-t border border-b-0 px-3 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
            isTools
              ? 'border-[#D6D9E2] border-t-2 border-t-[#3F51B5] bg-white text-[#1E2028]'
              : 'border-transparent bg-transparent text-[#53596B] hover:bg-[#E4E6EE] hover:text-[#1E2028]'
          }`}
        >
          <Toolbox20Regular className="h-4 w-4 shrink-0" />
          <span>Tools</span>
        </button>

        {state.documents.map((doc) => {
          const selected = doc.id === activeDocId;
          return (
            <div
              key={doc.id}
              className={`group flex h-8 max-w-[220px] min-w-[110px] shrink-0 items-center rounded-t border border-b-0 transition-colors ${
                selected
                  ? 'border-[#D6D9E2] border-t-2 border-t-[#3F51B5] bg-white text-[#1E2028]'
                  : 'border-transparent bg-[#E7E9F0] text-[#53596B] hover:bg-[#DFE2EB] hover:text-[#1E2028]'
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={selected}
                title={doc.dirty ? `${doc.name} (unsaved changes)` : doc.name}
                onClick={() =>
                  dispatch({ type: 'SET_ACTIVE_TAB', tab: { kind: 'document', id: doc.id } })
                }
                className="flex min-w-0 flex-1 items-center gap-1.5 py-1 pl-2.5 pr-1 text-left text-[12.5px] font-medium"
              >
                <DocumentPdf20Regular
                  className={`h-4 w-4 shrink-0 ${
                    selected ? 'text-[#3F51B5]' : 'text-[#53596B]'
                  }`}
                />
                <span className="truncate">{doc.name}</span>
                {doc.dirty && (
                  <span
                    aria-label="Unsaved changes"
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#3F51B5]"
                  />
                )}
              </button>
              <button
                type="button"
                aria-label={`Close ${doc.name}`}
                title={`Close ${doc.name}`}
                onClick={() => closeDocument(doc.id)}
                className="mr-1 flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#6C7387] hover:bg-[#D6D9E2] hover:text-[#1E2028]"
              >
                <Dismiss16Regular className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={openViaDialog}
          aria-label="Open PDF"
          title="Open PDF (Ctrl+O)"
          className="ml-0.5 mb-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#53596B] hover:bg-[#E4E6EE] hover:text-[#1E2028]"
        >
          <Add20Regular className="h-4 w-4" />
        </button>
      </div>

      {/* Right utility actions: Help and Settings only (Windows convention, no window buttons) */}
      <div className="flex shrink-0 items-center gap-1 border-l border-[#D6D9E2] px-2">
        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_HELP_OPEN', open: true })}
          aria-label="Help"
          title="Help & shortcuts"
          className="flex h-7 items-center gap-1 rounded px-2 text-[12.5px] font-medium text-[#53596B] whitespace-nowrap hover:bg-[#E4E6EE] hover:text-[#1E2028]"
        >
          <QuestionCircle20Regular className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Help</span>
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_SETTINGS_OPEN', open: true })}
          aria-label="Settings"
          title="Settings"
          className="flex h-7 items-center gap-1 rounded px-2 text-[12.5px] font-medium text-[#53596B] whitespace-nowrap hover:bg-[#E4E6EE] hover:text-[#1E2028]"
        >
          <Settings20Regular className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Settings</span>
        </button>
      </div>
    </header>
  );
}
