import { AsteroidState, PlayerProgress, ProjectileState, Vec2 } from './types';

/**
 * Isolated, Unity/C#-port-ready configuration & pure math for the TELESCOPE (天体望遠鏡) special weapon.
 * All tuning values live here as a single source of truth.
 */
export const TELESCOPE_CONFIG = {
  id: 'telescope' as const,
  name: 'TELESCOPE',
  japaneseName: '天体望遠鏡',
  category: 'SPECIAL' as const,
  typeLabel: '超遠距離狙撃型',

  // Reference baseline from ROCKET
  rocketBaseSpeed: 690,
  normalBaseRange: 1150,

  // Primary attack: STAR SHOT
  damage: 18,
  empoweredDamage: 32,
  projectileSpeed: 690 * 5, // 3450 (5x ROCKET)
  range: 1150 * 4, // 4600 (4x normal weapon)
  fireCooldown: 1.8,
  asteroidDamage: 35,
  recoil: 480,
  recoilSpaceBonus: 1.4,
  knockback: 520,
  asteroidLaunchImpulse: 680,
  projectileRadius: 6,
  empoweredProjectileRadius: 8,
  maxReflections: 2,

  // Special skill: ASTRONOMICAL OBSERVATION
  skillName: 'ASTRONOMICAL OBSERVATION',
  observationDuration: 8.0,
  observationCooldown: 15.0,
  observationZoomFactor: 2.5,
  observationMoveSpeedMult: 0.5,

  // Passive: LIGHT YEAR (measured from shot origin to impact point)
  lightYearTiers: [
    { minDist: 0, maxDist: 300, damage: 18, label: '至近距離' },
    { minDist: 300, maxDist: 650, damage: 20, label: '近距離' },
    { minDist: 650, maxDist: 1050, damage: 23, label: '中距離' },
    { minDist: 1050, maxDist: 1600, damage: 27, label: '遠距離' },
    { minDist: 1600, maxDist: Infinity, damage: 30, label: '超遠距離' },
  ] as const,

  // Unlock conditions (ALL required)
  unlock: {
    totalKOs: 50,
    longRangeMeteorKos: 5,
    orbitLaps: 100,
    longRangeMeteorMinDist: 520,
  },

  // Client-side trajectory prediction tuning (throttled, zero extra network traffic)
  prediction: {
    enemyLeadSec: 0.45,
    meteorSteps: 10,
    meteorStepDt: 0.14,
    recalcIntervalSec: 0.066,
    maxPredictedMeteors: 16,
  },

  // Visual palette
  colors: {
    barrelWhite: '#F8FAFC',
    barrelNavy: '#0F172A',
    barrelTrim: '#1E293B',
    lensCore: '#818CF8',
    lensGlow: '#A5B4FC',
    goldRing: '#FACC15',
    starCore: '#E0F2FE',
    boltCore: '#F0F9FF',
    boltEdge: '#60A5FA',
    empoweredBolt: '#C4B5FD',
  },
} as const;

export interface TelescopeUnlockItem {
  key: 'totalKOs' | 'longRangeMeteorKos' | 'orbitLaps';
  label: string;
  current: number;
  target: number;
  done: boolean;
}

/** Pure LIGHT YEAR damage calculator. Empowered shot (32 DMG) does NOT stack distance bonus. */
export function computeStarShotDamage(distance: number, empowered: boolean): number {
  if (empowered) return TELESCOPE_CONFIG.empoweredDamage;
  const d = Math.max(0, Number.isFinite(distance) ? distance : 0);
  for (let i = TELESCOPE_CONFIG.lightYearTiers.length - 1; i >= 0; i--) {
    const tier = TELESCOPE_CONFIG.lightYearTiers[i];
    if (d >= tier.minDist) return tier.damage;
  }
  return TELESCOPE_CONFIG.damage;
}

