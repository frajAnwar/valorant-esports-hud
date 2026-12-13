import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain } from 'electron';
import { VALORANT_GAME_ID, type OverwolfRawEvent } from '@val-hud/shared';
import { GepService } from './gepService.js';
import { WsStreamer, type StreamerConfig } from './wsStreamer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow: BrowserWindow | null = null;

const streamer = new WsStreamer({
  wsUrl: process.env.VAL_HUD_WS_URL ?? 'ws://localhost:8080',
  roomId: process.env.VAL_HUD_ROOM_ID ?? 'default',
  role: 'observer',
  playerId: '',
});

const gepService = new GepService();

function getSnapshot() {
  return {
    config: streamer.getConfig(),
    wsStatus: streamer.getStatus(),
    gep: gepService.getStatus(),
  };
}

function broadcastState(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('client:state', getSnapshot());
  }
}

function pushLog(message: string): void {
  const stamped = `[${new Date().toLocaleTimeString()}] ${message}`;
  console.log(stamped);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('client:log', stamped);
  }
}

gepService.on('status', () => broadcastState());
gepService.on('log', (msg: string) => pushLog(msg));
gepService.on('normalized-event', (event: OverwolfRawEvent) => {
  streamer.sendEvent(event);
  pushLog(
    `GEP [${event.role}] ${event.feature}/${event.key} -> ${JSON.stringify(event.value).slice(0, 120)}`
  );
});

streamer.on('status', (status) => {
  pushLog(`WebSocket status: ${status}`);
  broadcastState();
});
streamer.on('log', (msg: string) => pushLog(msg));

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 960,
    height: 700,
    minWidth: 820,
    minHeight: 600,
    backgroundColor: '#090d14',
    title: 'VALORANT HUD — Overwolf Telemetry Client',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  void mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('client:getState', () => getSnapshot());

ipcMain.handle(
  'client:updateConfig',
  (_evt, partial: Partial<StreamerConfig>) => {
    streamer.updateConfig(partial);
    const cfg = streamer.getConfig();
    gepService.setStreamContext({
      role: cfg.role,
      roomId: cfg.roomId,
      playerId: cfg.playerId,
    });
    broadcastState();
    return getSnapshot();
  }
);

ipcMain.handle('client:connect', (_evt, nextConfig: StreamerConfig) => {
  streamer.updateConfig(nextConfig);
  const cfg = streamer.getConfig();
  gepService.setStreamContext({
    role: cfg.role,
    roomId: cfg.roomId,
    playerId: cfg.playerId,
  });
  streamer.connect();
  broadcastState();
  return getSnapshot();
});

ipcMain.handle('client:disconnect', () => {
  streamer.disconnect();
  broadcastState();
  return getSnapshot();
});

ipcMain.handle('client:sendTestEvent', () => {
  const cfg = streamer.getConfig();
  const sampleEvent: OverwolfRawEvent =
    cfg.role === 'player'
      ? {
          roomId: cfg.roomId || 'default',
          role: 'player',
          playerId: cfg.playerId.trim() || 'TestPlayer#TAG',
          gameId: VALORANT_GAME_ID,
          timestamp: Date.now(),
          kind: 'info_update',
          feature: 'me',
          category: 'me',
          key: 'health',
          value: 87,
        }
      : {
          roomId: cfg.roomId || 'default',
          role: 'observer',
          gameId: VALORANT_GAME_ID,
          timestamp: Date.now(),
          kind: 'info_update',
          feature: 'match_info',
          category: 'match_info',
          key: 'map',
          value: 'Ascent',
        };

  streamer.sendEvent(sampleEvent);
  pushLog(`Sent test ${cfg.role} event to ${cfg.wsUrl} (room=${cfg.roomId})`);
  return { ok: true };
});

app.whenReady().then(() => {
  createWindow();
  gepService.init();
  const cfg = streamer.getConfig();
  gepService.setStreamContext({
    role: cfg.role,
    roomId: cfg.roomId,
    playerId: cfg.playerId,
  });
});

app.on('window-all-closed', () => {
  streamer.disconnect();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
