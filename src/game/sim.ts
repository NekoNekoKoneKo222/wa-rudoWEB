import {
  DESTRUCTION_CONFIG,
  METEOR_IMPACT_CONFIG,
  ORBIT_CONFIG,
  PHYSICS_V13_CONFIG,
  SPECIAL_ASTEROID_CONFIG,
  TUTORIAL_STEPS,
} from './config';
import {
  applyImpulseAtPoint,
  clamp,
  createIrregularPolygon,
  createRegularPolygon,
  findClosestPolygonEdge,
  getAsteroidSurfaceVelocity,
  getEdgeWorld,
  getHollowInnerEdgeInfo,
  getWorldVertices,
  isPointInHollowEntrance,
  normalize,
  pointInPolygon,
  probeSurfacesMultiRay,
  reflectVector,
  resolveAsteroidVsAsteroid,
  resolveCircleVsAsteroids,
  splitAsteroidIntoFragments,
} from './geometry';
import {
  buildMapAsteroids,
  buildRaceCheckpoints,
  buildTutorialAsteroids,
  buildWorldFromCustomMap,
  getMapStars,
  makeAsteroid,
  MAPS_BY_ID,
} from './maps';
import { MATERIALS, URANIUM_CONFIG } from './materials';
import { SPECIAL_KO_CONFIG, SPECIAL_KO_META } from './specialKo';
import { SUPPLY_CONFIG, SUPPLY_ITEMS, SUPPLY_ITEM_LIST } from './supplyItems';
import {
  computeStarShotDamage,
  segmentCircleIntersect,
  segmentVsAsteroid,
  starShotPool,
  TELESCOPE_CONFIG,
} from './telescope';
import {
  absorbDamageWithAsteroidShields,
  areDevicesEnabledForMode,
  canPlaceDevice,
  createDevice,
  damageDevice,
  DEVICE_LIMITS,
  DEVICES_BY_TYPE,
  findNearbyControlCore,
  getDeviceWorldTransform,
  inheritDevicesOnAsteroidSplit,
  snapWorldToAsteroidSurface,
  updateAsteroidDevices,
  updateDeviceCapsules,
} from './devices';
import {
  AsteroidState,
  Difficulty,
  DisasterKind,
  InputState,
  MatchConfig,
  PLAYER_COLORS,
  PlayerState,
  ProjectileState,
  SimEvent,
  SpecialKoType,
  SupplyItemType,
  TutorialState,
  Vec2,
  WeaponId,
  WorldState,
} from './types';
import { WEAPONS_BY_ID } from './weapons';

export const FIXED_DT = 1 / 60;
export const PLAYER_RADIUS = 16;
export const PLAYER_FOOT_OFFSET = 22;
export const MATCH_DURATION_QUICK = 300; // 5 minutes
export const MAX_PLAYERS = 8;

export const DISASTER_KINDS: DisasterKind[] = [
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
];

export const DISASTER_LABELS: Record<DisasterKind, string> = {
  meteor_shower: '隕石群飛来',
  solar_storm: '太陽風発生',
  black_hole: '巨大ブラックホール出現',
  planet_collision: '小惑星衝突',
  zero_gravity: '無重力フィールド',
  new_planet: '新たな小惑星が出現',
  moon_fall: '巨大衛星落下',
  chain_collision: '連鎖衝突発生',
  solar_wind: '超太陽風ストーム',
  gravity_shift: '局所重力反転',
  crystal_rain: '結晶雨飛来',
  space_freeze: '宇宙凍結波',
  second_universe: '領域拡張イベント',
};

export function createEmptyInput(): InputState {
  return {
    seq: 0,
    move: 0,
    moveY: 0,
    aimAngle: 0,
    aimDist: 280,
    jump: false,
    fire: false,
    skill: false,
    dash: false,
    toggleAdhesion: false,
    orbitToggle: false,
  };
}

function nextId(world: WorldState, prefix: string): string {
  world.nextEntityId += 1;
  return `${prefix}_${world.nextEntityId}`;
}

function createTutorialState(): TutorialState {
  return {
    stepIndex: 0,
    completedIds: [],
    allDone: false,
    walkDistance: 0,
    sawDetach: false,
    sawJump: false,
    sawRecoil: false,
    sawOrbit: false,
    sawMeteorLaunch: false,
    sawAsteroidBreak: false,
  };
}

function markTutorialFlag(world: WorldState, flag: keyof Pick<TutorialState, 'sawDetach' | 'sawJump' | 'sawRecoil' | 'sawOrbit' | 'sawMeteorLaunch' | 'sawAsteroidBreak'>) {
  const tut = world.tutorial;
  if (!tut) return;
  tut[flag] = true;
  syncTutorialProgress(tut);
}

function syncTutorialProgress(tut: TutorialState) {
  const doneSet = new Set(tut.completedIds);
  if (tut.walkDistance >= 140) doneSet.add('move');
  if (tut.sawDetach && tut.sawJump) doneSet.add('adhesion');
  if (tut.sawRecoil) doneSet.add('recoil');
  if (tut.sawOrbit) doneSet.add('orbit');
  if (tut.sawMeteorLaunch) doneSet.add('meteor');
  if (tut.sawAsteroidBreak) doneSet.add('destroy');

  tut.completedIds = Array.from(doneSet);
  const nextIdx = TUTORIAL_STEPS.findIndex((s) => !doneSet.has(s.id));
  if (nextIdx === -1) {
    tut.stepIndex = TUTORIAL_STEPS.length;
    tut.allDone = true;
  } else {
    tut.stepIndex = nextIdx;
    tut.allDone = false;
  }
}

export function createPlayerState(
  id: string,
  name: string,
  color: string,
  weaponId: WeaponId,
  isCpu: boolean,
  difficulty: Difficulty,
  spawnIndex: number,
  world: WorldState
): PlayerState {
  const effectiveWeapon: WeaponId = world.config.mode === 'meteor_ball' ? 'space_bat' : weaponId;
  const spawn = findSafeSpawn(world, spawnIndex);
  const w = WEAPONS_BY_ID[effectiveWeapon];
  return {
    id,
    name,
    color,
    isCpu,
    difficulty,
    weaponId: effectiveWeapon,
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    angle: spawn.angle,
    aimAngle: spawn.angle - Math.PI / 2,
    facing: 1,
    moveState: spawn.asteroidId ? 'ATTACHED' : 'FREE_SPACE',
    adhesionOn: true,
    attachedAsteroidId: spawn.asteroidId,
    attachedEdgeIndex: spawn.edgeIndex,
    edgeDist: spawn.edgeDist,
    edgeLockTimer: 0,
    lockedFromEdge: -1,
    normalX: spawn.nx,
    normalY: spawn.ny,
    detachCooldown: 0,
    grounded: spawn.asteroidId !== null,
    iceSlideVel: 0,
    orbitAsteroidId: null,
    orbitRadius: 0,
    orbitDir: 1,
    orbitAngle: 0,
    orbitSpeed: 0,
    orbitCooldown: 0,
    hp: 100,
    maxHp: 100,
    kos: 0,
    deaths: 0,
    lives: 3,
    damageDealt: 0,
    eliminated: false,
    lastAttackerId: null,
    lastHitAt: 0,
    respawnTimer: 0,
    invulnTimer: 1.5,
    fireCooldown: 0,
    skillCooldown: 0,
    skillMaxCooldown: w.skillCooldown,
    dashCooldown: 0,
    dashTimer: 0,
    boostTimer: 0,
    solarHeat: 0,
    slowTimer: 0,
    portalBoostTimer: 0,
    portalCooldown: 0,
    meteorChargeTimer: 0,
    meteorDashDirX: 0,
    meteorDashDirY: 0,
    cometDashTimer: 0,
    hammerSwingTimer: 0,
    hammerSwingAngle: 0,
    batSwingTimer: 0,
    batSwingAngle: 0,
    grabbedAsteroidId: null,
    orbitingMeteorIds: [],
    orbitReleaseQueue: 0,
    orbitReleaseTimer: 0,
    checkpointIndex: 0,
    raceFinishedAt: null,
    satX: spawn.x + 36,
    satY: spawn.y - 36,
    satOrbitAngle: spawnIndex * 0.8,
    satTargetAsteroidId: null,
    satControlTimer: 0,
    satAutoFireCooldown: 0,
    ragdollTimer: 0,
    ragdollSeverity: 'none',
    ragdollSpin: 0,
    walkPhase: 0,
    afterimageTimer: 0,
    hitFlashTimer: 0,
    lastInputSeq: 0,
    connected: true,
    buffs: {},
    shieldActive: false,
    emergencyThrusterCooldown: 0,
    emergencyThrusterUsedThisRagdoll: false,
    ragdollElapsed: 0,
    wallKickWindow: 0,
    lastOrbitExitAt: -999,
    observationTimer: 0,
    observationEmpowered: false,
    orbitAngleAccum: 0,
    orbitLapsThisMatch: 0,
    lastOutOfBoundsRescueAt: -999,
    nearOutOfBoundsFlag: false,
    invincible: false,
    inShadow: false,
    inStarHeat: false,
    attachedInnerWall: false,
  };
}

export function findSafeSpawn(
  world: WorldState,
  seedIndex: number
): { x: number; y: number; angle: number; asteroidId: string | null; edgeIndex: number; edgeDist: number; nx: number; ny: number } {
  if (world.customSpawns && world.customSpawns.length > 0) {
    const sp = world.customSpawns[Math.abs(seedIndex) % world.customSpawns.length];
    return { x: sp.x, y: sp.y, angle: 0, asteroidId: null, edgeIndex: 0, edgeDist: 0, nx: 0, ny: -1 };
  }
  const candidates = world.asteroids.filter(
    (a) => a.kind !== 'meteor' && a.attachable !== false && !a.isFragment && a.material !== 'uranium'
  );
  const pool = candidates.length > 0 ? candidates : world.asteroids.filter((a) => a.kind !== 'meteor');
  if (pool.length === 0) {
    return { x: 0, y: 0, angle: 0, asteroidId: null, edgeIndex: 0, edgeDist: 0, nx: 0, ny: -1 };
  }
  const ast = pool[Math.abs(seedIndex) % pool.length];
  const n = ast.localVertices.length;
  const edgeIndex = Math.abs(seedIndex * 3 + 1) % n;
  const edge = getEdgeWorld(ast, edgeIndex);
  const edgeDist = edge.length * 0.5;
  return {
    x: edge.ax + edge.tx * edgeDist + edge.nx * PLAYER_FOOT_OFFSET,
    y: edge.ay + edge.ty * edgeDist + edge.ny * PLAYER_FOOT_OFFSET,
    angle: Math.atan2(edge.ny, edge.nx) + Math.PI / 2,
    asteroidId: ast.id,
    edgeIndex,
    edgeDist,
    nx: edge.nx,
    ny: edge.ny,
  };
}

export function createWorld(
  config: MatchConfig,
  roster: Array<{ id: string; name: string; color: string; weaponId: WeaponId; isCpu: boolean; difficulty?: Difficulty }>
): WorldState {
  const isCustom = (config.mapId === 'custom' || config.mode === 'custom_battle') && Boolean(config.customMapData);
  const effectiveMapId = config.mode === 'destruction_battle' ? 'shattered_belt' : config.mapId;
  const mapMeta = MAPS_BY_ID[effectiveMapId] ?? MAPS_BY_ID.orbital;

  const isUnlimited =
    config.mode === 'training' ||
    config.mode === 'tutorial' ||
    config.mode === 'free' ||
    config.mode === 'sandbox';
  const timeRemaining =
    config.timeLimitSeconds !== undefined
      ? config.timeLimitSeconds
      : config.mode === 'quick' ||
          config.mode === 'meteor_ball' ||
          config.mode === 'destruction_battle' ||
          config.mode === 'cosmic_chaos' ||
          config.mode === 'meteor_survival' ||
          config.mode === 'custom_battle'
        ? MATCH_DURATION_QUICK
        : config.mode === 'survival'
          ? 360
          : isUnlimited
            ? -1
            : 300;

  let asteroids: AsteroidState[];
  let stars = getMapStars(effectiveMapId);
  let fields: WorldState['fields'] = [];
  let customSpawns: Vec2[] | undefined;
  let boundsRadius = config.mode === 'tutorial' ? 1200 : mapMeta.boundsRadius;

  if (isCustom && config.customMapData) {
    const built = buildWorldFromCustomMap(config.customMapData);
    asteroids = built.asteroids;
    stars = built.stars;
    fields = built.fields;
    customSpawns = built.spawns;
    boundsRadius = built.boundsRadius;
  } else {
    asteroids =
      config.mode === 'tutorial'
        ? buildTutorialAsteroids()
        : buildMapAsteroids(effectiveMapId);
  }

  if (!isCustom && effectiveMapId === 'event_horizon') {
    fields.push({
      id: 'eh_center_bh',
      kind: 'event_horizon',
      ownerId: null,
      x: 0,
      y: 0,
      radius: 420,
      strength: 540,
      damage: 28,
      ttl: 999999,
      maxTtl: 999999,
      color: '#A855F7',
    });
  }

  if (config.mode === 'destruction_battle') {
    for (const a of asteroids) {
      if (a.breakable && a.kind !== 'unbreakable') {
        a.maxHp = Math.max(30, Math.round(a.maxHp * DESTRUCTION_CONFIG.destructionModeHpScale));
        a.hp = a.maxHp;
      }
    }
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.78;
      asteroids.push(
        makeAsteroid(
          `db_extra_${i}`,
          'fragile',
          Math.cos(ang) * 440,
          Math.sin(ang) * 440,
          createIrregularPolygon(6, 62, 0.22, 7000 + i * 37),
          { maxHp: 48, omega: 0.25 }
        )
      );
    }
  } else if (config.mode === 'meteor_ball') {
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2 + 0.2;
      asteroids.push(
        makeAsteroid(
          `mb_m_${i}`,
          'meteor',
          Math.cos(ang) * 340,
          Math.sin(ang) * 340,
          createIrregularPolygon(7, 36, 0.16, 8100 + i * 19),
          {
            omega: i % 2 === 0 ? 0.5 : -0.5,
            knockable: true,
            isArenaMeteor: true,
            color: '#5C221E',
            rimColor: '#FDE047',
          }
        )
      );
    }
  } else if (config.mode === 'cosmic_chaos') {
    // Extra lively chaotic arena with uranium & crystal outcrops
    asteroids.push(
      makeAsteroid('cc_u1', 'uranium', -320, 0, createRegularPolygon(6, 60, 0.2)),
      makeAsteroid('cc_c1', 'crystal', 320, 0, createRegularPolygon(6, 68, 0.5))
    );
  }

  const instantStart = config.mode === 'training' || config.mode === 'tutorial' || config.mode === 'sandbox';
  const itemsEnabled =
    config.mode === 'sandbox'
      ? false
      : config.itemsEnabled !== undefined
        ? config.itemsEnabled
        : config.mode !== 'tutorial' && config.mode !== 'orbit_race';

  const world: WorldState = {
    tick: 0,
    timeElapsed: 0,
    timeRemaining,
    phase: instantStart ? 'PLAYING' : 'COUNTDOWN',
    countdown: instantStart ? 0 : 3.0,
    winnerId: null,
    boundsRadius,
    config: { ...config, itemsEnabled },
    asteroids,
    players: [],
    projectiles: [],
    fields,
    portals: [],
    disaster: {
      active: null,
      warning: null,
      warningTimer: 0,
      activeTimer: 0,
      nextTimer: config.mode === 'cosmic_chaos' ? 7 : 18,
      windDirX: 1,
      windDirY: 0,
      bannerText: '',
    },
    nextEntityId: 200,
    zeroGravityOverride: false,
    checkpoints: config.mode === 'orbit_race' ? buildRaceCheckpoints(effectiveMapId, asteroids) : undefined,
    tutorial: config.mode === 'tutorial' ? createTutorialState() : undefined,
    meteorBallSpawnTimer: config.mode === 'meteor_ball' || config.mode === 'meteor_survival' ? 10 : undefined,
    stars,
    items: [],
    itemSpawnTimer: config.mode === 'cosmic_chaos' ? 4.5 : SUPPLY_CONFIG.spawnInterval,
    customSpawns,
    universeExpanded: false,
    streamMeteorTimer: 0,
    sandboxPaused: false,
    sandboxTimeScale: 1,
    devices: [],
    deviceCapsules: [],
    deviceCapsuleTimer: 3.5,
    devicesEnabled: areDevicesEnabledForMode(config.mode),
    sandboxInfiniteFuel: false,
    sandboxInfiniteEnergy: false,
    sandboxDeviceInvincible: false,
  };

  // Load initial devices from custom map if provided
  if (isCustom && config.customMapData?.devices && config.customMapData.devices.length > 0) {
    for (const d of config.customMapData.devices) {
      if (!world.asteroids.some((a) => a.id === d.asteroidId)) continue;
      world.devices!.push(
        createDevice(d.id, d.type, d.asteroidId, d.localX, d.localY, d.localAngle, null, {
          teamId: d.teamId ?? null,
          active: d.active !== false,
          gravityMode: d.gravityMode,
          gyroMode: d.gyroMode,
        })
      );
    }
  }

  roster.slice(0, MAX_PLAYERS).forEach((entry, idx) => {
    world.players.push(
      createPlayerState(
        entry.id,
        entry.name,
        entry.color || PLAYER_COLORS[idx % PLAYER_COLORS.length],
        entry.weaponId,
        entry.isCpu,
        entry.difficulty ?? config.cpuDifficulty,
        idx,
        world
      )
    );
  });

  return world;
}

function isPlayerOwnTetheredAsteroid(p: PlayerState, ast: AsteroidState): boolean {
  if (p.grabbedAsteroidId === ast.id) return true;
  if (p.orbitingMeteorIds && p.orbitingMeteorIds.includes(ast.id)) return true;
  if (ast.launchedById === p.id && (ast.launchGrace ?? 0) > 0) return true;
  return false;
}

function getCollidableAsteroidsForPlayer(world: WorldState, p: PlayerState): AsteroidState[] {
  const hasHeld = Boolean(p.grabbedAsteroidId) || Boolean(p.orbitingMeteorIds && p.orbitingMeteorIds.length > 0);
  if (!hasHeld) {
    // Fast path: check only if any asteroid has an active launchGrace belonging to this player
    let anyGrace = false;
    for (let i = 0; i < world.asteroids.length; i++) {
      const a = world.asteroids[i];
      if (a.launchedById === p.id && (a.launchGrace ?? 0) > 0) {
        anyGrace = true;
        break;
      }
    }
    if (!anyGrace) return world.asteroids;
  }
  return world.asteroids.filter((a) => !isPlayerOwnTetheredAsteroid(p, a));
}

/** Find the closest orbit-eligible asteroid within capture range for a player. */
export function findOrbitCandidate(
  world: WorldState,
  p: PlayerState
): { asteroid: AsteroidState; radius: number; dist: number; angle: number } | null {
  if (p.respawnTimer > 0 || p.eliminated || p.ragdollTimer > 0) return null;
  const bonus = p.weaponId === 'orbit' ? ORBIT_CONFIG.passiveCaptureBonus : 0;
  let best: { asteroid: AsteroidState; radius: number; dist: number; angle: number } | null = null;
  let bestGap = Infinity;

  for (let i = 0; i < world.asteroids.length; i++) {
    const ast = world.asteroids[i];
    if (ast.kind === 'meteor' || ast.orbitable === false || ast.radius < 48) continue;
    if (isPlayerOwnTetheredAsteroid(p, ast)) continue;
    const dx = p.x - ast.x;
    const dy = p.y - ast.y;
    const dist = Math.hypot(dx, dy);
    const desiredRadius = ast.radius + PLAYER_FOOT_OFFSET + ORBIT_CONFIG.safetyPadding;
    const maxCapture = desiredRadius + ORBIT_CONFIG.captureExtraRange + bonus;
    if (dist <= maxCapture && dist >= ast.radius * 0.65) {
      const gap = Math.abs(dist - desiredRadius);
      if (gap < bestGap) {
        bestGap = gap;
        best = {
          asteroid: ast,
          radius: desiredRadius,
          dist,
          angle: Math.atan2(dy, dx),
        };
      }
    }
  }
  return best;
}

export function enterOrbit(
  world: WorldState,
  p: PlayerState,
  ast: AsteroidState,
  events: SimEvent[]
): boolean {
  if (p.ragdollTimer > 0 || p.respawnTimer > 0 || p.eliminated || ast.orbitable === false) return false;
  const dx = p.x - ast.x;
  const dy = p.y - ast.y;
  const dist = Math.hypot(dx, dy);
  const desiredR = ast.radius + PLAYER_FOOT_OFFSET + ORBIT_CONFIG.safetyPadding;

  // Release adhesion cleanly first (inheriting surface velocity)
  if (p.attachedAsteroidId) {
    detachPlayer(world, p, events, false);
  }

  const radialX = dist > 1 ? dx / dist : 1;
  const radialY = dist > 1 ? dy / dist : 0;
  const relVx = p.vx - ast.vx;
  const relVy = p.vy - ast.vy;

  // Determine CW vs CCW from cross product of radius vector & relative velocity
  const crossZ = radialX * relVy - radialY * relVx;
  const dir: 1 | -1 = Math.abs(crossZ) > 12 ? (crossZ >= 0 ? 1 : -1) : p.facing >= 0 ? 1 : -1;

  // Tangent unit vector
  const tx = -radialY * dir;
  const ty = radialX * dir;
  const curTan = relVx * tx + relVy * ty;
  const passiveMult = p.weaponId === 'orbit' ? ORBIT_CONFIG.passiveSpeedMultiplier : 1;
  const minSpd = ORBIT_CONFIG.minOrbitSpeed * passiveMult;
  const maxSpd = ORBIT_CONFIG.maxOrbitSpeed * passiveMult;
  const orbitSpd = clamp(Math.max(Math.abs(curTan), minSpd), minSpd, maxSpd);

  p.orbitAsteroidId = ast.id;
  p.orbitRadius = desiredR;
  p.orbitDir = dir;
  p.orbitAngle = Math.atan2(dy, dx);
  p.orbitAngleAccum = 0;
  p.orbitSpeed = orbitSpd;
  p.moveState = 'ORBITING';
  p.grounded = false;
  p.vx = ast.vx + tx * orbitSpd;
  p.vy = ast.vy + ty * orbitSpd;
  p.orbitCooldown = 0.12;
  markTutorialFlag(world, 'sawOrbit');

  events.push({ type: 'orbit_enter', x: p.x, y: p.y, playerId: p.id, color: '#38BDF8' });
  return true;
}

