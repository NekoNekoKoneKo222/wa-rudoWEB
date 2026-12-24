import {
  GimmickRuntimeState,
  InkType,
  InputPacket,
  MAX_RAGDOLL_NODES,
  PlayerSim,
  PlayerState,
  Team,
} from './types';
import { DirtyCellRecord } from './physics';

// Binary packet message IDs (ultra compact WebSocket framing)
export const MSG_INPUT = 1;
export const MSG_SNAPSHOT = 2;
export const MSG_INK_DELTA = 3;
export const MSG_PING = 4;
export const MSG_PONG = 5;
export const MSG_GIMMICK_SYNC = 6;

export interface DecodedPlayerSnapshot {
  slot: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  hp: number;
  ink: number;
  state: PlayerState;
  lastSeq: number;
  comboCount: number;
  kos: number;
  grounded: boolean;
  inkDive: boolean;
  ropeActive: boolean;
  ropeAnchorX: number;
  ropeAnchorY: number;
  ropeLen: number;
  surfing: boolean;
  grabbing: boolean;
  ragdollNodes?: Array<{ x: number; y: number }>;
}

export interface DecodedGimmickState {
  idx: number;
  angle: number;
  broken: boolean;
  compression: number;
}

export interface DecodedWorldSnapshot {
  tick: number;
  timeLeft: number;
  orangeDom: number;
  blueDom: number;
  domProgress: number;
  domOwner: Team;
  players: DecodedPlayerSnapshot[];
}

export function encodeInputPacket(input: InputPacket): ArrayBuffer {
  const buf = new ArrayBuffer(19);
  const dv = new DataView(buf);
  dv.setUint8(0, MSG_INPUT);
  dv.setUint32(1, input.seq, true);
  dv.setUint32(5, Math.floor(input.timestamp) >>> 0, true);
  dv.setInt16(9, Math.round(Math.max(-1, Math.min(1, input.moveX)) * 32767), true);
  dv.setInt16(11, Math.round(Math.max(-1, Math.min(1, input.moveY)) * 32767), true);
  dv.setInt16(13, Math.round((input.aimAngle / Math.PI) * 32767), true);
  dv.setUint16(15, input.buttons & 0xffff, true);
  return buf;
}

export function decodeInputPacket(buf: ArrayBuffer): InputPacket | null {
  if (buf.byteLength < 17) return null;
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== MSG_INPUT) return null;
  return {
    seq: dv.getUint32(1, true),
    timestamp: dv.getUint32(5, true),
    moveX: dv.getInt16(9, true) / 32767,
    moveY: dv.getInt16(11, true) / 32767,
    aimAngle: (dv.getInt16(13, true) / 32767) * Math.PI,
    buttons: dv.getUint16(15, true),
  };
}

export function encodeWorldSnapshot(
  tick: number,
  timeLeft: number,
  orangeDom: number,
  blueDom: number,
  domProgress: number,
  domOwner: Team,
  players: PlayerSim[]
): ArrayBuffer {
  // Calculate exact packet byte size
  let size = 1 + 4 + 2 + 2 + 2 + 1 + 1 + 1;
  for (const p of players) {
    size += 24;
    if (p.ropeActive) size += 6; // anchorX, anchorY, len (uint16 x 3)
    if (p.state === PlayerState.RAGDOLL) {
      size += MAX_RAGDOLL_NODES * 4; // quantized uint16 x/y pairs
    }
  }
  const buf = new ArrayBuffer(size);
  const dv = new DataView(buf);
  let off = 0;
  dv.setUint8(off, MSG_SNAPSHOT); off += 1;
  dv.setUint32(off, tick, true); off += 4;
  dv.setUint16(off, Math.max(0, Math.round(timeLeft * 10)), true); off += 2;
  dv.setUint16(off, Math.max(0, Math.round(orangeDom * 10)), true); off += 2;
  dv.setUint16(off, Math.max(0, Math.round(blueDom * 10)), true); off += 2;
  dv.setInt8(off, Math.max(-100, Math.min(100, Math.round(domProgress)))); off += 1;
  dv.setUint8(off, domOwner); off += 1;
  dv.setUint8(off, players.length); off += 1;

  for (const p of players) {
    const flags =
      (p.state & 0x07) |
      (p.grounded ? 8 : 0) |
      (p.inkDive ? 16 : 0) |
      (p.ropeActive ? 32 : 0) |
      (p.surfing ? 64 : 0) |
      (p.grabTargetId ? 128 : 0);
    dv.setUint8(off, p.slot); off += 1;
    dv.setUint8(off, flags); off += 1;
    dv.setUint16(off, Math.max(0, Math.min(65535, Math.round(p.x * 10))), true); off += 2;
    dv.setUint16(off, Math.max(0, Math.min(65535, Math.round(p.y * 10))), true); off += 2;
    dv.setInt16(off, Math.max(-32767, Math.min(32767, Math.round(p.vx * 8))), true); off += 2;
    dv.setInt16(off, Math.max(-32767, Math.min(32767, Math.round(p.vy * 8))), true); off += 2;
    dv.setInt16(off, Math.round((p.aimAngle / Math.PI) * 32767), true); off += 2;
    dv.setUint8(off, Math.max(0, Math.min(255, Math.round(p.hp)))); off += 1;
    dv.setUint8(off, Math.max(0, Math.min(255, Math.round(p.ink)))); off += 1;
    dv.setUint32(off, p.lastProcessedSeq, true); off += 4;
    dv.setUint8(off, Math.min(255, p.comboCount)); off += 1;
    dv.setUint8(off, Math.min(255, p.kos)); off += 1;
    // Reserved alignment bytes (2 bytes)
    dv.setUint16(off, 0, true); off += 2;

    if (p.ropeActive) {
      dv.setUint16(off, Math.max(0, Math.min(65535, Math.round(p.ropeAnchorX * 10))), true); off += 2;
      dv.setUint16(off, Math.max(0, Math.min(65535, Math.round(p.ropeAnchorY * 10))), true); off += 2;
      dv.setUint16(off, Math.max(0, Math.min(65535, Math.round(p.ropeLen * 10))), true); off += 2;
    }

    if (p.state === PlayerState.RAGDOLL) {
      for (let i = 0; i < MAX_RAGDOLL_NODES; i++) {
        const n = p.ragdollNodes[i];
        dv.setUint16(off, Math.max(0, Math.min(65535, Math.round((n?.x ?? p.x) * 10))), true); off += 2;
        dv.setUint16(off, Math.max(0, Math.min(65535, Math.round((n?.y ?? p.y) * 10))), true); off += 2;
      }
    }
  }
  return buf;
}

