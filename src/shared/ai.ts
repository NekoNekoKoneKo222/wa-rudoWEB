import {
  BTN_DASH,
  BTN_DIVE,
  BTN_HEAVY,
  BTN_JUMP,
  BTN_LIGHT,
  BTN_SHOOT,
  BTN_SPECIAL,
  BTN_TECH,
  Difficulty,
  GameModeId,
  InputPacket,
  PlayerSim,
  PlayerState,
  WORLD_WIDTH,
} from './types';
import { PaintPhysicsWorld } from './physics';

interface BotMemory {
  seq: number;
  wanderDir: number;
  decisionTimer: number;
  jumpTimer: number;
  burstTimer: number;
  targetX: number;
}

const botMem = new Map<string, BotMemory>();

const DIFF_PARAMS: Record<Difficulty, { reaction: number; accuracy: number; aggression: number; techChance: number; comboChance: number }> = {
  [Difficulty.EASY]: { reaction: 0.42, accuracy: 0.35, aggression: 0.38, techChance: 0.12, comboChance: 0.2 },
  [Difficulty.NORMAL]: { reaction: 0.24, accuracy: 0.62, aggression: 0.62, techChance: 0.42, comboChance: 0.5 },
  [Difficulty.HARD]: { reaction: 0.12, accuracy: 0.84, aggression: 0.84, techChance: 0.72, comboChance: 0.78 },
  [Difficulty.EXPERT]: { reaction: 0.05, accuracy: 0.96, aggression: 0.95, techChance: 0.92, comboChance: 0.94 },
};

export function generateBotInput(world: PaintPhysicsWorld, bot: PlayerSim, dt: number): InputPacket {
  let mem = botMem.get(bot.id);
  if (!mem) {
    mem = {
      seq: 1,
      wanderDir: bot.facing,
      decisionTimer: 0.3,
      jumpTimer: 0.8,
      burstTimer: 0,
      targetX: WORLD_WIDTH * 0.5,
    };
    botMem.set(bot.id, mem);
  }
  const cfg = DIFF_PARAMS[bot.difficulty] ?? DIFF_PARAMS[Difficulty.NORMAL];
  mem.decisionTimer -= dt;
  mem.jumpTimer -= dt;
  mem.burstTimer = Math.max(0, mem.burstTimer - dt);

  let buttons = 0;
  let moveX = 0;
  let moveY = 0;
  let aimAngle = bot.facing > 0 ? 0 : Math.PI;

  // Recover from ragdoll or stagger
  if (bot.state === PlayerState.RAGDOLL || bot.state === PlayerState.STAGGER) {
    if (Math.random() < cfg.techChance * dt * 3.5) {
      buttons |= BTN_TECH;
    }
    moveX = bot.x > WORLD_WIDTH * 0.5 ? -0.6 : 0.6;
    return { seq: mem.seq++, timestamp: world.time * 1000, moveX, moveY, aimAngle, buttons };
  }

  // Find nearest enemy
  let target: PlayerSim | null = null;
  let bestDist = Infinity;
  for (const pl of world.players) {
    if (pl.team === bot.team || pl.state === PlayerState.KO) continue;
    const d = Math.hypot(pl.x - bot.x, pl.y - bot.y);
    if (d < bestDist) {
      bestDist = d;
      target = pl;
    }
  }

  // In turf mode occasionally aim downward to paint floor!
  const domZone = world.map.gimmicks.find(g => g.kind === 'DOMINATION');
  const shouldPaintFloor = world.modeId === GameModeId.TURF_PHYSICS && Math.sin(world.time * 1.4 + bot.slot) > 0.35 && bot.ink > 25;

  if (mem.decisionTimer <= 0) {
    mem.decisionTimer = cfg.reaction + Math.random() * 0.25;
    if (world.modeId === GameModeId.INK_DOMINATION && domZone && Math.random() < 0.72) {
      mem.targetX = domZone.x + domZone.w * 0.5 + (Math.random() - 0.5) * 200;
    } else if (target) {
      mem.targetX = target.x;
    } else {
      mem.targetX = 240 + Math.random() * (WORLD_WIDTH - 480);
    }
  }

  const dx = target ? (target.x - bot.x) : (mem.targetX - bot.x);
  const dy = target ? (target.y - bot.y) : 0;

  if (Math.abs(mem.targetX - bot.x) > 48) {
    moveX = Math.sign(mem.targetX - bot.x) * (0.7 + 0.3 * cfg.aggression);
  }

  // Wall navigation jump
  if (bot.wallContact !== 0 || (mem.jumpTimer <= 0 && (dy < -110 || Math.random() < 0.38))) {
    buttons |= BTN_JUMP;
    mem.jumpTimer = 0.55 + Math.random() * 0.7;
  }

  // Ink refill dive when low
  if (bot.ink < 22 && bot.onInkOwner === bot.team) {
    buttons |= BTN_DIVE;
    return { seq: mem.seq++, timestamp: world.time * 1000, moveX: moveX * 0.6, moveY: 0, aimAngle, buttons };
  }

  // Aiming with difficulty-scaled spread
  const jitter = (1 - cfg.accuracy) * 0.55 * Math.sin(world.time * 5.2 + bot.slot * 2.1);
  if (shouldPaintFloor) {
    aimAngle = (moveX >= 0 ? 0.52 : Math.PI - 0.52) + jitter * 0.5;
    buttons |= BTN_SHOOT;
  } else if (target) {
    aimAngle = Math.atan2(dy - 14, dx) + jitter;
    if (bestDist < 680 && Math.random() < cfg.aggression) {
      buttons |= BTN_SHOOT;
    }
    if (bestDist < 115) {
      if (Math.random() < cfg.comboChance * 0.35) {
        buttons |= BTN_HEAVY;
      } else if (dy < -40) {
        moveY = -0.8;
        buttons |= BTN_LIGHT;
      } else {
        buttons |= BTN_LIGHT;
      }
    }
    if (bestDist < 260 && bot.specialCooldown <= 0 && Math.random() < cfg.comboChance * 0.14) {
      buttons |= BTN_SPECIAL;
    }
    // Dodge enemy projectiles or close range rush
    if (bestDist < 180 && bot.dashCooldown <= 0 && Math.random() < cfg.aggression * 0.08) {
      buttons |= BTN_DASH;
      moveX = -Math.sign(dx);
    }
  } else {
    aimAngle = moveX >= 0 ? 0.25 : Math.PI - 0.25;
    buttons |= BTN_SHOOT;
  }

  // Edge safety
  if (bot.x < 140) moveX = 1;
  if (bot.x > WORLD_WIDTH - 180) moveX = -1;

  return {
    seq: mem.seq++,
    timestamp: world.time * 1000,
    moveX,
    moveY,
    aimAngle,
    buttons,
  };
}
