const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rustDesktopOverlay', {
  isDesktop: true,
  getStatus: () => ipcRenderer.invoke('overlay:get-status'),
  scanNow: () => ipcRenderer.invoke('overlay:scan-now'),
  toggleWatch: () => ipcRenderer.invoke('overlay:toggle-watch'),
  toggleClickThrough: () => ipcRenderer.invoke('overlay:toggle-click-through'),
  toggleOverlay: () => ipcRenderer.invoke('overlay:toggle-visible'),
  openDashboard: () => ipcRenderer.invoke('overlay:open-dashboard'),
  setModel: (model) => ipcRenderer.invoke('overlay:set-model', model),
  onStatusChange: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const listener = (_event, status) => cb(status);
    ipcRenderer.on('overlay:status', listener);
    return () => ipcRenderer.removeListener('overlay:status', listener);
  }
});
