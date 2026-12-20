import { getEdgeWorld, normalize } from './geometry';
import { createEmptyInput, findOrbitCandidate } from './sim';
import { segmentVsAsteroid } from './telescope';
import {
  AsteroidState,
  Difficulty,
  InputState,
  PlayerState,
  SupplyItemState,
  Vec2,
  WorldState,
} from './types';
import { WEAPONS_BY_ID, WeaponDefinition } from './weapons';

type BotStyle = 'rusher' | 'sniper' | 'brawler' | 'flanker' | 'opportunist';
type BotTactic = 'engage' | 'kite' | 'flank' | 'snipe' | 'push_meteor' | 'loot';

interface BotProfile {
  decisionStride: number; // ticks between high-level updates
  reactionMin: number; // sec
  reactionMax: number; // sec
  aimSpeed: number; // spring stiffness for angular tracking
  aimDamping: number; // damping for natural inertia/overshoot
  aimErrorMax: number; // max drifting aim error in radians
  aimErrorPeriod: number; // how slowly aim error drifts (sec)
  leadFactor: number; // 0..1 velocity lead accuracy
  dodgeChance: number; // probability to react to incoming projectiles/meteors
  recoilHopChance: number; // probability to recoil-hop when traveling far
  meteorPlayChance: number; // probability to grab/throw/deflect nearby meteors
  orbitPlayChance: number; // probability to enter tactical orbit slingshot
  fireAlignTol: number; // max aim error (rad) allowed before pulling trigger
}

interface BotBrain {
  hash: number;
  style: BotStyle;
  aggression: number;
  patience: number;
  strafeBias: 1 | -1;

  seq: number;
  lastTick: number;
  lastHp: number;
  lastAlive: boolean;

  targetId: string | null;
  targetUntil: number;
  reactionReadyAt: number;
  recentThreatId: string | null;
  recentThreatUntil: number;

  tactic: BotTactic;
  tacticUntil: number;

  strafeDir: 1 | -1;
  strafeUntil: number;

  aimAngle: number;
  aimVel: number;
  aimErrorAngle: number;
  aimErrorUntil: number;

  burstActive: boolean;
  burstUntil: number;

  dodgeDirX: number;
  dodgeDirY: number;
  dodgeUntil: number;
  dodgeCooldown: number;

  recoilHopUntil: number;
  recoilHopDirX: number;
  recoilHopDirY: number;
  recoilHopCooldown: number;

  obsEnteredAt: number;
  lastSkillAt: number;

  lastInput: InputState;
}

const botBrains = new Map<string, BotBrain>();

const PROFILES: Record<Difficulty, BotProfile> = {
  easy: {
    decisionStride: 5,
    reactionMin: 0.28,
    reactionMax: 0.44,
    aimSpeed: 38,
    aimDamping: 8.5,
    aimErrorMax: 0.19,
    aimErrorPeriod: 0.9,
    leadFactor: 0.3,
    dodgeChance: 0.35,
    recoilHopChance: 0.08,
    meteorPlayChance: 0.28,
    orbitPlayChance: 0.2,
    fireAlignTol: 0.48,
  },
  normal: {
    decisionStride: 3,
    reactionMin: 0.15,
    reactionMax: 0.25,
    aimSpeed: 72,
    aimDamping: 11.5,
    aimErrorMax: 0.085,
    aimErrorPeriod: 0.65,
    leadFactor: 0.72,
    dodgeChance: 0.74,
    recoilHopChance: 0.36,
    meteorPlayChance: 0.66,
    orbitPlayChance: 0.42,
    fireAlignTol: 0.3,
  },
  hard: {
    decisionStride: 2,
    reactionMin: 0.06,
    reactionMax: 0.12,
    aimSpeed: 120,
    aimDamping: 15.0,
    aimErrorMax: 0.028,
    aimErrorPeriod: 0.45,
    leadFactor: 0.95,
    dodgeChance: 0.94,
    recoilHopChance: 0.68,
    meteorPlayChance: 0.9,
    orbitPlayChance: 0.58,
    fireAlignTol: 0.19,
  },
};

const STYLES: BotStyle[] = ['rusher', 'sniper', 'brawler', 'flanker', 'opportunist'];

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function getBrain(bot: PlayerState, world: WorldState): BotBrain {
  let brain = botBrains.get(bot.id);
  const needsReset = !brain || world.tick < brain.lastTick;
  if (needsReset) {
    const hash = hashId(bot.id);
    const style = STYLES[hash % STYLES.length];
    const baseAgg =
      style === 'rusher' ? 0.88 : style === 'brawler' ? 0.82 : style === 'flanker' ? 0.68 : style === 'opportunist' ? 0.6 : 0.38;
    const basePat =
      style === 'sniper' ? 0.92 : style === 'opportunist' ? 0.78 : style === 'flanker' ? 0.62 : 0.44;
    brain = {
      hash,
      style,
      aggression: clamp(baseAgg + ((hash % 17) - 8) * 0.015, 0.3, 0.98),
      patience: clamp(basePat + (((hash >> 4) % 15) - 7) * 0.015, 0.32, 0.98),
      strafeBias: (hash & 1) === 0 ? 1 : -1,
      seq: 0,
      lastTick: world.tick,
      lastHp: bot.hp,
      lastAlive: bot.respawnTimer <= 0 && !bot.eliminated,
      targetId: null,
      targetUntil: 0,
      reactionReadyAt: 0,
      recentThreatId: null,
      recentThreatUntil: 0,
      tactic: 'engage',
      tacticUntil: 0,
      strafeDir: (hash & 1) === 0 ? 1 : -1,
      strafeUntil: world.timeElapsed + 0.8 + (hash % 7) * 0.12,
      aimAngle: bot.aimAngle,
      aimVel: 0,
      aimErrorAngle: 0,
      aimErrorUntil: 0,
      burstActive: true,
      burstUntil: world.timeElapsed + 1.0,
      dodgeDirX: 0,
      dodgeDirY: 0,
      dodgeUntil: 0,
      dodgeCooldown: 0,
      recoilHopUntil: 0,
      recoilHopDirX: 0,
      recoilHopDirY: 0,
      recoilHopCooldown: 0,
      obsEnteredAt: -10,
      lastSkillAt: -10,
      lastInput: createEmptyInput(),
    };
    botBrains.set(bot.id, brain);
  }
  return brain!;
}

