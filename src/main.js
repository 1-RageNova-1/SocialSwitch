const {
  app,
  BrowserWindow,
  WebContentsView,
  ipcMain,
  session,
  shell,
  Menu
} = require('electron');

const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const SERVICES = {
  snapchat: { name: 'Snapchat', url: 'https://web.snapchat.com/', color: '#f5d90a' },
  tiktok: { name: 'TikTok', url: 'https://www.tiktok.com/', color: '#161616' },
  instagram: { name: 'Instagram', url: 'https://www.instagram.com/', color: '#df3b83' },
  discord: { name: 'Discord', url: 'https://discord.com/app', color: '#5865f2' }
};

const DEFAULT_FOLDERS = {
  perso: 'Perso',
  work: 'Work'
};
const VALID_FOLDERS = Object.keys(DEFAULT_FOLDERS);

let mainWindow;
let profiles = [];
let activeProfileId = null;
let folderNames = { ...DEFAULT_FOLDERS };
const views = new Map();

const profileFile = () => path.join(app.getPath('userData'), 'profiles.json');
const folderFile = () => path.join(app.getPath('userData'), 'folders.json');

function defaultProfiles() {
  return [
    { id: crypto.randomUUID(), service: 'snapchat', label: 'Snapchat · Main', folder: 'perso' },
    { id: crypto.randomUUID(), service: 'tiktok', label: 'TikTok · Main', folder: 'perso' },
    { id: crypto.randomUUID(), service: 'instagram', label: 'Instagram · Main', folder: 'perso' }
  ];
}

function saveProfiles() {
  fs.mkdirSync(path.dirname(profileFile()), { recursive: true });
  fs.writeFileSync(profileFile(), JSON.stringify(profiles, null, 2), { mode: 0o600 });
}

function loadProfiles() {
  try {
    const parsed = JSON.parse(fs.readFileSync(profileFile(), 'utf8'));
    if (
      Array.isArray(parsed) &&
      parsed.every(profile =>
        profile &&
        typeof profile.id === 'string' &&
        Object.hasOwn(SERVICES, profile.service) &&
        typeof profile.label === 'string'
      )
    ) {
      let migrated = false;
      profiles = parsed.map(profile => {
        if (!VALID_FOLDERS.includes(profile.folder)) {
          migrated = true;
          return { ...profile, folder: 'perso' };
        }
        return profile;
      });
      if (migrated) saveProfiles();
    } else {
      throw new Error('Invalid profiles file');
    }
  } catch (error) {
    console.error('Could not load profiles:', error);
    profiles = defaultProfiles();
    saveProfiles();
  }
}

function loadFolderNames() {
  try {
    const saved = JSON.parse(fs.readFileSync(folderFile(), 'utf8'));
    folderNames = { ...DEFAULT_FOLDERS };
    for (const id of VALID_FOLDERS) {
      if (typeof saved?.[id] === 'string' && saved[id].trim()) {
        folderNames[id] = saved[id].trim().slice(0, 32);
      }
    }
  } catch {
    folderNames = { ...DEFAULT_FOLDERS };
    saveFolderNames();
  }
}

function saveFolderNames() {
  fs.mkdirSync(path.dirname(folderFile()), { recursive: true });
  fs.writeFileSync(folderFile(), JSON.stringify(folderNames, null, 2), { mode: 0o600 });
}

function sendState(extra = {}) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('app-state', {
    profiles,
    activeProfileId,
    folders: folderNames,
    services: Object.fromEntries(
      Object.entries(SERVICES).map(([key, value]) => [
        key,
        { name: value.name, color: value.color }
      ])
    ),
    ...extra
  });
}

function updateViewBounds(bounds) {
  if (!activeProfileId) return;
  const view = views.get(activeProfileId);
  if (!view || view.webContents.isDestroyed()) return;
  view.setBounds({
    x: Math.max(0, Math.round(bounds.x)),
    y: Math.max(0, Math.round(bounds.y)),
    width: Math.max(0, Math.round(bounds.width)),
    height: Math.max(0, Math.round(bounds.height))
  });
}

