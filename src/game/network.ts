import {
  DEFAULT_NET_SIM,
  InputPacket,
  LobbyMember,
  MatchSummary,
  NetSimConfig,
  RoomConfig,
  SimEvent,
} from '../shared/types';
import {
  decodeGimmickStates,
  decodeInkDeltas,
  decodePong,
  decodeWorldSnapshot,
  DecodedGimmickState,
  DecodedWorldSnapshot,
  encodeInputPacket,
  encodePing,
  MSG_GIMMICK_SYNC,
  MSG_INK_DELTA,
  MSG_PONG,
  MSG_SNAPSHOT,
} from '../shared/protocol';
import { DirtyCellRecord } from '../shared/physics';

export type ConnectionState = 'OFFLINE' | 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED';

export interface NetworkCallbacks {
  onStatus: (s: ConnectionState) => void;
  onWelcome: (id: string, token: string, reconnected: boolean) => void;
  onLobby: (code: string, hostId: string, phase: string, config: RoomConfig, members: LobbyMember[]) => void;
  onMatchStart: (config: RoomConfig, members: LobbyMember[], countdown: number) => void;
  onSnapshot: (snap: DecodedWorldSnapshot) => void;
  onInkDeltas: (deltas: DirtyCellRecord[]) => void;
  onGimmickSync?: (states: DecodedGimmickState[]) => void;
  onEvents: (events: SimEvent[]) => void;
  onMatchEnd: (summary: MatchSummary) => void;
  onError: (msg: string) => void;
}

export class GameNetworkClient {
  private ws: WebSocket | null = null;
  private cb: NetworkCallbacks;
  private token = '';
  private name = 'PLAYER';
  private shouldReconnect = false;
  private reconnectStartedAt = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;

  status: ConnectionState = 'OFFLINE';
  localId = '';
  roomCode = '';
  hostId = '';

  // Telemetry & Quality metrics
  rtt = 0;
  ping = 0;
  jitter = 0;
  private prevRtt = 0;
  bytesRecvThisSec = 0;
  bytesSentThisSec = 0;
  bandwidthKbps = 0;
  packetLossPct = 0;
  lastSnapRecvAt = 0;
  serverDelayMs = 0;
  private statTimer = 0;
  private simPacketsTotal = 0;
  private simPacketsDropped = 0;

  // Impairment test harness
  netSim: NetSimConfig = { ...DEFAULT_NET_SIM };

