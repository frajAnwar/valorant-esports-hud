import { contextBridge, ipcRenderer } from 'electron';

export interface ClientConfigInput {
  wsUrl: string;
  roomId: string;
  role: 'observer' | 'player';
  playerId: string;
}

contextBridge.exposeInMainWorld('valHudClient', {
  getState: () => ipcRenderer.invoke('client:getState'),
  updateConfig: (config: Partial<ClientConfigInput>) =>
    ipcRenderer.invoke('client:updateConfig', config),
  connect: (config: ClientConfigInput) =>
    ipcRenderer.invoke('client:connect', config),
  disconnect: () => ipcRenderer.invoke('client:disconnect'),
  sendTestEvent: () => ipcRenderer.invoke('client:sendTestEvent'),
  onStateChange: (callback: (payload: unknown) => void) => {
    const handler = (_evt: Electron.IpcRendererEvent, payload: unknown) =>
      callback(payload);
    ipcRenderer.on('client:state', handler);
    return () => ipcRenderer.removeListener('client:state', handler);
  },
  onLog: (callback: (line: string) => void) => {
    const handler = (_evt: Electron.IpcRendererEvent, line: string) =>
      callback(line);
    ipcRenderer.on('client:log', handler);
    return () => ipcRenderer.removeListener('client:log', handler);
  },
});
