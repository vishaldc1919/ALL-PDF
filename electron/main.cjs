'use strict';

const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron');

const APP_NAME = 'VISHALDC_PDFE';
const MAX_RECENT_FILES = 15;
const isDev = process.env.ELECTRON_DEV === '1';

let mainWindow = null;
const pendingOpenPaths = [];

function getRecentFilesPath() {
  return path.join(app.getPath('userData'), 'recent-files.json');
}

function sanitizeBaseName(rawName) {
  const base = path.basename(String(rawName || 'document.pdf'));
  const cleaned = base.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
  return cleaned || 'document.pdf';
}

function isLikelyPdfPath(filePath) {
  return typeof filePath === 'string' && filePath.toLowerCase().endsWith('.pdf');
}

function extractPdfPathsFromArgv(argv) {
  const results = [];
  for (const arg of argv.slice(isDev ? 2 : 1)) {
    if (!arg || arg.startsWith('-')) continue;
    const resolved = path.resolve(arg);
    if (isLikelyPdfPath(resolved) && fs.existsSync(resolved)) {
      results.push(resolved);
    }
  }
  return results;
}

function readRecentFiles() {
  try {
    const file = getRecentFilesPath();
    if (!fs.existsSync(file)) return [];
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.path === 'string' && typeof item.name === 'string')
      .slice(0, MAX_RECENT_FILES);
  } catch {
    return [];
  }
}

function writeRecentFiles(items) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(getRecentFilesPath(), JSON.stringify(items.slice(0, MAX_RECENT_FILES), null, 2), 'utf8');
  } catch {
    // Non-fatal persistence failure
  }
}

function recordRecentFile(filePath, size) {
  if (!isLikelyPdfPath(filePath)) return readRecentFiles();
  const normalized = path.resolve(filePath);
  const existing = readRecentFiles().filter(
    (entry) => path.resolve(entry.path).toLowerCase() !== normalized.toLowerCase()
  );
  const updated = [
    {
      path: normalized,
      name: path.basename(normalized),
      size: Number.isFinite(size) ? size : 0,
      lastOpened: Date.now(),
    },
    ...existing,
  ].slice(0, MAX_RECENT_FILES);
  writeRecentFiles(updated);
  return updated;
}

