import { useState } from 'react';
import { Dismiss16Regular, ShieldLock20Regular } from '@fluentui/react-icons';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import qpdfJsUrl from '@jspawn/qpdf-wasm/qpdf.js?url';
import qpdfWasmUrl from '@jspawn/qpdf-wasm/qpdf.wasm?url';
import { useAppStore } from '../../store/StoreContext';
import { getPdfSession } from '../pdf-core/pdfService';
import { platformService } from '../../platform/browserPlatform';
import { sanitizeFilename } from '../pdf-core/pdfValidation';
import { useDocumentOpener } from '../pdf-core/useDocumentOpener';

interface QpdfModule {
  FS: {
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array;
  };
  callMain(args: string[]): number;
}

type QpdfFactory = (opts: {
  noInitialRun: boolean;
  locateFile: (path: string) => string;
}) => Promise<QpdfModule>;

let qpdfFactoryPromise: Promise<QpdfFactory> | null = null;

function loadQpdfFactory(): Promise<QpdfFactory> {
  if (qpdfFactoryPromise) return qpdfFactoryPromise;
  qpdfFactoryPromise = new Promise<QpdfFactory>((resolve, reject) => {
    const win = window as unknown as Record<string, unknown>;
    if (typeof win.Module === 'function') {
      resolve(win.Module as QpdfFactory);
      return;
    }
    const prevExports = win.exports;
    win.exports = {};
    const script = document.createElement('script');
    script.src = qpdfJsUrl;
    script.async = true;
    script.onload = () => {
      const exp = win.exports as { Module?: unknown } | undefined;
      const factory = (typeof exp?.Module === 'function' ? exp.Module : win.Module) as
        | QpdfFactory
        | undefined;
      if (prevExports === undefined) {
        delete win.exports;
      } else {
        win.exports = prevExports;
      }
      if (typeof factory === 'function') {
        resolve(factory);
      } else {
        qpdfFactoryPromise = null;
        reject(new Error('Could not initialize qpdf WASM factory.'));
      }
    };
    script.onerror = () => {
      if (prevExports === undefined) {
        delete win.exports;
      } else {
        win.exports = prevExports;
      }
      qpdfFactoryPromise = null;
      reject(new Error('Failed to load qpdf WASM runtime script.'));
    };
    document.head.appendChild(script);
  });
  return qpdfFactoryPromise;
}

async function encryptWithQpdfWasm(
  inputBytes: Uint8Array,
  userPassword: string,
  ownerPassword: string
): Promise<Uint8Array> {
  const modFactory = await loadQpdfFactory();
  const mod = await modFactory({
    noInitialRun: true,
    locateFile: () => qpdfWasmUrl,
  });

  mod.FS.writeFile('/in.pdf', inputBytes);
  const rc = mod.callMain([
    '--encrypt',
    userPassword,
    ownerPassword,
    '256',
    '--',
    '/in.pdf',
    '/out.pdf',
  ]);
  if (rc !== 0) {
    throw new Error(`Encryption failed (qpdf exit code ${rc}).`);
  }
  return new Uint8Array(mod.FS.readFile('/out.pdf'));
}

