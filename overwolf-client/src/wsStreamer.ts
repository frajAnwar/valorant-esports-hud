import { EventEmitter } from 'node:events';
import { WebSocket } from 'ws';
import type {
  ClientRole,
  OverwolfRawEvent,
  WsClientMessage,
  WsServerMessage,
} from '@val-hud/shared';

export interface StreamerConfig {
  wsUrl: string;
  roomId: string;
  role: ClientRole;
  playerId: string;
}

export type StreamerStatus = 'disconnected' | 'connecting' | 'connected';

export class WsStreamer extends EventEmitter {
  private ws: WebSocket | null = null;
  private status: StreamerStatus = 'disconnected';
  private config: StreamerConfig;
  private shouldReconnect = false;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private pendingQueue: OverwolfRawEvent[] = [];

  constructor(initialConfig: StreamerConfig) {
    super();
    this.config = { ...initialConfig };
  }

  getStatus(): StreamerStatus {
    return this.status;
  }

  getConfig(): StreamerConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<StreamerConfig>): void {
    const prev = { ...this.config };
    this.config = { ...this.config, ...partial };
    const identityChanged =
      prev.wsUrl !== this.config.wsUrl ||
      prev.roomId !== this.config.roomId ||
      prev.role !== this.config.role ||
      prev.playerId !== this.config.playerId;

    if (identityChanged && this.shouldReconnect) {
      if (prev.wsUrl !== this.config.wsUrl) {
        this.disconnect();
        this.connect();
      } else if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.sendRegister();
      }
    }
  }

  connect(): void {
    this.shouldReconnect = true;
    this.clearReconnectTimer();
    this.openSocket();
  }

  disconnect(): void {
    this.shouldReconnect = false;
    this.clearReconnectTimer();
    if (this.ws) {
      this.ws.removeAllListeners();
      this.ws.close();
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  sendEvent(event: OverwolfRawEvent): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const msg: WsClientMessage = { type: 'gep_event', event };
      this.ws.send(JSON.stringify(msg));
    } else {
      this.pendingQueue.push(event);
      if (this.pendingQueue.length > 100) {
        this.pendingQueue.shift();
      }
    }
  }

  private openSocket(): void {
    if (this.ws) {
      this.ws.removeAllListeners();
      this.ws.close();
      this.ws = null;
    }

    this.setStatus('connecting');
    const url = new URL(this.config.wsUrl);
    url.searchParams.set('roomId', this.config.roomId || 'default');
    url.searchParams.set('clientType', this.config.role);
    if (this.config.role === 'player' && this.config.playerId.trim()) {
      url.searchParams.set('playerId', this.config.playerId.trim());
    }

    const ws = new WebSocket(url.toString());
    this.ws = ws;

    ws.on('open', () => {
      this.reconnectAttempts = 0;
      this.setStatus('connected');
      this.sendRegister();
      this.flushQueue();
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf-8')) as WsServerMessage;
        if (msg.type === 'error') {
          this.emit('log', `Server error: ${msg.message}`);
        }
      } catch {
        // Ignore non-JSON frames
      }
    });

    ws.on('error', (err) => {
      this.emit('log', `WebSocket error: ${err.message}`);
    });

    ws.on('close', () => {
      this.ws = null;
      this.setStatus('disconnected');
      if (this.shouldReconnect) {
        const delay = Math.min(5000, 500 * Math.pow(1.6, this.reconnectAttempts));
        this.reconnectAttempts += 1;
        this.reconnectTimer = setTimeout(() => this.openSocket(), delay);
      }
    });
  }

  private sendRegister(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const msg: WsClientMessage = {
      type: 'register',
      roomId: this.config.roomId || 'default',
      clientType: this.config.role,
      playerId:
        this.config.role === 'player' ? this.config.playerId.trim() : undefined,
    };
    this.ws.send(JSON.stringify(msg));
  }

  private flushQueue(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    if (this.pendingQueue.length === 0) return;
    const batch = this.pendingQueue.splice(0, this.pendingQueue.length);
    const msg: WsClientMessage = { type: 'gep_batch', events: batch };
    this.ws.send(JSON.stringify(msg));
  }

  private setStatus(next: StreamerStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.emit('status', next);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
