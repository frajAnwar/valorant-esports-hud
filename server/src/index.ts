import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  BROADCAST_INTERVAL_MS,
  type AdminOverridePayload,
  type OverwolfRawEvent,
  type WsClientMessage,
  type WsClientType,
  type WsServerMessage,
} from '@val-hud/shared';
import { RoomManager, type MatchStateStore } from './stateStore.js';

interface ClientMeta {
  id: string;
  roomId: string;
  clientType: WsClientType;
  playerId?: string;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MONOREPO_ROOT = process.env.VAL_HUD_ROOT
  ? path.resolve(process.env.VAL_HUD_ROOT)
  : path.resolve(__dirname, '..', '..');
const HUD_DIST_DIR = process.env.VAL_HUD_HUD_DIST
  ? path.resolve(process.env.VAL_HUD_HUD_DIST)
  : path.join(MONOREPO_ROOT, 'hud-overlay', 'dist');
const SIMULATOR_ENTRY = path.join(MONOREPO_ROOT, 'server', 'dist', 'simulator.js');
const VISION_ENTRY = process.env.VAL_HUD_VISION_ENTRY
  ? path.resolve(process.env.VAL_HUD_VISION_ENTRY)
  : path.join(MONOREPO_ROOT, 'vision-bridge', 'dist', 'index.js');

const PORT = Number(process.env.PORT ?? 8080);
const CALIBRATE_PORT = Number(process.env.CALIBRATE_PORT ?? 8090);
const DATA_DIR = process.env.VAL_HUD_DATA_DIR
  ? path.resolve(process.env.VAL_HUD_DATA_DIR)
  : path.join(MONOREPO_ROOT, 'server', 'data');
const startedAt = Date.now();
const roomManager = new RoomManager();
const persistTimers = new Map<string, NodeJS.Timeout>();

type StudioSourceType = 'idle' | 'simulator' | 'vision_obs' | 'vision_desktop';
let activeSource: StudioSourceType = 'idle';
let activeChild: ChildProcess | null = null;
let calibratorChild: ChildProcess | null = null;
let studioLogs: string[] = [];
let visionConfig = {
  mode: 'obs' as 'obs' | 'desktop',
  obsUrl: 'ws://127.0.0.1:4455',
  obsSource: 'VALORANT',
  fps: 6,
  roomId: 'default',
};

function pushStudioLog(source: string, raw: string): void {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines) {
    studioLogs.push(`[${source}] ${line}`);
  }
  if (studioLogs.length > 80) {
    studioLogs = studioLogs.slice(-80);
  }
}

function stopChild(child: ChildProcess | null): void {
  if (!child || child.killed) return;
  try {
    child.kill('SIGTERM');
  } catch {
    // Ignore kill race
  }
}

async function stopChildAndWait(child: ChildProcess | null): Promise<void> {
  if (!child) return;
  const exited = new Promise<void>((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve();
      return;
    }
    const timeout = setTimeout(resolve, 800);
    child.once('exit', () => {
      clearTimeout(timeout);
      resolve();
    });
  });
  stopChild(child);
  await exited;
}

function stopActiveSource(): void {
  stopChild(activeChild);
  activeChild = null;
  activeSource = 'idle';
}

async function stopActiveSourceAndWait(): Promise<void> {
  const child = activeChild;
  activeChild = null;
  activeSource = 'idle';
  await stopChildAndWait(child);
}

function stopCalibrator(): void {
  stopChild(calibratorChild);
  calibratorChild = null;
}

async function stopCalibratorAndWait(): Promise<void> {
  const child = calibratorChild;
  calibratorChild = null;
  await stopChildAndWait(child);
}

function attachProcessLogs(child: ChildProcess, label: string, onExit: () => void): void {
  child.stdout?.on('data', (chunk: Buffer) => pushStudioLog(label, chunk.toString('utf-8')));
  child.stderr?.on('data', (chunk: Buffer) => pushStudioLog(label, chunk.toString('utf-8')));
  child.on('exit', (code) => {
    pushStudioLog(label, `Exited (code=${code ?? 'null'})`);
    onExit();
  });
}