function createSocialView(profile) {
  const partition = \`persist:socialswitch-\${profile.id}\`;
  const ses = session.fromPartition(partition);
  const view = new WebContentsView({
    webPreferences: {
      session: ses,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  if (profile.service === 'snapchat') {
    const chromeVersion = process.versions.chrome;
    const chromeUserAgent =
      \`Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/\${chromeVersion} Safari/537.36\`;
    view.webContents.setUserAgent(chromeUserAgent);
  }

  view.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) {
      setImmediate(() => {
        if (!view.webContents.isDestroyed()) view.webContents.loadURL(url);
      });
    } else {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  view.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('https://')) event.preventDefault();
  });

  view.webContents.on('did-start-loading', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('view-loading', true);
  });
  view.webContents.on('did-stop-loading', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('view-loading', false);
  });
  view.webContents.on('did-fail-load', (_event, code, description, validatedURL, isMainFrame) => {
    if (isMainFrame && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('view-error', { code, description, url: validatedURL });
    }
  });

  views.set(profile.id, view);
  return view;
}

async function switchProfile(id) {
  const profile = profiles.find(p => p.id === id);
  if (!profile) throw new Error('Account not found');

  for (const [profileId, view] of views) view.setVisible(profileId === id);

  let view = views.get(id);
  if (!view) {
    view = createSocialView(profile);
    mainWindow.contentView.addChildView(view);
    await view.webContents.loadURL(SERVICES[profile.service].url);
  }

  activeProfileId = id;
  view.setVisible(true);
  sendState();
  return { ok: true };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: '#0b0d12',
    title: 'SocialSwitch',
    icon: path.join(__dirname, '../assets/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.setMenu(null);
  mainWindow.on('resize', () => mainWindow.webContents.send('request-layout'));
  mainWindow.on('closed', () => {
    for (const view of views.values()) {
      if (!view.webContents.isDestroyed()) view.webContents.close();
    }
    views.clear();
    mainWindow = null;
  });

  mainWindow.webContents.on('did-finish-load', () => {
    sendState();
    if (profiles.length) {
      switchProfile(activeProfileId || profiles[0].id).catch(console.error);
    }
  });
}

ipcMain.handle('profiles:list', () => ({
  profiles,
  activeProfileId,
  folders: folderNames,
  services: SERVICES
}));

ipcMain.handle('folders:rename', (_event, folderId, newName) => {
  if (!VALID_FOLDERS.includes(folderId)) throw new Error('Unknown folder');
  const cleanName = String(newName || '').trim().replace(/\s+/g, ' ').slice(0, 32);
  if (!cleanName) throw new Error('Folder name cannot be empty');
  if (VALID_FOLDERS.some(id => id !== folderId && folderNames[id].toLowerCase() === cleanName.toLowerCase())) {
    throw new Error('A folder with this name already exists');
  }
  folderNames[folderId] = cleanName;
  saveFolderNames();
  sendState();
  return { ok: true, folders: folderNames };
});

ipcMain.handle('profiles:add', (_event, service, label, folder) => {
  if (!Object.hasOwn(SERVICES, service)) throw new Error('Unsupported service');
  if (!VALID_FOLDERS.includes(folder)) throw new Error('Invalid folder');
  const cleanLabel = String(label || '').trim().slice(0, 48);
  if (!cleanLabel) throw new Error('Enter an account name');

  const profile = { id: crypto.randomUUID(), service, label: cleanLabel, folder };
  profiles.push(profile);
  saveProfiles();
  sendState();
  return profile;
});

ipcMain.handle('profiles:remove', async (_event, id) => {
  if (profiles.length <= 1) throw new Error('Keep at least one account');
  const profile = profiles.find(p => p.id === id);
  if (!profile) throw new Error('Account not found');

  const view = views.get(id);
  if (view) {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.contentView.removeChildView(view);
    if (!view.webContents.isDestroyed()) view.webContents.close();
    views.delete(id);
  }

  const ses = session.fromPartition(\`persist:socialswitch-\${id}\`);
  await ses.clearStorageData();
  await ses.clearCache();

  profiles = profiles.filter(p => p.id !== id);
  if (activeProfileId === id) activeProfileId = null;
  saveProfiles();

  if (!activeProfileId && profiles.length > 0) await switchProfile(profiles[0].id);
  sendState();
  return { ok: true };
});

ipcMain.handle('profiles:switch', (_event, id) => switchProfile(id));

ipcMain.handle('view:layout', (_event, bounds) => {
  if (bounds && ['x', 'y', 'width', 'height'].every(key => Number.isFinite(bounds[key]))) {
    updateViewBounds(bounds);
  }
});

ipcMain.handle('view:set-visible', (_event, visible) => {
  const view = views.get(activeProfileId);
  if (view && !view.webContents.isDestroyed()) view.setVisible(Boolean(visible));
  return { ok: true };
});

ipcMain.handle('view:back', () => {
  const view = views.get(activeProfileId);
  if (view?.webContents.canGoBack()) view.webContents.goBack();
});
ipcMain.handle('view:forward', () => {
  const view = views.get(activeProfileId);
  if (view?.webContents.canGoForward()) view.webContents.goForward();
});
ipcMain.handle('view:reload', () => {
  const view = views.get(activeProfileId);
  if (view) view.webContents.reload();
});
ipcMain.handle('view:home', () => {
  const profile = profiles.find(p => p.id === activeProfileId);
  const view = views.get(activeProfileId);
  if (profile && view) view.webContents.loadURL(SERVICES[profile.service].url);
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  loadProfiles();
  loadFolderNames();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
