import {
  AsteroidMaterial,
  CustomMapAsteroid,
  CustomMapData,
  CustomMapDevice,
  DeviceGravityMode,
  DeviceGyroMode,
  DeviceType,
  DisasterKind,
  Vec2,
} from './types';
import { DEVICE_LIMITS, DEVICES_BY_TYPE } from './devices';
import { MATERIALS } from './materials';

const CUSTOM_MAPS_KEY = 'asteroid_mayhem_custom_maps_v1';

export const CUSTOM_MAP_LIMITS = {
  maxAsteroids: 100,
  maxBoundsRadius: 3200,
  minBoundsRadius: 700,
  maxMass: 500,
  minMass: 0.2,
  maxSpeed: 900,
  maxOmega: 6.0,
  maxHp: 5000,
  minHp: 10,
  maxVertices: 24,
  minVertices: 3,
  maxRadius: 480,
  minRadius: 16,
  maxStars: 4,
  maxBlackHoles: 3,
  maxSpawns: 16,
  maxDevices: DEVICE_LIMITS.maxTotalDevices,
} as const;

const VALID_MATERIALS = new Set<string>(Object.keys(MATERIALS));
const VALID_DISASTERS = new Set<string>([
  'meteor_shower',
  'solar_storm',
  'black_hole',
  'planet_collision',
  'zero_gravity',
  'new_planet',
  'moon_fall',
  'chain_collision',
  'solar_wind',
  'gravity_shift',
  'crystal_rain',
  'space_freeze',
  'second_universe',
]);

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Strict schema validator rejecting NaN/Infinity, excessive sizes, buried spawns, or arbitrary fields. */
export function validateCustomMap(raw: unknown): { ok: true; map: CustomMapData } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'マップデータの形式が不正です。' };
  }
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 32) : '';
  if (!name) return { ok: false, error: 'マップ名が必要です。' };

  const boundsRadius = isFiniteNum(obj.boundsRadius) ? obj.boundsRadius : 1600;
  if (boundsRadius < CUSTOM_MAP_LIMITS.minBoundsRadius || boundsRadius > CUSTOM_MAP_LIMITS.maxBoundsRadius) {
    return { ok: false, error: `マップサイズが上限外です (${CUSTOM_MAP_LIMITS.minBoundsRadius}〜${CUSTOM_MAP_LIMITS.maxBoundsRadius})。` };
  }

  if (!Array.isArray(obj.asteroids)) {
    return { ok: false, error: '小惑星データが見つかりません。' };
  }
  if (obj.asteroids.length > CUSTOM_MAP_LIMITS.maxAsteroids) {
    return { ok: false, error: `小惑星数が上限 (${CUSTOM_MAP_LIMITS.maxAsteroids}) を超えています。` };
  }

  const asteroids: CustomMapAsteroid[] = [];
  for (let i = 0; i < obj.asteroids.length; i++) {
    const a = obj.asteroids[i] as Record<string, unknown>;
    if (!a || typeof a !== 'object') {
      return { ok: false, error: `小惑星 #${i + 1} が不正です。` };
    }
    if (!isFiniteNum(a.x) || !isFiniteNum(a.y)) {
      return { ok: false, error: `小惑星 #${i + 1} の座標が不正です。` };
    }
    if (Math.hypot(a.x, a.y) > boundsRadius + 400) {
      return { ok: false, error: `小惑星 #${i + 1} がマップ範囲外です。` };
    }
    const radius = isFiniteNum(a.radius) ? a.radius : 80;
    if (radius < CUSTOM_MAP_LIMITS.minRadius || radius > CUSTOM_MAP_LIMITS.maxRadius) {
      return { ok: false, error: `小惑星 #${i + 1} のサイズが範囲外です。` };
    }
    const mass = isFiniteNum(a.mass) ? a.mass : Math.max(1, (radius * radius) / 1600);
    if (mass < CUSTOM_MAP_LIMITS.minMass || mass > CUSTOM_MAP_LIMITS.maxMass) {
      return { ok: false, error: `小惑星 #${i + 1} の質量が異常です。` };
    }
    const vx = isFiniteNum(a.vx) ? a.vx : 0;
    const vy = isFiniteNum(a.vy) ? a.vy : 0;
    if (Math.hypot(vx, vy) > CUSTOM_MAP_LIMITS.maxSpeed) {
      return { ok: false, error: `小惑星 #${i + 1} の初期速度が上限を超えています。` };
    }
    const omega = isFiniteNum(a.omega) ? a.omega : 0;
    if (Math.abs(omega) > CUSTOM_MAP_LIMITS.maxOmega) {
      return { ok: false, error: `小惑星 #${i + 1} の回転速度が上限を超えています。` };
    }
    const hp = isFiniteNum(a.hp) ? a.hp : 250;
    if (hp < CUSTOM_MAP_LIMITS.minHp || hp > CUSTOM_MAP_LIMITS.maxHp) {
      return { ok: false, error: `小惑星 #${i + 1} の耐久値が範囲外です。` };
    }
    const material: AsteroidMaterial =
      typeof a.material === 'string' && VALID_MATERIALS.has(a.material)
        ? (a.material as AsteroidMaterial)
        : 'rock';

    let localVertices: Vec2[] | undefined;
    if (Array.isArray(a.localVertices)) {
      if (a.localVertices.length < CUSTOM_MAP_LIMITS.minVertices || a.localVertices.length > CUSTOM_MAP_LIMITS.maxVertices) {
        return { ok: false, error: `小惑星 #${i + 1} の頂点数が範囲外です。` };
      }
      localVertices = [];
      for (const v of a.localVertices) {
        const pt = v as Record<string, unknown>;
        if (!isFiniteNum(pt?.x) || !isFiniteNum(pt?.y)) {
          return { ok: false, error: `小惑星 #${i + 1} の頂点座標が不正です。` };
        }
        if (Math.hypot(pt.x, pt.y) > CUSTOM_MAP_LIMITS.maxRadius * 1.4) {
          return { ok: false, error: `小惑星 #${i + 1} の頂点が大きすぎます。` };
        }
        localVertices.push({ x: pt.x, y: pt.y });
      }
    }

    asteroids.push({
      id: typeof a.id === 'string' ? a.id.slice(0, 32) : `cm_a_${i}`,
      x: a.x,
      y: a.y,
      radius,
      sides: isFiniteNum(a.sides) ? Math.max(3, Math.min(20, Math.round(a.sides))) : 7,
      angle: isFiniteNum(a.angle) ? a.angle : 0,
      omega,
      vx,
      vy,
      mass,
      hp,
      maxHp: isFiniteNum(a.maxHp) ? Math.max(hp, Math.min(CUSTOM_MAP_LIMITS.maxHp, a.maxHp)) : hp,
      friction: isFiniteNum(a.friction) ? Math.max(0.05, Math.min(1, a.friction)) : MATERIALS[material].friction,
      restitution: isFiniteNum(a.restitution) ? Math.max(0.1, Math.min(1.6, a.restitution)) : MATERIALS[material].restitution,
      material,
      breakable: a.breakable !== false,
      attachable: a.attachable !== false,
      frozen: Boolean(a.frozen),
      isHollow: Boolean(a.isHollow),
      localVertices,
    });
  }

  // Validate spawns exist and are NOT buried inside any solid asteroid
  if (!Array.isArray(obj.spawns) || obj.spawns.length === 0) {
    return { ok: false, error: 'リスポーン地点が1つ以上必要です。' };
  }
  const spawns: Vec2[] = [];
  for (let i = 0; i < Math.min(CUSTOM_MAP_LIMITS.maxSpawns, obj.spawns.length); i++) {
    const sp = obj.spawns[i] as Record<string, unknown>;
    if (!isFiniteNum(sp?.x) || !isFiniteNum(sp?.y)) {
      return { ok: false, error: `リスポーン地点 #${i + 1} が不正です。` };
    }
    if (Math.hypot(sp.x, sp.y) > boundsRadius - 40) {
      return { ok: false, error: `リスポーン地点 #${i + 1} が場外に近すぎます。` };
    }
    for (const ast of asteroids) {
      if (ast.isHollow) continue;
      if (Math.hypot(sp.x - ast.x, sp.y - ast.y) < ast.radius * 0.72) {
        return { ok: false, error: `リスポーン地点 #${i + 1} が小惑星の内部に埋まっています。` };
      }
    }
    spawns.push({ x: sp.x, y: sp.y });
  }

  const stars = Array.isArray(obj.stars)
    ? obj.stars
        .slice(0, CUSTOM_MAP_LIMITS.maxStars)
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s, idx) => ({
          id: typeof s.id === 'string' ? s.id.slice(0, 24) : `star_${idx}`,
          x: isFiniteNum(s.x) ? s.x : 0,
          y: isFiniteNum(s.y) ? s.y : -900,
          radius: isFiniteNum(s.radius) ? Math.max(30, Math.min(260, s.radius)) : 95,
          intensity: isFiniteNum(s.intensity) ? Math.max(0.2, Math.min(2.0, s.intensity)) : 1.0,
          gravityStrength: isFiniteNum(s.gravityStrength) ? Math.max(0, Math.min(800, s.gravityStrength)) : 0,
          color: typeof s.color === 'string' ? s.color.slice(0, 16) : '#FDE047',
        }))
    : [];

  const gravityWells = Array.isArray(obj.gravityWells)
    ? obj.gravityWells
        .slice(0, CUSTOM_MAP_LIMITS.maxBlackHoles)
        .filter((g): g is Record<string, unknown> => Boolean(g && typeof g === 'object'))
        .map((g, idx) => ({
          id: typeof g.id === 'string' ? g.id.slice(0, 24) : `well_${idx}`,
          x: isFiniteNum(g.x) ? g.x : 0,
          y: isFiniteNum(g.y) ? g.y : 0,
          radius: isFiniteNum(g.radius) ? Math.max(40, Math.min(500, g.radius)) : 260,
          strength: isFiniteNum(g.strength) ? Math.max(-800, Math.min(800, g.strength)) : 280,
          isBlackHole: Boolean(g.isBlackHole),
        }))
    : [];

  const enabledDisasters = Array.isArray(obj.enabledDisasters)
    ? (obj.enabledDisasters.filter((d) => typeof d === 'string' && VALID_DISASTERS.has(d)) as DisasterKind[])
    : [];

  const asteroidIds = new Set(asteroids.map((a) => a.id));
  const devices: CustomMapDevice[] = [];
  if (Array.isArray(obj.devices)) {
    for (let i = 0; i < Math.min(CUSTOM_MAP_LIMITS.maxDevices, obj.devices.length); i++) {
      const d = obj.devices[i] as Record<string, unknown>;
      if (!d || typeof d !== 'object') continue;
      if (typeof d.type !== 'string' || !(d.type in DEVICES_BY_TYPE)) continue;
      if (typeof d.asteroidId !== 'string' || !asteroidIds.has(d.asteroidId)) continue;
      const localX = isFiniteNum(d.localX) ? Math.max(-520, Math.min(520, d.localX)) : 0;
      const localY = isFiniteNum(d.localY) ? Math.max(-520, Math.min(520, d.localY)) : 0;
      const localAngle = isFiniteNum(d.localAngle) ? d.localAngle : 0;
      const gravityMode: DeviceGravityMode | undefined =
        d.gravityMode === 'attract' || d.gravityMode === 'repel' || d.gravityMode === 'off'
          ? d.gravityMode
          : undefined;
      const gyroMode: DeviceGyroMode | undefined =
        d.gyroMode === 'stabilize' || d.gyroMode === 'cw' || d.gyroMode === 'ccw' || d.gyroMode === 'stop'
          ? d.gyroMode
          : undefined;
      devices.push({
        id: typeof d.id === 'string' && d.id.trim() ? d.id.trim().slice(0, 32) : `cm_d_${i}`,
        type: d.type as DeviceType,
        asteroidId: d.asteroidId,
        teamId: typeof d.teamId === 'string' ? d.teamId.slice(0, 24) : null,
        localX,
        localY,
        localAngle,
        active: d.active !== false,
        gravityMode,
        gyroMode,
      });
    }
  }

  const now = Date.now();
  const map: CustomMapData = {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 40) : `cm_${now.toString(36)}`,
    name,
    author: typeof obj.author === 'string' ? obj.author.trim().slice(0, 20) || 'PILOT' : 'PILOT',
    background: typeof obj.background === 'string' ? obj.background.slice(0, 24) : 'deep_space',
    boundsRadius,
    stars,
    asteroids,
    spawns,
    gravityWells,
    disastersEnabled: obj.disastersEnabled !== false,
    itemsEnabled: obj.itemsEnabled !== false,
    enabledDisasters,
    devices: devices.length > 0 ? devices : undefined,
    updatedAt: isFiniteNum(obj.updatedAt) ? obj.updatedAt : now,
  };

  return { ok: true, map };
}

export function loadCustomMaps(): CustomMapData[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_MAPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: CustomMapData[] = [];
    for (const item of parsed) {
      const res = validateCustomMap(item);
      if (res.ok) out.push(res.map);
    }
    return out;
  } catch {
    return [];
  }
}

export function saveCustomMaps(maps: CustomMapData[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CUSTOM_MAPS_KEY, JSON.stringify(maps.slice(0, 24)));
  } catch {
    // ignore quota errors
  }
}

export function exportCustomMapJson(map: CustomMapData): string {
  return JSON.stringify(map, null, 2);
}

export function importCustomMapJson(json: string): { ok: true; map: CustomMapData } | { ok: false; error: string } {
  try {
    const parsed: unknown = JSON.parse(json);
    return validateCustomMap(parsed);
  } catch {
    return { ok: false, error: 'JSONの解析に失敗しました。形式を確認してください。' };
  }
}
