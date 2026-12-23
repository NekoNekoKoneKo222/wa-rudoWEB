import { Server } from 'socket.io';
import {
  CpuDifficulty,
  DrawRequestPayload,
  ElementId,
  FIXED_DT,
  GameMode,
  MapId,
  MAX_PLAYERS_PER_ROOM,
  PlayerCustomization,
  PlayerInputState,
  RoomInfo,
  RoomPlayerSummary,
  TICK_RATE,
  WeaponId,
} from '../shared/types';
import { BlackboardSimulation, SimPlayerConfig } from '../shared/simulation';
import { CpuBrainState, createCpuBrain, stepCpuAI } from '../shared/cpuAi';
import { generateId, sanitizePlayerName } from '../shared/geometry';
import { WEAPONS } from '../shared/weapons';
import { ELEMENTS } from '../shared/elements';

export interface MemberSlot {
  id: string;
  socketId: string | null;
  token: string;
  name: string;
  chalkColor: string;
  hat: PlayerCustomization['hat'];
  weapon: WeaponId;
  elements: [ElementId, ElementId];
  team: number;
  ready: boolean;
  isCpu: boolean;
  connected: boolean;
}

const CPU_NAMES = ['チョーク丸', '三角定規', 'イレーサー君', '黒板太郎', 'コンパス姫', 'ノートマン', '粉塵ザムライ'];
const CPU_COLORS = ['#F7D560', '#F27D7A', '#72CCF0', '#88DE9D', '#C796EA', '#F6AA68', '#F5E6C4'];
const CPU_WEAPONS: WeaponId[] = [
  'chalk_sword',
  'chalk_sling',
  'giant_eraser',
  'ruler_blade',
  'blue_bow',
  'red_wand',
  'compass',
  'marker_gun',
];

function validWeapon(w: unknown): WeaponId {
  return typeof w === 'string' && w in WEAPONS ? (w as WeaponId) : 'chalk_sword';
}

function validElement(e: unknown, fallback: ElementId): ElementId {
  return typeof e === 'string' && e in ELEMENTS ? (e as ElementId) : fallback;
}

export class GameRoom {
  public readonly code: string;
  public hostId: string;
  public mode: GameMode = 'ffa';
  public mapId: MapId = 'classic';
  public cpuFill = true;
  public cpuDifficulty: CpuDifficulty = 'normal';
  public casualEvents = false;
  public targetPlayers = 4;
  public phase: RoomInfo['phase'] = 'lobby';
  public members: MemberSlot[] = [];

  private io: Server;
  private sim: BlackboardSimulation | null = null;
  private loopHandle: NodeJS.Timeout | null = null;
  private cpuBrains = new Map<string, CpuBrainState>();
  private snapshotCounter = 0;
  private spectatorSockets = new Set<string>();

  constructor(code: string, io: Server, hostMember: MemberSlot) {
    this.code = code;
    this.io = io;
    this.hostId = hostMember.id;
    this.members.push(hostMember);
  }

  public get humanCount(): number {
    return this.members.filter((m) => !m.isCpu && m.connected).length;
  }

  public get spectatorCount(): number {
    return this.spectatorSockets.size;
  }

  public get totalConnections(): number {
    return this.humanCount + this.spectatorSockets.size;
  }

  public addSpectator(socketId: string): void {
    this.spectatorSockets.add(socketId);
    this.broadcastRoomInfo();
    if (this.sim && (this.phase === 'playing' || this.phase === 'countdown')) {
      this.io.to(socketId).emit('game:started', this.sim.getSnapshot(false));
    }
  }

  public removeSpectator(socketId: string): void {
    if (this.spectatorSockets.delete(socketId)) {
      this.broadcastRoomInfo();
    }
  }

  public getPublicSummary() {
    const host = this.members.find((m) => m.id === this.hostId);
    return {
      code: this.code,
      hostName: host?.name ?? 'HOST',
      mode: this.mode,
      mapId: this.mapId,
      phase: this.phase,
      playerCount: this.humanCount,
      maxPlayers: this.targetPlayers,
      spectatorCount: this.spectatorSockets.size,
    };
  }