/** Smooth critically-damped angular aim controller with slow human drift error. */
function stepAim(
  brain: BotBrain,
  desiredAngle: number,
  profile: BotProfile,
  dt: number,
  now: number,
  precisionBoost = 1.0
): number {
  if (now >= brain.aimErrorUntil) {
    const maxErr = (profile.aimErrorMax / precisionBoost) * (0.45 + 0.55 * Math.random());
    // Gaussian-like center-biased human error (sum of two uniforms)
    const sample = (Math.random() + Math.random() - 1) * maxErr;
    brain.aimErrorAngle = sample;
    brain.aimErrorUntil = now + profile.aimErrorPeriod * (0.75 + Math.random() * 0.6);
  }
  // Subtle micro-sway so aim never feels robotically locked
  const sway = Math.sin(now * 3.1 + brain.hash) * (profile.aimErrorMax * 0.12 / precisionBoost);
  const goal = wrapAngle(desiredAngle + brain.aimErrorAngle + sway);
  const diff = wrapAngle(goal - brain.aimAngle);
  const accel = diff * profile.aimSpeed - brain.aimVel * profile.aimDamping;
  brain.aimVel = clamp(brain.aimVel + accel * dt, -14, 14);
  brain.aimAngle = wrapAngle(brain.aimAngle + brain.aimVel * dt);
  return Math.abs(wrapAngle(desiredAngle - brain.aimAngle));
}

/** Fast 2-step iterative lead prediction accounting for projectile speed & target velocity. */
function computeLeadPoint(
  originX: number,
  originY: number,
  target: PlayerState,
  projSpeed: number,
  leadFactor: number,
  maxFlight: number
): Vec2 {
  if (projSpeed <= 0 || leadFactor <= 0.01) {
    return { x: target.x, y: target.y };
  }
  let tx = target.x;
  let ty = target.y;
  // Slightly account for space damping so long leads don't overshoot
  const dampingFactor = target.attachedAsteroidId ? 0.88 : 0.94;
  for (let i = 0; i < 2; i++) {
    const dist = Math.hypot(tx - originX, ty - originY);
    const t = Math.min(maxFlight, dist / projSpeed) * leadFactor * dampingFactor;
    tx = target.x + target.vx * t;
    ty = target.y + target.vy * t;
  }
  return { x: tx, y: ty };
}

/** Lightweight line-of-sight check distinguishing unbreakable/thick cover vs breakable thin rock. */
function checkLineOfSight(
  world: WorldState,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  ignoreAstId: string | null = null
): { clear: boolean; blocker: AsteroidState | null; isBreakableThin: boolean } {
  const minX = Math.min(x1, x2) - 80;
  const maxX = Math.max(x1, x2) + 80;
  const minY = Math.min(y1, y2) - 80;
  const maxY = Math.max(y1, y2) + 80;
  let closestT = Infinity;
  let blocker: AsteroidState | null = null;

  for (let i = 0; i < world.asteroids.length; i++) {
    const ast = world.asteroids[i];
    if (ast.id === ignoreAstId) continue;
    if (ast.x < minX || ast.x > maxX || ast.y < minY || ast.y > maxY) continue;
    // Ignore tiny floating debris/shards that rarely block comfortably
    if (ast.radius < 18) continue;
    const hit = segmentVsAsteroid(x1, y1, x2, y2, ast, 6);
    if (hit.hit && hit.t > 0.04 && hit.t < 0.96 && hit.t < closestT) {
      closestT = hit.t;
      blocker = ast;
    }
  }
  if (!blocker) return { clear: true, blocker: null, isBreakableThin: false };
  const isBreakableThin =
    Boolean(blocker.breakable) &&
    blocker.kind !== 'unbreakable' &&
    (blocker.hp <= 110 || blocker.radius < 52);
  return { clear: false, blocker, isBreakableThin };
}

interface IncomingThreat {
  dirX: number;
  dirY: number;
  srcX: number;
  srcY: number;
  timeToHit: number;
  kind: 'projectile' | 'meteor';
  canDeflect: boolean;
  dist: number;
}

/** Detect dangerous enemy projectiles or fast meteors heading straight toward the bot. */
function findIncomingThreat(
  world: WorldState,
  bot: PlayerState
): IncomingThreat | null {
  let best: IncomingThreat | null = null;

  // 1. Enemy projectiles
  for (let i = 0; i < world.projectiles.length; i++) {
    const pr = world.projectiles[i];
    if (pr.ownerId === bot.id) continue;
    const spdSq = pr.vx * pr.vx + pr.vy * pr.vy;
    if (spdSq < 9000) continue; // ignore near-stationary fields
    const rx = bot.x - pr.x;
    const ry = bot.y - pr.y;
    const dSq = rx * rx + ry * ry;
    if (dSq > 620 * 620) continue;

    // Relative velocity against bot
    const rvx = pr.vx - bot.vx * 0.5;
    const rvy = pr.vy - bot.vy * 0.5;
    const rvSq = rvx * rvx + rvy * rvy;
    if (rvSq < 100) continue;
    const tCpa = (rx * rvx + ry * rvy) / rvSq;
    if (tCpa < 0.02 || tCpa > 0.65) continue;

    const missX = pr.x + rvx * tCpa - bot.x;
    const missY = pr.y + rvy * tCpa - bot.y;
    const missDist = Math.hypot(missX, missY);
    const dangerR = pr.radius + 36;
    if (missDist > dangerR) continue;

    const dist = Math.sqrt(dSq);
    if (!best || tCpa < best.timeToHit) {
      // Dodge perpendicular to projectile velocity, biased away from closest approach
      const pLen = Math.sqrt(spdSq);
      const pvX = pr.vx / pLen;
      const pvY = pr.vy / pLen;
      const side = (rx * -pvY + ry * pvX) >= 0 ? 1 : -1;
      best = {
        dirX: -pvY * side,
        dirY: pvX * side,
        srcX: pr.x,
        srcY: pr.y,
        timeToHit: tCpa,
        kind: 'projectile',
        canDeflect: pr.kind === 'rocket' || pr.kind === 'crescent' || pr.kind === 'solar_bolt',
        dist,
      };
    }
  }

  // 2. Fast incoming meteors / launched fragments
  for (let i = 0; i < world.asteroids.length; i++) {
    const ast = world.asteroids[i];
    if (ast.id === bot.grabbedAsteroidId) continue;
    if (bot.orbitingMeteorIds?.includes(ast.id)) continue;
    if (ast.id === bot.attachedAsteroidId) continue;

    const spd = Math.hypot(ast.vx, ast.vy);
    const isHazardous = ast.kind === 'meteor' || (ast.launchTimer ?? 0) > 0 || ast.isArenaMeteor;
    if (!isHazardous || spd < 210) continue;
    if (ast.launchedById === bot.id && (ast.launchGrace ?? 0) > 0) continue;

    const rx = bot.x - ast.x;
    const ry = bot.y - ast.y;
    const d = Math.hypot(rx, ry);
    if (d > 420 + ast.radius) continue;
    if (ast.vx * rx + ast.vy * ry <= 0) continue;

    const rvx = ast.vx - bot.vx * 0.4;
    const rvy = ast.vy - bot.vy * 0.4;
    const rvSq = rvx * rvx + rvy * rvy;
    const tCpa = rvSq > 100 ? (rx * rvx + ry * rvy) / rvSq : 0;
    if (tCpa < 0 || tCpa > 0.78) continue;

    const missDist = Math.hypot(ast.x + rvx * tCpa - bot.x, ast.y + rvy * tCpa - bot.y);
    if (missDist > ast.radius + 42) continue;

    if (!best || tCpa < best.timeToHit) {
      const pvX = ast.vx / spd;
      const pvY = ast.vy / spd;
      const side = (rx * -pvY + ry * pvX) >= 0 ? 1 : -1;
      best = {
        dirX: -pvY * side,
        dirY: pvX * side,
        srcX: ast.x,
        srcY: ast.y,
        timeToHit: tCpa,
        kind: 'meteor',
        canDeflect: d < ast.radius + 118,
        dist: d,
      };
    }
  }

  return best;
}

