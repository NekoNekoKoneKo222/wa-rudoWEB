import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { computeCpuInput } from './src/game/ai.ts';
import { validateCustomMap } from './src/game/customMaps.ts';
import { encodeWorldDelta } from './src/game/netProtocol.ts';
import { createEmptyInput, createWorld, FIXED_DT, MAX_PLAYERS, stepWorld } from './src/game/sim.ts';
import {
  Difficulty,
  GameMode,
  InputState,
  MapId,
  MatchConfig,
  PLAYER_COLORS,
  RoomMemberInfo,
  RoomSnapshot,
  WeaponId,
  WorldState,
} from './src/game/types.ts';
import { WEAPONS_BY_ID } from './src/game/weapons.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

interface RoomMember extends RoomMemberInfo {
  socketId: string;
  sessionToken: string;
  latestInput: InputState;
}

interface GameRoom {
  code: string;
  hostId: string;
  status: 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'ENDED';
  config: MatchConfig;
  members: RoomMember[];
  world: WorldState | null;
  startTime: number | null;
  accum: number;
  lastStepAt: number;
  snapshotTick: number;
  pendingEvents: ReturnType<typeof stepWorld>;
  knownAsteroidIds: Set<string>;
  createdAt: number;
}

const rooms = new Map<string, GameRoom>();
const socketToRoom = new Map<string, { code: string; playerId: string }>();

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function generateRoomCode(): string {
  for (let tries = 0; tries < 50; tries++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `R${Math.floor(100 + Math.random() * 899)}`;
}

function defaultConfig(): MatchConfig {
  return {
    mode: 'quick',
    mapId: 'orbital',
    maxPlayers: 8,
    cpuFill: true,
    cpuDifficulty: 'normal',
    disastersEnabled: true,
    itemsEnabled: true,
    trainingNoCooldown: false,
    trainingCpuCount: 2,
  };
}

const ONLINE_MODES: GameMode[] = [
  'quick',
  'survival',
  'free',
  'training',
  'tutorial',
  'meteor_ball',
  'orbit_race',
  'destruction_battle',
  'cosmic_chaos',
  'meteor_survival',
  'custom_battle',
];

const ONLINE_MAPS: MapId[] = [
  'orbital',
  'rotating_belt',
  'broken_planet',
  'shattered_belt',
  'orbital_highway',
  'collision_zone',
  'saturn_ring',
  'lost_station',
  'binary_star',
  'dead_moon',
  'event_horizon',
  'hollow_planet',
  'custom',
];

function sanitizeName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim().slice(0, 18) : '';
  return s || `PILOT-${Math.floor(100 + Math.random() * 899)}`;
}

function sanitizeWeapon(raw: unknown): WeaponId {
  if (typeof raw === 'string' && raw in WEAPONS_BY_ID) {
    return raw as WeaponId;
  }
  return 'rocket';
}

function toRoomSnapshot(room: GameRoom): RoomSnapshot {
  return {
    code: room.code,
    hostId: room.hostId,
    status: room.status,
    config: { ...room.config },
    startTime: room.startTime,
    members: room.members.map((m) => ({
      id: m.id,
      name: m.name,
      color: m.color,
      weaponId: m.weaponId,
      ready: m.ready,
      isHost: m.id === room.hostId,
      connected: m.connected,
      ping: m.ping,
    })),
  };
}

