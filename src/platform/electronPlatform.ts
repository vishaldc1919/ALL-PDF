import type {
  OpenedFile,
  PlatformService,
  PrintFileOptions,
  RecentFileEntry,
  SaveFileOptions,
} from './types';

interface ElectronBridge {
  isElectron: boolean;
  openPdfs(): Promise<OpenedFile[]>;
  openRecentPath(filePath: string): Promise<OpenedFile>;
  saveFile(payload: { suggestedName: string; bytes: Uint8Array }): Promise<{ saved: boolean; path?: string }>;
  printPdf(payload: { name: string; bytes: Uint8Array }): Promise<{ printed: boolean; message?: string }>;
  getRecentFiles(): Promise<RecentFileEntry[]>;
  clearRecentFiles(): Promise<RecentFileEntry[]>;
  getVersion(): Promise<string>;
  onOpenFilesFromOS(callback: (files: OpenedFile[]) => void): () => void;
}

function getBridge(): ElectronBridge | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { electronAPI?: ElectronBridge }).electronAPI;
  if (candidate && candidate.isElectron) return candidate;
  return null;
}

export function isElectronRuntime(): boolean {
  return getBridge() !== null;
}

function normalizeOpenedFile(raw: OpenedFile): OpenedFile {
  return {
    ...raw,
    bytes: raw.bytes instanceof Uint8Array ? raw.bytes : new Uint8Array(raw.bytes),
  };
}

export class ElectronPlatformService implements PlatformService {
  readonly kind = 'electron' as const;

  async openFiles(): Promise<OpenedFile[]> {
    const bridge = getBridge();
    if (!bridge) return [];
    const files = await bridge.openPdfs();
    return files.map(normalizeOpenedFile);
  }

  async saveFile(options: SaveFileOptions): Promise<{ saved: boolean; path?: string }> {
    const bridge = getBridge();
    if (!bridge) return { saved: false };
    return bridge.saveFile({
      suggestedName: options.suggestedName,
      bytes: options.bytes,
    });
  }

  async printFile(options: PrintFileOptions): Promise<{ printed: boolean; message?: string }> {
    const bridge = getBridge();
    if (!bridge) return { printed: false, message: 'Desktop bridge unavailable.' };
    return bridge.printPdf({
      name: options.name,
      bytes: options.bytes,
    });
  }

  async convertToPdf(): Promise<Uint8Array> {
    throw new Error('Use Create PDF tool to convert files locally.');
  }

  async encryptPdf(): Promise<Uint8Array> {
    throw new Error('Use Protect tool to encrypt PDFs with AES-256.');
  }

  async downloadAttachment(filename: string, bytes: Uint8Array): Promise<void> {
    await this.saveFile({
      suggestedName: filename,
      bytes,
      mimeType: 'application/octet-stream',
    });
  }

  async getRecentFiles(): Promise<RecentFileEntry[]> {
    const bridge = getBridge();
    if (!bridge) return [];
    return bridge.getRecentFiles();
  }

  async clearRecentFiles(): Promise<void> {
    const bridge = getBridge();
    if (!bridge) return;
    await bridge.clearRecentFiles();
  }

  async openRecentFile(filePath: string): Promise<OpenedFile> {
    const bridge = getBridge();
    if (!bridge) throw new Error('Desktop bridge unavailable.');
    const file = await bridge.openRecentPath(filePath);
    return normalizeOpenedFile(file);
  }

  onOpenFilesFromOS(callback: (files: OpenedFile[]) => void): () => void {
    const bridge = getBridge();
    if (!bridge) return () => {};
    return bridge.onOpenFilesFromOS((files) => {
      callback(files.map(normalizeOpenedFile));
    });
  }
}
