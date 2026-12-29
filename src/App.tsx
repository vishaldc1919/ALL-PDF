import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { Dismiss16Regular, DocumentPdf20Regular } from '@fluentui/react-icons';
import { StoreProvider, useAppStore } from './store/StoreContext';
import { TabBar } from './features/tabs/TabBar';
import { DocumentToolbar } from './features/toolbar/DocumentToolbar';
import { LeftRail } from './features/sidebar/LeftRail';
import { LeftDrawer } from './features/sidebar/LeftDrawer';
import { RightToolsPanel } from './features/tools/RightToolsPanel';
import { HomeView } from './features/home/HomeView';
import { ToolsView } from './features/tools/ToolsView';
import { PdfViewport } from './features/reader/PdfViewport';
import { HelpDialog } from './features/help/HelpDialog';
import { SettingsDialog } from './features/settings/SettingsDialog';
import { EditorSubToolbar } from './features/editor/EditorSubToolbar';
import { CreatePdfModal } from './features/tools/CreatePdfModal';
import { CombineFilesModal } from './features/tools/CombineFilesModal';
import { OrganizePagesModal } from './features/tools/OrganizePagesModal';
import { SignModal } from './features/tools/SignModal';
import { ProtectModal } from './features/tools/ProtectModal';
import { OcrModal } from './features/tools/OcrModal';
import { ExportModal } from './features/tools/ExportModal';
import { useDocumentOpener } from './features/pdf-core/useDocumentOpener';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { platformService } from './platform/browserPlatform';

function WorkspaceShell() {
  const { state, activeDocument, dispatch } = useAppStore();
  const { openDroppedFileList, openParsedFiles } = useDocumentOpener();
  const [viewportSize, setViewportSize] = useState({ width: 900, height: 700 });
  const [dragActive, setDragActive] = useState(false);
  const dragDepthRef = useRef(0);

  useKeyboardShortcuts(viewportSize);

  // Open PDFs launched via double-click or "Open with" in Windows Electron app
  useEffect(() => {
    if (!platformService.onOpenFilesFromOS) return;
    return platformService.onOpenFilesFromOS((files) => {
      if (files.length > 0) {
        openParsedFiles(files);
      }
    });
  }, [openParsedFiles]);

  const handleViewportSizeChange = useCallback((size: { width: number; height: number }) => {
    setViewportSize((prev) =>
      Math.abs(prev.width - size.width) < 2 && Math.abs(prev.height - size.height) < 2
        ? prev
        : size
    );
  }, []);

  const hasFiles = (e: DragEvent) =>
    e.dataTransfer?.types ? Array.from(e.dataTransfer.types).includes('Files') : false;

  const onDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setDragActive(true);
  };

  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDragActive(false);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void openDroppedFileList(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#E9EAEE] text-[#1E2028]"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* Top tab bar: Home, Tools, open PDFs, Help, Settings */}
      <TabBar />

      {/* Main toolbar */}
      <DocumentToolbar viewportSize={viewportSize} />

      {/* Contextual editing sub-toolbar (Comment, Edit, Sign, Redact) */}
      <EditorSubToolbar />

      {/* Tone-aware inline notice banner */}
      {state.noticeMessage && (
        <div
          role="status"
          className={`no-print flex shrink-0 items-center justify-between gap-3 border-b px-3 py-1.5 text-[12px] ${
            state.noticeTone === 'success'
              ? 'border-[#ABEFC6] bg-[#ECFDF3] text-[#067647]'
              : state.noticeTone === 'info'
              ? 'border-[#C7D2FE] bg-[#EEF2FF] text-[#3730A3]'
              : 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]'
          }`}
        >
          <span>{state.noticeMessage}</span>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => dispatch({ type: 'SET_NOTICE', message: null })}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-black/5"
          >
            <Dismiss16Regular className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Middle horizontal workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <LeftRail />
        <LeftDrawer />

        {state.activeTab === 'home' ? (
          <HomeView />
        ) : state.activeTab === 'tools' ? (
          <ToolsView />
        ) : activeDocument ? (
          <PdfViewport
            key={activeDocument.id}
            doc={activeDocument}
            onViewportSizeChange={handleViewportSizeChange}
          />
        ) : (
          <HomeView />
        )}

        <RightToolsPanel />
      </div>

      {/* Drag-and-drop overlay */}
      {dragActive && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#3F51B5]/12 p-8 backdrop-blur-[1px]"
        >
          <div className="flex flex-col items-center gap-2 rounded border-2 border-dashed border-[#3F51B5] bg-white/95 px-10 py-8 shadow-lg">
            <DocumentPdf20Regular className="h-10 w-10 text-[#3F51B5]" />
            <p className="text-[15px] font-semibold text-[#1E2028]">Drop PDF files to open</p>
            <p className="text-[12.5px] text-[#53596B]">
              Each file opens in its own tab locally
            </p>
          </div>
        </div>
      )}

      <HelpDialog />
      <SettingsDialog />
      <CreatePdfModal />
      <CombineFilesModal />
      <OrganizePagesModal />
      <SignModal />
      <ProtectModal />
      <OcrModal />
      <ExportModal />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <WorkspaceShell />
    </StoreProvider>
  );
}