export function exitOrbit(
  world: WorldState,
  p: PlayerState,
  events: SimEvent[],
  playSound = true
) {
  if (!p.orbitAsteroidId) return;
  const ast = world.asteroids.find((a) => a.id === p.orbitAsteroidId);
  if (ast) {
    // Preserve exact tangential velocity + asteroid movement! Never zero out velocity.
    const rx = Math.cos(p.orbitAngle);
    const ry = Math.sin(p.orbitAngle);
    const tx = -ry * p.orbitDir;
    const ty = rx * p.orbitDir;
    const speedMag = Math.max(Math.hypot(p.vx - ast.vx, p.vy - ast.vy), p.orbitSpeed);
    let outVx = ast.vx + tx * speedMag;
    let outVy = ast.vy + ty * speedMag;

    // GRAVITY SLINGSHOT: only moving large asteroids grant bonus launch acceleration (prevents infinite stationary loops)
    const astSpd = Math.hypot(ast.vx, ast.vy);
    const boost = p.slingshotBoost ?? 0;
    if (ast.radius >= 55 && astSpd >= 28 && boost > 0.08) {
      const bonusSpd = Math.min(280, boost * (astSpd * 0.85));
      outVx += tx * bonusSpd;
      outVy += ty * bonusSpd;
      events.push({ type: 'slingshot_boost', x: p.x, y: p.y, playerId: p.id, color: '#38BDF8', amount: Math.round(bonusSpd) });
    }
    const outSpd = Math.hypot(outVx, outVy);
    const maxLaunch = 980;
    if (outSpd > maxLaunch) {
      outVx = (outVx / outSpd) * maxLaunch;
      outVy = (outVy / outSpd) * maxLaunch;
    }
    p.vx = outVx;
    p.vy = outVy;
  }
  p.orbitAsteroidId = null;
  p.orbitSpeed = 0;
  p.slingshotBoost = 0;
  p.slingshotExitVx = 0;
  p.slingshotExitVy = 0;
  p.orbitCooldown = 0.22;
  p.lastOrbitExitAt = world.timeElapsed;
  if (p.moveState === 'ORBITING') {
    p.moveState = 'FREE_SPACE';
  }
  if (playSound) {
    events.push({ type: 'orbit_exit', x: p.x, y: p.y, playerId: p.id, color: '#818CF8' });
  }
}

export interface DamageOpts {
  ragdoll?: 'none' | 'stumble' | 'full';
  detach?: boolean;
  isSlow?: boolean;
  isSolarHit?: boolean;
  isMeteorImpact?: boolean;
  sourceAsteroid?: AsteroidState | null;
  weaponId?: WeaponId;
  originX?: number;
  originY?: number;
  isChainExplosion?: boolean;
}

export function applyDamageAndKnockback(
  world: WorldState,
  target: PlayerState,
  attackerId: string | null,
  rawAmount: number,
  kbX: number,
  kbY: number,
  events: SimEvent[],
  opts: DamageOpts = {}
) {
  if (target.eliminated || target.respawnTimer > 0 || target.invulnTimer > 0 || target.invincible) return;

  // METEOR BALL mode: direct weapon damage to players is disabled (knockback still happens)
  let amount = Math.max(0, Math.round(rawAmount));
  if (world.config.mode === 'meteor_ball' && !opts.isMeteorImpact) {
    amount = 0;
  }
  if (world.config.mode === 'tutorial' && target.id !== attackerId && target.hp <= 20) {
    amount = Math.min(amount, Math.max(0, target.hp - 10));
  }

  // SPACE SHIELD item: blocks 1 incoming damage instance!
  if (amount > 0 && target.shieldActive) {
    target.shieldActive = false;
    if (target.buffs) delete target.buffs.space_shield;
    amount = 0;
    events.push({ type: 'shield_block', x: target.x, y: target.y, playerId: target.id, color: '#FDE047' });
  }

  // Mass & gravity battery buffs affect knockback resistance
  const kbResist =
    ((target.buffs?.mass_capsule ?? 0) > 0 ? 0.58 : 1.0) *
    ((target.buffs?.light_capsule ?? 0) > 0 ? 1.48 : 1.0) *
    ((target.buffs?.gravity_battery ?? 0) > 0 && target.attachedAsteroidId ? 0.42 : 1.0);
  const adjKbX = kbX * kbResist;
  const adjKbY = kbY * kbResist;

  target.hp = Math.max(0, target.hp - amount);
  target.hitFlashTimer = 0.16;
  target.lastAttackerId = attackerId;
  target.lastHitAt = world.timeElapsed;

  const attacker = attackerId ? world.players.find((p) => p.id === attackerId) : null;
  if (attacker && attacker.id !== target.id && amount > 0) {
    attacker.damageDealt += amount;
    if (opts.isSolarHit && attacker.weaponId === 'solar') {
      attacker.solarHeat = Math.min(3, attacker.solarHeat + 1);
    }
  }

  if (opts.isSlow) {
    target.slowTimer = Math.max(target.slowTimer, 2.2);
  }

  const kbMag = Math.hypot(adjKbX, adjKbY);
  const strongHit = opts.ragdoll === 'full' || kbMag > 330 || amount >= 12;
  const mediumHit = opts.ragdoll === 'stumble' || kbMag > 160 || amount >= 7;

  if (opts.detach || strongHit) {
    exitOrbit(world, target, events, false);
    detachPlayer(world, target, events, false);
  }

  target.vx += adjKbX;
  target.vy += adjKbY;

  if (strongHit) {
    const wasRagdoll = target.ragdollTimer > 0;
    target.ragdollSeverity = 'full';
    target.ragdollTimer = Math.max(target.ragdollTimer, 0.8);
    if (!wasRagdoll) {
      target.ragdollElapsed = 0;
      target.emergencyThrusterUsedThisRagdoll = false;
    }
    target.ragdollSpin = (adjKbX >= 0 ? 1 : -1) * (5 + Math.min(9, kbMag * 0.015));
    target.moveState = 'RAGDOLL';
    exitOrbit(world, target, events, false);
    if ((target.observationTimer ?? 0) > 0) {
      target.observationTimer = 0;
      target.observationEmpowered = false;
      events.push({ type: 'observation_end', x: target.x, y: target.y, playerId: target.id, weaponId: 'telescope', color: TELESCOPE_CONFIG.colors.lensCore });
    }
  } else if (mediumHit && target.ragdollSeverity !== 'full') {
    const wasRagdoll = target.ragdollTimer > 0;
    target.ragdollSeverity = 'stumble';
    target.ragdollTimer = Math.max(target.ragdollTimer, 0.32);
    if (!wasRagdoll) {
      target.ragdollElapsed = 0;
      target.emergencyThrusterUsedThisRagdoll = false;
    }
    if ((target.observationTimer ?? 0) > 0) {
      target.observationTimer = 0;
      target.observationEmpowered = false;
      events.push({ type: 'observation_end', x: target.x, y: target.y, playerId: target.id, weaponId: 'telescope', color: TELESCOPE_CONFIG.colors.lensCore });
    }
    target.ragdollSpin = (adjKbX >= 0 ? 1 : -1) * 3.5;
    target.moveState = 'RAGDOLL';
  }

  if (amount > 0) {
    events.push({
      type: 'hit',
      x: target.x,
      y: target.y,
      vx: adjKbX,
      vy: adjKbY,
      amount,
      attackerId,
      targetId: target.id,
      weaponId: opts.weaponId,
      color: opts.isMeteorImpact ? '#FACC15' : attacker?.color ?? '#FB7185',
    });
  }

  if (target.hp <= 0) {
    handleKO(world, target, attackerId, events, opts);
  }
}

export function handleKO(
  world: WorldState,
  victim: PlayerState,
  attackerId: string | null,
  events: SimEvent[],
  koOpts: DamageOpts = {}
) {
  if (victim.respawnTimer > 0 || victim.eliminated) return;
  victim.deaths += 1;
  victim.hp = 0;
  victim.attachedAsteroidId = null;
  victim.orbitAsteroidId = null;
  victim.grabbedAsteroidId = null;
  victim.orbitingMeteorIds = [];
  victim.orbitReleaseQueue = 0;
  victim.grounded = false;
  victim.ragdollTimer = 0.8;
  victim.ragdollSeverity = 'full';
  victim.moveState = 'RESPAWNING';

  const killer =
    attackerId && attackerId !== victim.id
      ? world.players.find((p) => p.id === attackerId)
      : victim.lastAttackerId &&
          victim.lastAttackerId !== victim.id &&
          world.timeElapsed - victim.lastHitAt < SPECIAL_KO_CONFIG.attackerTtl
        ? world.players.find((p) => p.id === victim.lastAttackerId)
        : null;

  // Regular KO count increments strictly ONCE regardless of how many Special KOs trigger!
  if (killer) {
    killer.kos += 1;
  }

  // Evaluate 8 Special KO conditions!
  const specialKos: SpecialKoType[] = [];
  const srcAst = koOpts.sourceAsteroid ?? null;
  const chainCount = srcAst?.chainCount ?? (koOpts.isChainExplosion ? 2 : 0);
  const shotDist =
    koOpts.originX !== undefined && koOpts.originY !== undefined
      ? Math.hypot(victim.x - koOpts.originX, victim.y - koOpts.originY)
      : srcAst?.attackOriginX !== undefined && srcAst?.attackOriginY !== undefined
        ? Math.hypot(victim.x - srcAst.attackOriginX, victim.y - srcAst.attackOriginY)
        : killer
          ? Math.hypot(victim.x - killer.x, victim.y - killer.y)
          : 0;

  if (killer) {
    if (koOpts.isMeteorImpact || (srcAst && (srcAst.kind === 'meteor' || srcAst.isFragment))) {
      specialKos.push('METEOR_KO');
    }
    if (chainCount >= 2 || koOpts.isChainExplosion) {
      specialKos.push('CHAIN_REACTION');
    }
    if (
      killer.moveState === 'ORBITING' ||
      world.timeElapsed - (killer.lastOrbitExitAt ?? -999) <= SPECIAL_KO_CONFIG.orbitalStrikeWindow
    ) {
      specialKos.push('ORBITAL_STRIKE');
    }
    if (
      srcAst &&
      srcAst.lastAttachedPlayerId === victim.id &&
      world.timeElapsed - (srcAst.lastAttachedAt ?? -999) <= SPECIAL_KO_CONFIG.planetBreakerWindow
    ) {
      specialKos.push('PLANET_BREAKER');
    }
    if (shotDist >= SPECIAL_KO_CONFIG.longShotDist) {
      specialKos.push('LONG_SHOT');
    }
    if (
      srcAst &&
      srcAst.originalAttackerId === victim.id &&
      srcAst.launchedById === killer.id &&
      srcAst.originalAttackerId !== killer.id
    ) {
      specialKos.push('RETURN_TO_SENDER');
    }
    if (chainCount >= SPECIAL_KO_CONFIG.dominoMinChain) {
      specialKos.push('COSMIC_DOMINO');
    }
    if (
      killer.nearOutOfBoundsFlag ||
      world.timeElapsed - (killer.lastOutOfBoundsRescueAt ?? -999) <= SPECIAL_KO_CONFIG.lastHopeWindow
    ) {
      specialKos.push('LAST_HOPE');
    }
  }

  const isLongRangeMeteor = Boolean(
    killer &&
      koOpts.isMeteorImpact &&
      shotDist >= TELESCOPE_CONFIG.unlock.longRangeMeteorMinDist
  );

  events.push({
    type: 'ko',
    x: victim.x,
    y: victim.y,
    targetId: victim.id,
    attackerId: killer?.id ?? null,
    weaponId: koOpts.weaponId ?? killer?.weaponId,
    color: killer?.color ?? victim.color,
    text: killer ? `${killer.name} が ${victim.name} を撃破` : `${victim.name} が場外離脱`,
    specialKos,
    chainCount,
    distance: Math.round(shotDist),
    longRangeMeteor: isLongRangeMeteor,
  });

  if (killer && specialKos.length > 0) {
    const primaryMeta = SPECIAL_KO_META[specialKos[0]];
    events.push({
      type: 'special_ko',
      x: victim.x,
      y: victim.y,
      attackerId: killer.id,
      targetId: victim.id,
      color: primaryMeta.color,
      specialKos,
      chainCount,
      distance: Math.round(shotDist),
      text: specialKos.map((id) => SPECIAL_KO_META[id].japaneseTitle).join(' + '),
    });
  }

  if (world.config.mode === 'survival' || world.config.mode === 'meteor_survival') {
    victim.lives = Math.max(0, victim.lives - 1);
    if (victim.lives <= 0) {
      victim.eliminated = true;
      victim.respawnTimer = 9999;
      checkSurvivalWinner(world, events);
      return;
    }
  }

  victim.respawnTimer =
    world.config.mode === 'training' || world.config.mode === 'tutorial' || world.config.mode === 'sandbox' ? 1.2 : 2.1;
}

function checkSurvivalWinner(world: WorldState, events: SimEvent[]) {
  if ((world.config.mode !== 'survival' && world.config.mode !== 'meteor_survival') || world.phase !== 'PLAYING') return;
  const alive = world.players.filter((p) => !p.eliminated);
  if (alive.length <= 1) {
    world.phase = 'ENDED';
    world.winnerId = alive[0]?.id ?? null;
    events.push({
      type: 'victory',
      x: 0,
      y: 0,
      playerId: world.winnerId ?? undefined,
    });
  }
}

export function detachPlayer(
  world: WorldState,
  p: PlayerState,
  events: SimEvent[],
  playSound = true
) {
  if (p.attachedAsteroidId !== null) {
    const ast = world.asteroids.find((a) => a.id === p.attachedAsteroidId);
    if (ast) {
      const sv = getAsteroidSurfaceVelocity(ast, p.x, p.y);
      p.vx += sv.x;
      p.vy += sv.y;
    }
    p.attachedAsteroidId = null;
    p.grounded = false;
    p.detachCooldown = 0.14;
    if (p.moveState === 'ATTACHED') {
      p.moveState = 'FREE_SPACE';
    }
    if (playSound) {
      events.push({ type: 'detach', x: p.x, y: p.y, playerId: p.id, color: p.color });
    }
  }
}

function attachPlayerToEdge(
  p: PlayerState,
  ast: AsteroidState,
  edgeIndex: number,
  edgeDist: number,
  events: SimEvent[],
  isCornerSnap: boolean
) {
  const edge = getEdgeWorld(ast, edgeIndex);
  const prevEdge = p.attachedEdgeIndex;
  const prevAst = p.attachedAsteroidId;

  p.attachedAsteroidId = ast.id;
  p.attachedEdgeIndex = edge.index;
  p.edgeDist = clamp(edgeDist, 0, edge.length);
  p.normalX = edge.nx;
  p.normalY = edge.ny;
  // Exact instant snap to face normal — ZERO interpolation or averaging!
  p.angle = Math.atan2(edge.ny, edge.nx) + Math.PI / 2;
  p.x = edge.ax + edge.tx * p.edgeDist + edge.nx * PLAYER_FOOT_OFFSET;
  p.y = edge.ay + edge.ty * p.edgeDist + edge.ny * PLAYER_FOOT_OFFSET;
  p.grounded = true;
  p.moveState = 'ATTACHED';
  p.attachedInnerWall = false;
  p.orbitAsteroidId = null;
  p.vx = 0;
  p.vy = 0;
  ast.lastAttachedPlayerId = p.id;
  ast.lastAttachedAt = 0;

  if (isCornerSnap) {
    p.lockedFromEdge = prevEdge;
    p.edgeLockTimer = 0.09;
    events.push({ type: 'edge_snap', x: p.x, y: p.y, playerId: p.id, color: p.color });
  } else if (prevAst !== ast.id) {
    p.lockedFromEdge = -1;
    p.edgeLockTimer = 0;
    events.push({ type: 'attach', x: p.x, y: p.y, playerId: p.id, color: p.color });
  }
}

export function stepWorld(
  world: WorldState,
  inputs: Record<string, InputState>,
  dt: number = FIXED_DT
): SimEvent[] {
  const events: SimEvent[] = [];

  // Sandbox pause / slow-mo / fast-forward (never affects normal online matches!)
  if (world.config.mode === 'sandbox' && world.sandboxPaused) {
    return events;
  }
  const scaledDt =
    world.config.mode === 'sandbox' && world.sandboxTimeScale !== undefined
      ? clamp(world.sandboxTimeScale, 0.05, 3.0) * dt
      : dt;

  world.tick += 1;
  world.timeElapsed += scaledDt;

  if (world.phase === 'COUNTDOWN') {
    world.countdown = Math.max(0, world.countdown - scaledDt);
    updateAsteroids(world, scaledDt, events);
    for (const p of world.players) {
      if (p.attachedAsteroidId) {
        const ast = world.asteroids.find((a) => a.id === p.attachedAsteroidId);
        if (ast) {
          attachPlayerToEdge(p, ast, p.attachedEdgeIndex, p.edgeDist, [], false);
          ast.lastAttachedAt = world.timeElapsed;
        }
      }
      updateSatellite(world, p, scaledDt, events, false);
    }
    if (world.countdown <= 0) {
      world.phase = 'PLAYING';
    }
    return events;
  }

  if (world.phase === 'ENDED') {
    updateAsteroids(world, scaledDt, events);
    return events;
  }

  // Match timer
  if (world.timeRemaining > 0) {
    world.timeRemaining = Math.max(0, world.timeRemaining - scaledDt);
    if (
      world.timeRemaining <= 0 &&
      (world.config.mode === 'quick' ||
        world.config.mode === 'meteor_ball' ||
        world.config.mode === 'destruction_battle' ||
        world.config.mode === 'cosmic_chaos' ||
        world.config.mode === 'custom_battle')
    ) {
      finishQuickMatch(world, events);
      return events;
    }
  }

  // METEOR BALL / METEOR SURVIVAL periodic meteor spawn
  if (
    (world.config.mode === 'meteor_ball' || world.config.mode === 'meteor_survival') &&
    world.meteorBallSpawnTimer !== undefined
  ) {
    world.meteorBallSpawnTimer -= scaledDt;
    if (world.meteorBallSpawnTimer <= 0) {
      world.meteorBallSpawnTimer = world.config.mode === 'meteor_survival' ? 3.5 : 22;
      if (world.config.mode === 'meteor_survival') {
        spawnDisasterMeteor(world, events);
      } else if (world.asteroids.filter((a) => a.isArenaMeteor).length < 8) {
        respawnArenaMeteor(world);
      }
    }
  }

  // 1. Disasters
  updateDisasters(world, scaledDt, events);

  // 2. Stars (day/night shadow check & heat damage & binary star gravity)
  updateStarsAndLighting(world, scaledDt, events);

  // 3. Asteroids (movement, torque/omega, materials, uranium, meteor↔planet & meteor↔player)
  updateAsteroids(world, scaledDt, events);

  // 4. Hazard fields (singularities, event horizon, repulsion, gravity shift, space freeze, ice trails)
  updateHazardFields(world, scaledDt, events);

  // 5. Supply items & v1.4 asteroid devices / capsules
  updateSupplyItems(world, scaledDt, events);
  updateAsteroidDevices(world, inputs, scaledDt, events);
  updateDeviceCapsules(world, scaledDt, (prefix) => nextId(world, prefix), events);

  // 6. Portals
  for (let i = world.portals.length - 1; i >= 0; i--) {
    world.portals[i].ttl -= scaledDt;
    if (world.portals[i].ttl <= 0) {
      world.portals.splice(i, 1);
    }
  }

  // 7. Players
  for (const p of world.players) {
    const inp = inputs[p.id] ?? createEmptyInput();
    updatePlayer(world, p, inp, scaledDt, events);
  }

  // 8. Projectiles (with crystal reflection)
  updateProjectiles(world, scaledDt, events);

  // 9. Keep tutorial fragile target available
  if (world.config.mode === 'tutorial' && !world.asteroids.some((a) => a.id.startsWith('tut_fragile') || a.isFragment)) {
    if (world.tick % 240 === 0) {
      world.asteroids.push(
        makeAsteroid('tut_fragile_respawn', 'fragile', -380, -80, createIrregularPolygon(6, 74, 0.14, world.tick), {
          maxHp: 60,
          knockable: false,
        })
      );
    }
  }

  return events;
}

/** Determine whether world point (px, py) is in the shadow cast by any asteroid from a star. */
export function isPointInStarShadow(world: WorldState, px: number, py: number): boolean {
  const stars = world.stars;
  if (!stars || stars.length === 0) return false;
  for (const star of stars) {
    let shadowed = false;
    const toPx = px - star.x;
    const toPy = py - star.y;
    const distToP = Math.hypot(toPx, toPy);
    if (distToP < 10) return false;
    const dx = toPx / distToP;
    const dy = toPy / distToP;

    for (const ast of world.asteroids) {
      if (ast.radius < 30 || ast.kind === 'meteor') continue;
      const ax = ast.x - star.x;
      const ay = ast.y - star.y;
      const proj = ax * dx + ay * dy;
      if (proj <= 0 || proj >= distToP - 8) continue;
      const perp = Math.abs(ax * dy - ay * dx);
      if (perp < ast.radius * 0.88) {
        shadowed = true;
        break;
      }
    }
    if (!shadowed) return false; // lit by at least one star
  }
  return true;
}

function updateStarsAndLighting(world: WorldState, dt: number, events: SimEvent[]) {
  const stars = world.stars;
  if (!stars || stars.length === 0) return;

  for (const p of world.players) {
    if (p.respawnTimer > 0 || p.eliminated) continue;
    p.inShadow = isPointInStarShadow(world, p.x, p.y);
    p.inStarHeat = false;

    for (const star of stars) {
      const dx = star.x - p.x;
      const dy = star.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (star.gravityStrength && dist > star.radius * 0.7 && dist < 820) {
        const pull = star.gravityStrength * (1 - dist / 820);
        p.vx += (dx / dist) * pull * dt * 0.65;
        p.vy += (dy / dist) * pull * dt * 0.65;
      }
      if (dist < star.radius + PHYSICS_V13_CONFIG.starHeatDistExtra) {
        p.inStarHeat = true;
        if (world.tick % 30 === 0 && !p.invincible) {
          applyDamageAndKnockback(
            world,
            p,
            null,
            Math.max(2, Math.round(PHYSICS_V13_CONFIG.starHeatDamagePerSec * 0.5)),
            (-dx / Math.max(1, dist)) * 60,
            (-dy / Math.max(1, dist)) * 60,
            events,
            { ragdoll: 'none' }
          );
        }
      }
      if (dist < star.radius + PLAYER_RADIUS) {
        const pushDir = normalize(p.x - star.x, p.y - star.y);
        p.x = star.x + pushDir.x * (star.radius + PLAYER_RADIUS + 4);
        p.y = star.y + pushDir.y * (star.radius + PLAYER_RADIUS + 4);
        p.vx = pushDir.x * 460;
        p.vy = pushDir.y * 460;
        applyDamageAndKnockback(world, p, null, 14, pushDir.x * 200, pushDir.y * 200, events, {
          ragdoll: 'full',
          detach: true,
        });
      }
    }
  }

  // Binary star gentle gravity on knockable rocks + heat weakening ice
  for (const ast of world.asteroids) {
    for (const star of stars) {
      const dx = star.x - ast.x;
      const dy = star.y - ast.y;
      const dist = Math.hypot(dx, dy);
      if (star.gravityStrength && !ast.frozen && ast.kind !== 'unbreakable' && dist > star.radius && dist < 860) {
        const matG = MATERIALS[ast.material ?? 'rock'].gravityResponse;
        const pull = star.gravityStrength * (1 - dist / 860) * 0.45 * matG;
        ast.vx += (dx / dist) * pull * dt;
        ast.vy += (dy / dist) * pull * dt;
      }
      if (ast.material === 'ice' && ast.breakable && dist < star.radius + 170 && world.tick % 40 === 0) {
        damageAsteroid(world, ast, 4, events);
      }
    }
  }
}

