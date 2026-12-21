import {
  AsteroidDevice,
  AsteroidState,
  DeviceGravityMode,
  DeviceGyroMode,
  DeviceType,
  GameMode,
  PlayerState,
  SimEvent,
  Vec2,
  WorldState,
} from './types';

/**
 * Isolated, Unity/C#-port-ready Asteroid Engine module (v1.4 Part 1).
 * Pure data definitions, coordinate transforms, placement validation,
 * batched simulation updates, shield interception, damage/inheritance.
 */

export interface DeviceSpec {
  type: DeviceType;
  label: string;
  shortLabel: string;
  color: string;
  accent: string;
  hp: number;
  mass: number;
  energyCost: number; // per second while actively running
  maxPerAsteroid: number;
  radius: number; // hitbox radius
  description: string;
  // Optional specs
  maxFuel?: number;
  fuelDrainPerSec?: number;
  fuelRegenPerSec?: number;
  maxContinuousSec?: number;
  thrustForce?: number;
  gyroTorque?: number;
  gyroDamping?: number;
  maxShield?: number;
  shieldRegenDelay?: number;
  shieldRegenRate?: number;
  gravityRange?: number;
  gravityMeteorForce?: number;
  gravityPlayerForce?: number;
  tractorRange?: number;
  tractorSpringK?: number;
  tractorDamping?: number;
  maxEnergy?: number;
  energyRegenPerSec?: number;
  repairRange?: number;
  repairRatePerSec?: number;
}

export const DEVICE_LIMITS = {
  maxTotalDevices: 96,
  maxDevicesPerAsteroid: 12,
  maxThrustersPerAsteroid: 4,
  maxControlCoresPerAsteroid: 1,
  maxCapsulesOnMap: 8,
  maxInventory: 4,
  capsuleSpawnInterval: 11,
  capsuleTtl: 42,
  maxPilotSpeed: 560,
  maxPilotOmega: 3.2,
  maxAsteroidCollisionDamage: 48,
  minAttachFragmentRadius: 24,
  pilotInteractRadius: 118,
  placeMaxDistFromPlayer: 260,
} as const;

export const DEVICE_LIST: DeviceSpec[] = [
  {
    type: 'thruster',
    label: '推進装置',
    shortLabel: 'THR',
    color: '#F97316',
    accent: '#FDE047',
    hp: 80,
    mass: 1.5,
    energyCost: 1.5,
    maxPerAsteroid: 4,
    radius: 15,
    description: '炎を噴射して小惑星を加速・回転させる。1小惑星に最大4基。',
    maxFuel: 100,
    fuelDrainPerSec: 10,
    fuelRegenPerSec: 5,
    maxContinuousSec: 10,
    thrustForce: 2100,
  },
  {
    type: 'gyroscope',
    label: '姿勢制御装置',
    shortLabel: 'GYRO',
    color: '#38BDF8',
    accent: '#BAE6FD',
    hp: 100,
    mass: 1.8,
    energyCost: 2.5,
    maxPerAsteroid: 2,
    radius: 15,
    description: 'トルクによって自転を制御・安定化させる。',
    gyroTorque: 1750,
    gyroDamping: 2.8,
  },
  {
    type: 'control_core',
    label: '操縦コア',
    shortLabel: 'CORE',
    color: '#FACC15',
    accent: '#FEF08A',
    hp: 150,
    mass: 2.2,
    energyCost: 1.0,
    maxPerAsteroid: 1,
    radius: 18,
    description: 'Gキーで小惑星の操縦モードに入る中心設備。1小惑星に最大1基。',
  },
  {
    type: 'shield_generator',
    label: 'シールド発生装置',
    shortLabel: 'SHLD',
    color: '#60A5FA',
    accent: '#DBEAFE',
    hp: 120,
    mass: 2.0,
    energyCost: 3.0,
    maxPerAsteroid: 2,
    radius: 16,
    description: '耐久150の青色シールドを展開。8秒後に毎秒10回復。',
    maxShield: 150,
    shieldRegenDelay: 8,
    shieldRegenRate: 10,
  },
  {
    type: 'gravity_generator',
    label: '重力発生装置',
    shortLabel: 'GRAV',
    color: '#A78BFA',
    accent: '#DDD6FE',
    hp: 100,
    mass: 2.0,
    energyCost: 4.5,
    maxPerAsteroid: 2,
    radius: 16,
    description: '範囲350uの隕石・破片を引力/斥力で制御。',
    gravityRange: 350,
    gravityMeteorForce: 640,
    gravityPlayerForce: 165,
  },
  {
    type: 'tractor_beam',
    label: '牽引装置',
    shortLabel: 'TRAC',
    color: '#2DD4BF',
    accent: '#99F6E4',
    hp: 80,
    mass: 1.4,
    energyCost: 4.0,
    maxPerAsteroid: 2,
    radius: 14,
    description: '射程600u内の隕石・小型小惑星を光線で牽引運搬。',
    tractorRange: 600,
    tractorSpringK: 5.2,
    tractorDamping: 3.0,
  },
  {
    type: 'energy_core',
    label: 'エネルギーコア',
    shortLabel: 'PWR',
    color: '#34D399',
    accent: '#A7F3D0',
    hp: 120,
    mass: 2.4,
    energyCost: 0,
    maxPerAsteroid: 2,
    radius: 17,
    description: '最大100エネルギーを保持し毎秒8回復して設備へ供給。',
    maxEnergy: 100,
    energyRegenPerSec: 8,
  },
  {
    type: 'repair_module',
    label: '修復装置',
    shortLabel: 'REP',
    color: '#FB7185',
    accent: '#FECDD3',
    hp: 70,
    mass: 1.2,
    energyCost: 6.0,
    maxPerAsteroid: 2,
    radius: 13,
    description: '範囲120u内の同一小惑星設備を毎秒5HP修復。',
    repairRange: 120,
    repairRatePerSec: 5,
  },
];