export function decodeWorldSnapshot(buf: ArrayBuffer): DecodedWorldSnapshot | null {
  if (buf.byteLength < 14) return null;
  const dv = new DataView(buf);
  let off = 0;
  if (dv.getUint8(off) !== MSG_SNAPSHOT) return null;
  off += 1;
  const tick = dv.getUint32(off, true); off += 4;
  const timeLeft = dv.getUint16(off, true) / 10; off += 2;
  const orangeDom = dv.getUint16(off, true) / 10; off += 2;
  const blueDom = dv.getUint16(off, true) / 10; off += 2;
  const domProgress = dv.getInt8(off); off += 1;
  const domOwner = dv.getUint8(off) as Team; off += 1;
  const count = dv.getUint8(off); off += 1;

  const players: DecodedPlayerSnapshot[] = [];
  for (let i = 0; i < count; i++) {
    if (off + 24 > buf.byteLength) break;
    const slot = dv.getUint8(off); off += 1;
    const flags = dv.getUint8(off); off += 1;
    const state = (flags & 0x07) as PlayerState;
    const grounded = Boolean(flags & 8);
    const inkDive = Boolean(flags & 16);
    const ropeActive = Boolean(flags & 32);
    const surfing = Boolean(flags & 64);
    const grabbing = Boolean(flags & 128);
    const x = dv.getUint16(off, true) / 10; off += 2;
    const y = dv.getUint16(off, true) / 10; off += 2;
    const vx = dv.getInt16(off, true) / 8; off += 2;
    const vy = dv.getInt16(off, true) / 8; off += 2;
    const aimAngle = (dv.getInt16(off, true) / 32767) * Math.PI; off += 2;
    const hp = dv.getUint8(off); off += 1;
    const ink = dv.getUint8(off); off += 1;
    const lastSeq = dv.getUint32(off, true); off += 4;
    const comboCount = dv.getUint8(off); off += 1;
    const kos = dv.getUint8(off); off += 1;
    off += 2;

    let ropeAnchorX = 0;
    let ropeAnchorY = 0;
    let ropeLen = 0;
    if (ropeActive && off + 6 <= buf.byteLength) {
      ropeAnchorX = dv.getUint16(off, true) / 10; off += 2;
      ropeAnchorY = dv.getUint16(off, true) / 10; off += 2;
      ropeLen = dv.getUint16(off, true) / 10; off += 2;
    }

    let ragdollNodes: Array<{ x: number; y: number }> | undefined;
    if (state === PlayerState.RAGDOLL && off + MAX_RAGDOLL_NODES * 4 <= buf.byteLength) {
      ragdollNodes = [];
      for (let k = 0; k < MAX_RAGDOLL_NODES; k++) {
        const nx = dv.getUint16(off, true) / 10; off += 2;
        const ny = dv.getUint16(off, true) / 10; off += 2;
        ragdollNodes.push({ x: nx, y: ny });
      }
    }

    players.push({
      slot, x, y, vx, vy, aimAngle, hp, ink, state, lastSeq, comboCount, kos,
      grounded, inkDive, ropeActive, ropeAnchorX, ropeAnchorY, ropeLen, surfing, grabbing, ragdollNodes,
    });
  }
  return { tick, timeLeft, orangeDom, blueDom, domProgress, domOwner, players };
}