export function spawnSupplyItem(
  world: WorldState,
  forcedType?: SupplyItemType,
  x?: number,
  y?: number,
  instant = false
) {
  if (!world.items) world.items = [];
  if (world.items.length >= SUPPLY_CONFIG.maxActiveItems && !forcedType) return;

  const meta = forcedType
    ? SUPPLY_ITEMS[forcedType]
    : SUPPLY_ITEM_LIST[Math.floor(Math.random() * SUPPLY_ITEM_LIST.length)];

  let sx = x ?? 0;
  let sy = y ?? 0;
  if (x === undefined || y === undefined) {
    for (let attempt = 0; attempt < 16; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 180 + Math.random() * Math.min(720, world.boundsRadius * 0.58);
      const tx = Math.cos(ang) * rad;
      const ty = Math.sin(ang) * rad;
      const overlaps = world.asteroids.some(
        (a) => !a.isHollow && Math.hypot(tx - a.x, ty - a.y) < a.radius + 54
      );
      if (!overlaps) {
        sx = tx;
        sy = ty;
        break;
      }
    }
  }

  world.items.push({
    id: nextId(world, 'itm'),
    type: meta.type,
    x: sx,
    y: sy,
    vx: (Math.random() - 0.5) * 18,
    vy: (Math.random() - 0.5) * 18,
    radius: SUPPLY_CONFIG.radius,
    angle: 0,
    ttl: SUPPLY_CONFIG.ttl,
    warningTimer: instant ? 0 : SUPPLY_CONFIG.warningDuration,
    portalCooldown: 0,
  });
}

function updateSupplyItems(world: WorldState, dt: number, events: SimEvent[]) {
  if (!world.items) world.items = [];

  if (world.config.itemsEnabled) {
    const interval = world.config.mode === 'cosmic_chaos' ? SUPPLY_CONFIG.chaosSpawnInterval : SUPPLY_CONFIG.spawnInterval;
    world.itemSpawnTimer = (world.itemSpawnTimer ?? interval) - dt;
    if (world.itemSpawnTimer <= 0) {
      world.itemSpawnTimer = interval;
      if (world.items.length < SUPPLY_CONFIG.maxActiveItems) {
        spawnSupplyItem(world);
        const last = world.items[world.items.length - 1];
        if (last) {
          events.push({ type: 'item_spawn', x: last.x, y: last.y, itemType: last.type, color: SUPPLY_ITEMS[last.type].color });
        }
      }
    }
  }

  for (let i = world.items.length - 1; i >= 0; i--) {
    const item = world.items[i];
    if (item.warningTimer > 0) {
      item.warningTimer -= dt;
      continue;
    }
    item.ttl -= dt;
    item.portalCooldown = Math.max(0, item.portalCooldown - dt);
    if (item.ttl <= 0) {
      world.items.splice(i, 1);
      continue;
    }

    // Physical motion affected by fields (black hole, white hole, gravity wells) & portals
    for (const f of world.fields) {
      const dx = f.x - item.x;
      const dy = f.y - item.y;
      const d = Math.hypot(dx, dy);
      if (d > 8 && d < f.radius) {
        if (f.kind === 'singularity' || f.kind === 'disaster_black_hole' || f.kind === 'event_horizon') {
          item.vx += (dx / d) * f.strength * 0.9 * dt;
          item.vy += (dy / d) * f.strength * 0.9 * dt;
        } else if (f.kind === 'repulsion_field') {
          item.vx -= (dx / d) * f.strength * 1.1 * dt;
          item.vy -= (dy / d) * f.strength * 1.1 * dt;
        }
      }
    }

    // Subtle projectile push
    for (const pr of world.projectiles) {
      if (Math.hypot(pr.x - item.x, pr.y - item.y) < pr.radius + item.radius + 6) {
        item.vx += pr.vx * 0.25;
        item.vy += pr.vy * 0.25;
      }
    }

    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.vx *= Math.pow(0.86, dt);
    item.vy *= Math.pow(0.86, dt);
    item.angle += 1.1 * dt;

    // Bounce off asteroid polygons
    const col = resolveCircleVsAsteroids(item.x, item.y, item.radius, world.asteroids);
    if (col.hit) {
      item.x = col.x;
      item.y = col.y;
      const vn = item.vx * col.nx + item.vy * col.ny;
      if (vn < 0) {
        item.vx -= 1.6 * vn * col.nx;
        item.vy -= 1.6 * vn * col.ny;
      }
    }

    // Wormhole teleport
    if (item.portalCooldown <= 0) {
      for (const pt of world.portals) {
        if (Math.hypot(item.x - pt.ax, item.y - pt.ay) < pt.radius + item.radius) {
          item.x = pt.bx + pt.bnx * (pt.radius + 22);
          item.y = pt.by + pt.bny * (pt.radius + 22);
          item.portalCooldown = 0.6;
          events.push({ type: 'portal', x: pt.bx, y: pt.by, color: '#F472B6' });
          break;
        }
      }
    }

    // Player pickup
    let picked = false;
    for (const p of world.players) {
      if (p.respawnTimer > 0 || p.eliminated) continue;
      if (Math.hypot(p.x - item.x, p.y - item.y) < item.radius + PLAYER_RADIUS + 8) {
        applySupplyItemToPlayer(p, item.type);
        events.push({
          type: 'item_pickup',
          x: item.x,
          y: item.y,
          playerId: p.id,
          itemType: item.type,
          color: SUPPLY_ITEMS[item.type].color,
          text: `${SUPPLY_ITEMS[item.type].japaneseName}`,
        });
        picked = true;
        break;
      }
    }
    if (picked) {
      world.items.splice(i, 1);
    }
  }
}

function applySupplyItemToPlayer(p: PlayerState, type: SupplyItemType) {
  if (!p.buffs) p.buffs = {};
  const meta = SUPPLY_ITEMS[type];
  if (type === 'medkit') {
    p.hp = Math.min(p.maxHp, p.hp + 25);
  } else if (type === 'coolant') {
    p.skillCooldown *= 0.5;
    p.dashCooldown *= 0.5;
    p.emergencyThrusterCooldown = (p.emergencyThrusterCooldown ?? 0) * 0.5;
  } else if (type === 'space_shield') {
    p.shieldActive = true;
    p.buffs.space_shield = meta.duration; // refresh, no infinite stack
  } else if (type === 'mass_capsule') {
    delete p.buffs.light_capsule;
    p.buffs.mass_capsule = meta.duration;
  } else if (type === 'light_capsule') {
    delete p.buffs.mass_capsule;
    p.buffs.light_capsule = meta.duration;
  } else {
    p.buffs[type] = meta.duration; // overwrite/refresh duration (no infinite stacking)
  }
}

function finishQuickMatch(world: WorldState, events: SimEvent[]) {
  world.phase = 'ENDED';
  const sorted = [...world.players].sort((a, b) => {
    if (b.kos !== a.kos) return b.kos - a.kos;
    if (a.deaths !== b.deaths) return a.deaths - b.deaths;
    return b.damageDealt - a.damageDealt;
  });
  world.winnerId = sorted[0]?.id ?? null;
  events.push({
    type: 'victory',
    x: 0,
    y: 0,
    playerId: world.winnerId ?? undefined,
  });
}

export function triggerDisasterNow(world: WorldState, kind: DisasterKind, events: SimEvent[]) {
  const d = world.disaster;
  d.warning = null;
  d.active = kind;
  d.bannerText = DISASTER_LABELS[kind];
  events.push({ type: 'disaster_start', x: 0, y: 0, disaster: kind, text: DISASTER_LABELS[kind] });

  if (kind === 'meteor_shower') {
    d.activeTimer = 10;
    spawnDisasterMeteor(world, events);
  } else if (kind === 'solar_storm' || kind === 'solar_wind') {
    const ang = Math.random() * Math.PI * 2;
    d.windDirX = Math.cos(ang);
    d.windDirY = Math.sin(ang);
    d.activeTimer = kind === 'solar_wind' ? 8 : 9;
  } else if (kind === 'black_hole') {
    const ang = Math.random() * Math.PI * 2;
    const r = 180 + Math.random() * 240;
    world.fields.push({
      id: nextId(world, 'dbh'),
      kind: 'disaster_black_hole',
      ownerId: null,
      x: Math.cos(ang) * r,
      y: Math.sin(ang) * r,
      radius: 360,
      strength: 520,
      damage: 5,
      ttl: 8,
      maxTtl: 8,
      color: '#A855F7',
    });
    d.activeTimer = 8;
  } else if (kind === 'planet_collision' || kind === 'chain_collision') {
    const movers = world.asteroids.filter((a) => a.kind !== 'meteor' && a.kind !== 'unbreakable' && !a.frozen);
    if (movers.length >= 2) {
      const pushCount = kind === 'chain_collision' ? Math.min(4, movers.length) : 2;
      for (let i = 0; i < pushCount; i++) {
        const a = movers[i];
        const b = movers[(i + 1) % movers.length];
        const dir = normalize(b.x - a.x, b.y - a.y);
        a.vx += dir.x * (kind === 'chain_collision' ? 280 : 160);
        a.vy += dir.y * (kind === 'chain_collision' ? 280 : 160);
      }
    }
    d.activeTimer = 6;
  } else if (kind === 'zero_gravity') {
    world.zeroGravityOverride = true;
    d.activeTimer = 6.5;
  } else if (kind === 'new_planet') {
    const ang = Math.random() * Math.PI * 2;
    const dist = 560 + Math.random() * 340;
    const verts = createIrregularPolygon(6, 78, 0.16, Math.floor(Math.random() * 9999));
    world.asteroids.push(
      makeAsteroid(nextId(world, 'np'), 'rotating', Math.cos(ang) * dist, Math.sin(ang) * dist, verts, {
        vx: -Math.cos(ang) * 18,
        vy: -Math.sin(ang) * 18,
        omega: 0.25,
        rimColor: '#38BDF8',
        ttl: 28,
      })
    );
    d.activeTimer = 4;
  } else if (kind === 'moon_fall') {
    const ang = Math.random() * Math.PI * 2;
    const sx = Math.cos(ang) * (world.boundsRadius * 0.85);
    const sy = Math.sin(ang) * (world.boundsRadius * 0.85);
    const dir = normalize(-sx, -sy);
    world.asteroids.push(
      makeAsteroid(nextId(world, 'moon'), 'moon', sx, sy, createRegularPolygon(9, 132, 0.2), {
        vx: dir.x * 230,
        vy: dir.y * 230,
        omega: 0.35,
        hp: 420,
        maxHp: 420,
        material: 'dense',
        innerMaterial: 'iron',
        coreMaterial: 'uranium',
        ttl: 16,
      })
    );
    d.activeTimer = 9;
  } else if (kind === 'gravity_shift') {
    world.fields.push({
      id: nextId(world, 'gs'),
      kind: 'gravity_shift',
      ownerId: null,
      x: (Math.random() - 0.5) * 400,
      y: (Math.random() - 0.5) * 400,
      radius: 460,
      strength: 380,
      damage: 0,
      ttl: 8,
      maxTtl: 8,
      color: '#22D3EE',
    });
    d.activeTimer = 8;
  } else if (kind === 'crystal_rain') {
    for (let i = 0; i < 4; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sx = Math.cos(ang) * (world.boundsRadius * 0.85);
      const sy = Math.sin(ang) * (world.boundsRadius * 0.85);
      const dir = normalize(-sx + (Math.random() - 0.5) * 400, -sy + (Math.random() - 0.5) * 400);
      world.asteroids.push(
        makeAsteroid(nextId(world, 'cry'), 'crystal', sx, sy, createRegularPolygon(5, 36, ang), {
          vx: dir.x * 290,
          vy: dir.y * 290,
          omega: 1.8,
          ttl: 14,
          knockable: true,
        })
      );
    }
    d.activeTimer = 7;
  } else if (kind === 'space_freeze') {
    world.fields.push({
      id: nextId(world, 'frz'),
      kind: 'space_freeze',
      ownerId: null,
      x: 0,
      y: 0,
      radius: world.boundsRadius,
      strength: 1,
      damage: 0,
      ttl: 8,
      maxTtl: 8,
      color: '#7DD3FC',
    });
    d.activeTimer = 8;
  } else if (kind === 'second_universe') {
    world.universeExpanded = true;
    world.boundsRadius = Math.max(world.boundsRadius, PHYSICS_V13_CONFIG.secondUniverseExpandRadius);
    d.activeTimer = 14;
  }
}

function updateDisasters(world: WorldState, dt: number, events: SimEvent[]) {
  if (
    !world.config.disastersEnabled ||
    world.config.mode === 'training' ||
    world.config.mode === 'tutorial' ||
    world.config.mode === 'orbit_race' ||
    world.config.mode === 'sandbox'
  ) {
    if (world.config.mode !== 'sandbox') {
      world.disaster.active = null;
      world.disaster.warning = null;
      world.disaster.bannerText = '';
      world.zeroGravityOverride = false;
    }
    return;
  }

  const d = world.disaster;
  if (d.active) {
    d.activeTimer -= dt;
    if (d.active === 'meteor_shower') {
      if (Math.random() < dt * 1.4) {
        spawnDisasterMeteor(world, events);
      }
    } else if (d.active === 'solar_storm' || d.active === 'solar_wind') {
      const windForce = d.active === 'solar_wind' ? 420 : 260;
      for (const p of world.players) {
        if (p.respawnTimer > 0 || p.eliminated || p.moveState === 'ATTACHED') continue;
        p.vx += d.windDirX * windForce * dt;
        p.vy += d.windDirY * windForce * dt;
      }
      for (const pr of world.projectiles) {
        pr.vx += d.windDirX * windForce * 0.72 * dt;
        pr.vy += d.windDirY * windForce * 0.72 * dt;
      }
      if (d.active === 'solar_wind') {
        for (const a of world.asteroids) {
          if (a.frozen || a.kind === 'unbreakable') continue;
          if (a.knockable || a.isFragment || a.kind === 'meteor') {
            a.vx += d.windDirX * 140 * dt;
            a.vy += d.windDirY * 140 * dt;
          }
        }
      }
    } else if (d.active === 'zero_gravity') {
      world.zeroGravityOverride = true;
      for (const p of world.players) {
        if (p.attachedAsteroidId) detachPlayer(world, p, events, false);
      }
    }

    if (d.activeTimer <= 0) {
      d.active = null;
      d.bannerText = '';
      world.zeroGravityOverride = false;
      d.nextTimer = world.config.mode === 'cosmic_chaos' ? 8 + Math.random() * 5 : 26 + Math.random() * 14;
    }
    return;
  }

  if (d.warning) {
    d.warningTimer -= dt;
    if (d.warningTimer <= 0) {
      triggerDisasterNow(world, d.warning, events);
    }
    return;
  }

  d.nextTimer -= dt;
  if (d.nextTimer <= 0) {
    const allowed =
      world.config.customMapData?.enabledDisasters && world.config.customMapData.enabledDisasters.length > 0
        ? world.config.customMapData.enabledDisasters
        : DISASTER_KINDS;
    const pick = allowed[Math.floor(Math.random() * allowed.length)];
    d.warning = pick;
    d.warningTimer = 5.0; // clear 5s warning per v1.3 spec
    d.bannerText = `警告: ${DISASTER_LABELS[pick]}`;
    events.push({ type: 'disaster_warn', x: 0, y: 0, disaster: pick, text: d.bannerText });
  }
}

function spawnDisasterMeteor(world: WorldState, events: SimEvent[]) {
  const edgeAng = Math.random() * Math.PI * 2;
  const dist = world.boundsRadius * 0.92;
  const sx = Math.cos(edgeAng) * dist;
  const sy = Math.sin(edgeAng) * dist;
  const targetX = (Math.random() - 0.5) * 700;
  const targetY = (Math.random() - 0.5) * 700;
  const dir = normalize(targetX - sx, targetY - sy);
  const spd = 340 + Math.random() * 140;
  const verts = createIrregularPolygon(5, 36 + Math.random() * 16, 0.22, Math.floor(Math.random() * 10000));
  world.asteroids.push(
    makeAsteroid(nextId(world, 'met'), 'meteor', sx, sy, verts, {
      vx: dir.x * spd,
      vy: dir.y * spd,
      omega: (Math.random() - 0.5) * 2.8,
      hp: 40,
      maxHp: 40,
      ttl: 9,
      knockable: true,
    })
  );
  events.push({ type: 'explosion', x: sx, y: sy, radius: 28, color: '#FB7185' });
}

export function launchAsteroid(
  ast: AsteroidState,
  ownerId: string | null,
  dirX: number,
  dirY: number,
  impulse: number,
  rallyBoost = false,
  world?: WorldState,
  hitX?: number,
  hitY?: number,
  weaponId?: WeaponId
) {
  if (ast.frozen || ast.kind === 'unbreakable') return;
  if (!ast.knockable && ast.kind !== 'meteor' && !ast.isFragment && ast.kind !== 'destructible' && ast.kind !== 'fragile' && ast.kind !== 'uranium' && ast.kind !== 'crystal') {
    return;
  }
  const massScale = ast.kind === 'heavy' ? 0.22 : ast.radius > 75 ? 0.65 : ast.radius > 52 ? 0.85 : 1.15;
  const px = hitX ?? ast.x;
  const py = hitY ?? ast.y;

  if (rallyBoost) {
    const curSpd = Math.hypot(ast.vx, ast.vy);
    const boosted = Math.min(
      METEOR_IMPACT_CONFIG.maxMeteorSpeed,
      Math.max(impulse * massScale, curSpd * METEOR_IMPACT_CONFIG.rallySpeedMultiplier)
    );
    ast.vx = dirX * boosted;
    ast.vy = dirY * boosted;
    applyImpulseAtPoint(ast, dirX * impulse * 0.45, dirY * impulse * 0.45, px, py);
  } else {
    const effMass = Math.max(0.5, ast.mass ?? 2);
    applyImpulseAtPoint(ast, dirX * impulse * massScale * effMass, dirY * impulse * massScale * effMass, px, py, {
      maxSpeed: ast.maxSpeed ?? METEOR_IMPACT_CONFIG.maxLaunchImpulse,
    });
  }

  // Track chain history & RETURN_TO_SENDER
  const prevOwner = ast.launchedById;
  if (ownerId) {
    if (!ast.originalAttackerId || (ast.launchTimer ?? 0) <= 0) {
      ast.originalAttackerId = ownerId;
      ast.chainCount = 1;
      ast.chainPath = [weaponId ?? 'hit'];
    } else if (prevOwner && prevOwner !== ownerId) {
      ast.chainCount = (ast.chainCount ?? 1) + 1;
      ast.chainPath = [...(ast.chainPath ?? []).slice(-6), weaponId ?? 'deflect'];
    }
    ast.launchedById = ownerId;
    ast.launchTimer = SPECIAL_KO_CONFIG.attackerTtl;
    ast.launchGrace = Math.max(ast.launchGrace ?? 0, 0.45);
    ast.lastWeaponId = weaponId;
    if (world) {
      const owner = world.players.find((pl) => pl.id === ownerId);
      if (owner) {
        ast.attackOriginX = owner.x;
        ast.attackOriginY = owner.y;
      }
    }
  }
  if (world) {
    ast.lastHitAt = world.timeElapsed;
    markTutorialFlag(world, 'sawMeteorLaunch');
  }
}

function respawnArenaMeteor(world: WorldState) {
  const ang = Math.random() * Math.PI * 2;
  const r = 240 + Math.random() * 240;
  const x = Math.cos(ang) * r;
  const y = Math.sin(ang) * r;
  const verts = createIrregularPolygon(7, 32 + Math.random() * 8, 0.17, Math.floor(Math.random() * 99999));
  world.asteroids.push(
    makeAsteroid(nextId(world, 'am'), 'meteor', x, y, verts, {
      angle: Math.random() * Math.PI * 2,
      omega: (Math.random() - 0.5) * 0.8,
      color: '#5C221E',
      rimColor: '#FB923C',
      knockable: true,
      isArenaMeteor: true,
    })
  );
}

function triggerUraniumBlast(
  world: WorldState,
  ast: AsteroidState,
  events: SimEvent[]
) {
  const depth = ast.uraniumChainDepth ?? 0;
  if (depth > URANIUM_CONFIG.maxChainDepth) return;
  events.push({
    type: 'uranium_blast',
    x: ast.x,
    y: ast.y,
    radius: URANIUM_CONFIG.blastRadius,
    color: '#4ADE80',
  });
  world.fields.push({
    id: nextId(world, 'ub'),
    kind: 'uranium_blast',
    ownerId: ast.launchedById ?? null,
    x: ast.x,
    y: ast.y,
    radius: URANIUM_CONFIG.blastRadius,
    strength: URANIUM_CONFIG.blastForce,
    damage: URANIUM_CONFIG.blastDamage,
    ttl: 0.42,
    maxTtl: 0.42,
    color: '#4ADE80',
  });

  for (const p of world.players) {
    if (p.respawnTimer > 0 || p.eliminated) continue;
    const dx = p.x - ast.x;
    const dy = p.y - ast.y;
    const dist = Math.hypot(dx, dy);
    if (dist < URANIUM_CONFIG.blastRadius) {
      const dir = dist > 1 ? { x: dx / dist, y: dy / dist } : { x: 0, y: -1 };
      const scale = 1 - (dist / URANIUM_CONFIG.blastRadius) * 0.45;
      applyDamageAndKnockback(
        world,
        p,
        ast.launchedById ?? null,
        URANIUM_CONFIG.blastDamage * scale,
        dir.x * URANIUM_CONFIG.blastForce * scale,
        dir.y * URANIUM_CONFIG.blastForce * scale,
        events,
        {
          ragdoll: 'full',
          detach: true,
          sourceAsteroid: ast,
          isChainExplosion: true,
          originX: ast.attackOriginX ?? ast.x,
          originY: ast.attackOriginY ?? ast.y,
        }
      );
    }
  }

  for (const other of [...world.asteroids]) {
    if (other.id === ast.id) continue;
    const dx = other.x - ast.x;
    const dy = other.y - ast.y;
    const dist = Math.hypot(dx, dy);
    if (dist < URANIUM_CONFIG.blastRadius + other.radius) {
      const dir = dist > 1 ? { x: dx / dist, y: dy / dist } : { x: 1, y: 0 };
      const scale = Math.max(0.3, 1 - dist / (URANIUM_CONFIG.blastRadius + other.radius));
      if (!other.frozen) {
        applyImpulseAtPoint(
          other,
          dir.x * URANIUM_CONFIG.blastForce * scale * 1.4,
          dir.y * URANIUM_CONFIG.blastForce * scale * 1.4,
          other.x - dir.x * other.radius * 0.6,
          other.y - dir.y * other.radius * 0.6
        );
      }
      if (other.material === 'uranium' && !other.uraniumFuse && depth < URANIUM_CONFIG.maxChainDepth) {
        other.uraniumFuse = URANIUM_CONFIG.warnDuration;
        other.uraniumChainDepth = depth + 1;
        other.launchedById = ast.launchedById ?? null;
        other.launchTimer = SPECIAL_KO_CONFIG.attackerTtl;
        other.chainCount = (ast.chainCount ?? 1) + 1;
        events.push({ type: 'uranium_warn', x: other.x, y: other.y, color: '#4ADE80' });
      } else if (other.breakable) {
        other.chainCount = Math.max(other.chainCount ?? 0, (ast.chainCount ?? 1) + 1);
        damageAsteroid(world, other, 38 * scale, events, undefined, dir);
      }
    }
  }
}