export const DEVICES_BY_TYPE: Record<DeviceType, DeviceSpec> = DEVICE_LIST.reduce(
  (acc, item) => {
    acc[item.type] = item;
    return acc;
  },
  {} as Record<DeviceType, DeviceSpec>
);

export const DEVICE_ENABLED_MODES: Record<GameMode, boolean> = {
  quick: true,
  survival: true,
  free: true,
  training: true,
  tutorial: false,
  meteor_ball: false,
  orbit_race: false,
  destruction_battle: true,
  cosmic_chaos: true,
  meteor_survival: true,
  custom_battle: true,
  sandbox: true,
};

export function areDevicesEnabledForMode(mode: GameMode): boolean {
  return Boolean(DEVICE_ENABLED_MODES[mode]);
}

/** Convert device local coordinates & angle into world space matching asteroid rotation. */
export function getDeviceWorldTransform(
  ast: AsteroidState,
  dev: Pick<AsteroidDevice, 'localX' | 'localY' | 'localAngle'>
): { x: number; y: number; angle: number } {
  const c = Math.cos(ast.angle);
  const s = Math.sin(ast.angle);
  return {
    x: ast.x + dev.localX * c - dev.localY * s,
    y: ast.y + dev.localX * s + dev.localY * c,
    angle: ast.angle + dev.localAngle,
  };
}

/** Convert a world point & angle into asteroid local space. */
export function worldToAsteroidLocal(
  ast: AsteroidState,
  wx: number,
  wy: number,
  wAngle: number
): { localX: number; localY: number; localAngle: number } {
  const dx = wx - ast.x;
  const dy = wy - ast.y;
  const c = Math.cos(-ast.angle);
  const s = Math.sin(-ast.angle);
  return {
    localX: dx * c - dy * s,
    localY: dx * s + dy * c,
    localAngle: wAngle - ast.angle,
  };
}

/** Find the closest surface attachment point on an asteroid for placing a device. */
export function snapWorldToAsteroidSurface(
  ast: AsteroidState,
  wx: number,
  wy: number
): { localX: number; localY: number; localAngle: number; worldX: number; worldY: number; worldAngle: number } {
  const verts = ast.localVertices;
  const n = verts.length;
  const c = Math.cos(-ast.angle);
  const s = Math.sin(-ast.angle);
  const lx = (wx - ast.x) * c - (wy - ast.y) * s;
  const ly = (wx - ast.x) * s + (wy - ast.y) * c;

  if (n < 3) {
    const ang = Math.atan2(ly, lx);
    const sx = Math.cos(ang) * ast.radius;
    const sy = Math.sin(ang) * ast.radius;
    const wc = Math.cos(ast.angle);
    const ws = Math.sin(ast.angle);
    return {
      localX: sx,
      localY: sy,
      localAngle: ang,
      worldX: ast.x + sx * wc - sy * ws,
      worldY: ast.y + sx * ws + sy * wc,
      worldAngle: ast.angle + ang,
    };
  }

  let bestD2 = Infinity;
  let bestX = 0;
  let bestY = 0;
  let bestAng = 0;

  for (let i = 0; i < n; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len2 = ex * ex + ey * ey || 1;
    const t = Math.max(0, Math.min(1, ((lx - a.x) * ex + (ly - a.y) * ey) / len2));
    const px = a.x + ex * t;
    const py = a.y + ey * t;
    const d2 = (lx - px) * (lx - px) + (ly - py) * (ly - py);
    if (d2 < bestD2) {
      bestD2 = d2;
      bestX = px;
      bestY = py;
      // Outward normal for normalized vertices is (ey, -ex)
      let nx = ey;
      let ny = -ex;
      const nLen = Math.hypot(nx, ny) || 1;
      nx /= nLen;
      ny /= nLen;
      // Verify normal points away from centroid (0,0)
      if (nx * px + ny * py < 0) {
        nx = -nx;
        ny = -ny;
      }
      bestAng = Math.atan2(ny, nx);
    }
  }

  const wc = Math.cos(ast.angle);
  const ws = Math.sin(ast.angle);
  return {
    localX: bestX,
    localY: bestY,
    localAngle: bestAng,
    worldX: ast.x + bestX * wc - bestY * ws,
    worldY: ast.y + bestX * ws + bestY * wc,
    worldAngle: ast.angle + bestAng,
  };
}