export function encodeGimmickStates(states: GimmickRuntimeState[]): ArrayBuffer {
  const capped = states.length > 64 ? states.slice(0, 64) : states;
  const buf = new ArrayBuffer(2 + capped.length * 5);
  const dv = new DataView(buf);
  dv.setUint8(0, MSG_GIMMICK_SYNC);
  dv.setUint8(1, capped.length);
  let off = 2;
  for (let i = 0; i < capped.length; i++) {
    const s = capped[i];
    dv.setUint8(off, i); off += 1;
    dv.setInt16(off, Math.max(-32767, Math.min(32767, Math.round(s.angle * 500))), true); off += 2;
    dv.setUint8(off, s.broken ? 1 : 0); off += 1;
    dv.setUint8(off, Math.max(0, Math.min(255, Math.round(s.compression * 255)))); off += 1;
  }
  return buf;
}

export function decodeGimmickStates(buf: ArrayBuffer): DecodedGimmickState[] {
  if (buf.byteLength < 2) return [];
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== MSG_GIMMICK_SYNC) return [];
  const count = dv.getUint8(1);
  const out: DecodedGimmickState[] = [];
  let off = 2;
  for (let i = 0; i < count; i++) {
    if (off + 5 > buf.byteLength) break;
    const idx = dv.getUint8(off); off += 1;
    const angle = dv.getInt16(off, true) / 500; off += 2;
    const broken = dv.getUint8(off) !== 0; off += 1;
    const compression = dv.getUint8(off) / 255; off += 1;
    out.push({ idx, angle, broken, compression });
  }
  return out;
}

export function encodeInkDeltas(deltas: DirtyCellRecord[]): ArrayBuffer {
  // Each cell delta is just 4 bytes: uint16 id + uint8 (owner:2 | inkType:4 | flow:2) + uint8 amount
  const capped = deltas.length > 512 ? deltas.slice(0, 512) : deltas;
  const buf = new ArrayBuffer(3 + capped.length * 4);
  const dv = new DataView(buf);
  dv.setUint8(0, MSG_INK_DELTA);
  dv.setUint16(1, capped.length, true);
  let off = 3;
  for (const d of capped) {
    dv.setUint16(off, d.id, true);
    const flowBits = d.flowDir < 0 ? 1 : (d.flowDir > 0 ? 2 : 0);
    const packed = (d.owner & 0x03) | ((d.inkType & 0x0f) << 2) | (flowBits << 6);
    dv.setUint8(off + 2, packed);
    dv.setUint8(off + 3, Math.max(0, Math.min(255, Math.round(d.amount * 255))));
    off += 4;
  }
  return buf;
}

export function decodeInkDeltas(buf: ArrayBuffer): DirtyCellRecord[] {
  if (buf.byteLength < 3) return [];
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== MSG_INK_DELTA) return [];
  const count = dv.getUint16(1, true);
  const out: DirtyCellRecord[] = [];
  let off = 3;
  for (let i = 0; i < count; i++) {
    if (off + 4 > buf.byteLength) break;
    const id = dv.getUint16(off, true);
    const packed = dv.getUint8(off + 2);
    const owner = (packed & 0x03) as Team;
    const inkType = ((packed >> 2) & 0x0f) as InkType;
    const flowBits = (packed >> 6) & 0x03;
    const flowDir = flowBits === 1 ? -1 : (flowBits === 2 ? 1 : 0);
    const amount = dv.getUint8(off + 3) / 255;
    out.push({ id, owner, inkType, flowDir, amount });
    off += 4;
  }
  return out;
}

export function encodePing(clientTimeMs: number): ArrayBuffer {
  const buf = new ArrayBuffer(5);
  const dv = new DataView(buf);
  dv.setUint8(0, MSG_PING);
  dv.setUint32(1, Math.floor(clientTimeMs) >>> 0, true);
  return buf;
}

export function encodePong(clientTimeMs: number, serverTimeMs: number): ArrayBuffer {
  const buf = new ArrayBuffer(9);
  const dv = new DataView(buf);
  dv.setUint8(0, MSG_PONG);
  dv.setUint32(1, Math.floor(clientTimeMs) >>> 0, true);
  dv.setUint32(5, Math.floor(serverTimeMs) >>> 0, true);
  return buf;
}

export function decodePong(buf: ArrayBuffer): { clientTime: number; serverTime: number } | null {
  if (buf.byteLength < 9) return null;
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== MSG_PONG) return null;
  return {
    clientTime: dv.getUint32(1, true),
    serverTime: dv.getUint32(5, true),
  };
}
