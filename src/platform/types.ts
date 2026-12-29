export interface OpenedFile {
  id: string;
  name: string;
  size: number;
  bytes: Uint8Array;
  sourcePath?: string;
}

export interface RecentFileEntry {
  path: string;
  name: string;
  size: number;
  lastOpened: number;
}

export interface SaveFileOptions {
  suggestedName: string;
  bytes: Uint8Array;
  mimeType?: string;
}

export interface PrintFileOptions {
  name: string;
  bytes: Uint8Array;
}

/**
 * Abstraction for system-level operations.
 * Uses BrowserPlatformService in web preview and ElectronPlatformService
 * in the Windows desktop app behind contextIsolation and a restricted preload bridge.
 */
export interface PlatformService {
  readonly kind: 'browser' | 'electron';
  openFiles(): Promise<OpenedFile[]>;
  saveFile(options: SaveFileOptions): Promise<{ saved: boolean; path?: string }>;
  printFile(options: PrintFileOptions): Promise<{ printed: boolean; message?: string }>;
  convertToPdf(files: OpenedFile[]): Promise<Uint8Array>;
  encryptPdf(bytes: Uint8Array, password: string): Promise<Uint8Array>;
  downloadAttachment(filename: string, bytes: Uint8Array): Promise<void>;
  getRecentFiles?(): Promise<RecentFileEntry[]>;
  clearRecentFiles?(): Promise<void>;
  openRecentFile?(filePath: string): Promise<OpenedFile>;
  onOpenFilesFromOS?(callback: (files: OpenedFile[]) => void): () => void;
}
