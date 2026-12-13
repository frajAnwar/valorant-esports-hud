interface ClientSnapshot {
  config: {
    wsUrl: string;
    roomId: string;
    role: 'observer' | 'player';
    playerId: string;
  };
  wsStatus: 'disconnected' | 'connecting' | 'connected';
  gep: {
    packageReady: boolean;
    packageVersion: string | null;
    valorantDetected: boolean;
    featuresRegistered: boolean;
    elevatedWarning: boolean;
    lastError: string | null;
  };
}

interface ValHudBridge {
  getState: () => Promise<ClientSnapshot>;
  updateConfig: (config: Partial<ClientSnapshot['config']>) => Promise<ClientSnapshot>;
  connect: (config: ClientSnapshot['config']) => Promise<ClientSnapshot>;
  disconnect: () => Promise<ClientSnapshot>;
  sendTestEvent: () => Promise<{ ok: boolean }>;
  onStateChange: (cb: (state: ClientSnapshot) => void) => () => void;
  onLog: (cb: (line: string) => void) => () => void;
}

const bridge = (window as unknown as { valHudClient: ValHudBridge }).valHudClient;

const btnObserver = document.getElementById('btn-mode-observer') as HTMLButtonElement;
const btnPlayer = document.getElementById('btn-mode-player') as HTMLButtonElement;
const companionNotice = document.getElementById('companion-notice') as HTMLDivElement;
const playerIdField = document.getElementById('player-id-field') as HTMLDivElement;

const inputWsUrl = document.getElementById('input-ws-url') as HTMLInputElement;
const inputRoomId = document.getElementById('input-room-id') as HTMLInputElement;
const inputPlayerId = document.getElementById('input-player-id') as HTMLInputElement;

const btnConnect = document.getElementById('btn-connect') as HTMLButtonElement;
const btnDisconnect = document.getElementById('btn-disconnect') as HTMLButtonElement;
const btnTestEvent = document.getElementById('btn-test-event') as HTMLButtonElement;

const pillGep = document.getElementById('pill-gep') as HTMLSpanElement;
const pillGame = document.getElementById('pill-game') as HTMLSpanElement;
const pillWs = document.getElementById('pill-ws') as HTMLSpanElement;
const featuresBadge = document.getElementById('features-badge') as HTMLSpanElement;
const logOutput = document.getElementById('log-output') as HTMLPreElement;

let currentRole: 'observer' | 'player' = 'observer';
const logs: string[] = [];

function appendLog(line: string): void {
  logs.push(line);
  if (logs.length > 150) logs.shift();
  logOutput.textContent = logs.join('\n');
  logOutput.scrollTop = logOutput.scrollHeight;
}

function setModeUI(role: 'observer' | 'player'): void {
  currentRole = role;
  btnObserver.classList.toggle('active', role === 'observer');
  btnPlayer.classList.toggle('active', role === 'player');
  companionNotice.classList.toggle('hidden', role !== 'player');
  playerIdField.classList.toggle('hidden', role !== 'player');
}

function renderSnapshot(snap: ClientSnapshot): void {
  setModeUI(snap.config.role);
  if (document.activeElement !== inputWsUrl) inputWsUrl.value = snap.config.wsUrl;
  if (document.activeElement !== inputRoomId) inputRoomId.value = snap.config.roomId;
  if (document.activeElement !== inputPlayerId) inputPlayerId.value = snap.config.playerId;

  pillGep.textContent = snap.gep.packageReady
    ? `GEP: Ready${snap.gep.packageVersion ? ` v${snap.gep.packageVersion}` : ''}`
    : 'GEP: Waiting';
  pillGep.className = `pill ${snap.gep.packageReady ? 'pill-ok' : 'pill-warn'}`;

  pillGame.textContent = snap.gep.valorantDetected
    ? 'VALORANT: Detected'
    : 'VALORANT: Offline';
  pillGame.className = `pill ${snap.gep.valorantDetected ? 'pill-ok' : 'pill-muted'}`;

  pillWs.textContent = `WS: ${snap.wsStatus}`;
  pillWs.className = `pill ${
    snap.wsStatus === 'connected'
      ? 'pill-ok'
      : snap.wsStatus === 'connecting'
        ? 'pill-warn'
        : 'pill-muted'
  }`;

  featuresBadge.textContent = snap.gep.featuresRegistered
    ? 'Features: Subscribed (match_info, me, kill_feed, scoreboard, roster)'
    : snap.gep.lastError
      ? `Warning: ${snap.gep.lastError}`
      : 'Features: Pending VALORANT Launch';

  btnConnect.disabled = snap.wsStatus === 'connected';
  btnDisconnect.disabled = snap.wsStatus === 'disconnected';
}

function readConfig(): ClientSnapshot['config'] {
  return {
    wsUrl: inputWsUrl.value.trim() || 'ws://localhost:8080',
    roomId: inputRoomId.value.trim() || 'default',
    role: currentRole,
    playerId: inputPlayerId.value.trim(),
  };
}

btnObserver.addEventListener('click', () => {
  setModeUI('observer');
  void bridge.updateConfig({ role: 'observer' });
});

btnPlayer.addEventListener('click', () => {
  setModeUI('player');
  void bridge.updateConfig({ role: 'player' });
});

btnConnect.addEventListener('click', () => {
  const cfg = readConfig();
  if (cfg.role === 'player' && !cfg.playerId) {
    appendLog('[UI] Please enter your Player Riot ID before connecting in Player Companion Mode.');
    return;
  }
  void bridge.connect(cfg);
});

btnDisconnect.addEventListener('click', () => {
  void bridge.disconnect();
});

btnTestEvent.addEventListener('click', () => {
  void bridge.updateConfig(readConfig()).then(() => bridge.sendTestEvent());
});

bridge.onStateChange(renderSnapshot);
bridge.onLog(appendLog);

void bridge.getState().then((snap) => {
  renderSnapshot(snap);
  appendLog('[UI] Client ready. Select Observer or Player Companion Mode and connect.');
});

export {};