export function getLightYearTierLabel(distance: number): string {
  const d = Math.max(0, Number.isFinite(distance) ? distance : 0);
  for (let i = TELESCOPE_CONFIG.lightYearTiers.length - 1; i >= 0; i--) {
    const tier = TELESCOPE_CONFIG.lightYearTiers[i];
    if (d >= tier.minDist) return tier.label;
  }
  return TELESCOPE_CONFIG.lightYearTiers[0].label;
}

/** Evaluate all 3 Telescope unlock requirements from PlayerProgress. */
export function evaluateTelescopeUnlock(progress: PlayerProgress): {
  unlocked: boolean;
  items: TelescopeUnlockItem[];
} {
  const totalKOs = progress.totalKOs ?? 0;
  const longRangeMeteorKos = progress.records?.longRangeMeteorKos ?? 0;
  const orbitLaps = progress.records?.orbitLaps ?? 0;

  const items: TelescopeUnlockItem[] = [
    {
      key: 'totalKOs',
      label: '累計KO',
      current: Math.min(totalKOs, TELESCOPE_CONFIG.unlock.totalKOs),
      target: TELESCOPE_CONFIG.unlock.totalKOs,
      done: totalKOs >= TELESCOPE_CONFIG.unlock.totalKOs,
    },
    {
      key: 'longRangeMeteorKos',
      label: '遠距離隕石KO',
      current: Math.min(longRangeMeteorKos, TELESCOPE_CONFIG.unlock.longRangeMeteorKos),
      target: TELESCOPE_CONFIG.unlock.longRangeMeteorKos,
      done: longRangeMeteorKos >= TELESCOPE_CONFIG.unlock.longRangeMeteorKos,
    },
    {
      key: 'orbitLaps',
      label: '軌道移動 周回',
      current: Math.min(orbitLaps, TELESCOPE_CONFIG.unlock.orbitLaps),
      target: TELESCOPE_CONFIG.unlock.orbitLaps,
      done: orbitLaps >= TELESCOPE_CONFIG.unlock.orbitLaps,
    },
  ];
  return {
    unlocked: items.every((it) => it.done),
    items,
  };
}

/** Linear velocity prediction for enemies (no homing / no cheat tracking). */
export function predictLinearPosition(
  x: number,
  y: number,
  vx: number,
  vy: number,
  timeSec: number
): Vec2 {
  return {
    x: x + vx * timeSec,
    y: y + vy * timeSec,
  };
}

/** Simple physics-based trajectory prediction for meteors/fragments (velocity + damping). */
export function predictMeteorTrajectory(
  ast: AsteroidState,
  boundsRadius: number,
  steps: number = TELESCOPE_CONFIG.prediction.meteorSteps,
  stepDt: number = TELESCOPE_CONFIG.prediction.meteorStepDt
): Vec2[] {
  const pts: Vec2[] = [{ x: ast.x, y: ast.y }];
  let x = ast.x;
  let y = ast.y;
  let vx = ast.vx;
  let vy = ast.vy;
  const damping = Math.pow(0.985, stepDt * 60);
  for (let i = 0; i < steps; i++) {
    x += vx * stepDt;
    y += vy * stepDt;
    vx *= damping;
    vy *= damping;
    pts.push({ x, y });
    if (Math.hypot(x, y) > boundsRadius * 1.15) break;
  }
  return pts;
}

/** Swept segment vs circle intersection for high-speed anti-tunneling collision. */
export function segmentCircleIntersect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  r: number
): { hit: boolean; t: number; x: number; y: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const fx = x1 - cx;
  const fy = y1 - cy;
  const a = dx * dx + dy * dy;
  if (a < 1e-6) {
    const inside = fx * fx + fy * fy <= r * r;
    return { hit: inside, t: 0, x: x1, y: y1 };
  }
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  let disc = b * b - 4 * a * c;
  if (disc < 0) return { hit: false, t: 1, x: x2, y: y2 };
  disc = Math.sqrt(disc);
  const t1 = (-b - disc) / (2 * a);
  const t2 = (-b + disc) / (2 * a);
  let t = -1;
  if (t1 >= 0 && t1 <= 1) t = t1;
  else if (t2 >= 0 && t2 <= 1 && c <= 0) t = 0;
  if (t < 0) return { hit: false, t: 1, x: x2, y: y2 };
  return { hit: true, t, x: x1 + dx * t, y: y1 + dy * t };
}