export function createDevice(
  id: string,
  type: DeviceType,
  asteroidId: string,
  localX: number,
  localY: number,
  localAngle: number,
  ownerId: string | null = null,
  opts?: {
    teamId?: string | null;
    active?: boolean;
    gravityMode?: DeviceGravityMode;
    gyroMode?: DeviceGyroMode;
  }
): AsteroidDevice {
  const spec = DEVICES_BY_TYPE[type];
  const dev: AsteroidDevice = {
    id,
    type,
    asteroidId,
    ownerId,
    teamId: opts?.teamId ?? ownerId ?? null,
    hp: spec.hp,
    maxHp: spec.hp,
    mass: spec.mass,
    localX,
    localY,
    localAngle,
    energyCost: spec.energyCost,
    active: opts?.active !== undefined ? opts.active : type !== 'thruster',
    cooldown: 0,
    firing: false,
  };
  if (type === 'thruster') {
    dev.fuel = spec.maxFuel ?? 100;
    dev.maxFuel = spec.maxFuel ?? 100;
    dev.burnTime = 0;
    dev.overheated = false;
  } else if (type === 'energy_core') {
    dev.energy = spec.maxEnergy ?? 100;
    dev.maxEnergy = spec.maxEnergy ?? 100;
  } else if (type === 'shield_generator') {
    dev.shield = spec.maxShield ?? 150;
    dev.maxShield = spec.maxShield ?? 150;
    dev.lastShieldHitAt = -999;
  } else if (type === 'gravity_generator') {
    dev.gravityMode = opts?.gravityMode ?? 'attract';
  } else if (type === 'gyroscope') {
    dev.gyroMode = opts?.gyroMode ?? 'stabilize';
  } else if (type === 'tractor_beam') {
    dev.tractorTargetId = null;
  }
  return dev;
}

/** Validate whether a device of `type` can be placed on `ast` at `(localX, localY)`. */
export function canPlaceDevice(
  world: WorldState,
  ast: AsteroidState,
  type: DeviceType,
  localX: number,
  localY: number
): { ok: boolean; reason?: string } {
  const devices = world.devices ?? [];
  if (devices.length >= DEVICE_LIMITS.maxTotalDevices) {
    return { ok: false, reason: '設備数の上限に達しています' };
  }
  if (ast.radius < DEVICE_LIMITS.minAttachFragmentRadius || ast.kind === 'meteor') {
    return { ok: false, reason: '小惑星が小さすぎます' };
  }
  if (ast.attachable === false) {
    return { ok: false, reason: 'この小惑星には設置できません' };
  }
  const onAst = devices.filter((d) => d.asteroidId === ast.id);
  if (onAst.length >= DEVICE_LIMITS.maxDevicesPerAsteroid) {
    return { ok: false, reason: 'この小惑星の設備上限です' };
  }
  const spec = DEVICES_BY_TYPE[type];
  const sameType = onAst.filter((d) => d.type === type).length;
  if (sameType >= spec.maxPerAsteroid) {
    return { ok: false, reason: `${spec.label}の上限(${spec.maxPerAsteroid}基)です` };
  }
  // Avoid direct overlap with existing device on same asteroid
  for (const d of onAst) {
    if (Math.hypot(d.localX - localX, d.localY - localY) < spec.radius + DEVICES_BY_TYPE[d.type].radius + 2) {
      return { ok: false, reason: '他の設備と重なっています' };
    }
  }
  return { ok: true };
}

/** Total effective asteroid mass including mounted devices. */
export function getAsteroidEffectiveMass(world: WorldState, ast: AsteroidState): number {
  const base = ast.mass ?? Math.max(1, (ast.radius * ast.radius) / 1600);
  const devices = world.devices;
  if (!devices || devices.length === 0) return base;
  let extra = 0;
  for (let i = 0; i < devices.length; i++) {
    if (devices[i].asteroidId === ast.id) extra += devices[i].mass;
  }
  return base + extra;
}

/** Intercept asteroid damage with active SHIELD GENERATORs on that asteroid. Returns overflow damage. */
export function absorbDamageWithAsteroidShields(
  world: WorldState,
  ast: AsteroidState,
  rawDamage: number,
  events: SimEvent[]
): number {
  const devices = world.devices;
  if (!devices || devices.length === 0 || rawDamage <= 0) return rawDamage;
  let remaining = rawDamage;
  for (let i = 0; i < devices.length && remaining > 0; i++) {
    const d = devices[i];
    if (d.asteroidId !== ast.id || d.type !== 'shield_generator' || !d.active) continue;
    const cur = d.shield ?? 0;
    if (cur <= 0) continue;
    d.lastShieldHitAt = world.timeElapsed;
    if (cur >= remaining) {
      d.shield = cur - remaining;
      events.push({ type: 'shield_block', x: ast.x, y: ast.y, color: '#60A5FA', radius: ast.radius + 18 });
      remaining = 0;
    } else {
      remaining -= cur;
      d.shield = 0;
      events.push({
        type: 'shield_break',
        x: ast.x,
        y: ast.y,
        color: '#60A5FA',
        radius: ast.radius + 26,
      });
    }
  }
  return remaining;
}