function buildCompactWorldSnapshot(world: WorldState) {
  return {
    tick: world.tick,
    timeElapsed: Math.round(world.timeElapsed * 100) / 100,
    timeRemaining: world.timeRemaining >= 0 ? Math.round(world.timeRemaining * 10) / 10 : -1,
    phase: world.phase,
    countdown: Math.round(world.countdown * 100) / 100,
    winnerId: world.winnerId,
    boundsRadius: world.boundsRadius,
    config: world.config,
    zeroGravityOverride: world.zeroGravityOverride,
    disaster: world.disaster,
    nextEntityId: world.nextEntityId,
    asteroids: world.asteroids.map((a) => ({
      id: a.id,
      kind: a.kind,
      x: Math.round(a.x * 10) / 10,
      y: Math.round(a.y * 10) / 10,
      vx: Math.round(a.vx * 10) / 10,
      vy: Math.round(a.vy * 10) / 10,
      angle: Math.round(a.angle * 1000) / 1000,
      omega: Math.round(a.omega * 1000) / 1000,
      localVertices: a.localVertices,
      radius: a.radius,
      baseX: a.baseX,
      baseY: a.baseY,
      moveAmpX: a.moveAmpX,
      moveAmpY: a.moveAmpY,
      moveSpeed: a.moveSpeed,
      movePhase: a.movePhase,
      hp: a.hp,
      maxHp: a.maxHp,
      color: a.color,
      rimColor: a.rimColor,
      craterSeed: a.craterSeed,
      isFragment: a.isFragment,
      mass: a.mass,
      material: a.material,
      splitDepth: a.splitDepth,
      maxSpeed: a.maxSpeed,
      damageScale: a.damageScale,
      breakable: a.breakable,
      attachable: a.attachable,
      orbitable: a.orbitable,
      magnetRadius: a.magnetRadius,
      bouncePower: a.bouncePower,
      ttl: a.ttl,
      knockable: a.knockable,
      isArenaMeteor: a.isArenaMeteor,
      launchedById: a.launchedById,
      launchTimer: a.launchTimer,
      launchGrace: a.launchGrace,
      inertia: a.inertia,
      friction: a.friction,
      restitution: a.restitution,
      innerMaterial: a.innerMaterial,
      coreMaterial: a.coreMaterial,
      frozen: a.frozen,
      isHollow: a.isHollow,
      innerRadius: a.innerRadius,
      hollowEntranceAngles: a.hollowEntranceAngles,
      uraniumFuse: a.uraniumFuse,
      fieldRadius: a.fieldRadius,
      chainCount: a.chainCount,
      isStreamMeteor: a.isStreamMeteor,
    })),
    // Ragdoll joints are NOT transmitted — only start pos, velocity, spin, timer, severity!
    players: world.players.map((p) => ({
      ...p,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      vx: Math.round(p.vx * 10) / 10,
      vy: Math.round(p.vy * 10) / 10,
      angle: Math.round(p.angle * 1000) / 1000,
      aimAngle: Math.round(p.aimAngle * 1000) / 1000,
    })),
    projectiles: world.projectiles.map((pr) => ({
      ...pr,
      x: Math.round(pr.x * 10) / 10,
      y: Math.round(pr.y * 10) / 10,
      vx: Math.round(pr.vx * 10) / 10,
      vy: Math.round(pr.vy * 10) / 10,
    })),
    fields: world.fields,
    portals: world.portals,
    checkpoints: world.checkpoints,
    tutorial: world.tutorial,
    meteorBallSpawnTimer: world.meteorBallSpawnTimer,
    stars: world.stars,
    items: world.items,
    universeExpanded: world.universeExpanded,
  };
}

