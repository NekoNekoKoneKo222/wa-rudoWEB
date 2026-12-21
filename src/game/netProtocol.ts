import {
  AsteroidDevice,
  AsteroidState,
  DeviceCapsuleState,
  DeviceGravityMode,
  DeviceGyroMode,
  DeviceType,
  DisasterKind,
  HazardField,
  MoveState,
  PlayerState,
  PortalPair,
  ProjectileKind,
  ProjectileState,
  StarLight,
  SupplyItemState,
  SupplyItemType,
  WorldState,
} from './types';

const DEVICE_TYPES: DeviceType[] = [
  'thruster',
  'gyroscope',
  'control_core',
  'shield_generator',
  'gravity_generator',
  'tractor_beam',
  'energy_core',
  'repair_module',
];
const GRAVITY_MODES: DeviceGravityMode[] = ['attract', 'repel', 'off'];
const GYRO_MODES: DeviceGyroMode[] = ['stabilize', 'cw', 'ccw', 'stop'];

/** [id, typeIdx, astId, ownerId, lx, ly, lAng, hp, maxHp, flags, fuel, energy, shield, modeIdx, tractorTargetId] */
export type CompactDevice = [
  string,
  number,
  string,
  string | null,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  string | null,
];

/** [id, typeIdx, x, y, ang, ttl] */
export type CompactDeviceCapsule = [string, number, number, number, number, number];

// Player boolean flag bitmask
export const PF_ADHESION = 1 << 0;
export const PF_GROUNDED = 1 << 1;
export const PF_ELIMINATED = 1 << 2;
export const PF_CONNECTED = 1 << 3;
export const PF_RAG_FULL = 1 << 4;
export const PF_RAG_STUMBLE = 1 << 5;
export const PF_BOOST = 1 << 6;
export const PF_COMET_DASH = 1 << 7;
export const PF_METEOR_CHARGE = 1 << 8;
export const PF_HIT_FLASH = 1 << 9;
export const PF_INVULN = 1 << 10;
export const PF_SHIELD = 1 << 11;
export const PF_IN_SHADOW = 1 << 12;
export const PF_IN_STAR_HEAT = 1 << 13;
export const PF_ATTACHED_INNER = 1 << 14;
export const PF_INVINCIBLE = 1 << 15;
export const PF_OBSERVATION = 1 << 16;
export const PF_OBS_EMPOWERED = 1 << 17;

const MOVE_STATES: MoveState[] = ['ATTACHED', 'FREE_SPACE', 'ORBITING', 'RAGDOLL', 'RESPAWNING'];

const PROJ_KINDS: ProjectileKind[] = [
  'rocket',
  'gravity_orb',
  'solar_bolt',
  'solar_empowered',
  'crescent',
  'satellite_laser',
  'wormhole_orb',
  'comet_bolt',
  'splitter_slash',
  'white_hole_orb',
  'star_shot',
];

const FIELD_KINDS: HazardField['kind'][] = [
  'singularity',
  'disaster_black_hole',
  'solar_flare',
  'ice_trail',
  'shockwave',
  'repulsion_field',
  'gravity_shift',
  'space_freeze',
  'event_horizon',
  'uranium_blast',
];

const SUPPLY_TYPES: SupplyItemType[] = [
  'medkit',
  'fuel_tank',
  'gravity_battery',
  'coolant',
  'space_shield',
  'mass_capsule',
  'light_capsule',
  'observation_data',
];

/** [id, x, y, vx, vy, angle, omega, hp, launchTimer, launchedById, frozen, uraniumFuse, chainCount] */
export type CompactAsteroid = [
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  string | null,
  number,
  number,
  number,
];

