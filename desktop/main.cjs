const { app, BrowserWindow, session, shell } = require('electron');
const path = require('path');
const {
  isAllowedAuthPopupUrl,
  sanitizeDesktopUserAgent,
  startStaticServer,
} = require('./desktopHelpers.cjs');

let localServer = null;

function configureWindowHandlers(win, localOrigin) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedAuthPopupUrl(url, localOrigin)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          autoHideMenuBar: true,
          parent: win,
          modal: false,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            backgroundThrottling: false,
          },
        },
      };
    }

    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('did-create-window', (childWin) => {
    childWin.webContents.setWindowOpenHandler(({ url }) => {
      if (isAllowedAuthPopupUrl(url, localOrigin)) {
        return { action: 'allow' };
      }
      if (url.startsWith('http://') || url.startsWith('https://')) {
        shell.openExternal(url);
      }
      return { action: 'deny' };
    });
  });
}

async function createMainWindow() {
  if (!localServer) {
    localServer = await startStaticServer(path.join(__dirname, 'dist'), 45123);
  }

  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 420,
    minHeight: 600,
    title: 'Cairn',
    backgroundColor: '#060A14',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  configureWindowHandlers(win, localServer.origin);
  await win.loadURL(localServer.url);
}

app.whenReady().then(async () => {
  const cleanUa = sanitizeDesktopUserAgent(app.userAgentFallback);
  if (cleanUa) {
    app.userAgentFallback = cleanUa;
    session.defaultSession.setUserAgent(cleanUa);
  }

  await createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createMainWindow();
    }
  });
});

app.on('will-quit', () => {
  if (localServer) {
    void localServer.close();
    localServer = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
