import {
  AttackKind,
  FloatingCallout,
  INK_TYPES,
  InkParticle,
  InkType,
  MapId,
  PlayerSim,
  PlayerState,
  QualityPreset,
  RN_HEAD,
  RN_L_ELBOW,
  RN_L_FOOT,
  RN_L_HAND,
  RN_L_KNEE,
  RN_PELVIS,
  RN_R_ELBOW,
  RN_R_HAND,
  RN_R_KNEE,
  RN_TORSO,
  SurfaceFace,
  Team,
  TEAM_COLORS,
  WeaponId,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../shared/types';
import { PaintPhysicsWorld } from '../shared/physics';

export class PaintRenderer {
  private particles: InkParticle[] = [];
  private particleCursor = 0;
  private callouts: FloatingCallout[] = [];
  private nextCalloutId = 1;
  private shakeX = 0;
  private shakeY = 0;
  private shakePower = 0;
  private cachedBgMap: MapId | null = null;
  private cachedBgCanvas: HTMLCanvasElement | null = null;
  private explosions: Array<{ x: number; y: number; r: number; maxR: number; team: Team; life: number }> = [];

  constructor() {
    // Pre-allocate object pool of 450 ink particles to eliminate GC stalls
    for (let i = 0; i < 450; i++) {
      this.particles.push({
        active: false, x: 0, y: 0, vx: 0, vy: 0, size: 4,
        team: Team.ORANGE, inkType: InkType.NORMAL, inkAmount: 1,
        life: 0, maxLife: 1, gravityScale: 1, drip: false, visualOnly: true,
      });
    }
  }

  getActiveParticleCount(): number {
    let count = 0;
    for (let i = 0; i < this.particles.length; i++) if (this.particles[i].active) count++;
    return count;
  }

  addShake(power: number, preset: QualityPreset): void {
    this.shakePower = Math.min(24, Math.max(this.shakePower, power * preset.shakeMult));
  }

  spawnSplash(x: number, y: number, team: Team, inkType: InkType, count: number, preset: QualityPreset, drip = false): void {
    const budget = Math.max(1, Math.round(count * preset.effectsMult));
    const maxActive = preset.maxParticles;
    let activeNow = this.getActiveParticleCount();

    for (let i = 0; i < budget; i++) {
      if (activeNow >= maxActive) break;
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      const ang = drip ? (Math.PI * 0.5 + (Math.random() - 0.5) * 0.3) : Math.random() * Math.PI * 2;
      const spd = drip ? (30 + Math.random() * 80) : (120 + Math.random() * 340);
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 14;
      p.y = y + (Math.random() - 0.5) * 14;
      p.vx = Math.cos(ang) * spd;
      p.vy = drip ? Math.abs(Math.sin(ang) * spd) : Math.sin(ang) * spd - 120;
      p.size = drip ? (4 + Math.random() * 4) : (3 + Math.random() * 8);
      p.team = team;
      p.inkType = inkType;
      p.inkAmount = 0.5 + Math.random() * 0.5;
      p.maxLife = drip ? 0.85 : (0.35 + Math.random() * 0.5);
      p.life = p.maxLife;
      p.gravityScale = inkType === InkType.GRAVITY ? 0.3 : 1.1;
      p.drip = drip;
      p.visualOnly = true;
      activeNow++;
    }
  }

  spawnExplosion(x: number, y: number, radius: number, team: Team, inkType: InkType, preset: QualityPreset): void {
    this.explosions.push({ x, y, r: 16, maxR: radius, team, life: 0.34 });
    this.spawnSplash(x, y, team, inkType, 26, preset);
    this.addShake(14, preset);
  }

  spawnCallout(x: number, y: number, text: string, color: string, size = 24, subText?: string): void {
    this.callouts.push({
      id: this.nextCalloutId++,
      x, y, vy: -75, text, subText, color, size, life: 0.9, maxLife: 0.9,
    });
    if (this.callouts.length > 24) this.callouts.shift();
  }

  updateEffects(dt: number): void {
    // Decay screen shake
    if (this.shakePower > 0.2) {
      this.shakeX = (Math.random() - 0.5) * 2 * this.shakePower;
      this.shakeY = (Math.random() - 0.5) * 2 * this.shakePower;
      this.shakePower *= Math.exp(-16 * dt);
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
      this.shakePower = 0;
    }

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += 1200 * p.gravityScale * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < 48 || p.x > WORLD_WIDTH - 48 || p.y < 48 || p.y > WORLD_HEIGHT - 48) {
        p.active = false;
      }
    }

    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.life -= dt;
      ex.r += (ex.maxR - ex.r) * 14 * dt;
      if (ex.life <= 0) this.explosions.splice(i, 1);
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.y += c.vy * dt;
      c.vy *= Math.exp(-2.8 * dt);
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  private ensureBackground(world: PaintPhysicsWorld, bgDetail: boolean): HTMLCanvasElement {
    if (this.cachedBgCanvas && this.cachedBgMap === world.mapId) {
      return this.cachedBgCanvas;
    }
    const c = document.createElement('canvas');
    c.width = WORLD_WIDTH;
    c.height = WORLD_HEIGHT;
    const g = c.getContext('2d')!;
    const m = world.map;

    // Industrial daylight or gravity-chamber gradient backdrop
    const grad = g.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    grad.addColorStop(0, m.bgTop);
    grad.addColorStop(1, m.bgBottom);
    g.fillStyle = grad;
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    if (bgDetail) {
      // Blueprint grid lines
      g.strokeStyle = m.gridColor;
      g.lineWidth = 1;
      for (let x = 0; x <= WORLD_WIDTH; x += 64) {
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, WORLD_HEIGHT); g.stroke();
      }
      for (let y = 0; y <= WORLD_HEIGHT; y += 64) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(WORLD_WIDTH, y); g.stroke();
      }

      // Architectural silhouette steel girders & skylights
      g.fillStyle = 'rgba(0,0,0,0.04)';
      for (let x = 140; x < WORLD_WIDTH; x += 380) {
        g.fillRect(x, 0, 44, WORLD_HEIGHT);
        g.fillRect(x + 60, 0, 12, WORLD_HEIGHT);
      }
      g.fillStyle = 'rgba(255,255,255,0.22)';
      for (let x = 220; x < WORLD_WIDTH - 220; x += 480) {
        g.fillRect(x, 48, 220, 180);
      }
      // Diagonal industrial truss accent
      g.strokeStyle = 'rgba(0,0,0,0.05)';
      g.lineWidth = 6;
      for (let x = 0; x < WORLD_WIDTH; x += 320) {
        g.beginPath(); g.moveTo(x, 972); g.lineTo(x + 160, 810); g.lineTo(x + 320, 972); g.stroke();
      }
    }

    this.cachedBgMap = world.mapId;
    this.cachedBgCanvas = c;
    return c;
  }

  render(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    world: PaintPhysicsWorld,
    localId: string,
    preset: QualityPreset
  ): { scale: number; offsetX: number; offsetY: number } {
    const scale = Math.min(viewportW / WORLD_WIDTH, viewportH / WORLD_HEIGHT);
    const drawW = WORLD_WIDTH * scale;
    const drawH = WORLD_HEIGHT * scale;
    const offsetX = (viewportW - drawW) * 0.5;
    const offsetY = (viewportH - drawH) * 0.5;

    ctx.fillStyle = '#0F1419';
    ctx.fillRect(0, 0, viewportW, viewportH);

    ctx.save();
    ctx.translate(offsetX + this.shakeX * scale, offsetY + this.shakeY * scale);
    ctx.scale(scale, scale);

    // 1. Background (cached)
    const bg = this.ensureBackground(world, preset.bgDetail);
    ctx.drawImage(bg, 0, 0);

    // 2. Gravity / Domination zones (under platforms)
    this.renderZones(ctx, world);

    // 3. Platforms (with crumbling shake & architectural bevels)
    this.renderPlatforms(ctx, world);

    // 4. Batched Ink Paint Surface Cells (with color-blind-safe physics patterns!)
    this.renderPaintCells(ctx, world);

    // 5. Gimmicks (v1.0 + 8 new v1.1 physics gimmicks)
    this.renderGimmicks(ctx, world);

    // 5b. v1.1 Active Ink Mix Reaction / Vacuum / Gravity Lock Fields
    this.renderActiveFields(ctx, world);

    // 6. Grapple wire tethers & v1.1 Ink Rope (taut/slack pendulum line + anchor pin)
    for (const p of world.players) {
      if (p.state === PlayerState.KO) continue;
      if (p.grappleActive) {
        ctx.strokeStyle = TEAM_COLORS[p.team].bright;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(p.x + p.w * 0.5, p.y + p.h * 0.45);
        ctx.lineTo(p.grappleX, p.grappleY);
        ctx.stroke();
        ctx.fillStyle = TEAM_COLORS[p.team].main;
        ctx.beginPath();
        ctx.arc(p.grappleX, p.grappleY, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      if (p.ropeActive) {
        const sx = p.x + p.w * 0.5;
        const sy = p.y + p.h * 0.42;
        const col = TEAM_COLORS[p.team];
        ctx.save();
        ctx.strokeStyle = '#0F1419';
        ctx.lineWidth = p.ropeTaut ? 7 : 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        if (p.ropeTaut) {
          ctx.lineTo(p.ropeAnchorX, p.ropeAnchorY);
        } else {
          ctx.quadraticCurveTo((sx + p.ropeAnchorX) * 0.5, (sy + p.ropeAnchorY) * 0.5 + 32, p.ropeAnchorX, p.ropeAnchorY);
        }
        ctx.stroke();
        ctx.strokeStyle = p.ropeTaut ? '#FFFFFF' : col.bright;
        ctx.lineWidth = p.ropeTaut ? 3.5 : 2.8;
        ctx.stroke();
        ctx.fillStyle = col.main;
        ctx.beginPath(); ctx.arc(p.ropeAnchorX, p.ropeAnchorY, 9, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 7. Projectiles (incl. spinning disc, boomerang blade, gravity anchor core)
    for (const pr of world.projectiles) {
      const col = TEAM_COLORS[pr.team];
      if (pr.weapon === WeaponId.PAINT_DISC) {
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(world.time * 18);
        ctx.fillStyle = col.main;
        ctx.beginPath(); ctx.arc(0, 0, pr.radius, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = col.bright;
        ctx.fillRect(-pr.radius * 0.7, -2.5, pr.radius * 1.4, 5);
        ctx.restore();
      } else if (pr.weapon === WeaponId.PAINT_BOOMERANG) {
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(world.time * 22);
        ctx.strokeStyle = col.main;
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, pr.radius, -1.1, 1.1); ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(0, 0, pr.radius, -0.9, 0.9); ctx.stroke();
        ctx.restore();
      } else if (pr.isAnchor) {
        ctx.fillStyle = '#312E81';
        ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#A5B4FC';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#818CF8';
        ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.radius * 0.45, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = col.main;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = col.bright;
        ctx.beginPath();
        ctx.arc(pr.x - pr.radius * 0.25, pr.y - pr.radius * 0.25, pr.radius * 0.42, 0, Math.PI * 2);
        ctx.fill();
        if (pr.isSpecial || pr.inkType === InkType.EXPLODE) {
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, pr.radius + 3, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // 8. Players (Normal & Articulated 10-Part Ragdoll)
    for (const p of world.players) {
      if (p.state === PlayerState.KO) continue;
      this.renderPlayer(ctx, p, p.id === localId, world.time);
    }

    // 9. Explosion rings
    for (const ex of this.explosions) {
      const alpha = Math.max(0, ex.life / 0.34);
      ctx.strokeStyle = TEAM_COLORS[ex.team].bright;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 10 * alpha + 2;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, ex.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = TEAM_COLORS[ex.team].main;
      ctx.globalAlpha = alpha * 0.22;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 10. Pooled Ink Particles
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      const alpha = Math.max(0.2, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.team === Team.NEUTRAL ? '#64748B' : TEAM_COLORS[pt.team].main;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 11. Floating damage & combo callouts
    for (const c of this.callouts) {
      const alpha = Math.max(0, Math.min(1, c.life / (c.maxLife * 0.5)));
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${c.size}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0F1419';
      ctx.strokeText(c.text, c.x, c.y);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y);
      if (c.subText) {
        ctx.font = `700 ${Math.round(c.size * 0.58)}px "JetBrains Mono", monospace`;
        ctx.strokeText(c.subText, c.x, c.y + 18);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(c.subText, c.x, c.y + 18);
      }
    }
    ctx.globalAlpha = 1;

    ctx.restore();
    return { scale, offsetX, offsetY };
  }

  private renderZones(ctx: CanvasRenderingContext2D, world: PaintPhysicsWorld): void {
    for (const g of world.map.gimmicks) {
      if (g.kind === 'GRAVITY_LOW' || g.kind === 'GRAVITY_REVERSE') {
        const rev = g.kind === 'GRAVITY_REVERSE';
        ctx.fillStyle = rev ? 'rgba(244,63,94,0.11)' : 'rgba(99,102,241,0.11)';
        ctx.fillRect(g.x, g.y, g.w, g.h);
        ctx.strokeStyle = rev ? 'rgba(244,63,94,0.45)' : 'rgba(99,102,241,0.45)';
        ctx.setLineDash([12, 10]);
        ctx.lineWidth = 2;
        ctx.strokeRect(g.x, g.y, g.w, g.h);
        ctx.setLineDash([]);
        // Floating arrows
        ctx.fillStyle = rev ? 'rgba(244,63,94,0.35)' : 'rgba(99,102,241,0.35)';
        const drift = (world.time * 55) % 64;
        for (let y = g.y + g.h - drift; y > g.y + 16; y -= 64) {
          for (let x = g.x + 36; x < g.x + g.w - 24; x += 80) {
            ctx.beginPath();
            ctx.moveTo(x, y - 10);
            ctx.lineTo(x + 9, y + 6);
            ctx.lineTo(x - 9, y + 6);
            ctx.closePath();
            ctx.fill();
          }
        }
      } else if (g.kind === 'DOMINATION' && world.modeId === 'INK_DOMINATION') {
        const col = TEAM_COLORS[world.domOwner];
        ctx.fillStyle = col.bgTint;
        ctx.fillRect(g.x, g.y, g.w, g.h);
        ctx.strokeStyle = col.main;
        ctx.lineWidth = 3;
        ctx.setLineDash([14, 8]);
        ctx.strokeRect(g.x, g.y, g.w, g.h);
        ctx.setLineDash([]);
        ctx.font = '700 22px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = col.main;
        ctx.fillText('ZONE', g.x + g.w * 0.5, g.y + 30);
      }
    }
  }

  private renderPlatforms(ctx: CanvasRenderingContext2D, world: PaintPhysicsWorld): void {
    const m = world.map;
    for (const p of world.platforms) {
      if (!p.solid) {
        // Dashed ghost showing respawning ruin platform
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.setLineDash([8, 8]);
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x, p.y, p.def.w, p.def.h);
        ctx.setLineDash([]);
        continue;
      }
      const shake = p.crumbleTimer > 0 ? Math.sin(world.time * 48) * 3 : 0;
      const rx = p.x + shake;
      const ry = p.y;

      ctx.fillStyle = m.platformFill;
      ctx.fillRect(rx, ry, p.def.w, p.def.h);

      // Subtle top bevel & edge stroke
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(rx, ry, p.def.w, 6);
      ctx.strokeStyle = p.crumbleTimer > 0 ? '#F59E0B' : m.platformEdge;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(rx + 1, ry + 1, p.def.w - 2, p.def.h - 2);

      // Hazard corner markings for high bounce or slippery platforms
      if ((p.def.restitution ?? 0) > 0.85) {
        ctx.fillStyle = '#A855F7';
        ctx.fillRect(rx, ry + p.def.h / 2 - 2, p.def.w, 4);
      } else if ((p.def.frictionMult ?? 1) < 0.5) {
        ctx.fillStyle = 'rgba(56,189,248,0.45)';
        ctx.fillRect(rx, ry, p.def.w, 4);
      }
    }
  }

  private renderPaintCells(ctx: CanvasRenderingContext2D, world: PaintPhysicsWorld): void {
    const cells = world.cells;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (c.owner === Team.NEUTRAL || c.amount <= 0.05) continue;
      const col = TEAM_COLORS[c.owner];
      const thick = 8 + c.amount * 9;

      let rx = c.x;
      let ry = c.y;
      let rw = c.w + 0.6;
      let rh = thick;

      if (c.face === SurfaceFace.TOP) {
        ry = c.y - 3;
      } else if (c.face === SurfaceFace.BOTTOM) {
        ry = c.y + c.h - thick + 3;
      } else if (c.face === SurfaceFace.LEFT) {
        rx = c.x - 3;
        rw = thick;
        rh = c.h + 0.6;
      } else {
        rx = c.x + c.w - thick + 3;
        rw = thick;
        rh = c.h + 0.6;
      }

      ctx.fillStyle = col.main;
      ctx.fillRect(rx, ry, rw, rh);

      // Glossy wet highlight strip
      ctx.fillStyle = col.bright;
      if (c.face === SurfaceFace.TOP || c.face === SurfaceFace.BOTTOM) {
        ctx.fillRect(rx, ry + 1, rw, Math.max(2, rh * 0.28));
      } else {
        ctx.fillRect(rx + 1, ry, Math.max(2, rw * 0.28), rh);
      }

      // Color-blind-safe visual cue per ink physics type!
      if (c.inkType !== InkType.NORMAL) {
        ctx.fillStyle = INK_TYPES[c.inkType].badgeColor;
        const cx = rx + rw * 0.5;
        const cy = ry + rh * 0.5;
        if (c.inkType === InkType.SLIP) {
          ctx.fillRect(cx - 5, cy - 1, 10, 2);
        } else if (c.inkType === InkType.BOUNCE) {
          ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, Math.PI * 2); ctx.fill();
        } else if (c.inkType === InkType.GRIP) {
          ctx.fillRect(cx - 4, cy - 2, 2.5, 4); ctx.fillRect(cx + 1.5, cy - 2, 2.5, 4);
        } else if (c.inkType === InkType.BOOST) {
          ctx.fillRect(cx - 4, cy - 2, 8, 2);
        } else if (c.inkType === InkType.EXPLODE && ((world.tick + c.id) % 24 < 12)) {
          ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill();
        } else if (c.inkType === InkType.STICKY) {
          ctx.fillStyle = '#0F1419';
          ctx.fillRect(cx - 3, cy - 3, 6, 6);
        } else if (c.inkType === InkType.GRAVITY) {
          ctx.fillRect(cx - 2, cy - 4, 4, 4);
        } else if (c.inkType === InkType.MAGNET) {
          ctx.strokeStyle = '#E0E7FF'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(cx, cy, 3.2, Math.PI, 0); ctx.stroke();
        } else if (c.inkType === InkType.HARDEN) {
          ctx.fillRect(cx - 3.5, cy - 3.5, 7, 7);
        } else if (c.inkType === InkType.FOAM) {
          ctx.beginPath(); ctx.arc(cx - 2.5, cy, 2.2, 0, Math.PI * 2); ctx.arc(cx + 2.5, cy, 2.2, 0, Math.PI * 2); ctx.fill();
        } else if (c.inkType === InkType.WIND) {
          ctx.fillRect(cx - 5, cy - 2, 10, 1.8); ctx.fillRect(cx - 3, cy + 1, 8, 1.8);
        } else if (c.inkType === InkType.FREEZE) {
          ctx.fillRect(cx - 4, cy - 0.8, 8, 1.6); ctx.fillRect(cx - 0.8, cy - 4, 1.6, 8);
        }
      }

      // Hanging drip bead on wet ceilings
      if (c.face === SurfaceFace.BOTTOM && c.wetness > 0.35 && (c.id % 3 === 0)) {
        const drop = Math.sin(world.time * 4 + c.id) * 4 + 6;
        ctx.fillStyle = col.main;
        ctx.beginPath();
        ctx.arc(rx + rw * 0.5, ry + rh + drop * 0.6, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private renderActiveFields(ctx: CanvasRenderingContext2D, world: PaintPhysicsWorld): void {
    for (const f of world.activeFields) {
      const alpha = Math.max(0.15, Math.min(1, f.life / Math.max(0.25, f.maxLife * 0.45)));
      ctx.save();
      ctx.globalAlpha = alpha * 0.22;
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2); ctx.fill();

      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, world.time * 2.2, world.time * 2.2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Inner swirling rings for tornado / magnet / gravity lock
      if (f.kind === 'GRAVITY_TORNADO' || f.kind === 'MAGNETIC_FIELD' || f.kind === 'GRAVITY_LOCK' || f.kind === 'VACUUM') {
        ctx.lineWidth = 2.5;
        for (let k = 1; k <= 2; k++) {
          const r = f.radius * (0.33 * k);
          const spin = world.time * (f.kind === 'GRAVITY_TORNADO' ? 7 : -3.2) + k;
          ctx.beginPath();
          ctx.arc(f.x, f.y, r, spin, spin + Math.PI * 1.3);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  private renderGimmicks(ctx: CanvasRenderingContext2D, world: PaintPhysicsWorld): void {
    for (let gi = 0; gi < world.map.gimmicks.length; gi++) {
      const g = world.map.gimmicks[gi];
      const st = world.gimmickStates[gi];
      if (g.kind === 'CONVEYOR') {
        const dir = Math.sign(g.vx ?? 1);
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(g.x, g.y + 14, g.w, 12);
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2.5;
        const shift = ((world.time * 90 * dir) % 36 + 36) % 36;
        for (let x = g.x + shift; x < g.x + g.w - 8; x += 36) {
          ctx.beginPath();
          ctx.moveTo(x - 5 * dir, g.y + 16);
          ctx.lineTo(x + 5 * dir, g.y + 20);
          ctx.lineTo(x - 5 * dir, g.y + 24);
          ctx.stroke();
        }
      } else if (g.kind === 'JUMP_PAD') {
        const pulse = 1 + Math.sin(world.time * 7) * 0.14;
        ctx.fillStyle = '#10B981';
        ctx.fillRect(g.x, g.y + 10, g.w, 14);
        ctx.fillStyle = '#6EE7B7';
        ctx.fillRect(g.x + 8, g.y + 10 - 5 * pulse, g.w - 16, 6);
      } else if (g.kind === 'BUMPER') {
        const bx = g.x + g.w * 0.5;
        const by = g.y + g.h * 0.5;
        const br = g.radius ?? 34;
        ctx.fillStyle = '#1E293B';
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(bx, by, br - 4, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath(); ctx.arc(bx, by, br * 0.34, 0, Math.PI * 2); ctx.fill();
      } else if (g.kind === 'GEAR' || g.kind === 'WATERWHEEL') {
        const cx = g.x + g.w * 0.5;
        const cy = g.y + g.h * 0.5;
        const r = g.radius ?? 76;
        const isWheel = g.kind === 'WATERWHEEL';
        const teeth = isWheel ? 8 : 12;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(st?.angle ?? world.time);
        ctx.fillStyle = isWheel ? '#0F766E' : '#334155';
        ctx.strokeStyle = isWheel ? '#5EEAD4' : '#F59E0B';
        ctx.lineWidth = 3;
        for (let t = 0; t < teeth; t++) {
          ctx.save();
          ctx.rotate((t / teeth) * Math.PI * 2);
          ctx.fillRect(r - 12, isWheel ? -8 : -10, isWheel ? 22 : 18, isWheel ? 16 : 20);
          ctx.restore();
        }
        ctx.beginPath(); ctx.arc(0, 0, r - 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#0F1419';
        ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (g.kind === 'PENDULUM_HAMMER') {
        const px = g.x + g.w * 0.5;
        const py = g.y;
        const len = g.length ?? 220;
        const ang = st?.angle ?? 0;
        const bx = px + Math.sin(ang) * len;
        const by = py + Math.cos(ang) * len;
        const hr = g.radius ?? 40;
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(bx, by); ctx.stroke();
        ctx.fillStyle = '#1E293B';
        ctx.beginPath(); ctx.arc(px, py, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#E11D48';
        ctx.strokeStyle = '#FFE4E6';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(bx, by, hr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (g.kind === 'BREAK_BRIDGE') {
        if (st?.broken) {
          ctx.strokeStyle = 'rgba(248,113,113,0.45)';
          ctx.setLineDash([8, 8]);
          ctx.lineWidth = 2;
          ctx.strokeRect(g.x, g.y, g.w, g.h);
          ctx.setLineDash([]);
        } else {
          const hpRatio = Math.max(0, (st?.hp ?? 100) / 100);
          ctx.fillStyle = hpRatio > 0.5 ? '#78716C' : '#B45309';
          ctx.fillRect(g.x, g.y, g.w, g.h);
          ctx.strokeStyle = hpRatio > 0.5 ? '#D6D3D1' : '#FDE047';
          ctx.lineWidth = 2;
          ctx.strokeRect(g.x, g.y, g.w, g.h);
          if (hpRatio < 0.75) {
            ctx.strokeStyle = '#0F1419';
            ctx.beginPath();
            ctx.moveTo(g.x + g.w * 0.3, g.y);
            ctx.lineTo(g.x + g.w * 0.45, g.y + g.h * 0.6);
            ctx.lineTo(g.x + g.w * 0.6, g.y + g.h);
            ctx.stroke();
          }
        }
      } else if (g.kind === 'TILT_PLATFORM') {
        const cx = g.x + g.w * 0.5;
        const cy = g.y + g.h * 0.5;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(st?.angle ?? 0);
        ctx.fillStyle = '#475569';
        ctx.fillRect(-g.w * 0.5, -g.h * 0.5, g.w, g.h);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 3;
        ctx.strokeRect(-g.w * 0.5, -g.h * 0.5, g.w, g.h);
        ctx.restore();
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill();
      } else if (g.kind === 'SPRING_FLOOR') {
        const comp = st?.compression ?? 0;
        const dy = comp * 14;
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 4;
        for (let sx = g.x + 14; sx < g.x + g.w - 10; sx += 24) {
          ctx.beginPath();
          ctx.moveTo(sx, g.y + g.h);
          ctx.lineTo(sx - 6, g.y + g.h * 0.5 + dy * 0.5);
          ctx.lineTo(sx + 6, g.y + dy + 6);
          ctx.stroke();
        }
        ctx.fillStyle = '#EAB308';
        ctx.fillRect(g.x, g.y + dy, g.w, 10);
      } else if (g.kind === 'FAN') {
        ctx.save();
        ctx.fillStyle = 'rgba(103,232,249,0.08)';
        ctx.fillRect(g.x, g.y, g.w, g.h);
        ctx.strokeStyle = 'rgba(103,232,249,0.45)';
        ctx.lineWidth = 2;
        const lift = (world.time * 210) % 48;
        for (let x = g.x + 20; x < g.x + g.w - 10; x += 38) {
          for (let y = g.y + g.h - lift; y > g.y + 12; y -= 48) {
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 18); ctx.stroke();
          }
        }
        ctx.fillStyle = '#0E7490';
        ctx.fillRect(g.x, g.y + g.h - 14, g.w, 14);
        ctx.restore();
      } else if (g.kind === 'GRAVITY_GENERATOR') {
        const cx = g.x + g.w * 0.5;
        const cy = g.y + g.h * 0.5;
        const r = g.radius ?? 220;
        const pulse = Math.sin(world.time * (g.speed ?? 1.2) + (g.phase ?? 0));
        const col = pulse >= 0 ? '#818CF8' : '#F43F5E';
        ctx.save();
        ctx.globalAlpha = 0.14;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = col;
        ctx.lineWidth = 3;
        ctx.setLineDash([14, 10]);
        ctx.beginPath(); ctx.arc(cx, cy, r, st?.angle ?? 0, (st?.angle ?? 0) + Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#1E293B';
        ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  }

  private renderPlayer(ctx: CanvasRenderingContext2D, p: PlayerSim, isLocal: boolean, time: number): void {
    const col = TEAM_COLORS[p.team];
    const flash = p.hitFlash > 0;
    const invulnAlpha = p.invulnTimer > 0 && Math.floor(time * 16) % 2 === 0 ? 0.55 : 1;

    ctx.save();
    ctx.globalAlpha = invulnAlpha;

    if (p.state === PlayerState.RAGDOLL) {
      this.renderRagdoll(ctx, p, flash ? '#FFFFFF' : col.main, col.dark, col.bright);
    } else if (p.inkDive) {
      // Submerged ink fin blob!
      const cx = p.x + p.w * 0.5;
      const cy = p.y + p.h - 10;
      ctx.fillStyle = col.main;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 26, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col.bright;
      ctx.beginPath();
      ctx.arc(cx + p.facing * 8, cy - 6, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const cx = p.x + p.w * 0.5;
      const cy = p.y + p.h * 0.5;
      const tilt = p.state === PlayerState.STAGGER ? -p.facing * 0.32 : (p.sliding ? p.facing * 0.55 : Math.max(-0.22, Math.min(0.22, p.vx / 2200)));
      const walkBob = p.grounded && Math.abs(p.vx) > 40 ? Math.sin(time * 18) * 3 : 0;

      ctx.save();
      ctx.translate(cx, cy + walkBob);
      ctx.rotate(tilt);

      // Ink backpack tank showing real ink level!
      ctx.fillStyle = '#1E252E';
      ctx.fillRect(-p.facing * 18 - 6, -16, 12, 28);
      const fillH = Math.max(2, (p.ink / p.maxInk) * 24);
      ctx.fillStyle = col.bright;
      ctx.fillRect(-p.facing * 18 - 4, 10 - fillH, 8, fillH);

      // Legs
      const legSwing = p.grounded && Math.abs(p.vx) > 40 ? Math.sin(time * 18) * 9 : 0;
      ctx.strokeStyle = '#1E252E';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-6, 12); ctx.lineTo(-8 + legSwing, 31); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, 12); ctx.lineTo(8 - legSwing, 31); ctx.stroke();

      // Torso jacket
      ctx.fillStyle = flash ? '#FFFFFF' : col.main;
      ctx.beginPath();
      ctx.roundRect(-14, -14, 28, 30, 8);
      ctx.fill();
      ctx.strokeStyle = '#1E252E';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Helmet / Head + visor
      ctx.fillStyle = flash ? '#FFFFFF' : '#F8FAFC';
      ctx.beginPath(); ctx.arc(0, -24, 14, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1E252E';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Visor stripe colored by team
      ctx.fillStyle = col.dark;
      ctx.fillRect(p.facing > 0 ? -1 : -11, -28, 12, 8);
      ctx.fillStyle = col.bright;
      ctx.fillRect(p.facing > 0 ? 4 : -9, -27, 5, 4);

      ctx.restore();

      // Weapon sprite rotated to real aimAngle!
      ctx.save();
      ctx.translate(cx, cy - 2);
      ctx.rotate(p.aimAngle);
      this.renderWeapon(ctx, p.weapon, col.main, col.bright, p.attackTimer > 0 && p.attackKind !== AttackKind.SHOOT);
      ctx.restore();

      // Melee swing arc FX
      if (p.attackTimer > 0 && p.attackKind !== AttackKind.SHOOT) {
        const swingR = p.attackKind === AttackKind.HEAVY ? 72 : 52;
        ctx.strokeStyle = col.bright;
        ctx.globalAlpha = Math.min(1, p.attackTimer * 4.5);
        ctx.lineWidth = p.attackKind === AttackKind.HEAVY ? 14 : 9;
        ctx.beginPath();
        ctx.arc(cx, cy, swingR, p.aimAngle - 0.9, p.aimAngle + 0.9);
        ctx.stroke();
      }
    }

    // v1.1 Ink Surfing dynamic wave crest under feet!
    if (p.surfing && p.state === PlayerState.NORMAL) {
      const fx = p.x + p.w * 0.5;
      const fy = p.y + p.h - 2;
      ctx.save();
      ctx.fillStyle = col.bright;
      ctx.beginPath();
      ctx.moveTo(fx - p.facing * 30, fy + 4);
      ctx.quadraticCurveTo(fx - p.facing * 8, fy - 12 - Math.sin(time * 22) * 3, fx + p.facing * 26, fy - 4);
      ctx.lineTo(fx + p.facing * 18, fy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Clear cyan protective shield ring during invulnerability (COMBO BREAK / spawn / tech)
    if (p.invulnTimer > 0) {
      const scx = p.state === PlayerState.RAGDOLL ? p.ragdollNodes[RN_TORSO].x : p.x + p.w * 0.5;
      const scy = p.state === PlayerState.RAGDOLL ? p.ragdollNodes[RN_TORSO].y : p.y + p.h * 0.5;
      ctx.save();
      ctx.globalAlpha = Math.min(0.85, 0.35 + (p.invulnTimer % 0.4));
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(scx, scy, 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(56,189,248,0.14)';
      ctx.fill();
      ctx.restore();
    }

    // Live twin-stick aim line & reticle dot for the local player
    if (isLocal && p.state === PlayerState.NORMAL && !p.inkDive) {
      const acx = p.x + p.w * 0.5;
      const acy = p.y + p.h * 0.42;
      const dist = 128;
      const tx = acx + Math.cos(p.aimAngle) * dist;
      const ty = acy + Math.sin(p.aimAngle) * dist;
      ctx.save();
      ctx.globalAlpha = 0.65;
      ctx.strokeStyle = col.bright;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(acx + Math.cos(p.aimAngle) * 42, acy + Math.sin(p.aimAngle) * 42);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx, ty, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = col.main;
      ctx.beginPath();
      ctx.arc(tx, ty, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Overhead compact nameplate + HP bar (always readable, non-pill!)
    const barX = p.x + p.w * 0.5;
    const barY = p.state === PlayerState.RAGDOLL ? p.ragdollNodes[RN_HEAD].y - 26 : p.y - 22;
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#0F1419';
    ctx.fillRect(barX - 24, barY, 48, 6);
    ctx.fillStyle = col.main;
    ctx.fillRect(barX - 23, barY + 1, Math.max(0, (p.hp / p.maxHp) * 46), 4);
    ctx.font = '700 13px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#0F1419';
    ctx.lineWidth = 3;
    const label = isLocal ? `YOU · ${p.name}` : p.name;
    ctx.strokeText(label, barX, barY - 5);
    ctx.fillStyle = isLocal ? '#FEF08A' : '#FFFFFF';
    ctx.fillText(label, barX, barY - 5);

    ctx.restore();
  }

  private renderRagdoll(ctx: CanvasRenderingContext2D, p: PlayerSim, mainCol: string, darkCol: string, brightCol: string): void {
    const n = p.ragdollNodes;
    if (n.length < 10) return;

    const limb = (a: number, b: number, width: number, color: string) => {
      ctx.strokeStyle = '#1E252E';
      ctx.lineWidth = width + 4;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(n[a].x, n[a].y); ctx.lineTo(n[b].x, n[b].y); ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(n[a].x, n[a].y); ctx.lineTo(n[b].x, n[b].y); ctx.stroke();
    };

    // Motion ribbon for high speed ragdoll!
    const spd = Math.hypot(p.vx, p.vy);
    if (spd > 420) {
      ctx.strokeStyle = brightCol;
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(n[RN_TORSO].x, n[RN_TORSO].y);
      ctx.lineTo(n[RN_TORSO].x - p.vx * 0.06, n[RN_TORSO].y - p.vy * 0.06);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Back limbs
    limb(RN_PELVIS, RN_R_KNEE, 8, darkCol);
    limb(RN_TORSO, RN_R_ELBOW, 7, darkCol);
    limb(RN_R_ELBOW, RN_R_HAND, 6, '#F8FAFC');

    // Spine / torso
    limb(RN_TORSO, RN_PELVIS, 18, mainCol);

    // Front limbs
    limb(RN_PELVIS, RN_L_KNEE, 9, darkCol);
    limb(RN_L_KNEE, RN_L_FOOT, 8, '#1E252E');
    limb(RN_TORSO, RN_L_ELBOW, 8, mainCol);
    limb(RN_L_ELBOW, RN_L_HAND, 6, '#F8FAFC');

    // Head
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#1E252E';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(n[RN_HEAD].x, n[RN_HEAD].y, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = mainCol;
    ctx.beginPath(); ctx.arc(n[RN_HEAD].x + 3, n[RN_HEAD].y - 2, 5, 0, Math.PI * 2); ctx.fill();
  }

  private renderWeapon(ctx: CanvasRenderingContext2D, weapon: WeaponId, mainCol: string, brightCol: string, swinging: boolean): void {
    const ext = swinging ? 14 : 0;
    ctx.strokeStyle = '#1E252E';
    ctx.lineWidth = 2;
    switch (weapon) {
      case WeaponId.PAINT_PISTOL:
        ctx.fillStyle = '#334155'; ctx.fillRect(8 + ext, -5, 22, 9);
        ctx.fillStyle = mainCol; ctx.fillRect(18 + ext, -6, 10, 11);
        break;
      case WeaponId.INK_BLADE:
        ctx.fillStyle = brightCol; ctx.beginPath(); ctx.moveTo(8 + ext, -4); ctx.lineTo(52 + ext, -2); ctx.lineTo(44 + ext, 4); ctx.lineTo(8 + ext, 3); ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      case WeaponId.BOUNCE_HAMMER:
        ctx.fillStyle = '#475569'; ctx.fillRect(4 + ext, -2, 34, 5);
        ctx.fillStyle = mainCol; ctx.fillRect(30 + ext, -14, 18, 28); ctx.strokeRect(30 + ext, -14, 18, 28);
        break;
      case WeaponId.ROLLER_DASH:
        ctx.fillStyle = '#475569'; ctx.fillRect(6 + ext, -2, 26, 4);
        ctx.fillStyle = mainCol; ctx.fillRect(28 + ext, -16, 12, 32); ctx.strokeRect(28 + ext, -16, 12, 32);
        break;
      case WeaponId.GRAVITY_BRUSH:
        ctx.fillStyle = '#334155'; ctx.fillRect(6 + ext, -3, 30, 6);
        ctx.fillStyle = '#818CF8'; ctx.beginPath(); ctx.arc(40 + ext, 0, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        break;
      case WeaponId.INK_GRAPPLE:
        ctx.fillStyle = '#1E293B'; ctx.fillRect(6 + ext, -5, 20, 10);
        ctx.fillStyle = brightCol; ctx.beginPath(); ctx.moveTo(26 + ext, -6); ctx.lineTo(38 + ext, 0); ctx.lineTo(26 + ext, 6); ctx.closePath(); ctx.fill();
        break;
      case WeaponId.PAINT_CANNON:
        ctx.fillStyle = '#1E293B'; ctx.fillRect(4 + ext, -10, 38, 20); ctx.strokeRect(4 + ext, -10, 38, 20);
        ctx.fillStyle = mainCol; ctx.fillRect(36 + ext, -11, 8, 22);
        break;
      case WeaponId.SPIN_YOYO:
        ctx.fillStyle = brightCol; ctx.beginPath(); ctx.arc(28 + ext, 0, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = mainCol; ctx.beginPath(); ctx.arc(28 + ext, 0, 4, 0, Math.PI * 2); ctx.fill();
        break;
      case WeaponId.INK_CHAINSAW:
        ctx.fillStyle = '#334155'; ctx.fillRect(6 + ext, -6, 18, 12);
        ctx.fillStyle = '#CBD5E1'; ctx.fillRect(24 + ext, -5, 28, 10); ctx.strokeRect(24 + ext, -5, 28, 10);
        ctx.fillStyle = mainCol; ctx.fillRect(26 + ext, -2, 24, 4);
        break;
      case WeaponId.SPRING_GLOVE:
        ctx.strokeStyle = '#EAB308'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(14 + ext * 0.5, -5); ctx.lineTo(20 + ext, 5); ctx.lineTo(28 + ext, 0); ctx.stroke();
        ctx.fillStyle = mainCol; ctx.beginPath(); ctx.arc(34 + ext, 0, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        break;
      case WeaponId.PAINT_DISC:
        ctx.fillStyle = mainCol; ctx.beginPath(); ctx.arc(24 + ext, 0, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(24 + ext, 0, 5, 0, Math.PI * 2); ctx.stroke();
        break;
      case WeaponId.INK_VACUUM:
        ctx.fillStyle = '#0F172A'; ctx.fillRect(6 + ext, -8, 22, 16);
        ctx.fillStyle = '#38BDF8'; ctx.beginPath(); ctx.moveTo(28 + ext, -5); ctx.lineTo(42 + ext, -12); ctx.lineTo(42 + ext, 12); ctx.lineTo(28 + ext, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      case WeaponId.INK_PILE_BUNKER:
        ctx.fillStyle = '#1E293B'; ctx.fillRect(6 + ext, -9, 26, 18); ctx.strokeRect(6 + ext, -9, 26, 18);
        ctx.fillStyle = '#FACC15'; ctx.beginPath(); ctx.moveTo(32 + ext, -4); ctx.lineTo(54 + ext, 0); ctx.lineTo(32 + ext, 4); ctx.closePath(); ctx.fill();
        break;
      case WeaponId.FLUID_HOSE:
        ctx.fillStyle = '#0F766E'; ctx.fillRect(6 + ext, -5, 28, 10);
        ctx.fillStyle = brightCol; ctx.fillRect(32 + ext, -7, 10, 14); ctx.strokeRect(32 + ext, -7, 10, 14);
        break;
      case WeaponId.PAINT_BOOMERANG:
        ctx.strokeStyle = brightCol; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(22 + ext, 0, 13, -1.1, 1.1); ctx.stroke();
        break;
      case WeaponId.GRAVITY_ANCHOR:
        ctx.fillStyle = '#312E81'; ctx.fillRect(6 + ext, -3, 28, 6);
        ctx.fillStyle = '#818CF8'; ctx.beginPath(); ctx.arc(36 + ext, 0, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        break;
    }
  }
}