function getStudioStatus() {
  return {
    serverPort: PORT,
    hudBuilt: fs.existsSync(path.join(HUD_DIST_DIR, 'index.html')),
    activeSource,
    calibratorRunning: Boolean(calibratorChild && !calibratorChild.killed) || activeSource.startsWith('vision_'),
    calibratorUrl: `http://localhost:${CALIBRATE_PORT}/calibrate`,
    visionConfig,
    logs: studioLogs,
  };
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function tryServeHudStatic(pathname: string, res: ServerResponse): boolean {
  if (!fs.existsSync(HUD_DIST_DIR)) return false;

  const cleanRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const candidate = path.resolve(HUD_DIST_DIR, cleanRel);

  // Prevent directory traversal outside HUD_DIST_DIR
  if (!candidate.startsWith(HUD_DIST_DIR)) return false;

  let targetFile = candidate;
  if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
    // SPA routes (/, /admin, /ult-history, /summary) fall back to index.html
    if (path.extname(cleanRel)) return false;
    targetFile = path.join(HUD_DIST_DIR, 'index.html');
    if (!fs.existsSync(targetFile)) return false;
  }

  const ext = path.extname(targetFile).toLowerCase();
  const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(targetFile).pipe(res);
  return true;
}

function safeRoomFileName(roomId: string): string {
  const clean = roomId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(DATA_DIR, `state-${clean || 'default'}.json`);
}

function hydrateRoomFromDisk(roomId: string, store: MatchStateStore): void {
  const filePath = safeRoomFileName(roomId);
  if (!fs.existsSync(filePath)) return;
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as AdminOverridePayload;
    store.hydratePersistedConfig(parsed);
  } catch (err) {
    console.warn(`[val-hud-server] Failed to hydrate ${filePath}:`, err);
  }
}

function schedulePersistRoom(roomId: string): void {
  const existing = persistTimers.get(roomId);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    persistTimers.delete(roomId);
    const store = roomManager.getOrCreateRoom(roomId);
    const filePath = safeRoomFileName(roomId);
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(
      filePath,
      JSON.stringify(store.exportPersistedConfig(), null, 2),
      'utf-8'
    );
  }, 500);
  persistTimers.set(roomId, timer);
}

function getRoom(roomId = 'default'): MatchStateStore {
  const existed = roomManager.listRoomIds().includes(roomId.trim() || 'default');
  const store = roomManager.getOrCreateRoom(roomId);
  if (!existed) {
    hydrateRoomFromDisk(roomId, store);
  }
  return store;
}

getRoom('default');

const clientMetaMap = new Map<WebSocket, ClientMeta>();
let clientCounter = 0;