/** [id, typeIdx, x, y, vx, vy, angle, ttl, warningTimer] */
export type CompactSupplyItem = [
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/**
 * [id, x, y, vx, vy, angle, aimAngle, hp, flags, kos, deaths, lives, dmg,
 *  respawnT, skillCD, dashCD, solarHeat, attId, edgeIdx, edgeDist, nx, ny,
 *  ragTimer, ragSpin, satX, satY, hammerT, hammerAng, walkPhase, lastSeq,
 *  moveStateIdx, orbitAstId, orbitR, orbitDir, orbitSpeed, orbitAng,
 *  checkpointIdx, grabbedAstId, batSwingT, batSwingAng, emThrusterCD, buffs]
 */
export type CompactPlayer = [
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  string | null,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  string | null,
  number,
  number,
  number,
  number,
  number,
  string | null,
  number,
  number,
  number,
  Array<[number, number]>,
  number,
];

/** [id, ownerId, kindIdx, x, y, vx, vy, r, ang, color, ret, emp] */
export type CompactProjectile = [
  string,
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  string,
  number,
  number,
];

/** [id, kindIdx, x, y, r, ttl, maxTtl, color] */
export type CompactField = [string, number, number, number, number, number, number, string];

/** [id, ownerId, ax, ay, anx, any, bx, by, bnx, bny, r, ttl, maxTtl] */
export type CompactPortal = [
  string,
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface WorldDeltaPacket {
  t: number; // tick
  te: number; // timeElapsed
  tr: number; // timeRemaining
  ph: 'COUNTDOWN' | 'PLAYING' | 'ENDED';
  cd: number; // countdown
  w: string | null; // winnerId
  zg: number; // zeroGravityOverride (0|1)
  dw: DisasterKind | null;
  da: DisasterKind | null;
  db: string; // banner
  dt: number; // active or warning timer
  wx: number; // windDirX
  wy: number; // windDirY
  br: number; // boundsRadius
  a: CompactAsteroid[];
  aNew?: AsteroidState[];
  aDel?: string[];
  p: CompactPlayer[];
  pr: CompactProjectile[];
  f: CompactField[];
  pt: CompactPortal[];
  it: CompactSupplyItem[];
  st?: StarLight[];
  dv?: CompactDevice[];
  dc?: CompactDeviceCapsule[];
  de?: number;
  pil?: Array<[string, string | null, string | null, number[]]>; // [playerId, pilotingAstId, coreId, invIndices]
}

const r1 = (n: number) => Math.round(n * 10) * 0.1;
const r2 = (n: number) => Math.round(n * 100) * 0.01;
const r3 = (n: number) => Math.round(n * 1000) * 0.001;

export function encodeWorldDelta(
  world: WorldState,
  knownAsteroidIds: Set<string>
): WorldDeltaPacket {
  const a: CompactAsteroid[] = [];
  const aNew: AsteroidState[] = [];
  const currentIds = new Set<string>();

  for (let i = 0; i < world.asteroids.length; i++) {
    const ast = world.asteroids[i];
    currentIds.add(ast.id);
    if (!knownAsteroidIds.has(ast.id)) {
      aNew.push(ast);
      knownAsteroidIds.add(ast.id);
    }
    a.push([
      ast.id,
      r1(ast.x),
      r1(ast.y),
      r1(ast.vx),
      r1(ast.vy),
      r3(ast.angle),
      r3(ast.omega),
      Math.round(ast.hp),
      r2(ast.launchTimer ?? 0),
      ast.launchedById ?? null,
      ast.frozen ? 1 : 0,
      r2(ast.uraniumFuse ?? 0),
      ast.chainCount ?? 0,
    ]);
  }

  const aDel: string[] = [];
  for (const id of Array.from(knownAsteroidIds)) {
    if (!currentIds.has(id)) {
      aDel.push(id);
      knownAsteroidIds.delete(id);
    }
  }

  const p: CompactPlayer[] = world.players.map((pl) => {
    let flags = 0;
    if (pl.adhesionOn) flags |= PF_ADHESION;
    if (pl.grounded) flags |= PF_GROUNDED;
    if (pl.eliminated) flags |= PF_ELIMINATED;
    if (pl.connected) flags |= PF_CONNECTED;
    if (pl.ragdollSeverity === 'full') flags |= PF_RAG_FULL;
    else if (pl.ragdollSeverity === 'stumble') flags |= PF_RAG_STUMBLE;
    if (pl.boostTimer > 0) flags |= PF_BOOST;
    if (pl.cometDashTimer > 0) flags |= PF_COMET_DASH;
    if (pl.meteorChargeTimer > 0) flags |= PF_METEOR_CHARGE;
    if (pl.hitFlashTimer > 0) flags |= PF_HIT_FLASH;
    if (pl.invulnTimer > 0) flags |= PF_INVULN;
    if (pl.shieldActive) flags |= PF_SHIELD;
    if (pl.inShadow) flags |= PF_IN_SHADOW;
    if (pl.inStarHeat) flags |= PF_IN_STAR_HEAT;
    if (pl.attachedInnerWall) flags |= PF_ATTACHED_INNER;
    if (pl.invincible) flags |= PF_INVINCIBLE;
    if ((pl.observationTimer ?? 0) > 0) flags |= PF_OBSERVATION;
    if (pl.observationEmpowered) flags |= PF_OBS_EMPOWERED;

    const buffsCompact: Array<[number, number]> = [];
    if (pl.buffs) {
      for (const key of Object.keys(pl.buffs) as SupplyItemType[]) {
        const rem = pl.buffs[key];
        if (rem && rem > 0) {
          const idx = SUPPLY_TYPES.indexOf(key);
          if (idx >= 0) buffsCompact.push([idx, r1(rem)]);
        }
      }
    }

    return [
      pl.id,
      r1(pl.x),
      r1(pl.y),
      r1(pl.vx),
      r1(pl.vy),
      r3(pl.angle),
      r3(pl.aimAngle),
      Math.round(pl.hp),
      flags,
      pl.kos,
      pl.deaths,
      pl.lives,
      Math.round(pl.damageDealt),
      r2(pl.respawnTimer),
      r2(pl.skillCooldown),
      r2(pl.dashCooldown),
      pl.solarHeat,
      pl.attachedAsteroidId,
      pl.attachedEdgeIndex,
      r1(pl.edgeDist),
      r2(pl.normalX),
      r2(pl.normalY),
      r2(pl.ragdollTimer),
      r2(pl.ragdollSpin),
      r1(pl.satX),
      r1(pl.satY),
      r2(pl.hammerSwingTimer),
      r2(pl.hammerSwingAngle),
      r2(pl.walkPhase),
      pl.lastInputSeq,
      Math.max(0, MOVE_STATES.indexOf(pl.moveState)),
      pl.orbitAsteroidId ?? null,
      Math.round(pl.orbitRadius || 0),
      pl.orbitDir === -1 ? -1 : 1,
      Math.round(pl.orbitSpeed || 0),
      r3(pl.orbitAngle || 0),
      pl.checkpointIndex ?? 0,
      pl.grabbedAsteroidId ?? null,
      r2(pl.batSwingTimer ?? 0),
      r2(pl.batSwingAngle ?? 0),
      r2(pl.emergencyThrusterCooldown ?? 0),
      buffsCompact,
      r1(pl.observationTimer ?? 0),
    ];
  });

  const pr: CompactProjectile[] = world.projectiles.map((item) => [
    item.id,
    item.ownerId,
    Math.max(0, PROJ_KINDS.indexOf(item.kind)),
    r1(item.x),
    r1(item.y),
    Math.round(item.vx),
    Math.round(item.vy),
    item.radius,
    r2(item.angle),
    item.color,
    item.returning ? 1 : 0,
    item.empowered ? 1 : 0,
  ]);

  const f: CompactField[] = world.fields.map((fl) => [
    fl.id,
    Math.max(0, FIELD_KINDS.indexOf(fl.kind)),
    r1(fl.x),
    r1(fl.y),
    Math.round(fl.radius),
    r2(fl.ttl),
    r2(fl.maxTtl),
    fl.color,
  ]);

  const pt: CompactPortal[] = world.portals.map((g) => [
    g.id,
    g.ownerId,
    r1(g.ax),
    r1(g.ay),
    r2(g.anx),
    r2(g.any),
    r1(g.bx),
    r1(g.by),
    r2(g.bnx),
    r2(g.bny),
    g.radius,
    r2(g.ttl),
    r2(g.maxTtl),
  ]);

  const it: CompactSupplyItem[] = (world.items ?? []).map((item) => [
    item.id,
    Math.max(0, SUPPLY_TYPES.indexOf(item.type)),
    r1(item.x),
    r1(item.y),
    r1(item.vx),
    r1(item.vy),
    r2(item.angle),
    r1(item.ttl),
    r2(item.warningTimer),
  ]);

  const pkt: WorldDeltaPacket = {
    t: world.tick,
    te: r2(world.timeElapsed),
    tr: world.timeRemaining >= 0 ? r1(world.timeRemaining) : -1,
    ph: world.phase,
    cd: r2(world.countdown),
    w: world.winnerId,
    zg: world.zeroGravityOverride ? 1 : 0,
    dw: world.disaster.warning,
    da: world.disaster.active,
    db: world.disaster.bannerText,
    dt: r1(world.disaster.warning ? world.disaster.warningTimer : world.disaster.activeTimer),
    wx: r2(world.disaster.windDirX),
    wy: r2(world.disaster.windDirY),
    br: Math.round(world.boundsRadius),
    a,
    p,
    pr,
    f,
    pt,
    it,
  };
  if (world.stars && world.stars.length > 0 && world.tick % 4 === 0) {
    pkt.st = world.stars.map((s) => ({
      id: s.id,
      x: r1(s.x),
      y: r1(s.y),
      radius: s.radius,
      intensity: s.intensity,
      gravityStrength: s.gravityStrength,
      color: s.color,
    }));
  }
  if (world.devicesEnabled) pkt.de = 1;
  if (world.devices && world.devices.length > 0) {
    pkt.dv = world.devices.map((d) => {
      const flags = (d.active ? 1 : 0) | (d.firing ? 2 : 0) | (d.overheated ? 4 : 0);
      const modeIdx =
        d.type === 'gravity_generator'
          ? Math.max(0, GRAVITY_MODES.indexOf(d.gravityMode ?? 'attract'))
          : d.type === 'gyroscope'
            ? Math.max(0, GYRO_MODES.indexOf(d.gyroMode ?? 'stabilize'))
            : 0;
      return [
        d.id,
        Math.max(0, DEVICE_TYPES.indexOf(d.type)),
        d.asteroidId,
        d.ownerId,
        r1(d.localX),
        r1(d.localY),
        r2(d.localAngle),
        Math.round(d.hp),
        Math.round(d.maxHp),
        flags,
        Math.round(d.fuel ?? 0),
        Math.round(d.energy ?? 0),
        Math.round(d.shield ?? 0),
        modeIdx,
        d.tractorTargetId ?? null,
      ];
    });
  }
  if (world.deviceCapsules && world.deviceCapsules.length > 0) {
    pkt.dc = world.deviceCapsules.map((c) => [
      c.id,
      Math.max(0, DEVICE_TYPES.indexOf(c.type)),
      r1(c.x),
      r1(c.y),
      r2(c.angle),
      r1(c.ttl),
    ]);
  }
  const pilList: Array<[string, string | null, string | null, number[]]> = [];
  for (const pl of world.players) {
    if (pl.pilotingAsteroidId || (pl.deviceInventory && pl.deviceInventory.length > 0)) {
      pilList.push([
        pl.id,
        pl.pilotingAsteroidId ?? null,
        pl.pilotingCoreId ?? null,
        (pl.deviceInventory ?? []).map((dt) => Math.max(0, DEVICE_TYPES.indexOf(dt))),
      ]);
    }
  }
  if (pilList.length > 0) pkt.pil = pilList;
  if (aNew.length > 0) pkt.aNew = aNew;
  if (aDel.length > 0) pkt.aDel = aDel;
  return pkt;
}

/** Merge compact delta into client WorldState in-place-style without reallocating static polygon vertices. */
export function applyWorldDelta(current: WorldState, delta: WorldDeltaPacket, localId: string): WorldState {
  // Asteroids: retain static localVertices, add aNew, remove aDel
  const astMap = new Map<string, AsteroidState>();
  for (const existing of current.asteroids) {
    astMap.set(existing.id, existing);
  }
  if (delta.aDel) {
    for (const delId of delta.aDel) astMap.delete(delId);
  }
  if (delta.aNew) {
    for (const na of delta.aNew) astMap.set(na.id, na);
  }

  const nextAsteroids: AsteroidState[] = [];
  for (const row of delta.a) {
    const [
      id,
      x,
      y,
      vx,
      vy,
      angle,
      omega,
      hp,
      launchTimer,
      launchedById,
      frozenFlag,
      uraniumFuse,
      chainCount,
    ] = row;
    const prev = astMap.get(id);
    if (!prev) continue;
    nextAsteroids.push({
      ...prev,
      x,
      y,
      vx,
      vy,
      angle,
      omega,
      hp,
      launchTimer,
      launchedById,
      frozen: frozenFlag === 1,
      uraniumFuse,
      chainCount,
    });
  }

  // Players: smooth interpolation for remote players, fast correction for local player
  const prevPlayers = new Map<string, PlayerState>();
  for (const pl of current.players) prevPlayers.set(pl.id, pl);

  const nextPlayers: PlayerState[] = [];
  for (const row of delta.p) {
    const [
      id,
      x,
      y,
      vx,
      vy,
      angle,
      aimAngle,
      hp,
      flags,
      kos,
      deaths,
      lives,
      damageDealt,
      respawnTimer,
      skillCooldown,
      dashCooldown,
      solarHeat,
      attachedAsteroidId,
      attachedEdgeIndex,
      edgeDist,
      normalX,
      normalY,
      ragdollTimer,
      ragdollSpin,
      satX,
      satY,
      hammerSwingTimer,
      hammerSwingAngle,
      walkPhase,
      lastInputSeq,
      moveStateIdx,
      orbitAsteroidId,
      orbitRadius,
      orbitDir,
      orbitSpeed,
      orbitAngle,
      checkpointIndex,
      grabbedAsteroidId,
      batSwingTimer,
      batSwingAngle,
      emergencyThrusterCooldown,
      buffsCompact,
      obsTimer,
    ] = row;

    const prev = prevPlayers.get(id);
    if (!prev) continue;

    let nx = x;
    let ny = y;
    const err = Math.hypot(x - prev.x, y - prev.y);
    if (err < 200 && attachedAsteroidId === prev.attachedAsteroidId) {
      const blend = id === localId ? 0.65 : 0.72;
      nx = prev.x + (x - prev.x) * blend;
      ny = prev.y + (y - prev.y) * blend;
    }

    const ragdollSeverity: PlayerState['ragdollSeverity'] =
      flags & PF_RAG_FULL ? 'full' : flags & PF_RAG_STUMBLE ? 'stumble' : 'none';

    const buffs: Partial<Record<SupplyItemType, number>> = {};
    if (Array.isArray(buffsCompact)) {
      for (const pair of buffsCompact) {
        const type = SUPPLY_TYPES[pair[0]];
        if (type && pair[1] > 0) buffs[type] = pair[1];
      }
    }

    nextPlayers.push({
      ...prev,
      x: nx,
      y: ny,
      vx,
      vy,
      angle,
      aimAngle,
      hp,
      adhesionOn: (flags & PF_ADHESION) !== 0,
      grounded: (flags & PF_GROUNDED) !== 0,
      eliminated: (flags & PF_ELIMINATED) !== 0,
      connected: (flags & PF_CONNECTED) !== 0,
      moveState: MOVE_STATES[moveStateIdx] ?? 'FREE_SPACE',
      ragdollSeverity,
      boostTimer: flags & PF_BOOST ? 0.1 : 0,
      cometDashTimer: flags & PF_COMET_DASH ? 0.1 : 0,
      meteorChargeTimer: flags & PF_METEOR_CHARGE ? 0.1 : 0,
      hitFlashTimer: flags & PF_HIT_FLASH ? 0.12 : 0,
      invulnTimer: flags & PF_INVULN ? 0.1 : 0,
      shieldActive: (flags & PF_SHIELD) !== 0,
      inShadow: (flags & PF_IN_SHADOW) !== 0,
      inStarHeat: (flags & PF_IN_STAR_HEAT) !== 0,
      attachedInnerWall: (flags & PF_ATTACHED_INNER) !== 0,
      invincible: (flags & PF_INVINCIBLE) !== 0,
      afterimageTimer: flags & (PF_BOOST | PF_COMET_DASH | PF_METEOR_CHARGE) ? 0.1 : 0,
      kos,
      deaths,
      lives,
      damageDealt,
      respawnTimer,
      skillCooldown,
      dashCooldown,
      solarHeat,
      attachedAsteroidId,
      attachedEdgeIndex,
      edgeDist,
      normalX,
      normalY,
      ragdollTimer,
      ragdollSpin,
      satX,
      satY,
      hammerSwingTimer,
      hammerSwingAngle,
      walkPhase,
      lastInputSeq,
      orbitAsteroidId,
      orbitRadius,
      orbitDir: orbitDir === -1 ? -1 : 1,
      orbitSpeed,
      orbitAngle,
      checkpointIndex,
      grabbedAsteroidId,
      batSwingTimer,
      batSwingAngle,
      emergencyThrusterCooldown: emergencyThrusterCooldown ?? 0,
      buffs,
      observationTimer: flags & PF_OBSERVATION ? (obsTimer ?? 0.1) : 0,
      observationEmpowered: (flags & PF_OBS_EMPOWERED) !== 0,
    });
  }

  const nextProjectiles: ProjectileState[] = delta.pr.map((row) => ({
    id: row[0],
    ownerId: row[1],
    kind: PROJ_KINDS[row[2]] ?? 'rocket',
    x: row[3],
    y: row[4],
    vx: row[5],
    vy: row[6],
    radius: row[7],
    damage: 0,
    knockback: 0,
    ttl: 1,
    maxTtl: 1,
    hitIds: [],
    portalCooldown: 0,
    color: row[9],
    angle: row[8],
    returning: row[10] === 1,
    empowered: row[11] === 1,
  }));

  const nextFields: HazardField[] = delta.f.map((row) => ({
    id: row[0],
    kind: FIELD_KINDS[row[1]] ?? 'shockwave',
    ownerId: null,
    x: row[2],
    y: row[3],
    radius: row[4],
    strength: 0,
    damage: 0,
    ttl: row[5],
    maxTtl: row[6],
    color: row[7],
  }));

  const nextPortals: PortalPair[] = delta.pt.map((row) => ({
    id: row[0],
    ownerId: row[1],
    ax: row[2],
    ay: row[3],
    anx: row[4],
    any: row[5],
    bx: row[6],
    by: row[7],
    bnx: row[8],
    bny: row[9],
    radius: row[10],
    ttl: row[11],
    maxTtl: row[12],
  }));

  const nextItems: SupplyItemState[] = (delta.it ?? []).map((row) => ({
    id: row[0],
    type: SUPPLY_TYPES[row[1]] ?? 'medkit',
    x: row[2],
    y: row[3],
    vx: row[4],
    vy: row[5],
    radius: 17,
    angle: row[6],
    ttl: row[7],
    warningTimer: row[8],
    portalCooldown: 0,
  }));

  // Merge v1.4 devices, capsules, and pilot/inventory info
  const nextDevices: AsteroidDevice[] = (delta.dv ?? []).map((row) => {
    const type = DEVICE_TYPES[row[1]] ?? 'thruster';
    const flags = row[9];
    return {
      id: row[0],
      type,
      asteroidId: row[2],
      ownerId: row[3],
      teamId: row[3],
      localX: row[4],
      localY: row[5],
      localAngle: row[6],
      hp: row[7],
      maxHp: row[8],
      mass: 1.5,
      energyCost: 0,
      active: (flags & 1) !== 0,
      firing: (flags & 2) !== 0,
      overheated: (flags & 4) !== 0,
      cooldown: 0,
      fuel: type === 'thruster' ? row[10] : undefined,
      maxFuel: type === 'thruster' ? 100 : undefined,
      energy: type === 'energy_core' ? row[11] : undefined,
      maxEnergy: type === 'energy_core' ? 100 : undefined,
      shield: type === 'shield_generator' ? row[12] : undefined,
      maxShield: type === 'shield_generator' ? 150 : undefined,
      gravityMode: type === 'gravity_generator' ? (GRAVITY_MODES[row[13]] ?? 'attract') : undefined,
      gyroMode: type === 'gyroscope' ? (GYRO_MODES[row[13]] ?? 'stabilize') : undefined,
      tractorTargetId: type === 'tractor_beam' ? row[14] : undefined,
    };
  });

  const nextCapsules: DeviceCapsuleState[] = (delta.dc ?? []).map((row) => ({
    id: row[0],
    type: DEVICE_TYPES[row[1]] ?? 'thruster',
    x: row[2],
    y: row[3],
    vx: 0,
    vy: 0,
    radius: 17,
    angle: row[4],
    ttl: row[5],
  }));

  if (delta.pil) {
    const pMap = new Map(nextPlayers.map((pl) => [pl.id, pl]));
    for (const pl of nextPlayers) {
      pl.pilotingAsteroidId = null;
      pl.pilotingCoreId = null;
      pl.deviceInventory = [];
    }
    for (const [pid, astId, coreId, invIdx] of delta.pil) {
      const target = pMap.get(pid);
      if (!target) continue;
      target.pilotingAsteroidId = astId;
      target.pilotingCoreId = coreId;
      target.deviceInventory = invIdx.map((idx) => DEVICE_TYPES[idx] ?? 'thruster');
    }
  } else {
    for (const pl of nextPlayers) {
      pl.pilotingAsteroidId = null;
      pl.pilotingCoreId = null;
      pl.deviceInventory = [];
    }
  }

  return {
    ...current,
    tick: delta.t,
    timeElapsed: delta.te,
    timeRemaining: delta.tr,
    phase: delta.ph,
    countdown: delta.cd,
    winnerId: delta.w,
    boundsRadius: delta.br || current.boundsRadius,
    zeroGravityOverride: delta.zg === 1,
    disaster: {
      ...current.disaster,
      warning: delta.dw,
      active: delta.da,
      bannerText: delta.db,
      warningTimer: delta.dw ? delta.dt : 0,
      activeTimer: delta.da ? delta.dt : 0,
      windDirX: delta.wx,
      windDirY: delta.wy,
    },
    asteroids: nextAsteroids,
    players: nextPlayers,
    projectiles: nextProjectiles,
    fields: nextFields,
    portals: nextPortals,
    items: nextItems,
    stars: delta.st ?? current.stars,
    devices: nextDevices,
    deviceCapsules: nextCapsules,
    devicesEnabled: delta.de === 1,
  };
}
