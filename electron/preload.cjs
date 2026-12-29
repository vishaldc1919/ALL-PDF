'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  openPdfs: () => ipcRenderer.invoke('dialog:open-pdfs'),
  openRecentPath: (filePath) => ipcRenderer.invoke('file:open-recent-path', filePath),
  saveFile: (payload) => ipcRenderer.invoke('dialog:save-file', payload),
  printPdf: (payload) => ipcRenderer.invoke('print:pdf', payload),
  getRecentFiles: () => ipcRenderer.invoke('recent:list'),
  clearRecentFiles: () => ipcRenderer.invoke('recent:clear'),
  getVersion: () => ipcRenderer.invoke('app:get-version'),
  onOpenFilesFromOS: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, files) => {
      if (Array.isArray(files)) callback(files);
    };
    ipcRenderer.on('pdf:open-files-from-os', handler);
    return () => ipcRenderer.removeListener('pdf:open-files-from-os', handler);
  },
});