  constructor(callbacks: NetworkCallbacks) {
    this.cb = callbacks;
    try {
      this.token = sessionStorage.getItem('paint_physics_token') || '';
    } catch {
      this.token = '';
    }
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  connect(playerName: string): void {
    this.name = playerName.trim() || 'PLAYER';
    this.shouldReconnect = true;
    this.openSocket(false);
  }

  disconnect(): void {
    this.shouldReconnect = false;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.roomCode = '';
    this.setStatus('OFFLINE');
  }

  forceTempDisconnect(): void {
    if (!this.ws) return;
    this.shouldReconnect = true;
    this.ws.close();
  }

  private setStatus(s: ConnectionState): void {
    this.status = s;
    this.cb.onStatus(s);
  }

  private openSocket(isReconnect: boolean): void {
    this.setStatus(isReconnect ? 'RECONNECTING' : 'CONNECTING');
    const ws = new WebSocket(this.getWsUrl());
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectStartedAt = 0;
      this.setStatus('CONNECTED');
      this.sendJson({ type: 'HELLO', token: this.token, name: this.name });
      if (this.pingTimer) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN && !this.netSim.frozen) {
          const buf = encodePing(performance.now());
          this.ws.send(buf);
          this.bytesSentThisSec += buf.byteLength;
        }
      }, 1000);
    };

    ws.onmessage = (ev) => {
      if (this.netSim.frozen) return;
      if (ev.data instanceof ArrayBuffer) {
        this.bytesRecvThisSec += ev.data.byteLength;
        this.dispatchBinaryWithSim(ev.data);
      } else {
        this.bytesRecvThisSec += String(ev.data).length;
        try {
          const msg = JSON.parse(ev.data);
          this.handleJson(msg);
        } catch {
          // ignore malformed
        }
      }
    };

    ws.onclose = () => {
      if (this.pingTimer) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (!this.shouldReconnect) {
        this.setStatus('OFFLINE');
        return;
      }
      if (!this.reconnectStartedAt) this.reconnectStartedAt = Date.now();
      // Auto-reconnect within 30 second grace window
      if (Date.now() - this.reconnectStartedAt < 30_000) {
        this.setStatus('RECONNECTING');
        this.reconnectTimer = window.setTimeout(() => this.openSocket(true), 1200);
      } else {
        this.setStatus('DISCONNECTED');
      }
    };

    ws.onerror = () => {
      // handled in onclose
    };
  }

  private dispatchBinaryWithSim(buf: ArrayBuffer): void {
    const type = new DataView(buf).getUint8(0);
    if (this.netSim.enabled && (type === MSG_SNAPSHOT || type === MSG_INK_DELTA)) {
      this.simPacketsTotal++;
      if (this.netSim.packetDropPct > 0 && Math.random() * 100 < this.netSim.packetDropPct) {
        this.simPacketsDropped++;
        return;
      }
      const delay = Math.max(0, this.netSim.latencyMs * 0.5 + (Math.random() - 0.5) * this.netSim.jitterMs);
      if (delay > 1) {
        window.setTimeout(() => this.handleBinary(buf), delay);
        return;
      }
    }
    this.handleBinary(buf);
  }

  private handleBinary(buf: ArrayBuffer): void {
    const dv = new DataView(buf);
    const type = dv.getUint8(0);
    if (type === MSG_PONG) {
      const pong = decodePong(buf);
      if (pong) {
        const measured = Math.max(0, performance.now() - pong.clientTime + (this.netSim.enabled ? this.netSim.latencyMs : 0));
        this.rtt = Math.round(measured);
        this.ping = Math.round(measured * 0.5);
        this.jitter = Math.round(Math.abs(measured - this.prevRtt) * 0.5 + this.jitter * 0.5);
        this.prevRtt = measured;
        this.sendJson({ type: 'REPORT_PING', ping: this.ping });
      }
      return;
    }
    if (type === MSG_SNAPSHOT) {
      const snap = decodeWorldSnapshot(buf);
      if (snap) {
        const now = performance.now();
        if (this.lastSnapRecvAt > 0) {
          this.serverDelayMs = Math.round(Math.max(0, now - this.lastSnapRecvAt - 40));
        }
        this.lastSnapRecvAt = now;
        this.cb.onSnapshot(snap);
      }
      return;
    }
    if (type === MSG_INK_DELTA) {
      const deltas = decodeInkDeltas(buf);
      if (deltas.length > 0) {
        this.cb.onInkDeltas(deltas);
      }
      return;
    }
    if (type === MSG_GIMMICK_SYNC) {
      const states = decodeGimmickStates(buf);
      if (states.length > 0 && this.cb.onGimmickSync) {
        this.cb.onGimmickSync(states);
      }
    }
  }

  private handleJson(msg: Record<string, unknown>): void {
    switch (msg.type) {
      case 'WELCOME':
        this.localId = String(msg.id);
        this.token = String(msg.token);
        try {
          sessionStorage.setItem('paint_physics_token', this.token);
        } catch {
          // ignore
        }
        this.cb.onWelcome(this.localId, this.token, Boolean(msg.reconnected));
        break;
      case 'LOBBY_STATE':
        this.roomCode = String(msg.code);
        this.hostId = String(msg.hostId);
        this.cb.onLobby(
          this.roomCode,
          this.hostId,
          String(msg.phase),
          msg.config as RoomConfig,
          msg.members as LobbyMember[]
        );
        break;
      case 'MATCH_START':
        this.cb.onMatchStart(msg.config as RoomConfig, msg.members as LobbyMember[], Number(msg.countdown ?? 3));
        break;
      case 'EVENTS':
        this.cb.onEvents(msg.events as SimEvent[]);
        break;
      case 'MATCH_END':
        this.cb.onMatchEnd(msg.summary as MatchSummary);
        break;
      case 'ERROR':
        this.cb.onError(String(msg.message || '通信エラー'));
        break;
    }
  }

  sendInput(pkt: InputPacket): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || this.netSim.frozen) return;
    if (this.netSim.enabled && this.netSim.packetDropPct > 0 && Math.random() * 100 < this.netSim.packetDropPct) {
      return;
    }
    const buf = encodeInputPacket(pkt);
    const delay = this.netSim.enabled ? Math.max(0, this.netSim.latencyMs * 0.5 + (Math.random() - 0.5) * this.netSim.jitterMs) : 0;
    if (delay > 1) {
      window.setTimeout(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(buf);
          this.bytesSentThisSec += buf.byteLength;
        }
      }, delay);
    } else {
      this.ws.send(buf);
      this.bytesSentThisSec += buf.byteLength;
    }
  }

  sendJson(payload: unknown): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const str = JSON.stringify(payload);
    this.ws.send(str);
    this.bytesSentThisSec += str.length;
  }

  tickStats(dt: number): void {
    this.statTimer += dt;
    if (this.statTimer >= 1.0) {
      this.bandwidthKbps = Number((((this.bytesRecvThisSec + this.bytesSentThisSec) * 8) / 1000).toFixed(1));
      this.packetLossPct = this.simPacketsTotal > 0 ? Math.round((this.simPacketsDropped / this.simPacketsTotal) * 100) : 0;
      this.bytesRecvThisSec = 0;
      this.bytesSentThisSec = 0;
      this.simPacketsTotal = 0;
      this.simPacketsDropped = 0;
      this.statTimer = 0;
    }
  }
}
