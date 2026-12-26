import { app, BrowserWindow, dialog, ipcMain, Menu, net, session, shell } from 'electron';
import { spawn } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_PORT } from '@spidi-ski/shared';
import { createApp } from '../../server/src/app';
import { lanAddress, listen } from './lan';
import { download, findUpdate, INSTALLER_ARGS, type Fetch } from './updater';

/**
 * Spidi Ski as a Windows app (concept M7, taken from Spidi Race): starts the game server inside the app
 * (the same code as the Docker container) and shows the game in its own window. Other players in the
 * home network open the address shown in the network lobby in their browser.
 */

/** game files: next to the app when installed, the Vite build of the repo during development */
const staticDir = app.isPackaged ? join(process.resourcesPath, 'client') : join(__dirname, '../../client/dist');
const isWeb = (url: string) => /^https?:\/\//.test(url);

let win: BrowserWindow | null = null;

function createWindow(origin: string) {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 500,
    title: 'Spidi Ski',
    backgroundColor: '#16243a',
    autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  const page = win.webContents;
  void win.loadURL(origin);
  // links (credits, GitHub) open in the normal browser; the app window stays on the game
  page.setWindowOpenHandler(({ url }) => {
    if (isWeb(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  page.on('will-navigate', (e, url) => {
    if (new URL(url).origin === origin) return;
    e.preventDefault();
    if (isWeb(url)) void shell.openExternal(url);
  });
  // F11: full screen on and off
  page.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11' && !input.isAutoRepeat) win?.setFullScreen(!win.isFullScreen());
  });
  win.on('closed', () => (win = null));
}

const get: Fetch = (url, init) => net.fetch(url, init);
const updateDir = () => join(app.getPath('userData'), 'update');
let updating = false;

/** Update from the credits (concept M16); returns an error text, or null when the installer takes over. */
async function update(onProgress: (share: number) => void): Promise<string | null> {
  if (!app.isPackaged || process.platform !== 'win32') return 'Das geht nur in der installierten Windows-App.';
  if (updating) return 'Das Update läuft bereits.';
  updating = true;
  try {
    const file = await findUpdate(app.getVersion(), get);
    if (!file) return 'Die neueste Version ist schon installiert.';
    const installer = await download(file, updateDir(), get, onProgress);
    onProgress(1);
    await new Promise<void>((resolve, reject) => {
      const child = spawn(installer, INSTALLER_ARGS, { detached: true, stdio: 'ignore' });
      child.once('error', () => reject(new Error('Der Installer startet nicht.')));
      child.once('spawn', () => {
        child.unref();
        resolve();
      });
    });
    // a moment for the last message; the installer waits until the app is closed
    setTimeout(() => app.quit(), 1500);
    return null;
  } catch (e) {
    return (e as Error).message;
  } finally {
    updating = false;
  }
}

async function start() {
  Menu.setApplicationMenu(null);
  // the game needs no camera, microphone, location or notifications
  session.defaultSession.setPermissionRequestHandler((_page, permission, answer) => answer(permission === 'fullscreen'));
  const { server, api } = createApp({ staticDir, dataDir: join(app.getPath('userData'), 'data') });
  // pending changes must not get lost when the app closes
  app.on('before-quit', () => api.flushSync());
  const port = await listen(server, DEFAULT_PORT);
  ipcMain.on('spidi:lan-host', (e) => {
    const ip = lanAddress(networkInterfaces());
    e.returnValue = ip && `${ip}:${port}`;
  });
  ipcMain.handle('spidi:update', (e) => update((share) => {
    if (!e.sender.isDestroyed()) e.sender.send('spidi:update-progress', share);
  }));
  // the installer of the last update (still busy right after it: gone the next time)
  void rm(updateDir(), { recursive: true, force: true }).catch(() => {});
  // stable origin (127.0.0.1), so names and settings in the browser storage survive a new IP address
  createWindow(`http://127.0.0.1:${port}`);
}

// a second start brings the running window to the front instead of starting a second server
if (!app.requestSingleInstanceLock()) app.quit();
else {
  // the sounds play without a click first
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(start).catch((e: Error) => {
    dialog.showErrorBox('Spidi Ski kann nicht starten', e.message);
    app.quit();
  });
}
