import type { OpenedFile, PlatformService, PrintFileOptions, SaveFileOptions } from './types';
import { sanitizeFilename } from '../features/pdf-core/pdfValidation';
import { ElectronPlatformService, isElectronRuntime } from './electronPlatform';

function createLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `doc_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

async function readBrowserFile(file: File): Promise<OpenedFile> {
  const buffer = await file.arrayBuffer();
  return {
    id: createLocalId(),
    name: sanitizeFilename(file.name),
    size: file.size,
    bytes: new Uint8Array(buffer),
  };
}

export function triggerBlobDownload(filename: string, bytes: Uint8Array, mimeType: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = sanitizeFilename(filename);
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export class BrowserPlatformService implements PlatformService {
  readonly kind = 'browser' as const;

  openFiles(): Promise<OpenedFile[]> {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.pdf,application/pdf';
      input.multiple = true;
      input.style.display = 'none';

      let settled = false;
      const finish = (files: OpenedFile[]) => {
        if (settled) return;
        settled = true;
        input.remove();
        resolve(files);
      };

      input.addEventListener('change', async () => {
        const list = input.files ? Array.from(input.files) : [];
        if (list.length === 0) {
          finish([]);
          return;
        }
        try {
          const opened = await Promise.all(list.map(readBrowserFile));
          finish(opened);
        } catch {
          finish([]);
        }
      });

      input.addEventListener('cancel', () => finish([]));

      document.body.appendChild(input);
      input.click();
    });
  }

  async saveFile(options: SaveFileOptions): Promise<{ saved: boolean; path?: string }> {
    triggerBlobDownload(options.suggestedName, options.bytes, options.mimeType ?? 'application/pdf');
    return { saved: true };
  }

  async printFile(options: PrintFileOptions): Promise<{ printed: boolean; message?: string }> {
    const copy = new Uint8Array(options.bytes.byteLength);
    copy.set(options.bytes);
    const blob = new Blob([copy], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);

    // Use a hidden same-origin iframe to invoke the browser's print dialog without window.open
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.title = `Print ${sanitizeFilename(options.name)}`;

    return new Promise((resolve) => {
      const cleanup = () => {
        window.setTimeout(() => {
          iframe.remove();
          URL.revokeObjectURL(url);
        }, 60_000);
      };

      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          cleanup();
          resolve({ printed: true });
        } catch {
          cleanup();
          resolve({
            printed: false,
            message: 'Browser prevented printing this PDF from an embedded frame. Native printing arrives in the Windows desktop app (Step 2).',
          });
        }
      };

      iframe.onerror = () => {
        cleanup();
        resolve({
          printed: false,
          message: 'Could not prepare this PDF for printing.',
        });
      };

      iframe.src = url;
      document.body.appendChild(iframe);
    });
  }

  async convertToPdf(): Promise<Uint8Array> {
    throw new Error('Converting files to PDF is coming soon in Step 5.');
  }

  async encryptPdf(): Promise<Uint8Array> {
    throw new Error('Password protection is coming soon in Step 8.');
  }

  async downloadAttachment(filename: string, bytes: Uint8Array): Promise<void> {
    triggerBlobDownload(filename, bytes, 'application/octet-stream');
  }
}

export async function readDroppedFiles(fileList: FileList | File[]): Promise<OpenedFile[]> {
  const files = Array.from(fileList);
  return Promise.all(files.map(readBrowserFile));
}

export const platformService: PlatformService = isElectronRuntime()
  ? new ElectronPlatformService()
  : new BrowserPlatformService();