  public getRoomInfo(): RoomInfo {
    const players: RoomPlayerSummary[] = this.members.map((m) => ({
      id: m.id,
      name: m.name,
      chalkColor: m.chalkColor,
      hat: m.hat,
      weapon: m.weapon,
      elements: m.elements,
      team: m.team,
      ready: m.ready,
      isHost: m.id === this.hostId,
      isCpu: m.isCpu,
      connected: m.connected,
    }));
    return {
      code: this.code,
      hostId: this.hostId,
      mode: this.mode,
      mapId: this.mapId,
      cpuFill: this.cpuFill,
      cpuDifficulty: this.cpuDifficulty,
      casualEvents: this.casualEvents,
      targetPlayers: this.targetPlayers,
      phase: this.phase,
      spectatorCount: this.spectatorSockets.size,
      players,
    };
  }

  public broadcastRoomInfo(): void {
    this.io.to(this.code).emit('room:updated', this.getRoomInfo());
  }

  public addOrReconnectPlayer(socketId: string, custom: PlayerCustomization, token?: string): { member: MemberSlot; reconnected: boolean } {
    if (token) {
      const existing = this.members.find((m) => !m.isCpu && m.token === token);
      if (existing) {
        existing.socketId = socketId;
        existing.connected = true;
        existing.name = sanitizePlayerName(custom.name);
        existing.weapon = validWeapon(custom.weapon);
        existing.chalkColor = custom.chalkColor || existing.chalkColor;
        existing.hat = custom.hat || existing.hat;
        this.broadcastRoomInfo();
        if (this.sim && this.phase === 'playing') {
          this.io.to(socketId).emit('game:started', this.sim.getSnapshot(false));
        }
        return { member: existing, reconnected: true };
      }
    }

    const activeHumans = this.members.filter((m) => !m.isCpu);
    if (activeHumans.length >= MAX_PLAYERS_PER_ROOM) {
      throw new Error('満員です（最大8人）');
    }

    const team = this.assignBalancedTeam();
    const member: MemberSlot = {
      id: generateId('p'),
      socketId,
      token: token || generateId('tok'),
      name: sanitizePlayerName(custom.name),
      chalkColor: typeof custom.chalkColor === 'string' ? custom.chalkColor.slice(0, 12) : '#F2F0E6',
      hat: custom.hat || 'none',
      weapon: validWeapon(custom.weapon),
      elements: [
        validElement(custom.elements?.[0], 'red'),
        validElement(custom.elements?.[1], 'green'),
      ],
      team,
      ready: false,
      isCpu: false,
      connected: true,
    };
    this.members.push(member);
    this.broadcastRoomInfo();
    return { member, reconnected: false };
  }

  public disconnectSocket(socketId: string): void {
    const member = this.members.find((m) => m.socketId === socketId);
    if (!member) return;
    member.connected = false;
    member.socketId = null;

    if (this.phase === 'lobby') {
      this.members = this.members.filter((m) => m.id !== member.id);
    } else if (this.sim) {
      // Mark player disconnected safely without crashing match
      const p = this.sim.players.find((pl) => pl.id === member.id);
      if (p) p.connected = false;
    }

    if (this.hostId === member.id) {
      const nextHost = this.members.find((m) => !m.isCpu && m.connected);
      if (nextHost) this.hostId = nextHost.id;
    }

    if (this.humanCount === 0) {
      this.stopLoop();
    } else {
      this.broadcastRoomInfo();
    }
  }

  public updatePlayerLoadout(playerId: string, custom: Partial<PlayerCustomization>, ready?: boolean, team?: number): void {
    const m = this.members.find((mem) => mem.id === playerId);
    if (!m) return;
    if (custom.name !== undefined) m.name = sanitizePlayerName(custom.name);
    if (custom.chalkColor !== undefined) m.chalkColor = String(custom.chalkColor).slice(0, 12);
    if (custom.hat !== undefined) m.hat = custom.hat;
    if (custom.weapon !== undefined) m.weapon = validWeapon(custom.weapon);
    if (Array.isArray(custom.elements) && custom.elements.length === 2) {
      m.elements = [validElement(custom.elements[0], 'red'), validElement(custom.elements[1], 'green')];
    }
    if (typeof ready === 'boolean') m.ready = ready;
    if (team === 0 || team === 1) m.team = team;
    this.broadcastRoomInfo();
  }