/** Damage a specific device directly; returns true if destroyed. */
export function damageDevice(
  world: WorldState,
  dev: AsteroidDevice,
  amount: number,
  events: SimEvent[]
): boolean {
  if (world.sandboxDeviceInvincible || amount <= 0) return false;
  const devices = world.devices;
  if (!devices) return false;
  dev.hp -= amount;
  if (dev.hp > 0) return false;

  const ast = world.asteroids.find((a) => a.id === dev.asteroidId);
  const pos = ast ? getDeviceWorldTransform(ast, dev) : { x: 0, y: 0, angle: 0 };
  const idx = devices.indexOf(dev);
  if (idx >= 0) devices.splice(idx, 1);

  events.push({
    type: 'device_destroyed',
    x: pos.x,
    y: pos.y,
    color: DEVICES_BY_TYPE[dev.type].color,
    radius: 30,
  });

  // Force exit pilot mode if this was the active control core
  if (dev.type === 'control_core') {
    for (const p of world.players) {
      if (p.pilotingCoreId === dev.id || p.pilotingAsteroidId === dev.asteroidId) {
        p.pilotingAsteroidId = null;
        p.pilotingCoreId = null;
        events.push({ type: 'pilot_exit', x: p.x, y: p.y, playerId: p.id, color: '#FACC15' });
      }
    }
  }
  return true;
}

/**
 * Inherit mounted devices cleanly to split fragments without duplication.
 * Devices whose mounting point doesn't belong to any sufficiently large fragment are destroyed.
 */
export function inheritDevicesOnAsteroidSplit(
  world: WorldState,
  parent: AsteroidState,
  fragments: AsteroidState[],
  events: SimEvent[]
): void {
  const devices = world.devices;
  if (!devices || devices.length === 0) return;

  const attached = devices.filter((d) => d.asteroidId === parent.id);
  if (attached.length === 0) return;

  const eligibleFrags = fragments.filter((f) => f.radius >= DEVICE_LIMITS.minAttachFragmentRadius);

  // Release any pilots on parent if core is not preserved
  const preservedCoreIds = new Set<string>();

  for (const dev of attached) {
    const wt = getDeviceWorldTransform(parent, dev);
    let chosen: AsteroidState | null = null;
    let bestDist = Infinity;

    for (const frag of eligibleFrags) {
      const dist = Math.hypot(wt.x - frag.x, wt.y - frag.y);
      if (dist <= frag.radius + 20 && dist < bestDist) {
        bestDist = dist;
        chosen = frag;
      }
    }

    if (!chosen) {
      // Destroy cleanly (no duplication)
      const idx = devices.indexOf(dev);
      if (idx >= 0) devices.splice(idx, 1);
      events.push({
        type: 'device_destroyed',
        x: wt.x,
        y: wt.y,
        color: DEVICES_BY_TYPE[dev.type].color,
        radius: 28,
      });
    } else {
      const local = worldToAsteroidLocal(chosen, wt.x, wt.y, wt.angle);
      dev.asteroidId = chosen.id;
      dev.localX = local.localX;
      dev.localY = local.localY;
      dev.localAngle = local.localAngle;
      dev.tractorTargetId = null; // reset tether on violent fracture
      dev.firing = false;
      if (dev.type === 'control_core') {
        preservedCoreIds.add(dev.id);
      }
      // Transfer pilot seamlessly to the surviving fragment holding their core
      for (const p of world.players) {
        if (p.pilotingCoreId === dev.id && dev.type === 'control_core') {
          p.pilotingAsteroidId = chosen.id;
        }
      }
    }
  }

  for (const p of world.players) {
    if (p.pilotingAsteroidId === parent.id) {
      if (!p.pilotingCoreId || !preservedCoreIds.has(p.pilotingCoreId)) {
        p.pilotingAsteroidId = null;
        p.pilotingCoreId = null;
        events.push({ type: 'pilot_exit', x: p.x, y: p.y, playerId: p.id, color: '#FACC15' });
      }
    }
  }
}

/** Pick a random balanced device type for arena capsules. */
export function pickRandomCapsuleType(rng: () => number = Math.random): DeviceType {
  const weights: Array<[DeviceType, number]> = [
    ['thruster', 24],
    ['control_core', 14],
    ['gyroscope', 14],
    ['energy_core', 14],
    ['shield_generator', 11],
    ['gravity_generator', 9],
    ['tractor_beam', 8],
    ['repair_module', 6],
  ];
  const total = weights.reduce((s, w) => s + w[1], 0);
  let r = rng() * total;
  for (const [type, weight] of weights) {
    r -= weight;
    if (r <= 0) return type;
  }
  return 'thruster';
}

/** Compute batched energy availability per asteroid. */
export function getAsteroidEnergyPools(world: WorldState): Map<string, { total: number; max: number; cores: AsteroidDevice[] }> {
  const pools = new Map<string, { total: number; max: number; cores: AsteroidDevice[] }>();
  const devices = world.devices;
  if (!devices) return pools;
  for (let i = 0; i < devices.length; i++) {
    const d = devices[i];
    if (d.type !== 'energy_core' || !d.active) continue;
    let entry = pools.get(d.asteroidId);
    if (!entry) {
      entry = { total: 0, max: 0, cores: [] };
      pools.set(d.asteroidId, entry);
    }
    entry.total += d.energy ?? 0;
    entry.max += d.maxEnergy ?? 100;
    entry.cores.push(d);
  }
  return pools;
}

function consumeAsteroidEnergy(
  world: WorldState,
  pools: Map<string, { total: number; max: number; cores: AsteroidDevice[] }>,
  asteroidId: string,
  amount: number
): boolean {
  if (world.sandboxInfiniteEnergy) return true;
  if (amount <= 0) return true;
  const pool = pools.get(asteroidId);
  if (!pool || pool.total < amount) return false;
  let rem = amount;
  for (const c of pool.cores) {
    if (rem <= 0) break;
    const avail = c.energy ?? 0;
    const take = Math.min(avail, rem);
    c.energy = avail - take;
    rem -= take;
  }
  pool.total -= amount;
  return true;
}

