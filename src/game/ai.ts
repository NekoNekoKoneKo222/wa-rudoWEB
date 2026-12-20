import { getEdgeWorld, normalize } from './geometry';
import { createEmptyInput, findOrbitCandidate } from './sim';
import { InputState, PlayerState, WorldState } from './types';
import { WEAPONS_BY_ID } from './weapons';

const botCache = new Map<string, InputState>();

export function computeCpuInput(world: WorldState, bot: PlayerState): InputState {
  const stride = bot.difficulty === 'easy' ? 6 : bot.difficulty === 'normal' ? 4 : 2;
  const hash = bot.id.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  if ((world.tick + hash) % stride !== 0 && botCache.has(bot.id)) {
    const prev = botCache.get(bot.id)!;
    return {
      ...prev,
      jump: false,
      toggleAdhesion: false,
      orbitToggle: false,
      dash: false,
      emergencyThrust: false,
      surfaceGrab: false,
      seq: prev.seq + 1,
    };
  }

  const inp = createEmptyInput();
  inp.seq = (botCache.get(bot.id)?.seq ?? 0) + 1;

  if (bot.respawnTimer > 0 || bot.eliminated) {
    botCache.set(bot.id, inp);
    return inp;
  }

  // v1.3 Ragdoll recovery actions for CPU!
  if (bot.ragdollTimer > 0) {
    const toCenter = normalize(-bot.x, -bot.y);
    inp.aimAngle = Math.atan2(toCenter.y, toCenter.x);
    inp.move = toCenter.x >= 0 ? 1 : -1;
    const nearSurface = world.asteroids.some(
      (a) => a.attachable !== false && Math.hypot(a.x - bot.x, a.y - bot.y) < a.radius + 95
    );
    if (nearSurface && Math.hypot(bot.vx, bot.vy) < 620) {
      inp.surfaceGrab = true;
    } else if (
      Math.hypot(bot.x, bot.y) > world.boundsRadius * 0.65 &&
      !bot.emergencyThrusterUsedThisRagdoll &&
      (bot.emergencyThrusterCooldown ?? 0) <= 0
    ) {
      inp.emergencyThrust = true;
    }
    botCache.set(bot.id, inp);
    return inp;
  }

  // Tutorial & Sandbox dummy stays gentle and mostly stationary
  if (world.config.mode === 'tutorial' || (world.config.mode === 'sandbox' && bot.name.includes('DUMMY'))) {
    inp.move = Math.sin(world.timeElapsed * 0.6) * 0.2;
    botCache.set(bot.id, inp);
    return inp;
  }

  // Ensure bot re-enables adhesion after ragdoll/recovery
  if (!bot.adhesionOn && !world.zeroGravityOverride && !bot.orbitAsteroidId) {
    const distFromCenter = Math.hypot(bot.x, bot.y);
    if (distFromCenter < world.boundsRadius * 0.72) {
      inp.toggleAdhesion = true;
      inp.adhesionWanted = true;
    }
  }

  // 1. Out-of-bounds emergency recovery
  const distFromCenter = Math.hypot(bot.x, bot.y);
  if (distFromCenter > world.boundsRadius * 0.68) {
    const toCenter = normalize(-bot.x, -bot.y);
    inp.move = toCenter.x;
    inp.moveY = toCenter.y;
    inp.aimAngle = Math.atan2(-toCenter.y, -toCenter.x);
    if (bot.dashCooldown <= 0) {
      inp.aimAngle = Math.atan2(toCenter.y, toCenter.x);
      inp.dash = true;
    } else {
      inp.fire = true;
    }
    botCache.set(bot.id, inp);
    return inp;
  }

  // 2. Evade fast incoming meteor, uranium explosion, or fast-spinning asteroid!
  for (const ast of world.asteroids) {
    const dx = bot.x - ast.x;
    const dy = bot.y - ast.y;
    const d = Math.hypot(dx, dy);

    // Avoid uranium about to blow!
    if (ast.uraniumFuse && ast.uraniumFuse > 0 && d < 280) {
      const away = normalize(dx, dy);
      inp.move = away.x;
      inp.moveY = away.y;
      inp.aimAngle = Math.atan2(away.y, away.x);
      if (bot.attachedAsteroidId) inp.jump = true;
      if (bot.dashCooldown <= 0) inp.dash = true;
      botCache.set(bot.id, inp);
      return inp;
    }

    const spd = Math.hypot(ast.vx, ast.vy);
    if ((ast.kind === 'meteor' || (ast.launchTimer ?? 0) > 0) && spd > 220 && ast.launchedById !== bot.id) {
      if (d < 210 && (ast.vx * dx + ast.vy * dy) > 0) {
        if ((bot.weaponId === 'space_bat' || bot.weaponId === 'meteor') && d < 120) {
          inp.aimAngle = Math.atan2(-dy, -dx);
          inp.fire = true;
        } else if (bot.dashCooldown <= 0) {
          const perp = normalize(-ast.vy, ast.vx);
          inp.aimAngle = Math.atan2(perp.y, perp.x);
          inp.dash = true;
        } else if (bot.attachedAsteroidId) {
          inp.jump = true;
        }
        botCache.set(bot.id, inp);
        return inp;
      }
    }
  }

  // Avoid black holes & event horizon!
  for (const f of world.fields) {
    if (
      f.kind === 'disaster_black_hole' ||
      f.kind === 'event_horizon' ||
      (f.kind === 'singularity' && f.ownerId !== bot.id)
    ) {
      const d = Math.hypot(bot.x - f.x, bot.y - f.y);
      if (d < f.radius * 0.85) {
        const away = normalize(bot.x - f.x, bot.y - f.y);
        inp.move = away.x;
        inp.moveY = away.y;
        inp.aimAngle = Math.atan2(-away.y, -away.x);
        if (bot.dashCooldown <= 0) {
          inp.aimAngle = Math.atan2(away.y, away.x);
          inp.dash = true;
        } else {
          inp.fire = true;
        }
        botCache.set(bot.id, inp);
        return inp;
      }
    }
  }

  // 3. ORBIT RACE objective
  if (world.config.mode === 'orbit_race' && world.checkpoints && world.checkpoints.length > 0) {
    const cp = world.checkpoints[bot.checkpointIndex ?? 0];
    if (cp) {
      const dir = normalize(cp.x - bot.x, cp.y - bot.y);
      const d = Math.hypot(cp.x - bot.x, cp.y - bot.y);
      inp.move = dir.x;
      inp.moveY = dir.y;
      inp.aimAngle = Math.atan2(-dir.y, -dir.x);
      if (bot.attachedAsteroidId && d > 180) {
        inp.jump = true;
        inp.toggleAdhesion = true;
        inp.adhesionWanted = false;
      } else if (!bot.orbitAsteroidId && d > 260 && findOrbitCandidate(world, bot) && Math.random() < 0.08) {
        inp.orbitToggle = true;
      } else if (bot.orbitAsteroidId && d < 240) {
        inp.orbitToggle = true;
      }
      if (d > 220 && Math.random() < 0.6) inp.fire = true;
      botCache.set(bot.id, inp);
      return inp;
    }
  }

  // Grab nearby active supply item if safe!
  if (world.items && world.items.length > 0 && bot.hp < 85) {
    const nearItem = world.items.find(
      (it) => it.warningTimer <= 0 && Math.hypot(it.x - bot.x, it.y - bot.y) < 260
    );
    if (nearItem) {
      const dir = normalize(nearItem.x - bot.x, nearItem.y - bot.y);
      inp.move = dir.x;
      inp.moveY = dir.y;
      if (bot.attachedAsteroidId && Math.hypot(nearItem.x - bot.x, nearItem.y - bot.y) > 95) {
        inp.jump = true;
      }
    }
  }

  // 4. Pick nearest valid target player
  let target: PlayerState | null = null;
  let bestDist = Infinity;
  for (const other of world.players) {
    if (other.id === bot.id || other.respawnTimer > 0 || other.eliminated) continue;
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    if (d < bestDist) {
      bestDist = d;
      target = other;
    }
  }

  if (!target) {
    inp.move = Math.sin(world.timeElapsed * 0.8 + hash) > 0 ? 0.5 : -0.5;
    botCache.set(bot.id, inp);
    return inp;
  }

  // Prioritize knocking meteors/uranium toward the enemy!
  if (world.config.mode === 'meteor_ball' || bot.weaponId === 'space_bat' || bot.difficulty === 'hard') {
    const nearMeteor = world.asteroids.find(
      (a) => (a.isArenaMeteor || a.kind === 'meteor' || a.material === 'uranium') && Math.hypot(a.x - bot.x, a.y - bot.y) < 135
    );
    if (nearMeteor) {
      inp.aimAngle = Math.atan2(target.y - bot.y, target.x - bot.x);
      inp.fire = true;
      if (bot.skillCooldown <= 0) inp.skill = true;
      botCache.set(bot.id, inp);
      return inp;
    }
  }

  const weapon = WEAPONS_BY_ID[bot.weaponId];
  const leadFactor = bot.difficulty === 'hard' ? 0.55 : bot.difficulty === 'normal' ? 0.3 : 0.08;
  const projSpeed = weapon.projectileSpeed || 700;
  const flightTime = Math.min(0.6, bestDist / projSpeed);
  const predX = target.x + target.vx * flightTime * leadFactor;
  const predY = target.y + target.vy * flightTime * leadFactor;
  const dx = predX - bot.x;
  const dy = predY - bot.y;

  const spread = bot.difficulty === 'easy' ? 0.24 : bot.difficulty === 'normal' ? 0.1 : 0.03;
  inp.aimAngle = Math.atan2(dy, dx) + (Math.random() - 0.5) * spread * 2;
  inp.aimDist = Math.min(460, bestDist);

  // 5. Locomotion: wrap edges, launch off spinning rocks, orbit-sling, or free-space steer
  const ideal = weapon.idealRange;
  if (bot.orbitAsteroidId) {
    inp.move = 1;
    if (bestDist < 380 && Math.random() < 0.06) {
      inp.orbitToggle = true;
    }
  } else if (bot.attachedAsteroidId) {
    const ast = world.asteroids.find((a) => a.id === bot.attachedAsteroidId);
    if (ast) {
      // Escape fragile/exploding rock OR use high spin to slingshot!
      if ((ast.breakable && ast.hp / ast.maxHp < 0.25) || (Math.abs(ast.omega) > 2.2 && Math.random() < 0.14)) {
        inp.jump = true;
      } else {
        const edge = getEdgeWorld(ast, bot.attachedEdgeIndex);
        const tDot = dx * edge.tx + dy * edge.ty;
        if (bestDist > ideal * 1.1) {
          inp.move = Math.sign(tDot) || 1;
          if (bestDist > 360 && Math.random() < (bot.difficulty === 'hard' ? 0.12 : 0.05)) {
            inp.jump = true;
            inp.toggleAdhesion = true;
            inp.adhesionWanted = false;
          }
        } else if (bestDist < ideal * 0.65 && weapon.id !== 'meteor' && weapon.id !== 'space_bat') {
          inp.move = -(Math.sign(tDot) || 1);
        } else {
          inp.move = Math.sin(world.timeElapsed * 1.6 + hash) >= 0 ? 0.85 : -0.85;
        }
      }
    }
  } else {
    const dir = normalize(dx, dy);
    inp.move = bestDist > ideal ? dir.x : -dir.x * 0.5;
    inp.moveY = bestDist > ideal ? dir.y : -dir.y * 0.5;
    if (bestDist > 360 && findOrbitCandidate(world, bot) && Math.random() < 0.05) {
      inp.orbitToggle = true;
    } else if (!bot.adhesionOn && bestDist < 280) {
      inp.toggleAdhesion = true;
      inp.adhesionWanted = true;
    }
  }

  // 6. Shoot & use skills
  const fireChance = bot.difficulty === 'easy' ? 0.35 : bot.difficulty === 'normal' ? 0.65 : 0.92;
  if (bestDist < weapon.range * 1.1 && Math.random() < fireChance) {
    inp.fire = true;
  }
  if (bot.skillCooldown <= 0 && Math.random() < (bot.difficulty === 'hard' ? 0.25 : 0.1)) {
    if (weapon.id === 'telescope') {
      if ((bot.observationTimer ?? 0) <= 0 && bestDist > 420) {
        inp.skill = true;
      }
    } else if ((weapon.id === 'solar' || weapon.id === 'white_hole') && bestDist < 210) {
      inp.skill = true;
    } else if (weapon.id !== 'solar' && weapon.id !== 'white_hole' && bestDist < 540 && bestDist > 110) {
      inp.skill = true;
    }
  }
  if (bot.dashCooldown <= 0 && bestDist < 220 && Math.random() < (bot.difficulty === 'hard' ? 0.08 : 0.02)) {
    inp.dash = true;
  }

  botCache.set(bot.id, inp);
  return inp;
}

export function clearBotCache() {
  botCache.clear();
}