function startRoomMatch(io: SocketIOServer, room: GameRoom) {
  const roster: Array<{
    id: string;
    name: string;
    color: string;
    weaponId: WeaponId;
    isCpu: boolean;
    difficulty: Difficulty;
  }> = room.members.map((m) => ({
    id: m.id,
    name: m.name,
    color: m.color,
    weaponId: m.weaponId,
    isCpu: false,
    difficulty: room.config.cpuDifficulty,
  }));

  if (room.config.cpuFill) {
    const desiredTotal = Math.min(MAX_PLAYERS, Math.max(2, Math.min(room.config.maxPlayers, 6)));
    const allWeapons = Object.keys(WEAPONS_BY_ID) as WeaponId[];
    let cpuIdx = 1;
    while (roster.length < desiredTotal) {
      roster.push({
        id: `cpu_${cpuIdx}_${Date.now().toString(36).slice(-3)}`,
        name: `BOT-${cpuIdx}`,
        color: PLAYER_COLORS[(roster.length + 1) % PLAYER_COLORS.length],
        weaponId: allWeapons[(cpuIdx + roster.length) % allWeapons.length],
        isCpu: true,
        difficulty: room.config.cpuDifficulty,
      });
      cpuIdx++;
    }
  }

  for (const m of room.members) {
    m.latestInput = createEmptyInput();
  }

  room.world = createWorld(room.config, roster);
  room.status = room.world.phase === 'COUNTDOWN' ? 'COUNTDOWN' : 'PLAYING';
  room.startTime = Date.now();
  room.accum = 0;
  room.lastStepAt = Date.now();
  room.snapshotTick = 0;
  room.pendingEvents = [];
  room.knownAsteroidIds = new Set(room.world.asteroids.map((a) => a.id));

  io.to(room.code).emit('room:updated', toRoomSnapshot(room));
  io.to(room.code).emit('match:started', {
    room: toRoomSnapshot(room),
    world: buildCompactWorldSnapshot(room.world),
  });
}

function handleDisconnectOrLeave(io: SocketIOServer, socket: Socket, explicitLeave: boolean) {
  const ref = socketToRoom.get(socket.id);
  if (!ref) return;
  socketToRoom.delete(socket.id);
  socket.leave(ref.code);

  const room = rooms.get(ref.code);
  if (!room) return;
  const member = room.members.find((m) => m.id === ref.playerId);
  if (!member) return;

  if (explicitLeave || room.status === 'LOBBY') {
    room.members = room.members.filter((m) => m.id !== ref.playerId);
  } else {
    // Preserve slot for reconnection during active match!
    member.connected = false;
    if (room.world) {
      const wp = room.world.players.find((p) => p.id === ref.playerId);
      if (wp) wp.connected = false;
    }
  }

  if (room.members.filter((m) => m.connected).length === 0 && room.members.every((m) => !m.connected)) {
    // Keep room briefly for reconnects, or remove immediately if explicit leave
    if (explicitLeave || room.members.length === 0) {
      rooms.delete(room.code);
      return;
    }
  }

  // Promote new host if current host left/disconnected
  if (room.hostId === ref.playerId || !room.members.some((m) => m.id === room.hostId && m.connected)) {
    const nextHost = room.members.find((m) => m.connected);
    if (nextHost) {
      room.hostId = nextHost.id;
    }
  }

  io.to(room.code).emit('room:updated', toRoomSnapshot(room));
}