function updateAsteroids(world: WorldState, dt: number, events: SimEvent[]) {
  let arenaMeteorCount = 0;
  const magnetRocks = world.asteroids.filter((a) => a.kind === 'magnet');
  const spaceFrozen = world.fields.some((f) => f.kind === 'space_freeze');

  // Step positions, magnet pull, material fields, uranium fuse, boundary bounce, TTL
  for (let i = world.asteroids.length - 1; i >= 0; i--) {
    const ast = world.asteroids[i];
    if (ast.isArenaMeteor) arenaMeteorCount++;

    if (ast.launchTimer && ast.launchTimer > 0) {
      ast.launchTimer = Math.max(0, ast.launchTimer - dt);
      if (ast.launchTimer <= 0) {
        ast.launchedById = null;
        ast.originalAttackerId = null;
        ast.chainCount = 0;
      }
    }
    if (ast.launchGrace && ast.launchGrace > 0) {
      ast.launchGrace = Math.max(0, ast.launchGrace - dt);
    }

    // Uranium fuse countdown
    if (ast.uraniumFuse !== undefined && ast.uraniumFuse > 0) {
      ast.uraniumFuse -= dt;
      if (ast.uraniumFuse <= 0) {
        ast.uraniumFuse = undefined;
        triggerUraniumBlast(world, ast, events);
        if (ast.breakable) {
          ast.hp = 0;
          damageAsteroid(world, ast, 1, events);
          continue;
        }
      }
    }

    // Sandbox optional orbital motion around another asteroid
    if (ast.orbitCenterId && ast.orbitDist && ast.orbitAngVel) {
      const center = world.asteroids.find((a) => a.id === ast.orbitCenterId);
      if (center) {
        ast.orbitCurAngle = (ast.orbitCurAngle ?? 0) + ast.orbitAngVel * dt;
        const nx = center.x + Math.cos(ast.orbitCurAngle) * ast.orbitDist;
        const ny = center.y + Math.sin(ast.orbitCurAngle) * ast.orbitDist;
        ast.vx = (nx - ast.x) / Math.max(0.001, dt);
        ast.vy = (ny - ast.y) / Math.max(0.001, dt);
        ast.x = nx;
        ast.y = ny;
        ast.angle += ast.omega * dt;
        continue;
      }
    }

    // Saturn Ring tangential current for stream meteors
    if (ast.isStreamMeteor && !ast.frozen) {
      const dist = Math.hypot(ast.x, ast.y);
      if (dist > 260) {
        const tx = -ast.y / dist;
        const ty = ast.x / dist;
        ast.vx += tx * 125 * dt;
        ast.vy += ty * 125 * dt;
        const radialErr = 760 - dist;
        ast.vx += (ast.x / dist) * radialErr * 0.45 * dt;
        ast.vy += (ast.y / dist) * radialErr * 0.45 * dt;
      }
    }

    // Local material fields: ANTIGRAVITY (push outward) & DARK MATTER (pull inward)
    if (ast.fieldRadius && (ast.material === 'antigravity' || ast.material === 'dark_matter')) {
      const isAnti = ast.material === 'antigravity';
      const fieldR = ast.fieldRadius;
      const str = isAnti ? 340 : 320;
      for (const p of world.players) {
        if (p.respawnTimer > 0 || p.eliminated) continue;
        // Does NOT alter precision adhesion normal when attached
        if (isAnti && p.attachedAsteroidId === ast.id) continue;
        const dx = p.x - ast.x;
        const dy = p.y - ast.y;
        const d = Math.hypot(dx, dy);
        if (d > ast.radius * 0.85 && d < fieldR) {
          const factor = 1 - d / fieldR;
          const sign = isAnti ? 1 : -1;
          p.vx += (dx / d) * str * factor * sign * dt * 1.65;
          p.vy += (dy / d) * str * factor * sign * dt * 1.65;
        }
      }
      for (const other of world.asteroids) {
        if (other.id === ast.id || other.frozen || other.kind === 'unbreakable') continue;
        const dx = other.x - ast.x;
        const dy = other.y - ast.y;
        const d = Math.hypot(dx, dy);
        if (d > ast.radius + other.radius && d < fieldR) {
          const factor = 1 - d / fieldR;
          const sign = isAnti ? 1 : -1;
          const resp = MATERIALS[other.material ?? 'rock'].gravityResponse;
          other.vx += (dx / d) * str * factor * sign * Math.max(0.25, Math.abs(resp)) * dt;
          other.vy += (dy / d) * str * factor * sign * Math.max(0.25, Math.abs(resp)) * dt;
        }
      }
    }

    // Magnet asteroid attracts iron / metal / knockable meteors & fragments
    if (
      magnetRocks.length > 0 &&
      !ast.frozen &&
      (ast.knockable || ast.kind === 'meteor' || ast.isFragment || ast.material === 'metal' || ast.material === 'iron')
    ) {
      const magMult = MATERIALS[ast.material ?? 'rock'].magnetResponse;
      for (const mag of magnetRocks) {
        if (mag.id === ast.id) continue;
        const mRad = mag.magnetRadius ?? SPECIAL_ASTEROID_CONFIG.magnetDefaultRadius;
        const dx = mag.x - ast.x;
        const dy = mag.y - ast.y;
        const d = Math.hypot(dx, dy);
        if (d > mag.radius + ast.radius && d < mRad) {
          const factor = 1 - d / mRad;
          const resp = magMult !== 0 ? magMult : 0.7;
          ast.vx += (dx / d) * SPECIAL_ASTEROID_CONFIG.magnetPullStrength * factor * resp * dt;
          ast.vy += (dy / d) * SPECIAL_ASTEROID_CONFIG.magnetPullStrength * factor * resp * dt;
        }
      }
    }

    if (ast.frozen) {
      // Sandbox frozen object stays perfectly still
      ast.vx = 0;
      ast.vy = 0;
    } else if (ast.kind === 'moving' && ast.moveSpeed > 0) {
      ast.movePhase += ast.moveSpeed * dt;
      const targetX = ast.baseX + Math.sin(ast.movePhase) * ast.moveAmpX;
      const targetY = ast.baseY + Math.cos(ast.movePhase) * ast.moveAmpY;
      ast.vx = (targetX - ast.x) / Math.max(0.001, dt);
      ast.vy = (targetY - ast.y) / Math.max(0.001, dt);
      ast.x = targetX;
      ast.y = targetY;
      ast.angle += ast.omega * dt;
    } else {
      ast.x += ast.vx * dt;
      ast.y += ast.vy * dt;
      const maxSpd = ast.maxSpeed ?? PHYSICS_V13_CONFIG.maxAsteroidSpeed;
      const curSpd = Math.hypot(ast.vx, ast.vy);
      if (curSpd > maxSpd) {
        ast.vx = (ast.vx / curSpd) * maxSpd;
        ast.vy = (ast.vy / curSpd) * maxSpd;
      }
      const dragPow = spaceFrozen ? PHYSICS_V13_CONFIG.spaceFreezeDrag : ast.kind !== 'meteor' ? 0.76 : ast.isArenaMeteor ? 0.92 : 0.985;
      ast.vx *= Math.pow(dragPow, dt);
      ast.vy *= Math.pow(dragPow, dt);
      ast.omega = clamp(ast.omega, -PHYSICS_V13_CONFIG.maxAsteroidOmega, PHYSICS_V13_CONFIG.maxAsteroidOmega);
      ast.angle += ast.omega * dt;
      // Gentle rotational damping for non-preset spinning bodies
      if (ast.kind !== 'rotating' && ast.kind !== 'unbreakable') {
        ast.omega *= Math.pow(spaceFrozen ? 0.6 : PHYSICS_V13_CONFIG.angularDamping, dt * 12);
      }
    }

    // Bounce arena meteors off outer boundary ring
    const distFromOrigin = Math.hypot(ast.x, ast.y);
    if (ast.isArenaMeteor && distFromOrigin > world.boundsRadius - 60) {
      const dir = normalize(-ast.x, -ast.y);
      ast.x = -dir.x * (world.boundsRadius - 65);
      ast.y = -dir.y * (world.boundsRadius - 65);
      const vn = ast.vx * dir.x + ast.vy * dir.y;
      if (vn < 0) {
        ast.vx -= 1.75 * vn * dir.x;
        ast.vy -= 1.75 * vn * dir.y;
      }
    }

    // Wormhole portal teleport for meteors & fragments!
    if ((ast.knockable || ast.kind === 'meteor' || ast.isFragment) && Math.hypot(ast.vx, ast.vy) > 60) {
      for (const pt of world.portals) {
        if (Math.hypot(ast.x - pt.ax, ast.y - pt.ay) < pt.radius + ast.radius * 0.5) {
          const spd = Math.hypot(ast.vx, ast.vy);
          ast.x = pt.bx + pt.bnx * (pt.radius + ast.radius + 14);
          ast.y = pt.by + pt.bny * (pt.radius + ast.radius + 14);
          ast.vx = pt.bnx * spd;
          ast.vy = pt.bny * spd;
          events.push({ type: 'portal', x: pt.bx, y: pt.by, color: '#F472B6' });
          break;
        }
      }
    }

    // TTL expiration (never expire a fragment while a player is attached to it!)
    if (ast.ttl !== undefined) {
      const someoneAttached = world.players.some(
        (pl) => pl.attachedAsteroidId === ast.id || pl.orbitAsteroidId === ast.id
      );
      if (!someoneAttached) {
        ast.ttl -= dt;
        if (ast.ttl <= 0) {
          world.asteroids.splice(i, 1);
          continue;
        }
      }
    }

    // Meteor / launched rock hits players (velocity & mass scaled, capped at 35, duplicate-hit cooldown!)
    const spd = Math.hypot(ast.vx, ast.vy);
    const isHazardousRock =
      (ast.kind === 'meteor' && (!ast.isArenaMeteor || spd > METEOR_IMPACT_CONFIG.minDamageSpeed)) ||
      ((ast.launchTimer ?? 0) > 0 && spd > METEOR_IMPACT_CONFIG.minDamageSpeed);

    if (isHazardousRock) {
      const massFactor = Math.min(1.45, Math.max(0.75, Math.sqrt((ast.mass ?? 2) / 2)));
      for (const p of world.players) {
        if (p.respawnTimer > 0 || p.eliminated) continue;
        // Never hit a player with a meteor they are holding via Gravity Hand or orbiting via Orbit weapon
        if (p.grabbedAsteroidId === ast.id) continue;
        if (p.orbitingMeteorIds && p.orbitingMeteorIds.includes(ast.id)) continue;
        if (p.id === ast.launchedById && (ast.launchGrace ?? 0) > 0) continue;
        if (p.attachedAsteroidId === ast.id) continue;

        // Per-player hit cooldown to prevent multi-frame continuous damage
        const lastHitP = ast.playerHitCooldowns?.[p.id] ?? -999;
        if (world.timeElapsed - lastHitP < METEOR_IMPACT_CONFIG.pairHitCooldown) continue;

        const d = Math.hypot(p.x - ast.x, p.y - ast.y);
        if (d < ast.radius + PLAYER_RADIUS + 2) {
          if (!ast.playerHitCooldowns) ast.playerHitCooldowns = {};
          ast.playerHitCooldowns[p.id] = world.timeElapsed;

          const dir = spd > 10 ? { x: ast.vx / spd, y: ast.vy / spd } : normalize(p.x - ast.x, p.y - ast.y);
          const dmg = Math.min(
            METEOR_IMPACT_CONFIG.maxDamage,
            Math.max(
              METEOR_IMPACT_CONFIG.minDamage,
              Math.round((8 + spd / METEOR_IMPACT_CONFIG.speedDamageDivisor) * massFactor)
            )
          );
          const kb = Math.min(820, Math.max(380, spd * 0.98 * massFactor));
          applyDamageAndKnockback(
            world,
            p,
            ast.launchedById ?? null,
            dmg,
            dir.x * kb,
            dir.y * kb,
            events,
            {
              ragdoll: 'full',
              detach: true,
              isMeteorImpact: true,
              sourceAsteroid: ast,
              weaponId: ast.lastWeaponId,
              originX: ast.attackOriginX,
              originY: ast.attackOriginY,
            }
          );
          events.push({
            type: 'explosion',
            x: (p.x + ast.x) * 0.5,
            y: (p.y + ast.y) * 0.5,
            radius: 56,
            color: ast.launchedById ? '#FACC15' : '#FB7185',
          });
          if (ast.isArenaMeteor) {
            ast.vx = -dir.x * Math.max(160, spd * 0.48);
            ast.vy = -dir.y * Math.max(160, spd * 0.48);
            ast.launchTimer = Math.min(ast.launchTimer ?? 0, 2.0);
          } else if (ast.kind === 'meteor') {
            ast.ttl = 0;
          } else {
            ast.vx *= 0.5;
            ast.vy *= 0.5;
          }
          break;
        }
      }
    }
  }

  // Keep arena meteors present
  const desiredMeteors = world.config.mode === 'meteor_ball' ? 6 : world.config.mode === 'tutorial' ? 2 : 3;
  if (arenaMeteorCount < desiredMeteors && world.tick % 90 === 0 && world.asteroids.length < DESTRUCTION_CONFIG.maxTotalAsteroids) {
    respawnArenaMeteor(world);
  }

  // Enforce physical fragment limit cleanly (preserve attached/orbit-center fragments!)
  const frags = world.asteroids.filter((a) => a.isFragment);
  if (frags.length > DESTRUCTION_CONFIG.maxPhysicalFragments) {
    const excess = frags.length - DESTRUCTION_CONFIG.maxPhysicalFragments;
    let removed = 0;
    for (let i = 0; i < world.asteroids.length && removed < excess; ) {
      const a = world.asteroids[i];
      const inUse = world.players.some((pl) => pl.attachedAsteroidId === a.id || pl.orbitAsteroidId === a.id);
      if (a.isFragment && !inUse) {
        world.asteroids.splice(i, 1);
        removed++;
      } else {
        i++;
      }
    }
  }

  // Exact spatial-bucketed Asteroid ↔ Asteroid (Meteor ↔ Planet!) polygon collisions!
  const cellSize = 380;
  const grid = new Map<string, number[]>();
  for (let i = 0; i < world.asteroids.length; i++) {
    const a = world.asteroids[i];
    const minCx = Math.floor((a.x - a.radius) / cellSize);
    const maxCx = Math.floor((a.x + a.radius) / cellSize);
    const minCy = Math.floor((a.y - a.radius) / cellSize);
    const maxCy = Math.floor((a.y + a.radius) / cellSize);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const key = `${cx},${cy}`;
        const list = grid.get(key);
        if (list) list.push(i);
        else grid.set(key, [i]);
      }
    }
  }

  const testedPairs = new Set<string>();
  const toDamage: Array<{ ast: AsteroidState; dmg: number; dir?: Vec2 }> = [];

  for (const indices of grid.values()) {
    if (indices.length < 2) continue;
    for (let m = 0; m < indices.length; m++) {
      const i = indices[m];
      const a = world.asteroids[i];
      for (let n = m + 1; n < indices.length; n++) {
        const j = indices[n];
        const pairKey = i < j ? `${i}:${j}` : `${j}:${i}`;
        if (testedPairs.has(pairKey)) continue;
        testedPairs.add(pairKey);

        const b = world.asteroids[j];
        if (!a || !b) continue;
        const aStatic = a.kind === 'static' || a.kind === 'unbreakable' || a.kind === 'moving' || a.kind === 'heavy';
        const bStatic = b.kind === 'static' || b.kind === 'unbreakable' || b.kind === 'moving' || b.kind === 'heavy';
        if (aStatic && bStatic) continue;

        const col = resolveAsteroidVsAsteroid(a, b);
        if (!col || !col.hit) continue;

        const { nx, ny, depth, contactX, contactY } = col;
        const massA = aStatic ? 99999 : a.mass ?? 2;
        const massB = bStatic ? 99999 : b.mass ?? 2;
        const invA = aStatic ? 0 : 1 / massA;
        const invB = bStatic ? 0 : 1 / massB;
        const invSum = invA + invB || 1;

        // Separate exact overlap along polygon normal (prevent tunneling & explosion!)
        const sep = depth + 0.8;
        if (!aStatic) {
          a.x -= nx * sep * (invA / invSum);
          a.y -= ny * sep * (invA / invSum);
        }
        if (!bStatic) {
          b.x += nx * sep * (invB / invSum);
          b.y += ny * sep * (invB / invSum);
        }

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          const isBounce = a.kind === 'bounce' || b.kind === 'bounce' || a.material === 'rubber' || b.material === 'rubber';
          const matRestA = a.restitution ?? MATERIALS[a.material ?? 'rock'].restitution;
          const matRestB = b.restitution ?? MATERIALS[b.material ?? 'rock'].restitution;
          const restitution = isBounce
            ? METEOR_IMPACT_CONFIG.restitutionBounceAsteroid
            : aStatic || bStatic
              ? Math.max(matRestA, matRestB)
              : (matRestA + matRestB) * 0.5;
          const jImp = (-(1 + restitution) * vn) / invSum;

          // Real torque impulse at contact point!
          if (!aStatic) {
            applyImpulseAtPoint(a, -nx * jImp, -ny * jImp, contactX, contactY, {
              maxSpeed: METEOR_IMPACT_CONFIG.maxBounceSpeed,
            });
          }
          if (!bStatic) {
            applyImpulseAtPoint(b, nx * jImp, ny * jImp, contactX, contactY, {
              maxSpeed: METEOR_IMPACT_CONFIG.maxBounceSpeed,
            });
          }

          // Propagate attacker credit & chain count with 8s TTL in chain collisions
          if (a.launchedById && !b.launchedById) {
            b.launchedById = a.launchedById;
            b.originalAttackerId = a.originalAttackerId ?? a.launchedById;
            b.chainCount = (a.chainCount ?? 1) + 1;
            b.chainPath = [...(a.chainPath ?? []).slice(-6), 'impact'];
            b.attackOriginX = a.attackOriginX;
            b.attackOriginY = a.attackOriginY;
            b.launchTimer = Math.min(SPECIAL_KO_CONFIG.attackerTtl, a.launchTimer ?? 4);
          } else if (b.launchedById && !a.launchedById) {
            a.launchedById = b.launchedById;
            a.originalAttackerId = b.originalAttackerId ?? b.launchedById;
            a.chainCount = (b.chainCount ?? 1) + 1;
            a.chainPath = [...(b.chainPath ?? []).slice(-6), 'impact'];
            a.attackOriginX = b.attackOriginX;
            a.attackOriginY = b.attackOriginY;
            a.launchTimer = Math.min(SPECIAL_KO_CONFIG.attackerTtl, b.launchTimer ?? 4);
          }

          const relSpeed = Math.abs(vn);
          if (relSpeed >= DESTRUCTION_CONFIG.collisionDamageMinSpeed) {
            events.push({
              type: 'meteor_clash',
              x: contactX,
              y: contactY,
              radius: Math.min(48, 16 + relSpeed * 0.04),
              color: isBounce ? '#34D399' : '#FDE047',
            });
            const baseDmg = (relSpeed - DESTRUCTION_CONFIG.collisionDamageMinSpeed) * DESTRUCTION_CONFIG.collisionDamageScale;
            if (a.breakable) {
              toDamage.push({
                ast: a,
                dmg: Math.min(DEVICE_LIMITS.maxAsteroidCollisionDamage, baseDmg * Math.min(2, massB / Math.max(1, massA))),
                dir: { x: -nx, y: -ny },
              });
            }
            if (b.breakable) {
              toDamage.push({
                ast: b,
                dmg: Math.min(DEVICE_LIMITS.maxAsteroidCollisionDamage, baseDmg * Math.min(2, massA / Math.max(1, massB))),
                dir: { x: nx, y: ny },
              });
            }
          }
        }
      }
    }
  }

  for (const hit of toDamage) {
    if (hit.dmg > 2) {
      damageAsteroid(world, hit.ast, hit.dmg, events, undefined, hit.dir);
    }
  }
}

export function damageAsteroid(
  world: WorldState,
  ast: AsteroidState,
  amount: number,
  events: SimEvent[],
  attacker?: PlayerState | null,
  biasDir?: Vec2,
  extraShards = 0
) {
  if (!ast.breakable || ast.kind === 'unbreakable') return;
  if (!world.asteroids.includes(ast)) return;

  const mult = attacker?.weaponId === 'splitter' ? DESTRUCTION_CONFIG.splitterDamageMultiplier : 1;
  // v1.4 SHIELD GENERATOR intercepts asteroid damage first
  const afterShield = absorbDamageWithAsteroidShields(world, ast, amount * mult, events);
  if (afterShield <= 0) return;
  ast.hp -= afterShield;
  if (attacker) {
    ast.launchedById = attacker.id;
    ast.launchTimer = METEOR_IMPACT_CONFIG.attackerTtl;
  }

  if (ast.hp <= 0) {
    // Capture players who were attached OR orbiting this asteroid before removing it!
    const attachedPlayers = world.players.filter((p) => p.attachedAsteroidId === ast.id);
    const orbitingPlayers = world.players.filter((p) => p.orbitAsteroidId === ast.id);
    const footPositions = new Map<string, Vec2>();
    for (const p of attachedPlayers) {
      footPositions.set(p.id, {
        x: p.x - p.normalX * PLAYER_FOOT_OFFSET,
        y: p.y - p.normalY * PLAYER_FOOT_OFFSET,
      });
    }

    // Safely release orbiting players preserving full tangential speed!
    for (const p of orbitingPlayers) {
      exitOrbit(world, p, events, true);
    }

    const idx = world.asteroids.indexOf(ast);
    if (idx >= 0) {
      world.asteroids.splice(idx, 1);

      const curFragCount = world.asteroids.filter((a) => a.isFragment).length;
      let frags: AsteroidState[] = [];
      if (curFragCount < DESTRUCTION_CONFIG.maxPhysicalFragments) {
        frags = splitAsteroidIntoFragments(ast, () => nextId(world, 'frag'), {
          extraCount: extraShards,
          maxSplitDepth: DESTRUCTION_CONFIG.maxSplitDepth,
          minAttachableRadius: DESTRUCTION_CONFIG.minAttachableRadius,
          minVisualOnlyRadius: DESTRUCTION_CONFIG.minVisualOnlyRadius,
          smallFragTtl: DESTRUCTION_CONFIG.smallFragmentTtl,
          smallFragThreshold: DESTRUCTION_CONFIG.smallFragmentRadiusThreshold,
          biasDir,
        });
        world.asteroids.push(...frags);
      }

      // v1.4 Inherit mounted devices to surviving fragments (no duplication!)
      inheritDevicesOnAsteroidSplit(world, ast, frags, events);

      // Safely transition players who were standing on the destroyed asteroid
      for (const p of attachedPlayers) {
        const foot = footPositions.get(p.id)!;
        let reassigned = false;
        for (const frag of frags) {
          if (frag.attachable === false) continue;
          const verts = getWorldVertices(frag);
          if (pointInPolygon(foot.x, foot.y, verts)) {
            const closest = findClosestPolygonEdge(p.x, p.y, [frag], 120);
            if (closest) {
              attachPlayerToEdge(p, frag, closest.edge.index, closest.distAlong, events, false);
              reassigned = true;
              break;
            }
          }
        }
        if (!reassigned) {
          const sv = getAsteroidSurfaceVelocity(ast, p.x, p.y);
          p.attachedAsteroidId = null;
          p.grounded = false;
          p.moveState = 'FREE_SPACE';
          p.vx += sv.x;
          p.vy += sv.y;
          p.detachCooldown = 0.14;
          events.push({ type: 'detach', x: p.x, y: p.y, playerId: p.id, color: p.color });
        }
      }

      markTutorialFlag(world, 'sawAsteroidBreak');
      if (ast.material === 'uranium' && (ast.uraniumFuse ?? 0) <= 0 && (ast.uraniumChainDepth ?? 0) <= URANIUM_CONFIG.maxChainDepth) {
        triggerUraniumBlast(world, ast, events);
      }
      events.push({
        type: 'asteroid_break',
        x: ast.x,
        y: ast.y,
        radius: ast.radius,
        color: ast.rimColor,
        attackerId: attacker?.id ?? ast.launchedById ?? null,
      });
    }
  }
}

