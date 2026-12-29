import {
  ArrowExport20Regular,
  Comment20Regular,
  DocumentAdd20Regular,
  DocumentEdit20Regular,
  DocumentMultiple20Regular,
  Grid20Regular,
  PanelRightContract20Regular,
  PanelRightExpand20Regular,
  ScanText20Regular,
  Search20Regular,
  ShieldLock20Regular,
  Signature20Regular,
} from '@fluentui/react-icons';
import { useAppStore } from '../../store/StoreContext';
import { filterTools, type ToolDescriptor } from './ToolsCatalog';
import { useToolLauncher } from './useToolLauncher';

export function ToolIcon({
  iconKey,
  className = 'h-[18px] w-[18px]',
}: {
  iconKey: ToolDescriptor['iconKey'];
  className?: string;
}) {
  switch (iconKey) {
    case 'create':
      return <DocumentAdd20Regular className={className} />;
    case 'combine':
      return <DocumentMultiple20Regular className={className} />;
    case 'edit':
      return <DocumentEdit20Regular className={className} />;
    case 'sign':
      return <Signature20Regular className={className} />;
    case 'export':
      return <ArrowExport20Regular className={className} />;
    case 'organize':
      return <Grid20Regular className={className} />;
    case 'comment':
      return <Comment20Regular className={className} />;
    case 'ocr':
      return <ScanText20Regular className={className} />;
    case 'protect':
      return <ShieldLock20Regular className={className} />;
  }
}

export function RightToolsPanel() {
  const { state, dispatch } = useAppStore();
  const { launchTool } = useToolLauncher();
  const filtered = filterTools(state.toolsSearchQuery);

  if (!state.rightPanelOpen) {
    return (
      <aside
        className="no-print flex w-10 shrink-0 flex-col items-center border-l border-[#D6D9E2] bg-[#F8F9FB] py-2"
        aria-label="Tools panel collapsed"
      >
        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_RIGHT_PANEL_OPEN', open: true })}
          aria-label="Expand tools panel"
          title="Expand tools panel"
          className="flex h-7 w-7 items-center justify-center rounded text-[#53596B] hover:bg-[#ECEDF2] hover:text-[#1E2028]"
        >
          <PanelRightExpand20Regular className="h-[18px] w-[18px]" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      className="no-print flex w-[236px] shrink-0 flex-col border-l border-[#D6D9E2] bg-white"
      aria-label="Tools panel"
    >
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#E5E7EE] px-3">
        <h2 className="text-[12.5px] font-semibold text-[#1E2028]">Tools</h2>
        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_RIGHT_PANEL_OPEN', open: false })}
          aria-label="Collapse tools panel"
          title="Collapse tools panel"
          className="flex h-6 w-6 items-center justify-center rounded text-[#53596B] hover:bg-[#ECEDF2] hover:text-[#1E2028]"
        >
          <PanelRightContract20Regular className="h-4 w-4" />
        </button>
      </div>

      {/* Live Search tools input */}
      <div className="shrink-0 border-b border-[#E5E7EE] p-2.5">
        <label htmlFor="folio-search-tools" className="sr-only">
          Search tools
        </label>
        <div className="relative">
          <Search20Regular
            className="pointer-events-none absolute top-1/2 left-2 h-4 w-4 -translate-y-1/2 text-[#6C7387]"
            aria-hidden="true"
          />
          <input
            id="folio-search-tools"
            type="search"
            value={state.toolsSearchQuery}
            onChange={(e) =>
              dispatch({ type: 'SET_TOOLS_SEARCH_QUERY', query: e.target.value })
            }
            placeholder="Search tools"
            className="h-8 w-full rounded border border-[#C6CBD6] bg-[#F8F9FB] pr-2.5 pl-8 text-[12.5px] text-[#1E2028] placeholder:text-[#6C7387] focus:bg-white"
          />
        </div>
      </div>

      {/* All 9 tools enabled and wired */}
      <div className="folio-scroll flex-1 overflow-y-auto p-2">
        {filtered.length === 0 ? (
          <p className="px-2 py-4 text-center text-[12px] text-[#6C7387]">
            No matching tools for &ldquo;{state.toolsSearchQuery}&rdquo;.
          </p>
        ) : (
          <ul className="flex flex-col gap-0.5" role="list">
            {filtered.map((tool) => (
              <li key={tool.id}>
                <button
                  type="button"
                  title={tool.description}
                  onClick={() => launchTool(tool.iconKey)}
                  className="flex w-full items-center gap-2.5 rounded px-2.5 py-2 text-left text-[#1E2028] transition-colors hover:bg-[#ECEFFA] hover:text-[#3F51B5]"
                >
                  <ToolIcon
                    iconKey={tool.iconKey}
                    className="h-[18px] w-[18px] shrink-0 text-[#3F51B5]"
                  />
                  <span className="truncate text-[12.5px] font-medium">{tool.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