/** Find nearest usable control core for a player to enter pilot mode. */
export function findNearbyControlCore(
  world: WorldState,
  p: PlayerState
): { core: AsteroidDevice; asteroid: AsteroidState } | null {
  const devices = world.devices;
  if (!devices || devices.length === 0) return null;
  let best: { core: AsteroidDevice; asteroid: AsteroidState } | null = null;
  let bestDist: number = DEVICE_LIMITS.pilotInteractRadius;

  for (let i = 0; i < devices.length; i++) {
    const d = devices[i];
    if (d.type !== 'control_core') continue;
    const ast = world.asteroids.find((a) => a.id === d.asteroidId);
    if (!ast) continue;
    // Standing right on the same asteroid makes entering convenient
    if (p.attachedAsteroidId === ast.id) {
      const wt = getDeviceWorldTransform(ast, d);
      const dd = Math.hypot(p.x - wt.x, p.y - wt.y);
      if (dd < ast.radius + 95) {
        return { core: d, asteroid: ast };
      }
    }
    const wt = getDeviceWorldTransform(ast, d);
    const dist = Math.hypot(p.x - wt.x, p.y - wt.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = { core: d, asteroid: ast };
    }
  }
  return best;
}

/** Build pilot HUD metrics for a player currently piloting an asteroid. */
export function buildPilotHudInfo(world: WorldState, p: PlayerState) {
  if (!p.pilotingAsteroidId) return null;
  const ast = world.asteroids.find((a) => a.id === p.pilotingAsteroidId);
  if (!ast) return null;
  const devices = (world.devices ?? []).filter((d) => d.asteroidId === ast.id);
  let fuel = 0;
  let maxFuel = 0;
  let energy = 0;
  let maxEnergy = 0;
  let shield = 0;
  let maxShield = 0;
  let thrusterCount = 0;
  let hasGyro = false;
  let thrustDirX = 0;
  let thrustDirY = 0;

  for (const d of devices) {
    if (d.type === 'thruster') {
      thrusterCount++;
      fuel += d.fuel ?? 0;
      maxFuel += d.maxFuel ?? 100;
      if (d.firing) {
        const wt = getDeviceWorldTransform(ast, d);
        // Thruster exhaust points along wt.angle; push force is opposite
        thrustDirX += -Math.cos(wt.angle);
        thrustDirY += -Math.sin(wt.angle);
      }
    } else if (d.type === 'energy_core') {
      energy += d.energy ?? 0;
      maxEnergy += d.maxEnergy ?? 100;
    } else if (d.type === 'shield_generator') {
      shield += d.shield ?? 0;
      maxShield += d.maxShield ?? 150;
    } else if (d.type === 'gyroscope' && d.active) {
      hasGyro = true;
    }
  }
  const tLen = Math.hypot(thrustDirX, thrustDirY);
  if (tLen > 0.01) {
    thrustDirX /= tLen;
    thrustDirY /= tLen;
  }

  return {
    asteroidId: ast.id,
    hp: Math.max(0, Math.round(ast.hp)),
    maxHp: Math.round(ast.maxHp),
    mass: Number(getAsteroidEffectiveMass(world, ast).toFixed(1)),
    speed: Math.round(Math.hypot(ast.vx, ast.vy)),
    omega: Number(ast.omega.toFixed(2)),
    fuel: Math.round(fuel),
    maxFuel: Math.round(maxFuel),
    energy: Math.round(energy),
    maxEnergy: Math.round(maxEnergy),
    shield: Math.round(shield),
    maxShield: Math.round(maxShield),
    attachedDevices: devices.length,
    thrusterCount,
    hasGyro,
    thrustDirX,
    thrustDirY,
  };
}

/**
 * Single batched physics & lifecycle tick for all devices on all asteroids.
 * Zero per-device timers or separate loops — O(devices + asteroids) per tick.
 */
