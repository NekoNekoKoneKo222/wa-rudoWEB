import {
  AttackSlashVisual,
  DrawingEntity,
  HazardEntity,
  MapPlatform,
  PlayerState,
  ProjectileEntity,
  WeaponId,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../../shared/types';
import { MAPS } from '../../shared/maps';

export interface DustParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

const MAX_PARTICLES = 160;

export class ParticlePool {
  public particles: DustParticle[] = [];
  public texts: FloatingText[] = [];

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        alpha: 1,
        life: 0,
        maxLife: 0.5,
        color: '#F2F0E6',
      });
    }
  }

  public spawnBurst(x: number, y: number, color: string, count: number, speed = 220, size = 4): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.35 + Math.random() * 0.85) * speed;
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 10;
        p.y = y + (Math.random() - 0.5) * 10;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd - 30;
        p.size = size * (0.65 + Math.random() * 0.8);
        p.life = 0.25 + Math.random() * 0.45;
        p.maxLife = p.life;
        p.alpha = 1;
        p.color = color;
        spawned++;
      }
    }
  }

  public spawnText(x: number, y: number, text: string, color: string, scale = 1): void {
    if (this.texts.length > 28) this.texts.shift();
    this.texts.push({ x, y, vy: -52, text, color, life: 0.72, maxLife: 0.72, scale });
  }

  public update(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy += 260 * dt;
      p.alpha = Math.max(0, p.life / p.maxLife);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= 0.93;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
  }

  public clear(): void {
    for (const p of this.particles) p.active = false;
    this.texts.length = 0;
  }
}

/**
 * Generates an offscreen static green chalkboard surface texture with subtle smudges,
 * faint school gridlines, wooden frame, and chalk tray.
 */