async function bootstrap() {
  const app = express();
  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    perMessageDeflate: false,
    httpCompression: false,
    pingInterval: 4000,
    pingTimeout: 8000,
  });

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      rooms: rooms.size,
      players: socketToRoom.size,
    });
  });

  io.on('connection', (socket) => {
    socket.on('net:ping', (sentAt: number, clientRtt?: number) => {
      socket.emit('net:pong', sentAt);
      const ref = socketToRoom.get(socket.id);
      if (ref && typeof clientRtt === 'number' && Number.isFinite(clientRtt)) {
        const room = rooms.get(ref.code);
        const member = room?.members.find((m) => m.id === ref.playerId);
        if (member) {
          member.ping = Math.max(0, Math.min(999, Math.round(clientRtt)));
        }
      }
    });

    socket.on('room:create', (payload, cb) => {
      const code = generateRoomCode();
      const playerId = `p_${Math.random().toString(36).slice(2, 9)}`;
      const sessionToken = typeof payload?.sessionToken === 'string' ? payload.sessionToken : Math.random().toString(36).slice(2);
      const name = sanitizeName(payload?.name);
      const weaponId = sanitizeWeapon(payload?.weaponId);
      const color = typeof payload?.color === 'string' ? payload.color : PLAYER_COLORS[0];

      const member: RoomMember = {
        id: playerId,
        socketId: socket.id,
        sessionToken,
        name,
        color,
        weaponId,
        ready: true,
        isHost: true,
        connected: true,
        ping: 0,
        latestInput: createEmptyInput(),
      };

      const rawCfg = payload?.config && typeof payload.config === 'object' ? payload.config : {};
      const safeCfg: MatchConfig = defaultConfig();
      if (rawCfg.mode && ONLINE_MODES.includes(rawCfg.mode)) safeCfg.mode = rawCfg.mode as GameMode;
      if (rawCfg.mapId && ONLINE_MAPS.includes(rawCfg.mapId) && rawCfg.mapId !== 'custom') {
        safeCfg.mapId = rawCfg.mapId as MapId;
      }
      if (rawCfg.customMapData) {
        const check = validateCustomMap(rawCfg.customMapData);
        if (check.ok && check.map) {
          safeCfg.customMapData = check.map;
          safeCfg.mapId = 'custom';
        }
      }
      if (typeof rawCfg.cpuFill === 'boolean') safeCfg.cpuFill = rawCfg.cpuFill;
      if (rawCfg.cpuDifficulty && ['easy', 'normal', 'hard'].includes(rawCfg.cpuDifficulty)) {
        safeCfg.cpuDifficulty = rawCfg.cpuDifficulty as Difficulty;
      }
      if (typeof rawCfg.disastersEnabled === 'boolean') safeCfg.disastersEnabled = rawCfg.disastersEnabled;
      if (typeof rawCfg.itemsEnabled === 'boolean') safeCfg.itemsEnabled = rawCfg.itemsEnabled;
      if (typeof rawCfg.maxPlayers === 'number') {
        safeCfg.maxPlayers = Math.max(2, Math.min(8, Math.floor(rawCfg.maxPlayers)));
      }

      const room: GameRoom = {
        code,
        hostId: playerId,
        status: 'LOBBY',
        config: safeCfg,
        members: [member],
        world: null,
        startTime: null,
        accum: 0,
        lastStepAt: Date.now(),
        snapshotTick: 0,
        pendingEvents: [],
        knownAsteroidIds: new Set(),
        createdAt: Date.now(),
      };

      rooms.set(code, room);
      socketToRoom.set(socket.id, { code, playerId });
      socket.join(code);

      if (typeof cb === 'function') {
        cb({ ok: true, playerId, room: toRoomSnapshot(room) });
      }
      io.to(code).emit('room:updated', toRoomSnapshot(room));
    });

    socket.on('room:join', (payload, cb) => {
      const code = typeof payload?.code === 'string' ? payload.code.trim().toUpperCase() : '';
      const room = rooms.get(code);
      if (!room) {
        cb?.({ ok: false, error: 'ルームが見つかりませんでした。' });
        return;
      }
      if (room.members.length >= MAX_PLAYERS) {
        cb?.({ ok: false, error: 'ルームが満員です（8/8）。' });
        return;
      }

      const sessionToken = typeof payload?.sessionToken === 'string' ? payload.sessionToken : '';
      // Reconnect if matching token already in room!
      const existing = room.members.find((m) => m.sessionToken && m.sessionToken === sessionToken);
      if (existing) {
        existing.socketId = socket.id;
        existing.connected = true;
        socketToRoom.set(socket.id, { code, playerId: existing.id });
        socket.join(code);
        if (room.world) {
          const wp = room.world.players.find((p) => p.id === existing.id);
          if (wp) wp.connected = true;
        }
        cb?.({
          ok: true,
          playerId: existing.id,
          room: toRoomSnapshot(room),
          world: room.world ? buildCompactWorldSnapshot(room.world) : null,
        });
        io.to(code).emit('room:updated', toRoomSnapshot(room));
        return;
      }

      if (room.status !== 'LOBBY') {
        cb?.({ ok: false, error: '試合がすでに進行中です。' });
        return;
      }

      const playerId = `p_${Math.random().toString(36).slice(2, 9)}`;
      const usedColors = new Set(room.members.map((m) => m.color));
      const freeColor =
        (typeof payload?.color === 'string' && !usedColors.has(payload.color) ? payload.color : null) ||
        PLAYER_COLORS.find((c) => !usedColors.has(c)) ||
        PLAYER_COLORS[room.members.length % PLAYER_COLORS.length];

      const member: RoomMember = {
        id: playerId,
        socketId: socket.id,
        sessionToken: sessionToken || Math.random().toString(36).slice(2),
        name: sanitizeName(payload?.name),
        color: freeColor,
        weaponId: sanitizeWeapon(payload?.weaponId),
        ready: false,
        isHost: false,
        connected: true,
        ping: 0,
        latestInput: createEmptyInput(),
      };

      room.members.push(member);
      socketToRoom.set(socket.id, { code, playerId });
      socket.join(code);

      cb?.({ ok: true, playerId, room: toRoomSnapshot(room) });
      io.to(code).emit('room:updated', toRoomSnapshot(room));
    });

    socket.on('room:reconnect', (payload, cb) => {
      const code = typeof payload?.code === 'string' ? payload.code.trim().toUpperCase() : '';
      const token = typeof payload?.sessionToken === 'string' ? payload.sessionToken : '';
      const room = rooms.get(code);
      if (!room || !token) {
        cb?.({ ok: false });
        return;
      }
      const member = room.members.find((m) => m.sessionToken === token);
      if (!member) {
        cb?.({ ok: false });
        return;
      }
      member.socketId = socket.id;
      member.connected = true;
      socketToRoom.set(socket.id, { code, playerId: member.id });
      socket.join(code);
      if (room.world) {
        const wp = room.world.players.find((p) => p.id === member.id);
        if (wp) wp.connected = true;
      }
      cb?.({
        ok: true,
        playerId: member.id,
        room: toRoomSnapshot(room),
        world: room.world ? buildCompactWorldSnapshot(room.world) : null,
      });
      io.to(code).emit('room:updated', toRoomSnapshot(room));
    });

    socket.on('room:leave', () => {
      handleDisconnectOrLeave(io, socket, true);
    });

    socket.on('room:member_update', (payload) => {
      const ref = socketToRoom.get(socket.id);
      if (!ref) return;
      const room = rooms.get(ref.code);
      const member = room?.members.find((m) => m.id === ref.playerId);
      if (!room || !member) return;

      if (payload?.name !== undefined) member.name = sanitizeName(payload.name);
      if (payload?.weaponId !== undefined) member.weaponId = sanitizeWeapon(payload.weaponId);
      if (typeof payload?.color === 'string') member.color = payload.color;
      if (typeof payload?.ready === 'boolean') member.ready = payload.ready;

      io.to(room.code).emit('room:updated', toRoomSnapshot(room));
    });

    socket.on('room:config_update', (patch, cb) => {
      const ref = socketToRoom.get(socket.id);
      if (!ref) return;
      const room = rooms.get(ref.code);
      if (!room || room.hostId !== ref.playerId || room.status !== 'LOBBY') return;

      if (patch?.mode && ONLINE_MODES.includes(patch.mode)) {
        room.config.mode = patch.mode as GameMode;
      }
      if (patch?.mapId && ONLINE_MAPS.includes(patch.mapId)) {
        if (patch.mapId === 'custom') {
          if (patch.customMapData) {
            const check = validateCustomMap(patch.customMapData);
            if (!check.ok) {
              cb?.({ ok: false, error: check.error || 'カスタムマップの検証に失敗しました。' });
              return;
            }
            room.config.customMapData = check.map;
            room.config.mapId = 'custom';
          } else if (room.config.customMapData) {
            room.config.mapId = 'custom';
          }
        } else {
          room.config.mapId = patch.mapId as MapId;
        }
      } else if (patch?.customMapData) {
        const check = validateCustomMap(patch.customMapData);
        if (!check.ok) {
          cb?.({ ok: false, error: check.error || 'カスタムマップの検証に失敗しました。' });
          return;
        }
        room.config.customMapData = check.map;
        room.config.mapId = 'custom';
      }
      if (typeof patch?.cpuFill === 'boolean') room.config.cpuFill = patch.cpuFill;
      if (patch?.cpuDifficulty && ['easy', 'normal', 'hard'].includes(patch.cpuDifficulty)) {
        room.config.cpuDifficulty = patch.cpuDifficulty as Difficulty;
      }
      if (typeof patch?.disastersEnabled === 'boolean') {
        room.config.disastersEnabled = patch.disastersEnabled;
      }
      if (typeof patch?.itemsEnabled === 'boolean') {
        room.config.itemsEnabled = patch.itemsEnabled;
      }
      if (typeof patch?.maxPlayers === 'number') {
        room.config.maxPlayers = Math.max(2, Math.min(8, Math.floor(patch.maxPlayers)));
      }
      cb?.({ ok: true });
      io.to(room.code).emit('room:updated', toRoomSnapshot(room));
    });

    socket.on('room:start', (_payload, cb) => {
      const ref = socketToRoom.get(socket.id);
      if (!ref) return;
      const room = rooms.get(ref.code);
      if (!room) return;
      if (room.hostId !== ref.playerId) {
        cb?.({ ok: false, error: '試合を開始できるのはホストのみです。' });
        return;
      }
      startRoomMatch(io, room);
      cb?.({ ok: true });
    });

    socket.on('room:return_lobby', () => {
      const ref = socketToRoom.get(socket.id);
      if (!ref) return;
      const room = rooms.get(ref.code);
      if (!room || room.hostId !== ref.playerId) return;
      room.status = 'LOBBY';
      room.world = null;
      room.knownAsteroidIds.clear();
      for (const m of room.members) {
        m.ready = m.id === room.hostId;
      }
      io.to(room.code).emit('room:updated', toRoomSnapshot(room));
    });

    socket.on('game:input', (inp: InputState) => {
      const ref = socketToRoom.get(socket.id);
      if (!ref) return;
      const room = rooms.get(ref.code);
      const member = room?.members.find((m) => m.id === ref.playerId);
      if (!member || !inp || typeof inp !== 'object') return;

      // Latch one-shot triggers so they aren't lost between ticks
      const prev = member.latestInput;
      member.latestInput = {
        seq: Number(inp.seq) || 0,
        move: Math.max(-1, Math.min(1, Number(inp.move) || 0)),
        moveY: Math.max(-1, Math.min(1, Number(inp.moveY) || 0)),
        aimAngle: Number(inp.aimAngle) || 0,
        aimDist: Math.max(0, Math.min(600, Number(inp.aimDist) || 260)),
        jump: Boolean(inp.jump || prev.jump),
        fire: Boolean(inp.fire),
        skill: Boolean(inp.skill || prev.skill),
        dash: Boolean(inp.dash || prev.dash),
        toggleAdhesion: Boolean(inp.toggleAdhesion || prev.toggleAdhesion),
        orbitToggle: Boolean(inp.orbitToggle || prev.orbitToggle),
        adhesionWanted: inp.toggleAdhesion ? inp.adhesionWanted : prev.adhesionWanted,
        emergencyThrust: Boolean(inp.emergencyThrust || prev.emergencyThrust),
        surfaceGrab: Boolean(inp.surfaceGrab),
        pilotToggle: Boolean(inp.pilotToggle || prev.pilotToggle),
        pilotThrust: Math.max(-1, Math.min(1, Number(inp.pilotThrust) || 0)),
        pilotTurn: Math.max(-1, Math.min(1, Number(inp.pilotTurn) || 0)),
        pilotBrake: Boolean(inp.pilotBrake),
        placeDevice: Boolean(inp.placeDevice || prev.placeDevice),
        placeAngle: Number.isFinite(inp.placeAngle) ? Number(inp.placeAngle) : 0,
        cycleDeviceSlot: Boolean(inp.cycleDeviceSlot || prev.cycleDeviceSlot),
        toggleDeviceActive: Boolean(inp.toggleDeviceActive || prev.toggleDeviceActive),
      };
    });

    socket.on('disconnect', () => {
      handleDisconnectOrLeave(io, socket, false);
    });
  });

  // Authoritative fixed-timestep simulation loop across active rooms (60Hz sim, 30Hz compact delta broadcast)
  setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      // Expire stale empty rooms
      if (room.members.every((m) => !m.connected) && now - room.lastStepAt > 60_000) {
        rooms.delete(room.code);
        continue;
      }

      if (!room.world || room.status === 'LOBBY') continue;

      const dt = Math.min(0.05, (now - room.lastStepAt) / 1000);
      room.lastStepAt = now;
      room.accum += dt;

      let stepped = false;
      while (room.accum >= FIXED_DT) {
        const inputs: Record<string, InputState> = {};
        for (const m of room.members) {
          inputs[m.id] = { ...m.latestInput };
          // Clear latched one-shot inputs after consuming once
          m.latestInput.jump = false;
          m.latestInput.skill = false;
          m.latestInput.dash = false;
          m.latestInput.toggleAdhesion = false;
          m.latestInput.orbitToggle = false;
          m.latestInput.emergencyThrust = false;
          m.latestInput.pilotToggle = false;
          m.latestInput.placeDevice = false;
          m.latestInput.cycleDeviceSlot = false;
          m.latestInput.toggleDeviceActive = false;
        }
        for (const wp of room.world.players) {
          if (wp.isCpu) {
            inputs[wp.id] = computeCpuInput(room.world, wp);
          }
        }
        const evs = stepWorld(room.world, inputs, FIXED_DT);
        if (evs.length > 0) {
          room.pendingEvents.push(...evs);
        }
        room.accum -= FIXED_DT;
        room.snapshotTick += 1;
        stepped = true;

        if (room.status === 'COUNTDOWN' && room.world.phase === 'PLAYING') {
          room.status = 'PLAYING';
          io.to(room.code).emit('room:updated', toRoomSnapshot(room));
        }
        if (room.status === 'PLAYING' && room.world.phase === 'ENDED') {
          room.status = 'ENDED';
          const results = room.world.players.map((p) => ({
            id: p.id,
            kos: p.kos,
            deaths: p.deaths,
            won: p.id === room.world!.winnerId,
          }));
          io.to(room.code).emit('match:ended', {
            winnerId: room.world.winnerId,
            results,
            world: buildCompactWorldSnapshot(room.world),
          });
          io.to(room.code).emit('room:updated', toRoomSnapshot(room));
        }
      }

      if (stepped && room.pendingEvents.length > 0) {
        io.to(room.code).emit('world:events', room.pendingEvents);
        room.pendingEvents = [];
      }

      if (stepped && room.snapshotTick % 2 === 0) {
        const delta = encodeWorldDelta(room.world, room.knownAsteroidIds);
        if (delta.aNew || delta.aDel) {
          // Reliable send when polygon topology changes so clients never miss asteroid vertices
          io.to(room.code).emit('world:delta', delta);
        } else {
          io.to(room.code).volatile.emit('world:delta', delta);
        }
      }
    }
  }, 16);

  // Vite middleware in development, static dist in production
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distDirAlt = path.resolve(__dirname, '..', 'dist');
    const staticDir = fs.existsSync(path.join(distDir, 'index.html')) ? distDir : distDirAlt;
    app.use(express.static(staticDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ASTEROID MAYHEM server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