function updateHazardFields(world: WorldState, dt: number, events: SimEvent[]) {
  for (let i = world.fields.length - 1; i >= 0; i--) {
    const f = world.fields[i];
    f.ttl -= dt;
    if (f.ttl <= 0) {
      world.fields.splice(i, 1);
      continue;
    }

    if (f.kind === 'singularity' || f.kind === 'disaster_black_hole') {
      for (const p of world.players) {
        if (p.respawnTimer > 0 || p.eliminated) continue;
        const dx = f.x - p.x;
        const dy = f.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 8 && dist < f.radius) {
          const factor = 1 - dist / f.radius;
          const pullMult = p.weaponId === 'blackhole' && p.id === f.ownerId ? 1.25 : 1;
          const force = f.strength * (0.4 + factor * 1.1) * pullMult;
          if (p.attachedAsteroidId && force > 360) detachPlayer(world, p, events, false);
          if (p.orbitAsteroidId && force > 420) exitOrbit(world, p, events, false);
          p.vx += (dx / dist) * force * dt * 2.1;
          p.vy += (dy / dist) * force * dt * 2.1;
          if (dist < 42 && world.tick % 20 === 0 && p.id !== f.ownerId) {
            applyDamageAndKnockback(world, p, f.ownerId, f.damage, (dx / dist) * 60, (dy / dist) * 60, events, {
              ragdoll: 'stumble',
            });
          }
        }
      }
      for (const pr of world.projectiles) {
        const dx = f.x - pr.x;
        const dy = f.y - pr.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 8 && dist < f.radius) {
          pr.vx += (dx / dist) * f.strength * 2.5 * dt;
          pr.vy += (dy / dist) * f.strength * 2.5 * dt;
        }
      }
      for (const ast of world.asteroids) {
        if (!ast.knockable && ast.kind !== 'meteor' && !ast.isFragment && ast.kind !== 'destructible') continue;
        const dx = f.x - ast.x;
        const dy = f.y - ast.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 18 && dist < f.radius * 1.18) {
          const factor = 1 - Math.min(1, dist / (f.radius * 1.18));
          const massScale = ast.radius > 75 ? 0.35 : ast.radius > 52 ? 0.65 : 1.1;
          const pull = f.strength * (0.65 + factor * 1.45) * massScale;
          ast.vx += (dx / dist) * pull * dt * 1.8;
          ast.vy += (dy / dist) * pull * dt * 1.8;
          if (f.ownerId && Math.hypot(ast.vx, ast.vy) > 160) {
            ast.launchedById = f.ownerId;
            ast.launchTimer = Math.max(ast.launchTimer ?? 0, METEOR_IMPACT_CONFIG.attackerTtl * 0.5);
          }
        }
      }
    } else if (f.kind === 'repulsion_field') {
      // WHITE HOLE skill: push players, meteors, fragments, and projectiles outward!
      for (const p of world.players) {
        if (p.respawnTimer > 0 || p.eliminated) continue;
        const dx = p.x - f.x;
        const dy = p.y - f.y;
        const dist = Math.hypot(dx, dy);
        if (dist < f.radius) {
          const dir = dist > 4 ? { x: dx / dist, y: dy / dist } : { x: 0, y: -1 };
          const factor = 1 - dist / f.radius;
          const push = f.strength * (0.6 + factor * 1.25);
          if (p.attachedAsteroidId && p.id !== f.ownerId) detachPlayer(world, p, events, false);
          if (p.orbitAsteroidId && p.id !== f.ownerId) exitOrbit(world, p, events, false);
          const selfScale = p.id === f.ownerId ? 0.85 : 1.0;
          p.vx += dir.x * push * selfScale * dt * 2.4;
          p.vy += dir.y * push * selfScale * dt * 2.4;
        }
      }
      for (const pr of world.projectiles) {
        const dx = pr.x - f.x;
        const dy = pr.y - f.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4 && dist < f.radius) {
          pr.vx += (dx / dist) * f.strength * 3.2 * dt;
          pr.vy += (dy / dist) * f.strength * 3.2 * dt;
        }
      }
      for (const ast of world.asteroids) {
        if (!ast.knockable && ast.kind !== 'meteor' && !ast.isFragment && ast.kind !== 'destructible') continue;
        const dx = ast.x - f.x;
        const dy = ast.y - f.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4 && dist < f.radius * 1.2) {
          const factor = 1 - dist / (f.radius * 1.2);
          const massScale = ast.radius > 75 ? 0.45 : ast.radius > 52 ? 0.78 : 1.25;
          const push = f.strength * (0.75 + factor * 1.45) * massScale;
          ast.vx += (dx / dist) * push * dt * 2.3;
          ast.vy += (dy / dist) * push * dt * 2.3;
          if (f.ownerId) {
            ast.launchedById = f.ownerId;
            ast.launchTimer = METEOR_IMPACT_CONFIG.attackerTtl;
          }
        }
      }
    } else if (f.kind === 'event_horizon') {
      for (const p of world.players) {
        if (p.respawnTimer > 0 || p.eliminated) continue;
        const dx = f.x - p.x;
        const dy = f.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 6 && dist < f.radius) {
          const factor = 1 - dist / f.radius;
          const force = f.strength * (0.45 + factor * 1.45);
          if (p.attachedAsteroidId && force > 360) detachPlayer(world, p, events, false);
          if (p.orbitAsteroidId && force > 420) exitOrbit(world, p, events, false);
          p.vx += (dx / dist) * force * dt * 2.1;
          p.vy += (dy / dist) * force * dt * 2.1;
          if (dist < 48 && !p.invincible) {
            handleKO(world, p, p.lastAttackerId, events);
          }
        }
      }
      for (const pr of world.projectiles) {
        const dx = f.x - pr.x;
        const dy = f.y - pr.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 10 && dist < f.radius) {
          pr.vx += (dx / dist) * f.strength * 2.5 * dt;
          pr.vy += (dy / dist) * f.strength * 2.5 * dt;
        }
      }
    } else if (f.kind === 'gravity_shift') {
      for (const p of world.players) {
        if (p.respawnTimer > 0 || p.eliminated) continue;
        const dx = p.x - f.x;
        const dy = p.y - f.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 8 && dist < f.radius) {
          const factor = 1 - dist / f.radius;
          p.vx += (dx / dist) * f.strength * factor * dt * 1.4;
          p.vy += (dy / dist) * f.strength * factor * dt * 1.4;
        }
      }
    } else if (f.kind === 'ice_trail') {
      for (const p of world.players) {
        if (p.respawnTimer > 0 || p.eliminated || p.id === f.ownerId) continue;
        if (Math.hypot(p.x - f.x, p.y - f.y) < f.radius + PLAYER_RADIUS) {
          p.slowTimer = Math.max(p.slowTimer, 1.4);
          if (world.tick % 18 === 0) {
            applyDamageAndKnockback(world, p, f.ownerId, f.damage, 0, 0, events, {
              ragdoll: 'none',
              isSlow: true,
            });
          }
        }
      }
    }
  }
}