export function createChalkboardBackground(mapId: keyof typeof MAPS): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_WIDTH;
  canvas.height = WORLD_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  const tint = MAPS[mapId]?.boardTint ?? '#1D3D30';

  // Deep matte slate-green chalkboard gradient
  const grad = ctx.createRadialGradient(
    WORLD_WIDTH * 0.48,
    WORLD_HEIGHT * 0.36,
    120,
    WORLD_WIDTH * 0.5,
    WORLD_HEIGHT * 0.5,
    WORLD_WIDTH * 0.65
  );
  grad.addColorStop(0, lightenHex(tint, 12));
  grad.addColorStop(0.65, tint);
  grad.addColorStop(1, darkenHex(tint, 18));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Subtle dusty chalk smudge clouds
  for (let i = 0; i < 36; i++) {
    const sx = Math.random() * WORLD_WIDTH;
    const sy = Math.random() * WORLD_HEIGHT;
    const sr = 60 + Math.random() * 190;
    const sg = ctx.createRadialGradient(sx, sy, 8, sx, sy, sr);
    sg.addColorStop(0, `rgba(242, 240, 230, ${0.015 + Math.random() * 0.025})`);
    sg.addColorStop(1, 'rgba(242, 240, 230, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  }

  // Fine chalk dust grain dots (sparse for fast load)
  ctx.fillStyle = 'rgba(242, 240, 230, 0.045)';
  for (let i = 0; i < 900; i++) {
    ctx.fillRect(Math.random() * WORLD_WIDTH, Math.random() * WORLD_HEIGHT, 2, 2);
  }

  // Faint school blackboard gridlines
  ctx.strokeStyle = 'rgba(242, 240, 230, 0.045)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 80; x < WORLD_WIDTH - 40; x += 64) {
    ctx.moveTo(x, 40);
    ctx.lineTo(x, WORLD_HEIGHT - 44);
  }
  for (let y = 80; y < WORLD_HEIGHT - 44; y += 64) {
    ctx.moveTo(40, y);
    ctx.lineTo(WORLD_WIDTH - 40, y);
  }
  ctx.stroke();

  // Faint decorative classroom margin doodles (unobtrusive background atmosphere)
  ctx.save();
  ctx.strokeStyle = 'rgba(242, 240, 230, 0.08)';
  ctx.fillStyle = 'rgba(242, 240, 230, 0.075)';
  ctx.lineWidth = 1.5;
  ctx.font = '22px "Klee One", serif';
  ctx.fillText('y = ax² + bx + c', 88, 108);
  ctx.fillText('1組 · 2時間目', WORLD_WIDTH - 220, 108);
  ctx.beginPath();
  ctx.arc(WORLD_WIDTH - 140, 175, 28, 0, Math.PI * 2);
  ctx.moveTo(100, 145);
  ctx.lineTo(175, 145);
  ctx.lineTo(138, 120);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // Subtle vertical Japanese chalkboard wiper streaks
  ctx.strokeStyle = 'rgba(242, 240, 230, 0.025)';
  ctx.lineWidth = 22;
  for (let i = 0; i < 14; i++) {
    const x = 100 + Math.random() * (WORLD_WIDTH - 200);
    ctx.beginPath();
    ctx.moveTo(x, 60 + Math.random() * 140);
    ctx.lineTo(x + (Math.random() - 0.5) * 60, 500 + Math.random() * 320);
    ctx.stroke();
  }

  // Wooden chalkboard outer frame
  const fw = 36;
  const woodGrad = ctx.createLinearGradient(0, 0, 0, fw);
  woodGrad.addColorStop(0, '#9B6F46');
  woodGrad.addColorStop(0.6, '#7C5432');
  woodGrad.addColorStop(1, '#4E331D');
  ctx.fillStyle = woodGrad;
  ctx.fillRect(0, 0, WORLD_WIDTH, fw); // top
  ctx.fillRect(0, WORLD_HEIGHT - 44, WORLD_WIDTH, 44); // bottom tray
  ctx.fillStyle = '#754F2E';
  ctx.fillRect(0, 0, fw, WORLD_HEIGHT); // left
  ctx.fillRect(WORLD_WIDTH - fw, 0, fw, WORLD_HEIGHT); // right

  // Inner dark shadow bevel
  ctx.strokeStyle = 'rgba(10, 24, 18, 0.58)';
  ctx.lineWidth = 6;
  ctx.strokeRect(fw, fw, WORLD_WIDTH - fw * 2, WORLD_HEIGHT - fw - 44);

  // Wooden chalk tray lip highlight
  ctx.fillStyle = '#AC7E52';
  ctx.fillRect(fw, WORLD_HEIGHT - 44, WORLD_WIDTH - fw * 2, 7);

  // Resting chalk sticks & eraser on the bottom tray
  drawTrayChalk(ctx, 190, WORLD_HEIGHT - 27, '#F2F0E6', 38);
  drawTrayChalk(ctx, 250, WORLD_HEIGHT - 27, '#F7D560', 32);
  drawTrayChalk(ctx, 310, WORLD_HEIGHT - 27, '#EF6F6C', 28);
  drawTrayChalk(ctx, WORLD_WIDTH - 240, WORLD_HEIGHT - 27, '#6BC5E8', 34);
  // Felt eraser resting on tray
  ctx.fillStyle = '#383A40';
  ctx.fillRect(WORLD_WIDTH - 390, WORLD_HEIGHT - 36, 86, 18);
  ctx.fillStyle = '#DF955B';
  ctx.fillRect(WORLD_WIDTH - 390, WORLD_HEIGHT - 25, 86, 10);

  return canvas;
}

function drawTrayChalk(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, len: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, len, 7);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(x, y + 5, len, 2);
}

function lightenHex(hex: string, amt: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, ((num >> 16) & 255) + amt);
  const g = Math.min(255, ((num >> 8) & 255) + amt);
  const b = Math.min(255, (num & 255) + amt);
  return `rgb(${r},${g},${b})`;
}

function darkenHex(hex: string, amt: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, ((num >> 16) & 255) - amt);
  const g = Math.max(0, ((num >> 8) & 255) - amt);
  const b = Math.max(0, (num & 255) - amt);
  return `rgb(${r},${g},${b})`;
}

