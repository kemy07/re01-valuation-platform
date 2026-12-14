import type { WsEventMessage } from '../types/index.ts';

const TOKEN_KEY = 're01_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `خطأ في الاتصال (${res.status})`);
  }
  return data as T;
}

export function connectLiveWebSocket(
  onMessage: (msg: WsEventMessage) => void,
  onStatusChange: (connected: boolean) => void
): () => void {
  let ws: WebSocket | null = null;
  let closedManually = false;
  let retryTimer: number | null = null;

  const connect = () => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    ws = new WebSocket(url);

    ws.onopen = () => onStatusChange(true);
    ws.onclose = () => {
      onStatusChange(false);
      if (!closedManually) {
        retryTimer = window.setTimeout(connect, 3000);
      }
    };
    ws.onerror = () => onStatusChange(false);
    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data) as WsEventMessage;
        onMessage(parsed);
      } catch {
        // ignore malformed frames
      }
    };
  };

  connect();

  return () => {
    closedManually = true;
    if (retryTimer) window.clearTimeout(retryTimer);
    ws?.close();
  };
}