function updatePlayer(
  world: WorldState,
  p: PlayerState,
  inp: InputState,
  dt: number,
  events: SimEvent[]
) {
  p.lastInputSeq = inp.seq;

  if (p.eliminated) return;

  // RESPAWNING state
  if (p.respawnTimer > 0) {
    p.moveState = 'RESPAWNING';
    p.respawnTimer -= dt;
    if (p.respawnTimer <= 0) {
      const idx = Math.floor(Math.random() * 11) + world.tick;
      const sp = findSafeSpawn(world, idx);
      p.hp = p.maxHp;
      p.x = sp.x;
      p.y = sp.y;
      p.vx = 0;
      p.vy = 0;
      p.angle = sp.angle;
      p.attachedAsteroidId = sp.asteroidId;
      p.attachedEdgeIndex = sp.edgeIndex;
      p.edgeDist = sp.edgeDist;
      p.normalX = sp.nx;
      p.normalY = sp.ny;
      p.adhesionOn = true;
      p.grounded = sp.asteroidId !== null;
      p.moveState = sp.asteroidId ? 'ATTACHED' : 'FREE_SPACE';
      p.orbitAsteroidId = null;
      p.ragdollTimer = 0;
      p.ragdollSeverity = 'none';
      p.invulnTimer = 2.0;
      p.slowTimer = 0;
      p.boostTimer = 0;
      p.cometDashTimer = 0;
      p.meteorChargeTimer = 0;
      p.grabbedAsteroidId = null;
      p.orbitingMeteorIds = [];
      p.observationTimer = 0;
      p.observationEmpowered = false;
      p.orbitAngleAccum = 0;
      p.pilotingAsteroidId = null;
      p.pilotingCoreId = null;
      events.push({ type: 'attach', x: p.x, y: p.y, playerId: p.id, color: p.color });
    }
    return;
  }

  // Cooldowns & status timers
  p.fireCooldown = Math.max(0, p.fireCooldown - dt);
  p.skillCooldown = Math.max(0, p.skillCooldown - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  p.dashTimer = Math.max(0, p.dashTimer - dt);
  p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  p.detachCooldown = Math.max(0, p.detachCooldown - dt);
  p.edgeLockTimer = Math.max(0, p.edgeLockTimer - dt);
  p.orbitCooldown = Math.max(0, p.orbitCooldown - dt);
  p.slowTimer = Math.max(0, p.slowTimer - dt);
  p.portalBoostTimer = Math.max(0, p.portalBoostTimer - dt);
  p.portalCooldown = Math.max(0, p.portalCooldown - dt);
  p.hammerSwingTimer = Math.max(0, p.hammerSwingTimer - dt);
  p.batSwingTimer = Math.max(0, (p.batSwingTimer ?? 0) - dt);
  p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
  p.afterimageTimer = Math.max(0, p.afterimageTimer - dt);
  p.emergencyThrusterCooldown = Math.max(0, (p.emergencyThrusterCooldown ?? 0) - dt);
  p.wallKickWindow = Math.max(0, (p.wallKickWindow ?? 0) - dt);

  // Telescope Astronomical Observation timer decay
  if ((p.observationTimer ?? 0) > 0) {
    if (p.weaponId !== 'telescope') {
      p.observationTimer = 0;
      p.observationEmpowered = false;
    } else {
      p.observationTimer = Math.max(0, (p.observationTimer ?? 0) - dt);
      if (p.observationTimer <= 0) {
        p.observationEmpowered = false;
        events.push({
          type: 'observation_end',
          x: p.x,
          y: p.y,
          playerId: p.id,
          weaponId: 'telescope',
          color: TELESCOPE_CONFIG.colors.lensCore,
        });
      }
    }
  }

  // Decay supply item buff timers cleanly
  if (p.buffs) {
    for (const key of Object.keys(p.buffs) as SupplyItemType[]) {
      const rem = (p.buffs[key] ?? 0) - dt;
      if (rem <= 0) {
        delete p.buffs[key];
        if (key === 'space_shield') p.shieldActive = false;
      } else {
        p.buffs[key] = rem;
      }
    }
  }

  if (world.config.mode === 'training' && world.config.trainingNoCooldown) {
    p.skillCooldown = 0;
    p.dashCooldown = 0;
    p.emergencyThrusterCooldown = 0;
  }

  // Adhesion toggle (Q / touch button) — zero cooldown!
  if (inp.toggleAdhesion) {
    const nextAdh = inp.adhesionWanted !== undefined ? inp.adhesionWanted : !p.adhesionOn;
    if (nextAdh !== p.adhesionOn) {
      p.adhesionOn = nextAdh;
      if (!p.adhesionOn) {
        detachPlayer(world, p, events, true);
        markTutorialFlag(world, 'sawDetach');
      } else {
        exitOrbit(world, p, events, false);
        events.push({ type: 'attach', x: p.x, y: p.y, playerId: p.id, color: p.color });
      }
    }
  }

  p.aimAngle = inp.aimAngle;
  const aimDirX = Math.cos(inp.aimAngle);
  const aimDirY = Math.sin(inp.aimAngle);
  const rightX = Math.cos(p.angle);
  const rightY = Math.sin(p.angle);
  p.facing = aimDirX * rightX + aimDirY * rightY >= 0 ? 1 : -1;

  // v1.4 Device Inventory slot cycling / device toggle / placement from capsule
  if (inp.cycleDeviceSlot && p.deviceInventory && p.deviceInventory.length > 0) {
    p.selectedDeviceSlot = ((p.selectedDeviceSlot ?? 0) + 1) % p.deviceInventory.length;
  }
  if (inp.toggleDeviceActive && world.devices && world.devices.length > 0) {
    let closestDev = null;
    let bestDevD = 130;
    for (const d of world.devices) {
      const ast = world.asteroids.find((a) => a.id === d.asteroidId);
      if (!ast) continue;
      const wt = getDeviceWorldTransform(ast, d);
      const dd = Math.hypot(p.x - wt.x, p.y - wt.y);
      if (dd < bestDevD) {
        bestDevD = dd;
        closestDev = d;
      }
    }
    if (closestDev) {
      if (closestDev.type === 'gravity_generator') {
        const order = ['attract', 'repel', 'off'] as const;
        const idx = order.indexOf(closestDev.gravityMode ?? 'attract');
        closestDev.gravityMode = order[(idx + 1) % order.length];
        closestDev.active = closestDev.gravityMode !== 'off';
      } else if (closestDev.type === 'gyroscope') {
        const order = ['stabilize', 'cw', 'ccw', 'stop'] as const;
        const idx = order.indexOf(closestDev.gyroMode ?? 'stabilize');
        closestDev.gyroMode = order[(idx + 1) % order.length];
        closestDev.active = true;
      } else {
        closestDev.active = !closestDev.active;
      }
    }
  }
  if (inp.placeDevice && world.devicesEnabled && p.deviceInventory && p.deviceInventory.length > 0) {
    const slot = Math.max(0, Math.min(p.deviceInventory.length - 1, p.selectedDeviceSlot ?? 0));
    const devType = p.deviceInventory[slot];
    const targetWorldX = p.x + Math.cos(inp.aimAngle) * Math.min(inp.aimDist || 120, DEVICE_LIMITS.placeMaxDistFromPlayer);
    const targetWorldY = p.y + Math.sin(inp.aimAngle) * Math.min(inp.aimDist || 120, DEVICE_LIMITS.placeMaxDistFromPlayer);
    let targetAst: AsteroidState | null = null;
    let bestAD = Infinity;
    for (const a of world.asteroids) {
      if (a.attachable === false || a.kind === 'meteor' || a.radius < DEVICE_LIMITS.minAttachFragmentRadius) continue;
      const d = Math.hypot(targetWorldX - a.x, targetWorldY - a.y) - a.radius;
      if (d < 110 && d < bestAD && Math.hypot(p.x - a.x, p.y - a.y) - a.radius < DEVICE_LIMITS.placeMaxDistFromPlayer) {
        bestAD = d;
        targetAst = a;
      }
    }
    if (targetAst) {
      const snap = snapWorldToAsteroidSurface(targetAst, targetWorldX, targetWorldY);
      const valid = canPlaceDevice(world, targetAst, devType, snap.localX, snap.localY);
      if (valid.ok) {
        if (!world.devices) world.devices = [];
        world.devices.push(
          createDevice(
            nextId(world, 'dev'),
            devType,
            targetAst.id,
            snap.localX,
            snap.localY,
            snap.localAngle + (inp.placeAngle ?? 0),
            p.id
          )
        );
        p.deviceInventory.splice(slot, 1);
        p.selectedDeviceSlot = Math.max(0, Math.min(p.deviceInventory.length - 1, slot));
        events.push({
          type: 'device_placed',
          x: snap.worldX,
          y: snap.worldY,
          playerId: p.id,
          color: DEVICES_BY_TYPE[devType].color,
        });
      }
    }
  }

  // v1.4 Pilot Mode enter / exit (G key or iPad button) — isolated from walking/shooting
  if (inp.pilotToggle && p.ragdollTimer <= 0) {
    if (p.pilotingAsteroidId) {
      p.pilotingAsteroidId = null;
      p.pilotingCoreId = null;
      events.push({ type: 'pilot_exit', x: p.x, y: p.y, playerId: p.id, color: '#FACC15' });
    } else if (world.devicesEnabled) {
      const nearCore = findNearbyControlCore(world, p);
      if (nearCore) {
        exitOrbit(world, p, events, false);
        p.pilotingAsteroidId = nearCore.asteroid.id;
        p.pilotingCoreId = nearCore.core.id;
        p.observationTimer = 0;
        p.observationEmpowered = false;
        events.push({
          type: 'pilot_enter',
          x: nearCore.asteroid.x,
          y: nearCore.asteroid.y,
          playerId: p.id,
          color: '#FACC15',
        });
      }
    }
  }

  if (p.pilotingAsteroidId && p.ragdollTimer <= 0) {
    const ast = world.asteroids.find((a) => a.id === p.pilotingAsteroidId);
    const core = world.devices?.find((d) => d.id === p.pilotingCoreId && d.type === 'control_core');
    if (!ast || !core) {
      p.pilotingAsteroidId = null;
      p.pilotingCoreId = null;
      events.push({ type: 'pilot_exit', x: p.x, y: p.y, playerId: p.id, color: '#FACC15' });
    } else {
      // Keep pilot seated on core while still vulnerable to enemy hits
      const wt = getDeviceWorldTransform(ast, core);
      p.x = wt.x + Math.cos(wt.angle) * 16;
      p.y = wt.y + Math.sin(wt.angle) * 16;
      p.vx = ast.vx;
      p.vy = ast.vy;
      p.angle = wt.angle + Math.PI / 2;
      p.normalX = Math.cos(wt.angle);
      p.normalY = Math.sin(wt.angle);
      p.grounded = true;
      p.moveState = 'ATTACHED';
      p.attachedAsteroidId = ast.id;
      return;
    }
  }

  // RAGDOLL state + v1.3 Recovery Actions (BODY ROTATION, EMERGENCY THRUSTER, SURFACE GRAB)
  if (p.ragdollTimer > 0) {
    if ((p.observationTimer ?? 0) > 0) {
      p.observationTimer = 0;
      p.observationEmpowered = false;
      events.push({
        type: 'observation_end',
        x: p.x,
        y: p.y,
        playerId: p.id,
        weaponId: 'telescope',
        color: TELESCOPE_CONFIG.colors.lensCore,
      });
    }
    if (p.pilotingAsteroidId) {
      p.pilotingAsteroidId = null;
      p.pilotingCoreId = null;
      events.push({ type: 'pilot_exit', x: p.x, y: p.y, playerId: p.id, color: '#FACC15' });
    }
    p.moveState = 'RAGDOLL';
    p.orbitAsteroidId = null;
    p.ragdollTimer -= dt;
    p.ragdollElapsed = (p.ragdollElapsed ?? 0) + dt;

    // 1. BODY ROTATION: weak angular control during ragdoll
    if (Math.abs(inp.move) > 0.08) {
      p.ragdollSpin += inp.move * PHYSICS_V13_CONFIG.ragdollBodyTorque * dt;
    }

    // 2. EMERGENCY THRUSTER: 1/ragdoll after min delay, 12s cooldown, fires toward aim
    if (
      (inp.emergencyThrust || (inp.dash && p.ragdollElapsed >= PHYSICS_V13_CONFIG.emergencyThrusterMinDelay)) &&
      !p.emergencyThrusterUsedThisRagdoll &&
      (p.emergencyThrusterCooldown ?? 0) <= 0
    ) {
      p.emergencyThrusterUsedThisRagdoll = true;
      p.emergencyThrusterCooldown = PHYSICS_V13_CONFIG.emergencyThrusterCooldown;
      p.vx += aimDirX * PHYSICS_V13_CONFIG.emergencyThrusterImpulse;
      p.vy += aimDirY * PHYSICS_V13_CONFIG.emergencyThrusterImpulse;
      p.ragdollTimer = Math.min(p.ragdollTimer, 0.22);
      p.afterimageTimer = 0.25;
      events.push({
        type: 'emergency_thrust',
        x: p.x,
        y: p.y,
        vx: aimDirX,
        vy: aimDirY,
        playerId: p.id,
        color: '#22D3EE',
      });
    }

    // 3. SURFACE GRAB: grab nearby polygon face if not slamming at extreme speed (never own held/orbiting meteor)
    const collidableRagdoll = getCollidableAsteroidsForPlayer(world, p);
    if (inp.surfaceGrab && Math.hypot(p.vx, p.vy) <= PHYSICS_V13_CONFIG.surfaceGrabMaxRelSpeed) {
      const attachable = collidableRagdoll.filter((a) => a.attachable !== false);
      const grabHit = findClosestPolygonEdge(p.x, p.y, attachable, PHYSICS_V13_CONFIG.surfaceGrabRange);
      if (grabHit) {
        p.ragdollTimer = 0;
        p.ragdollSeverity = 'none';
        p.ragdollSpin = 0;
        p.wallKickWindow = PHYSICS_V13_CONFIG.wallKickWindow;
        attachPlayerToEdge(p, grabHit.asteroid, grabHit.edge.index, grabHit.distAlong, events, false);
        events.push({ type: 'surface_grab', x: p.x, y: p.y, playerId: p.id, color: '#38BDF8' });
        updateSatellite(world, p, dt, events, false);
        return;
      }
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.angle += p.ragdollSpin * dt;
    p.vx *= Math.pow(0.92, dt);
    p.vy *= Math.pow(0.92, dt);

    const col = resolveCircleVsAsteroids(p.x, p.y, PLAYER_RADIUS, collidableRagdoll);
    if (col.hit && col.asteroid) {
      p.x = col.x;
      p.y = col.y;
      const vn = p.vx * col.nx + p.vy * col.ny;
      if (vn < 0) {
        const bounceK = col.asteroid.kind === 'bounce' || col.asteroid.material === 'rubber' ? 1.85 : 1.58;
        p.vx -= bounceK * vn * col.nx;
        p.vy -= bounceK * vn * col.ny;
        p.ragdollSpin = -p.ragdollSpin * 0.72;
        if (Math.abs(vn) > 100) {
          events.push({ type: 'ragdoll_bounce', x: p.x, y: p.y, playerId: p.id, color: p.color });
        }
      }
    }

    const spd = Math.hypot(p.vx, p.vy);
    if (spd > 1100) {
      p.vx = (p.vx / spd) * 1100;
      p.vy = (p.vy / spd) * 1100;
    }

    if (p.ragdollTimer <= 0) {
      p.ragdollSeverity = 'none';
      p.ragdollSpin = 0;
      p.moveState = 'FREE_SPACE';
      p.wallKickWindow = PHYSICS_V13_CONFIG.wallKickWindow;
    }
    updateSatellite(world, p, dt, events, false);
    checkPortalTeleportPlayer(world, p, events);
    checkOutOfBounds(world, p, events);
    return;
  }

  // Orbit toggle (F / mobile ORBIT button)
  if (inp.orbitToggle && p.orbitCooldown <= 0) {
    if (p.orbitAsteroidId) {
      exitOrbit(world, p, events, true);
    } else {
      const cand = findOrbitCandidate(world, p);
      if (cand) {
        enterOrbit(world, p, cand.asteroid, events);
      }
    }
  }

  // Active flight skills
  if (p.boostTimer > 0) {
    p.boostTimer -= dt;
    exitOrbit(world, p, events, false);
    detachPlayer(world, p, events, false);
    p.vx = aimDirX * 670 + p.vx * 0.12;
    p.vy = aimDirY * 670 + p.vy * 0.12;
    p.afterimageTimer = 0.08;
    p.angle = Math.atan2(p.vy, p.vx) + Math.PI / 2;
  }
  if (p.meteorChargeTimer > 0) {
    p.meteorChargeTimer -= dt;
    exitOrbit(world, p, events, false);
    detachPlayer(world, p, events, false);
    p.vx = p.meteorDashDirX * 820;
    p.vy = p.meteorDashDirY * 820;
    p.afterimageTimer = 0.1;
    for (const other of world.players) {
      if (other.id === p.id || other.respawnTimer > 0 || other.eliminated) continue;
      if (Math.hypot(other.x - p.x, other.y - p.y) < PLAYER_RADIUS * 2.4) {
        applyDamageAndKnockback(world, other, p.id, 20, p.meteorDashDirX * 620, p.meteorDashDirY * 620, events, {
          ragdoll: 'full',
          detach: true,
        });
      }
    }
  }
  if (p.cometDashTimer > 0) {
    p.cometDashTimer -= dt;
    exitOrbit(world, p, events, false);
    detachPlayer(world, p, events, false);
    p.vx = aimDirX * 760;
    p.vy = aimDirY * 760;
    p.afterimageTimer = 0.1;
    if (world.tick % 3 === 0) {
      world.fields.push({
        id: nextId(world, 'ice'),
        kind: 'ice_trail',
        ownerId: p.id,
        x: p.x,
        y: p.y,
        radius: 34,
        strength: 0,
        damage: 4,
        ttl: 3.4,
        maxTtl: 3.4,
        color: '#38BDF8',
      });
    }
  }

  const fuelMult = (p.buffs?.fuel_tank ?? 0) > 0 ? 1.5 : 1.0;
  const obsSlowMult = (p.observationTimer ?? 0) > 0 ? TELESCOPE_CONFIG.observationMoveSpeedMult : 1.0;
  const speedMult =
    (p.slowTimer > 0 ? 0.58 : 1.0) *
    (p.portalBoostTimer > 0 ? 1.45 : 1.0) *
    fuelMult *
    obsSlowMult;
  const canAdhere =
    p.adhesionOn &&
    !world.zeroGravityOverride &&
    !p.orbitAsteroidId &&
    p.boostTimer <= 0 &&
    p.meteorChargeTimer <= 0 &&
    p.cometDashTimer <= 0;

  // Dash (E)
  if (inp.dash && p.dashCooldown <= 0) {
    p.dashCooldown = 1.65;
    p.dashTimer = 0.18;
    p.afterimageTimer = 0.18;
    let dx = aimDirX;
    let dy = aimDirY;
    if (p.attachedAsteroidId && Math.abs(inp.move) > 0.1) {
      const ast = world.asteroids.find((a) => a.id === p.attachedAsteroidId);
      if (ast) {
        const edge = getEdgeWorld(ast, p.attachedEdgeIndex);
        const n = normalize(edge.tx * Math.sign(inp.move) + edge.nx * 0.35, edge.ty * Math.sign(inp.move) + edge.ny * 0.35);
        dx = n.x;
        dy = n.y;
      }
    }
    exitOrbit(world, p, events, false);
    detachPlayer(world, p, events, false);
    p.vx = dx * 610 * speedMult;
    p.vy = dy * 610 * speedMult;
    events.push({ type: 'dash', x: p.x, y: p.y, vx: dx, vy: dy, playerId: p.id, color: p.color });
  }

  // --- Mutually exclusive movement state updates ---
  if (p.orbitAsteroidId) {
    // ORBITING state: controlled centripetal spring-damper physics around anchor asteroid!
    const anchor = world.asteroids.find((a) => a.id === p.orbitAsteroidId);
    if (!anchor || anchor.orbitable === false) {
      exitOrbit(world, p, events, true);
    } else {
      p.moveState = 'ORBITING';
      p.grounded = false;

      const dx = p.x - anchor.x;
      const dy = p.y - anchor.y;
      const dist = Math.hypot(dx, dy);
      const maxMaintain = p.orbitRadius + ORBIT_CONFIG.maxMaintainExtraRange;
      if (dist > maxMaintain || dist < anchor.radius * 0.6) {
        exitOrbit(world, p, events, true);
      } else {
        const rx = dist > 1 ? dx / dist : Math.cos(p.orbitAngle);
        const ry = dist > 1 ? dy / dist : Math.sin(p.orbitAngle);
        const prevAngle = p.orbitAngle;
        const newAngle = Math.atan2(ry, rx);
        let dAng = newAngle - prevAngle;
        while (dAng > Math.PI) dAng -= Math.PI * 2;
        while (dAng < -Math.PI) dAng += Math.PI * 2;
        p.orbitAngle = newAngle;
        p.orbitAngleAccum = (p.orbitAngleAccum ?? 0) + Math.abs(dAng);
        while (p.orbitAngleAccum >= Math.PI * 2) {
          p.orbitAngleAccum -= Math.PI * 2;
          p.orbitLapsThisMatch = (p.orbitLapsThisMatch ?? 0) + 1;
          events.push({
            type: 'orbit_lap',
            x: p.x,
            y: p.y,
            playerId: p.id,
            color: '#38BDF8',
          });
        }

        // Tangent vector along current orbit direction
        const tx = -ry * p.orbitDir;
        const ty = rx * p.orbitDir;

        const passiveMult = p.weaponId === 'orbit' ? ORBIT_CONFIG.passiveSpeedMultiplier : 1;
        const maxOrbitSpd = ORBIT_CONFIG.maxOrbitSpeed * passiveMult * speedMult;

        // Relative velocity to moving anchor
        const relVx = p.vx - anchor.vx;
        const relVy = p.vy - anchor.vy;
        let vRad = relVx * rx + relVy * ry;
        let vTan = relVx * tx + relVy * ty;

        // Player A / D accelerates or brakes along tangent
        if (Math.abs(inp.move) > 0.08) {
          vTan += inp.move * ORBIT_CONFIG.tangentialAccel * dt * p.orbitDir;
        }
        vTan = clamp(vTan, ORBIT_CONFIG.minOrbitSpeed * 0.72, maxOrbitSpd);
        p.orbitSpeed = Math.abs(vTan);

        // Controlled radial force maintaining orbit radius (physics-based, not position overwrite!)
        const radialErr = p.orbitRadius - dist;
        vRad += (radialErr * ORBIT_CONFIG.radialSpring - vRad * ORBIT_CONFIG.radialDamping) * dt;

        p.vx = anchor.vx + rx * vRad + tx * vTan;
        p.vy = anchor.vy + ry * vRad + ty * vTan;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle = Math.atan2(ry, rx) + Math.PI / 2;
        p.afterimageTimer = 0.06;

        // v1.4 GRAVITY SLINGSHOT accumulation (strictly requires moving large asteroid!)
        const anchorSpd = Math.hypot(anchor.vx, anchor.vy);
        if (anchor.radius >= 55 && anchorSpd >= 28) {
          const align = (tx * anchor.vx + ty * anchor.vy) / anchorSpd;
          if (align > 0.2) {
            p.slingshotBoost = Math.min(1.0, (p.slingshotBoost ?? 0) + dt * 0.85 * align);
          } else {
            p.slingshotBoost = Math.max(0, (p.slingshotBoost ?? 0) - dt * 0.3);
          }
          const bonusSpd = Math.min(280, (p.slingshotBoost ?? 0) * anchorSpd * 0.85);
          p.slingshotExitVx = anchor.vx + tx * (p.orbitSpeed + bonusSpd);
          p.slingshotExitVy = anchor.vy + ty * (p.orbitSpeed + bonusSpd);
        } else {
          p.slingshotBoost = Math.max(0, (p.slingshotBoost ?? 0) - dt * 1.2);
          p.slingshotExitVx = anchor.vx + tx * p.orbitSpeed;
          p.slingshotExitVy = anchor.vy + ty * p.orbitSpeed;
        }

        // Check obstacle collision (never phase through another asteroid, but ignore own held/orbiting meteors!)
        const others = getCollidableAsteroidsForPlayer(world, p).filter((a) => a.id !== anchor.id);
        const col = resolveCircleVsAsteroids(p.x, p.y, PLAYER_RADIUS, others);
        if (col.hit && col.asteroid) {
          p.x = col.x;
          p.y = col.y;
          exitOrbit(world, p, events, true);
          const vn = p.vx * col.nx + p.vy * col.ny;
          if (vn < 0) {
            p.vx -= 1.3 * vn * col.nx;
            p.vy -= 1.3 * vn * col.ny;
          }
        }

        // Space / Jump cleanly launches out along current tangent velocity!
        if (inp.jump) {
          exitOrbit(world, p, events, true);
          events.push({ type: 'jump', x: p.x, y: p.y, playerId: p.id, color: '#38BDF8' });
        }
      }
    }
  } else if (canAdhere && p.attachedAsteroidId) {
    // ATTACHED state: exact precision polygon gravity adhesion (outer edge OR hollow inner wall!)
    const ast = world.asteroids.find((a) => a.id === p.attachedAsteroidId);
    if (!ast || ast.attachable === false || isPlayerOwnTetheredAsteroid(p, ast)) {
      detachPlayer(world, p, events, false);
    } else if (p.attachedInnerWall && ast.isHollow && ast.innerRadius) {
      // Hollow asteroid inner wall precision adhesion with exact inward normal
      p.moveState = 'ATTACHED';
      const inner = getHollowInnerEdgeInfo(ast, p.x, p.y);
      if (!inner || !isPointInHollowEntrance(ast, p.x, p.y)) {
        p.attachedInnerWall = false;
        detachPlayer(world, p, events, false);
      } else {
        const moveAngle = Math.atan2(p.y - ast.y, p.x - ast.x) - inp.move * (280 / ast.innerRadius) * speedMult * dt;
        const standR = Math.max(40, ast.innerRadius - PLAYER_FOOT_OFFSET);
        p.x = ast.x + Math.cos(moveAngle) * standR;
        p.y = ast.y + Math.sin(moveAngle) * standR;
        p.normalX = inner.nx;
        p.normalY = inner.ny;
        p.angle = Math.atan2(inner.ny, inner.nx) + Math.PI / 2;
        p.grounded = true;
        ast.lastAttachedPlayerId = p.id;
        ast.lastAttachedAt = world.timeElapsed;
        if (Math.abs(inp.move) > 0.1) p.walkPhase += Math.abs(inp.move) * dt * 16;
        if (inp.jump) {
          detachPlayer(world, p, events, false);
          p.attachedInnerWall = false;
          const imp = (p.wallKickWindow ?? 0) > 0 ? PHYSICS_V13_CONFIG.wallKickImpulse : 460;
          p.vx += inner.nx * imp;
          p.vy += inner.ny * imp;
          events.push({ type: (p.wallKickWindow ?? 0) > 0 ? 'wall_kick' : 'jump', x: p.x, y: p.y, playerId: p.id, color: p.color });
        }
      }
    } else {
      p.moveState = 'ATTACHED';
      ast.lastAttachedPlayerId = p.id;
      ast.lastAttachedAt = world.timeElapsed;
      const edge = getEdgeWorld(ast, p.attachedEdgeIndex);
      const isIce = ast.kind === 'ice' || ast.material === 'ice';
      let moveDelta = 0;
      if (isIce) {
        const targetV = inp.move * SPECIAL_ASTEROID_CONFIG.iceWalkSpeed * speedMult;
        p.iceSlideVel = (p.iceSlideVel ?? 0) + (targetV - (p.iceSlideVel ?? 0)) * Math.min(1, dt * SPECIAL_ASTEROID_CONFIG.iceSlideDamping);
        moveDelta = (p.iceSlideVel ?? 0) * dt;
      } else {
        p.iceSlideVel = 0;
        moveDelta = inp.move * 340 * speedMult * dt;
      }

      p.edgeDist += moveDelta;
      if (world.tutorial && p.id !== 'tut_bot') {
        world.tutorial.walkDistance += Math.abs(moveDelta);
        syncTutorialProgress(world.tutorial);
      }
      if (Math.abs(moveDelta) > 0.25) {
        p.walkPhase += Math.abs(moveDelta) * 0.065;
      }

      const nVerts = ast.localVertices.length;
      if (p.edgeDist < 0) {
        const prevIdx = (p.attachedEdgeIndex - 1 + nVerts) % nVerts;
        if (p.edgeLockTimer > 0 && prevIdx === p.lockedFromEdge) {
          p.edgeDist = 0;
          attachPlayerToEdge(p, ast, p.attachedEdgeIndex, 0, events, false);
        } else {
          const prevEdge = getEdgeWorld(ast, prevIdx);
          attachPlayerToEdge(p, ast, prevIdx, prevEdge.length - 1.5, events, true);
        }
      } else if (p.edgeDist > edge.length) {
        const nextIdx = (p.attachedEdgeIndex + 1) % nVerts;
        if (p.edgeLockTimer > 0 && nextIdx === p.lockedFromEdge) {
          p.edgeDist = edge.length;
          attachPlayerToEdge(p, ast, p.attachedEdgeIndex, edge.length, events, false);
        } else {
          attachPlayerToEdge(p, ast, nextIdx, 1.5, events, true);
        }
      } else {
        attachPlayerToEdge(p, ast, p.attachedEdgeIndex, p.edgeDist, events, false);
      }

      if (inp.jump) {
        const currentEdge = getEdgeWorld(ast, p.attachedEdgeIndex);
        const tangentCarry = inp.move * (isIce ? 260 : 215);
        const isWallKick = (p.wallKickWindow ?? 0) > 0;
        const jumpPower = isWallKick ? PHYSICS_V13_CONFIG.wallKickImpulse : 460;
        detachPlayer(world, p, events, false);
        p.vx += currentEdge.nx * jumpPower + currentEdge.tx * tangentCarry;
        p.vy += currentEdge.ny * jumpPower + currentEdge.ty * tangentCarry;
        if (isWallKick) p.wallKickWindow = 0;
        markTutorialFlag(world, 'sawJump');
        events.push({ type: isWallKick ? 'wall_kick' : 'jump', x: p.x, y: p.y, playerId: p.id, color: p.color });
      }
    }
  } else {
    // FREE_SPACE state: pure zero-G inertia
    p.moveState = 'FREE_SPACE';
    p.grounded = false;

    const thruster = (p.weaponId === 'satellite' ? 270 : 145) * speedMult;
    p.vx += inp.move * thruster * dt;
    p.vy += inp.moveY * thruster * dt;

    const maxSpaceSpeed = (p.weaponId === 'comet' ? 790 : 660) * speedMult;
    const curSpd = Math.hypot(p.vx, p.vy);
    if (
      curSpd > maxSpaceSpeed &&
      p.dashTimer <= 0 &&
      p.boostTimer <= 0 &&
      p.meteorChargeTimer <= 0 &&
      p.cometDashTimer <= 0
    ) {
      const blend = Math.pow(0.4, dt);
      const targetSpd = curSpd * blend + maxSpaceSpeed * (1 - blend);
      p.vx = (p.vx / curSpd) * targetSpd;
      p.vy = (p.vy / curSpd) * targetSpd;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const collidableSpace = getCollidableAsteroidsForPlayer(world, p);
    const col = resolveCircleVsAsteroids(p.x, p.y, PLAYER_RADIUS, collidableSpace);
    if (col.hit && col.asteroid) {
      p.x = col.x;
      p.y = col.y;

      if (p.meteorChargeTimer > 0) {
        p.meteorChargeTimer = 0;
        triggerShockwave(world, p, col.x, col.y, 185, 18, 590, '#EF4444', events);
        damageAsteroid(world, col.asteroid, 45, events, p);
      }

      if (col.innerWall && canAdhere && p.detachCooldown <= 0) {
        p.attachedAsteroidId = col.asteroid.id;
        p.attachedInnerWall = true;
        p.normalX = col.nx;
        p.normalY = col.ny;
        p.angle = Math.atan2(col.ny, col.nx) + Math.PI / 2;
        p.vx = 0;
        p.vy = 0;
        p.grounded = true;
        p.moveState = 'ATTACHED';
        events.push({ type: 'attach', x: p.x, y: p.y, playerId: p.id, color: p.color });
      } else if (col.edge && canAdhere && p.detachCooldown <= 0 && col.asteroid.attachable !== false) {
        attachPlayerToEdge(p, col.asteroid, col.edge.index, col.distAlong, events, false);
      } else {
        const sv = getAsteroidSurfaceVelocity(col.asteroid, col.x, col.y);
        const rvx = p.vx - sv.x;
        const rvy = p.vy - sv.y;
        const vn = rvx * col.nx + rvy * col.ny;
        if (col.asteroid.kind === 'bounce' || col.asteroid.material === 'rubber') {
          const kick = Math.min(SPECIAL_ASTEROID_CONFIG.bounceMaxSpeed, Math.max(SPECIAL_ASTEROID_CONFIG.bouncePlayerImpulse, Math.abs(vn) * 1.45));
          p.vx = sv.x + col.nx * kick + (rvx - vn * col.nx) * 0.9;
          p.vy = sv.y + col.ny * kick + (rvy - vn * col.ny) * 0.9;
          events.push({ type: 'meteor_clash', x: col.x, y: col.y, radius: 34, color: '#34D399' });
        } else if (vn < 0) {
          p.vx -= 1.42 * vn * col.nx;
          p.vy -= 1.42 * vn * col.ny;
        }
      }
    } else if (canAdhere && p.detachCooldown <= 0) {
      const attachable = collidableSpace.filter((a) => a.attachable !== false);
      const moveLen = Math.hypot(p.vx, p.vy);
      const mdx = moveLen > 1 ? p.vx / moveLen : 0;
      const mdy = moveLen > 1 ? p.vy / moveLen : -1;
      const probe = probeSurfacesMultiRay(
        p.x,
        p.y,
        p.normalX,
        p.normalY,
        mdx,
        mdy,
        PLAYER_FOOT_OFFSET + 10,
        attachable
      );
      if (probe && probe.dist <= PLAYER_FOOT_OFFSET + 8) {
        attachPlayerToEdge(p, probe.asteroid, probe.edge.index, probe.distAlong, events, false);
      } else {
        const closest = findClosestPolygonEdge(p.x, p.y, attachable, PLAYER_FOOT_OFFSET + 6);
        if (closest && closest.dist <= PLAYER_FOOT_OFFSET + 5) {
          attachPlayerToEdge(p, closest.asteroid, closest.edge.index, closest.distAlong, events, false);
        }
      }
    }
  }

  // Update grabbed / orbiting meteor weapons
  updatePlayerSpecialWeapons(world, p, inp, dt, events);

  // Weapon primary fire
  if (inp.fire && p.fireCooldown <= 0) {
    firePrimaryWeapon(world, p, inp, events);
  }

  // Weapon special skill (Telescope allows toggling observation OFF even during cooldown)
  if (inp.skill) {
    if (p.weaponId === 'telescope' && (p.observationTimer ?? 0) > 0) {
      p.observationTimer = 0;
      p.observationEmpowered = false;
      events.push({
        type: 'observation_end',
        x: p.x,
        y: p.y,
        playerId: p.id,
        weaponId: 'telescope',
        color: TELESCOPE_CONFIG.colors.lensCore,
      });
    } else if (p.skillCooldown <= 0) {
      fireWeaponSkill(world, p, inp, events);
    }
  }

  // Orbit Race checkpoints
  if (world.config.mode === 'orbit_race' && world.checkpoints && world.checkpoints.length > 0 && !p.raceFinishedAt) {
    const idx = p.checkpointIndex ?? 0;
    const cp = world.checkpoints[idx];
    if (cp && Math.hypot(p.x - cp.x, p.y - cp.y) < cp.radius + PLAYER_RADIUS) {
      p.checkpointIndex = idx + 1;
      events.push({ type: 'checkpoint', x: cp.x, y: cp.y, playerId: p.id, color: p.color });
      if (p.checkpointIndex >= world.checkpoints.length) {
        p.raceFinishedAt = world.timeElapsed;
        world.phase = 'ENDED';
        world.winnerId = p.id;
        events.push({ type: 'victory', x: p.x, y: p.y, playerId: p.id, text: `${p.name} が優勝` });
      }
    }
  }

  updateSatellite(world, p, dt, events, true);
  checkPortalTeleportPlayer(world, p, events);
  checkOutOfBounds(world, p, events);
}

function updatePlayerSpecialWeapons(
  world: WorldState,
  p: PlayerState,
  inp: InputState,
  dt: number,
  events: SimEvent[]
) {
  // GRAVITY HAND: keep grabbed small meteor tethered in front of aim (safe clearance & owner immunity)
  if (p.grabbedAsteroidId) {
    const ast = world.asteroids.find((a) => a.id === p.grabbedAsteroidId);
    if (!ast || p.weaponId !== 'gravity_hand' || p.respawnTimer > 0 || p.eliminated) {
      p.grabbedAsteroidId = null;
    } else {
      const holdDist = Math.max(92, ast.radius + PLAYER_RADIUS + 34);
      const holdX = p.x + Math.cos(inp.aimAngle) * holdDist;
      const holdY = p.y + Math.sin(inp.aimAngle) * holdDist;
      let vx = (holdX - ast.x) * 12;
      let vy = (holdY - ast.y) * 12;
      const vSpd = Math.hypot(vx, vy);
      if (vSpd > 760) {
        vx = (vx / vSpd) * 760;
        vy = (vy / vSpd) * 760;
      }
      ast.vx = vx;
      ast.vy = vy;
      ast.launchedById = p.id;
      ast.launchTimer = Math.max(ast.launchTimer ?? 0, 2.0);
      ast.launchGrace = Math.max(ast.launchGrace ?? 0, 0.5);
    }
  }

  // ORBIT weapon: swirl captured small meteors around owner & sequential release skill (safe radius & owner immunity)
  if (p.orbitingMeteorIds && p.orbitingMeteorIds.length > 0) {
    if (p.weaponId !== 'orbit' || p.respawnTimer > 0 || p.eliminated) {
      p.orbitingMeteorIds = [];
      p.orbitReleaseQueue = 0;
    } else {
      p.orbitingMeteorIds = p.orbitingMeteorIds.filter((id) => world.asteroids.some((a) => a.id === id));
      p.orbitingMeteorIds.forEach((id, idx) => {
        const ast = world.asteroids.find((a) => a.id === id);
        if (!ast) return;
        const orbitDist = Math.max(96, ast.radius + PLAYER_RADIUS + 36);
        const ang = world.timeElapsed * 3.8 + (idx * Math.PI * 2) / Math.max(1, p.orbitingMeteorIds!.length);
        const tx = p.x + Math.cos(ang) * orbitDist;
        const ty = p.y + Math.sin(ang) * orbitDist;
        let vx = (tx - ast.x) * 12;
        let vy = (ty - ast.y) * 12;
        const vSpd = Math.hypot(vx, vy);
        if (vSpd > 760) {
          vx = (vx / vSpd) * 760;
          vy = (vy / vSpd) * 760;
        }
        ast.vx = vx;
        ast.vy = vy;
        ast.launchedById = p.id;
        ast.launchTimer = Math.max(ast.launchTimer ?? 0, 2.0);
        ast.launchGrace = Math.max(ast.launchGrace ?? 0, 0.5);
      });

      if ((p.orbitReleaseQueue ?? 0) > 0) {
        p.orbitReleaseTimer = Math.max(0, (p.orbitReleaseTimer ?? 0) - dt);
        if ((p.orbitReleaseTimer ?? 0) <= 0) {
          const nextMetId = p.orbitingMeteorIds.shift();
          const ast = nextMetId ? world.asteroids.find((a) => a.id === nextMetId) : null;
          if (ast) {
            const dx = Math.cos(p.aimAngle);
            const dy = Math.sin(p.aimAngle);
            launchAsteroid(ast, p.id, dx, dy, 880, false, world);
            events.push({ type: 'shoot', x: ast.x, y: ast.y, weaponId: 'orbit', playerId: p.id, color: '#818CF8' });
          }
          p.orbitReleaseQueue = Math.max(0, (p.orbitReleaseQueue ?? 1) - 1);
          p.orbitReleaseTimer = 0.16;
        }
      }
    }
  }
}

function firePrimaryWeapon(
  world: WorldState,
  p: PlayerState,
  inp: InputState,
  events: SimEvent[]
) {
  const w = WEAPONS_BY_ID[p.weaponId];
  p.fireCooldown = world.config.mode === 'training' && world.config.trainingNoCooldown ? 0.14 : w.fireCooldown;

  const dx = Math.cos(inp.aimAngle);
  const dy = Math.sin(inp.aimAngle);

  // Recoil propulsion!
  const recoilForce = p.attachedAsteroidId ? w.recoil * 0.22 : w.recoil * w.recoilSpaceBonus;
  if (!p.attachedAsteroidId && !p.orbitAsteroidId) {
    p.vx -= dx * recoilForce;
    p.vy -= dy * recoilForce;
    markTutorialFlag(world, 'sawRecoil');
  } else if (p.orbitAsteroidId) {
    // Recoil directly modifies orbital velocity!
    p.vx -= dx * recoilForce * 0.72;
    p.vy -= dy * recoilForce * 0.72;
    markTutorialFlag(world, 'sawRecoil');
  } else if ((w.id === 'rocket' || w.id === 'telescope') && recoilForce > 80) {
    const ast = world.asteroids.find((a) => a.id === p.attachedAsteroidId);
    if (ast) {
      const edge = getEdgeWorld(ast, p.attachedEdgeIndex);
      p.edgeDist -= (dx * edge.tx + dy * edge.ty) * (w.id === 'telescope' ? 9 : 6);
    }
  }

  events.push({
    type: 'shoot',
    x: p.x + dx * 20,
    y: p.y + dy * 20,
    vx: dx,
    vy: dy,
    weaponId: w.id,
    playerId: p.id,
    color: w.accent,
  });

  // --- SPACE BAT ---
  if (w.id === 'space_bat') {
    p.batSwingTimer = 0.22;
    p.batSwingAngle = inp.aimAngle;
    const swingX = p.x + dx * 54;
    const swingY = p.y + dy * 54;

    for (const other of world.players) {
      if (other.id === p.id || other.respawnTimer > 0 || other.eliminated) continue;
      if (Math.hypot(other.x - swingX, other.y - swingY) < 62) {
        applyDamageAndKnockback(world, other, p.id, 5, dx * 500, dy * 500, events, {
          ragdoll: 'stumble',
          detach: true,
        });
      }
    }
    for (const ast of [...world.asteroids]) {
      if (
        (ast.knockable || ast.kind === 'meteor' || ast.isFragment || ast.kind === 'destructible' || ast.kind === 'fragile') &&
        Math.hypot(ast.x - swingX, ast.y - swingY) < ast.radius + 62
      ) {
        // RALLY passive: multiplies speed by 1.25x on every hit!
        launchAsteroid(ast, p.id, dx, dy, 640, true, world);
        events.push({ type: 'meteor_clash', x: ast.x, y: ast.y, radius: 42, color: '#FDE047' });
      }
    }
    return;
  }

  // --- GRAVITY HAND ---
  if (w.id === 'gravity_hand') {
    if (!p.grabbedAsteroidId) {
      let best: AsteroidState | null = null;
      let bestScore = Infinity;
      for (const ast of world.asteroids) {
        if (!ast.knockable && ast.kind !== 'meteor' && !ast.isFragment) continue;
        if (ast.radius > 60) continue;
        const heldByOther = world.players.some(
          (pl) =>
            pl.id !== p.id &&
            (pl.grabbedAsteroidId === ast.id || (pl.orbitingMeteorIds?.includes(ast.id) ?? false))
        );
        if (heldByOther) continue;
        const dist = Math.hypot(ast.x - p.x, ast.y - p.y);
        if (dist > 440) continue;
        const toX = (ast.x - p.x) / (dist || 1);
        const toY = (ast.y - p.y) / (dist || 1);
        const align = toX * dx + toY * dy;
        if (align > 0.35 && dist < bestScore) {
          bestScore = dist;
          best = ast;
        }
      }
      if (best) {
        p.grabbedAsteroidId = best.id;
        best.launchedById = p.id;
        best.launchTimer = Math.max(best.launchTimer ?? 0, 2.0);
        best.launchGrace = Math.max(best.launchGrace ?? 0, 0.6);
      }
    }
    return;
  }

  // --- ORBIT WEAPON ---
  if (w.id === 'orbit') {
    if (!p.orbitingMeteorIds) p.orbitingMeteorIds = [];
    if (p.orbitingMeteorIds.length < 3) {
      const candidate = world.asteroids.find(
        (a) =>
          (a.knockable || a.kind === 'meteor' || a.isFragment) &&
          a.radius <= 58 &&
          !p.orbitingMeteorIds!.includes(a.id) &&
          !world.players.some(
            (pl) =>
              pl.id !== p.id &&
              (pl.grabbedAsteroidId === a.id || (pl.orbitingMeteorIds?.includes(a.id) ?? false))
          ) &&
          Math.hypot(a.x - p.x, a.y - p.y) < 340
      );
      if (candidate) {
        p.orbitingMeteorIds.push(candidate.id);
        candidate.launchedById = p.id;
        candidate.launchTimer = Math.max(candidate.launchTimer ?? 0, 2.0);
        candidate.launchGrace = Math.max(candidate.launchGrace ?? 0, 0.6);
      }
    }
    return;
  }

  // --- METEOR HAMMER ---
  if (w.id === 'meteor') {
    p.hammerSwingTimer = 0.26;
    p.hammerSwingAngle = inp.aimAngle;
    const mySpeed = Math.hypot(p.vx, p.vy);
    const speedBonus = Math.min(10, Math.floor(mySpeed / 65));
    const totalDmg = 15 + speedBonus;
    const swingX = p.x + dx * 58;
    const swingY = p.y + dy * 58;

    for (const other of world.players) {
      if (other.id === p.id || other.respawnTimer > 0 || other.eliminated) continue;
      if (Math.hypot(other.x - swingX, other.y - swingY) < 62) {
        applyDamageAndKnockback(
          world,
          other,
          p.id,
          totalDmg,
          dx * (w.knockback + speedBonus * 20),
          dy * (w.knockback + speedBonus * 20),
          events,
          { ragdoll: 'full', detach: true }
        );
      }
    }
    for (const ast of [...world.asteroids]) {
      if (
        (ast.knockable || ast.breakable || ast.kind === 'meteor' || ast.isFragment) &&
        Math.hypot(ast.x - swingX, ast.y - swingY) < ast.radius + 58
      ) {
        launchAsteroid(ast, p.id, dx, dy, 660 + speedBonus * 26, false, world);
        damageAsteroid(world, ast, totalDmg * 1.4, events, p, { x: dx, y: dy });
      }
    }
    if (!p.attachedAsteroidId && !p.orbitAsteroidId) {
      p.vx += dx * 185;
      p.vy += dy * 185;
    }
    return;
  }

  // --- SATELLITE ---
  if (w.id === 'satellite') {
    const sx = p.satX;
    const sy = p.satY;
    const tx = p.x + dx * 520;
    const ty = p.y + dy * 520;
    const sDir = normalize(tx - sx, ty - sy);
    world.projectiles.push({
      id: nextId(world, 'pr'),
      ownerId: p.id,
      kind: 'satellite_laser',
      x: sx + sDir.x * 12,
      y: sy + sDir.y * 12,
      vx: sDir.x * w.projectileSpeed,
      vy: sDir.y * w.projectileSpeed,
      radius: 5,
      damage: w.damage,
      knockback: w.knockback,
      ttl: 0.85,
      maxTtl: 0.85,
      hitIds: [],
      portalCooldown: 0,
      color: w.accent,
      angle: Math.atan2(sDir.y, sDir.x),
      originX: sx,
      originY: sy,
      weaponId: w.id,
    });
    return;
  }

  // --- TELESCOPE (STAR SHOT via object pool + Observation empowered single shot) ---
  if (w.id === 'telescope') {
    const empowered = (p.observationTimer ?? 0) > 0 && Boolean(p.observationEmpowered);
    if (empowered) {
      p.observationEmpowered = false;
    }
    const muzzleX = p.x + dx * 28;
    const muzzleY = p.y + dy * 28;
    const ttl = TELESCOPE_CONFIG.range / TELESCOPE_CONFIG.projectileSpeed;
    const proj = starShotPool.acquire({
      id: nextId(world, 'star'),
      ownerId: p.id,
      kind: 'star_shot',
      x: muzzleX,
      y: muzzleY,
      prevX: p.x,
      prevY: p.y,
      vx: dx * TELESCOPE_CONFIG.projectileSpeed,
      vy: dy * TELESCOPE_CONFIG.projectileSpeed,
      radius: empowered
        ? TELESCOPE_CONFIG.empoweredProjectileRadius
        : TELESCOPE_CONFIG.projectileRadius,
      damage: empowered ? TELESCOPE_CONFIG.empoweredDamage : TELESCOPE_CONFIG.damage,
      asteroidDamage: TELESCOPE_CONFIG.asteroidDamage,
      knockback: empowered ? TELESCOPE_CONFIG.knockback * 1.18 : TELESCOPE_CONFIG.knockback,
      ttl,
      maxTtl: ttl,
      hitIds: [],
      portalCooldown: 0,
      color: empowered ? TELESCOPE_CONFIG.colors.empoweredBolt : TELESCOPE_CONFIG.colors.boltEdge,
      angle: inp.aimAngle,
      originX: p.x,
      originY: p.y,
      weaponId: 'telescope',
      empowered,
      reflectionsLeft: TELESCOPE_CONFIG.maxReflections,
    });
    world.projectiles.push(proj);
    return;
  }

  const empoweredSolar = w.id === 'solar' && p.solarHeat >= 3;
  if (empoweredSolar) p.solarHeat = 0;

  const kindMap: Partial<Record<WeaponId, ProjectileState['kind']>> = {
    rocket: 'rocket',
    blackhole: 'gravity_orb',
    solar: empoweredSolar ? 'solar_empowered' : 'solar_bolt',
    crescent: 'crescent',
    wormhole: 'wormhole_orb',
    comet: 'comet_bolt',
    splitter: 'splitter_slash',
    white_hole: 'white_hole_orb',
  };

  const pKind = kindMap[w.id] ?? 'rocket';
  const dmg = empoweredSolar ? 18 : w.damage;
  const radius =
    w.id === 'crescent' || w.id === 'splitter'
      ? 14
      : w.id === 'rocket'
        ? 8
        : empoweredSolar
          ? 11
          : w.id === 'blackhole' || w.id === 'white_hole'
            ? 9
            : 7;
  const ttl = w.range / Math.max(100, w.projectileSpeed);

  world.projectiles.push({
    id: nextId(world, 'pr'),
    ownerId: p.id,
    kind: pKind,
    x: p.x + dx * 26,
    y: p.y + dy * 26,
    vx: dx * w.projectileSpeed,
    vy: dy * w.projectileSpeed,
    radius,
    damage: dmg,
    knockback: empoweredSolar ? 520 : w.knockback,
    ttl,
    maxTtl: ttl,
    returning: false,
    hitIds: [],
    portalCooldown: 0,
    color: empoweredSolar ? '#FFFBEB' : w.accent,
    angle: inp.aimAngle,
    originX: p.x,
    originY: p.y,
    weaponId: w.id,
  });
}

function fireWeaponSkill(
  world: WorldState,
  p: PlayerState,
  inp: InputState,
  events: SimEvent[]
) {
  const w = WEAPONS_BY_ID[p.weaponId];
  p.skillCooldown = world.config.mode === 'training' && world.config.trainingNoCooldown ? 0.5 : w.skillCooldown;
  p.skillMaxCooldown = w.skillCooldown;

  const dx = Math.cos(inp.aimAngle);
  const dy = Math.sin(inp.aimAngle);
  const targetDist = clamp(inp.aimDist || 260, 80, 480);
  const tx = p.x + dx * targetDist;
  const ty = p.y + dy * targetDist;

  events.push({ type: 'skill', x: p.x, y: p.y, vx: dx, vy: dy, weaponId: w.id, playerId: p.id, color: w.accent });

  if (w.id === 'rocket') {
    p.boostTimer = 1.5;
    detachPlayer(world, p, events, false);
    return;
  }
  if (w.id === 'blackhole') {
    world.fields.push({
      id: nextId(world, 'sing'),
      kind: 'singularity',
      ownerId: p.id,
      x: tx,
      y: ty,
      radius: 265,
      strength: 560,
      damage: 4,
      ttl: 3.0,
      maxTtl: 3.0,
      color: '#A78BFA',
    });
    return;
  }
  if (w.id === 'solar') {
    triggerShockwave(world, p, p.x, p.y, 200, 20, 620, '#FB923C', events);
    return;
  }
  if (w.id === 'crescent') {
    let bestAst: AsteroidState | null = null;
    let bestD = Infinity;
    for (const ast of world.asteroids) {
      if (ast.kind === 'meteor') continue;
      const d = Math.hypot(ast.x - tx, ast.y - ty);
      if (d < bestD) {
        bestD = d;
        bestAst = ast;
      }
    }
    if (bestAst) {
      world.projectiles.push({
        id: nextId(world, 'orb'),
        ownerId: p.id,
        kind: 'crescent',
        x: bestAst.x + (bestAst.radius + 46),
        y: bestAst.y,
        vx: 0,
        vy: 0,
        radius: 16,
        damage: 9,
        knockback: 320,
        ttl: 4.0,
        maxTtl: 4.0,
        hitIds: [],
        portalCooldown: 0,
        color: '#FACC15',
        angle: 0,
        orbitAsteroidId: bestAst.id,
        orbitAngle: Math.atan2(p.y - bestAst.y, p.x - bestAst.x),
        orbitDir: 1,
      });
    }
    return;
  }
  if (w.id === 'meteor') {
    p.meteorChargeTimer = 0.65;
    p.meteorDashDirX = dx;
    p.meteorDashDirY = dy;
    detachPlayer(world, p, events, false);
    return;
  }
  if (w.id === 'satellite') {
    let bestAst: AsteroidState | null = null;
    let bestD = Infinity;
    for (const ast of world.asteroids) {
      const d = Math.hypot(ast.x - tx, ast.y - ty);
      if (d < bestD) {
        bestD = d;
        bestAst = ast;
      }
    }
    if (bestAst) {
      p.satTargetAsteroidId = bestAst.id;
      p.satControlTimer = 5.0;
    }
    return;
  }
  if (w.id === 'wormhole') {
    const ax = p.x + dx * 68;
    const ay = p.y + dy * 68;
    const bx = p.x + dx * Math.min(440, Math.max(220, targetDist));
    const by = p.y + dy * Math.min(440, Math.max(220, targetDist));
    world.portals = world.portals.filter((pt) => pt.ownerId !== p.id);
    world.portals.push({
      id: nextId(world, 'pt'),
      ownerId: p.id,
      ax,
      ay,
      anx: dx,
      any: dy,
      bx,
      by,
      bnx: dx,
      bny: dy,
      radius: 34,
      ttl: 8.0,
      maxTtl: 8.0,
    });
    return;
  }
  if (w.id === 'comet') {
    p.cometDashTimer = 0.55;
    detachPlayer(world, p, events, false);
    return;
  }
  // --- v1.1 Skills ---
  if (w.id === 'space_bat') {
    p.batSwingTimer = 0.3;
    p.batSwingAngle = inp.aimAngle;
    const swingX = p.x + dx * 62;
    const swingY = p.y + dy * 62;
    for (const ast of [...world.asteroids]) {
      if (Math.hypot(ast.x - swingX, ast.y - swingY) < ast.radius + 88) {
        launchAsteroid(ast, p.id, dx, dy, 1080, true, world);
        events.push({ type: 'explosion', x: ast.x, y: ast.y, radius: 68, color: '#FDE047' });
      }
    }
    return;
  }
  if (w.id === 'gravity_hand') {
    if (p.grabbedAsteroidId) {
      const ast = world.asteroids.find((a) => a.id === p.grabbedAsteroidId);
      if (ast) {
        launchAsteroid(ast, p.id, dx, dy, 960, false, world);
      }
      p.grabbedAsteroidId = null;
    } else {
      // Grab & immediately flick nearest small meteor
      const near = world.asteroids.find(
        (a) => (a.knockable || a.kind === 'meteor' || a.isFragment) && Math.hypot(a.x - p.x, a.y - p.y) < 380
      );
      if (near) launchAsteroid(near, p.id, dx, dy, 880, false, world);
    }
    return;
  }
  if (w.id === 'orbit') {
    p.orbitReleaseQueue = p.orbitingMeteorIds?.length ?? 0;
    p.orbitReleaseTimer = 0;
    return;
  }
  if (w.id === 'splitter') {
    // Fragment burst: shatter target breakable/small rock into fan of shards!
    let best: AsteroidState | null = null;
    let bestD = 320;
    for (const ast of world.asteroids) {
      if (!ast.breakable || ast.kind === 'unbreakable') continue;
      const d = Math.hypot(ast.x - tx, ast.y - ty);
      if (d < bestD + ast.radius) {
        bestD = d;
        best = ast;
      }
    }
    if (best) {
      damageAsteroid(world, best, best.hp + 10, events, p, { x: dx, y: dy }, 2);
    }
    return;
  }
  if (w.id === 'white_hole') {
    world.fields.push({
      id: nextId(world, 'rep'),
      kind: 'repulsion_field',
      ownerId: p.id,
      x: p.x,
      y: p.y,
      radius: 280,
      strength: 620,
      damage: 0,
      ttl: 2.0,
      maxTtl: 2.0,
      color: '#BAE6FD',
    });
    events.push({ type: 'explosion', x: p.x, y: p.y, radius: 120, color: '#BAE6FD' });
    return;
  }
  if (w.id === 'telescope') {
    p.observationTimer = TELESCOPE_CONFIG.observationDuration;
    p.observationEmpowered = true;
    return;
  }
}

function triggerShockwave(
  world: WorldState,
  owner: PlayerState,
  x: number,
  y: number,
  radius: number,
  damage: number,
  knockback: number,
  color: string,
  events: SimEvent[]
) {
  world.fields.push({
    id: nextId(world, 'sw'),
    kind: owner.weaponId === 'solar' ? 'solar_flare' : 'shockwave',
    ownerId: owner.id,
    x,
    y,
    radius,
    strength: knockback,
    damage,
    ttl: 0.36,
    maxTtl: 0.36,
    color,
  });
  events.push({ type: 'explosion', x, y, radius, color });

  for (const other of world.players) {
    if (other.id === owner.id || other.respawnTimer > 0 || other.eliminated) continue;
    const dx = other.x - x;
    const dy = other.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist < radius) {
      const dir = dist > 1 ? { x: dx / dist, y: dy / dist } : { x: 0, y: -1 };
      const scale = 1 - (dist / radius) * 0.4;
      applyDamageAndKnockback(
        world,
        other,
        owner.id,
        damage * scale,
        dir.x * knockback * scale,
        dir.y * knockback * scale,
        events,
        { ragdoll: 'full', detach: true }
      );
    }
  }

  for (const ast of [...world.asteroids]) {
    const dx = ast.x - x;
    const dy = ast.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist < radius + ast.radius) {
      const dir = dist > 1 ? { x: dx / dist, y: dy / dist } : { x: 1, y: 0 };
      const scale = Math.max(0.35, 1 - dist / (radius + ast.radius));
      launchAsteroid(ast, owner.id, dir.x, dir.y, Math.max(420, knockback * 0.9) * scale, false, world);
      damageAsteroid(world, ast, 28 * scale, events, owner, dir);
    }
  }
}

function updateSatellite(
  world: WorldState,
  p: PlayerState,
  dt: number,
  events: SimEvent[],
  allowFire: boolean
) {
  if (p.weaponId !== 'satellite') return;
  p.satOrbitAngle += dt * 2.2;
  p.satAutoFireCooldown = Math.max(0, p.satAutoFireCooldown - dt);

  if (p.satControlTimer > 0 && p.satTargetAsteroidId) {
    p.satControlTimer -= dt;
    const ast = world.asteroids.find((a) => a.id === p.satTargetAsteroidId);
    if (ast) {
      const tx = ast.x + Math.cos(p.satOrbitAngle * 1.15) * (ast.radius + 48);
      const ty = ast.y + Math.sin(p.satOrbitAngle * 1.15) * (ast.radius + 48);
      p.satX += (tx - p.satX) * Math.min(1, dt * 8);
      p.satY += (ty - p.satY) * Math.min(1, dt * 8);

      if (allowFire && p.satAutoFireCooldown <= 0) {
        let closestEnemy: PlayerState | null = null;
        let bestD = 380;
        for (const e of world.players) {
          if (e.id === p.id || e.respawnTimer > 0 || e.eliminated) continue;
          const d = Math.hypot(e.x - p.satX, e.y - p.satY);
          if (d < bestD) {
            bestD = d;
            closestEnemy = e;
          }
        }
        if (closestEnemy) {
          const dir = normalize(closestEnemy.x - p.satX, closestEnemy.y - p.satY);
          world.projectiles.push({
            id: nextId(world, 'sl'),
            ownerId: p.id,
            kind: 'satellite_laser',
            x: p.satX,
            y: p.satY,
            vx: dir.x * 1080,
            vy: dir.y * 1080,
            radius: 5,
            damage: 5,
            knockback: 140,
            ttl: 0.55,
            maxTtl: 0.55,
            hitIds: [],
            portalCooldown: 0,
            color: '#34D399',
            angle: Math.atan2(dir.y, dir.x),
          });
          p.satAutoFireCooldown = 0.45;
          events.push({ type: 'shoot', x: p.satX, y: p.satY, weaponId: 'satellite', playerId: p.id, color: '#34D399' });
        }
      }
      return;
    } else {
      p.satControlTimer = 0;
    }
  }

  const tx = p.x + Math.cos(p.satOrbitAngle) * 44;
  const ty = p.y + Math.sin(p.satOrbitAngle) * 44;
  p.satX += (tx - p.satX) * Math.min(1, dt * 10);
  p.satY += (ty - p.satY) * Math.min(1, dt * 10);
}

function updateProjectiles(world: WorldState, dt: number, events: SimEvent[]) {
  const magnets = world.asteroids.filter((a) => a.kind === 'magnet');

  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const pr = world.projectiles[i];
    pr.ttl -= dt;
    pr.portalCooldown = Math.max(0, pr.portalCooldown - dt);

    if (pr.ttl <= 0) {
      if (pr.kind === 'star_shot') starShotPool.release(pr);
      world.projectiles.splice(i, 1);
      continue;
    }

    // Magnet subtly curves rockets & metal projectiles
    if (magnets.length > 0 && (pr.kind === 'rocket' || pr.kind === 'satellite_laser')) {
      for (const mag of magnets) {
        const dx = mag.x - pr.x;
        const dy = mag.y - pr.y;
        const d = Math.hypot(dx, dy);
        if (d > mag.radius && d < (mag.magnetRadius ?? 280)) {
          pr.vx += (dx / d) * SPECIAL_ASTEROID_CONFIG.magnetProjectilePull * dt;
          pr.vy += (dy / d) * SPECIAL_ASTEROID_CONFIG.magnetProjectilePull * dt;
        }
      }
    }

    if (pr.orbitAsteroidId) {
      const ast = world.asteroids.find((a) => a.id === pr.orbitAsteroidId);
      if (!ast) {
        world.projectiles.splice(i, 1);
        continue;
      }
      pr.orbitAngle = (pr.orbitAngle ?? 0) + (pr.orbitDir ?? 1) * 4.4 * dt;
      pr.x = ast.x + Math.cos(pr.orbitAngle) * (ast.radius + 46);
      pr.y = ast.y + Math.sin(pr.orbitAngle) * (ast.radius + 46);
      pr.angle += 14 * dt;

      for (const p of world.players) {
        if (p.id === pr.ownerId || p.respawnTimer > 0 || p.eliminated) continue;
        if (Math.hypot(p.x - pr.x, p.y - pr.y) < pr.radius + PLAYER_RADIUS) {
          if (!pr.hitIds.includes(p.id) || world.tick % 24 === 0) {
            const dir = normalize(p.x - ast.x, p.y - ast.y);
            applyDamageAndKnockback(world, p, pr.ownerId, pr.damage, dir.x * pr.knockback, dir.y * pr.knockback, events, {
              ragdoll: 'stumble',
            });
            pr.hitIds.push(p.id);
          }
        }
      }
      continue;
    }

    if (pr.kind === 'crescent') {
      const owner = world.players.find((p) => p.id === pr.ownerId);
      pr.angle += 16 * dt;
      if (!pr.returning && pr.ttl < pr.maxTtl * 0.52) {
        pr.returning = true;
        pr.hitIds = [];
      }
      if (pr.returning && owner) {
        const dir = normalize(owner.x - pr.x, owner.y - pr.y);
        pr.vx = dir.x * 760;
        pr.vy = dir.y * 760;
        if (Math.hypot(owner.x - pr.x, owner.y - pr.y) < 30) {
          owner.vx += dir.x * -140;
          owner.vy += dir.y * -140;
          owner.portalBoostTimer = Math.max(owner.portalBoostTimer, 0.75);
          events.push({ type: 'catch', x: owner.x, y: owner.y, playerId: owner.id, color: '#FACC15' });
          world.projectiles.splice(i, 1);
          continue;
        }
      }
    }

    const prevX = pr.x;
    const prevY = pr.y;
    pr.prevX = prevX;
    pr.prevY = prevY;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    if (pr.kind !== 'crescent') {
      pr.angle = Math.atan2(pr.vy, pr.vx);
    }

    if (pr.portalCooldown <= 0) {
      for (const pt of world.portals) {
        const spd = Math.hypot(pr.vx, pr.vy);
        if (Math.hypot(pr.x - pt.ax, pr.y - pt.ay) < pt.radius) {
          pr.x = pt.bx + pt.bnx * (pt.radius + 8);
          pr.y = pt.by + pt.bny * (pt.radius + 8);
          pr.prevX = pr.x;
          pr.prevY = pr.y;
          pr.vx = pt.bnx * spd;
          pr.vy = pt.bny * spd;
          pr.portalCooldown = 0.45;
          events.push({ type: 'portal', x: pt.bx, y: pt.by, color: '#F472B6' });
          break;
        } else if (Math.hypot(pr.x - pt.bx, pr.y - pt.by) < pt.radius) {
          pr.x = pt.ax - pt.anx * (pt.radius + 8);
          pr.y = pt.ay - pt.any * (pt.radius + 8);
          pr.prevX = pr.x;
          pr.prevY = pr.y;
          pr.vx = -pt.anx * spd;
          pr.vy = -pt.any * spd;
          pr.portalCooldown = 0.45;
          events.push({ type: 'portal', x: pt.ax, y: pt.ay, color: '#F472B6' });
          break;
        }
      }
    }

    // High-speed swept segment collision (anti-tunneling) for STAR SHOT and fast bolts
    const stepLen = Math.hypot(pr.x - prevX, pr.y - prevY);
    if (pr.kind === 'star_shot' || stepLen > pr.radius * 2.2) {
      let earliestPlayer: { p: PlayerState; t: number; x: number; y: number } | null = null;
      for (const p of world.players) {
        if (p.id === pr.ownerId || p.respawnTimer > 0 || p.eliminated) continue;
        if (pr.hitIds.includes(p.id)) continue;
        const segP = segmentCircleIntersect(
          prevX,
          prevY,
          pr.x,
          pr.y,
          p.x,
          p.y,
          pr.radius + PLAYER_RADIUS
        );
        if (segP.hit && (!earliestPlayer || segP.t < earliestPlayer.t)) {
          earliestPlayer = { p, t: segP.t, x: segP.x, y: segP.y };
        }
      }

      let earliestAst: {
        ast: AsteroidState;
        t: number;
        x: number;
        y: number;
        nx: number;
        ny: number;
      } | null = null;
      for (const ast of world.asteroids) {
        const segA = segmentVsAsteroid(prevX, prevY, pr.x, pr.y, ast, pr.radius);
        if (segA.hit && (!earliestAst || segA.t < earliestAst.t)) {
          earliestAst = { ast, t: segA.t, x: segA.x, y: segA.y, nx: segA.nx, ny: segA.ny };
        }
      }

      // Resolve whichever object is hit FIRST along the segment
      if (earliestPlayer && (!earliestAst || earliestPlayer.t <= earliestAst.t)) {
        const dir = normalize(pr.vx, pr.vy);
        const origX = pr.originX ?? prevX;
        const origY = pr.originY ?? prevY;
        const shotDist = Math.hypot(earliestPlayer.x - origX, earliestPlayer.y - origY);
        const finalDmg =
          pr.kind === 'star_shot'
            ? computeStarShotDamage(shotDist, Boolean(pr.empowered))
            : pr.damage;
        applyDamageAndKnockback(
          world,
          earliestPlayer.p,
          pr.ownerId,
          finalDmg,
          dir.x * pr.knockback,
          dir.y * pr.knockback,
          events,
          {
            isSlow: pr.kind === 'comet_bolt',
            isSolarHit: pr.kind === 'solar_bolt',
            ragdoll:
              pr.kind === 'star_shot'
                ? pr.empowered || finalDmg >= 23
                  ? 'full'
                  : 'stumble'
                : pr.kind === 'rocket' ||
                    pr.kind === 'solar_empowered' ||
                    pr.kind === 'white_hole_orb'
                  ? 'full'
                  : 'stumble',
            detach:
              pr.kind === 'star_shot' ||
              pr.kind === 'rocket' ||
              pr.kind === 'gravity_orb' ||
              pr.kind === 'solar_empowered' ||
              pr.kind === 'white_hole_orb',
            weaponId: pr.weaponId ?? ownerWeaponFallback(pr.kind),
            originX: origX,
            originY: origY,
          }
        );
        if (pr.kind === 'star_shot') {
          events.push({
            type: 'explosion',
            x: earliestPlayer.x,
            y: earliestPlayer.y,
            radius: pr.empowered ? 54 : 36,
            color: pr.empowered ? TELESCOPE_CONFIG.colors.empoweredBolt : TELESCOPE_CONFIG.colors.boltCore,
          });
          starShotPool.release(pr);
        } else if (pr.kind === 'rocket' || pr.kind === 'solar_empowered') {
          events.push({ type: 'explosion', x: earliestPlayer.x, y: earliestPlayer.y, radius: 52, color: pr.color });
        }
        world.projectiles.splice(i, 1);
        continue;
      }

      if (earliestAst) {
        const hitDir = normalize(pr.vx, pr.vy);
        const owner = world.players.find((pl) => pl.id === pr.ownerId) ?? null;
        const astMat = earliestAst.ast.material ?? 'rock';
        const launchImpulse =
          pr.kind === 'star_shot'
            ? TELESCOPE_CONFIG.asteroidLaunchImpulse
            : pr.kind === 'rocket'
              ? 560
              : pr.kind === 'solar_empowered'
                ? 520
                : pr.kind === 'white_hole_orb'
                  ? 640
                  : 380;
        launchAsteroid(
          earliestAst.ast,
          pr.ownerId,
          hitDir.x,
          hitDir.y,
          launchImpulse,
          false,
          world,
          earliestAst.x,
          earliestAst.y,
          pr.weaponId ?? ownerWeaponFallback(pr.kind)
        );
        if (astMat === 'uranium' && !earliestAst.ast.uraniumFuse) {
          earliestAst.ast.uraniumFuse = URANIUM_CONFIG.warnDuration;
          earliestAst.ast.uraniumChainDepth = 0;
          events.push({ type: 'uranium_warn', x: earliestAst.ast.x, y: earliestAst.ast.y, color: '#4ADE80' });
        }
        const isEnergyBolt =
          pr.kind === 'star_shot' ||
          pr.kind === 'solar_bolt' ||
          pr.kind === 'solar_empowered' ||
          pr.kind === 'satellite_laser' ||
          pr.kind === 'comet_bolt' ||
          pr.kind === 'white_hole_orb' ||
          pr.kind === 'gravity_orb';
        const refLeft = pr.reflectionsLeft ?? (isEnergyBolt ? MATERIALS.crystal.maxReflections : 0);
        if (MATERIALS[astMat].reflectEnergy && isEnergyBolt && refLeft > 0) {
          const ref = reflectVector(pr.vx, pr.vy, earliestAst.nx, earliestAst.ny);
          pr.vx = ref.x;
          pr.vy = ref.y;
          pr.x = earliestAst.x + earliestAst.nx * (pr.radius + 5);
          pr.y = earliestAst.y + earliestAst.ny * (pr.radius + 5);
          pr.prevX = pr.x;
          pr.prevY = pr.y;
          pr.reflectionsLeft = refLeft - 1;
          pr.hitIds = [];
          events.push({ type: 'reflect', x: earliestAst.x, y: earliestAst.y, color: '#C4B5FD' });
          damageAsteroid(
            world,
            earliestAst.ast,
            pr.kind === 'star_shot' ? (pr.asteroidDamage ?? TELESCOPE_CONFIG.asteroidDamage) * 0.6 : pr.damage * 0.45,
            events,
            owner,
            hitDir
          );
          continue;
        }
        const rockDmg =
          pr.kind === 'star_shot'
            ? (pr.asteroidDamage ?? TELESCOPE_CONFIG.asteroidDamage)
            : pr.kind === 'splitter_slash'
              ? pr.damage * 2.2
              : pr.damage * 1.65;
        // v1.4 Check if projectile directly hit a mounted device on this asteroid
        if (world.devices && world.devices.length > 0) {
          const hitShield = absorbDamageWithAsteroidShields(world, earliestAst.ast, rockDmg, events);
          if (hitShield > 0) {
            let hitDev = false;
            for (const d of [...world.devices]) {
              if (d.asteroidId !== earliestAst.ast.id) continue;
              const wt = getDeviceWorldTransform(earliestAst.ast, d);
              if (Math.hypot(earliestAst.x - wt.x, earliestAst.y - wt.y) <= DEVICES_BY_TYPE[d.type].radius + pr.radius + 10) {
                damageDevice(world, d, hitShield, events);
                hitDev = true;
                break;
              }
            }
            if (!hitDev) {
              damageAsteroid(world, earliestAst.ast, hitShield, events, owner, hitDir);
            }
          }
        } else {
          damageAsteroid(world, earliestAst.ast, rockDmg, events, owner, hitDir);
        }
        if (pr.kind === 'star_shot') {
          events.push({
            type: 'explosion',
            x: earliestAst.x,
            y: earliestAst.y,
            radius: pr.empowered ? 48 : 34,
            color: TELESCOPE_CONFIG.colors.boltCore,
          });
          starShotPool.release(pr);
        }
        world.projectiles.splice(i, 1);
        continue;
      }

      if (pr.kind === 'star_shot') continue;
    }

    let removed = false;
    for (const p of world.players) {
      if (p.id === pr.ownerId || p.respawnTimer > 0 || p.eliminated) continue;
      if (pr.hitIds.includes(p.id)) continue;
      if (Math.hypot(p.x - pr.x, p.y - pr.y) < pr.radius + PLAYER_RADIUS) {
        const dir = normalize(pr.vx, pr.vy);
        applyDamageAndKnockback(
          world,
          p,
          pr.ownerId,
          pr.damage,
          dir.x * pr.knockback,
          dir.y * pr.knockback,
          events,
          {
            isSlow: pr.kind === 'comet_bolt',
            isSolarHit: pr.kind === 'solar_bolt',
            ragdoll: pr.kind === 'rocket' || pr.kind === 'solar_empowered' || pr.kind === 'white_hole_orb' ? 'full' : 'stumble',
            detach: pr.kind === 'rocket' || pr.kind === 'gravity_orb' || pr.kind === 'solar_empowered' || pr.kind === 'white_hole_orb',
            weaponId: pr.weaponId ?? (ownerWeaponFallback(pr.kind)),
            originX: pr.originX ?? pr.x,
            originY: pr.originY ?? pr.y,
          }
        );

        if (pr.kind === 'rocket' || pr.kind === 'solar_empowered') {
          events.push({ type: 'explosion', x: pr.x, y: pr.y, radius: 52, color: pr.color });
        }

        if (pr.kind === 'crescent') {
          pr.hitIds.push(p.id);
        } else {
          world.projectiles.splice(i, 1);
          removed = true;
          break;
        }
      }
    }
    if (removed) continue;

    // Asteroid collision (torque impulse at hit point + CRYSTAL energy reflection + uranium warning!)
    const col = resolveCircleVsAsteroids(pr.x, pr.y, pr.radius, world.asteroids);
    if (col.hit && col.asteroid) {
      const hitDir = normalize(pr.vx, pr.vy);
      const owner = world.players.find((pl) => pl.id === pr.ownerId) ?? null;
      const astMat = col.asteroid.material ?? 'rock';
      const launchImpulse =
        pr.kind === 'rocket'
          ? 560
          : pr.kind === 'solar_empowered'
            ? 520
            : pr.kind === 'white_hole_orb'
              ? 640
              : pr.kind === 'gravity_orb'
                ? -260
                : pr.kind === 'crescent'
                  ? 280
                  : pr.kind === 'satellite_laser'
                    ? 180
                    : 380;
      launchAsteroid(col.asteroid, pr.ownerId, hitDir.x, hitDir.y, launchImpulse, false, world, pr.x, pr.y, pr.weaponId ?? ownerWeaponFallback(pr.kind));

      // Uranium hit starts warning pulse glow before chain explosion
      if (astMat === 'uranium' && !col.asteroid.uraniumFuse) {
        col.asteroid.uraniumFuse = URANIUM_CONFIG.warnDuration;
        col.asteroid.uraniumChainDepth = 0;
        events.push({ type: 'uranium_warn', x: col.asteroid.x, y: col.asteroid.y, color: '#4ADE80' });
      }

      // Crystal reflects energy bolts cleanly along exact polygon surface normal!
      const isEnergyBolt =
        pr.kind === 'solar_bolt' ||
        pr.kind === 'solar_empowered' ||
        pr.kind === 'satellite_laser' ||
        pr.kind === 'comet_bolt' ||
        pr.kind === 'white_hole_orb' ||
        pr.kind === 'gravity_orb';
      const maxRef = MATERIALS.crystal.maxReflections;
      const refLeft = pr.reflectionsLeft ?? (isEnergyBolt ? maxRef : 0);
      if (MATERIALS[astMat].reflectEnergy && isEnergyBolt && refLeft > 0) {
        const ref = reflectVector(pr.vx, pr.vy, col.nx, col.ny);
        pr.vx = ref.x;
        pr.vy = ref.y;
        pr.x = col.x + col.nx * (pr.radius + 4);
        pr.y = col.y + col.ny * (pr.radius + 4);
        pr.reflectionsLeft = refLeft - 1;
        pr.hitIds = [];
        events.push({ type: 'reflect', x: col.x, y: col.y, color: '#C4B5FD' });
        damageAsteroid(world, col.asteroid, pr.damage * 0.45, events, owner, hitDir);
        continue;
      }

      if (pr.kind === 'crescent') {
        damageAsteroid(world, col.asteroid, pr.damage * 1.4, events, owner, hitDir);
        pr.returning = true;
        pr.hitIds = [];
      } else {
        const rockDmg = pr.kind === 'splitter_slash' ? pr.damage * 2.2 : pr.damage * 1.65;
        if (world.devices && world.devices.length > 0) {
          const hitShield = absorbDamageWithAsteroidShields(world, col.asteroid, rockDmg, events);
          if (hitShield > 0) {
            let hitDev = false;
            for (const d of [...world.devices]) {
              if (d.asteroidId !== col.asteroid.id) continue;
              const wt = getDeviceWorldTransform(col.asteroid, d);
              if (Math.hypot(col.x - wt.x, col.y - wt.y) <= DEVICES_BY_TYPE[d.type].radius + pr.radius + 10) {
                damageDevice(world, d, hitShield, events);
                hitDev = true;
                break;
              }
            }
            if (!hitDev) {
              damageAsteroid(world, col.asteroid, hitShield, events, owner, hitDir);
            }
          }
        } else {
          damageAsteroid(world, col.asteroid, rockDmg, events, owner, hitDir);
        }

        if (pr.kind === 'rocket' || pr.kind === 'solar_empowered' || pr.kind === 'white_hole_orb') {
          events.push({ type: 'explosion', x: pr.x, y: pr.y, radius: 46, color: pr.color });
          for (const ast of [...world.asteroids]) {
            if (ast.id === col.asteroid.id) continue;
            const d = Math.hypot(ast.x - pr.x, ast.y - pr.y);
            if (d < 130) {
              const bDir = normalize(ast.x - pr.x, ast.y - pr.y);
              launchAsteroid(ast, pr.ownerId, bDir.x, bDir.y, 440 * (1 - d / 150), false, world, pr.x, pr.y);
              damageAsteroid(world, ast, 18 * (1 - d / 150), events, owner, bDir);
            }
          }
          for (const p of world.players) {
            if (p.respawnTimer > 0 || p.eliminated) continue;
            const d = Math.hypot(p.x - pr.x, p.y - pr.y);
            if (d < 64 && p.id !== pr.ownerId) {
              const dir = normalize(p.x - pr.x, p.y - pr.y);
              applyDamageAndKnockback(world, p, pr.ownerId, 6, dir.x * 320, dir.y * 320, events, {
                ragdoll: 'stumble',
                weaponId: pr.weaponId ?? ownerWeaponFallback(pr.kind),
                originX: pr.originX ?? pr.x,
                originY: pr.originY ?? pr.y,
              });
            }
          }
        }
        world.projectiles.splice(i, 1);
      }
    }
  }
}