export function drawPlatformChalk(ctx: CanvasRenderingContext2D, p: MapPlatform, time: number): void {
  if (p.broken) return;
  ctx.save();
  let shakeX = 0;
  let shakeY = 0;
  if (p.breakWarning && p.breakWarning > 0) {
    shakeX = (Math.random() - 0.5) * 6;
    shakeY = (Math.random() - 0.5) * 4;
  }
  ctx.translate(p.x + shakeX, p.y + shakeY);

  const strokeColor = p.breakWarning && p.breakWarning > 0 ? '#EF6F6C' : p.oneWay ? '#C9EBD0' : '#F2F0E6';
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = p.oneWay ? 3.5 : 4.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (p.shape === 'circle' && p.radius) {
    ctx.fillStyle = 'rgba(242, 240, 230, 0.1)';
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Dashed inner geometry compass ring
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = 'rgba(242, 240, 230, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, p.radius * 0.62, time * 0.5, time * 0.5 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    return;
  }

  if (p.shape === 'tri') {
    const hw = p.w * 0.5;
    const hh = p.h * 0.5;
    ctx.fillStyle = 'rgba(247, 213, 96, 0.12)';
    ctx.strokeStyle = '#F7D560';
    ctx.beginPath();
    ctx.moveTo(0, -hh);
    ctx.lineTo(hw, hh);
    ctx.lineTo(-hw, hh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  const hw = p.w * 0.5;
  const hh = p.h * 0.5;
  if (p.oneWay) {
    // Dashed hand-drawn chalk shelf
    ctx.fillStyle = 'rgba(201, 235, 208, 0.12)';
    ctx.fillRect(-hw, -hh, p.w, p.h);
    ctx.beginPath();
    ctx.moveTo(-hw, -hh);
    ctx.lineTo(hw, -hh);
    ctx.stroke();
    ctx.setLineDash([12, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw + 4, hh);
    ctx.lineTo(hw - 4, hh);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    // Solid hatched chalk floor block
    ctx.fillStyle = 'rgba(242, 240, 230, 0.11)';
    ctx.fillRect(-hw, -hh, p.w, p.h);
    ctx.strokeRect(-hw, -hh, p.w, p.h);
    // Double sketch chalk pass for organic look
    ctx.strokeStyle = 'rgba(242, 240, 230, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let hx = -hw + 12; hx < hw - 8; hx += 22) {
      ctx.moveTo(hx, -hh + 3);
      ctx.lineTo(hx - 10, hh - 3);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawChalkPolyline(
  ctx: CanvasRenderingContext2D,
  d: DrawingEntity,
  elapsedTime: number
): void {
  if (d.points.length < 2) return;
  const remain = Math.max(0, d.expiresAt - elapsedTime);
  const fadeAlpha = remain < 3 ? 0.35 + (remain / 3) * 0.65 * (0.7 + 0.3 * Math.sin(elapsedTime * 16)) : 1;
  const hpRatio = Math.max(0.25, d.hp / d.maxHp);

  ctx.save();
  ctx.globalAlpha = fadeAlpha * (0.55 + 0.45 * hpRatio);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Dusty under-stroke glow
  ctx.strokeStyle = d.color;
  ctx.globalAlpha *= 0.26;
  ctx.lineWidth = d.type === 'wall' ? 24 : 16;
  tracePoints(ctx, d.points);
  ctx.stroke();

  // Main chalk stroke
  ctx.globalAlpha = fadeAlpha * (0.62 + 0.38 * hpRatio);
  ctx.strokeStyle = d.color;
  ctx.lineWidth = d.type === 'wall' ? 14 : d.type === 'oneway' ? 7 : 10;
  if (d.type === 'oneway') ctx.setLineDash([16, 8]);
  tracePoints(ctx, d.points);
  ctx.stroke();
  ctx.setLineDash([]);

  // Secondary rough chalk edge pass
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.translate(1.5, -1.5);
  tracePoints(ctx, d.points);
  ctx.stroke();
  ctx.translate(-1.5, 1.5);

  // Special type signifiers (spikes / spring coils)
  if (d.type === 'spike') {
    ctx.strokeStyle = '#EF6F6C';
    ctx.lineWidth = 2.5;
    for (let i = 1; i < d.points.length; i++) {
      const a = d.points[i - 1];
      const b = d.points[i];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      const count = Math.max(1, Math.floor(segLen / 18));
      const nx = -(b.y - a.y) / (segLen || 1);
      const ny = (b.x - a.x) / (segLen || 1);
      for (let s = 0; s < count; s++) {
        const t0 = s / count;
        const t1 = (s + 1) / count;
        const tm = (t0 + t1) * 0.5;
        ctx.beginPath();
        ctx.moveTo(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0);
        ctx.lineTo(a.x + (b.x - a.x) * tm + nx * 13, a.y + (b.y - a.y) * tm + ny * 13);
        ctx.lineTo(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1);
        ctx.stroke();
      }
    }
  } else if (d.type === 'spring') {
    ctx.strokeStyle = '#FFF3B0';
    ctx.lineWidth = 2.5;
    for (let i = 1; i < d.points.length; i++) {
      const a = d.points[i - 1];
      const b = d.points[i];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(2, Math.floor(segLen / 12));
      const nx = -(b.y - a.y) / (segLen || 1);
      const ny = (b.x - a.x) / (segLen || 1);
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const side = s % 2 === 0 ? -8 : 8;
        const px = a.x + (b.x - a.x) * t + nx * side;
        const py = a.y + (b.y - a.y) * t + ny * side;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  ctx.restore();
}

function tracePoints(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
}

export function drawStickPlayer(
  ctx: CanvasRenderingContext2D,
  p: PlayerState,
  isSelf: boolean,
  showTeamRing: boolean,
  time: number
): void {
  if (!p.alive) return;

  ctx.save();
  ctx.translate(p.x, p.y);

  // Invincible blink aura
  if (p.invincibleTimer > 0) {
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 24);
    ctx.strokeStyle = '#F7D560';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Team ring under feet
  if (showTeamRing) {
    ctx.strokeStyle = p.team === 0 ? '#F2F0E6' : '#F7D560';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 32, 20, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Hurt distortion shake
  const hurt = p.hurtTimer > 0;
  if (hurt) {
    ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 5);
  }

  // Apply squash & stretch
  ctx.scale(p.squashX, p.squashY);

  const strokeCol = hurt
    ? '#EF6F6C'
    : p.status.freezeTimer > 0
    ? '#6BC5E8'
    : p.status.inkTimer > 0
    ? '#F29CC9'
    : p.chalkColor;

  const isRunning = p.grounded && Math.abs(p.vx) > 25;
  const stride = isRunning ? Math.sin(p.walkCycle) * 14 : 0;
  const bob = isRunning ? Math.abs(Math.cos(p.walkCycle)) * -3.5 : Math.sin(time * 3.5 + p.x * 0.01) * 1.5;

  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft chalk outline halo
  ctx.save();
  ctx.shadowColor = strokeCol;
  ctx.shadowBlur = hurt ? 10 : 3;

  // Legs
  ctx.beginPath();
  if (!p.grounded) {
    // Jump pose
    ctx.moveTo(0, 12 + bob);
    ctx.lineTo(-10 * p.facing, 26);
    ctx.moveTo(0, 12 + bob);
    ctx.lineTo(12 * p.facing, 22);
  } else {
    ctx.moveTo(0, 12 + bob);
    ctx.lineTo(-stride, 32);
    ctx.moveTo(0, 12 + bob);
    ctx.lineTo(stride, 32);
  }
  ctx.stroke();

  // Torso
  ctx.beginPath();
  ctx.moveTo(0, -10 + bob);
  ctx.lineTo(0, 13 + bob);
  ctx.stroke();

  // Back arm
  ctx.beginPath();
  ctx.moveTo(0, -5 + bob);
  ctx.lineTo(-11 * p.facing + stride * 0.35, 6 + bob);
  ctx.stroke();

  // Head
  ctx.fillStyle = hurt ? 'rgba(239, 111, 108, 0.3)' : 'rgba(25, 52, 41, 0.85)';
  ctx.beginPath();
  ctx.arc(0, -21 + bob, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Expressive eyes
  ctx.fillStyle = strokeCol;
  const eyeX = p.facing * 4;
  ctx.beginPath();
  ctx.arc(eyeX - 2, -22 + bob, 1.8, 0, Math.PI * 2);
  ctx.arc(eyeX + 4, -22 + bob, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Hat / Accessory
  drawPlayerHat(ctx, p.hat, p.facing, bob, strokeCol);

  // Front arm & Weapon
  ctx.save();
  ctx.translate(0, -5 + bob);
  const swingOffset = p.attackTimer > 0 ? Math.sin((p.attackTimer / 0.26) * Math.PI) * 1.1 * p.facing : 0;
  ctx.rotate(p.aimAngle + swingOffset);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(15, 2);
  ctx.stroke();
  drawWeaponSprite(ctx, p.weapon, 15, 2, p.status.nextAttackBurn);
  ctx.restore();

  // Active eraser sweep icon in front
  if (p.eraserAnimTimer > 0) {
    ctx.save();
    ctx.rotate(p.aimAngle);
    ctx.translate(42, Math.sin(time * 40) * 8);
    ctx.fillStyle = '#383A40';
    ctx.fillRect(-14, -10, 28, 20);
    ctx.fillStyle = '#DF955B';
    ctx.fillRect(-14, 0, 28, 10);
    ctx.strokeStyle = '#F2F0E6';
    ctx.lineWidth = 2;
    ctx.strokeRect(-14, -10, 28, 20);
    ctx.restore();
  }

  ctx.restore();

  // Status icons above head
  if (p.status.burnTimer > 0) {
    ctx.fillStyle = '#EF6F6C';
    ctx.beginPath();
    ctx.arc(0, -44, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (p.status.freezeTimer > 0) {
    ctx.strokeStyle = '#6BC5E8';
    ctx.lineWidth = 2;
    ctx.strokeRect(-16, -34, 32, 66);
  }

  ctx.restore();

  // World-space floating nameplate & compact HP bar (always crisp & unscaled)
  ctx.save();
  ctx.translate(p.x, p.y - 46);
  ctx.font = '600 13px "Klee One", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = isSelf ? '#F7D560' : 'rgba(242,240,230,0.92)';
  ctx.fillText(isSelf ? `YOU · ${p.name}` : p.name, 0, -10);

  const bw = 44;
  ctx.fillStyle = 'rgba(12, 28, 22, 0.72)';
  ctx.fillRect(-bw * 0.5, -5, bw, 5);
  const ratio = Math.max(0, p.hp / p.maxHp);
  ctx.fillStyle = ratio > 0.5 ? '#88DE9D' : ratio > 0.25 ? '#F7D560' : '#EF6F6C';
  ctx.fillRect(-bw * 0.5, -5, bw * ratio, 5);
  ctx.restore();
}

function drawPlayerHat(
  ctx: CanvasRenderingContext2D,
  hat: PlayerState['hat'],
  facing: 1 | -1,
  bob: number,
  color: string
): void {
  if (hat === 'headband') {
    ctx.strokeStyle = '#EF6F6C';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-12, -26 + bob);
    ctx.lineTo(12, -26 + bob);
    ctx.moveTo(-12 * facing, -26 + bob);
    ctx.lineTo(-22 * facing, -21 + bob);
    ctx.stroke();
  } else if (hat === 'cap') {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, -25 + bob, 11, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(0, -27 + bob, 17 * facing, 3.5);
  } else if (hat === 'crown') {
    ctx.strokeStyle = '#F7D560';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-9, -31 + bob);
    ctx.lineTo(-7, -41 + bob);
    ctx.lineTo(0, -35 + bob);
    ctx.lineTo(7, -41 + bob);
    ctx.lineTo(9, -31 + bob);
    ctx.closePath();
    ctx.stroke();
  } else if (hat === 'halo') {
    ctx.strokeStyle = '#F7D560';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, -39 + bob, 11, 3.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (hat === 'glasses') {
    ctx.strokeStyle = '#F2F0E6';
    ctx.lineWidth = 2;
    ctx.strokeRect(facing * 2 - 6, -25 + bob, 6, 5);
    ctx.strokeRect(facing * 2 + 1, -25 + bob, 6, 5);
  }
}

export function drawWeaponSprite(
  ctx: CanvasRenderingContext2D,
  weapon: WeaponId,
  x: number,
  y: number,
  burnReady: boolean
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const glow = burnReady ? '#EF6F6C' : null;
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 10;
  }

  switch (weapon) {
    case 'chalk_sword':
      ctx.strokeStyle = '#F2F0E6';
      ctx.fillStyle = '#F2F0E6';
      ctx.fillRect(2, -3.5, 34, 7);
      ctx.beginPath();
      ctx.moveTo(36, -3.5);
      ctx.lineTo(44, 0);
      ctx.lineTo(36, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#F7D560';
      ctx.beginPath();
      ctx.moveTo(2, -9);
      ctx.lineTo(2, 9);
      ctx.stroke();
      break;
    case 'ruler_blade':
      ctx.fillStyle = '#F7D560';
      ctx.fillRect(0, -5, 58, 10);
      ctx.strokeStyle = '#5C3E24';
      ctx.lineWidth = 1.5;
      for (let i = 6; i < 56; i += 7) {
        ctx.beginPath();
        ctx.moveTo(i, -5);
        ctx.lineTo(i, 0);
        ctx.stroke();
      }
      break;
    case 'chalk_sling':
      ctx.strokeStyle = '#B8E0D2';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(14, -10);
      ctx.moveTo(0, 0);
      ctx.lineTo(14, 10);
      ctx.stroke();
      ctx.strokeStyle = '#F2F0E6';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(14, -10);
      ctx.lineTo(5, 0);
      ctx.lineTo(14, 10);
      ctx.stroke();
      break;
    case 'giant_eraser':
      ctx.fillStyle = '#383A40';
      ctx.fillRect(4, -12, 34, 24);
      ctx.fillStyle = '#DF955B';
      ctx.fillRect(4, 0, 34, 12);
      ctx.strokeStyle = '#F2F0E6';
      ctx.strokeRect(4, -12, 34, 24);
      break;
    case 'chalk_launcher':
      ctx.fillStyle = '#5D6E68';
      ctx.fillRect(-4, -9, 34, 18);
      ctx.strokeStyle = '#F6AA68';
      ctx.strokeRect(-4, -9, 34, 18);
      ctx.fillStyle = '#F2F0E6';
      ctx.fillRect(26, -5, 8, 10);
      break;
    case 'compass':
      ctx.strokeStyle = '#A5C9FF';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(28, -9);
      ctx.moveTo(0, 0);
      ctx.lineTo(28, 9);
      ctx.stroke();
      ctx.fillStyle = '#F2F0E6';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'protractor':
      ctx.strokeStyle = '#C796EA';
      ctx.fillStyle = 'rgba(199, 150, 234, 0.28)';
      ctx.beginPath();
      ctx.arc(6, 0, 18, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'eraser_hammer':
      ctx.strokeStyle = '#C99B6D';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(26, 0);
      ctx.stroke();
      ctx.fillStyle = '#383A40';
      ctx.fillRect(20, -18, 22, 36);
      ctx.fillStyle = '#E09F7D';
      ctx.fillRect(20, -18, 22, 11);
      ctx.strokeStyle = '#F2F0E6';
      ctx.lineWidth = 2;
      ctx.strokeRect(20, -18, 22, 36);
      break;
    case 'red_wand':
      ctx.strokeStyle = '#D99E6C';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(30, 0);
      ctx.stroke();
      ctx.fillStyle = '#EF6F6C';
      ctx.beginPath();
      ctx.arc(33, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'blue_bow':
      ctx.strokeStyle = '#6BC5E8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 22, -1.1, 1.1);
      ctx.stroke();
      ctx.strokeStyle = '#F2F0E6';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(10, -20);
      ctx.lineTo(10, 20);
      ctx.stroke();
      break;
    case 'marker_gun':
      ctx.fillStyle = '#F29CC9';
      ctx.fillRect(0, -6, 24, 12);
      ctx.fillStyle = '#F2F0E6';
      ctx.fillRect(24, -3, 7, 6);
      ctx.fillRect(2, 6, 7, 9);
      break;
    case 'notebook':
      ctx.fillStyle = '#F5E6C4';
      ctx.fillRect(0, -12, 20, 24);
      ctx.strokeStyle = '#4B6B5C';
      ctx.strokeRect(0, -12, 20, 24);
      ctx.beginPath();
      ctx.moveTo(5, -5);
      ctx.lineTo(15, -5);
      ctx.moveTo(5, 1);
      ctx.lineTo(15, 1);
      ctx.stroke();
      break;
  }

  ctx.restore();
}

export function drawProjectileChalk(ctx: CanvasRenderingContext2D, pr: ProjectileEntity): void {
  ctx.save();
  ctx.translate(pr.x, pr.y);
  ctx.rotate(pr.angle ?? 0);

  if (pr.kind === 'wave_slash') {
    ctx.strokeStyle = pr.color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(-8, 0, pr.radius, -1.0, 1.0);
    ctx.stroke();
  } else if (pr.kind === 'paper_plane' || pr.kind === 'paper_soldier') {
    ctx.fillStyle = pr.color;
    ctx.strokeStyle = '#315444';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pr.radius + 5, 0);
    ctx.lineTo(-pr.radius, -pr.radius * 0.72);
    ctx.lineTo(-pr.radius * 0.45, 0);
    ctx.lineTo(-pr.radius, pr.radius * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (pr.kind === 'arrow' || pr.kind === 'freeze_arrow' || pr.kind === 'protractor_dart') {
    ctx.strokeStyle = pr.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(12, 0);
    ctx.moveTo(6, -5);
    ctx.lineTo(13, 0);
    ctx.lineTo(6, 5);
    ctx.stroke();
  } else if (pr.kind === 'spark_bolt') {
    ctx.strokeStyle = '#F7D560';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.lineTo(-6, 5);
    ctx.lineTo(4, -5);
    ctx.lineTo(14, 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = pr.color;
    ctx.beginPath();
    ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.restore();
}

export function drawHazardChalk(ctx: CanvasRenderingContext2D, h: HazardEntity, time: number): void {
  ctx.save();
  ctx.translate(h.x, h.y);
  const alpha = h.life < 0.8 ? Math.max(0.2, h.life / 0.8) : 1;
  ctx.globalAlpha = alpha;

  if (h.kind === 'barrier_ring') {
    ctx.strokeStyle = h.color;
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 8]);
    ctx.rotate(time * 2.4);
    ctx.beginPath();
    ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (h.kind === 'gravity_vortex') {
    ctx.strokeStyle = '#C18CE8';
    ctx.lineWidth = 3;
    for (let r = 20; r <= h.radius; r += 34) {
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.85 + 0.15 * Math.sin(time * 9 + r)), time * 4 + r, time * 4 + r + 3.2);
      ctx.stroke();
    }
  } else if (h.kind === 'fire_pillar') {
    const hw = (h.width ?? 72) * 0.5;
    const hh = (h.height ?? 220) * 0.5;
    const grad = ctx.createLinearGradient(0, hh, 0, -hh);
    grad.addColorStop(0, 'rgba(239, 111, 108, 0.72)');
    grad.addColorStop(1, 'rgba(247, 213, 96, 0.12)');
    ctx.fillStyle = grad;
    ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
    ctx.strokeStyle = '#EF6F6C';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
  } else if (h.kind === 'ink_pool') {
    ctx.fillStyle = 'rgba(242, 156, 201, 0.28)';
    ctx.strokeStyle = '#F29CC9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, h.radius, h.radius * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (h.kind === 'shock_wave') {
    ctx.strokeStyle = h.color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, h.radius, Math.PI, 0);
    ctx.stroke();
  } else if (h.kind === 'teacher_eraser') {
    const hw = (h.width ?? 140) * 0.5;
    const hh = (h.height ?? 82) * 0.5;
    ctx.fillStyle = '#383A40';
    ctx.fillRect(-hw, -hh, hw * 2, hh * 1.4);
    ctx.fillStyle = '#DF955B';
    ctx.fillRect(-hw, hh * 0.4, hw * 2, hh * 0.6);
    ctx.strokeStyle = '#F2F0E6';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
    ctx.fillStyle = '#F2F0E6';
    ctx.font = 'bold 16px "Klee One", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('先生', 0, -4);
  } else if (h.kind === 'math_symbol') {
    ctx.strokeStyle = '#F7D560';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#F7D560';
    ctx.font = 'bold 28px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(h.label ?? 'π', 0, 1);
  } else if (h.kind === 'doodle_npc') {
    ctx.strokeStyle = '#EF6F6C';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#EF6F6C';
    ctx.beginPath();
    ctx.arc(-9, -6, 3.5, 0, Math.PI * 2);
    ctx.arc(9, -6, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-10, 10);
    ctx.lineTo(-4, 4);
    ctx.lineTo(4, 12);
    ctx.lineTo(10, 4);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawSlashVisual(ctx: CanvasRenderingContext2D, sl: AttackSlashVisual): void {
  const progress = 1 - sl.life / sl.maxLife;
  ctx.save();
  ctx.translate(sl.x, sl.y);
  ctx.rotate(sl.angle);
  ctx.globalAlpha = Math.max(0, 1 - progress);

  if (sl.kind === 'erase_sweep') {
    ctx.strokeStyle = sl.color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, sl.range * (0.45 + 0.55 * progress), 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = sl.color;
    ctx.lineWidth = sl.kind === 'hammer' || sl.kind === 'eraser' ? 14 : 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, sl.range * 0.78, -sl.arc * 0.5, sl.arc * 0.5);
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, sl.range * 0.84, -sl.arc * 0.42, sl.arc * 0.42);
    ctx.stroke();
  }

  ctx.restore();
}