/** Swept segment vs asteroid polygon edge intersection (matches exact rotated polygon vertices). */
export function segmentVsAsteroid(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  ast: AsteroidState,
  projRadius: number
): { hit: boolean; t: number; x: number; y: number; nx: number; ny: number } {
  // Broad-phase bounding circle check first
  const broad = segmentCircleIntersect(x1, y1, x2, y2, ast.x, ast.y, ast.radius + projRadius);
  if (!broad.hit) return { hit: false, t: 1, x: x2, y: y2, nx: 0, ny: -1 };

  const verts = ast.localVertices;
  const n = verts.length;
  if (n < 3) {
    const len = Math.hypot(broad.x - ast.x, broad.y - ast.y) || 1;
    return {
      hit: true,
      t: broad.t,
      x: broad.x,
      y: broad.y,
      nx: (broad.x - ast.x) / len,
      ny: (broad.y - ast.y) / len,
    };
  }

  const cos = Math.cos(ast.angle);
  const sin = Math.sin(ast.angle);
  const sx = x2 - x1;
  const sy = y2 - y1;

  let bestT = Infinity;
  let bestNx = 0;
  let bestNy = -1;
  let found = false;

  for (let i = 0; i < n; i++) {
    const va = verts[i];
    const vb = verts[(i + 1) % n];
    const ax = ast.x + va.x * cos - va.y * sin;
    const ay = ast.y + va.x * sin + va.y * cos;
    const bx = ast.x + vb.x * cos - vb.y * sin;
    const by = ast.y + vb.x * sin + vb.y * cos;

    const ex = bx - ax;
    const ey = by - ay;
    const denom = sx * ey - sy * ex;
    if (Math.abs(denom) < 1e-6) continue;

    const qx = ax - x1;
    const qy = ay - y1;
    const t = (qx * ey - qy * ex) / denom;
    const u = (qx * sy - qy * sx) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && t < bestT) {
      bestT = t;
      const elen = Math.hypot(ex, ey) || 1;
      // Right-hand outward normal matching geometry.ts winding convention (dy, -dx)
      let nx = ey / elen;
      let ny = -ex / elen;
      // Ensure normal faces against incoming ray
      if (nx * sx + ny * sy > 0) {
        nx = -nx;
        ny = -ny;
      }
      bestNx = nx;
      bestNy = ny;
      found = true;
    }
  }

  if (found) {
    return {
      hit: true,
      t: bestT,
      x: x1 + sx * bestT,
      y: y1 + sy * bestT,
      nx: bestNx,
      ny: bestNy,
    };
  }

  // Fallback if segment started strictly inside the asteroid
  const dx = x1 - ast.x;
  const dy = y1 - ast.y;
  if (dx * dx + dy * dy < (ast.radius * 0.72) ** 2 && !ast.isHollow) {
    const len = Math.hypot(dx, dy) || 1;
    return { hit: true, t: 0, x: x1, y: y1, nx: dx / len, ny: dy / len };
  }

  return { hit: false, t: 1, x: x2, y: y2, nx: 0, ny: -1 };
}

/** Lightweight object pool for high-speed Star Shot projectiles to cut GC allocations. */
export class StarShotPool {
  private free: ProjectileState[] = [];
  private readonly maxSize: number;

  constructor(maxSize = 32) {
    this.maxSize = maxSize;
  }

  public acquire(init: ProjectileState): ProjectileState {
    const reused = this.free.pop();
    if (!reused) return init;
    Object.assign(reused, init);
    reused.hitIds.length = 0;
    return reused;
  }

  public release(pr: ProjectileState): void {
    if (pr.kind !== 'star_shot') return;
    if (this.free.length >= this.maxSize) return;
    pr.hitIds.length = 0;
    pr.empowered = false;
    pr.prevX = undefined;
    pr.prevY = undefined;
    this.free.push(pr);
  }
}

export const starShotPool = new StarShotPool(32);
