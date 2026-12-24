import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  Difficulty,
  FIXED_DT,
  GameModeId,
  InkType,
  InputPacket,
  LobbyMember,
  MapId,
  RoomConfig,
  SNAPSHOT_INTERVAL_MS,
  Team,
  WeaponId,
} from './src/shared/types';
import { createPlayerSim, DirtyCellRecord, PaintPhysicsWorld } from './src/shared/physics';
import { generateBotInput } from './src/shared/ai';
import {
  decodeInputPacket,
  encodeGimmickStates,
  encodeInkDeltas,
  encodePong,
  encodeWorldSnapshot,
  MSG_INPUT,
  MSG_PING,
} from './src/shared/protocol';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_BUFFER_BYTES = 64 * 1024; // Drop stale movement snapshots if client socket congested
const RECONNECT_GRACE_MS = 30_000;

interface ConnectedClient {
  id: string;
  token: string;
  name: string;
  ws: WebSocket | null;
  roomCode: string | null;
  disconnectedAt: number | null;
  lastPingMs: number;
  lastInputAt: number;
  latestInput: InputPacket | null;
  inputSeqSeen: number;
}

class GameRoom {
  code: string;
  hostId: string;
  phase: 'LOBBY' | 'PLAYING' | 'RESULTS' = 'LOBBY';
  config: RoomConfig = {
    mode: GameModeId.TURF_PHYSICS,
    map: MapId.PAINT_FACTORY,
    botDifficulty: Difficulty.NORMAL,
    botCount: 2,
  };
  world: PaintPhysicsWorld;
  clients = new Map<string, ConnectedClient>();
  memberMeta = new Map<string, {
    slot: number;
    name: string;
    team: Team;
    weapon: WeaponId;
    inkType: InkType;
    ready: boolean;
  }>();
  lastBroadcastAt = 0;
  accumulator = 0;
  lastTickAt = Date.now();
  nextSlot = 0;

  constructor(code: string, hostId: string) {
    this.code = code;
    this.hostId = hostId;
    this.world = new PaintPhysicsWorld(this.config.map, this.config.mode);
  }

  addClient(client: ConnectedClient): void {
    this.clients.set(client.id, client);
    client.roomCode = this.code;
    client.disconnectedAt = null;
    if (!this.memberMeta.has(client.id)) {
      const slot = this.nextSlot++;
      const team = slot % 2 === 0 ? Team.ORANGE : Team.BLUE;
      this.memberMeta.set(client.id, {
        slot,
        name: client.name,
        team,
        weapon: WeaponId.PAINT_PISTOL,
        inkType: InkType.NORMAL,
        ready: false,
      });
    }
    this.broadcastLobby();

    // If joining/reconnecting mid-match, send immediate full ink snapshot + match start
    if (this.phase === 'PLAYING' && client.ws && client.ws.readyState === WebSocket.OPEN) {
      this.sendJson(client.ws, {
        type: 'MATCH_START',
        config: this.config,
        members: this.getLobbyMembers(),
        countdown: this.world.countdown,
      });
      const fullInk: DirtyCellRecord[] = this.world.cells
        .filter(c => c.owner !== Team.NEUTRAL)
        .map(c => ({ id: c.id, owner: c.owner, amount: c.amount, inkType: c.inkType, flowDir: c.flowDir }));
      if (fullInk.length > 0) {
        client.ws.send(encodeInkDeltas(fullInk));
      }
      if (this.world.gimmickStates.length > 0) {
        client.ws.send(encodeGimmickStates(this.world.gimmickStates));
      }
    }
  }

  removeClientHard(clientId: string): void {
    this.clients.delete(clientId);
    this.memberMeta.delete(clientId);
    if (this.hostId === clientId) {
      const next = this.clients.keys().next().value;
      if (next) this.hostId = next;
    }
    this.broadcastLobby();
  }

