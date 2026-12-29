# VISHALDC_PDFE — Windows Installer Build Guide

**App developed by VISHAL_DC**

VISHALDC_PDFE is a fast, private, local-only PDF reader and editor for Windows. Every file is processed locally on your device — never uploaded to any server.

This project includes both:
- The **Web preview** (runs in any modern browser)
- The **Windows Desktop app** (Electron with native title bar, native open/save dialogs, printing, recent files, `.pdf` file association, and NSIS `.exe` installer)

---

## Security Settings Enabled

- Native Windows title bar (`frame: true`)
- `contextIsolation: true`
- `sandbox: true`
- `nodeIntegration: false`
- Restricted `contextBridge` API (`electron/preload.cjs`)
- Single-instance lock so double-clicking a `.pdf` opens it in the existing window
- External navigation and popups blocked

---

## Build the Windows Installer (`.exe`)

Run these commands in **Windows PowerShell** inside the project folder.

### 1. Prerequisites
- [Node.js](https://nodejs.org/) 20 LTS or newer (includes `npm`)
- Internet connection once during install to download Electron & NSIS build tools

### 2. Install dependencies + Electron builder
```powershell
npm install
npm install -D electron electron-builder
```

### 3. Test the desktop app locally (without packaging)
```powershell
npm run electron:start
```

### 4. Generate the Windows NSIS installer (`.exe`)
```powershell
npm run electron:build:win
```

When finished, your installer will be created at:
```
release\VISHALDC_PDFE-Setup-1.0.0.exe
```

You can also generate an unpacked portable folder for quick testing:
```powershell
npm run electron:dir
```
Output: `release\win-unpacked\VISHALDC_PDFE.exe`

---

## What the Installer Includes

- Custom **VISHALDC_PDFE** app icon (`build\icon.ico`)
- Choose installation folder (`oneClick: false`, `allowToChangeInstallationDirectory: true`)
- Desktop and Start Menu shortcuts
- Windows `.pdf` **Open with** / double-click file association
- Uninstaller (keeps your recent files list unless manually removed)

---

## Optional: Code Signing (for Windows SmartScreen)

Unsigned installers work on any Windows 10/11 PC, though SmartScreen may show "Unknown publisher" until you click **More info -> Run anyway**. To sign builds, set `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD` before running `npm run electron:build:win`.

---

## Optional: Keep Web Preview Running

```powershell
npm run dev
```
The web app automatically uses `BrowserPlatformService`; the desktop app automatically switches to `ElectronPlatformService`.

---

## Project Layout

- `electron/main.cjs` — Electron main process (dialogs, printing, recent files, double-click PDF opening)
- `electron/preload.cjs` — Sandboxed preload bridge
- `electron-builder.yml` — Windows NSIS installer configuration
- `build/icon.ico` & `build/icon.png` — Windows installer & taskbar icons
- `src/platform/electronPlatform.ts` — Desktop `PlatformService`
- `src/platform/browserPlatform.ts` — Browser fallback `PlatformService`
