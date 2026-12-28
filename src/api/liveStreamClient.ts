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

function parseSampleObject(payload: Record<string, unknown>): LiveSampleEvent | null {
  const rawVal = payload.value ?? payload.v;
  if (rawVal === null || rawVal === undefined || rawVal === '') return null;
  const val = Number(rawVal);
  if (!Number.isFinite(val)) return null;

  const rawDevice = payload.device ?? payload.dev;
  const rawChannel = payload.channel ?? payload.ch;
  const device = typeof rawDevice === 'string' && rawDevice.trim() ? rawDevice.trim() : undefined;
  const channel =
    typeof rawChannel === 'string' && rawChannel.trim() ? rawChannel.trim() : undefined;

  const rawId =
    typeof payload.channel_id === 'string' && payload.channel_id.trim()
      ? payload.channel_id.trim()
      : typeof payload.channelId === 'string' && payload.channelId.trim()
        ? payload.channelId.trim()
        : device && channel
          ? `${device}:${channel}`
          : '';

  if (!rawId) return null;

  const tsRaw = Number(payload.timestamp ?? payload.t);
  const timestamp = Number.isFinite(tsRaw) && tsRaw > 0 ? tsRaw : Math.floor(Date.now() / 1000);
  const usl =
    payload.usl !== undefined && payload.usl !== null && Number.isFinite(Number(payload.usl))
      ? Number(payload.usl)
      : undefined;
  const lsl =
    payload.lsl !== undefined && payload.lsl !== null && Number.isFinite(Number(payload.lsl))
      ? Number(payload.lsl)
      : undefined;

  const lineId =
    typeof payload.line_id === 'string' && payload.line_id.trim()
      ? payload.line_id.trim()
      : typeof payload.lineId === 'string' && payload.lineId.trim()
        ? payload.lineId.trim()
        : undefined;

  return {
    type: 'sample',
    channelId: rawId,
    device,
    channel,
    lineId,
    value: val,
    timestamp,
    usl,
    lsl,
  };
}

function decodePayload(raw: unknown): Record<string, unknown> | null {
  let payload: unknown = raw;
  if (typeof raw === 'string') {
    try {
      payload = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  return payload as Record<string, unknown>;
}

/**
 * Validates and normalizes a single incoming WebSocket message.
 * Accepts both generic bridge fields (device/channel/value/timestamp) and
 * AKIA-local compact aliases (dev/ch/v/t).
 * Returns null if the message is a heartbeat, batch frame, unknown type, or fails validation.
 */
export function parseLiveTelemetryEvent(raw: unknown): LiveTelemetryEvent | null {
  const payload = decodePayload(raw);
  if (!payload) return null;

  const eventType = String(payload.type ?? payload.event ?? '').toLowerCase();

  if (eventType === 'sample' || eventType === 'measurement' || eventType === 'spc_point') {
    return parseSampleObject(payload);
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

/**
 * Parses either an AKIA-local `/ws/stream` batch frame
 * (`{ type: 'batch', samples: [{ dev, ch, t, v }] }`) or a single telemetry event.
 */
export function parseLiveTelemetryEvents(raw: unknown): LiveTelemetryEvent[] {
  const payload = decodePayload(raw);
  if (!payload) return [];

  const eventType = String(payload.type ?? payload.event ?? '').toLowerCase();
  if (eventType === 'batch' && Array.isArray(payload.samples)) {
    const out: LiveTelemetryEvent[] = [];
    for (const item of payload.samples) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const sample = parseSampleObject(item as Record<string, unknown>);
      if (sample) out.push(sample);
    }
    return out;
  }

  const single = parseLiveTelemetryEvent(payload);
  return single ? [single] : [];
}

export interface LiveStreamClientCallbacks {
  onStatus: (status: LiveConnectionStatus, detail?: string) => void;
  onEvent: (event: LiveTelemetryEvent) => void;
}

/**
 * Lightweight WebSocket client with bounded exponential backoff reconnection,
 * AKIA-local batch frame support, explicit 1008/1013 close handling, and
 * optional session-scoped LAN token handshake.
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
        const events = parseLiveTelemetryEvents(msg.data);
        for (const ev of events) {
          this.callbacks.onEvent(ev);
        }
      };

      ws.onerror = () => {
        clearTimeout(connectTimeout);
      };

      ws.onclose = (ev) => {
        clearTimeout(connectTimeout);
        this.ws = null;
        if (this.closedByUser) return;

        if (ev?.code === 1008) {
          this.attempts = this.maxReconnectAttempts;
          this.callbacks.onStatus('fallback', `WS 1008: Auth or Origin rejected (${url})`);
          return;
        }
        if (ev?.code === 1013) {
          this.attempts = this.maxReconnectAttempts;
          this.callbacks.onStatus('fallback', `WS 1013: Server client limit reached (${url})`);
          return;
        }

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
