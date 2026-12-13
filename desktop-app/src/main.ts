import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, dialog, shell } from 'electron';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 8080);
const STUDIO_URL = `http://localhost:${PORT}/admin`;
const HEALTH_URL = `http://localhost:${PORT}/health`;

let mainWindow: BrowserWindow | null = null;
let embeddedServer: ChildProcess | null = null;

function resolveStudioRoot(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'studio');
  }
  return path.resolve(__dirname, '..', '..');
}

async function isServerHealthy(): Promise<boolean> {
  try {
    const res = await fetch(HEALTH_URL);
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureBackendServer(): Promise<void> {
  if (await isServerHealthy()) {
    console.log(`[desktop-app] Reusing running server on port ${PORT}`);
    return;
  }

  const rootDir = resolveStudioRoot();
  const serverEntry = path.join(rootDir, 'server', 'dist', 'index.js');
  if (!fs.existsSync(serverEntry)) {
    throw new Error(`Missing compiled server at ${serverEntry}. Run "pnpm run build" first.`);
  }

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PORT: String(PORT),
    VAL_HUD_ROOT: rootDir,
    VAL_HUD_HUD_DIST: path.join(rootDir, 'hud-overlay', 'dist'),
    VAL_HUD_VISION_ENTRY: path.join(rootDir, 'vision-bridge', 'dist', 'index.js'),
    VAL_HUD_DATA_DIR: path.join(app.getPath('userData'), 'data'),
    ELECTRON_RUN_AS_NODE: '1',
  };

  embeddedServer = spawn(process.execPath, [serverEntry], {
    cwd: rootDir,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  embeddedServer.stdout?.on('data', (d: Buffer) =>
    console.log(`[server] ${d.toString('utf-8').trimEnd()}`)
  );
  embeddedServer.stderr?.on('data', (d: Buffer) =>
    console.error(`[server] ${d.toString('utf-8').trimEnd()}`)
  );

  for (let i = 0; i < 40; i += 1) {
    if (await isServerHealthy()) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for embedded server on ${HEALTH_URL}`);
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    autoHideMenuBar: true,
    backgroundColor: '#080b11',
    title: 'VALORANT Broadcast Studio',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  void mainWindow.loadURL(STUDIO_URL);
  mainWindow.focus();

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function stopEmbeddedServer(): void {
  if (embeddedServer && !embeddedServer.killed) {
    try {
      embeddedServer.kill('SIGTERM');
    } catch {
      // Ignore cleanup race
    }
    embeddedServer = null;
  }
}

app.whenReady()
  .then(async () => {
    await ensureBackendServer();
    createWindow();
  })
  .catch((err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[desktop-app] Startup failed:', msg);
    dialog.showErrorBox('VALORANT Broadcast Studio - Startup Error', msg);
    stopEmbeddedServer();
    app.quit();
  });

app.on('before-quit', stopEmbeddedServer);

app.on('window-all-closed', () => {
  stopEmbeddedServer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