function readPdfFilePayload(filePath) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${path.basename(resolved)}`);
  }
  const stat = fs.statSync(resolved);
  if (!stat.isFile()) {
    throw new Error('Selected path is not a file.');
  }
  const buf = fs.readFileSync(resolved);
  recordRecentFile(resolved, stat.size);
  return {
    id: crypto.randomUUID(),
    name: sanitizeBaseName(path.basename(resolved)),
    size: stat.size,
    bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
    sourcePath: resolved,
  };
}

function sendPathsToRenderer(paths) {
  if (!paths || paths.length === 0) return;
  if (!mainWindow || mainWindow.webContents.isLoading()) {
    pendingOpenPaths.push(...paths);
    return;
  }
  const payloads = [];
  for (const p of paths) {
    try {
      payloads.push(readPdfFilePayload(p));
    } catch {
      // Ignore missing or unreadable startup arguments
    }
  }
  if (payloads.length > 0) {
    mainWindow.webContents.send('pdf:open-files-from-os', payloads);
  }
}

function createWindow() {
  // Remove default menu bar for a clean modern Windows toolbar layout (shortcuts handled in-app)
  Menu.setApplicationMenu(null);

  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 920,
    minHeight: 620,
    title: APP_NAME,
    backgroundColor: '#E9EAEE',
    frame: true, // Native Windows title bar
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
    },
  });

  // Never allow untrusted navigation or popup windows
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const allowedDev = isDev && targetUrl.startsWith('http://localhost:3000');
    const allowedFile = targetUrl.startsWith('file://');
    if (!allowedDev && !allowedFile) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.on('did-finish-load', () => {
    if (pendingOpenPaths.length > 0) {
      const queued = pendingOpenPaths.splice(0, pendingOpenPaths.length);
      sendPathsToRenderer(queued);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

// IPC handlers — strictly validated
ipcMain.handle('dialog:open-pdfs', async () => {
  if (!mainWindow) return [];
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Open PDF Files',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
  });
  if (res.canceled || res.filePaths.length === 0) return [];
  const files = [];
  for (const p of res.filePaths) {
    try {
      files.push(readPdfFilePayload(p));
    } catch {
      // Skip unreadable file cleanly
    }
  }
  return files;
});

ipcMain.handle('file:open-recent-path', async (_event, filePath) => {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    throw new Error('Invalid file path.');
  }
  const resolved = path.resolve(filePath);
  if (!isLikelyPdfPath(resolved)) {
    throw new Error('Only PDF files can be opened from recent history.');
  }
  return readPdfFilePayload(resolved);
});

ipcMain.handle('dialog:save-file', async (_event, payload) => {
  if (!mainWindow || !payload || !(payload.bytes instanceof Uint8Array || ArrayBuffer.isView(payload.bytes))) {
    return { saved: false };
  }
  const suggestedName = sanitizeBaseName(payload.suggestedName || 'document.pdf');
  const ext = path.extname(suggestedName).replace(/^\./, '').toLowerCase();
  const filters =
    ext && ext !== 'pdf'
      ? [{ name: `${ext.toUpperCase()} File`, extensions: [ext] }, { name: 'All Files', extensions: ['*'] }]
      : [{ name: 'PDF Document', extensions: ['pdf'] }];

  const res = await dialog.showSaveDialog(mainWindow, {
    title: 'Save File',
    defaultPath: suggestedName,
    filters,
  });
  if (res.canceled || !res.filePath) {
    return { saved: false };
  }
  const data = Buffer.from(payload.bytes.buffer, payload.bytes.byteOffset, payload.bytes.byteLength);
  fs.writeFileSync(res.filePath, data);
  if (isLikelyPdfPath(res.filePath)) {
    recordRecentFile(res.filePath, data.byteLength);
  }
  return { saved: true, path: res.filePath };
});

ipcMain.handle('print:pdf', async (_event, payload) => {
  if (!payload || !payload.bytes) {
    return { printed: false, message: 'No PDF bytes provided for printing.' };
  }
  const safeName = sanitizeBaseName(payload.name || 'print.pdf').replace(/\.pdf$/i, '');
  const tmpPath = path.join(os.tmpdir(), `vishaldc_pdfe_${Date.now()}_${safeName}.pdf`);
  try {
    const data = Buffer.from(payload.bytes.buffer, payload.bytes.byteOffset, payload.bytes.byteLength);
    fs.writeFileSync(tmpPath, data);
    // Open with Windows default PDF print/viewer handler or print window reliably
    const openErr = await shell.openPath(tmpPath);
    // Clean up temporary file after 5 minutes
    setTimeout(() => {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore
      }
    }, 5 * 60 * 1000);
    if (openErr) {
      return { printed: false, message: `Could not open print preview: ${openErr}` };
    }
    return { printed: true };
  } catch (err) {
    return {
      printed: false,
      message: err instanceof Error ? err.message : 'Native print failed.',
    };
  }
});

ipcMain.handle('recent:list', async () => {
  return readRecentFiles().filter((entry) => fs.existsSync(entry.path));
});

ipcMain.handle('recent:clear', async () => {
  writeRecentFiles([]);
  return [];
});

ipcMain.handle('app:get-version', async () => app.getVersion());

// Single-instance lock so double-clicking a PDF opens it in the running window
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    const pdfs = extractPdfPathsFromArgv(commandLine);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      sendPathsToRenderer(pdfs);
    } else {
      pendingOpenPaths.push(...pdfs);
    }
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('com.vishaldc.pdfe');
    const startupPdfs = extractPdfPathsFromArgv(process.argv);
    if (startupPdfs.length > 0) {
      pendingOpenPaths.push(...startupPdfs);
    }
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
