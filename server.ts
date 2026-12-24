import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { Server, type Socket } from 'socket.io';
import { GameSimulation, createEmptyInput } from './src/game/shared/simulation.ts';
import {
  CONSTANTS,
  type Difficulty,
  type MapId,
  type PlayerInput,
  type RoomInfo,
  type WeaponId,
} from './src/game/shared/types.ts';
import { MAP_LIST } from './src/game/shared/maps.ts';
import { WEAPON_LIST } from './src/game/shared/weapons.ts';

interface RoomMemberMeta {
  playerId: string;
  token: string;
  socketId: string | null;
  name: string;
  weaponId: WeaponId;
  colorIndex: number;
}

interface GameRoom {
  code: string;
  hostId: string;
  mapId: MapId;
  matchMinutes: 3 | 4 | 5;
  cpuBackfill: boolean;
  cpuDifficulty: Difficulty;
  phase: 'lobby' | 'playing' | 'results';
  members: Map<string, RoomMemberMeta>; // keyed by token
  sim: GameSimulation;
  lastActivity: number;
  lastTickBroadcast: number;
}

const rooms = new Map<string, GameRoom>();

function safeCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function safeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'GUNNER';
  const cleaned = raw.replace(/[<>]/g, '').trim().slice(0, 14);
  return cleaned || 'GUNNER';
}

function safeMapId(raw: unknown): MapId {
  return MAP_LIST.includes(raw as MapId) ? (raw as MapId) : 'factory';
}

function safeWeaponId(raw: unknown): WeaponId {
  return WEAPON_LIST.includes(raw as WeaponId) ? (raw as WeaponId) : 'PISTOL';
}

function safeDifficulty(raw: unknown): Difficulty {
  return raw === 'EASY' || raw === 'NORMAL' || raw === 'HARD' ? raw : 'NORMAL';
}

function safeMinutes(raw: unknown): 3 | 4 | 5 {
  return raw === 4 || raw === 5 ? raw : 3;
}

