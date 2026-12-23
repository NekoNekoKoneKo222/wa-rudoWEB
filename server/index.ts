import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { GameRoom, MemberSlot } from './gameRoom';
import { DrawRequestPayload, PlayerCustomization, PlayerInputState } from '../shared/types';
import { generateId, sanitizePlayerName } from '../shared/geometry';
import { WEAPONS } from '../shared/weapons';
import { ELEMENTS } from '../shared/elements';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createRoomCode(existing: Map<string, GameRoom>): string {
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!existing.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 7).toUpperCase();
}

export function attachSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: true,
      methods: ['GET', 'POST'],
    },
    pingInterval: 10000,
    pingTimeout: 20000,
  });

  const rooms = new Map<string, GameRoom>();
  const socketMeta = new Map<string, { roomCode: string; playerId: string; isSpectator?: boolean }>();

  // Clean up empty rooms periodically
  setInterval(() => {
    for (const [code, room] of rooms.entries()) {
      if (room.totalConnections === 0) {
        room.stopLoop();
        rooms.delete(code);
      }
    }
  }, 60_000);

  io.on('connection', (socket: Socket) => {
    const leaveCurrentRoom = () => {
      const meta = socketMeta.get(socket.id);
      if (!meta) return;
      const room = rooms.get(meta.roomCode);
      if (room) {
        socket.leave(meta.roomCode);
        if (meta.isSpectator) {
          room.removeSpectator(socket.id);
        } else {
          room.disconnectSocket(socket.id);
        }
        if (room.totalConnections === 0) {
          room.stopLoop();
          rooms.delete(meta.roomCode);
        }
      }
      socketMeta.delete(socket.id);
    };

    const sanitizeCustom = (raw: PlayerCustomization): PlayerCustomization => {
      const w = typeof raw?.weapon === 'string' && raw.weapon in WEAPONS ? raw.weapon : 'chalk_sword';
      const e0 = raw?.elements?.[0] && raw.elements[0] in ELEMENTS ? raw.elements[0] : 'red';
      const e1 = raw?.elements?.[1] && raw.elements[1] in ELEMENTS ? raw.elements[1] : 'green';
      return {
        name: sanitizePlayerName(raw?.name),
        chalkColor: typeof raw?.chalkColor === 'string' ? raw.chalkColor.slice(0, 12) : '#F2F0E6',
        hat: raw?.hat ?? 'none',
        weapon: w,
        elements: [e0, e1],
      };
    };

    socket.on('room:create', (payload: { customization: PlayerCustomization }, ack?: Function) => {
      try {
        leaveCurrentRoom();
        const custom = sanitizeCustom(payload?.customization);
        const code = createRoomCode(rooms);
        const host: MemberSlot = {
          id: generateId('p'),
          socketId: socket.id,
          token: generateId('tok'),
          name: custom.name,
          chalkColor: custom.chalkColor,
          hat: custom.hat,
          weapon: custom.weapon,
          elements: custom.elements,
          team: 0,
          ready: true,
          isCpu: false,
          connected: true,
        };
        const room = new GameRoom(code, io, host);
        rooms.set(code, room);
        socketMeta.set(socket.id, { roomCode: code, playerId: host.id });
        socket.join(code);
        ack?.({ ok: true, code, playerId: host.id, token: host.token, room: room.getRoomInfo() });
      } catch (err) {
        ack?.({ ok: false, reason: err instanceof Error ? err.message : 'ルーム作成に失敗しました' });
      }
    });

    socket.on('room:join', (payload: { code: string; customization: PlayerCustomization; token?: string }, ack?: Function) => {
      try {
        const code = String(payload?.code ?? '').trim().toUpperCase().slice(0, 8);
        const room = rooms.get(code);
        if (!room) {
          ack?.({ ok: false, reason: 'ルームが見つかりません' });
          return;
        }
        leaveCurrentRoom();
        const custom = sanitizeCustom(payload?.customization);
        const { member, reconnected } = room.addOrReconnectPlayer(socket.id, custom, payload?.token);
        socketMeta.set(socket.id, { roomCode: code, playerId: member.id });
        socket.join(code);
        ack?.({ ok: true, code, playerId: member.id, token: member.token, reconnected, room: room.getRoomInfo() });
      } catch (err) {
        ack?.({ ok: false, reason: err instanceof Error ? err.message : '参加に失敗しました' });
      }
    });

    socket.on('room:quick_match', (payload: { customization: PlayerCustomization }, ack?: Function) => {
      try {
        leaveCurrentRoom();
        const custom = sanitizeCustom(payload?.customization);
        // Find an open lobby room with space
        const openRoom = Array.from(rooms.values()).find((r) => r.phase === 'lobby' && r.humanCount < 8);
        if (openRoom) {
          const { member } = openRoom.addOrReconnectPlayer(socket.id, custom);
          socketMeta.set(socket.id, { roomCode: openRoom.code, playerId: member.id });
          socket.join(openRoom.code);
          ack?.({ ok: true, code: openRoom.code, playerId: member.id, token: member.token, room: openRoom.getRoomInfo() });
          return;
        }
        // Otherwise create a new room ready for others to join
        const code = createRoomCode(rooms);
        const host: MemberSlot = {
          id: generateId('p'),
          socketId: socket.id,
          token: generateId('tok'),
          name: custom.name,
          chalkColor: custom.chalkColor,
          hat: custom.hat,
          weapon: custom.weapon,
          elements: custom.elements,
          team: 0,
          ready: true,
          isCpu: false,
          connected: true,
        };
        const room = new GameRoom(code, io, host);
        rooms.set(code, room);
        socketMeta.set(socket.id, { roomCode: code, playerId: host.id });
        socket.join(code);
        ack?.({ ok: true, code, playerId: host.id, token: host.token, room: room.getRoomInfo() });
      } catch (err) {
        ack?.({ ok: false, reason: err instanceof Error ? err.message : 'マッチングに失敗しました' });
      }
    });

    socket.on('room:update_player', (payload: { customization?: Partial<PlayerCustomization>; ready?: boolean; team?: number }) => {
      const meta = socketMeta.get(socket.id);
      if (!meta) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      room.updatePlayerLoadout(meta.playerId, payload?.customization ?? {}, payload?.ready, payload?.team);
    });

    socket.on('room:update_settings', (payload) => {
      const meta = socketMeta.get(socket.id);
      if (!meta) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      room.updateRoomSettings(meta.playerId, payload ?? {});
    });

    socket.on('room:start', (_payload, ack?: Function) => {
      const meta = socketMeta.get(socket.id);
      if (!meta) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      const res = room.startMatch(meta.playerId);
      ack?.(res);
    });

    socket.on('room:return_lobby', () => {
      const meta = socketMeta.get(socket.id);
      if (!meta) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      room.returnToLobby(meta.playerId);
    });

    socket.on('room:list', (ack?: Function) => {
      const list = Array.from(rooms.values())
        .filter((r) => r.humanCount > 0)
        .map((r) => r.getPublicSummary());
      ack?.({ ok: true, rooms: list });
    });

    socket.on('room:spectate', (payload: { code: string }, ack?: Function) => {
      try {
        const code = String(payload?.code ?? '').trim().toUpperCase().slice(0, 8);
        const room = rooms.get(code);
        if (!room) {
          ack?.({ ok: false, reason: 'ルームが見つかりません' });
          return;
        }
        leaveCurrentRoom();
        socketMeta.set(socket.id, { roomCode: code, playerId: `spec_${socket.id}`, isSpectator: true });
        socket.join(code);
        room.addSpectator(socket.id);
        ack?.({ ok: true, code, room: room.getRoomInfo(), spectator: true });
      } catch (err) {
        ack?.({ ok: false, reason: err instanceof Error ? err.message : '観戦に参加できませんでした' });
      }
    });

    socket.on('room:leave', () => {
      leaveCurrentRoom();
    });

    socket.on('game:input', (input: PlayerInputState) => {
      const meta = socketMeta.get(socket.id);
      if (!meta || meta.isSpectator) return;
      const room = rooms.get(meta.roomCode);
      room?.handleInput(meta.playerId, input);
    });

    socket.on('game:draw', (payload: DrawRequestPayload, ack?: Function) => {
      const meta = socketMeta.get(socket.id);
      if (!meta || meta.isSpectator) {
        ack?.({ ok: false, reason: '観戦中は描画できません' });
        return;
      }
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      const res = room.handleDraw(meta.playerId, payload);
      ack?.(res);
    });

    socket.on('disconnect', () => {
      leaveCurrentRoom();
    });
  });

  return io;
}
