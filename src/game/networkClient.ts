import { io, Socket } from 'socket.io-client';
import {
  CpuDifficulty,
  DrawRequestPayload,
  GameMode,
  GameSnapshot,
  MapId,
  MatchResultSummary,
  PlayerCustomization,
  PlayerInputState,
  PublicRoomSummary,
  RoomInfo,
} from '../../shared/types';

export interface NetworkHandlers {
  onRoomUpdated?: (room: RoomInfo) => void;
  onGameStarted?: (snapshot: GameSnapshot) => void;
  onSnapshot?: (snapshot: GameSnapshot) => void;
  onGameEnded?: (summary: MatchResultSummary) => void;
  onReturnLobby?: () => void;
  onConnectionChange?: (connected: boolean) => void;
}

export class NetworkClient {
  private socket: Socket | null = null;
  private handlers: NetworkHandlers = {};
  public roomCode: string | null = null;
  public playerId: string | null = null;
  public token: string | null = null;
  public isSpectator = false;
  public latestSnapshot: GameSnapshot | null = null;
  private prevSnapshot: GameSnapshot | null = null;
  private snapshotTime = 0;

  public connect(handlers: NetworkHandlers): void {
    this.handlers = handlers;
    if (this.socket) return;

    this.socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => {
      this.handlers.onConnectionChange?.(true);
    });

    this.socket.on('disconnect', () => {
      this.handlers.onConnectionChange?.(false);
    });

    this.socket.on('room:updated', (room: RoomInfo) => {
      this.handlers.onRoomUpdated?.(room);
    });

    this.socket.on('game:started', (snap: GameSnapshot) => {
      this.prevSnapshot = snap;
      this.latestSnapshot = snap;
      this.snapshotTime = performance.now();
      this.handlers.onGameStarted?.(snap);
    });

    this.socket.on('game:snapshot', (snap: GameSnapshot) => {
      this.prevSnapshot = this.latestSnapshot ?? snap;
      this.latestSnapshot = snap;
      this.snapshotTime = performance.now();
      this.handlers.onSnapshot?.(snap);
    });

    this.socket.on('game:ended', (summary: MatchResultSummary) => {
      this.handlers.onGameEnded?.(summary);
    });

    this.socket.on('room:return_lobby', () => {
      this.latestSnapshot = null;
      this.handlers.onReturnLobby?.();
    });
  }

  public disconnect(): void {
    if (this.socket) {
      this.socket.emit('room:leave');
      this.socket.disconnect();
      this.socket = null;
    }
    this.roomCode = null;
    this.playerId = null;
    this.token = null;
    this.latestSnapshot = null;
  }

  /**
   * Returns a smoothly interpolated snapshot between the previous and latest server frames
   * so remote players move fluidly at 60FPS even on 30Hz snapshots.
   */
  public getInterpolatedSnapshot(): GameSnapshot | null {
    if (!this.latestSnapshot) return null;
    if (!this.prevSnapshot) return this.latestSnapshot;

    const elapsedMs = performance.now() - this.snapshotTime;
    const t = Math.max(0, Math.min(1, elapsedMs / 34));

    const prevMap = new Map(this.prevSnapshot.players.map((p) => [p.id, p]));
    const interpPlayers = this.latestSnapshot.players.map((p) => {
      const prev = prevMap.get(p.id);
      if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 220) return p;
      return {
        ...p,
        x: prev.x + (p.x - prev.x) * t,
        y: prev.y + (p.y - prev.y) * t,
      };
    });

    return {
      ...this.latestSnapshot,
      players: interpPlayers,
    };
  }

  public createRoom(customization: PlayerCustomization): Promise<{ ok: boolean; reason?: string; room?: RoomInfo }> {
    return new Promise((resolve) => {
      this.socket?.emit('room:create', { customization }, (res: { ok: boolean; code?: string; playerId?: string; token?: string; room?: RoomInfo; reason?: string }) => {
        if (res?.ok) {
          this.roomCode = res.code ?? null;
          this.playerId = res.playerId ?? null;
          this.token = res.token ?? null;
        }
        resolve(res);
      });
    });
  }

  public joinRoom(code: string, customization: PlayerCustomization): Promise<{ ok: boolean; reason?: string; room?: RoomInfo }> {
    return new Promise((resolve) => {
      this.socket?.emit(
        'room:join',
        { code, customization, token: this.token ?? undefined },
        (res: { ok: boolean; code?: string; playerId?: string; token?: string; room?: RoomInfo; reason?: string }) => {
          if (res?.ok) {
            this.roomCode = res.code ?? null;
            this.playerId = res.playerId ?? null;
            this.token = res.token ?? null;
          }
          resolve(res);
        }
      );
    });
  }

  public quickMatch(customization: PlayerCustomization): Promise<{ ok: boolean; reason?: string; room?: RoomInfo }> {
    return new Promise((resolve) => {
      this.socket?.emit(
        'room:quick_match',
        { customization },
        (res: { ok: boolean; code?: string; playerId?: string; token?: string; room?: RoomInfo; reason?: string }) => {
          if (res?.ok) {
            this.roomCode = res.code ?? null;
            this.playerId = res.playerId ?? null;
            this.token = res.token ?? null;
          }
          resolve(res);
        }
      );
    });
  }

  public updatePlayer(payload: { customization?: Partial<PlayerCustomization>; ready?: boolean; team?: number }): void {
    this.socket?.emit('room:update_player', payload);
  }

  public updateSettings(settings: Partial<{
    mode: GameMode;
    mapId: MapId;
    cpuFill: boolean;
    cpuDifficulty: CpuDifficulty;
    casualEvents: boolean;
    targetPlayers: number;
  }>): void {
    this.socket?.emit('room:update_settings', settings);
  }

  public startMatch(): Promise<{ ok: boolean; reason?: string }> {
    return new Promise((resolve) => {
      this.socket?.emit('room:start', {}, (res: { ok: boolean; reason?: string }) => resolve(res));
    });
  }

  public returnToLobby(): void {
    this.socket?.emit('room:return_lobby');
  }

  public listRooms(): Promise<PublicRoomSummary[]> {
    return new Promise((resolve) => {
      this.socket?.emit('room:list', (res: { ok?: boolean; rooms?: PublicRoomSummary[] }) => {
        resolve(Array.isArray(res?.rooms) ? res.rooms : []);
      });
    });
  }

  public spectateRoom(code: string): Promise<{ ok: boolean; reason?: string; room?: RoomInfo }> {
    return new Promise((resolve) => {
      this.socket?.emit('room:spectate', { code }, (res: { ok: boolean; code?: string; room?: RoomInfo; reason?: string }) => {
        if (res?.ok) {
          this.roomCode = res.code ?? null;
          this.playerId = null;
          this.isSpectator = true;
        }
        resolve(res);
      });
    });
  }

  public leaveRoom(): void {
    this.socket?.emit('room:leave');
    this.roomCode = null;
    this.isSpectator = false;
    this.latestSnapshot = null;
  }

  public sendInput(input: PlayerInputState): void {
    this.socket?.emit('game:input', input);
  }

  public sendDraw(payload: DrawRequestPayload): Promise<{ ok: boolean; reason?: string }> {
    return new Promise((resolve) => {
      this.socket?.emit('game:draw', payload, (res: { ok: boolean; reason?: string }) => resolve(res));
    });
  }
}

export const networkClient = new NetworkClient();