  getLobbyMembers(): LobbyMember[] {
    const out: LobbyMember[] = [];
    for (const [id, meta] of this.memberMeta.entries()) {
      const c = this.clients.get(id);
      out.push({
        id,
        slot: meta.slot,
        name: meta.name,
        team: meta.team,
        weapon: meta.weapon,
        inkType: meta.inkType,
        isBot: false,
        difficulty: this.config.botDifficulty,
        ready: meta.ready,
        connected: Boolean(c && c.ws && c.ws.readyState === WebSocket.OPEN),
        ping: c?.lastPingMs ?? 0,
      });
    }
    // Fill remaining slots with previewed CPU bots in lobby
    let botIdx = 1;
    for (let i = 0; i < this.config.botCount && out.length < 4; i++) {
      const orangeCount = out.filter(m => m.team === Team.ORANGE).length;
      const blueCount = out.filter(m => m.team === Team.BLUE).length;
      const team = orangeCount <= blueCount ? Team.ORANGE : Team.BLUE;
      out.push({
        id: `bot_${i}`,
        slot: 10 + i,
        name: `CPU-${botIdx++}`,
        team,
        weapon: ((i * 2 + 1) % 16) as WeaponId,
        inkType: ((i * 3 + 1) % 13) as InkType,
        isBot: true,
        difficulty: this.config.botDifficulty,
        ready: true,
        connected: true,
        ping: 0,
      });
    }
    return out;
  }

  startMatch(): void {
    this.phase = 'PLAYING';
    this.world.resetWorld(this.config.map, this.config.mode);
    this.world.countdown = 3.0;
    this.world.players = [];
    const members = this.getLobbyMembers();

    members.forEach((m, idx) => {
      const spawns = m.team === Team.ORANGE ? this.world.map.spawns.orange : this.world.map.spawns.blue;
      const sp = spawns[idx % spawns.length];
      this.world.players.push(
        createPlayerSim(m.id, m.slot, m.name, m.team, m.weapon, m.inkType, m.isBot, m.difficulty, sp.x, sp.y)
      );
    });

    this.broadcastJson({
      type: 'MATCH_START',
      config: this.config,
      members,
      countdown: this.world.countdown,
    });
  }

  tick(nowMs: number): void {
    // Cleanup clients past 30s reconnect grace window
    for (const [id, c] of this.clients.entries()) {
      if (c.disconnectedAt && nowMs - c.disconnectedAt > RECONNECT_GRACE_MS) {
        this.removeClientHard(id);
      }
    }

    if (this.phase !== 'PLAYING') return;

    const dtSec = Math.min(0.05, Math.max(0, (nowMs - this.lastTickAt) / 1000));
    this.lastTickAt = nowMs;
    this.accumulator += dtSec;

    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 4) {
      const inputs = new Map<string, InputPacket>();
      for (const p of this.world.players) {
        if (p.isBot) {
          inputs.set(p.id, generateBotInput(this.world, p, FIXED_DT));
        } else {
          const client = this.clients.get(p.id);
          if (client?.latestInput) {
            inputs.set(p.id, client.latestInput);
          }
        }
      }
      this.world.step(inputs, FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps++;
    }

    // Broadcast important events reliably
    if (this.world.events.length > 0) {
      const events = this.world.events.splice(0, this.world.events.length);
      this.broadcastJson({ type: 'EVENTS', events });
    }

    // End of match check
    if (this.world.matchEnded) {
      this.phase = 'RESULTS';
      this.broadcastJson({ type: 'MATCH_END', summary: this.world.buildSummary() });
      return;
    }

    // 25 Hz binary snapshot & batched ink delta broadcast
    if (nowMs - this.lastBroadcastAt >= SNAPSHOT_INTERVAL_MS) {
      this.lastBroadcastAt = nowMs;
      const turf = this.world.getTurfRatios();
      const snap = encodeWorldSnapshot(
        this.world.tick,
        this.world.timeLeft,
        this.world.orangeDomPoints,
        this.world.blueDomPoints,
        this.world.domProgress,
        this.world.domOwner,
        this.world.players
      );
      const dirty = this.world.flushDirtyCells();
      const inkBuf = dirty.length > 0 ? encodeInkDeltas(dirty) : null;
      const gimmickBuf = (this.world.gimmickStates.length > 0 && this.world.tick % 3 === 0)
        ? encodeGimmickStates(this.world.gimmickStates)
        : null;

      for (const c of this.clients.values()) {
        if (!c.ws || c.ws.readyState !== WebSocket.OPEN) continue;
        // Congestion guard: skip stale state snapshot instead of queueing backlog
        if (c.ws.bufferedAmount <= MAX_BUFFER_BYTES) {
          c.ws.send(snap);
        }
        // Always try to deliver ink deltas (tiny 4B/cell)
        if (inkBuf && c.ws.bufferedAmount <= MAX_BUFFER_BYTES * 2) {
          c.ws.send(inkBuf);
        }
        if (gimmickBuf && c.ws.bufferedAmount <= MAX_BUFFER_BYTES * 2) {
          c.ws.send(gimmickBuf);
        }
      }

      // Keep server turf metrics fresh (used internally on summaries)
      void turf;
    }
  }

