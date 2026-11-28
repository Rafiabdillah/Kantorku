const { app, BrowserWindow, session, shell } = require('electron');
const path = require('path');
const { fileURLToPath, pathToFileURL } = require('url');

const isHttpUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

const isPackagedFileUrl = (value, indexUrl) => {
  try {
    const url = new URL(value);
    if (url.protocol !== 'file:') return false;

    const distRoot = path.dirname(fileURLToPath(indexUrl));
    const targetPath = fileURLToPath(url);
    const relativePath = path.relative(distRoot, targetPath);
    return (
      relativePath === '' ||
      (relativePath !== '..' &&
        !relativePath.startsWith(`..${path.sep}`) &&
        !path.isAbsolute(relativePath))
    );
  } catch {
    return false;
  }
};

const isAllowedRendererNavigation = (value, indexUrl) =>
  isPackagedFileUrl(value, indexUrl);

const openExternal = (url) => {
  void shell.openExternal(url).catch(() => {});
};

// Spreadsheet paste and dictionary copy are existing app features. Grant only
// the clipboard capabilities they use; camera, microphone, geolocation, etc.
// remain denied.
const isAllowedPermission = (permission) =>
  permission === 'clipboard-read' || permission === 'clipboard-sanitized-write';

const createWindow = () => {
  const icon = path.join(__dirname, 'dist', 'pwa-512x512.png');
  const indexUrl = pathToFileURL(path.join(__dirname, 'dist', 'index.html')).href;
  const window = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 360,
    minHeight: 640,
    title: 'KantorKu',
    backgroundColor: '#0f172a',
    icon,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (!isHttpUrl(url)) return { action: 'deny' };
    openExternal(url);
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, url) => {
    if (isAllowedRendererNavigation(url, indexUrl)) return;
    event.preventDefault();
    // User-initiated web links belong in the OS browser, never in the app frame.
    if (isHttpUrl(url)) openExternal(url);
  });
  window.webContents.on('will-redirect', (event, url) => {
    // A local document must never redirect the packaged window to remote content.
    if (!isAllowedRendererNavigation(url, indexUrl)) event.preventDefault();
  });

  window.loadFile(path.join(__dirname, 'dist', 'index.html'));
};

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(isAllowedPermission(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_webContents, permission) =>
    isAllowedPermission(permission)
  );

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