/** Pick the smartest enemy target like a human (finishers, threats, stickiness, LOS). */
function selectTarget(
  world: WorldState,
  bot: PlayerState,
  brain: BotBrain,
  weapon: WeaponDefinition,
  now: number
): { target: PlayerState; dist: number } | null {
  let best: PlayerState | null = null;
  let bestScore = -Infinity;
  let bestDist = Infinity;

  for (let i = 0; i < world.players.length; i++) {
    const other = world.players[i];
    if (other.id === bot.id || other.respawnTimer > 0 || other.eliminated) continue;
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);

    // Base score favors optimal range distance rather than raw proximity for snipers
    const idealGap = Math.abs(d - weapon.idealRange * (weapon.id === 'telescope' ? 0.72 : 0.85));
    let score = -d * (weapon.id === 'telescope' ? 0.25 : 0.75) - idealGap * 0.22;

    // Strong finisher instinct: prioritize low-HP enemies!
    if (other.hp < 35) score += 260;
    else if (other.hp < 60) score += 110;

    // Retaliate against whoever hit us recently
    if (other.id === brain.recentThreatId && now < brain.recentThreatUntil) {
      score += 220;
    }

    // Target stickiness so bots don't whip-flip every tick
    if (other.id === brain.targetId && now < brain.targetUntil) {
      score += 180;
    }

    // Avoid wasting shots on newly spawned invulnerable or shielded foes
    if (other.invulnTimer > 0.25) score -= 350;
    if (other.invincible) score -= 9999;
    if (other.shieldActive) score -= 80;

    // Ragdolled enemies are juicy combos
    if (other.ragdollTimer > 0.15) score += 95;

    // Extra respect for dangerous nearby players
    if (d < 220) score += 210;

    if (score > bestScore) {
      bestScore = score;
      best = other;
      bestDist = d;
    }
  }

  if (!best) return null;
  if (best.id !== brain.targetId) {
    const prof = PROFILES[bot.difficulty] ?? PROFILES.normal;
    brain.targetId = best.id;
    brain.targetUntil = now + 1.4 + Math.random() * 1.3;
    brain.reactionReadyAt =
      now + prof.reactionMin + Math.random() * (prof.reactionMax - prof.reactionMin);
  }
  return { target: best, dist: bestDist };
}

/** Find the most valuable safe supply item nearby. */
function findDesiredSupply(world: WorldState, bot: PlayerState): SupplyItemState | null {
  if (!world.items || world.items.length === 0) return null;
  let best: SupplyItemState | null = null;
  let bestScore = 0;

  for (let i = 0; i < world.items.length; i++) {
    const it = world.items[i];
    if (it.warningTimer > 0) continue;
    const d = Math.hypot(it.x - bot.x, it.y - bot.y);
    if (d > 400) continue;

    let priority = 0;
    switch (it.type) {
      case 'medkit':
        if (bot.hp < 88) priority = (100 - bot.hp) * 2.4;
        break;
      case 'space_shield':
        if (!bot.shieldActive) priority = 150;
        break;
      case 'coolant':
        if (bot.solarHeat >= 2 || bot.inStarHeat) priority = 135;
        break;
      case 'fuel_tank':
      case 'gravity_battery':
        priority = d < 260 ? 90 : 0;
        break;
      case 'observation_data':
        priority = bot.weaponId === 'telescope' || d < 260 ? 110 : 0;
        break;
      case 'mass_capsule':
      case 'light_capsule':
        priority = d < 210 ? 75 : 0;
        break;
    }

    if (priority <= 0) continue;
    const score = priority - d * 0.28;
    if (score > bestScore) {
      bestScore = score;
      best = it;
    }
  }
  return best;
}

/** Choose a nearby knockable meteor/fragment to throw or bat toward the target. */
function findUsableMeteor(
  world: WorldState,
  bot: PlayerState,
  maxDist: number,
  excludeUraniumClose = true
): AsteroidState | null {
  let best: AsteroidState | null = null;
  let bestD = maxDist;
  for (let i = 0; i < world.asteroids.length; i++) {
    const ast = world.asteroids[i];
    if (!ast.knockable && ast.kind !== 'meteor' && !ast.isFragment && !ast.isArenaMeteor) continue;
    if (ast.radius > 60) continue;
    if (bot.orbitingMeteorIds?.includes(ast.id)) continue;
    if (excludeUraniumClose && ast.uraniumFuse && ast.uraniumFuse > 0) continue;
    const heldByOther = world.players.some(
      (pl) =>
        pl.id !== bot.id &&
        (pl.grabbedAsteroidId === ast.id || (pl.orbitingMeteorIds?.includes(ast.id) ?? false))
    );
    if (heldByOther) continue;
    const d = Math.hypot(ast.x - bot.x, ast.y - bot.y);
    if (d < bestD) {
      bestD = d;
      best = ast;
    }
  }
  return best;
}