function ownerWeaponFallback(kind: ProjectileState['kind']): WeaponId {
  switch (kind) {
    case 'rocket': return 'rocket';
    case 'gravity_orb': return 'blackhole';
    case 'solar_bolt':
    case 'solar_empowered': return 'solar';
    case 'crescent': return 'crescent';
    case 'satellite_laser': return 'satellite';
    case 'wormhole_orb': return 'wormhole';
    case 'comet_bolt': return 'comet';
    case 'splitter_slash': return 'splitter';
    case 'white_hole_orb': return 'white_hole';
    case 'star_shot': return 'telescope';
  }
}

function checkPortalTeleportPlayer(world: WorldState, p: PlayerState, events: SimEvent[]) {
  if (p.portalCooldown > 0) return;
  for (const pt of world.portals) {
    const spd = Math.max(260, Math.hypot(p.vx, p.vy));
    if (Math.hypot(p.x - pt.ax, p.y - pt.ay) < pt.radius + 8) {
      exitOrbit(world, p, events, false);
      detachPlayer(world, p, events, false);
      p.x = pt.bx + pt.bnx * (pt.radius + 22);
      p.y = pt.by + pt.bny * (pt.radius + 22);
      p.vx = pt.bnx * spd;
      p.vy = pt.bny * spd;
      p.portalCooldown = 0.65;
      if (p.weaponId === 'wormhole') p.portalBoostTimer = 2.0;
      events.push({ type: 'portal', x: pt.bx, y: pt.by, playerId: p.id, color: '#F472B6' });
      return;
    }
    if (Math.hypot(p.x - pt.bx, p.y - pt.by) < pt.radius + 8) {
      exitOrbit(world, p, events, false);
      detachPlayer(world, p, events, false);
      p.x = pt.ax - pt.anx * (pt.radius + 22);
      p.y = pt.ay - pt.any * (pt.radius + 22);
      p.vx = -pt.anx * spd;
      p.vy = -pt.any * spd;
      p.portalCooldown = 0.65;
      if (p.weaponId === 'wormhole') p.portalBoostTimer = 2.0;
      events.push({ type: 'portal', x: pt.ax, y: pt.ay, playerId: p.id, color: '#F472B6' });
      return;
    }
  }
}

