// UltraSim NDT desktop window. Loads the built web app from disk; no network is used.
// The app is served from a private scheme, app://ultrasim/, so its module scripts load
// the same way they do on a web server.
const { app, BrowserWindow, net, protocol, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const SCHEME = 'app';
const HOST = 'ultrasim';
const ORIGIN = `${SCHEME}://${HOST}/`;

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

// Packaged: the web build sits in resources/app-web. Development: the build in apps/web/dist.
const webRoot = app.isPackaged
  ? path.join(process.resourcesPath, 'app-web')
  : path.join(__dirname, '..', 'apps', 'web', 'dist');

function serve(request) {
  const url = new URL(request.url);
  let name;
  try {
    name = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  } catch {
    // A broken address such as /%E0%A4%A.
    return new Response('Not found', { status: 404 });
  }
  const file = path.normalize(path.join(webRoot, name));
  if (!file.startsWith(webRoot + path.sep)) return new Response('Not found', { status: 404 });
  return net.fetch(pathToFileURL(file).href);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'UltraSim NDT',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  // The app never leaves its own pages, and never opens new windows.
  win.webContents.on('will-navigate', (event, target) => {
    if (!target.startsWith(ORIGIN)) event.preventDefault();
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadURL(ORIGIN);
}

// Only one window at a time: a second start brings the first to the front.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    protocol.handle(SCHEME, serve);
    // The app asks for no permissions (no camera, microphone, location or notifications).
    session.defaultSession.setPermissionRequestHandler((_web, _permission, callback) => callback(false));
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  app.on('window-all-closed', () => app.quit());
}