  public updateRoomSettings(
    playerId: string,
    settings: Partial<{
      mode: GameMode;
      mapId: MapId;
      cpuFill: boolean;
      cpuDifficulty: CpuDifficulty;
      casualEvents: boolean;
      targetPlayers: number;
    }>
  ): void {
    if (playerId !== this.hostId || this.phase === 'playing') return;
    if (settings.mode && ['ffa', 'team', 'domination', 'last_drawing'].includes(settings.mode)) {
      this.mode = settings.mode;
    }
    if (settings.mapId && ['classic', 'floating', 'geometry', 'broken'].includes(settings.mapId)) {
      this.mapId = settings.mapId;
    }
    if (typeof settings.cpuFill === 'boolean') this.cpuFill = settings.cpuFill;
    if (settings.cpuDifficulty && ['easy', 'normal', 'hard'].includes(settings.cpuDifficulty)) {
      this.cpuDifficulty = settings.cpuDifficulty;
    }
    if (typeof settings.casualEvents === 'boolean') this.casualEvents = settings.casualEvents;
    if (typeof settings.targetPlayers === 'number') {
      this.targetPlayers = Math.max(2, Math.min(MAX_PLAYERS_PER_ROOM, Math.floor(settings.targetPlayers)));
    }
    this.broadcastRoomInfo();
  }

  public startMatch(playerId: string): { ok: boolean; reason?: string } {
    if (playerId !== this.hostId) return { ok: false, reason: 'ホストのみ開始できます' };
    const humans = this.members.filter((m) => !m.isCpu && m.connected);
    if (humans.length === 0) return { ok: false, reason: 'プレイヤーがいません' };

    // Rebuild active players list with CPU fill if enabled
    this.cpuBrains.clear();
    const configs: SimPlayerConfig[] = humans.map((m, idx) => ({
      id: m.id,
      name: m.name,
      chalkColor: m.chalkColor,
      hat: m.hat,
      isCpu: false,
      team: this.mode === 'team' || this.mode === 'domination' ? idx % 2 : idx,
      weapon: m.weapon,
      elements: m.elements,
    }));

    if (this.cpuFill && configs.length < this.targetPlayers) {
      const needed = this.targetPlayers - configs.length;
      for (let i = 0; i < needed; i++) {
        const cpuId = generateId('cpu');
        const idx = configs.length;
        const cfg: SimPlayerConfig = {
          id: cpuId,
          name: CPU_NAMES[i % CPU_NAMES.length],
          chalkColor: CPU_COLORS[i % CPU_COLORS.length],
          hat: i % 2 === 0 ? 'headband' : 'cap',
          isCpu: true,
          cpuDifficulty: this.cpuDifficulty,
          team: this.mode === 'team' || this.mode === 'domination' ? idx % 2 : idx,
          weapon: CPU_WEAPONS[i % CPU_WEAPONS.length],
          elements: ['red', 'green'],
        };
        configs.push(cfg);
        this.cpuBrains.set(cpuId, createCpuBrain());
      }
    } else if (configs.length < 2) {
      // Ensure at least 1 CPU opponent so solo host can always test/play
      const cpuId = generateId('cpu');
      configs.push({
        id: cpuId,
        name: CPU_NAMES[0],
        chalkColor: '#F7D560',
        hat: 'headband',
        isCpu: true,
        cpuDifficulty: this.cpuDifficulty,
        team: 1,
        weapon: 'chalk_sling',
        elements: ['red', 'green'],
      });
      this.cpuBrains.set(cpuId, createCpuBrain());
    }

    this.sim = new BlackboardSimulation({
      mode: this.mode,
      mapId: this.mapId,
      casualEvents: this.casualEvents,
      players: configs,
    });
    this.phase = 'countdown';
    this.snapshotCounter = 0;
    this.broadcastRoomInfo();
    this.io.to(this.code).emit('game:started', this.sim.getSnapshot(false));

    this.stopLoop();
    let lastTime = Date.now();
    let accumulator = 0;

    this.loopHandle = setInterval(() => {
      if (!this.sim) return;
      const now = Date.now();
      const frameDt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      accumulator += frameDt;

      while (accumulator >= FIXED_DT) {
        this.stepServerTick();
        accumulator -= FIXED_DT;
      }

      this.snapshotCounter++;
      // Broadcast snapshots at 30Hz (bandwidth-friendly, smoothly interpolated on clients)
      if (this.snapshotCounter % 2 === 0) {
        const snap = this.sim.getSnapshot(true);
        this.io.to(this.code).emit('game:snapshot', snap);
      }

      if (this.sim.phase === 'ended' && this.phase !== 'ended') {
        this.phase = 'ended';
        this.io.to(this.code).emit('game:ended', this.sim.getResultSummary());
        this.broadcastRoomInfo();
        this.stopLoop();
      } else if (this.sim.phase === 'playing' && this.phase !== 'playing') {
        this.phase = 'playing';
      }
    }, Math.round(1000 / TICK_RATE));

    return { ok: true };
  }