function checkOutOfBounds(world: WorldState, p: PlayerState, events: SimEvent[]) {
  const dist = Math.hypot(p.x, p.y);
  // Track LAST HOPE window when player escapes near-boundary danger
  if (dist > world.boundsRadius * 0.85) {
    p.nearOutOfBoundsFlag = true;
    p.lastOutOfBoundsRescueAt = world.timeElapsed;
  } else {
    p.nearOutOfBoundsFlag = false;
  }

  if (dist > world.boundsRadius) {
    if (
      world.config.mode === 'training' ||
      world.config.mode === 'tutorial' ||
      (world.config.mode === 'sandbox' && world.config.sandboxOutOfBounds === false)
    ) {
      const dir = normalize(-p.x, -p.y);
      p.x = -dir.x * (world.boundsRadius - 80);
      p.y = -dir.y * (world.boundsRadius - 80);
      p.vx = dir.x * 380;
      p.vy = dir.y * 380;
      return;
    }
    handleKO(world, p, p.lastAttackerId, events);
  }
}

export function getPlayerRanks(
  players: Array<
    Pick<
      PlayerState,
      'id' | 'eliminated' | 'lives' | 'kos' | 'deaths' | 'damageDealt' | 'checkpointIndex'
    >
  >,
  mode: MatchConfig['mode']
): Map<string, number> {
  const sorted = [...players].sort((a, b) => {
    if (mode === 'orbit_race') {
      return (b.checkpointIndex ?? 0) - (a.checkpointIndex ?? 0);
    }
    if (mode === 'survival') {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (b.lives !== a.lives) return b.lives - a.lives;
      return b.kos - a.kos;
    }
    if (b.kos !== a.kos) return b.kos - a.kos;
    if (a.deaths !== b.deaths) return a.deaths - b.deaths;
    return b.damageDealt - a.damageDealt;
  });
  const map = new Map<string, number>();
  sorted.forEach((p, idx) => map.set(p.id, idx + 1));
  return map;
}
