import { contextBridge, ipcRenderer } from 'electron';

const api = {
  envCheck: () => ipcRenderer.invoke('env:check'),
  activateEda: () => ipcRenderer.invoke('eda:activate'),
  listSessions: () => ipcRenderer.invoke('eda:sessions'),
  closeSession: (sessionId) => ipcRenderer.invoke('eda:close', sessionId),
  listBots: () => ipcRenderer.invoke('bots:list'),
  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: (patch) => ipcRenderer.invoke('config:set', patch),
  send: (payload) => ipcRenderer.invoke('agent:send', payload),
  openExternal: (url) => ipcRenderer.invoke('shell:open', url),
  navigateEda: (url) => ipcRenderer.invoke('eda:navigate', url),
  reloadEda: () => ipcRenderer.invoke('eda:reload'),
  setEdaBounds: (rect) => ipcRenderer.invoke('eda:bounds', rect),
};

contextBridge.exposeInMainWorld('lceda', api);