function sendWs(ws: WebSocket, message: WsServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function broadcastRoomSnapshot(roomId: string): void {
  const store = roomManager.getOrCreateRoom(roomId);
  const state = store.tick(Date.now());
  const payload = JSON.stringify({
    type: 'state_snapshot',
    state,
  } satisfies WsServerMessage);

  for (const [ws, meta] of clientMetaMap.entries()) {
    if (
      meta.roomId === roomId &&
      (meta.clientType === 'hud' || meta.clientType === 'admin') &&
      ws.readyState === WebSocket.OPEN
    ) {
      ws.send(payload);
    }
  }
}

function setCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  setCorsHeaders(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

function registerClient(
  ws: WebSocket,
  meta: ClientMeta,
  nextRoomId: string,
  nextType: WsClientType,
  nextPlayerId?: string
): void {
  // Detach from previous room tracking
  const prevStore = roomManager.getOrCreateRoom(meta.roomId);
  if (meta.clientType === 'observer') {
    prevStore.setObserverConnection(meta.id, false);
  } else if (meta.clientType === 'player') {
    prevStore.setCompanionConnection(meta.id, meta.playerId, false);
  } else if (meta.clientType === 'hud') {
    prevStore.setHudConnection(meta.id, false);
  }

  meta.roomId = nextRoomId.trim() || 'default';
  meta.clientType = nextType;
  meta.playerId = nextPlayerId;

  const nextStore = roomManager.getOrCreateRoom(meta.roomId);
  const now = Date.now();
  if (nextType === 'observer') {
    nextStore.setObserverConnection(meta.id, true, now);
  } else if (nextType === 'player') {
    nextStore.setCompanionConnection(meta.id, nextPlayerId, true, now);
  } else if (nextType === 'hud') {
    nextStore.setHudConnection(meta.id, true);
  }

  sendWs(ws, {
    type: 'registered',
    roomId: meta.roomId,
    clientType: meta.clientType,
    playerId: meta.playerId,
  });

  if (nextType === 'hud' || nextType === 'admin') {
    sendWs(ws, {
      type: 'state_snapshot',
      state: nextStore.tick(now),
    });
  }
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const reqUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const pathname = reqUrl.pathname;

  try {
    if (req.method === 'GET' && pathname === '/health') {
      sendJson(res, 200, {
        ok: true,
        rooms: roomManager.listRoomIds(),
        uptimeMs: Date.now() - startedAt,
      });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/state') {
      const roomId = reqUrl.searchParams.get('roomId') ?? 'default';
      const store = roomManager.getOrCreateRoom(roomId);
      sendJson(res, 200, store.tick(Date.now()));
      return;
    }

    if (
      (req.method === 'POST' || req.method === 'PATCH') &&
      (pathname === '/api/admin/override' || pathname === '/admin/override')
    ) {
      const payload = await readJsonBody<AdminOverridePayload>(req);
      const roomId =
        payload.roomId ?? reqUrl.searchParams.get('roomId') ?? 'default';
      const store = getRoom(roomId);
      const updated = store.applyAdminOverride(payload, Date.now());
      schedulePersistRoom(roomId);
      broadcastRoomSnapshot(roomId);
      sendJson(res, 200, updated);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/ingest') {
      const event = await readJsonBody<OverwolfRawEvent>(req);
      const roomId = event.roomId || 'default';
      const store = roomManager.getOrCreateRoom(roomId);
      store.ingestEvent(event);
      broadcastRoomSnapshot(roomId);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/studio/status') {
      sendJson(res, 200, getStudioStatus());
      return;
    }

    if (req.method === 'POST' && pathname === '/api/studio/simulator/start') {
      const body = await readJsonBody<{ roomId?: string; speed?: number }>(req);
      const targetRoom = body.roomId?.trim() || 'default';
      const speed = Math.max(0.5, Math.min(5, Number(body.speed) || 1.5));
      stopActiveSource();
      const child = spawn(
        process.execPath,
        [SIMULATOR_ENTRY, '--url', `ws://localhost:${PORT}`, '--room', targetRoom, '--speed', String(speed)],
        { cwd: MONOREPO_ROOT, stdio: ['ignore', 'pipe', 'pipe'] }
      );
      activeChild = child;
      activeSource = 'simulator';
      pushStudioLog('simulator', `Started simulator (room=${targetRoom}, speed=${speed}x)`);
      attachProcessLogs(child, 'simulator', () => {
        if (activeChild === child) {
          activeChild = null;
          activeSource = 'idle';
        }
      });
      sendJson(res, 200, getStudioStatus());
      return;
    }

    if (req.method === 'POST' && pathname === '/api/studio/simulator/stop') {
      stopActiveSource();
      pushStudioLog('simulator', 'Stopped simulator');
      sendJson(res, 200, getStudioStatus());
      return;
    }

    if (req.method === 'POST' && pathname === '/api/studio/vision/start') {
      const body = await readJsonBody<{
        mode?: 'obs' | 'desktop';
        obsUrl?: string;
        obsPassword?: string;
        obsSource?: string;
        roomId?: string;
        fps?: number;
      }>(req);
      await stopActiveSourceAndWait();
      await stopCalibratorAndWait();

      const mode = body.mode === 'desktop' ? 'desktop' : 'obs';
      const targetRoom = body.roomId?.trim() || 'default';
      const obsUrl = body.obsUrl?.trim() || 'ws://127.0.0.1:4455';
      const obsSource = body.obsSource?.trim() || 'VALORANT';
      const fps = Math.max(1, Math.min(15, Number(body.fps) || 6));

      visionConfig = { mode, obsUrl, obsSource, fps, roomId: targetRoom };

      const args = [
        VISION_ENTRY,
        '--ws',
        `ws://localhost:${PORT}`,
        '--room',
        targetRoom,
        '--fps',
        String(fps),
        '--calibrate-port',
        String(CALIBRATE_PORT),
      ];
      if (mode === 'desktop') {
        args.push('--capture', 'desktop');
      } else {
        args.push('--obs', obsUrl, '--source', obsSource);
        if (body.obsPassword?.trim()) {
          args.push('--password', body.obsPassword.trim());
        }
      }

      const child = spawn(process.execPath, args, {
        cwd: path.join(MONOREPO_ROOT, 'vision-bridge'),
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      activeChild = child;
      activeSource = mode === 'desktop' ? 'vision_desktop' : 'vision_obs';
      pushStudioLog('vision', `Started ${mode} capture (room=${targetRoom}, fps=${fps})`);
      attachProcessLogs(child, 'vision', () => {
        if (activeChild === child) {
          activeChild = null;
          activeSource = 'idle';
        }
      });
      sendJson(res, 200, getStudioStatus());
      return;
    }

    if (req.method === 'POST' && pathname === '/api/studio/vision/stop') {
      stopActiveSource();
      pushStudioLog('vision', 'Stopped Vision Bridge');
      sendJson(res, 200, getStudioStatus());
      return;
    }

    if (req.method === 'POST' && pathname === '/api/studio/calibrator/start') {
      if (activeSource.startsWith('vision_')) {
        await stopActiveSourceAndWait();
      }
      if (!calibratorChild) {
        const child = spawn(
          process.execPath,
          [VISION_ENTRY, '--calibrate-only', '--calibrate-port', String(CALIBRATE_PORT)],
          {
            cwd: path.join(MONOREPO_ROOT, 'vision-bridge'),
            stdio: ['ignore', 'pipe', 'pipe'],
          }
        );
        calibratorChild = child;
        pushStudioLog('calibrator', `Started ROI Calibrator on port ${CALIBRATE_PORT}`);
        attachProcessLogs(child, 'calibrator', () => {
          if (calibratorChild === child) calibratorChild = null;
        });
      }
      sendJson(res, 200, getStudioStatus());
      return;
    }

    if (req.method === 'POST' && pathname === '/api/studio/calibrator/stop') {
      stopCalibrator();
      sendJson(res, 200, getStudioStatus());
      return;
    }

    if (req.method === 'GET' && !pathname.startsWith('/api/')) {
      if (tryServeHudStatic(pathname, res)) {
        return;
      }
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    sendJson(res, 400, { error: message });
  }
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws, req) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const initialRoom = url.searchParams.get('roomId') ?? 'default';
  const rawType = (url.searchParams.get('clientType') ?? 'hud') as WsClientType;
  const initialType: WsClientType =
    rawType === 'observer' || rawType === 'player' || rawType === 'admin' || rawType === 'hud'
      ? rawType
      : 'hud';
  const initialPlayerId = url.searchParams.get('playerId') ?? undefined;

  const meta: ClientMeta = {
    id: `ws-${++clientCounter}`,
    roomId: initialRoom,
    clientType: initialType,
    playerId: initialPlayerId,
  };
  clientMetaMap.set(ws, meta);
  registerClient(ws, meta, initialRoom, initialType, initialPlayerId);

  ws.on('message', (rawData) => {
    try {
      const parsed = JSON.parse(rawData.toString('utf-8')) as WsClientMessage;
      if (!parsed || typeof parsed !== 'object' || !('type' in parsed)) {
        sendWs(ws, { type: 'error', message: 'Invalid WebSocket message format' });
        return;
      }

      if (parsed.type === 'register') {
        registerClient(ws, meta, parsed.roomId, parsed.clientType, parsed.playerId);
        return;
      }

      if (parsed.type === 'ping') {
        sendWs(ws, { type: 'pong', timestamp: parsed.timestamp });
        return;
      }

      if (parsed.type === 'gep_event') {
        const event = parsed.event;
        const targetRoom = event.roomId || meta.roomId;
        const store = roomManager.getOrCreateRoom(targetRoom);
        store.ingestEvent(event);
        sendWs(ws, { type: 'ack', receivedAt: Date.now() });
        return;
      }

      if (parsed.type === 'gep_batch') {
        for (const event of parsed.events) {
          const targetRoom = event.roomId || meta.roomId;
          const store = roomManager.getOrCreateRoom(targetRoom);
          store.ingestEvent(event);
        }
        sendWs(ws, { type: 'ack', receivedAt: Date.now() });
        return;
      }

      if (parsed.type === 'admin_override') {
        const targetRoom = parsed.payload.roomId ?? meta.roomId;
        const store = getRoom(targetRoom);
        store.applyAdminOverride(parsed.payload, Date.now());
        schedulePersistRoom(targetRoom);
        broadcastRoomSnapshot(targetRoom);
        sendWs(ws, { type: 'ack', receivedAt: Date.now() });
        return;
      }
    } catch (err) {
      sendWs(ws, {
        type: 'error',
        message: err instanceof Error ? err.message : 'Malformed message',
      });
    }
  });

  ws.on('close', () => {
    const existing = clientMetaMap.get(ws);
    if (!existing) return;
    const store = roomManager.getOrCreateRoom(existing.roomId);
    if (existing.clientType === 'observer') {
      store.setObserverConnection(existing.id, false);
    } else if (existing.clientType === 'player') {
      store.setCompanionConnection(existing.id, existing.playerId, false);
    } else if (existing.clientType === 'hud') {
      store.setHudConnection(existing.id, false);
    }
    clientMetaMap.delete(ws);
  });
});

const broadcastTimer = setInterval(() => {
  for (const [roomId] of roomManager.entries()) {
    broadcastRoomSnapshot(roomId);
  }
}, BROADCAST_INTERVAL_MS);

server.listen(PORT, () => {
  console.log(`[val-hud-server] HTTP + WebSocket listening on http://localhost:${PORT}`);
  console.log(`[val-hud-server] Broadcasting HUD snapshots every ${BROADCAST_INTERVAL_MS}ms`);
});

function shutdown(): void {
  clearInterval(broadcastTimer);
  stopActiveSource();
  stopCalibrator();
  wss.close();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
