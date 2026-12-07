import { validateBridgeUrl, type BridgeConfig } from './akiaClient';

export type LiveConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'fallback';

export interface LiveSampleEvent {
  type: 'sample';
  channelId: string;
  device?: string;
  channel?: string;
  lineId?: string;
  value: number;
  timestamp: number;
  usl?: number;
  lsl?: number;
}

export interface LiveDowntimeEvent {
  type: 'downtime';
  lineId: string;
  down: boolean;
  reasonId?: string;
  downtimeMin?: number;
}

export type LiveTelemetryEvent = LiveSampleEvent | LiveDowntimeEvent;

/**
 * Derives a safe ws:// or wss:// endpoint from the configured HTTP/HTTPS FastAPI bridge URL.
 */
export function deriveWebSocketUrl(baseUrl: string, wsPath = '/ws/live'): string {
  const normalizedBase = validateBridgeUrl(baseUrl);
  const parsed = new URL(normalizedBase);
  const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
  const cleanPath = wsPath.trim()
    ? wsPath.trim().startsWith('/')
      ? wsPath.trim()
      : `/${wsPath.trim()}`
    : '/ws/live';
  const basePath = parsed.pathname.replace(/\/+$/, '');
  return `${wsProto}//${parsed.host}${basePath}${cleanPath}`;
}

/**
 * Validates and normalizes an incoming WebSocket message from AKIA server/app.py.
 * Returns null if the message is a heartbeat, unknown type, or fails validation.
 */
export function parseLiveTelemetryEvent(raw: unknown): LiveTelemetryEvent | null {
  let payload: any = raw;
  if (typeof raw === 'string') {
    try {
      payload = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!payload || typeof payload !== 'object') return null;

  const eventType = String(payload.type ?? payload.event ?? '').toLowerCase();

  if (eventType === 'sample' || eventType === 'measurement' || eventType === 'spc_point') {
    const val = Number(payload.value ?? payload.v);
    if (!Number.isFinite(val)) return null;

    const device = typeof payload.device === 'string' ? payload.device.trim() : undefined;
    const channel = typeof payload.channel === 'string' ? payload.channel.trim() : undefined;
    const rawId =
      typeof payload.channel_id === 'string'
        ? payload.channel_id
        : typeof payload.channelId === 'string'
          ? payload.channelId
          : device && channel
            ? `${device}:${channel}`
            : '';

    if (!rawId) return null;

    const tsRaw = Number(payload.timestamp ?? payload.t);
    const timestamp = Number.isFinite(tsRaw) && tsRaw > 0 ? tsRaw : Math.floor(Date.now() / 1000);
    const usl = payload.usl !== undefined && Number.isFinite(Number(payload.usl)) ? Number(payload.usl) : undefined;
    const lsl = payload.lsl !== undefined && Number.isFinite(Number(payload.lsl)) ? Number(payload.lsl) : undefined;

    return {
      type: 'sample',
      channelId: rawId,
      device,
      channel,
      lineId: typeof payload.line_id === 'string' ? payload.line_id : typeof payload.lineId === 'string' ? payload.lineId : undefined,
      value: val,
      timestamp,
      usl,
      lsl,
    };
  }

  if (eventType === 'downtime' || eventType === 'line_status') {
    const lineId =
      typeof payload.line_id === 'string'
        ? payload.line_id
        : typeof payload.lineId === 'string'
          ? payload.lineId
          : '';
    if (!lineId) return null;
    const down = Boolean(payload.down ?? payload.stopped);
    const reasonId =
      typeof payload.reason_id === 'string'
        ? payload.reason_id
        : typeof payload.reasonId === 'string'
          ? payload.reasonId
          : undefined;
    const downtimeMin =
      payload.downtime_min !== undefined && Number.isFinite(Number(payload.downtime_min))
        ? Math.max(0, Number(payload.downtime_min))
        : undefined;
    return {
      type: 'downtime',
      lineId,
      down,
      reasonId,
      downtimeMin,
    };
  }

  return null;
}

export interface LiveStreamClientCallbacks {
  onStatus: (status: LiveConnectionStatus, detail?: string) => void;
  onEvent: (event: LiveTelemetryEvent) => void;
}

/**
 * Lightweight WebSocket client with bounded exponential backoff reconnection
 * and optional session-scoped LAN token handshake.
 */
export class LiveTelemetryClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private closedByUser = false;
  private attempts = 0;
  private readonly maxReconnectAttempts = 3;

  constructor(
    private readonly config: BridgeConfig,
    private readonly callbacks: LiveStreamClientCallbacks,
  ) {}

  connect(): void {
    this.closedByUser = false;
    this.attempts = 0;
    this.openSocket();
  }

  disconnect(): void {
    this.closedByUser = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close(1000, 'Client disconnect');
      } catch {
        // ignore close errors
      }
      this.ws = null;
    }
    this.callbacks.onStatus('idle');
  }

  private openSocket(): void {
    if (this.closedByUser) return;
    let url: string;
    try {
      url = deriveWebSocketUrl(this.config.baseUrl, this.config.wsPath);
    } catch (err: any) {
      this.callbacks.onStatus('fallback', err?.message ?? 'Invalid WebSocket URL');
      return;
    }

    this.callbacks.onStatus(this.attempts === 0 ? 'connecting' : 'reconnecting', url);

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      const connectTimeout = setTimeout(() => {
        if (ws.readyState === WebSocket.CONNECTING) {
          try {
            ws.close();
          } catch {
            // ignore
          }
        }
      }, Math.min(this.config.timeoutMs, 5000));

      ws.onopen = () => {
        clearTimeout(connectTimeout);
        this.attempts = 0;
        // Send optional LAN access token via initial auth frame rather than URL query params
        if (this.config.accessToken?.trim()) {
          try {
            ws.send(
              JSON.stringify({
                type: 'auth',
                schema_version: '1.0',
                token: this.config.accessToken.trim(),
              }),
            );
          } catch {
            // ignore send failure
          }
        }
        this.callbacks.onStatus('connected', url);
      };

      ws.onmessage = (msg) => {
        const parsed = parseLiveTelemetryEvent(msg.data);
        if (parsed) {
          this.callbacks.onEvent(parsed);
        }
      };

      ws.onerror = () => {
        clearTimeout(connectTimeout);
      };

      ws.onclose = () => {
        clearTimeout(connectTimeout);
        this.ws = null;
        if (this.closedByUser) return;

        this.attempts += 1;
        if (this.attempts <= this.maxReconnectAttempts) {
          const delayMs = Math.min(10000, 1500 * Math.pow(2, this.attempts - 1));
          this.callbacks.onStatus(
            'reconnecting',
            `${url} (${this.attempts}/${this.maxReconnectAttempts})`,
          );
          this.reconnectTimer = setTimeout(() => this.openSocket(), delayMs);
        } else {
          this.callbacks.onStatus('fallback', url);
        }
      };
    } catch (err: any) {
      this.callbacks.onStatus('fallback', err?.message ?? 'WebSocket unavailable');
    }
  }
}