export function ProtectModal() {
  const { state, activeDocument, dispatch } = useAppStore();
  const { openParsedFiles } = useDocumentOpener();
  const [tab, setTab] = useState<'password' | 'redact'>(
    activeDocument && activeDocument.redactions.length > 0 ? 'redact' : 'password'
  );
  const [userPassword, setUserPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  if (state.activeModal !== 'protect' || !activeDocument) return null;

  const close = () => {
    setError(null);
    setVerifyMsg(null);
    dispatch({ type: 'SET_ACTIVE_MODAL', modal: null });
  };

  const handleEncrypt = async () => {
    setError(null);
    if (!userPassword) {
      setError('Enter a password to protect this PDF.');
      return;
    }
    if (userPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    const session = getPdfSession(activeDocument.id);
    if (!session) return;

    setBusy(true);
    try {
      const effectiveOwner = ownerPassword.trim() || `${userPassword}_owner`;
      const encrypted = await encryptWithQpdfWasm(session.bytes, userPassword, effectiveOwner);
      const base = activeDocument.name.replace(/\.pdf$/i, '');
      const safeName = sanitizeFilename(`${base}-protected.pdf`);
      await platformService.saveFile({ suggestedName: safeName, bytes: encrypted });
      setUserPassword('');
      setConfirmPassword('');
      setOwnerPassword('');
      dispatch({
        type: 'SET_NOTICE',
        tone: 'success',
        message: `Saved AES-256 password-protected copy as "${safeName}".`,
      });
      close();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not encrypt this PDF in browser WASM.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleApplyRedaction = async () => {
    const session = getPdfSession(activeDocument.id);
    if (!session || !session.proxy) return;
    if (activeDocument.redactions.length === 0) {
      setError('Mark at least one black redaction box on the document first.');
      return;
    }

    setBusy(true);
    setError(null);
    setVerifyMsg(null);

    try {
      const srcDoc = await PDFDocument.load(session.bytes);
      // Build brand-new clean PDF without old metadata, attachments, or unredacted streams
      const cleanDoc = await PDFDocument.create();
      cleanDoc.setTitle('');
      cleanDoc.setAuthor('');
      cleanDoc.setSubject('');
      cleanDoc.setKeywords([]);
      cleanDoc.setCreator('');
      cleanDoc.setProducer('');

      const redactedPages = new Set(activeDocument.redactions.map((r) => r.pageNumber));
      const verifiedCounts: number[] = [];

      for (let pageNumber = 1; pageNumber <= activeDocument.numPages; pageNumber++) {
        if (!redactedPages.has(pageNumber)) {
          const [copied] = await cleanDoc.copyPages(srcDoc, [pageNumber - 1]);
          cleanDoc.addPage(copied);
          continue;
        }

        // Rasterize redacted page at 2x DPI with solid black boxes burned in
        const pdfjsPage = await session.proxy.getPage(pageNumber);
        const unrotatedVp = pdfjsPage.getViewport({ scale: 1, rotation: 0 });
        const scale = 2.0;
        const renderVp = pdfjsPage.getViewport({ scale, rotation: 0 });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(renderVp.width));
        canvas.height = Math.max(1, Math.floor(renderVp.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Could not initialize canvas for redaction.');

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await pdfjsPage.render({ canvas, viewport: renderVp }).promise;

        // Burn opaque black rectangles onto the image
        const boxes = activeDocument.redactions.filter((r) => r.pageNumber === pageNumber);
        ctx.fillStyle = '#000000';
        for (const box of boxes) {
          ctx.fillRect(
            box.rect.x * canvas.width,
            box.rect.y * canvas.height,
            box.rect.w * canvas.width,
            box.rect.h * canvas.height
          );
        }

        const pngBlob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Failed to encode redacted page'))),
            'image/png'
          );
        });
        const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
        const embedded = await cleanDoc.embedPng(pngBytes);
        const outPage = cleanDoc.addPage([unrotatedVp.width, unrotatedVp.height]);
        outPage.drawImage(embedded, {
          x: 0,
          y: 0,
          width: unrotatedVp.width,
          height: unrotatedVp.height,
        });
      }

      const outBytes = await cleanDoc.save();

      // Verify redacted pages contain zero extractable text inside the new file
      const verifyTask = pdfjsLib.getDocument({ data: outBytes.slice(), enableXfa: false });
      const verifyDoc = await verifyTask.promise;
      for (const pNum of redactedPages) {
        const vp = await verifyDoc.getPage(pNum);
        const txt = await vp.getTextContent();
        verifiedCounts.push(txt.items.length);
      }
      verifyDoc.cleanup();
      await verifyTask.destroy();

      const totalResidual = verifiedCounts.reduce((a, b) => a + b, 0);
      const base = activeDocument.name.replace(/\.pdf$/i, '');
      const safeName = sanitizeFilename(`${base}-redacted.pdf`);
      await platformService.saveFile({ suggestedName: safeName, bytes: outBytes });
      dispatch({ type: 'CLEAR_REDACTIONS', id: activeDocument.id });
      openParsedFiles([{ id: `doc_${Date.now()}`, name: safeName, size: outBytes.byteLength, bytes: outBytes }]);

      const msg =
        totalResidual === 0
          ? `Redacted ${redactedPages.size} page(s) into "${safeName}". Verified: 0 searchable text items remain on redacted pages, metadata & attachments stripped.`
          : `Redacted saved as "${safeName}", note: ${totalResidual} residual items detected.`;
      setVerifyMsg(msg);
      dispatch({ type: 'SET_NOTICE', tone: 'success', message: msg });
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Redaction failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="protect-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="w-full max-w-[490px] rounded border border-[#C6CBD6] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E5E7EE] px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldLock20Regular className="h-[18px] w-[18px] text-[#3F51B5]" />
            <h2 id="protect-modal-title" className="text-[14px] font-semibold text-[#1E2028]">
              Protect — {activeDocument.name}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close protect dialog"
            onClick={close}
            className="flex h-6 w-6 items-center justify-center rounded text-[#53596B] hover:bg-[#ECEDF2]"
          >
            <Dismiss16Regular className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1 border-b border-[#E5E7EE] px-4 pt-2">
          <button
            type="button"
            onClick={() => {
              setTab('password');
              setError(null);
            }}
            className={`border-b-2 px-3 py-1.5 text-[12.5px] font-medium ${
              tab === 'password'
                ? 'border-[#3F51B5] text-[#3F51B5]'
                : 'border-transparent text-[#53596B]'
            }`}
          >
            Password (AES-256)
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('redact');
              setError(null);
            }}
            className={`border-b-2 px-3 py-1.5 text-[12.5px] font-medium ${
              tab === 'redact'
                ? 'border-[#3F51B5] text-[#3F51B5]'
                : 'border-transparent text-[#53596B]'
            }`}
          >
            True Redaction ({activeDocument.redactions.length})
          </button>
        </div>

        <div className="space-y-3 p-4 text-[12.5px]">
          {error && (
            <p role="alert" className="rounded border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-[12px] text-[#B42318]">
              {error}
            </p>
          )}
          {verifyMsg && (
            <p className="rounded border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-[12px] text-[#166534]">
              {verifyMsg}
            </p>
          )}

          {tab === 'password' ? (
            <>
              <p className="text-[12px] text-[#53596B]">
                Encrypts a new copy locally with <strong>AES-256 (qpdf WASM)</strong>. The file
                never leaves your device.
              </p>
              <div className="space-y-2.5">
                <div>
                  <label htmlFor="enc-user-pwd" className="mb-1 block text-[12px] font-medium text-[#1E2028]">
                    Open password
                  </label>
                  <input
                    id="enc-user-pwd"
                    type="password"
                    autoComplete="new-password"
                    value={userPassword}
                    onChange={(e) => setUserPassword(e.target.value)}
                    className="h-8 w-full rounded border border-[#C6CBD6] px-2.5 text-[12.5px]"
                  />
                </div>
                <div>
                  <label htmlFor="enc-confirm-pwd" className="mb-1 block text-[12px] font-medium text-[#1E2028]">
                    Confirm open password
                  </label>
                  <input
                    id="enc-confirm-pwd"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="h-8 w-full rounded border border-[#C6CBD6] px-2.5 text-[12.5px]"
                  />
                </div>
                <div>
                  <label htmlFor="enc-owner-pwd" className="mb-1 block text-[12px] font-medium text-[#1E2028]">
                    Permissions password (optional)
                  </label>
                  <input
                    id="enc-owner-pwd"
                    type="password"
                    autoComplete="new-password"
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    className="h-8 w-full rounded border border-[#C6CBD6] px-2.5 text-[12.5px]"
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <p className="text-[12px] leading-relaxed text-[#53596B]">
                True redaction turns every marked page into a flat image with black boxes burned in,
                rebuilds a <strong>brand-new PDF</strong> without the old content stream, metadata,
                or attachments, and verifies zero searchable text remains on redacted pages.
              </p>

              <div className="flex items-center justify-between rounded border border-[#D6D9E2] bg-[#F8F9FB] px-3 py-2.5">
                <span className="text-[12px] text-[#1E2028] tabular-nums">
                  <strong>{activeDocument.redactions.length}</strong> redaction{' '}
                  {activeDocument.redactions.length === 1 ? 'box' : 'boxes'} marked
                </span>
                <button
                  type="button"
                  onClick={() => {
                    dispatch({
                      type: 'SET_EDITOR_SUB_TOOL',
                      id: activeDocument.id,
                      tool: 'redact',
                    });
                    close();
                  }}
                  className="h-7 rounded border border-[#3F51B5] bg-white px-2.5 text-[12px] font-medium text-[#3F51B5] hover:bg-[#ECEFFA]"
                >
                  Mark boxes on pages
                </button>
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#E5E7EE] px-4 py-2.5">
          <button
            type="button"
            onClick={close}
            className="h-8 rounded border border-[#C6CBD6] bg-white px-3 text-[12.5px] font-medium text-[#1E2028] hover:bg-[#F4F5F8]"
          >
            Cancel
          </button>
          {tab === 'password' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEncrypt()}
              className="h-8 rounded bg-[#3F51B5] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#354499] disabled:opacity-50"
            >
              {busy ? 'Encrypting…' : 'Encrypt & save'}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || activeDocument.redactions.length === 0}
              onClick={() => void handleApplyRedaction()}
              className="h-8 rounded bg-[#B42318] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#912018] disabled:opacity-50"
            >
              {busy ? 'Redacting & verifying…' : 'Apply redaction & save'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
