import { TOOLS_CATALOG } from './ToolsCatalog';
import { ToolIcon } from './RightToolsPanel';
import { useToolLauncher } from './useToolLauncher';

export function ToolsView() {
  const { launchTool } = useToolLauncher();

  return (
    <main className="folio-scroll flex flex-1 flex-col overflow-y-auto bg-[#E9EAEE] p-6">
      <div className="mx-auto w-full max-w-[920px]">
        <div className="mb-4">
          <h1 className="text-[18px] font-semibold tracking-tight text-[#1E2028]">Tools</h1>
          <p className="mt-1 text-[13px] text-[#53596B]">
            All PDF operations run locally in your browser. Files are never uploaded to a server.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS_CATALOG.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => launchTool(tool.iconKey)}
              className="flex flex-col rounded border border-[#D6D9E2] bg-white p-4 text-left transition-colors hover:border-[#3F51B5] hover:bg-[#F9FAFE]"
            >
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded border border-[#D6D9E2] bg-[#ECEFFA] text-[#3F51B5]">
                  <ToolIcon iconKey={tool.iconKey} className="h-[18px] w-[18px]" />
                </div>
              </div>
              <h2 className="text-[13.5px] font-semibold text-[#1E2028]">{tool.label}</h2>
              <p className="mt-1 text-[12.5px] leading-relaxed text-[#53596B]">
                {tool.description}
              </p>
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}
