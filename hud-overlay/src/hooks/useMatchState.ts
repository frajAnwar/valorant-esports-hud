import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AdminOverridePayload,
  MatchState,
  WsClientType,
  WsServerMessage,
} from '@val-hud/shared';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

interface UseMatchStateOptions {
  roomId: string;
  clientType: Extract<WsClientType, 'hud' | 'admin'>;
  wsBaseUrl?: string;
}

function getDefaultWsUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const override = params.get('ws');
  if (override) return override;
  // When running under Vite dev server (5173), point to backend 8080; otherwise use same host
  if (window.location.port === '5173') {
    return `ws://${window.location.hostname}:8080`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}`;
}

function getHttpBaseFromWs(wsUrl: string): string {
  return wsUrl.replace(/^ws(s?):\/\//, 'http$1://').replace(/\/$/, '');
}

export function useMatchState({
  roomId,
  clientType,
  wsBaseUrl,
}: UseMatchStateOptions) {
  const [matchState, setMatchState] = useState<MatchState | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [lastError, setLastError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const retryRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const resolvedWsBase = wsBaseUrl ?? getDefaultWsUrl();
  const resolvedHttpBase = getHttpBaseFromWs(resolvedWsBase);

  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      setStatus('connecting');

      const url = `${resolvedWsBase}/?roomId=${encodeURIComponent(roomId)}&clientType=${clientType}`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) return;
        retryRef.current = 0;
        setStatus('connected');
        setLastError(null);
      };

      ws.onmessage = (evt) => {
        if (unmounted) return;
        try {
          const msg = JSON.parse(String(evt.data)) as WsServerMessage;
          if (msg.type === 'state_snapshot') {
            setMatchState(msg.state);
          } else if (msg.type === 'error') {
            setLastError(msg.message);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        if (unmounted) return;
        setLastError('WebSocket connection error');
      };

      ws.onclose = () => {
        if (unmounted) return;
        setStatus('disconnected');
        const delay = Math.min(5000, 400 * Math.pow(1.6, retryRef.current));
        retryRef.current += 1;
        timerRef.current = window.setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [roomId, clientType, resolvedWsBase]);

  const sendAdminOverride = useCallback(
    async (payload: AdminOverridePayload): Promise<MatchState | null> => {
      const fullPayload: AdminOverridePayload = { ...payload, roomId };
      const res = await fetch(`${resolvedHttpBase}/api/admin/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fullPayload),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error ?? `Override failed (${res.status})`);
      }
      const updated = (await res.json()) as MatchState;
      setMatchState(updated);
      return updated;
    },
    [resolvedHttpBase, roomId]
  );

  return {
    matchState,
    status,
    lastError,
    wsBaseUrl: resolvedWsBase,
    httpBaseUrl: resolvedHttpBase,
    sendAdminOverride,
  };
}
