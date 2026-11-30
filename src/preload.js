const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('socialSwitch', {
  listProfiles: () => ipcRenderer.invoke('profiles:list'),
  addProfile: (service, label, folder) =>
    ipcRenderer.invoke('profiles:add', service, label, folder),
  removeProfile: id => ipcRenderer.invoke('profiles:remove', id),
  switchProfile: id => ipcRenderer.invoke('profiles:switch', id),
  renameFolder: (folderId, newName) =>
    ipcRenderer.invoke('folders:rename', folderId, newName),
  setLayout: bounds => ipcRenderer.invoke('view:layout', bounds),
  setSocialViewVisible: visible =>
    ipcRenderer.invoke('view:set-visible', visible),
  back: () => ipcRenderer.invoke('view:back'),
  forward: () => ipcRenderer.invoke('view:forward'),
  reload: () => ipcRenderer.invoke('view:reload'),
  home: () => ipcRenderer.invoke('view:home'),
  onState: callback =>
    ipcRenderer.on('app-state', (_event, state) => callback(state)),
  onRequestLayout: callback =>
    ipcRenderer.on('request-layout', callback),
  onLoading: callback =>
    ipcRenderer.on('view-loading', (_event, loading) => callback(loading)),
  onError: callback =>
    ipcRenderer.on('view-error', (_event, error) => callback(error))
});