  public returnToLobby(playerId: string): void {
    if (playerId !== this.hostId) return;
    this.stopLoop();
    this.sim = null;
    this.phase = 'lobby';
    for (const m of this.members) m.ready = false;
    this.broadcastRoomInfo();
    this.io.to(this.code).emit('room:return_lobby');
  }

  public handleInput(playerId: string, input: PlayerInputState): void {
    if (!this.sim || !input) return;
    this.sim.setInput(playerId, {
      seq: Number(input.seq) || 0,
      left: Boolean(input.left),
      right: Boolean(input.right),
      jump: Boolean(input.jump),
      jumpPressed: Boolean(input.jumpPressed),
      dashPressed: Boolean(input.dashPressed),
      attack: Boolean(input.attack),
      attackPressed: Boolean(input.attackPressed),
      skillPressed: Boolean(input.skillPressed),
      eraserPressed: Boolean(input.eraserPressed),
      element1Pressed: Boolean(input.element1Pressed),
      element2Pressed: Boolean(input.element2Pressed),
      aimAngle: Number.isFinite(input.aimAngle) ? input.aimAngle : 0,
      aimX: Number.isFinite(input.aimX) ? input.aimX : 0,
      aimY: Number.isFinite(input.aimY) ? input.aimY : 0,
    });
  }

  public handleDraw(playerId: string, payload: DrawRequestPayload): { ok: boolean; reason?: string } {
    if (!this.sim || !payload || !Array.isArray(payload.points)) {
      return { ok: false, reason: '無効な描画データ' };
    }
    const validTypes = ['line', 'wall', 'spike', 'spring', 'oneway'];
    if (!validTypes.includes(payload.type)) {
      return { ok: false, reason: '無効な描画タイプ' };
    }
    return this.sim.requestDraw(playerId, payload);
  }

  private stepServerTick(): void {
    if (!this.sim) return;
    const worldSnap = this.sim.getSnapshot(false);
    for (const p of this.sim.players) {
      if (!p.isCpu) continue;
      let brain = this.cpuBrains.get(p.id);
      if (!brain) {
        brain = createCpuBrain();
        this.cpuBrains.set(p.id, brain);
      }
      const aiInput = stepCpuAI(p, brain, worldSnap, FIXED_DT);
      this.sim.setInput(p.id, aiInput);
      if (brain.wantsDraw) {
        this.sim.requestDraw(p.id, brain.wantsDraw);
      }
    }
    this.sim.step(FIXED_DT);
  }

  public stopLoop(): void {
    if (this.loopHandle) {
      clearInterval(this.loopHandle);
      this.loopHandle = null;
    }
  }

  private assignBalancedTeam(): number {
    const t0 = this.members.filter((m) => m.team === 0).length;
    const t1 = this.members.filter((m) => m.team === 1).length;
    return t0 <= t1 ? 0 : 1;
  }
}