function clampNum(v: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeInput(raw: unknown): PlayerInput {
  const inp = createEmptyInput();
  if (!raw || typeof raw !== 'object') return inp;
  const r = raw as Record<string, unknown>;
  inp.moveX = clampNum(r.moveX, -1, 1, 0);
  inp.moveZ = clampNum(r.moveZ, -1, 1, 0);
  inp.jumpPressed = Boolean(r.jumpPressed);
  inp.jumpHeld = Boolean(r.jumpHeld);
  inp.crouch = Boolean(r.crouch);
  inp.dashPressed = Boolean(r.dashPressed);
  inp.shiftPressed = Boolean(r.shiftPressed);
  inp.shootHeld = Boolean(r.shootHeld);
  inp.shootPressed = Boolean(r.shootPressed);
  inp.shootReleased = Boolean(r.shootReleased);
  inp.reloadPressed = Boolean(r.reloadPressed);
  inp.interactPressed = Boolean(r.interactPressed);
  inp.throwPressed = Boolean(r.throwPressed);
  inp.parryPressed = Boolean(r.parryPressed);
  inp.flattenHeld = Boolean(r.flattenHeld);
  if (r.slotSwitch === 0 || r.slotSwitch === 1) inp.slotSwitch = r.slotSwitch;
  inp.aimX = clampNum(r.aimX, -1.5, 1.5, 1);
  inp.aimY = clampNum(r.aimY, -1.5, 1.5, 0);
  inp.aimZ = clampNum(r.aimZ, -1.5, 1.5, 0);
  inp.aimAngle = clampNum(r.aimAngle, -Math.PI * 2, Math.PI * 2, 0);
  return inp;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function toRoomInfo(room: GameRoom): RoomInfo {
  const members: RoomInfo['members'] = [];
  for (const m of room.members.values()) {
    const p = room.sim.players.find((pl) => pl.id === m.playerId);
    members.push({
      id: m.playerId,
      name: m.name,
      isBot: false,
      color: p?.color ?? '#38bdf8',
      weaponId: m.weaponId,
    });
  }
  return {
    code: room.code,
    mapId: room.mapId,
    matchMinutes: room.matchMinutes,
    cpuBackfill: room.cpuBackfill,
    cpuDifficulty: room.cpuDifficulty,
    playerCount: room.members.size,
    maxPlayers: CONSTANTS.MAX_PLAYERS,
    phase: room.phase,
    hostId: room.hostId,
    members,
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, maxPlayers: CONSTANTS.MAX_PLAYERS });
  });

  app.get('/healthz', (_req, res) => {
    res.status(200).send('ok');
  });

  app.get('/api/rooms', (_req, res) => {
    const list: RoomInfo[] = [];
    for (const room of rooms.values()) {
      if (room.phase === 'lobby') list.push(toRoomInfo(room));
    }
    res.json({ rooms: list.slice(0, 12) });
  });

  const allowedOrigins = [process.env.APP_URL, process.env.RENDER_EXTERNAL_URL]
    .filter((u): u is string => Boolean(u))
    .map((u) => u.replace(/\/$/, ''));

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin.replace(/\/$/, ''))) return callback(null, true);
        if (/^https?:\/\/localhost(:\d+)?$/.test(origin)) return callback(null, true);
        if (/\.onrender\.com$/.test(origin)) return callback(null, true);
        return callback(null, false);
      },
      methods: ['GET', 'POST'],
    },
    pingTimeout: 25000,
    pingInterval: 10000,
    maxHttpBufferSize: 1e5,
  });

  function broadcastRoom(room: GameRoom): void {
    io.to(room.code).emit('room:update', toRoomInfo(room));
  }

  function findMemberBySocket(socketId: string): { room: GameRoom; member: RoomMemberMeta } | null {
    for (const room of rooms.values()) {
      for (const member of room.members.values()) {
        if (member.socketId === socketId) return { room, member };
      }
    }
    return null;
  }

  io.on('connection', (socket: Socket) => {
    socket.on('room:create', (payload: unknown) => {
      const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
      const token = typeof p.token === 'string' && p.token.length >= 6 ? p.token.slice(0, 48) : crypto.randomUUID();
      const code = generateRoomCode();
      const mapId = safeMapId(p.mapId);
      const matchMinutes = safeMinutes(p.matchMinutes);
      const cpuBackfill = Boolean(p.cpuBackfill);
      const cpuDifficulty = safeDifficulty(p.cpuDifficulty);
      const weaponId = safeWeaponId(p.weaponId);
      const name = safeName(p.playerName);
      const playerId = `p_${crypto.randomBytes(4).toString('hex')}`;

      const sim = new GameSimulation(mapId, matchMinutes, false);
      const room: GameRoom = {
        code,
        hostId: playerId,
        mapId,
        matchMinutes,
        cpuBackfill,
        cpuDifficulty,
        phase: 'lobby',
        members: new Map(),
        sim,
        lastActivity: Date.now(),
        lastTickBroadcast: 0,
      };
      room.members.set(token, {
        playerId,
        token,
        socketId: socket.id,
        name,
        weaponId,
        colorIndex: 0,
      });
      rooms.set(code, room);
      void socket.join(code);
      socket.emit('room:joined', { playerId, room: toRoomInfo(room) });
      broadcastRoom(room);
    });

    socket.on('room:join', (payload: unknown) => {
      const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
      const code = safeCode(p.code);
      const room = rooms.get(code);
      if (!room) {
        socket.emit('room:error', 'ルームが見つかりません。コードを確認してください。');
        return;
      }
      if (room.members.size >= CONSTANTS.MAX_PLAYERS) {
        socket.emit('room:error', 'このルームは満員（最大8人）です。');
        return;
      }
      const token = typeof p.token === 'string' && p.token.length >= 6 ? p.token.slice(0, 48) : crypto.randomUUID();
      const weaponId = safeWeaponId(p.weaponId);
      const name = safeName(p.playerName);

      let member = room.members.get(token);
      if (member) {
        member.socketId = socket.id;
        member.name = name;
        member.weaponId = weaponId;
      } else {
        const playerId = `p_${crypto.randomBytes(4).toString('hex')}`;
        member = {
          playerId,
          token,
          socketId: socket.id,
          name,
          weaponId,
          colorIndex: room.members.size,
        };
        room.members.set(token, member);
        if (room.phase === 'playing') {
          room.sim.addPlayer({
            id: playerId,
            name,
            isBot: false,
            weaponId,
            colorIndex: member.colorIndex,
          });
        }
      }
      room.lastActivity = Date.now();
      void socket.join(code);
      socket.emit('room:joined', { playerId: member.playerId, room: toRoomInfo(room) });
      broadcastRoom(room);
    });

    socket.on('room:reconnect', (payload: unknown) => {
      const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
      const code = safeCode(p.code);
      const token = typeof p.token === 'string' ? p.token : '';
      const room = rooms.get(code);
      if (!room || !token) return;
      const member = room.members.get(token);
      if (!member) return;
      member.socketId = socket.id;
      room.lastActivity = Date.now();
      void socket.join(code);
      socket.emit('room:joined', { playerId: member.playerId, room: toRoomInfo(room) });
      if (room.phase === 'playing') {
        socket.emit('game:snapshot', room.sim.getSnapshot(false));
      }
    });

    socket.on('room:config', (payload: unknown) => {
      const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
      const found = findMemberBySocket(socket.id);
      if (!found) return;
      const { room, member } = found;
      if (p.weaponId) member.weaponId = safeWeaponId(p.weaponId);
      if (room.hostId === member.playerId && room.phase === 'lobby') {
        if (p.mapId) room.mapId = safeMapId(p.mapId);
        if (p.matchMinutes) room.matchMinutes = safeMinutes(p.matchMinutes);
        if (typeof p.cpuBackfill === 'boolean') room.cpuBackfill = p.cpuBackfill;
        if (p.cpuDifficulty) room.cpuDifficulty = safeDifficulty(p.cpuDifficulty);
      }
      room.lastActivity = Date.now();
      broadcastRoom(room);
    });

    socket.on('room:start', () => {
      const found = findMemberBySocket(socket.id);
      if (!found) return;
      const { room, member } = found;
      if (room.hostId !== member.playerId) return;

      room.phase = 'playing';
      room.sim = new GameSimulation(room.mapId, room.matchMinutes, false);
      for (const m of room.members.values()) {
        room.sim.addPlayer({
          id: m.playerId,
          name: m.name,
          isBot: false,
          weaponId: m.weaponId,
          colorIndex: m.colorIndex,
        });
      }
      if (room.cpuBackfill) {
        const target = Math.min(CONSTANTS.MAX_PLAYERS, Math.max(4, room.members.size + 2));
        room.sim.fillBots(target, room.cpuDifficulty);
      }
      room.lastActivity = Date.now();
      broadcastRoom(room);
      io.to(room.code).emit('game:snapshot', room.sim.getSnapshot(false));
    });

    socket.on('player:input', (payload: unknown) => {
      const found = findMemberBySocket(socket.id);
      if (!found || found.room.phase !== 'playing') return;
      const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
      const inp = sanitizeInput(p.input);
      found.room.sim.setInput(found.member.playerId, inp);
      found.room.lastActivity = Date.now();
    });

    socket.on('room:leave', () => {
      const found = findMemberBySocket(socket.id);
      if (!found) return;
      const { room, member } = found;
      void socket.leave(room.code);
      room.members.delete(member.token);
      room.sim.removePlayer(member.playerId);
      if (room.members.size === 0) {
        rooms.delete(room.code);
      } else {
        if (room.hostId === member.playerId) {
          const next = room.members.values().next().value;
          if (next) room.hostId = next.playerId;
        }
        broadcastRoom(room);
      }
    });

    socket.on('disconnect', () => {
      const found = findMemberBySocket(socket.id);
      if (!found) return;
      found.member.socketId = null;
      // Keep member reserved for 25s for seamless reconnection
      const { room, member } = found;
      setTimeout(() => {
        if (member.socketId === null && room.members.has(member.token)) {
          room.members.delete(member.token);
          room.sim.removePlayer(member.playerId);
          if (room.members.size === 0) rooms.delete(room.code);
          else broadcastRoom(room);
        }
      }, 25000);
    });
  });

  // Authoritative server physics loop (30 Hz sim, 20 Hz snapshot broadcast)
  const SERVER_DT = 1 / 30;
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      if (now - room.lastActivity > 15 * 60 * 1000 && room.members.size === 0) {
        rooms.delete(code);
        continue;
      }
      if (room.phase !== 'playing') continue;
      room.sim.step(SERVER_DT, false);
      if (room.sim.phase === 'results') {
        room.phase = 'results';
        io.to(code).emit('game:snapshot', room.sim.getSnapshot(true));
        broadcastRoom(room);
        continue;
      }
      if (now - room.lastTickBroadcast >= 50) {
        room.lastTickBroadcast = now;
        io.to(code).emit('game:snapshot', room.sim.getSnapshot(true));
      }
    }
  }, Math.round(SERVER_DT * 1000));

  // Vite middleware in dev, static dist in prod
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`DIMENSION GUNNERS server running on http://localhost:${port}`);
  });

  const shutdown = () => {
    io.close(() => {
      server.close(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

void startServer();