export function updateAsteroidDevices(
  world: WorldState,
  inputs: Record<string, { pilotThrust?: number; pilotTurn?: number; pilotBrake?: boolean; move?: number; moveY?: number; jump?: boolean }>,
  dt: number,
  events: SimEvent[]
): void {
  const devices = world.devices;
  if (!devices || devices.length === 0) return;

  // Build asteroid lookup once per tick
  const astMap = new Map<string, AsteroidState>();
  for (let i = 0; i < world.asteroids.length; i++) {
    astMap.set(world.asteroids[i].id, world.asteroids[i]);
  }

  // Cleanup orphaned devices
  for (let i = devices.length - 1; i >= 0; i--) {
    if (!astMap.has(devices[i].asteroidId)) {
      const orphaned = devices[i];
      devices.splice(i, 1);
      if (orphaned.type === 'control_core') {
        for (const p of world.players) {
          if (p.pilotingCoreId === orphaned.id) {
            p.pilotingAsteroidId = null;
            p.pilotingCoreId = null;
          }
        }
      }
    }
  }

  // Map pilot by asteroid ID
  const pilotByAst = new Map<string, PlayerState>();
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p.pilotingAsteroidId) continue;
    if (p.eliminated || p.respawnTimer > 0 || !astMap.has(p.pilotingAsteroidId)) {
      p.pilotingAsteroidId = null;
      p.pilotingCoreId = null;
      continue;
    }
    const core = devices.find((d) => d.id === p.pilotingCoreId && d.type === 'control_core');
    if (!core) {
      p.pilotingAsteroidId = null;
      p.pilotingCoreId = null;
      events.push({ type: 'pilot_exit', x: p.x, y: p.y, playerId: p.id, color: '#FACC15' });
      continue;
    }
    pilotByAst.set(p.pilotingAsteroidId, p);
  }

  // 1. Regenerate ENERGY COREs first
  for (let i = 0; i < devices.length; i++) {
    const d = devices[i];
    d.firing = false;
    if (d.cooldown > 0) d.cooldown = Math.max(0, d.cooldown - dt);
    if (d.type === 'energy_core' && d.active) {
      const maxE = d.maxEnergy ?? 100;
      const regen = DEVICES_BY_TYPE.energy_core.energyRegenPerSec ?? 8;
      d.energy = world.sandboxInfiniteEnergy ? maxE : Math.min(maxE, (d.energy ?? 0) + regen * dt);
    }
  }

  const energyPools = getAsteroidEnergyPools(world);

  // 2. Process all active devices in one pass
  for (let i = 0; i < devices.length; i++) {
    const d = devices[i];
    const ast = astMap.get(d.asteroidId);
    if (!ast) continue;
    const spec = DEVICES_BY_TYPE[d.type];
    const pilot = pilotByAst.get(ast.id) ?? null;
    const pilotInp = pilot ? inputs[pilot.id] : null;
    const wt = getDeviceWorldTransform(ast, d);
    const effMass = Math.max(1.2, getAsteroidEffectiveMass(world, ast));
    const inertia = Math.max(300, ast.inertia ?? effMass * ast.radius * ast.radius * 0.45);

    // Check if core is unpowered — devices on an asteroid without energy cores still function
    // only for sandbox infinite energy or thruster's own fuel if isolated?
    // Spec: "エネルギー不足の場合は設備の稼働を停止してください。"
    // Let energy-consuming devices run when energy pool covers cost (control_core minimal drain).
    if (d.type === 'thruster') {
      const maxFuel = spec.maxFuel ?? 100;
      if (d.fuel === undefined) d.fuel = maxFuel;
      if (d.burnTime === undefined) d.burnTime = 0;

      // Determine whether this thruster should fire right now
      let shouldFire = false;
      if (pilot && pilotInp) {
        const thrustCmd = pilotInp.pilotThrust ?? -(pilotInp.moveY ?? 0);
        const turnCmd = pilotInp.pilotTurn ?? (pilotInp.move ?? 0);
        const brakeCmd = Boolean(pilotInp.pilotBrake || pilotInp.jump);
        // Push vector of this thruster in world space (opposite exhaust direction wt.angle)
        const pushX = -Math.cos(wt.angle);
        const pushY = -Math.sin(wt.angle);
        // Forward direction of asteroid = facing direction along pilot's aim/up or asteroid +X
        const fwdX = Math.cos(ast.angle);
        const fwdY = Math.sin(ast.angle);
        const fwdAlign = pushX * fwdX + pushY * fwdY;
        const rx = wt.x - ast.x;
        const ry = wt.y - ast.y;
        const torqueSign = rx * pushY - ry * pushX;

        if (brakeCmd) {
          const spd = Math.hypot(ast.vx, ast.vy);
          if (spd > 15 && pushX * (-ast.vx / spd) + pushY * (-ast.vy / spd) > 0.25) {
            shouldFire = true;
          } else if (Math.abs(ast.omega) > 0.12 && Math.sign(torqueSign) === -Math.sign(ast.omega)) {
            shouldFire = true;
          }
        } else {
          if (thrustCmd > 0.15 && fwdAlign > 0.25) shouldFire = true;
          else if (thrustCmd < -0.15 && fwdAlign < -0.25) shouldFire = true;
          if (turnCmd > 0.15 && torqueSign > 80) shouldFire = true;
          else if (turnCmd < -0.15 && torqueSign < -80) shouldFire = true;
        }
      } else {
        shouldFire = d.active;
      }

      if (d.overheated && d.fuel >= maxFuel * 0.35) {
        d.overheated = false;
      }

      const canBurn =
        shouldFire &&
        !d.overheated &&
        (world.sandboxInfiniteFuel || d.fuel > 0.1) &&
        consumeAsteroidEnergy(world, energyPools, ast.id, spec.energyCost * dt);

      if (canBurn && !ast.frozen) {
        d.firing = true;
        if (!world.sandboxInfiniteFuel) {
          d.fuel = Math.max(0, d.fuel - (spec.fuelDrainPerSec ?? 10) * dt);
          d.burnTime = (d.burnTime ?? 0) + dt;
          if (d.fuel <= 0 || d.burnTime >= (spec.maxContinuousSec ?? 10)) {
            d.overheated = true;
            d.firing = false;
          }
        }
        // Apply linear force & physical torque from mount offset
        const force = spec.thrustForce ?? 2100;
        const pushX = -Math.cos(wt.angle);
        const pushY = -Math.sin(wt.angle);
        ast.vx += (pushX * force * dt) / effMass;
        ast.vy += (pushY * force * dt) / effMass;
        const rx = wt.x - ast.x;
        const ry = wt.y - ast.y;
        const torque = (rx * pushY - ry * pushX) * force;
        ast.omega += (torque * dt) / inertia;
        if (pilot) {
          ast.launchedById = pilot.id;
          ast.launchTimer = 6.0;
        }
        // Clamp speeds safely
        const spd = Math.hypot(ast.vx, ast.vy);
        if (spd > DEVICE_LIMITS.maxPilotSpeed) {
          ast.vx = (ast.vx / spd) * DEVICE_LIMITS.maxPilotSpeed;
          ast.vy = (ast.vy / spd) * DEVICE_LIMITS.maxPilotSpeed;
        }
        ast.omega = Math.max(-DEVICE_LIMITS.maxPilotOmega, Math.min(DEVICE_LIMITS.maxPilotOmega, ast.omega));
      } else {
        d.burnTime = Math.max(0, (d.burnTime ?? 0) - dt * 1.4);
        d.fuel = Math.min(maxFuel, d.fuel + (spec.fuelRegenPerSec ?? 5) * dt);
      }
      continue;
    }

    if (d.type === 'gyroscope') {
      if (!d.active || ast.frozen) continue;
      const mode = d.gyroMode ?? 'stabilize';
      let desiredTorque = 0;
      const turnCmd = pilot && pilotInp ? (pilotInp.pilotTurn ?? (pilotInp.move ?? 0)) : 0;
      const brakeCmd = Boolean(pilot && pilotInp && (pilotInp.pilotBrake || pilotInp.jump));

      if (pilot && Math.abs(turnCmd) > 0.15) {
        desiredTorque = Math.sign(turnCmd) * (spec.gyroTorque ?? 1750);
      } else if (brakeCmd) {
        desiredTorque = -ast.omega * (spec.gyroDamping ?? 2.8) * 1.8 * inertia * 0.015;
      } else if (mode === 'cw') {
        desiredTorque = (spec.gyroTorque ?? 1750) * 0.65;
      } else if (mode === 'ccw') {
        desiredTorque = -(spec.gyroTorque ?? 1750) * 0.65;
      } else if (mode === 'stop') {
        desiredTorque = -ast.omega * (spec.gyroDamping ?? 2.8) * 2.1 * inertia * 0.015;
      } else {
        // Auto-stabilize angular velocity smoothly via torque (never instant snap)
        desiredTorque = -ast.omega * (spec.gyroDamping ?? 2.8) * inertia * 0.012;
      }

      if (Math.abs(desiredTorque) > 5) {
        if (consumeAsteroidEnergy(world, energyPools, ast.id, spec.energyCost * dt)) {
          const maxT = (spec.gyroTorque ?? 1750) * 4;
          const clampedT = Math.max(-maxT, Math.min(maxT, desiredTorque));
          ast.omega += (clampedT * dt) / inertia * 18;
          ast.omega = Math.max(-DEVICE_LIMITS.maxPilotOmega, Math.min(DEVICE_LIMITS.maxPilotOmega, ast.omega));
        }
      }
      continue;
    }

    if (d.type === 'shield_generator') {
      if (!d.active) continue;
      const maxS = d.maxShield ?? spec.maxShield ?? 150;
      const curS = d.shield ?? 0;
      if (curS < maxS && world.timeElapsed - (d.lastShieldHitAt ?? -999) >= (spec.shieldRegenDelay ?? 8)) {
        if (consumeAsteroidEnergy(world, energyPools, ast.id, spec.energyCost * dt)) {
          d.shield = Math.min(maxS, curS + (spec.shieldRegenRate ?? 10) * dt);
        }
      }
      continue;
    }

    if (d.type === 'gravity_generator') {
      const mode = d.gravityMode ?? 'attract';
      if (!d.active || mode === 'off') continue;
      if (!consumeAsteroidEnergy(world, energyPools, ast.id, spec.energyCost * dt)) continue;
      const range = spec.gravityRange ?? 350;
      const sign = mode === 'attract' ? 1 : -1;
      const meteorF = spec.gravityMeteorForce ?? 640;
      const playerF = spec.gravityPlayerForce ?? 165;

      for (let j = 0; j < world.asteroids.length; j++) {
        const other = world.asteroids[j];
        if (other.id === ast.id || other.frozen) continue;
        if (other.kind !== 'meteor' && !other.isFragment && !other.knockable) continue;
        const dx = wt.x - other.x;
        const dy = wt.y - other.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 18 || dist > range) continue;
        const falloff = 1 - dist / range;
        const mass = Math.max(0.5, other.mass ?? 1);
        const accel = (meteorF * falloff * sign) / mass;
        other.vx += (dx / dist) * accel * dt;
        other.vy += (dy / dist) * accel * dt;
      }

      for (let j = 0; j < world.players.length; j++) {
        const pl = world.players[j];
        if (pl.respawnTimer > 0 || pl.eliminated || pl.attachedAsteroidId === ast.id || pl.pilotingAsteroidId === ast.id) continue;
        const dx = wt.x - pl.x;
        const dy = wt.y - pl.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 28 || dist > range) continue;
        // Player pull is weaker than meteors and never modifies surface adhesion normals
        const falloff = 1 - dist / range;
        pl.vx += (dx / dist) * playerF * falloff * sign * dt;
        pl.vy += (dy / dist) * playerF * falloff * sign * dt;
      }
      continue;
    }

    if (d.type === 'tractor_beam') {
      if (!d.active) {
        d.tractorTargetId = null;
        continue;
      }
      const range = spec.tractorRange ?? 600;
      let target = d.tractorTargetId ? astMap.get(d.tractorTargetId) ?? null : null;
      if (target) {
        const dist = Math.hypot(target.x - wt.x, target.y - wt.y);
        if (dist > range || target.id === ast.id) {
          d.tractorTargetId = null;
          target = null;
        }
      }
      if (!target) {
        let bestD = range;
        for (let j = 0; j < world.asteroids.length; j++) {
          const cand = world.asteroids[j];
          if (cand.id === ast.id || cand.frozen) continue;
          if (cand.kind !== 'meteor' && !cand.isFragment && cand.radius > 55) continue;
          const dist = Math.hypot(cand.x - wt.x, cand.y - wt.y);
          if (dist < bestD && dist > 60) {
            bestD = dist;
            target = cand;
          }
        }
        d.tractorTargetId = target ? target.id : null;
      }
      if (target && consumeAsteroidEnergy(world, energyPools, ast.id, spec.energyCost * dt)) {
        const desiredDist = Math.max(95, ast.radius + target.radius + 42);
        const desiredX = wt.x + Math.cos(wt.angle) * desiredDist * 0.55;
        const desiredY = wt.y + Math.sin(wt.angle) * desiredDist * 0.55;
        const ex = desiredX - target.x;
        const ey = desiredY - target.y;
        const k = spec.tractorSpringK ?? 5.2;
        const damp = spec.tractorDamping ?? 3.0;
        const m = Math.max(0.6, target.mass ?? 1);
        target.vx += ((ex * k - (target.vx - ast.vx) * damp) * dt) / m;
        target.vy += ((ey * k - (target.vy - ast.vy) * damp) * dt) / m;
        const tSpd = Math.hypot(target.vx, target.vy);
        if (tSpd > 620) {
          target.vx = (target.vx / tSpd) * 620;
          target.vy = (target.vy / tSpd) * 620;
        }
      }
      continue;
    }

    if (d.type === 'repair_module') {
      if (!d.active) continue;
      const rRange = spec.repairRange ?? 120;
      const rate = spec.repairRatePerSec ?? 5;
      let repairedAny = false;
      for (let j = 0; j < devices.length; j++) {
        const ally = devices[j];
        if (ally.id === d.id || ally.asteroidId !== ast.id || ally.hp >= ally.maxHp || ally.hp <= 0) continue;
        if (Math.hypot(ally.localX - d.localX, ally.localY - d.localY) <= rRange) {
          if (!repairedAny && !consumeAsteroidEnergy(world, energyPools, ast.id, spec.energyCost * dt)) break;
          repairedAny = true;
          ally.hp = Math.min(ally.maxHp, ally.hp + rate * dt);
        }
      }
    }
  }
}

