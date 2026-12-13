import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { AGENT_META } from '@val-hud/shared';
import {
  saveCalibration,
  type VisionCalibration,
} from './calibration.js';
import type { FrameAnalysisResult } from './analyzer.js';

export interface CalibratorHooks {
  getCalibration: () => VisionCalibration;
  setCalibration: (next: VisionCalibration) => void;
  getLatestFramePng: () => Buffer | null;
  getLatestAnalysis: () => FrameAnalysisResult | null;
  analyzeUploadedPng: (png: Buffer) => FrameAnalysisResult;
}

const AGENT_OPTIONS_JSON = JSON.stringify(Object.keys(AGENT_META));

const CALIBRATOR_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>VALORANT Vision Bridge — Interactive ROI Calibrator</title>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%23090d14'/%3E%3Cpath d='M6 8l10 16h-5L6 15V8zm20 0v7l-5 9h-5L26 8z' fill='%23ff4655'/%3E%3C/svg%3E" />
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'Segoe UI', system-ui, sans-serif; background: #090d14; color: #e2e8f0; }
    header { display: flex; justify-content: space-between; align-items: center; padding: 12px 20px; background: #0f1624; border-bottom: 1px solid #1e293b; gap: 12px; flex-wrap: wrap; }
    h1 { margin: 0; font-size: 16px; letter-spacing: 0.08em; text-transform: uppercase; color: #fff; }
    .toolbar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    button, label.btn, select, input { border-radius: 5px; border: 1px solid #334155; background: #0b1220; color: #f8fafc; font-size: 12px; }
    button, label.btn { padding: 7px 12px; background: #1e293b; font-weight: 700; cursor: pointer; text-transform: uppercase; }
    button.primary { background: #ff4655; border-color: #ff4655; }
    select, input[type="number"], input[type="text"] { padding: 5px 8px; }
    main { display: grid; grid-template-columns: 1fr 440px; gap: 14px; padding: 14px; }
    .canvas-col { display: flex; flex-direction: column; gap: 10px; }
    .drag-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; background: #0f1624; border: 1px solid #1e293b; border-radius: 8px; padding: 10px 12px; font-size: 12px; }
    .canvas-wrap { background: #05080d; border: 1px solid #1e293b; border-radius: 8px; padding: 8px; overflow: auto; }
    canvas { width: 100%; height: auto; display: block; border-radius: 4px; cursor: crosshair; }
    .panel { display: flex; flex-direction: column; gap: 12px; background: #0f1624; border: 1px solid #1e293b; border-radius: 8px; padding: 14px; max-height: calc(100vh - 82px); overflow-y: auto; }
    .section { border-top: 1px solid #1e293b; padding-top: 10px; }
    .panel h2 { margin: 0 0 8px 0; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #94a3b8; }
    .grid-4 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .field-lbl { display: flex; flex-direction: column; gap: 3px; font-size: 10px; color: #94a3b8; text-transform: uppercase; min-width: 0; }
    .field-lbl input { width: 100%; min-width: 0; }
    .roster-table { width: 100%; border-collapse: collapse; font-size: 11px; }
    .roster-table th { text-align: left; color: #94a3b8; font-weight: 600; padding: 4px; border-bottom: 1px solid #1e293b; }
    .roster-table td { padding: 3px 4px; }
    .roster-table input, .roster-table select { width: 100%; padding: 4px 6px; font-size: 11px; }
    .diag-badge { display: inline-block; padding: 3px 8px; border-radius: 4px; font-weight: 700; font-size: 11px; text-transform: uppercase; }
    .diag-ok { background: #14532d; color: #86efac; }
    .diag-warn { background: #7f1d1d; color: #fca5a5; }
    .diag-list { margin-top: 8px; display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px; font-size: 11px; font-family: Consolas, monospace; }
    .diag-row { background: #06090f; border: 1px solid #1e293b; border-radius: 4px; padding: 4px 6px; }
    textarea { width: 100%; height: 220px; background: #06090f; color: #cbd5e1; border: 1px solid #334155; border-radius: 6px; font-family: Consolas, monospace; font-size: 11px; padding: 8px; }
    .status { font-size: 12px; color: #38bdf8; font-weight: 600; }
    @media (max-width: 1100px) { main { grid-template-columns: 1fr; } .panel { max-height: none; } }
  </style>
</head>
<body>
  <header>
    <h1>Vision Bridge // Interactive ROI Calibrator</h1>
    <div class="toolbar">
      <label class="btn" for="upload-png">Upload Screenshot PNG</label>
      <input id="upload-png" type="file" accept="image/png" hidden />
      <button id="btn-refresh" type="button">Load Live Frame</button>
      <button id="btn-test" type="button">Test Extraction</button>
      <button id="btn-save" type="button" class="primary">Save calibration.json</button>
    </div>
  </header>
  <main>
    <div class="canvas-col">
      <div class="drag-bar">
        <strong>Drag ROI Target:</strong>
        <select id="roi-target">
          <option value="scorebarAnchor">Top Scorebar Anchor</option>
          <option value="spikeBox">Top Spike Icon Box</option>
          <option value="player">Player Slot Box</option>
        </select>
        <select id="roi-slot">
          <option value="0">P0 (Team A #1)</option>
          <option value="1">P1 (Team A #2)</option>
          <option value="2">P2 (Team A #3)</option>
          <option value="3">P3 (Team A #4)</option>
          <option value="4">P4 (Team A #5)</option>
          <option value="5">P5 (Team B #1)</option>
          <option value="6">P6 (Team B #2)</option>
          <option value="7">P7 (Team B #3)</option>
          <option value="8">P8 (Team B #4)</option>
          <option value="9">P9 (Team B #5)</option>
        </select>
        <select id="roi-field">
          <option value="hpBar">HP Bar</option>
          <option value="shieldBar">Shield Bar</option>
          <option value="observedBorder">Observed Border</option>
          <option value="ultReady">Ult Ready</option>
          <option value="abilities.c">Ability C</option>
          <option value="abilities.q">Ability Q</option>
          <option value="abilities.e">Ability E</option>
        </select>
        <span style="color:#94a3b8;">Click and drag on the canvas to reposition the highlighted yellow box.</span>
      </div>
      <div class="canvas-wrap">
        <canvas id="roi-canvas" width="1920" height="1080"></canvas>
      </div>
    </div>
    <div class="panel">
      <div id="status" class="status">Ready. Upload a VALORANT Observer PNG or load a live frame.</div>

      <div class="section">
        <h2>Live Telemetry Diagnostics</h2>
        <div id="diag-summary">No frame analyzed yet.</div>
        <div id="diag-players" class="diag-list"></div>
      </div>

      <div class="section">
        <h2>Bulk Sidebar Alignment</h2>
        <div class="grid-4" style="margin-bottom:8px;">
          <label class="field-lbl">Team A HP X<input id="bulk-ax" type="number" /></label>
          <label class="field-lbl">Team B HP X<input id="bulk-bx" type="number" /></label>
          <label class="field-lbl">Start Y<input id="bulk-starty" type="number" /></label>
          <label class="field-lbl">Row Step<input id="bulk-step" type="number" /></label>
        </div>
        <button id="btn-apply-bulk" type="button" style="width:100%;">Apply Sidebar Layout</button>
      </div>

      <div class="section">
        <h2>10-Player Roster</h2>
        <table class="roster-table">
          <thead><tr><th>Slot</th><th>Name</th><th>Agent</th></tr></thead>
          <tbody id="roster-body"></tbody>
        </table>
      </div>

      <details class="section">
        <summary style="cursor:pointer;font-size:12px;font-weight:700;color:#94a3b8;text-transform:uppercase;">Raw Calibration JSON</summary>
        <textarea id="cal-json" style="margin-top:8px;"></textarea>
      </details>
    </div>
  </main>
  <script>
    const AGENT_OPTIONS = ${AGENT_OPTIONS_JSON};
    const canvas = document.getElementById('roi-canvas');
    const ctx = canvas.getContext('2d');
    const calTextarea = document.getElementById('cal-json');
    const statusEl = document.getElementById('status');
    const targetSel = document.getElementById('roi-target');
    const slotSel = document.getElementById('roi-slot');
    const fieldSel = document.getElementById('roi-field');
    const rosterBody = document.getElementById('roster-body');
    const diagSummary = document.getElementById('diag-summary');
    const diagPlayers = document.getElementById('diag-players');

    let currentCal = null;
    let bgImage = null;
    let uploadedBase64 = null;
    let dragStart = null;
    let dragRect = null;

    function getSelectedRect(cal) {
      if (!cal) return null;
      const target = targetSel.value;
      if (target === 'scorebarAnchor') return cal.scorebarAnchor;
      if (target === 'spikeBox') return cal.spikeBox;
      const slot = Number(slotSel.value);
      const p = (cal.players || []).find((x) => x.slot === slot);
      if (!p) return null;
      const field = fieldSel.value;
      if (field.startsWith('abilities.')) {
        return p.abilities[field.split('.')[1]];
      }
      return p[field];
    }

    function setSelectedRect(cal, nextRect) {
      const target = targetSel.value;
      if (target === 'scorebarAnchor') { cal.scorebarAnchor = nextRect; return; }
      if (target === 'spikeBox') { cal.spikeBox = nextRect; return; }
      const slot = Number(slotSel.value);
      const p = (cal.players || []).find((x) => x.slot === slot);
      if (!p) return;
      const field = fieldSel.value;
      if (field.startsWith('abilities.')) {
        p.abilities[field.split('.')[1]] = nextRect;
      } else {
        p[field] = nextRect;
      }
    }

    function syncTargetVisibility() {
      const isPlayer = targetSel.value === 'player';
      slotSel.style.display = isPlayer ? 'inline-block' : 'none';
      fieldSel.style.display = isPlayer ? 'inline-block' : 'none';
      renderOverlay();
    }

    function drawBox(rect, color, label, lineWidth = 2) {
      if (!rect) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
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
      if (!currentCal) return;
      drawBox(currentCal.scorebarAnchor, '#38bdf8', 'ANCHOR');
      drawBox(currentCal.spikeBox, '#ff4655', 'SPIKE');
      for (const p of currentCal.players || []) {
        drawBox(p.hpBar, '#22c55e', 'P' + p.slot + ' HP');
        drawBox(p.shieldBar, '#38bdf8');
        drawBox(p.observedBorder, '#a855f7');
        drawBox(p.ultReady, '#f97316');
        drawBox(p.abilities.c, '#ffffff');
        drawBox(p.abilities.q, '#ffffff');
        drawBox(p.abilities.e, '#ffffff');
      }
      const active = dragRect || getSelectedRect(currentCal);
      if (active) {
        drawBox(active, '#facc15', 'ACTIVE ROI', 3);
      }
    }

    function syncInputsFromCal() {
      if (!currentCal) return;
      calTextarea.value = JSON.stringify(currentCal, null, 2);

      const p0 = currentCal.players.find((p) => p.slot === 0);
      const p1 = currentCal.players.find((p) => p.slot === 1);
      const p5 = currentCal.players.find((p) => p.slot === 5);
      if (p0) {
        document.getElementById('bulk-ax').value = p0.hpBar.x;
        document.getElementById('bulk-starty').value = p0.hpBar.y - 26;
      }
      if (p5) {
        document.getElementById('bulk-bx').value = p5.hpBar.x;
      }
      if (p0 && p1) {
        document.getElementById('bulk-step').value = p1.hpBar.y - p0.hpBar.y;
      }

      rosterBody.innerHTML = '';
      for (const p of currentCal.players) {
        const tr = document.createElement('tr');
        const tdSlot = document.createElement('td');
        tdSlot.textContent = (p.team === 'teamA' ? 'A' : 'B') + (p.slot % 5 + 1);
        const tdName = document.createElement('td');
        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.value = p.name;
        nameInput.addEventListener('input', () => {
          p.name = nameInput.value;
          calTextarea.value = JSON.stringify(currentCal, null, 2);
        });
        tdName.appendChild(nameInput);

        const tdAgent = document.createElement('td');
        const agentSel = document.createElement('select');
        const opts = AGENT_OPTIONS.includes(p.agent) ? AGENT_OPTIONS : [p.agent, ...AGENT_OPTIONS];
        for (const a of opts) {
          const opt = document.createElement('option');
          opt.value = a;
          opt.textContent = a;
          if (a === p.agent) opt.selected = true;
          agentSel.appendChild(opt);
        }
        agentSel.addEventListener('change', () => {
          p.agent = agentSel.value;
          calTextarea.value = JSON.stringify(currentCal, null, 2);
        });
        tdAgent.appendChild(agentSel);

        tr.appendChild(tdSlot);
        tr.appendChild(tdName);
        tr.appendChild(tdAgent);
        rosterBody.appendChild(tr);
      }
      renderOverlay();
    }

    function renderDiagnostics(analysis) {
      if (!analysis) return;
      if (!analysis.valid) {
        diagSummary.innerHTML = '<span class="diag-badge diag-warn">INVALID: ' + analysis.reason + '</span>';
        diagPlayers.innerHTML = '';
        return;
      }
      const obs = analysis.observedSlot !== null ? 'P' + analysis.observedSlot : 'None';
      diagSummary.innerHTML =
        '<span class="diag-badge diag-ok">VALID</span> ' +
        '<span style="margin-left:8px;">Spike: <strong>' + (analysis.spikePlanted ? 'PLANTED' : 'NO') + '</strong></span>' +
        '<span style="margin-left:8px;">Observed: <strong>' + obs + '</strong></span>';

      diagPlayers.innerHTML = '';
      for (const p of analysis.players || []) {
        const div = document.createElement('div');
        div.className = 'diag-row';
        const abilities = (p.abilities.C ? 'C' : '-') + (p.abilities.Q ? 'Q' : '-') + (p.abilities.E ? 'E' : '-') + (p.ultReady ? 'X' : '-');
        div.textContent = 'P' + p.slot + ' ' + p.name + ': ' + (p.alive ? p.hp + 'HP' : 'DEAD') + ' S:' + p.shield + ' [' + abilities + ']';
        diagPlayers.appendChild(div);
      }
    }

    async function loadLiveFrame() {
      const aRes = await fetch('/api/analysis');
      if (aRes.ok) {
        const analysis = await aRes.json();
        renderDiagnostics(analysis);
        if (analysis.reason !== 'no_frame') {
          const res = await fetch('/api/frame.png');
          if (res.ok) {
            const blob = await res.blob();
            const img = new Image();
            img.onload = () => { bgImage = img; renderOverlay(); };
            img.src = URL.createObjectURL(blob);
          }
        }
      }
    }

    async function loadInit() {
      const res = await fetch('/api/calibration');
      currentCal = await res.json();
      syncInputsFromCal();
      syncTargetVisibility();
      await loadLiveFrame();
    }

    function canvasPoint(evt) {
      const rect = canvas.getBoundingClientRect();
      const x = Math.max(0, Math.min(1920, Math.round(((evt.clientX - rect.left) / rect.width) * 1920)));
      const y = Math.max(0, Math.min(1080, Math.round(((evt.clientY - rect.top) / rect.height) * 1080)));
      return { x, y };
    }

    canvas.addEventListener('mousedown', (e) => {
      dragStart = canvasPoint(e);
      dragRect = { x: dragStart.x, y: dragStart.y, w: 4, h: 4 };
      renderOverlay();
    });

    canvas.addEventListener('mousemove', (e) => {
      if (!dragStart) return;
      const pt = canvasPoint(e);
      dragRect = {
        x: Math.min(dragStart.x, pt.x),
        y: Math.min(dragStart.y, pt.y),
        w: Math.max(4, Math.abs(pt.x - dragStart.x)),
        h: Math.max(4, Math.abs(pt.y - dragStart.y)),
      };
      renderOverlay();
    });

    window.addEventListener('mouseup', () => {
      if (!dragStart || !dragRect || !currentCal) return;
      setSelectedRect(currentCal, dragRect);
      calTextarea.value = JSON.stringify(currentCal, null, 2);
      statusEl.textContent = 'Updated ROI box (' + dragRect.x + ', ' + dragRect.y + ', ' + dragRect.w + 'x' + dragRect.h + ').';
      dragStart = null;
      dragRect = null;
      renderOverlay();
    });

    document.getElementById('btn-apply-bulk').addEventListener('click', () => {
      if (!currentCal) return;
      const ax = Number(document.getElementById('bulk-ax').value);
      const bx = Number(document.getElementById('bulk-bx').value);
      const startY = Number(document.getElementById('bulk-starty').value);
      const step = Number(document.getElementById('bulk-step').value);
      const p0 = currentCal.players.find((p) => p.slot === 0);
      const p5 = currentCal.players.find((p) => p.slot === 5);
      if (!p0 || !p5) return;

      const baseStartY = p0.hpBar.y - 26;
      const dxA = ax - p0.hpBar.x;
      const dxB = bx - p5.hpBar.x;

      for (const p of currentCal.players) {
        const idx = p.slot % 5;
        const targetTop = startY + idx * step;
        const curTop = p.hpBar.y - 26;
        const dy = targetTop - curTop;
        const dx = p.team === 'teamA' ? dxA : dxB;
        const shift = (r) => { r.x += dx; r.y += dy; };
        shift(p.hpBar);
        shift(p.shieldBar);
        shift(p.observedBorder);
        shift(p.ultReady);
        shift(p.abilities.c);
        shift(p.abilities.q);
        shift(p.abilities.e);
      }
      calTextarea.value = JSON.stringify(currentCal, null, 2);
      renderOverlay();
      statusEl.textContent = 'Applied bulk sidebar alignment (Start Y=' + startY + ', Step=' + step + ').';
    });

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

    targetSel.addEventListener('change', syncTargetVisibility);
    slotSel.addEventListener('change', renderOverlay);
    fieldSel.addEventListener('change', renderOverlay);
    calTextarea.addEventListener('input', () => {
      try {
        currentCal = JSON.parse(calTextarea.value);
        syncInputsFromCal();
      } catch {}
    });
    document.getElementById('btn-refresh').addEventListener('click', loadLiveFrame);

    document.getElementById('btn-save').addEventListener('click', async () => {
      try {
        const res = await fetch('/api/calibration', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(currentCal),
        });
        if (!res.ok) throw new Error('Save failed');
        statusEl.textContent = 'Saved calibration.json successfully.';
      } catch (err) {
        statusEl.textContent = 'Error: ' + err.message;
      }
    });

    document.getElementById('btn-test').addEventListener('click', async () => {
      try {
        await fetch('/api/calibration', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(currentCal),
        });
        if (uploadedBase64) {
          const res = await fetch('/api/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ imageBase64: uploadedBase64 }),
          });
          renderDiagnostics(await res.json());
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

  let retriesRemaining = 6;
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE' && retriesRemaining > 0) {
      retriesRemaining -= 1;
      setTimeout(() => {
        server.listen(port);
      }, 250);
      return;
    }
    console.warn(`[vision-bridge] Calibrator server error on port ${port}:`, err.message);
  });

  server.listen(port, () => {
    console.log(`[vision-bridge] ROI Calibrator ready at http://localhost:${port}/calibrate`);
  });

  return server;
}
