import {
  CpuDifficulty,
  DrawRequestPayload,
  GameSnapshot,
  PlayerInputState,
  PlayerState,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './types';
import { WEAPONS } from './weapons';
import { dist } from './geometry';

export interface CpuBrainState {
  thinkTimer: number;
  strafeDir: -1 | 0 | 1;
  strafeTimer: number;
  aimError: number;
  drawCooldown: number;
  jumpCooldown: number;
  lastX: number;
  stuckTimer: number;
  wantsDraw: DrawRequestPayload | null;
}

export function createCpuBrain(): CpuBrainState {
  return {
    thinkTimer: 0,
    strafeDir: 1,
    strafeTimer: 0.8,
    aimError: 0,
    drawCooldown: 4 + Math.random() * 4,
    jumpCooldown: 0.5,
    lastX: 0,
    stuckTimer: 0,
    wantsDraw: null,
  };
}

const DIFF_CONFIG: Record<
  CpuDifficulty,
  {
    thinkInterval: number;
    aimSpread: number;
    attackChance: number;
    skillChance: number;
    dodgeChance: number;
    drawChance: number;
    eraseChance: number;
  }
> = {
  easy: {
    thinkInterval: 0.42,
    aimSpread: 0.34,
    attackChance: 0.55,
    skillChance: 0.14,
    dodgeChance: 0.15,
    drawChance: 0.18,
    eraseChance: 0.15,
  },
  normal: {
    thinkInterval: 0.22,
    aimSpread: 0.16,
    attackChance: 0.82,
    skillChance: 0.36,
    dodgeChance: 0.4,
    drawChance: 0.34,
    eraseChance: 0.38,
  },
  hard: {
    thinkInterval: 0.11,
    aimSpread: 0.06,
    attackChance: 0.96,
    skillChance: 0.62,
    dodgeChance: 0.68,
    drawChance: 0.52,
    eraseChance: 0.62,
  },
};

export function stepCpuAI(
  bot: PlayerState,
  brain: CpuBrainState,
  world: GameSnapshot,
  dt: number
): PlayerInputState {
  const input: PlayerInputState = {
    seq: 0,
    left: false,
    right: false,
    jump: false,
    jumpPressed: false,
    dashPressed: false,
    attack: false,
    attackPressed: false,
    skillPressed: false,
    eraserPressed: false,
    element1Pressed: false,
    element2Pressed: false,
    aimAngle: bot.aimAngle,
    aimX: bot.x + bot.facing * 120,
    aimY: bot.y,
  };

  brain.wantsDraw = null;
  if (!bot.alive || bot.eliminated) return input;

  const diff = DIFF_CONFIG[bot.cpuDifficulty ?? 'normal'];
  brain.thinkTimer -= dt;
  brain.strafeTimer -= dt;
  brain.drawCooldown -= dt;
  brain.jumpCooldown -= dt;

  // Stuck detection
  if (Math.abs(bot.x - brain.lastX) < 6 * dt * 10) {
    brain.stuckTimer += dt;
  } else {
    brain.stuckTimer = 0;
  }
  brain.lastX = bot.x;

  // Find nearest valid enemy
  let target: PlayerState | null = null;
  let bestDist = Infinity;
  for (const p of world.players) {
    if (!p.alive || p.eliminated || p.id === bot.id) continue;
    if ((world.mode === 'team' || world.mode === 'domination') && p.team === bot.team) continue;
    const d = dist(bot, p);
    if (d < bestDist) {
      bestDist = d;
      target = p;
    }
  }

  // Fallback: stay inside safe zone or toward center
  const centerX = world.safeZone ? world.safeZone.x : WORLD_WIDTH * 0.5;
  const centerY = world.safeZone ? world.safeZone.y : WORLD_HEIGHT * 0.55;

  if (brain.thinkTimer <= 0) {
    brain.thinkTimer = diff.thinkInterval * (0.85 + Math.random() * 0.35);
    brain.aimError = (Math.random() - 0.5) * 2 * diff.aimSpread;
  }

  // Keep inside safe bounds (avoid falling off bottom)
  if (bot.x < 180) {
    input.right = true;
    if (bot.grounded && brain.jumpCooldown <= 0) {
      input.jumpPressed = true;
      input.jump = true;
      brain.jumpCooldown = 0.6;
    }
    return input;
  }
  if (bot.x > WORLD_WIDTH - 180) {
    input.left = true;
    if (bot.grounded && brain.jumpCooldown <= 0) {
      input.jumpPressed = true;
      input.jump = true;
      brain.jumpCooldown = 0.6;
    }
    return input;
  }
  if (bot.y > WORLD_HEIGHT - 160 && bot.vy > 0) {
    input.jumpPressed = true;
    input.jump = true;
    // Emergency chalk platform under feet!
    if (brain.drawCooldown <= 0 && bot.chalk >= 18) {
      brain.wantsDraw = {
        type: 'oneway',
        points: [
          { x: Math.max(80, bot.x - 75), y: bot.y + 42 },
          { x: Math.min(WORLD_WIDTH - 80, bot.x + 75), y: bot.y + 42 },
        ],
      };
      brain.drawCooldown = 4.5;
    }
  }

  // Safe zone return in last_drawing
  if (world.safeZone && dist(bot, world.safeZone) > world.safeZone.radius - 70) {
    if (centerX < bot.x - 30) input.left = true;
    if (centerX > bot.x + 30) input.right = true;
    if (centerY < bot.y - 60 && brain.jumpCooldown <= 0) {
      input.jumpPressed = true;
      input.jump = true;
      brain.jumpCooldown = 0.7;
    }
  }

  if (!target) {
    if (bot.x < centerX - 80) input.right = true;
    else if (bot.x > centerX + 80) input.left = true;
    return input;
  }

  const weapon = WEAPONS[bot.weapon];
  const dx = target.x - bot.x;
  const dy = target.y - bot.y;
  const distance = Math.hypot(dx, dy);

  const idealRange = weapon.role === 'melee' ? Math.max(58, weapon.range * 0.72) : Math.min(440, weapon.range * 0.65);

  // Aim at target with slight difficulty-based imperfection (no unfair aimbot!)
  const rawAngle = Math.atan2(dy, dx) + brain.aimError;
  input.aimAngle = rawAngle;
  input.aimX = bot.x + Math.cos(rawAngle) * Math.min(distance, 300);
  input.aimY = bot.y + Math.sin(rawAngle) * Math.min(distance, 300);

  // Movement strategy
  if (brain.strafeTimer <= 0) {
    brain.strafeTimer = 0.5 + Math.random() * 0.9;
    brain.strafeDir = Math.random() < 0.5 ? -1 : 1;
  }

  if (distance > idealRange + 45) {
    if (dx > 0) input.right = true;
    else input.left = true;
  } else if (weapon.role === 'ranged' && distance < idealRange * 0.48) {
    if (dx > 0) input.left = true;
    else input.right = true;
  } else {
    if (brain.strafeDir === -1) input.left = true;
    else if (brain.strafeDir === 1) input.right = true;
  }

  // Domination objective bias
  if (world.mode === 'domination' && world.zones.length > 0 && distance > 320) {
    const unclaimed = world.zones.find((z) => z.ownerTeam !== bot.team) ?? world.zones[1];
    if (unclaimed) {
      if (unclaimed.x < bot.x - 45) {
        input.left = true;
        input.right = false;
      } else if (unclaimed.x > bot.x + 45) {
        input.right = true;
        input.left = false;
      }
      if (unclaimed.y < bot.y - 80 && brain.jumpCooldown <= 0) {
        input.jumpPressed = true;
        input.jump = true;
        brain.jumpCooldown = 0.85;
      }
    }
  }

  // Jump up to reach target or unstick
  if (
    ((dy < -85 && bot.grounded) || brain.stuckTimer > 0.7 || Math.random() < 0.012) &&
    brain.jumpCooldown <= 0
  ) {
    input.jumpPressed = true;
    input.jump = true;
    brain.jumpCooldown = 0.6 + Math.random() * 0.4;
    if (brain.stuckTimer > 0.7) brain.stuckTimer = 0;
  }

  // Dodge incoming projectiles
  if (bot.dashCooldown <= 0) {
    for (const proj of world.projectiles) {
      if (proj.ownerId === bot.id) continue;
      if ((world.mode === 'team' || world.mode === 'domination') && proj.team === bot.team) continue;
      if (dist(proj, bot) < 130 && Math.random() < diff.dodgeChance * 0.25) {
        input.dashPressed = true;
        if (proj.vy > -100 && Math.abs(proj.vx) > 200) {
          input.jumpPressed = true;
          input.jump = true;
        }
        break;
      }
    }
  }

  // Attacking
  const inRange = weapon.role === 'melee' ? distance <= weapon.range + 28 : distance <= weapon.range + 40;
  if (inRange && bot.attackCooldown <= 0 && Math.random() < diff.attackChance) {
    input.attack = true;
    input.attackPressed = true;
  }

  // Weapon skill
  if (bot.skillCooldown <= 0 && inRange && Math.random() < diff.skillChance * 0.08) {
    input.skillPressed = true;
  }

  // Element skills
  if (bot.elementCooldowns[0] <= 0 && Math.random() < 0.018) {
    const el0 = bot.elements[0];
    if (el0 === 'green' && bot.hp < 68) input.element1Pressed = true;
    else if (el0 === 'yellow' && distance < 520) input.element1Pressed = true;
    else if (el0 === 'blue' && distance < 220) input.element1Pressed = true;
    else if (el0 === 'red' && distance < 260) input.element1Pressed = true;
    else if (el0 === 'purple' && distance < 340) input.element1Pressed = true;
    else if (el0 === 'white') input.element1Pressed = true;
  }
  if (bot.elementCooldowns[1] <= 0 && Math.random() < 0.018) {
    const el1 = bot.elements[1];
    if (el1 === 'green' && bot.hp < 68) input.element2Pressed = true;
    else if (el1 === 'yellow' && distance < 520) input.element2Pressed = true;
    else if (el1 === 'blue' && distance < 220) input.element2Pressed = true;
    else if (el1 === 'red' && distance < 260) input.element2Pressed = true;
    else if (el1 === 'purple' && distance < 340) input.element2Pressed = true;
    else if (el1 === 'white') input.element2Pressed = true;
  }

  // Erase nearby enemy drawings
  if (bot.eraserCooldown <= 0 && Math.random() < diff.eraseChance * 0.05) {
    const nearEnemyDrawing = world.drawings.find(
      (d) =>
        d.ownerId !== bot.id &&
        d.points.some((pt) => dist(pt, bot) < 110)
    );
    if (nearEnemyDrawing) {
      input.eraserPressed = true;
    }
  }

  // Occasionally draw tactical platforms / cover walls / spikes
  if (brain.drawCooldown <= 0 && bot.chalk >= 28 && Math.random() < diff.drawChance * 0.04) {
    if (bot.hp < 55 && distance > 160 && distance < 520) {
      // Defensive wall between bot and target
      const wx = clampVal(bot.x + Math.sign(dx || 1) * 78, 120, WORLD_WIDTH - 120);
      brain.wantsDraw = {
        type: 'wall',
        points: [
          { x: wx, y: clampVal(bot.y - 45, 90, WORLD_HEIGHT - 160) },
          { x: wx, y: clampVal(bot.y + 42, 120, WORLD_HEIGHT - 100) },
        ],
      };
      brain.drawCooldown = 6 + Math.random() * 4;
    } else if (dy < -110 && bot.grounded) {
      // Spring pad to reach high enemy
      const sx = clampVal(bot.x + Math.sign(dx || 1) * 45, 110, WORLD_WIDTH - 110);
      brain.wantsDraw = {
        type: 'spring',
        points: [
          { x: sx - 42, y: bot.y + 30 },
          { x: sx + 42, y: bot.y + 30 },
        ],
      };
      brain.drawCooldown = 7 + Math.random() * 4;
    } else if (distance > 180) {
      // Chalk bridge/step
      const bx = clampVal(bot.x + Math.sign(dx || 1) * 85, 120, WORLD_WIDTH - 120);
      const by = clampVal(bot.y - 10, 180, WORLD_HEIGHT - 140);
      brain.wantsDraw = {
        type: 'oneway',
        points: [
          { x: bx - 68, y: by },
          { x: bx + 68, y: by + (Math.random() < 0.5 ? -22 : 12) },
        ],
      };
      brain.drawCooldown = 6.5 + Math.random() * 4;
    }
  }

  return input;
}

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