/** Update capsule pickups on the map (only when devicesEnabled & not sandbox). */
export function updateDeviceCapsules(
  world: WorldState,
  dt: number,
  nextIdFn: (prefix: string) => string,
  events: SimEvent[]
): void {
  if (!world.devicesEnabled || world.config.mode === 'sandbox') return;
  if (!world.deviceCapsules) world.deviceCapsules = [];

  world.deviceCapsuleTimer = (world.deviceCapsuleTimer ?? 4) - dt;
  if (world.deviceCapsuleTimer <= 0 && world.deviceCapsules.length < DEVICE_LIMITS.maxCapsulesOnMap) {
    world.deviceCapsuleTimer = DEVICE_LIMITS.capsuleSpawnInterval;
    const ang = Math.random() * Math.PI * 2;
    const r = 180 + Math.random() * Math.min(world.boundsRadius * 0.56, 760);
    world.deviceCapsules.push({
      id: nextIdFn('dcap'),
      type: pickRandomCapsuleType(),
      x: Math.cos(ang) * r,
      y: Math.sin(ang) * r,
      vx: (Math.random() - 0.5) * 35,
      vy: (Math.random() - 0.5) * 35,
      radius: 17,
      angle: Math.random() * Math.PI * 2,
      ttl: DEVICE_LIMITS.capsuleTtl,
    });
  }

  for (let i = world.deviceCapsules.length - 1; i >= 0; i--) {
    const c = world.deviceCapsules[i];
    c.ttl -= dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.angle += dt * 1.1;
    if (c.ttl <= 0) {
      world.deviceCapsules.splice(i, 1);
      continue;
    }

    for (let j = 0; j < world.players.length; j++) {
      const p = world.players[j];
      if (p.respawnTimer > 0 || p.eliminated) continue;
      if (Math.hypot(p.x - c.x, p.y - c.y) <= c.radius + 22) {
        if (!p.deviceInventory) p.deviceInventory = [];
        if (p.deviceInventory.length < DEVICE_LIMITS.maxInventory) {
          p.deviceInventory.push(c.type);
          p.selectedDeviceSlot = p.deviceInventory.length - 1;
          events.push({
            type: 'device_pickup',
            x: c.x,
            y: c.y,
            playerId: p.id,
            color: DEVICES_BY_TYPE[c.type].color,
            text: `+${DEVICES_BY_TYPE[c.type].label}`,
          });
          world.deviceCapsules.splice(i, 1);
          break;
        }
      }
    }
  }
}
