import {
  DRAWING_TYPE_INFO,
  DrawingType,
  MapId,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  PlayerState,
  Vec2,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './types';
import { MAPS } from './maps';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function distSq(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function pointToSegmentDistSq(p: Vec2, a: Vec2, b: Vec2): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const wx = p.x - a.x;
  const wy = p.y - a.y;
  const c1 = wx * vx + wy * vy;
  if (c1 <= 0) return distSq(p, a);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return distSq(p, b);
  const t = c1 / c2;
  const px = a.x + t * vx;
  const py = a.y + t * vy;
  return (p.x - px) ** 2 + (p.y - py) ** 2;
}

export function pointToSegmentDist(p: Vec2, a: Vec2, b: Vec2): number {
  return Math.sqrt(pointToSegmentDistSq(p, a, b));
}

export function closestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return { x: a.x, y: a.y };
  const t = clamp(((p.x - a.x) * vx + (p.y - a.y) * vy) / lenSq, 0, 1);
  return { x: a.x + t * vx, y: a.y + t * vy };
}

/**
 * Ramer-Douglas-Peucker polyline simplification to keep collision segments lightweight.
 */
export function simplifyRDP(points: Vec2[], epsilon = 9): Vec2[] {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let index = 0;
  const first = points[0];
  const last = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i++) {
    const d = pointToSegmentDist(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyRDP(points.slice(0, index + 1), epsilon);
    const right = simplifyRDP(points.slice(index), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [first, last];
}

export function polylineLength(points: Vec2[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += dist(points[i - 1], points[i]);
  }
  return total;
}

export function computeChalkCost(length: number, type: DrawingType): number {
  const info = DRAWING_TYPE_INFO[type];
  // ~100 chalk draws a 700px standard line, reasonable tactical cost
  const raw = (length / 9.5) * info.costMult;
  return clamp(Math.round(raw * 10) / 10, 4, 100);
}

export function sanitizePoints(rawPoints: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (const pt of rawPoints) {
    if (typeof pt?.x !== 'number' || typeof pt?.y !== 'number') continue;
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
    const x = clamp(pt.x, 56, WORLD_WIDTH - 56);
    const y = clamp(pt.y, 56, WORLD_HEIGHT - 86);
    if (out.length === 0 || distSq(out[out.length - 1], { x, y }) >= 14 * 14) {
      out.push({ x, y });
    }
    if (out.length >= 48) break;
  }
  return out;
}

export function capPolylineLength(points: Vec2[], maxLength = 420): Vec2[] {
  if (points.length <= 1) return points;
  const result: Vec2[] = [points[0]];
  let accum = 0;
  for (let i = 1; i < points.length; i++) {
    const segLen = dist(points[i - 1], points[i]);
    if (accum + segLen <= maxLength) {
      result.push(points[i]);
      accum += segLen;
    } else {
      const remain = maxLength - accum;
      if (remain > 4 && segLen > 0) {
        const t = remain / segLen;
        result.push({
          x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
          y: points[i - 1].y + (points[i].y - points[i - 1].y) * t,
        });
      }
      break;
    }
  }
  return result;
}

export function isClosedEnclosure(points: Vec2[]): boolean {
  if (points.length < 4) return false;
  const first = points[0];
  const last = points[points.length - 1];
  const gap = dist(first, last);
  const len = polylineLength(points);
  return gap < 56 && len > 180;
}

export interface DrawValidationResult {
  valid: boolean;
  reason?: string;
  points: Vec2[];
  length: number;
  cost: number;
}

export function validateDrawing(
  ownerId: string,
  ownerChalk: number,
  type: DrawingType,
  rawPoints: Vec2[],
  mapId: MapId,
  players: PlayerState[]
): DrawValidationResult {
  const cleaned = sanitizePoints(rawPoints);
  if (cleaned.length < 2) {
    return { valid: false, reason: '線が短すぎます', points: [], length: 0, cost: 0 };
  }

  let simplified = simplifyRDP(cleaned, 10);
  if (simplified.length < 2) {
    simplified = [cleaned[0], cleaned[cleaned.length - 1]];
  }
  // Keep max 16 segments for lightweight physics across all devices
  if (simplified.length > 17) {
    simplified = simplifyRDP(cleaned, 20).slice(0, 17);
  }

  // Prevent fully sealed enclosure structures before trimming length
  if (isClosedEnclosure(simplified) || isClosedEnclosure(cleaned)) {
    return { valid: false, reason: '密閉構造は禁止です', points: [], length: polylineLength(simplified), cost: 0 };
  }

  const capped = capPolylineLength(simplified, 440);
  const length = polylineLength(capped);
  if (length < 26) {
    return { valid: false, reason: 'もう少し長く描いてください', points: [], length: 0, cost: 0 };
  }

  // Check chalk cost
  const cost = computeChalkCost(length, type);
  if (cost > ownerChalk + 0.01) {
    return { valid: false, reason: 'チョークが足りません', points: [], length, cost };
  }

  // Prevent drawing inside enemy hitbox
  for (const p of players) {
    if (!p.alive || p.id === ownerId) continue;
    const center = { x: p.x, y: p.y };
    const hitR = Math.max(PLAYER_WIDTH, PLAYER_HEIGHT * 0.44);
    for (let i = 1; i < capped.length; i++) {
      if (pointToSegmentDistSq(center, capped[i - 1], capped[i]) < hitR * hitR) {
        return { valid: false, reason: '敵の内部には描けません', points: [], length, cost };
      }
    }
  }

  // Prevent blocking spawn points directly
  const mapDef = MAPS[mapId];
  for (const sp of mapDef.spawns) {
    for (let i = 1; i < capped.length; i++) {
      if (pointToSegmentDistSq(sp, capped[i - 1], capped[i]) < 34 * 34) {
        return { valid: false, reason: 'スポーン地点は塞げません', points: [], length, cost };
      }
    }
  }

  return {
    valid: true,
    points: capped.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 })),
    length: Math.round(length),
    cost,
  };
}

export function sanitizePlayerName(name: unknown): string {
  if (typeof name !== 'string') return 'PLAYER';
  const cleaned = name.replace(/[\r\n\t<>]/g, '').trim().slice(0, 14);
  return cleaned.length > 0 ? cleaned : 'PLAYER';
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function segmentIntersectsCircle(a: Vec2, b: Vec2, center: Vec2, r: number): boolean {
  return pointToSegmentDistSq(center, a, b) <= r * r;
}
