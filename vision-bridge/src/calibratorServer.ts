import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import {
  saveCalibration,
  type VisionCalibration,
} from './calibration.js';
import type { FrameAnalysisResult, VisionAnalyzer } from './analyzer.js';

export interface CalibratorHooks {
  getCalibration: () => VisionCalibration;
  setCalibration: (next: VisionCalibration) => void;
  getLatestFramePng: () => Buffer | null;
  getLatestAnalysis: () => FrameAnalysisResult | null;
  analyzeUploadedPng: (png: Buffer) => FrameAnalysisResult;
}

const CALIBRATOR_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>VALORANT Vision Bridge — ROI Calibrator</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'Segoe UI', system-ui, sans-serif; background: #090d14; color: #e2e8f0; }
    header { display: flex; justify-content: space-between; align-items: center; padding: 14px 22px; background: #0f1624; border-bottom: 1px solid #1e293b; }
    h1 { margin: 0; font-size: 17px; letter-spacing: 0.08em; text-transform: uppercase; color: #fff; }
    .toolbar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    button, label.btn { padding: 8px 14px; border-radius: 5px; border: 1px solid #334155; background: #1e293b; color: #f8fafc; font-size: 12px; font-weight: 700; cursor: pointer; text-transform: uppercase; }
    button.primary { background: #ff4655; border-color: #ff4655; }
    main { display: grid; grid-template-columns: 1fr 380px; gap: 16px; padding: 16px; }
    .canvas-wrap { background: #05080d; border: 1px solid #1e293b; border-radius: 8px; padding: 10px; overflow: auto; }
    canvas { width: 100%; height: auto; display: block; border-radius: 4px; }
    .panel { display: flex; flex-direction: column; gap: 12px; background: #0f1624; border: 1px solid #1e293b; border-radius: 8px; padding: 14px; }
    .panel h2 { margin: 0; font-size: 13px; text-transform: uppercase; letter-spacing: 0.08em; color: #94a3b8; }
    textarea { width: 100%; height: 280px; background: #06090f; color: #cbd5e1; border: 1px solid #334155; border-radius: 6px; font-family: Consolas, monospace; font-size: 11px; padding: 8px; }
    pre { margin: 0; padding: 10px; background: #06090f; border: 1px solid #1e293b; border-radius: 6px; font-size: 11px; max-height: 240px; overflow: auto; }
    .status { font-size: 12px; color: #38bdf8; }
    @media (max-width: 1024px) { main { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <header>
    <h1>Vision Bridge // 1920x1080 ROI Calibrator</h1>
    <div class="toolbar">
      <label class="btn" for="upload-png">Upload Screenshot PNG</label>
      <input id="upload-png" type="file" accept="image/png" hidden />
      <button id="btn-refresh" type="button">Load Live Frame</button>
      <button id="btn-test" type="button">Test Extraction</button>
      <button id="btn-save" type="button" class="primary">Save calibration.json</button>
    </div>
  </header>
  <main>
    <div class="canvas-wrap">
      <canvas id="roi-canvas" width="1920" height="1080"></canvas>
    </div>
    <div class="panel">
      <div id="status" class="status">Ready. Upload a 1920x1080 VALORANT Observer PNG or load live frame.</div>
      <h2>Calibration JSON</h2>
      <textarea id="cal-json"></textarea>
      <h2>Extracted Telemetry Preview</h2>
      <pre id="analysis-out">No frame analyzed yet.</pre>
    </div>
  </main>
  <script>
    const canvas = document.getElementById('roi-canvas');
    const ctx = canvas.getContext('2d');
    const calTextarea = document.getElementById('cal-json');
    const analysisOut = document.getElementById('analysis-out');
    const statusEl = document.getElementById('status');
    let bgImage = null;
    let uploadedBase64 = null;

    function drawBox(rect, color, label) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
      if (label) {
        ctx.fillStyle = color;
        ctx.font = 'bold 12px monospace';
        ctx.fillText(label, rect.x, Math.max(12, rect.y - 4));
      }
    }

    function renderOverlay() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (bgImage) {
        ctx.drawImage(bgImage, 0, 0, 1920, 1080);
      } else {
        ctx.fillStyle = '#0b101b';
        ctx.fillRect(0, 0, 1920, 1080);
      }
      try {
        const cal = JSON.parse(calTextarea.value);
        drawBox(cal.scorebarAnchor, '#38bdf8', 'ANCHOR');
        drawBox(cal.spikeBox, '#ff4655', 'SPIKE');
        for (const p of cal.players || []) {
          drawBox(p.hpBar, '#22c55e', 'P' + p.slot + ' HP');
          drawBox(p.shieldBar, '#38bdf8');
          drawBox(p.observedBorder, '#facc15');
          drawBox(p.abilities.c, '#ffffff');
          drawBox(p.abilities.q, '#ffffff');
          drawBox(p.abilities.e, '#ffffff');
        }
      } catch {}
    }

    async function loadInit() {
      const res = await fetch('/api/calibration');
      const cal = await res.json();
      calTextarea.value = JSON.stringify(cal, null, 2);
      renderOverlay();
      await loadLiveFrame();
    }

    async function loadLiveFrame() {
      const res = await fetch('/api/frame.png');
      if (res.ok) {
        const blob = await res.blob();
        const img = new Image();
        img.onload = () => { bgImage = img; renderOverlay(); };
        img.src = URL.createObjectURL(blob);
      }
      const aRes = await fetch('/api/analysis');
      if (aRes.ok) {
        analysisOut.textContent = JSON.stringify(await aRes.json(), null, 2);
      }
    }

    document.getElementById('upload-png').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        uploadedBase64 = String(reader.result);
        const img = new Image();
        img.onload = () => { bgImage = img; renderOverlay(); statusEl.textContent = 'Loaded uploaded PNG.'; };
        img.src = uploadedBase64;
      };
      reader.readAsDataURL(file);
    });

    calTextarea.addEventListener('input', renderOverlay);
    document.getElementById('btn-refresh').addEventListener('click', loadLiveFrame);

    document.getElementById('btn-save').addEventListener('click', async () => {
      try {
        const cal = JSON.parse(calTextarea.value);
        const res = await fetch('/api/calibration', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cal),
        });
        if (!res.ok) throw new Error('Save failed');
        statusEl.textContent = 'Saved calibration.json successfully.';
      } catch (err) {
        statusEl.textContent = 'Error: ' + err.message;
      }
    });

    document.getElementById('btn-test').addEventListener('click', async () => {
      try {
        const cal = JSON.parse(calTextarea.value);
        await fetch('/api/calibration', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cal),
        });
        if (uploadedBase64) {
          const res = await fetch('/api/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ imageBase64: uploadedBase64 }),
          });
          analysisOut.textContent = JSON.stringify(await res.json(), null, 2);
        } else {
          await loadLiveFrame();
        }
        statusEl.textContent = 'Analyzed frame using current ROIs.';
      } catch (err) {
        statusEl.textContent = 'Error: ' + err.message;
      }
    });

    loadInit();
  </script>
</body>
</html>`;

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of req) {
    chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  }
  return Buffer.concat(chunks).toString('utf-8');
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

export function startCalibratorServer(
  port: number,
  hooks: CalibratorHooks
): http.Server {
  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const pathname = reqUrl.pathname;

    try {
      if (req.method === 'GET' && (pathname === '/' || pathname === '/calibrate')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(CALIBRATOR_HTML);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/calibration') {
        sendJson(res, 200, hooks.getCalibration());
        return;
      }

      if (req.method === 'POST' && pathname === '/api/calibration') {
        const raw = await readBody(req);
        const parsed = JSON.parse(raw) as VisionCalibration;
        hooks.setCalibration(parsed);
        saveCalibration(parsed);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/frame.png') {
        const buf = hooks.getLatestFramePng();
        if (!buf) {
          res.writeHead(404);
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'image/png' });
        res.end(buf);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/analysis') {
        sendJson(res, 200, hooks.getLatestAnalysis() ?? { valid: false, reason: 'no_frame' });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/analyze') {
        const raw = await readBody(req);
        const body = JSON.parse(raw) as { imageBase64?: string };
        if (!body.imageBase64) {
          sendJson(res, 400, { error: 'Missing imageBase64' });
          return;
        }
        const b64 = body.imageBase64.replace(/^data:image\/png;base64,/, '');
        const result = hooks.analyzeUploadedPng(Buffer.from(b64, 'base64'));
        sendJson(res, 200, result);
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      sendJson(res, 400, {
        error: err instanceof Error ? err.message : 'Bad request',
      });
    }
  });

  server.listen(port, () => {
    console.log(`[vision-bridge] ROI Calibrator UI -> http://localhost:${port}/calibrate`);
  });

  return server;
}
