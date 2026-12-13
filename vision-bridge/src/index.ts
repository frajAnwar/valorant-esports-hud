import { WebSocket } from 'ws';
import type { WsClientMessage } from '@val-hud/shared';
import {
  FrameConsensus,
  VisionAnalyzer,
  type FrameAnalysisResult,
} from './analyzer.js';
import { loadCalibration } from './calibration.js';
import { startCalibratorServer } from './calibratorServer.js';
import {
  ObsScreenshotCapture,
  StaticImageCapture,
  WindowsDesktopCapture,
  type FrameProvider,
} from './capture.js';

interface CliOptions {
  wsUrl: string;
  roomId: string;
  captureMode: 'obs' | 'desktop' | 'image';
  obsUrl: string;
  obsPassword?: string;
  obsSource: string;
  imagePath?: string;
  fps: number;
  calibratePort: number;
  calibrateOnly: boolean;
}

function parseCli(): CliOptions {
  const args = process.argv.slice(2);
  const opts: CliOptions = {
    wsUrl: process.env.WS_URL ?? 'ws://localhost:8080',
    roomId: process.env.ROOM_ID ?? 'default',
    captureMode: 'obs',
    obsUrl: process.env.OBS_WS_URL ?? 'ws://127.0.0.1:4455',
    obsPassword: process.env.OBS_WS_PASSWORD,
    obsSource: process.env.OBS_SOURCE ?? 'VALORANT',
    fps: Number(process.env.VISION_FPS ?? 6),
    calibratePort: Number(process.env.CALIBRATE_PORT ?? 8090),
    calibrateOnly: false,
  };

  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--ws' && args[i + 1]) opts.wsUrl = args[++i];
    else if (a === '--room' && args[i + 1]) opts.roomId = args[++i];
    else if (a === '--obs' && args[i + 1]) {
      opts.captureMode = 'obs';
      opts.obsUrl = args[++i];
    } else if (a === '--source' && args[i + 1]) opts.obsSource = args[++i];
    else if (a === '--password' && args[i + 1]) opts.obsPassword = args[++i];
    else if (a === '--capture' && args[i + 1]) {
      const m = args[++i];
      if (m === 'desktop' || m === 'obs') opts.captureMode = m;
    } else if (a === '--image' && args[i + 1]) {
      opts.captureMode = 'image';
      opts.imagePath = args[++i];
    } else if (a === '--fps' && args[i + 1]) {
      opts.fps = Math.max(1, Math.min(15, Number(args[++i]) || 6));
    } else if (a === '--calibrate-port' && args[i + 1]) {
      opts.calibratePort = Number(args[++i]) || 8090;
    } else if (a === '--calibrate-only') {
      opts.calibrateOnly = true;
    }
  }
  return opts;
}

async function main(): Promise<void> {
  const opts = parseCli();
  let calibration = loadCalibration();
  const analyzer = new VisionAnalyzer(calibration);
  const consensus = new FrameConsensus(3);

  let latestFramePng: Buffer | null = null;
  let latestAnalysis: FrameAnalysisResult | null = null;

  const calServer = startCalibratorServer(opts.calibratePort, {
    getCalibration: () => calibration,
    setCalibration: (next) => {
      calibration = next;
      analyzer.updateCalibration(next);
      consensus.resetRoster();
    },
    getLatestFramePng: () => latestFramePng,
    getLatestAnalysis: () => latestAnalysis,
    analyzeUploadedPng: (png) => {
      latestFramePng = png;
      latestAnalysis = analyzer.analyzePngBuffer(png);
      return latestAnalysis;
    },
  });

  if (opts.calibrateOnly) {
    console.log('[vision-bridge] Running in --calibrate-only mode. Press Ctrl+C to exit.');
    return;
  }

  const provider: FrameProvider =
    opts.captureMode === 'image' && opts.imagePath
      ? new StaticImageCapture(opts.imagePath)
      : opts.captureMode === 'desktop'
        ? new WindowsDesktopCapture()
        : new ObsScreenshotCapture(opts.obsUrl, opts.obsPassword, opts.obsSource);

  await provider.connect();

  const wsUrl = `${opts.wsUrl}/?roomId=${encodeURIComponent(opts.roomId)}&clientType=observer`;
  let ws: WebSocket | null = null;
  let reconnectTimer: NodeJS.Timeout | null = null;
  let shuttingDown = false;

  const connectWs = () => {
    if (shuttingDown) return;
    const socket = new WebSocket(wsUrl);
    ws = socket;

    socket.on('open', () => {
      console.log(`[vision-bridge] Connected to HUD server (${wsUrl})`);
      consensus.resetRoster();
    });

    socket.on('error', (err) => {
      console.warn('[vision-bridge] HUD WebSocket error:', err.message);
    });

    socket.on('close', () => {
      if (ws === socket) ws = null;
      if (!shuttingDown && !reconnectTimer) {
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          connectWs();
        }, 2_000);
      }
    });
  };

  connectWs();

  const intervalMs = Math.round(1000 / opts.fps);
  let busy = false;
  let lastLoggedError = '';
  let lastLoggedErrorAt = 0;

  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      const png = await provider.capturePng();
      latestFramePng = png;
      const analysis = analyzer.analyzePngBuffer(png);
      latestAnalysis = analysis;

      const { events, skippedReason } = consensus.pushFrame(analysis, opts.roomId);
      if (skippedReason) {
        return;
      }
      if (events.length > 0 && ws && ws.readyState === WebSocket.OPEN) {
        const msg: WsClientMessage = { type: 'gep_batch', events };
        ws.send(JSON.stringify(msg));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const now = Date.now();
      if (msg !== lastLoggedError || now - lastLoggedErrorAt >= 5_000) {
        lastLoggedError = msg;
        lastLoggedErrorAt = now;
        console.warn('[vision-bridge] Frame error:', msg);
      }
    } finally {
      busy = false;
    }
  }, intervalMs);

  const shutdown = async () => {
    shuttingDown = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    clearInterval(timer);
    ws?.close();
    await provider.close();
    calServer.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  console.error('[vision-bridge] Fatal error:', err);
  process.exit(1);
});