/** Move smoothly along an attached asteroid edge or in free space toward a desired vector. */
function applyMovementToward(
  world: WorldState,
  bot: PlayerState,
  inp: InputState,
  dirX: number,
  dirY: number,
  wantAirborne: boolean,
  allowJump: boolean
) {
  if (bot.attachedAsteroidId) {
    const ast = world.asteroids.find((a) => a.id === bot.attachedAsteroidId);
    if (ast) {
      const edge = getEdgeWorld(ast, bot.attachedEdgeIndex);
      const tDot = dirX * edge.tx + dirY * edge.ty;
      const nDot = dirX * bot.normalX + dirY * bot.normalY;
      inp.move = Math.abs(tDot) > 0.08 ? clamp(tDot * 1.4, -1, 1) : 0;
      if (wantAirborne && allowJump && nDot > 0.25) {
        inp.jump = true;
        inp.toggleAdhesion = true;
        inp.adhesionWanted = false;
      } else if (wantAirborne && allowJump && Math.abs(tDot) < 0.22) {
        inp.jump = true;
      }
      return;
    }
  }
  inp.move = clamp(dirX, -1, 1);
  inp.moveY = clamp(dirY, -1, 1);
}

export function computeCpuInput(world: WorldState, bot: PlayerState): InputState {
  const profile = PROFILES[bot.difficulty] ?? PROFILES.normal;
  const brain = getBrain(bot, world);
  const now = world.timeElapsed;
  const dt = Math.max(1 / 60, (world.tick - brain.lastTick) / 60);
  const isDecisionTick =
    brain.lastTick === world.tick ||
    (world.tick + brain.hash) % profile.decisionStride === 0 ||
    bot.hp < brain.lastHp; // React immediately when taking damage!

  // Detect respawn / damage events
  const isAlive = bot.respawnTimer <= 0 && !bot.eliminated;
  if (isAlive && !brain.lastAlive) {
    brain.aimAngle = bot.aimAngle;
    brain.aimVel = 0;
    brain.tactic = 'engage';
    brain.tacticUntil = 0;
    brain.targetId = null;
    brain.dodgeUntil = 0;
    brain.obsEnteredAt = -10;
  }
  if (bot.hp < brain.lastHp) {
    if (bot.lastAttackerId && bot.lastAttackerId !== bot.id) {
      brain.recentThreatId = bot.lastAttackerId;
      brain.recentThreatUntil = now + 4.5;
      brain.targetId = bot.lastAttackerId;
      brain.targetUntil = now + 2.5;
    }
    // Brief human flinch: strafe flip when suddenly hurt
    if (now >= brain.strafeUntil - 0.3) {
      brain.strafeDir = (brain.strafeDir * -1) as 1 | -1;
      brain.strafeUntil = now + 0.65 + Math.random() * 0.65;
    }
  }
  brain.lastHp = bot.hp;
  brain.lastAlive = isAlive;

  if (!isDecisionTick) {
    const prev = brain.lastInput;
    const out: InputState = {
      ...prev,
      jump: false,
      toggleAdhesion: false,
      orbitToggle: false,
      dash: false,
      skill: false,
      emergencyThrust: false,
      surfaceGrab: false,
      seq: ++brain.seq,
    };
    brain.lastInput = out;
    return out;
  }

  brain.lastTick = world.tick;
  const inp = createEmptyInput();
  inp.seq = ++brain.seq;

  if (!isAlive) {
    brain.lastInput = inp;
    return inp;
  }

  // Tutorial & Sandbox dummy stays gentle and mostly stationary
  if (
    world.config.mode === 'tutorial' ||
    (world.config.mode === 'sandbox' && bot.name.includes('DUMMY'))
  ) {
    inp.move = Math.sin(now * 0.6 + brain.hash) * 0.18;
    brain.lastInput = inp;
    return inp;
  }

  // --- Ragdoll recovery actions ---
  if (bot.ragdollTimer > 0) {
    const toCenter = normalize(-bot.x, -bot.y);
    inp.aimAngle = Math.atan2(toCenter.y, toCenter.x);
    inp.move = toCenter.x >= 0 ? 1 : -1;
    inp.moveY = toCenter.y;
    const nearSurface = world.asteroids.some(
      (a) => a.attachable !== false && Math.hypot(a.x - bot.x, a.y - bot.y) < a.radius + 98
    );
    if (nearSurface && Math.hypot(bot.vx, bot.vy) < 640) {
      inp.surfaceGrab = true;
    } else if (
      Math.hypot(bot.x, bot.y) > world.boundsRadius * 0.6 &&
      !bot.emergencyThrusterUsedThisRagdoll &&
      (bot.emergencyThrusterCooldown ?? 0) <= 0
    ) {
      inp.emergencyThrust = true;
    }
    brain.lastInput = inp;
    return inp;
  }

  const weapon = WEAPONS_BY_ID[bot.weaponId];
  const distFromCenter = Math.hypot(bot.x, bot.y);
  const isObserving = (bot.observationTimer ?? 0) > 0;

  // --- Priority 1: Out-of-bounds emergency recovery ---
  if (distFromCenter > world.boundsRadius * 0.66) {
    const toCenter = normalize(-bot.x, -bot.y);
    if (isObserving) {
      inp.skill = true; // Cancel observation immediately to restore move speed
      brain.lastSkillAt = now;
    }
    applyMovementToward(world, bot, inp, toCenter.x, toCenter.y, !bot.attachedAsteroidId, false);
    if (!bot.adhesionOn && distFromCenter < world.boundsRadius * 0.78) {
      inp.toggleAdhesion = true;
      inp.adhesionWanted = true;
    }
    if (bot.dashCooldown <= 0 && !bot.attachedAsteroidId) {
      brain.aimAngle = Math.atan2(toCenter.y, toCenter.x);
      inp.aimAngle = brain.aimAngle;
      inp.dash = true;
    } else if (weapon.recoil > 220 && weapon.id !== 'space_bat' && weapon.id !== 'meteor') {
      // Pro human move: aim away from center and recoil-boost back inside!
      const recoilAngle = Math.atan2(-toCenter.y, -toCenter.x);
      const err = stepAim(brain, recoilAngle, profile, dt, now, 1.4);
      inp.aimAngle = brain.aimAngle;
      if (err < 0.35 && bot.fireCooldown <= 0) inp.fire = true;
    } else {
      inp.aimAngle = Math.atan2(toCenter.y, toCenter.x);
    }
    brain.lastInput = inp;
    return inp;
  }

  // --- Priority 2: Lethal environmental hazards (uranium, black holes, flares, star heat) ---
  for (let i = 0; i < world.asteroids.length; i++) {
    const ast = world.asteroids[i];
    if (ast.uraniumFuse && ast.uraniumFuse > 0) {
      const dx = bot.x - ast.x;
      const dy = bot.y - ast.y;
      const d = Math.hypot(dx, dy);
      if (d < 310) {
        const away = normalize(dx, dy);
        if (isObserving) {
          inp.skill = true;
          brain.lastSkillAt = now;
        }
        applyMovementToward(world, bot, inp, away.x, away.y, true, true);
        brain.aimAngle = Math.atan2(away.y, away.x);
        inp.aimAngle = brain.aimAngle;
        if (bot.dashCooldown <= 0) inp.dash = true;
        brain.lastInput = inp;
        return inp;
      }
    }
  }

  for (let i = 0; i < world.fields.length; i++) {
    const f = world.fields[i];
    const dangerousField =
      f.kind === 'disaster_black_hole' ||
      f.kind === 'event_horizon' ||
      f.kind === 'uranium_blast' ||
      f.kind === 'solar_flare' ||
      (f.kind === 'singularity' && f.ownerId !== bot.id);
    if (!dangerousField) continue;
    const d = Math.hypot(bot.x - f.x, bot.y - f.y);
    const thresh = f.kind === 'solar_flare' || f.kind === 'uranium_blast' ? f.radius * 1.15 : f.radius * 0.92;
    if (d < thresh) {
      const away = normalize(bot.x - f.x, bot.y - f.y);
      if (isObserving) {
        inp.skill = true;
        brain.lastSkillAt = now;
      }
      applyMovementToward(world, bot, inp, away.x, away.y, true, true);
      if (bot.dashCooldown <= 0) {
        brain.aimAngle = Math.atan2(away.y, away.x);
        inp.aimAngle = brain.aimAngle;
        inp.dash = true;
      } else {
        // Recoil blast away from singularity/black hole
        const recoilAngle = Math.atan2(-away.y, -away.x);
        brain.aimAngle = recoilAngle;
        inp.aimAngle = recoilAngle;
        if (weapon.recoil > 200) inp.fire = true;
      }
      brain.lastInput = inp;
      return inp;
    }
  }

  // Star heat avoidance when overheating
  if (bot.inStarHeat && world.stars && world.stars.length > 0 && bot.solarHeat >= 2) {
    const star = world.stars[0];
    const away = normalize(bot.x - star.x, bot.y - star.y);
    applyMovementToward(world, bot, inp, away.x, away.y, true, true);
    if (bot.dashCooldown <= 0) {
      inp.aimAngle = Math.atan2(away.y, away.x);
      inp.dash = true;
      brain.lastInput = inp;
      return inp;
    }
  }

  // Re-enable adhesion organically when safe & close to arena center
  if (
    !bot.adhesionOn &&
    !world.zeroGravityOverride &&
    !bot.orbitAsteroidId &&
    distFromCenter < world.boundsRadius * 0.62 &&
    now >= brain.dodgeUntil &&
    now >= brain.recoilHopUntil
  ) {
    const nearAst = world.asteroids.some(
      (a) => a.attachable !== false && Math.hypot(a.x - bot.x, a.y - bot.y) < a.radius + 88
    );
    if (nearAst && Math.hypot(bot.vx, bot.vy) < 520) {
      inp.toggleAdhesion = true;
      inp.adhesionWanted = true;
    }
  }

  // --- Priority 3: ORBIT RACE objective ---
  if (world.config.mode === 'orbit_race' && world.checkpoints && world.checkpoints.length > 0) {
    const cp = world.checkpoints[bot.checkpointIndex ?? 0];
    if (cp) {
      const dir = normalize(cp.x - bot.x, cp.y - bot.y);
      const d = Math.hypot(cp.x - bot.x, cp.y - bot.y);
      applyMovementToward(world, bot, inp, dir.x, dir.y, d > 170, d > 170);
      if (!bot.orbitAsteroidId && d > 280 && findOrbitCandidate(world, bot) && Math.random() < 0.1) {
        inp.orbitToggle = true;
      } else if (bot.orbitAsteroidId && d < 250) {
        inp.orbitToggle = true;
      }
      const recoilAngle = Math.atan2(-dir.y, -dir.x);
      const err = stepAim(brain, recoilAngle, profile, dt, now, 1.2);
      inp.aimAngle = brain.aimAngle;
      if (d > 240 && weapon.recoil > 200 && err < 0.35 && bot.fireCooldown <= 0) {
        inp.fire = true;
      }
      brain.lastInput = inp;
      return inp;
    }
  }

  // --- Priority 4: Incoming projectile / fast meteor dodge & deflect ---
  const threat = findIncomingThreat(world, bot);
  if (threat && now >= brain.dodgeCooldown) {
    const wantsReact = Math.random() < profile.dodgeChance;
    if (wantsReact) {
      // Melee deflectors try to smash incoming meteors/rockets back!
      if (
        threat.canDeflect &&
        (weapon.id === 'space_bat' || weapon.id === 'meteor') &&
        threat.dist < 135
      ) {
        const hitAng = Math.atan2(threat.srcY - bot.y, threat.srcX - bot.x);
        const err = stepAim(brain, hitAng, profile, dt, now, 1.5);
        inp.aimAngle = brain.aimAngle;
        if (err < 0.55) inp.fire = true;
        brain.dodgeCooldown = now + 0.35;
        brain.lastInput = inp;
        return inp;
      }

      if (isObserving && threat.timeToHit < 0.42) {
        inp.skill = true;
        brain.lastSkillAt = now;
      }
      brain.dodgeDirX = threat.dirX;
      brain.dodgeDirY = threat.dirY;
      brain.dodgeUntil = now + 0.34;
      brain.dodgeCooldown = now + (bot.difficulty === 'hard' ? 0.38 : 0.72);
      if (bot.attachedAsteroidId && threat.timeToHit < 0.36) {
        inp.jump = true;
      }
      if (bot.dashCooldown <= 0 && threat.timeToHit < 0.42) {
        brain.aimAngle = Math.atan2(threat.dirY, threat.dirX);
        inp.aimAngle = brain.aimAngle;
        inp.dash = true;
      }
    } else {
      brain.dodgeCooldown = now + 0.55;
    }
  }

  // --- Priority 5: Target selection ---
  const sel = selectTarget(world, bot, brain, weapon, now);
  if (!sel) {
    // Roam naturally near center looking for items or asteroids
    const roamAng = now * 0.55 + brain.hash;
    const toCenter = normalize(-bot.x, -bot.y);
    const rx = distFromCenter > 420 ? toCenter.x : Math.cos(roamAng);
    const ry = distFromCenter > 420 ? toCenter.y : Math.sin(roamAng);
    applyMovementToward(world, bot, inp, rx, ry, false, false);
    stepAim(brain, Math.atan2(ry, rx), profile, dt, now);
    inp.aimAngle = brain.aimAngle;
    brain.lastInput = inp;
    return inp;
  }

  const { target, dist: targetDist } = sel;
  const originX = weapon.id === 'satellite' ? bot.satX : bot.x;
  const originY = weapon.id === 'satellite' ? bot.satY : bot.y;

  // --- Priority 6: Meteor / Gravity Hand / Orbit weapon mastery ---
  if (world.config.mode === 'meteor_ball') {
    const nearMeteor = findUsableMeteor(world, bot, 220);
    if (nearMeteor) {
      const mDist = Math.hypot(nearMeteor.x - bot.x, nearMeteor.y - bot.y);
      const dirToM = normalize(nearMeteor.x - bot.x, nearMeteor.y - bot.y);
      applyMovementToward(world, bot, inp, dirToM.x, dirToM.y, mDist > 120, mDist > 120);
      const aimToTarget = Math.atan2(target.y - bot.y, target.x - bot.x);
      const err = stepAim(brain, aimToTarget, profile, dt, now, 1.25);
      inp.aimAngle = brain.aimAngle;
      if (mDist < 128 && err < 0.65) {
        inp.fire = true;
        if (bot.skillCooldown <= 0) inp.skill = true;
      }
      brain.lastInput = inp;
      return inp;
    }
  }

  if (weapon.id === 'gravity_hand') {
    if (bot.grabbedAsteroidId) {
      const held = world.asteroids.find((a) => a.id === bot.grabbedAsteroidId);
      const lead = computeLeadPoint(bot.x, bot.y, target, 960, profile.leadFactor, 0.9);
      const throwAng = Math.atan2(lead.y - bot.y, lead.x - bot.x);
      const err = stepAim(brain, throwAng, profile, dt, now, 1.25);
      inp.aimAngle = brain.aimAngle;
      // Throw uranium immediately OR throw when crosshair lines up on target!
      const urgent = Boolean(held?.uraniumFuse && held.uraniumFuse > 0);
      if (urgent || (bot.skillCooldown <= 0 && err < 0.24 && targetDist < 900)) {
        inp.skill = true;
        brain.lastSkillAt = now;
      }
    } else {
      const grabCandidate = findUsableMeteor(world, bot, 420);
      if (grabCandidate && Math.random() < profile.meteorPlayChance) {
        const gAng = Math.atan2(grabCandidate.y - bot.y, grabCandidate.x - bot.x);
        const err = stepAim(brain, gAng, profile, dt, now, 1.15);
        inp.aimAngle = brain.aimAngle;
        if (err < 0.32 && bot.fireCooldown <= 0) inp.fire = true;
        if (bot.skillCooldown <= 0 && targetDist < 540 && Math.hypot(grabCandidate.x - bot.x, grabCandidate.y - bot.y) < 340) {
          const lead = computeLeadPoint(bot.x, bot.y, target, 880, profile.leadFactor, 0.8);
          brain.aimAngle = Math.atan2(lead.y - bot.y, lead.x - bot.x);
          inp.aimAngle = brain.aimAngle;
          inp.skill = true;
          brain.lastSkillAt = now;
        }
      }
    }
  } else if (weapon.id === 'orbit') {
    const heldCount = bot.orbitingMeteorIds?.length ?? 0;
    if (heldCount < 2) {
      const m = findUsableMeteor(world, bot, 330);
      if (m && bot.fireCooldown <= 0) {
        inp.fire = true;
      }
    }
    if (heldCount >= 1 && bot.skillCooldown <= 0 && targetDist < 680) {
      const lead = computeLeadPoint(bot.x, bot.y, target, 860, profile.leadFactor, 0.9);
      const err = stepAim(brain, Math.atan2(lead.y - bot.y, lead.x - bot.x), profile, dt, now, 1.2);
      inp.aimAngle = brain.aimAngle;
      if (err < 0.25 && (heldCount >= 2 || target.hp < 45 || Math.random() < 0.2)) {
        inp.skill = true;
        brain.lastSkillAt = now;
      }
    }
  } else if (
    (weapon.id === 'space_bat' || weapon.id === 'meteor') &&
    bot.difficulty !== 'easy' &&
    Math.random() < profile.meteorPlayChance
  ) {
    const nearMeteor = findUsableMeteor(world, bot, 130);
    if (nearMeteor && targetDist > 135) {
      const lead = computeLeadPoint(bot.x, bot.y, target, 680, profile.leadFactor, 0.85);
      const aimToT = Math.atan2(lead.y - bot.y, lead.x - bot.x);
      const err = stepAim(brain, aimToT, profile, dt, now, 1.25);
      inp.aimAngle = brain.aimAngle;
      if (err < 0.45 && bot.fireCooldown <= 0) {
        inp.fire = true;
        brain.lastInput = inp;
        return inp;
      }
    }
  }

  // --- Priority 7: High-level Tactical State Machine (hysteresis prevents jitter) ---
  if (now >= brain.strafeUntil) {
    // Occasional feint reversal like a real player dodging rhythm
    brain.strafeDir = Math.random() < 0.72 ? ((brain.strafeDir * -1) as 1 | -1) : brain.strafeBias;
    brain.strafeUntil = now + 0.65 + Math.random() * 1.15;
  }

  const desiredSupply = findDesiredSupply(world, bot);
  if (now >= brain.tacticUntil) {
    let next: BotTactic = 'engage';
    if (desiredSupply && (bot.hp < 55 || Math.hypot(desiredSupply.x - bot.x, desiredSupply.y - bot.y) < 230)) {
      next = 'loot';
    } else if (weapon.id === 'telescope') {
      next = targetDist < 540 ? 'kite' : 'snipe';
    } else if (weapon.id === 'space_bat' || weapon.id === 'meteor') {
      next = 'engage';
    } else if (bot.hp < 32 && target.hp > bot.hp + 15) {
      next = 'kite';
    } else if (targetDist < weapon.idealRange * 0.56) {
      next = 'kite';
    } else if (brain.style === 'flanker' && Math.random() < 0.55) {
      next = 'flank';
    } else if (bot.hp > 60 && target.hp < 38 && brain.aggression > 0.5) {
      next = 'engage';
    } else {
      next = Math.random() < brain.aggression ? 'engage' : 'flank';
    }
    brain.tactic = next;
    brain.tacticUntil = now + 0.7 + Math.random() * 1.15;
  }

  // Compute line of sight for smart peeking & cover play
  const los = checkLineOfSight(world, originX, originY, target.x, target.y, bot.attachedAsteroidId);

  // --- Aiming with Iterative Lead & Natural Smoothing ---
  const projSpeed = weapon.projectileSpeed || (weapon.id === 'gravity_hand' ? 920 : 0);
  const maxFlight = weapon.id === 'telescope' ? 1.45 : 0.95;
  const lead = computeLeadPoint(originX, originY, target, projSpeed, profile.leadFactor, maxFlight);
  const toTargetAngle = Math.atan2(lead.y - originY, lead.x - originX);

  const precisionBoost =
    weapon.id === 'telescope' ? (isObserving ? 1.65 : 1.35) : weapon.id === 'satellite' ? 1.2 : 1.0;

  // Handle recoil-hop movement window (aim opposite travel direction briefly)
  let aimErr: number;
  if (now < brain.recoilHopUntil) {
    const hopBackAng = Math.atan2(-brain.recoilHopDirY, -brain.recoilHopDirX);
    aimErr = stepAim(brain, hopBackAng, profile, dt, now, 1.3);
    inp.aimAngle = brain.aimAngle;
    if (aimErr < 0.3 && bot.fireCooldown <= 0) {
      inp.fire = true;
      brain.recoilHopUntil = 0; // Done with hop shot!
    }
  } else if (weapon.id === 'gravity_hand' && bot.grabbedAsteroidId) {
    aimErr = Math.abs(wrapAngle(toTargetAngle - brain.aimAngle));
  } else {
    aimErr = stepAim(brain, toTargetAngle, profile, dt, now, precisionBoost);
    inp.aimAngle = brain.aimAngle;
  }
  inp.aimDist = Math.min(weapon.id === 'telescope' ? 900 : 480, targetDist);

  // --- Locomotion ---
  const toTargetDir = normalize(target.x - bot.x, target.y - bot.y);
  const perpX = -toTargetDir.y * brain.strafeDir;
  const perpY = toTargetDir.x * brain.strafeDir;

  let moveDirX = 0;
  let moveDirY = 0;
  let wantJump = false;
  let wantAir = false;

  if (now < brain.dodgeUntil) {
    // Active projectile/meteor dodge sidestep
    moveDirX = brain.dodgeDirX;
    moveDirY = brain.dodgeDirY;
    wantAir = !bot.attachedAsteroidId;
  } else if (brain.tactic === 'loot' && desiredSupply) {
    const sd = normalize(desiredSupply.x - bot.x, desiredSupply.y - bot.y);
    moveDirX = sd.x;
    moveDirY = sd.y;
    const itemDist = Math.hypot(desiredSupply.x - bot.x, desiredSupply.y - bot.y);
    wantAir = itemDist > 110;
    wantJump = Boolean(bot.attachedAsteroidId && itemDist > 110);
  } else if (brain.tactic === 'kite' || (weapon.id === 'telescope' && targetDist < 520)) {
    moveDirX = -toTargetDir.x * 0.85 + perpX * 0.52;
    moveDirY = -toTargetDir.y * 0.85 + perpY * 0.52;
    wantAir = !isObserving && targetDist < 340;
    wantJump = Boolean(bot.attachedAsteroidId && !isObserving && targetDist < 260);
  } else if (brain.tactic === 'snipe') {
    if (!los.clear) {
      // Peek tangentially around blocking asteroid to gain LOS
      moveDirX = perpX;
      moveDirY = perpY;
    } else if (targetDist > 1450) {
      moveDirX = toTargetDir.x * 0.6 + perpX * 0.4;
      moveDirY = toTargetDir.y * 0.6 + perpY * 0.4;
    } else {
      // Subtle human micro-strafe on perch
      moveDirX = perpX * 0.55;
      moveDirY = perpY * 0.55;
    }
  } else if (brain.tactic === 'flank') {
    const radial = targetDist > weapon.idealRange * 1.05 ? 0.55 : targetDist < weapon.idealRange * 0.72 ? -0.45 : 0.05;
    moveDirX = toTargetDir.x * radial + perpX * 0.9;
    moveDirY = toTargetDir.y * radial + perpY * 0.9;
    wantAir = targetDist > weapon.idealRange * 1.25;
    wantJump = Boolean(bot.attachedAsteroidId && !los.clear);
  } else {
    // 'engage'
    if (weapon.id === 'space_bat' || weapon.id === 'meteor') {
      moveDirX = toTargetDir.x * 0.95 + perpX * 0.25;
      moveDirY = toTargetDir.y * 0.95 + perpY * 0.25;
      wantAir = targetDist > 110;
      wantJump = Boolean(bot.attachedAsteroidId && targetDist > 145);
    } else if (!los.clear && !los.isBreakableThin) {
      // Reposition around unbreakable/thick cover
      moveDirX = perpX * 0.95 + toTargetDir.x * 0.3;
      moveDirY = perpY * 0.95 + toTargetDir.y * 0.3;
      wantAir = true;
      wantJump = Boolean(bot.attachedAsteroidId);
    } else if (targetDist > weapon.idealRange * 1.15) {
      moveDirX = toTargetDir.x * 0.88 + perpX * 0.38;
      moveDirY = toTargetDir.y * 0.88 + perpY * 0.38;
      wantAir = targetDist > weapon.idealRange * 1.35;
      wantJump = Boolean(bot.attachedAsteroidId && targetDist > 380);
    } else if (targetDist < weapon.idealRange * 0.6) {
      moveDirX = -toTargetDir.x * 0.75 + perpX * 0.6;
      moveDirY = -toTargetDir.y * 0.75 + perpY * 0.6;
    } else {
      moveDirX = perpX * 0.92;
      moveDirY = perpY * 0.92;
    }
  }

  const mNorm = normalize(moveDirX, moveDirY);

  // Orbit slingshot & fragile/spinning rock escape
  if (bot.orbitAsteroidId) {
    inp.move = 1;
    // Exit orbit when aligned to strike close/mid-range target or fleeing to loot
    if (
      (targetDist < 420 && los.clear && Math.random() < (bot.difficulty === 'hard' ? 0.14 : 0.08)) ||
      brain.tactic === 'loot'
    ) {
      inp.orbitToggle = true;
    }
  } else if (bot.attachedAsteroidId) {
    const ast = world.asteroids.find((a) => a.id === bot.attachedAsteroidId);
    const aboutToBreak = Boolean(ast && ast.breakable && ast.hp / Math.max(1, ast.maxHp) < 0.28);
    const fastSpinLaunch = Boolean(
      ast &&
        Math.abs(ast.omega) > 2.15 &&
        targetDist > 260 &&
        Math.random() < (bot.difficulty === 'hard' ? 0.22 : 0.1)
    );
    if (aboutToBreak || fastSpinLaunch) {
      inp.jump = true;
    } else {
      applyMovementToward(world, bot, inp, mNorm.x, mNorm.y, wantAir, wantJump);
    }
  } else {
    applyMovementToward(world, bot, inp, mNorm.x, mNorm.y, wantAir, false);
    if (
      !isObserving &&
      targetDist > 380 &&
      targetDist < 950 &&
      findOrbitCandidate(world, bot) &&
      Math.random() < profile.orbitPlayChance * 0.12
    ) {
      inp.orbitToggle = true;
    }
  }

  // Trigger intentional recoil-hop across large gaps for recoiling weapons
  if (
    !isObserving &&
    !bot.attachedAsteroidId &&
    !bot.orbitAsteroidId &&
    now >= brain.recoilHopCooldown &&
    weapon.recoil >= 260 &&
    weapon.id !== 'telescope' &&
    weapon.id !== 'space_bat' &&
    weapon.id !== 'meteor' &&
    targetDist > weapon.idealRange * 1.45 &&
    Math.hypot(bot.vx, bot.vy) < 430 &&
    Math.random() < profile.recoilHopChance * 0.25
  ) {
    brain.recoilHopDirX = mNorm.x;
    brain.recoilHopDirY = mNorm.y;
    brain.recoilHopUntil = now + 0.28;
    brain.recoilHopCooldown = now + 2.4;
  }

  // --- Human-like burst pacing ---
  if (now >= brain.burstUntil) {
    const isSlowWeapon =
      weapon.id === 'telescope' ||
      weapon.id === 'rocket' ||
      weapon.id === 'blackhole' ||
      weapon.id === 'wormhole' ||
      weapon.id === 'white_hole' ||
      weapon.id === 'space_bat' ||
      weapon.id === 'meteor';
    if (isSlowWeapon) {
      brain.burstActive = true;
      brain.burstUntil = now + 1.5;
    } else {
      brain.burstActive = !brain.burstActive || Math.random() < 0.72;
      brain.burstUntil = brain.burstActive
        ? now + 0.55 + Math.random() * 0.9
        : now + 0.18 + Math.random() * 0.28;
    }
  }

  // --- Firing & Weapon-Specific Skill Logic ---
  const reacted = now >= brain.reactionReadyAt;
  const inRange = targetDist <= weapon.range * 0.98;
  const canShootThrough = los.clear || (los.isBreakableThin && weapon.id !== 'telescope');
  const alignTol =
    weapon.id === 'telescope'
      ? isObserving && bot.observationEmpowered
        ? profile.fireAlignTol * 0.55
        : profile.fireAlignTol * 0.72
      : weapon.id === 'space_bat' || weapon.id === 'meteor'
        ? 0.52
        : profile.fireAlignTol;

  if (
    now >= brain.recoilHopUntil &&
    reacted &&
    inRange &&
    brain.burstActive &&
    aimErr <= alignTol &&
    canShootThrough &&
    target.invulnTimer < 0.18 &&
    !target.invincible &&
    weapon.id !== 'gravity_hand' &&
    weapon.id !== 'orbit'
  ) {
    // Telescope: save empowered 32 DMG shot for crisp LOS & good alignment!
    if (weapon.id === 'telescope' && bot.observationEmpowered) {
      if (los.clear && aimErr <= alignTol) {
        inp.fire = true;
      }
    } else {
      inp.fire = true;
    }
  }

  // Weapon-specific Special Skills
  const skillReady = bot.skillCooldown <= 0 && now - brain.lastSkillAt > 0.35;
  if (weapon.id === 'telescope') {
    if (isObserving) {
      // Cancel observation if rushed too close or need to escape!
      if (
        now - brain.obsEnteredAt > 0.55 &&
        (targetDist < 235 || (!los.clear && now - brain.obsEnteredAt > 3.2 && !bot.observationEmpowered))
      ) {
        inp.skill = true;
        brain.lastSkillAt = now;
      }
    } else if (skillReady && targetDist > 420 && los.clear && !threat) {
      inp.skill = true;
      brain.obsEnteredAt = now;
      brain.lastSkillAt = now;
    }
  } else if (skillReady && reacted) {
    if (weapon.id === 'solar' || weapon.id === 'white_hole') {
      if (targetDist < 235) {
        inp.skill = true;
        brain.lastSkillAt = now;
      }
    } else if (weapon.id === 'splitter') {
      if (los.blocker && los.blocker.breakable && targetDist < 650) {
        inp.skill = true;
        brain.lastSkillAt = now;
      } else if (targetDist < 480 && aimErr < 0.3) {
        inp.skill = true;
        brain.lastSkillAt = now;
      }
    } else if (weapon.id === 'blackhole' || weapon.id === 'wormhole') {
      if (targetDist > 180 && targetDist < 620 && aimErr < 0.32 && los.clear) {
        inp.skill = true;
        brain.lastSkillAt = now;
      }
    } else if (weapon.id === 'rocket' || weapon.id === 'crescent' || weapon.id === 'comet' || weapon.id === 'satellite') {
      if (targetDist > 130 && targetDist < 580 && aimErr < 0.3 && canShootThrough) {
        inp.skill = true;
        brain.lastSkillAt = now;
      }
    } else if (weapon.id === 'space_bat' || weapon.id === 'meteor') {
      if (targetDist < 210 && aimErr < 0.55) {
        inp.skill = true;
        brain.lastSkillAt = now;
      }
    }
  }

  // Smart offensive/defensive dashing
  if (bot.dashCooldown <= 0 && now >= brain.dodgeUntil && !isObserving) {
    if ((weapon.id === 'space_bat' || weapon.id === 'meteor') && targetDist > 95 && targetDist < 290 && aimErr < 0.4) {
      inp.dash = true; // Dash-in melee combo!
    } else if (targetDist < 175 && weapon.id !== 'space_bat' && weapon.id !== 'meteor' && bot.hp < 65) {
      // Defensive dash back when pressured at low HP
      const away = normalize(bot.x - target.x, bot.y - target.y);
      brain.aimAngle = Math.atan2(away.y, away.x);
      inp.aimAngle = brain.aimAngle;
      inp.dash = true;
    } else if (brain.tactic === 'loot' && desiredSupply && Math.hypot(desiredSupply.x - bot.x, desiredSupply.y - bot.y) > 150) {
      const sd = normalize(desiredSupply.x - bot.x, desiredSupply.y - bot.y);
      brain.aimAngle = Math.atan2(sd.y, sd.x);
      inp.aimAngle = brain.aimAngle;
      inp.dash = true;
    }
  }

  brain.lastInput = inp;
  return inp;
}

export function clearBotCache() {
  botBrains.clear();
}