  broadcastLobby(): void {
    this.broadcastJson({
      type: 'LOBBY_STATE',
      code: this.code,
      hostId: this.hostId,
      phase: this.phase,
      config: this.config,
      members: this.getLobbyMembers(),
    });
  }

  broadcastJson(payload: unknown): void {
    const str = JSON.stringify(payload);
    for (const c of this.clients.values()) {
      if (c.ws && c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(str);
      }
    }
  }

  sendJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }
}

const rooms = new Map<string, GameRoom>();
const clientsByToken = new Map<string, ConnectedClient>();

function makeCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

async function bootstrap(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'PAINT PHYSICS v1.1 PHYSICS UNLEASHED',
      rooms: rooms.size,
      clients: clientsByToken.size,
      uptime: Math.round(process.uptime()),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values()).map(r => ({
      code: r.code,
      phase: r.phase,
      players: r.clients.size,
      mode: r.config.mode,
      map: r.config.map,
    }));
    res.json({ rooms: list });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let client: ConnectedClient | null = null;

    ws.on('message', (data, isBinary) => {
      if (isBinary) {
        if (!client || !client.roomCode) return;
        const rawBuf: ArrayBuffer = data instanceof Buffer
          ? new Uint8Array(data).buffer
          : (data instanceof ArrayBuffer ? data : new Uint8Array(Buffer.concat(data as Buffer[])).buffer);
        if (rawBuf.byteLength < 1) return;
        const msgType = new DataView(rawBuf).getUint8(0);
        if (msgType === MSG_PING && rawBuf.byteLength >= 5) {
          const clientTime = new DataView(rawBuf).getUint32(1, true);
          ws.send(encodePong(clientTime, Date.now()));
          return;
        }
        if (msgType === MSG_INPUT) {
          const pkt = decodeInputPacket(rawBuf);
          if (!pkt) return;
          // Anti-cheat validation: clamp axes, reject stale/duplicate sequences
          if (pkt.seq <= client.inputSeqSeen) return;
          client.inputSeqSeen = pkt.seq;
          client.lastInputAt = Date.now();
          client.latestInput = {
            seq: pkt.seq,
            timestamp: pkt.timestamp,
            moveX: Math.max(-1, Math.min(1, Number.isFinite(pkt.moveX) ? pkt.moveX : 0)),
            moveY: Math.max(-1, Math.min(1, Number.isFinite(pkt.moveY) ? pkt.moveY : 0)),
            aimAngle: Number.isFinite(pkt.aimAngle) ? pkt.aimAngle : 0,
            buttons: pkt.buttons & 0xffff,
          };
        }
        return;
      }

      // Control JSON messages
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'HELLO') {
        const token = typeof msg.token === 'string' && msg.token.length >= 6 ? msg.token : makeId('tk');
        const name = typeof msg.name === 'string' && msg.name.trim() ? msg.name.trim().slice(0, 16) : `PLAYER`;
        const existing = clientsByToken.get(token);
        if (existing) {
          existing.ws = ws;
          existing.name = name;
          existing.disconnectedAt = null;
          client = existing;
          ws.send(JSON.stringify({ type: 'WELCOME', id: client.id, token: client.token, reconnected: Boolean(client.roomCode) }));
          if (client.roomCode) {
            const room = rooms.get(client.roomCode);
            if (room) room.addClient(client);
          }
        } else {
          client = {
            id: makeId('p'),
            token,
            name,
            ws,
            roomCode: null,
            disconnectedAt: null,
            lastPingMs: 0,
            lastInputAt: Date.now(),
            latestInput: null,
            inputSeqSeen: 0,
          };
          clientsByToken.set(token, client);
          ws.send(JSON.stringify({ type: 'WELCOME', id: client.id, token: client.token, reconnected: false }));
        }
        return;
      }

      if (!client) return;

      if (type === 'CREATE_ROOM') {
        const code = makeCode();
        const room = new GameRoom(code, client.id);
        rooms.set(code, room);
        room.addClient(client);
        return;
      }

      if (type === 'JOIN_ROOM') {
        const code = String(msg.code || '').toUpperCase().trim();
        const room = rooms.get(code);
        if (!room) {
          ws.send(JSON.stringify({ type: 'ERROR', message: `ルーム ${code} が見つかりません` }));
          return;
        }
        room.addClient(client);
        return;
      }

      if (type === 'QUICK_MATCH') {
        let target: GameRoom | undefined;
        for (const r of rooms.values()) {
          if (r.phase === 'LOBBY' && r.clients.size < 4) {
            target = r;
            break;
          }
        }
        if (!target) {
          const code = makeCode();
          target = new GameRoom(code, client.id);
          rooms.set(code, target);
        }
        target.addClient(client);
        return;
      }

      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room) return;

      if (type === 'LEAVE_ROOM') {
        room.removeClientHard(client.id);
        client.roomCode = null;
        if (room.clients.size === 0) rooms.delete(room.code);
        return;
      }

      if (type === 'UPDATE_MEMBER') {
        const meta = room.memberMeta.get(client.id);
        if (!meta) return;
        if (typeof msg.name === 'string') meta.name = msg.name.trim().slice(0, 16) || meta.name;
        if (msg.team === Team.ORANGE || msg.team === Team.BLUE) meta.team = msg.team;
        if (typeof msg.weapon === 'number' && msg.weapon >= 0 && msg.weapon <= 15) meta.weapon = msg.weapon as WeaponId;
        if (typeof msg.inkType === 'number' && msg.inkType >= 0 && msg.inkType <= 12) meta.inkType = msg.inkType as InkType;
        if (typeof msg.ready === 'boolean') meta.ready = msg.ready;
        room.broadcastLobby();
        return;
      }

      if (type === 'UPDATE_CONFIG' && room.hostId === client.id) {
        const cfg = msg.config as Partial<RoomConfig> | undefined;
        if (cfg) {
          if (cfg.mode) room.config.mode = cfg.mode;
          if (cfg.map) room.config.map = cfg.map;
          if (cfg.botDifficulty) room.config.botDifficulty = cfg.botDifficulty;
          if (typeof cfg.botCount === 'number') room.config.botCount = Math.max(0, Math.min(3, cfg.botCount));
          room.broadcastLobby();
        }
        return;
      }

      if (type === 'START_MATCH' && room.hostId === client.id) {
        room.startMatch();
        return;
      }

      if (type === 'RETURN_LOBBY' && room.hostId === client.id) {
        room.phase = 'LOBBY';
        room.broadcastLobby();
        return;
      }

      if (type === 'REPORT_PING' && typeof msg.ping === 'number') {
        client.lastPingMs = Math.max(0, Math.min(999, Math.round(msg.ping)));
        return;
      }
    });

    ws.on('close', () => {
      if (!client) return;
      client.ws = null;
      client.disconnectedAt = Date.now();
      if (client.roomCode) {
        const r = rooms.get(client.roomCode);
        if (r) r.broadcastLobby();
      }
    });
  });

  // Authoritative 60Hz master loop
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      room.tick(now);
      if (room.clients.size === 0) {
        rooms.delete(code);
      }
    }
  }, 1000 / 60);

  // Mount Vite middleware in development, static dist/ in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const altDist = path.resolve(process.cwd(), 'dist');
    const serveDir = fs.existsSync(distPath) ? distPath : altDist;
    app.use(express.static(serveDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(serveDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[PAINT PHYSICS] Server listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'prod' : 'dev'})`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
