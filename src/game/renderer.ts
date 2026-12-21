import { computeShadowPolygon, getWorldVertices } from './geometry';
import { MATERIALS } from './materials';
import { ActiveRagdoll, RagdollManager } from './ragdoll';
import { findOrbitCandidate } from './sim';
import { SUPPLY_ITEMS } from './supplyItems';
import {
  predictLinearPosition,
  predictMeteorTrajectory,
  TELESCOPE_CONFIG,
} from './telescope';
import {
  AsteroidState,
  DeviceType,
  GameSettings,
  HazardField,
  PlayerState,
  PortalPair,
  ProjectileState,
  QUALITY_PRESETS,
  RaceCheckpoint,
  ReplayFrame,
  SimEvent,
  StarLight,
  SupplyItemState,
  WeaponId,
  WorldState,
} from './types';
import {
  canPlaceDevice,
  DEVICE_LIMITS,
  DEVICES_BY_TYPE,
  getDeviceWorldTransform,
  snapWorldToAsteroidSurface,
} from './devices';
import { WEAPONS_BY_ID } from './weapons';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

interface Afterimage {
  x: number;
  y: number;
  angle: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  big?: boolean;
}

interface Star {
  x: number;
  y: number;
  size: number;
  alpha: number;
  layer: number;
  tint: string;
}

export class GameRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private stars: Star[] = [];
  private particles: Particle[] = [];
  private afterimages: Afterimage[] = [];
  private floatingTexts: FloatingText[] = [];
  private camX = 0;
  private camY = 0;
  private camZoom = 0.85;
  private camAngle = 0;
  private shakeMag = 0;
  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;
  private starsBuiltFor = 0;
  /** Throttled client-side prediction cache for TELESCOPE Astronomical Observation */
  private obsCacheTime = -1;
  private obsMeteorPaths: Array<{ id: string; pts: Array<{ x: number; y: number }>; speed: number }> = [];
  private obsEnemyPreds: Array<{ id: string; name: string; x: number; y: number; px: number; py: number; vx: number; vy: number; dist: number; color: string }> = [];
  private nebulaCanvas: HTMLCanvasElement | null = null;
  private nebulaW = 0;
  private nebulaH = 0;
  private lastRenderTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Could not acquire 2D canvas context');
    this.ctx = ctx;
    this.buildStars(260);
  }

  private buildStars(count: number) {
    this.starsBuiltFor = count;
    this.stars = [];
    const tints = ['#F8FAFC', '#BAE6FD', '#FDE68A', '#DDD6FE', '#E2E8F0'];
    for (let i = 0; i < count; i++) {
      this.stars.push({
        x: Math.random() * 2400 - 1200,
        y: Math.random() * 1800 - 900,
        size: i % 11 === 0 ? 2.2 : i % 4 === 0 ? 1.5 : 1,
        alpha: 0.35 + Math.random() * 0.65,
        layer: i % 3,
        tint: tints[i % tints.length],
      });
    }
  }

  public resize(width: number, height: number, settings: GameSettings) {
    const preset = QUALITY_PRESETS[settings.quality];
    this.dpr = Math.min(window.devicePixelRatio || 1, preset.dprMax);
    this.viewW = Math.max(1, width);
    this.viewH = Math.max(1, height);
    this.canvas.width = Math.floor(this.viewW * this.dpr);
    this.canvas.height = Math.floor(this.viewH * this.dpr);
    this.canvas.style.width = `${this.viewW}px`;
    this.canvas.style.height = `${this.viewH}px`;
    if (this.starsBuiltFor !== preset.stars) {
      this.buildStars(preset.stars);
    }
  }

  public getCameraAngle(): number {
    return this.camAngle;
  }

  public getCameraState(): { x: number; y: number; zoom: number; angle: number } {
    return { x: this.camX, y: this.camY, zoom: this.camZoom, angle: this.camAngle };
  }

  public screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const dx = (sx - this.viewW * 0.5) / this.camZoom;
    const dy = (sy - this.viewH * 0.5) / this.camZoom;
    const c = Math.cos(this.camAngle);
    const s = Math.sin(this.camAngle);
    return {
      x: this.camX + dx * c - dy * s,
      y: this.camY + dx * s + dy * c,
    };
  }

  public spawnEvents(events: SimEvent[], settings: GameSettings) {
    const preset = QUALITY_PRESETS[settings.quality];
    for (const ev of events) {
      if (ev.type === 'hit' && ev.amount && settings.showDamageNumbers) {
        this.floatingTexts.push({
          x: ev.x + (Math.random() - 0.5) * 20,
          y: ev.y - 26,
          vy: -58,
          text: `${ev.amount}`,
          color: ev.amount >= 15 ? '#FDE047' : '#F8FAFC',
          life: 0.72,
          maxLife: 0.72,
          big: ev.amount >= 15,
        });
        this.emitBurst(ev.x, ev.y, ev.color ?? '#FB7185', 10, 220, preset.maxParticles);
        if (settings.screenShake) this.shakeMag = Math.max(this.shakeMag, ev.amount >= 14 ? 7 : 3);
      } else if (ev.type === 'explosion' || ev.type === 'asteroid_break') {
        this.emitBurst(ev.x, ev.y, ev.color ?? '#F97316', ev.type === 'asteroid_break' ? 28 : 18, 340, preset.maxParticles);
        if (settings.screenShake) this.shakeMag = Math.max(this.shakeMag, ev.type === 'asteroid_break' ? 10 : 6);
      } else if (ev.type === 'ko') {
        this.emitBurst(ev.x, ev.y, ev.color ?? '#FDE047', 34, 420, preset.maxParticles);
        if (settings.screenShake) this.shakeMag = Math.max(this.shakeMag, 12);
      } else if (ev.type === 'edge_snap') {
        this.emitBurst(ev.x, ev.y, ev.color ?? '#38BDF8', 4, 95, preset.maxParticles);
      } else if (ev.type === 'attach') {
        this.emitBurst(ev.x, ev.y, ev.color ?? '#38BDF8', 8, 130, preset.maxParticles);
      } else if (ev.type === 'shoot') {
        if (ev.weaponId === 'telescope') {
          this.emitBurst(ev.x, ev.y, TELESCOPE_CONFIG.colors.boltCore, 10, 260, preset.maxParticles);
          this.emitBurst(ev.x, ev.y, TELESCOPE_CONFIG.colors.lensGlow, 6, 180, preset.maxParticles);
          if (settings.screenShake) this.shakeMag = Math.max(this.shakeMag, 5);
        } else {
          this.emitBurst(ev.x, ev.y, ev.color ?? '#FDE047', 5, 160, preset.maxParticles);
        }
      } else if (ev.type === 'observation_end') {
        this.obsCacheTime = -1;
      } else if (ev.type === 'portal') {
        this.emitBurst(ev.x, ev.y, '#F472B6', 14, 210, preset.maxParticles);
      } else if (ev.type === 'dash' || ev.type === 'jump') {
        this.emitBurst(ev.x, ev.y, ev.color ?? '#38BDF8', 7, 150, preset.maxParticles);
      } else if (ev.type === 'meteor_clash') {
        this.emitBurst(ev.x, ev.y, ev.color ?? '#FDE047', 16, 280, preset.maxParticles);
        if (settings.screenShake) this.shakeMag = Math.max(this.shakeMag, 6);
      } else if (ev.type === 'orbit_enter') {
        this.emitBurst(ev.x, ev.y, ev.color ?? '#38BDF8', 10, 170, preset.maxParticles);
      } else if (ev.type === 'orbit_exit') {
        this.emitBurst(ev.x, ev.y, ev.color ?? '#A5F3FC', 8, 210, preset.maxParticles);
      } else if (ev.type === 'checkpoint') {
        this.emitBurst(ev.x, ev.y, '#34D399', 20, 260, preset.maxParticles);
        if (settings.screenShake) this.shakeMag = Math.max(this.shakeMag, 4);
      } else if (ev.type === 'special_ko') {
        this.emitBurst(ev.x, ev.y, ev.color ?? '#FACC15', 44, 520, preset.maxParticles);
        if (settings.screenShake) this.shakeMag = Math.max(this.shakeMag, 14);
        if (ev.text) {
          this.floatingTexts.push({
            x: ev.x,
            y: ev.y - 44,
            vy: -42,
            text: ev.text,
            color: ev.color ?? '#FACC15',
            life: 1.4,
            maxLife: 1.4,
            big: true,
          });
        }
      } else if (ev.type === 'item_pickup') {
        this.emitBurst(ev.x, ev.y, ev.color ?? '#34D399', 16, 200, preset.maxParticles);
      } else if (ev.type === 'item_spawn') {
        this.emitBurst(ev.x, ev.y, ev.color ?? '#38BDF8', 8, 120, preset.maxParticles);
      } else if (ev.type === 'reflect') {
        this.emitBurst(ev.x, ev.y, '#7DD3FC', 10, 220, preset.maxParticles);
      } else if (ev.type === 'uranium_warn') {
        this.emitBurst(ev.x, ev.y, '#A3E635', 10, 140, preset.maxParticles);
      } else if (ev.type === 'uranium_blast') {
        this.emitBurst(ev.x, ev.y, '#84CC16', 42, 460, preset.maxParticles);
        if (settings.screenShake) this.shakeMag = Math.max(this.shakeMag, 13);
      } else if (ev.type === 'shield_block') {
        this.emitBurst(ev.x, ev.y, '#38BDF8', 18, 260, preset.maxParticles);
        if (settings.screenShake) this.shakeMag = Math.max(this.shakeMag, 3);
      } else if (ev.type === 'shield_break') {
        this.emitBurst(ev.x, ev.y, '#60A5FA', 32, 380, preset.maxParticles);
        if (settings.screenShake) this.shakeMag = Math.max(this.shakeMag, 5);
      } else if (ev.type === 'device_placed') {
        this.emitBurst(ev.x, ev.y, ev.color ?? '#34D399', 14, 180, preset.maxParticles);
      } else if (ev.type === 'device_destroyed') {
        this.emitBurst(ev.x, ev.y, ev.color ?? '#F97316', 26, 340, preset.maxParticles);
        if (settings.screenShake) this.shakeMag = Math.max(this.shakeMag, 5);
      } else if (ev.type === 'device_pickup') {
        this.emitBurst(ev.x, ev.y, ev.color ?? '#FACC15', 14, 190, preset.maxParticles);
      } else if (ev.type === 'pilot_enter' || ev.type === 'pilot_exit') {
        this.emitBurst(ev.x, ev.y, '#FACC15', 12, 160, preset.maxParticles);
      } else if (ev.type === 'slingshot_boost') {
        this.emitBurst(ev.x, ev.y, '#38BDF8', 20, 320, preset.maxParticles);
      } else if (ev.type === 'emergency_thrust') {
        this.emitBurst(ev.x, ev.y, '#FDE047', 16, 260, preset.maxParticles);
      } else if (ev.type === 'surface_grab') {
        this.emitBurst(ev.x, ev.y, '#22D3EE', 12, 160, preset.maxParticles);
      } else if (ev.type === 'wall_kick') {
        this.emitBurst(ev.x, ev.y, '#34D399', 14, 240, preset.maxParticles);
      }
    }
  }

  private emitBurst(x: number, y: number, color: string, count: number, speed: number, cap: number) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= cap) {
        this.particles.shift();
      }
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.3 + Math.random() * 0.7);
      const maxLife = 0.28 + Math.random() * 0.36;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2 + Math.random() * 3.5,
        color,
        alpha: 1,
        life: maxLife,
        maxLife,
      });
    }
  }

  public updateVfx(world: WorldState, dt: number, settings: GameSettings) {
    const preset = QUALITY_PRESETS[settings.quality];
    this.shakeMag = Math.min(5.5, this.shakeMag * Math.pow(0.0008, dt));
    if (this.shakeMag < 0.15) this.shakeMag = 0;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.3, dt);
      pt.vy *= Math.pow(0.3, dt);
      pt.alpha = pt.life / pt.maxLife;
    }

    if (preset.afterimages) {
      for (const p of world.players) {
        if (p.respawnTimer <= 0 && !p.eliminated && p.afterimageTimer > 0 && world.tick % 2 === 0) {
          this.afterimages.push({
            x: p.x,
            y: p.y,
            angle: p.angle,
            color: p.color,
            life: 0.22,
            maxLife: 0.22,
          });
        }
      }
    }
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.25, dt);
    }

    // Subtle crumbling dust emitted from asteroids in critical stage (<= 25% HP)
    if (world.tick % 6 === 0) {
      for (const ast of world.asteroids) {
        if (ast.breakable === false || ast.maxHp <= 0) continue;
        const ratio = ast.hp / ast.maxHp;
        if (ratio > 0 && ratio <= 0.25 && this.isVisible(ast.x, ast.y, ast.radius + 40)) {
          const ang = Math.random() * Math.PI * 2;
          const r = ast.radius * (0.4 + Math.random() * 0.55);
          if (this.particles.length < preset.maxParticles) {
            this.particles.push({
              x: ast.x + Math.cos(ang) * r,
              y: ast.y + Math.sin(ang) * r,
              vx: Math.cos(ang) * (18 + Math.random() * 34),
              vy: Math.sin(ang) * (18 + Math.random() * 34),
              size: 1.8 + Math.random() * 2.5,
              color: Math.random() < 0.35 ? '#FB923C' : '#94A3B8',
              alpha: 0.85,
              life: 0.45,
              maxLife: 0.45,
            });
          }
        }
      }
    }
  }

  public render(
    world: WorldState,
    localPlayerId: string | null,
    ragdolls: RagdollManager,
    settings: GameSettings,
    isTitleDemo = false,
    aimWorld?: { x: number; y: number },
    debugInfo?: { fps: number; ping: number },
    sandboxOptions?: {
      selectedAsteroidId: string | null;
      activeTool?: string;
      deviceType?: DeviceType;
      placeAngleOffset?: number;
    }
  ) {
    const ctx = this.ctx;
    const preset = QUALITY_PRESETS[settings.quality];

    // Smooth camera tracking + orientation following player's gravity angle (held steady during ragdoll)
    const localPlayer = localPlayerId
      ? world.players.find((p) => p.id === localPlayerId)
      : null;
    const shortestDelta = (from: number, to: number) => {
      let d = to - from;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return d;
    };

    const nowMs = performance.now();
    const camDt = this.lastRenderTime > 0 ? Math.min(0.05, Math.max(0.001, (nowMs - this.lastRenderTime) / 1000)) : 1 / 60;
    this.lastRenderTime = nowMs;
    const damp = (rate: number) => 1 - Math.exp(-rate * camDt);

    if (isTitleDemo) {
      const targetZoom = Math.min(this.viewW / 1850, this.viewH / 1100, 0.72);
      this.camX += (Math.sin(world.timeElapsed * 0.1) * 110 - this.camX) * damp(2.2);
      this.camY += (Math.cos(world.timeElapsed * 0.08) * 70 - this.camY) * damp(2.2);
      this.camZoom += (Math.max(0.45, targetZoom) - this.camZoom) * damp(2.8);
      this.camAngle += shortestDelta(this.camAngle, 0) * damp(5.0);
    } else if (localPlayer && localPlayer.respawnTimer <= 0 && !localPlayer.eliminated) {
      const pilotingAst = localPlayer.pilotingAsteroidId
        ? world.asteroids.find((a) => a.id === localPlayer.pilotingAsteroidId) ?? null
        : null;
      const focusX = pilotingAst ? pilotingAst.x : localPlayer.x;
      const focusY = pilotingAst ? pilotingAst.y : localPlayer.y;
      const focusVx = pilotingAst ? pilotingAst.vx : localPlayer.vx;
      const focusVy = pilotingAst ? pilotingAst.vy : localPlayer.vy;
      const speed = Math.hypot(focusVx, focusVy);

      // Anti-nausea: subtle deadzoned lead prevents recoil/dash whiplash
      const leadX = Math.max(-42, Math.min(42, focusVx * 0.055));
      const leadY = Math.max(-34, Math.min(34, focusVy * 0.055));
      const tx = focusX + leadX;
      const ty = focusY + leadY;
      this.camX += (tx - this.camX) * damp(6.8);
      this.camY += (ty - this.camY) * damp(6.8);

      const baseScale = Math.min(this.viewW, this.viewH) < 700 ? 0.62 : 0.84;
      // Gentle zoom damping avoids sickening zoom-in/out breathing
      const normalZoom = Math.max(0.56, baseScale - Math.min(0.08, speed / 7200));
      const pilotZoom = pilotingAst ? Math.max(0.44, baseScale * 0.72) : normalZoom;
      const isObserving = (localPlayer.observationTimer ?? 0) > 0;
      const desiredZoom = isObserving
        ? normalZoom / TELESCOPE_CONFIG.observationZoomFactor
        : pilotZoom;
      this.camZoom += (desiredZoom - this.camZoom) * damp(isObserving ? 4.2 : 3.2);

      // Anti-nausea: keep horizon steady unless player explicitly turned cameraFollowRotation ON
      if (settings.cameraFollowRotation && !pilotingAst && !isObserving) {
        if (localPlayer.ragdollTimer <= 0) {
          const dAng = shortestDelta(this.camAngle, localPlayer.angle);
          const step = Math.max(-1.6 * camDt, Math.min(1.6 * camDt, dAng * damp(3.5)));
          this.camAngle += step;
        }
      } else {
        this.camAngle += shortestDelta(this.camAngle, 0) * damp(6.0);
      }
      if (isObserving || pilotingAst) {
        this.shakeMag *= 0.6;
      }
    } else {
      this.camX += (0 - this.camX) * damp(2.5);
      this.camY += (0 - this.camY) * damp(2.5);
      this.camZoom += (0.5 - this.camZoom) * damp(2.5);
      this.camAngle += shortestDelta(this.camAngle, 0) * damp(4.0);
    }

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Deep space backdrop
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // 2. Parallax nebula & distant ringed planet
    if (preset.nebula) {
      this.drawNebula(ctx);
    }
    this.drawStars(ctx, world.timeElapsed);

    // Space disaster atmospheric overlays
    if (world.disaster.active === 'solar_storm' || world.disaster.active === 'solar_wind') {
      this.drawSolarStormOverlay(ctx, world);
    } else if (world.disaster.active === 'space_freeze') {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    } else if (world.disaster.active === 'gravity_shift') {
      ctx.fillStyle = 'rgba(167, 139, 250, 0.07)';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    } else if (world.disaster.active === 'second_universe') {
      ctx.fillStyle = 'rgba(244, 114, 182, 0.06)';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    // Screen shake offset
    const sx = settings.screenShake ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const sy = settings.screenShake ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;

    // 3. World transform rotated to follow local player orientation
    ctx.save();
    ctx.translate(this.viewW * 0.5 + sx, this.viewH * 0.5 + sy);
    ctx.scale(this.camZoom, this.camZoom);
    ctx.rotate(-this.camAngle);
    ctx.translate(-this.camX, -this.camY);

    // Arena ring boundary
    this.drawBoundsRing(ctx, world);

    // Stars (corona glow & heat zone)
    if (world.stars && world.stars.length > 0) {
      for (const st of world.stars) {
        this.drawStarLight(ctx, st, world.timeElapsed, preset.glow);
      }
      // Lightweight 2D shadow polygons cast by large asteroids (reduced during 2.5x observation)
      const isObsView = Boolean(localPlayer && (localPlayer.observationTimer ?? 0) > 0);
      if (settings.quality !== 'POTATO' && !isObsView) {
        const primaryStar = world.stars[0];
        ctx.save();
        ctx.fillStyle = 'rgba(2, 6, 18, 0.36)';
        for (const ast of world.asteroids) {
          if (ast.radius < 45 || ast.isHollow) continue;
          if (!this.isVisible(ast.x, ast.y, ast.radius + 420)) continue;
          const sh = computeShadowPolygon(ast, primaryStar.x, primaryStar.y, 760);
          if (sh && sh.length >= 3) {
            ctx.beginPath();
            ctx.moveTo(sh[0].x, sh[0].y);
            for (let i = 1; i < sh.length; i++) ctx.lineTo(sh[i].x, sh[i].y);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }

    // Hazard fields (behind entities)
    for (const f of world.fields) {
      this.drawHazardField(ctx, f, world.timeElapsed, preset.glow);
    }

    // Wormhole portals
    for (const pt of world.portals) {
      this.drawPortalPair(ctx, pt, world.timeElapsed, preset.glow);
    }

    // Orbit Race Checkpoints
    if (world.checkpoints && world.checkpoints.length > 0) {
      this.drawCheckpoints(ctx, world.checkpoints, localPlayer?.checkpointIndex ?? 0, world.timeElapsed, preset.glow);
    }

    // Supply items
    if (world.items && world.items.length > 0) {
      for (const item of world.items) {
        if (!this.isVisible(item.x, item.y, 80)) continue;
        this.drawSupplyItem(ctx, item, world.timeElapsed, preset.glow);
      }
    }

    // Polygon asteroids (exact visual match to physics vertices!)
    for (const ast of world.asteroids) {
      if (!this.isVisible(ast.x, ast.y, ast.radius + 100)) continue;
      this.drawAsteroid(
        ctx,
        ast,
        world.timeElapsed,
        preset.glow,
        settings.showHitboxes || Boolean(settings.debugMode),
        sandboxOptions?.selectedAsteroidId === ast.id
      );
    }

    // v1.4 Mounted Asteroid Devices, Shields, Beams, Capsules & Pilot Trajectory
    if (world.devices && world.devices.length > 0) {
      this.drawAsteroidDevices(ctx, world, localPlayer ?? null, world.timeElapsed);
    }
    if (world.deviceCapsules && world.deviceCapsules.length > 0) {
      this.drawDeviceCapsules(ctx, world, world.timeElapsed);
    }
    if (!isTitleDemo && localPlayer && localPlayer.respawnTimer <= 0 && !localPlayer.eliminated) {
      if (localPlayer.pilotingAsteroidId) {
        this.drawPilotTrajectory(ctx, world, localPlayer);
      } else if (
        world.config.sandbox &&
        sandboxOptions?.activeTool === 'device_place' &&
        sandboxOptions.deviceType &&
        aimWorld
      ) {
        this.drawDevicePlacementPreview(
          ctx,
          world,
          localPlayer,
          aimWorld,
          sandboxOptions.deviceType,
          sandboxOptions.placeAngleOffset ?? 0,
          true
        );
      } else if (
        world.devicesEnabled &&
        localPlayer.deviceInventory &&
        localPlayer.deviceInventory.length > 0 &&
        aimWorld
      ) {
        const previewTarget =
          settings.controlMode === 'touch'
            ? {
                x: localPlayer.x + Math.cos(localPlayer.aimAngle) * 120,
                y: localPlayer.y + Math.sin(localPlayer.aimAngle) * 120,
              }
            : aimWorld;
        this.drawDevicePlacementPreview(
          ctx,
          world,
          localPlayer,
          previewTarget,
          undefined,
          sandboxOptions?.placeAngleOffset ?? 0,
          false
        );
      }
      this.drawOrbitUi(ctx, world, localPlayer, world.timeElapsed);
    }

    // Afterimages
    if (preset.afterimages) {
      for (const ai of this.afterimages) {
        ctx.save();
        ctx.globalAlpha = (ai.life / ai.maxLife) * 0.35;
        ctx.translate(ai.x, ai.y);
        ctx.rotate(ai.angle);
        ctx.fillStyle = ai.color;
        ctx.beginPath();
        ctx.roundRect(-8, -12, 16, 24, 5);
        ctx.fill();
        ctx.restore();
      }
    }

    // Players (articulated humanoid or Matter.js ragdoll)
    const hasObservation = Boolean(
      (localPlayer?.buffs?.observation_data && (localPlayer.buffs.observation_data ?? 0) > 0) ||
        (localPlayer && (localPlayer.observationTimer ?? 0) > 0)
    );
    const isTelescopeObserving = Boolean(
      !isTitleDemo && localPlayer && localPlayer.respawnTimer <= 0 && !localPlayer.eliminated && (localPlayer.observationTimer ?? 0) > 0
    );
    if (isTelescopeObserving && localPlayer) {
      this.updateObservationCache(world, localPlayer);
      this.drawObservationWorldOverlay(ctx, world, localPlayer);
    }
    for (const p of world.players) {
      if (p.respawnTimer > 0 || p.eliminated) continue;
      if (!this.isVisible(p.x, p.y, 120)) continue;

      const distToLocal = localPlayer ? Math.hypot(p.x - localPlayer.x, p.y - localPlayer.y) : 0;
      const dimForShadow = Boolean(
        p.inShadow && p.id !== localPlayerId && distToLocal > 260 && !hasObservation
      );

      // Gravity Hand tether beam to grabbed rock
      if (p.grabbedAsteroidId) {
        const grabbed = world.asteroids.find((a) => a.id === p.grabbedAsteroidId);
        if (grabbed) {
          this.drawGravityTether(ctx, p, grabbed, world.timeElapsed);
        }
      }

      ctx.save();
      if (dimForShadow) ctx.globalAlpha = 0.56;

      const rag = ragdolls.get(p.id);
      if (rag && p.ragdollTimer > 0) {
        this.drawRagdoll(ctx, rag, p);
      } else {
        this.drawCharacter(ctx, p, world.timeElapsed, preset.glow, p.id === localPlayerId);
      }
      if (p.shieldActive) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      if (p.inStarHeat) {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.65)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 26 + Math.sin(world.timeElapsed * 14) * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      ctx.restore();

      if (p.weaponId === 'satellite') {
        this.drawSatellite(ctx, p, preset.glow);
      }
      if (p.hammerSwingTimer > 0) {
        this.drawHammerSwing(ctx, p);
      }
      if ((p.batSwingTimer ?? 0) > 0) {
        this.drawBatSwing(ctx, p);
      }
      if (hasObservation && p.id !== localPlayerId) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.PI / 4);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        ctx.strokeRect(-24, -24, 48, 48);
        ctx.restore();
      }
      if (!isTitleDemo) {
        this.drawPlayerNameplate(ctx, p, p.id === localPlayerId);
      }
    }

    // Projectiles
    for (const pr of world.projectiles) {
      if (!this.isVisible(pr.x, pr.y, pr.radius + 60)) continue;
      this.drawProjectile(ctx, pr, preset.glow);
    }

    // Pooled particles
    for (const pt of this.particles) {
      ctx.globalAlpha = pt.alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating damage numbers (kept upright relative to screen)
    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.translate(ft.x, ft.y);
      ctx.rotate(this.camAngle);
      ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.font = `${ft.big ? '800 22px' : '700 16px'} "Outfit", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#070b14';
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }

    // Crisp tactical aim reticle for local player
    if (!isTitleDemo && localPlayer && localPlayer.respawnTimer <= 0 && aimWorld) {
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.2)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(localPlayer.x, localPlayer.y);
      ctx.lineTo(aimWorld.x, aimWorld.y);
      ctx.stroke();
      ctx.setLineDash([]);

      const accent = WEAPONS_BY_ID[localPlayer.weaponId].accent;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(aimWorld.x, aimWorld.y, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(aimWorld.x, aimWorld.y, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.restore();
    }

    if (settings.debugMode && !isTitleDemo) {
      this.drawDebugWorld(ctx, world, localPlayer);
    }

    ctx.restore(); // end world transform

    // 4. Screen-space off-screen enemy direction indicators, boundary warnings & corner radar
    if (!isTitleDemo && localPlayer) {
      this.drawEnemyMarkers(ctx, world, localPlayer);
      this.drawBoundaryWarningOverlay(ctx, world, localPlayer);
      this.drawMinimapRadar(ctx, world, localPlayer);
      if (isTelescopeObserving) {
        this.drawTelescopeLensHud(ctx, localPlayer);
      }
    }

    // 5. Screen-space developer debug panel
    if (settings.debugMode && !isTitleDemo) {
      this.drawDebugHud(ctx, world, localPlayer, debugInfo);
    }

    ctx.restore();
  }

  private isVisible(wx: number, wy: number, margin: number): boolean {
    const halfDiag = (Math.hypot(this.viewW, this.viewH) * 0.5) / this.camZoom + margin;
    const dx = wx - this.camX;
    const dy = wy - this.camY;
    return dx * dx + dy * dy <= halfDiag * halfDiag;
  }

  private drawNebula(ctx: CanvasRenderingContext2D) {
    // Cache multi-stop radial gradients offscreen for smoother FPS / lower GC on iPad & laptops
    if (!this.nebulaCanvas || this.nebulaW !== this.viewW || this.nebulaH !== this.viewH) {
      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.floor(this.viewW));
      off.height = Math.max(1, Math.floor(this.viewH));
      const octx = off.getContext('2d');
      if (octx) {
        const g1 = octx.createRadialGradient(
          off.width * 0.25,
          off.height * 0.3,
          30,
          off.width * 0.25,
          off.height * 0.3,
          off.width * 0.55
        );
        g1.addColorStop(0, 'rgba(14, 116, 144, 0.2)');
        g1.addColorStop(0.5, 'rgba(30, 58, 138, 0.1)');
        g1.addColorStop(1, 'rgba(7, 11, 20, 0)');
        octx.fillStyle = g1;
        octx.fillRect(0, 0, off.width, off.height);

        const g2 = octx.createRadialGradient(
          off.width * 0.78,
          off.height * 0.68,
          20,
          off.width * 0.78,
          off.height * 0.68,
          off.width * 0.45
        );
        g2.addColorStop(0, 'rgba(180, 83, 9, 0.14)');
        g2.addColorStop(0.5, 'rgba(88, 28, 135, 0.08)');
        g2.addColorStop(1, 'rgba(7, 11, 20, 0)');
        octx.fillStyle = g2;
        octx.fillRect(0, 0, off.width, off.height);

        const px = off.width * 0.82;
        const py = off.height * 0.22;
        octx.save();
        octx.translate(px, py);
        const pg = octx.createRadialGradient(-18, -22, 6, 0, 0, 68);
        pg.addColorStop(0, '#334155');
        pg.addColorStop(0.65, '#1e293b');
        pg.addColorStop(1, '#0f172a');
        octx.fillStyle = pg;
        octx.beginPath();
        octx.arc(0, 0, 64, 0, Math.PI * 2);
        octx.fill();
        octx.rotate(-0.28);
        octx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        octx.lineWidth = 8;
        octx.beginPath();
        octx.ellipse(0, 0, 118, 22, 0, 0, Math.PI * 2);
        octx.stroke();
        octx.restore();
      }
      this.nebulaCanvas = off;
      this.nebulaW = this.viewW;
      this.nebulaH = this.viewH;
    }
    if (this.nebulaCanvas) {
      ctx.drawImage(this.nebulaCanvas, 0, 0);
    }
  }

  private drawStars(ctx: CanvasRenderingContext2D, time: number) {
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      const parallax = s.layer === 0 ? 0.04 : s.layer === 1 ? 0.09 : 0.16;
      const sx = (((s.x - this.camX * parallax) % this.viewW) + this.viewW) % this.viewW;
      const sy = (((s.y - this.camY * parallax) % this.viewH) + this.viewH) % this.viewH;
      const twinkle = 0.72 + Math.sin(time * 2.2 + i) * 0.28;
      ctx.globalAlpha = s.alpha * twinkle;
      ctx.fillStyle = s.tint;
      ctx.fillRect(sx, sy, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawSolarStormOverlay(ctx: CanvasRenderingContext2D, world: WorldState) {
    const dx = world.disaster.windDirX;
    const dy = world.disaster.windDirY;
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      const base = ((world.timeElapsed * 900 + i * 210) % (this.viewW + 400)) - 200;
      const offset = (i * 83) % this.viewH;
      const x = dx >= 0 ? base : this.viewW - base;
      const y = (offset + base * dy * 0.4 + this.viewH) % this.viewH;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - dx * 95, y - dy * 95);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBoundsRing(ctx: CanvasRenderingContext2D, world: WorldState) {
    const r = world.boundsRadius;
    const isZeroG = world.zeroGravityOverride;
    const rgb = isZeroG ? '167, 139, 250' : '248, 113, 113';
    const pulse = 0.85 + Math.sin(world.timeElapsed * 3.2) * 0.15;

    ctx.save();
    // Outer translucent danger zone band (immediately shows which side is OUT even when zoomed in!)
    const outerBand = 1600;
    ctx.beginPath();
    ctx.arc(0, 0, r + outerBand, 0, Math.PI * 2);
    ctx.arc(0, 0, r, 0, Math.PI * 2, true);
    ctx.fillStyle = `rgba(${rgb}, 0.13)`;
    ctx.fill();

    // Inner subtle caution ring at 85% radius
    ctx.strokeStyle = `rgba(251, 191, 36, 0.28)`;
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 16]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Strong outer rim glow band
    ctx.strokeStyle = `rgba(${rgb}, ${0.26 * pulse})`;
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.arc(0, 0, r + 12, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp high-contrast dashed main boundary line
    ctx.strokeStyle = `rgba(${rgb}, ${0.88 * pulse})`;
    ctx.lineWidth = 6;
    ctx.setLineDash([28, 16]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Perimeter tick marks every 15 degrees for motion & proximity clarity
    ctx.strokeStyle = `rgba(254, 202, 202, 0.72)`;
    ctx.lineWidth = 3;
    for (let deg = 0; deg < 360; deg += 15) {
      const a = (deg * Math.PI) / 180;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const isMajor = deg % 45 === 0;
      const tickIn = isMajor ? 26 : 12;
      const tickOut = isMajor ? 18 : 8;
      ctx.beginPath();
      ctx.moveTo(ca * (r - tickIn), sa * (r - tickIn));
      ctx.lineTo(ca * (r + tickOut), sa * (r + tickOut));
      ctx.stroke();

      if (isMajor) {
        ctx.save();
        ctx.translate(ca * (r + 48), sa * (r + 48));
        ctx.rotate(this.camAngle);
        ctx.font = '800 18px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = `rgba(254, 202, 202, 0.85)`;
        ctx.fillText('エリア外', 0, 0);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private drawStarLight(ctx: CanvasRenderingContext2D, st: StarLight, time: number, glow: boolean) {
    const pulse = 1 + Math.sin(time * 2.1) * 0.04;
    ctx.save();
    // Outer heat zone glow
    const heatRad = st.radius * 3.1;
    const hg = ctx.createRadialGradient(st.x, st.y, st.radius * 0.4, st.x, st.y, heatRad);
    hg.addColorStop(0, st.color === '#93C5FD' ? 'rgba(147, 197, 253, 0.55)' : 'rgba(253, 224, 71, 0.52)');
    hg.addColorStop(0.32, st.color === '#93C5FD' ? 'rgba(56, 189, 248, 0.16)' : 'rgba(251, 146, 60, 0.18)');
    hg.addColorStop(1, 'rgba(7, 11, 20, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(st.x, st.y, heatRad, 0, Math.PI * 2);
    ctx.fill();

    // Heat danger ring
    ctx.strokeStyle = st.color === '#93C5FD' ? 'rgba(125, 211, 252, 0.25)' : 'rgba(251, 146, 60, 0.28)';
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 14]);
    ctx.beginPath();
    ctx.arc(st.x, st.y, st.radius * 2.0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (glow) {
      ctx.shadowBlur = 38;
      ctx.shadowColor = st.color;
    }
    const cg = ctx.createRadialGradient(st.x, st.y, st.radius * 0.1, st.x, st.y, st.radius * pulse);
    cg.addColorStop(0, '#FFFFFF');
    cg.addColorStop(0.55, st.color);
    cg.addColorStop(1, st.color === '#93C5FD' ? '#0284C7' : '#EA580C');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(st.x, st.y, st.radius * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawSupplyItem(ctx: CanvasRenderingContext2D, item: SupplyItemState, time: number, glow: boolean) {
    const def = SUPPLY_ITEMS[item.type];
    const color = def?.color ?? '#34D399';
    ctx.save();
    ctx.translate(item.x, item.y);

    if (item.warningTimer > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 12);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.4 + pulse * 0.5;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, item.radius + 14 * (item.warningTimer / 2.2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }

    const bob = Math.sin(time * 4 + item.angle) * 2.5;
    ctx.translate(0, bob);
    if (glow) {
      ctx.shadowBlur = 14;
      ctx.shadowColor = color;
    }
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, item.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.font = '800 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const shortIcon =
      item.type === 'medkit' ? '+' :
      item.type === 'fuel_tank' ? 'F' :
      item.type === 'gravity_battery' ? 'G' :
      item.type === 'coolant' ? 'C' :
      item.type === 'space_shield' ? 'S' :
      item.type === 'mass_capsule' ? 'M' :
      item.type === 'light_capsule' ? 'L' : 'O';
    ctx.fillText(shortIcon, 0, 1);

    // Subtle TTL arc
    if (item.ttl < 8) {
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, item.radius + 4, -Math.PI / 2, -Math.PI / 2 + (item.ttl / 8) * Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawAsteroid(
    ctx: CanvasRenderingContext2D,
    ast: AsteroidState,
    time: number,
    glow: boolean,
    showHitboxes: boolean,
    isSelected = false
  ) {
    const verts = getWorldVertices(ast);
    if (verts.length < 3) return;

    const mat = ast.material ? MATERIALS[ast.material] : undefined;
    const spd = Math.hypot(ast.vx, ast.vy);
    const isLaunchedHot = ((ast.launchTimer ?? 0) > 0 && spd > 125) || (ast.kind === 'meteor' && spd > 170);
    const hpRatio = ast.maxHp > 0 ? Math.max(0, Math.min(1, ast.hp / ast.maxHp)) : 1;
    const isCollapsing = ast.breakable !== false && hpRatio > 0 && hpRatio <= 0.25;
    const isUraniumFuse = (ast.uraniumFuse ?? 0) > 0;

    // Field radius indicator rings (magnet / antigravity / dark_matter)
    if (ast.kind === 'magnet' || ast.material === 'antigravity' || ast.material === 'dark_matter') {
      const mRad = ast.fieldRadius ?? ast.magnetRadius ?? 280;
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.5);
      const ringColor =
        ast.material === 'antigravity'
          ? `rgba(34, 211, 238, ${0.18 + pulse * 0.16})`
          : ast.material === 'dark_matter'
            ? `rgba(168, 85, 247, ${0.22 + pulse * 0.18})`
            : `rgba(192, 132, 252, ${0.14 + pulse * 0.16})`;
      ctx.save();
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(ast.x, ast.y, mRad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Fiery trail wedge behind launched meteors
    if (isLaunchedHot) {
      const ang = Math.atan2(ast.vy, ast.vx);
      const trailLen = Math.min(130, 32 + spd * 0.16);
      ctx.save();
      ctx.translate(ast.x, ast.y);
      ctx.rotate(ang);
      const tg = ctx.createLinearGradient(0, 0, -trailLen, 0);
      tg.addColorStop(0, 'rgba(250, 204, 21, 0.72)');
      tg.addColorStop(0.5, 'rgba(249, 115, 22, 0.35)');
      tg.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(0, -ast.radius * 0.78);
      ctx.lineTo(-trailLen, 0);
      ctx.lineTo(0, ast.radius * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    if (
      glow &&
      (isLaunchedHot ||
        isCollapsing ||
        ast.kind === 'ice' ||
        ast.kind === 'meteor' ||
        ast.kind === 'rotating' ||
        ast.kind === 'magnet' ||
        ast.kind === 'bounce' ||
        ast.kind === 'unbreakable')
    ) {
      ctx.shadowBlur = isLaunchedHot ? 26 : isCollapsing ? 18 : ast.kind === 'meteor' ? 18 : 12;
      ctx.shadowColor = isLaunchedHot
        ? '#FACC15'
        : isCollapsing
          ? '#F97316'
          : ast.kind === 'bounce'
            ? '#34D399'
            : ast.kind === 'unbreakable'
              ? '#FBBF24'
              : ast.rimColor;
    }

    // Main polygon fill
    ctx.beginPath();
    ctx.moveTo(verts[0].x, verts[0].y);
    for (let i = 1; i < verts.length; i++) {
      ctx.lineTo(verts[i].x, verts[i].y);
    }
    ctx.closePath();

    const grad = ctx.createLinearGradient(
      ast.x - ast.radius * 0.7,
      ast.y - ast.radius * 0.7,
      ast.x + ast.radius * 0.7,
      ast.y + ast.radius * 0.7
    );
    grad.addColorStop(0, isCollapsing && Math.floor(time * 10) % 2 === 0 ? '#7C2D12' : ast.color);
    grad.addColorStop(1, '#101622');
    ctx.fillStyle = grad;
    ctx.fill();

    // Comic bold rim stroke
    ctx.shadowBlur = 0;
    ctx.lineWidth =
      ast.kind === 'unbreakable' ? 5.5 : ast.kind === 'bounce' ? 5 : ast.kind === 'ice' ? 4.5 : 4;
    ctx.strokeStyle = isCollapsing
      ? '#FB923C'
      : ast.kind === 'unbreakable'
        ? '#FBBF24'
        : ast.kind === 'bounce'
          ? '#34D399'
          : ast.rimColor;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Inner bevel & craters clipped inside exact polygon
    ctx.clip();
    let s = ast.craterSeed >>> 0;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    const craterCount = ast.kind === 'ice' ? 2 : 4;
    ctx.save();
    ctx.translate(ast.x, ast.y);
    ctx.rotate(ast.angle);
    for (let i = 0; i < craterCount; i++) {
      const ca = rand() * Math.PI * 2;
      const cd = rand() * ast.radius * 0.5;
      const cr = 10 + rand() * (ast.radius * 0.16);
      ctx.fillStyle = ast.kind === 'ice' ? 'rgba(186, 230, 253, 0.14)' : 'rgba(2, 6, 23, 0.35)';
      ctx.beginPath();
      ctx.arc(Math.cos(ca) * cd, Math.sin(ca) * cd, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Visual cue for asteroid type
    if (ast.kind === 'rotating') {
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.32)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, ast.radius * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (ast.kind === 'moving') {
      ctx.fillStyle = 'rgba(76, 161, 158, 0.5)';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (ast.kind === 'heavy') {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, ast.radius * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, ast.radius * 0.25, 0, Math.PI * 2);
      ctx.stroke();
    } else if (ast.kind === 'unbreakable') {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.38)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, ast.radius * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
    } else if (ast.kind === 'bounce') {
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, ast.radius * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (ast.kind === 'magnet') {
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, ast.radius * 0.34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#C084FC';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (ast.kind === 'fragile') {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(-ast.radius * 0.6, -ast.radius * 0.2);
      ctx.lineTo(ast.radius * 0.55, ast.radius * 0.35);
      ctx.moveTo(-ast.radius * 0.2, ast.radius * 0.55);
      ctx.lineTo(ast.radius * 0.3, -ast.radius * 0.55);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 4-Stage Fracture Cracks (100-76 normal, 75-51 small, 50-26 large, 25-1 collapsing)
    if (ast.breakable !== false && hpRatio < 0.76) {
      const stage = hpRatio > 0.5 ? 1 : hpRatio > 0.25 ? 2 : 3;
      const crackSeed = (ast.craterSeed ^ 0x9e3779b9) >>> 0;
      let cs = crackSeed;
      const crand = () => {
        cs = (cs * 1664525 + 1013904223) >>> 0;
        return cs / 4294967296;
      };
      const lines = stage === 1 ? 2 : stage === 2 ? 4 : 6;
      ctx.strokeStyle =
        stage === 3 ? '#FDBA74' : stage === 2 ? 'rgba(251, 146, 60, 0.85)' : 'rgba(15, 23, 42, 0.78)';
      ctx.lineWidth = stage === 3 ? 3.2 : stage === 2 ? 2.4 : 1.7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < lines; i++) {
        const a = crand() * Math.PI * 2;
        const len = ast.radius * (stage === 1 ? 0.42 : stage === 2 ? 0.74 : 0.96);
        const mx = Math.cos(a + (crand() - 0.5) * 0.45) * len * 0.52;
        const my = Math.sin(a + (crand() - 0.5) * 0.45) * len * 0.52;
        ctx.moveTo((crand() - 0.5) * ast.radius * 0.16, (crand() - 0.5) * ast.radius * 0.16);
        ctx.lineTo(mx, my);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      }
      ctx.stroke();

      if (stage === 3) {
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    // Material-specific details (v1.3)
    if (ast.material === 'crystal' || ast.kind === 'crystal') {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-ast.radius * 0.5, -ast.radius * 0.3);
      ctx.lineTo(0, -ast.radius * 0.7);
      ctx.lineTo(ast.radius * 0.48, -ast.radius * 0.1);
      ctx.lineTo(-ast.radius * 0.1, ast.radius * 0.55);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = `rgba(224, 242, 254, ${0.15 + 0.1 * Math.sin(time * 5 + ast.craterSeed)})`;
      ctx.fill();
    } else if (ast.material === 'uranium' || ast.kind === 'uranium') {
      const pulse = 0.5 + 0.5 * Math.sin(time * (isUraniumFuse ? 22 : 5));
      ctx.fillStyle = isUraniumFuse ? `rgba(190, 242, 100, ${0.4 + pulse * 0.5})` : `rgba(132, 204, 22, ${0.25 + pulse * 0.2})`;
      ctx.beginPath();
      ctx.arc(0, 0, ast.radius * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isUraniumFuse ? '#FDE047' : '#A3E635';
      ctx.lineWidth = isUraniumFuse ? 4 : 2.5;
      ctx.stroke();
    } else if (ast.material === 'iron' || ast.material === 'metal') {
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.28)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-ast.radius * 0.65, -ast.radius * 0.65);
      ctx.lineTo(ast.radius * 0.65, ast.radius * 0.65);
      ctx.stroke();
    } else if (ast.material === 'antigravity') {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, ast.radius * 0.45, 0, Math.PI * 2);
      ctx.stroke();
    } else if (ast.material === 'dark_matter') {
      ctx.fillStyle = '#020617';
      ctx.strokeStyle = '#A855F7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, ast.radius * 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Hollow planet inner cavity & entrance arch cues
    if (ast.isHollow && ast.innerRadius) {
      ctx.fillStyle = 'rgba(5, 8, 18, 0.94)';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, ast.innerRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner entrance cutouts matching hollowEntranceAngles
      const entrances = ast.hollowEntranceAngles ?? [0, Math.PI];
      for (const ea of entrances) {
        ctx.save();
        ctx.rotate(ea);
        ctx.fillStyle = '#070b14';
        ctx.fillRect(ast.innerRadius - 10, -48, ast.radius - ast.innerRadius + 30, 96);
        ctx.strokeStyle = '#7DD3FC';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(ast.innerRadius - 2, -48, ast.radius - ast.innerRadius + 8, 96);
        ctx.restore();
      }
    }

    ctx.restore();
    ctx.restore();

    // Uranium fuse expanding warning ring
    if (isUraniumFuse) {
      ctx.save();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 3.5;
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(time * 24);
      ctx.beginPath();
      ctx.arc(ast.x, ast.y, ast.radius + 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Frozen sandbox lock cue
    if (ast.frozen) {
      ctx.save();
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(ast.x, ast.y, ast.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Sandbox selection highlight ring
    if (isSelected) {
      ctx.save();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(ast.x, ast.y, ast.radius + 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#FDE047';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(mat?.japaneseName ?? ast.material ?? ast.kind, ast.x, ast.y - ast.radius - 20);
      ctx.restore();
    }

    if (showHitboxes) {
      ctx.save();
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < verts.length; i++) {
        const a = verts[i];
        const b = verts[(i + 1) % verts.length];
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = dy / len;
        const ny = -dx / len;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + nx * 16, my + ny * 16);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawHazardField(
    ctx: CanvasRenderingContext2D,
    f: HazardField,
    time: number,
    glow: boolean
  ) {
    ctx.save();
    const fade = Math.min(1, f.ttl / Math.min(0.6, f.maxTtl));
    if (f.kind === 'singularity' || f.kind === 'disaster_black_hole') {
      const grad = ctx.createRadialGradient(f.x, f.y, 12, f.x, f.y, f.radius);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0.96)');
      grad.addColorStop(0.18, 'rgba(88, 28, 135, 0.65)');
      grad.addColorStop(0.55, 'rgba(139, 92, 246, 0.16)');
      grad.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.globalAlpha = fade;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();

      // Accretion swirl ring
      ctx.translate(f.x, f.y);
      ctx.rotate(time * 3.8);
      ctx.strokeStyle = f.kind === 'disaster_black_hole' ? '#E879F9' : '#C4B5FD';
      ctx.lineWidth = 3;
      ctx.setLineDash([28, 18]);
      ctx.beginPath();
      ctx.arc(0, 0, f.radius * 0.28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#03040A';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.kind === 'solar_flare' || f.kind === 'shockwave') {
      const prog = 1 - f.ttl / f.maxTtl;
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 10 * (1 - prog);
      ctx.globalAlpha = (1 - prog) * 0.9;
      if (glow) {
        ctx.shadowBlur = 18;
        ctx.shadowColor = f.color;
      }
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius * (0.25 + prog * 0.8), 0, Math.PI * 2);
      ctx.stroke();
    } else if (f.kind === 'ice_trail') {
      ctx.globalAlpha = fade * 0.55;
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (f.kind === 'event_horizon') {
      const grad = ctx.createRadialGradient(f.x, f.y, 18, f.x, f.y, f.radius);
      grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(0.14, 'rgba(88, 28, 135, 0.92)');
      grad.addColorStop(0.42, 'rgba(249, 115, 22, 0.25)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(f.x, f.y);
      ctx.rotate(time * 2.2);
      ctx.strokeStyle = '#F97316';
      ctx.lineWidth = 5;
      ctx.setLineDash([36, 22]);
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(100, f.radius * 0.22), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#02040a';
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(62, f.radius * 0.14), 0, Math.PI * 2);
      ctx.fill();
    } else if (f.kind === 'uranium_blast') {
      const prog = 1 - f.ttl / f.maxTtl;
      ctx.globalAlpha = (1 - prog) * 0.95;
      if (glow) {
        ctx.shadowBlur = 24;
        ctx.shadowColor = '#84CC16';
      }
      ctx.fillStyle = 'rgba(132, 204, 22, 0.25)';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius * (0.2 + prog * 0.8), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#BEF264';
      ctx.lineWidth = 8 * (1 - prog);
      ctx.stroke();
    } else if (f.kind === 'gravity_shift') {
      ctx.globalAlpha = fade * 0.45;
      ctx.strokeStyle = '#A78BFA';
      ctx.lineWidth = 3;
      ctx.setLineDash([18, 14]);
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (f.kind === 'space_freeze') {
      ctx.globalAlpha = fade * 0.38;
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.kind === 'repulsion_field') {
      const prog = 1 - f.ttl / f.maxTtl;
      ctx.globalAlpha = (1 - prog * 0.75) * 0.85;
      if (glow) {
        ctx.shadowBlur = 22;
        ctx.shadowColor = '#E0F2FE';
      }
      const rg = ctx.createRadialGradient(f.x, f.y, f.radius * 0.1, f.x, f.y, f.radius);
      rg.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
      rg.addColorStop(0.6, 'rgba(186, 230, 253, 0.18)');
      rg.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 4 * (1 - prog * 0.5);
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius * (0.35 + 0.65 * prog), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPortalPair(ctx: CanvasRenderingContext2D, pt: PortalPair, time: number, glow: boolean) {
    const drawGate = (x: number, y: number, color: string, label: string) => {
      ctx.save();
      ctx.translate(x, y);
      if (glow) {
        ctx.shadowBlur = 16;
        ctx.shadowColor = color;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, pt.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fill();
      ctx.rotate(time * 3);
      ctx.setLineDash([12, 10]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#FBCFE8';
      ctx.beginPath();
      ctx.arc(0, 0, pt.radius * 0.65, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.fillStyle = '#FDF2F8';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, x, y + 4);
      ctx.restore();
    };
    drawGate(pt.ax, pt.ay, '#F472B6', 'A');
    drawGate(pt.bx, pt.by, '#38BDF8', 'B');
  }

  /** Draws an articulated humanoid space-fighter with distinct limbs, joints, helmet visor, jetpack, and weapon! */
  private drawCharacter(
    ctx: CanvasRenderingContext2D,
    p: PlayerState,
    time: number,
    glow: boolean,
    isLocal: boolean
  ) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    // Subtle magnet glow under feet when adhering
    if (p.adhesionOn && p.grounded) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.ellipse(0, 21, 14, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Invulnerability blink
    if (p.invulnTimer > 0 && Math.floor(time * 16) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    const walk = p.grounded ? Math.sin(p.walkPhase) : 0.25 * Math.sin(time * 4);
    const f = p.facing;

    // Back leg (thigh + shin with knee joint)
    this.drawLimbSegment(ctx, -3, 7, -3 - walk * 7, 15, 4.8, '#334155');
    this.drawLimbSegment(ctx, -3 - walk * 7, 15, -3 - walk * 4, 21, 4.4, '#E2E8F0');

    // Front leg
    this.drawLimbSegment(ctx, 3, 7, 3 + walk * 7, 15, 4.8, '#475569');
    this.drawLimbSegment(ctx, 3 + walk * 7, 15, 3 + walk * 4, 21, 4.4, '#F8FAFC');

    // Jetpack
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-10 * f - 3, -9, 6, 13, 2);
    ctx.fill();
    ctx.stroke();

    // Boost flame if rocket boosting or dashing
    if (p.boostTimer > 0 || p.dashTimer > 0 || p.cometDashTimer > 0 || (!p.grounded && !p.adhesionOn)) {
      ctx.fillStyle = p.cometDashTimer > 0 ? '#7DD3FC' : '#FDE047';
      ctx.beginPath();
      ctx.moveTo(-10 * f, 4);
      ctx.lineTo(-10 * f - 4, 12 + Math.random() * 6);
      ctx.lineTo(-10 * f + 4, 12 + Math.random() * 6);
      ctx.closePath();
      ctx.fill();
    }

    // Torso
    ctx.fillStyle = p.hitFlashTimer > 0 ? '#FFFFFF' : p.color;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-7.5, -10, 15, 18, 5);
    ctx.fill();
    ctx.stroke();

    // Chest harness stripe
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-3, -6, 6, 5);
    ctx.fillStyle = p.solarHeat >= 3 ? '#FDE047' : '#38BDF8';
    ctx.fillRect(-1.5, -4.5, 3, 2.5);

    // Back arm
    this.drawLimbSegment(ctx, -4 * f, -5, -9 * f, 1, 4, '#64748B');

    // Head + comic space helmet visor
    if (glow && (isLocal || p.solarHeat >= 3)) {
      ctx.shadowBlur = 10;
      ctx.shadowColor = p.solarHeat >= 3 ? '#FDE047' : p.color;
    }
    ctx.fillStyle = p.hitFlashTimer > 0 ? '#FFFFFF' : '#F8FAFC';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -17, 8.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Visor
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(f > 0 ? -1 : -7.5, -20.5, 8.5, 6.5, 3);
    ctx.fill();
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.roundRect(f > 0 ? 1.5 : -6, -19.2, 4.5, 2.4, 1);
    ctx.fill();

    // Weapon arm & weapon aimed precisely along aimAngle relative to body angle!
    const localAim = p.aimAngle - p.angle;
    ctx.save();
    ctx.translate(0, -4);
    ctx.rotate(localAim);
    this.drawLimbSegment(ctx, 0, 0, 12, 0, 4.2, p.color);
    this.drawEquippedWeapon(
      ctx,
      p.weaponId,
      p.weaponId === 'telescope' ? (p.observationTimer ?? 0) > 0 : p.solarHeat >= 3
    );
    ctx.restore();

    ctx.restore();
  }

  private drawLimbSegment(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    width: number,
    color: string
  ) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = width + 2.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  private drawEquippedWeapon(ctx: CanvasRenderingContext2D, weaponId: WeaponId, charged: boolean) {
    const w = WEAPONS_BY_ID[weaponId];
    ctx.save();
    ctx.translate(10, 0);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.8;

    switch (weaponId) {
      case 'rocket':
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.roundRect(-2, -5, 22, 10, 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = w.accent;
        ctx.fillRect(14, -5, 6, 10);
        break;
      case 'blackhole':
        ctx.fillStyle = '#1E1B4B';
        ctx.beginPath();
        ctx.roundRect(-2, -4, 15, 8, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = w.accent;
        ctx.beginPath();
        ctx.arc(16, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'solar':
        ctx.fillStyle = charged ? '#FEF08A' : w.accent;
        ctx.beginPath();
        ctx.roundRect(-1, -4.5, 19, 9, 4);
        ctx.fill();
        ctx.stroke();
        break;
      case 'crescent':
        ctx.fillStyle = w.accent;
        ctx.beginPath();
        ctx.arc(12, 0, 8, -Math.PI * 0.65, Math.PI * 0.65, false);
        ctx.arc(8, 0, 6.5, Math.PI * 0.65, -Math.PI * 0.65, true);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      case 'meteor':
        ctx.fillStyle = '#64748B';
        ctx.fillRect(0, -2, 18, 4);
        ctx.fillStyle = '#451A1E';
        ctx.strokeStyle = w.accent;
        ctx.beginPath();
        ctx.roundRect(14, -9, 12, 18, 3);
        ctx.fill();
        ctx.stroke();
        break;
      case 'satellite':
        ctx.fillStyle = w.accent;
        ctx.beginPath();
        ctx.roundRect(0, -3.5, 14, 7, 2);
        ctx.fill();
        ctx.stroke();
        break;
      case 'wormhole':
        ctx.fillStyle = '#312E81';
        ctx.beginPath();
        ctx.roundRect(0, -4, 15, 8, 3);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = w.accent;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(18, 0, 3, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      case 'comet':
        ctx.fillStyle = w.accent;
        ctx.beginPath();
        ctx.moveTo(0, -4);
        ctx.lineTo(22, 0);
        ctx.lineTo(0, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      case 'space_bat':
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.roundRect(0, -2.5, 11, 5, 2);
        ctx.fill();
        ctx.fillStyle = w.accent;
        ctx.beginPath();
        ctx.roundRect(9, -5.5, 18, 11, 4.5);
        ctx.fill();
        ctx.stroke();
        break;
      case 'gravity_hand':
        ctx.fillStyle = '#4C1D95';
        ctx.beginPath();
        ctx.roundRect(0, -5, 12, 10, 3);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = w.accent;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(12, -4);
        ctx.lineTo(20, -7);
        ctx.moveTo(12, 4);
        ctx.lineTo(20, 7);
        ctx.stroke();
        break;
      case 'orbit':
        ctx.strokeStyle = w.accent;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(10, 0, 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.arc(18, 0, 3, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'splitter':
        ctx.fillStyle = w.accent;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(20, -2);
        ctx.lineTo(14, 0);
        ctx.lineTo(20, 2);
        ctx.lineTo(0, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      case 'white_hole':
        ctx.fillStyle = '#E0F2FE';
        ctx.beginPath();
        ctx.roundRect(-1, -4.5, 14, 9, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = w.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(16, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      case 'telescope': {
        const c = TELESCOPE_CONFIG.colors;
        // Tripod/mount rail (dark navy)
        ctx.fillStyle = c.barrelNavy;
        ctx.beginPath();
        ctx.roundRect(-3, -4, 28, 8, 2.5);
        ctx.fill();
        ctx.stroke();
        // Main white barrel tube
        ctx.fillStyle = c.barrelWhite;
        ctx.beginPath();
        ctx.roundRect(1, -3.5, 17, 7, 1.5);
        ctx.fill();
        // Wide front dew shield (navy)
        ctx.fillStyle = c.barrelTrim;
        ctx.beginPath();
        ctx.roundRect(18, -5.5, 9, 11, 2);
        ctx.fill();
        ctx.stroke();
        // Gold adjustment rings
        ctx.fillStyle = c.goldRing;
        ctx.fillRect(6, -4.5, 2.6, 9);
        ctx.fillRect(16.5, -5.2, 2.4, 10.4);
        // Star-shaped energy core
        ctx.fillStyle = c.starCore;
        ctx.beginPath();
        ctx.arc(11.5, 0, 2.3, 0, Math.PI * 2);
        ctx.fill();
        // Glowing blue-violet objective lens (intensely bright during observation mode)
        if (charged) {
          ctx.shadowBlur = 16;
          ctx.shadowColor = c.lensGlow;
        }
        ctx.fillStyle = charged ? '#C4B5FD' : c.lensCore;
        ctx.beginPath();
        ctx.ellipse(27, 0, 2.4, 4.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        break;
      }
    }
    ctx.restore();
  }

  private drawHammerSwing(ctx: CanvasRenderingContext2D, p: PlayerState) {
    const prog = 1 - p.hammerSwingTimer / 0.26;
    const sweep = p.hammerSwingAngle - 1.1 + prog * 2.2;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
    ctx.lineWidth = 10 * (1 - prog * 0.6);
    ctx.beginPath();
    ctx.arc(0, 0, 56, p.hammerSwingAngle - 1.1, sweep);
    ctx.stroke();

    const hx = Math.cos(sweep) * 58;
    const hy = Math.sin(sweep) * 58;
    ctx.fillStyle = '#7F1D1D';
    ctx.strokeStyle = '#FB923C';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(hx, hy, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawSatellite(ctx: CanvasRenderingContext2D, p: PlayerState, glow: boolean) {
    ctx.save();
    ctx.translate(p.satX, p.satY);
    if (glow) {
      ctx.shadowBlur = 10;
      ctx.shadowColor = '#34D399';
    }
    ctx.rotate(p.satOrbitAngle);
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(-12, -3, 24, 6);
    ctx.fillStyle = '#34D399';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawRagdoll(ctx: CanvasRenderingContext2D, rag: ActiveRagdoll, p: PlayerState) {
    for (const limb of rag.limbs) {
      ctx.save();
      ctx.translate(limb.body.position.x, limb.body.position.y);
      ctx.rotate(limb.body.angle);
      ctx.fillStyle = p.hitFlashTimer > 0 ? '#FFFFFF' : limb.color;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.8;
      if (limb.name === 'head') {
        ctx.beginPath();
        ctx.arc(0, 0, 7.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(-2, -3, 6, 4);
      } else {
        ctx.beginPath();
        ctx.roundRect(-limb.w * 0.5, -limb.h * 0.5, limb.w, limb.h, 2.5);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawPlayerNameplate(ctx: CanvasRenderingContext2D, p: PlayerState, isLocal: boolean) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(this.camAngle);
    ctx.translate(0, -38);
    ctx.font = '700 11px "DM Sans", "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isLocal ? '#FDE047' : 'rgba(241, 245, 249, 0.9)';
    ctx.fillText(p.name, 0, -6);

    // Slim HP bar above head
    const bw = 34;
    const bh = 4;
    const ratio = Math.max(0, Math.min(1, p.hp / p.maxHp));
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(-bw * 0.5, 0, bw, bh);
    ctx.fillStyle = ratio > 0.45 ? p.color : '#FB7185';
    ctx.fillRect(-bw * 0.5, 0, bw * ratio, bh);
    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, pr: ProjectileState, glow: boolean) {
    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.rotate(pr.angle);
    if (glow) {
      ctx.shadowBlur = 12;
      ctx.shadowColor = pr.color;
    }

    if (pr.kind === 'rocket') {
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.roundRect(-10, -4.5, 18, 9, 3);
      ctx.fill();
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(8, -4.5);
      ctx.lineTo(15, 0);
      ctx.lineTo(8, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(-10, -3);
      ctx.lineTo(-18 - Math.random() * 6, 0);
      ctx.lineTo(-10, 3);
      ctx.closePath();
      ctx.fill();
    } else if (pr.kind === 'crescent') {
      ctx.fillStyle = pr.color;
      ctx.strokeStyle = '#713F12';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, pr.radius, -Math.PI * 0.72, Math.PI * 0.72, false);
      ctx.arc(-5, 0, pr.radius * 0.78, Math.PI * 0.72, -Math.PI * 0.72, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (pr.kind === 'satellite_laser') {
      ctx.fillStyle = '#A7F3D0';
      ctx.fillRect(-14, -2.5, 28, 5);
    } else if (pr.kind === 'gravity_orb') {
      ctx.fillStyle = '#1E1B4B';
      ctx.strokeStyle = '#A78BFA';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (pr.kind === 'splitter_slash') {
      ctx.fillStyle = pr.color;
      ctx.strokeStyle = '#FFF7ED';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, pr.radius * 1.25, -Math.PI * 0.55, Math.PI * 0.55, false);
      ctx.arc(-6, 0, pr.radius * 0.9, Math.PI * 0.55, -Math.PI * 0.55, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (pr.kind === 'white_hole_orb') {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (pr.kind === 'star_shot') {
      const emp = Boolean(pr.empowered);
      const len = emp ? 42 : 30;
      const hw = emp ? 4.2 : 2.8;
      // Glowing blue-white elongated sniper trail
      ctx.fillStyle = emp ? 'rgba(196, 181, 253, 0.35)' : 'rgba(96, 165, 250, 0.35)';
      ctx.beginPath();
      ctx.moveTo(len * 0.65, 0);
      ctx.lineTo(-len * 1.4, -hw * 1.5);
      ctx.lineTo(-len * 1.4, hw * 1.5);
      ctx.closePath();
      ctx.fill();
      // Core lance
      ctx.fillStyle = TELESCOPE_CONFIG.colors.boltCore;
      ctx.strokeStyle = emp ? TELESCOPE_CONFIG.colors.empoweredBolt : TELESCOPE_CONFIG.colors.boltEdge;
      ctx.lineWidth = emp ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(len * 0.72, 0);
      ctx.lineTo(-len * 0.45, -hw);
      ctx.lineTo(-len * 0.9, 0);
      ctx.lineTo(-len * 0.45, hw);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Star tip glint
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(len * 0.5, 0, emp ? 3.8 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, pr.radius * 1.45, pr.radius * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(2, 0, pr.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawBatSwing(ctx: CanvasRenderingContext2D, p: PlayerState) {
    const t = p.batSwingTimer ?? 0;
    const base = p.batSwingAngle ?? p.aimAngle;
    const prog = Math.max(0, Math.min(1, 1 - t / 0.24));
    const sweep = base - 1.2 + prog * 2.4;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = 12 * (1 - prog * 0.55);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 58, base - 1.2, sweep);
    ctx.stroke();

    const bx = Math.cos(sweep) * 62;
    const by = Math.sin(sweep) * 62;
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(Math.cos(sweep) * 16, Math.sin(sweep) * 16);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.restore();
  }

  private drawGravityTether(
    ctx: CanvasRenderingContext2D,
    p: PlayerState,
    ast: AsteroidState,
    time: number
  ) {
    ctx.save();
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.8)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -time * 90;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(ast.x, ast.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(233, 213, 255, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ast.x, ast.y, ast.radius + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawCheckpoints(
    ctx: CanvasRenderingContext2D,
    checkpoints: RaceCheckpoint[],
    nextIdx: number,
    time: number,
    glow: boolean
  ) {
    checkpoints.forEach((cp, idx) => {
      const isCurrent = idx === nextIdx;
      const isDone = idx < nextIdx;
      const pulse = 0.85 + 0.15 * Math.sin(time * 5);
      ctx.save();
      ctx.translate(cp.x, cp.y);
      if (glow && isCurrent) {
        ctx.shadowBlur = 22;
        ctx.shadowColor = '#34D399';
      }
      ctx.strokeStyle = isDone
        ? 'rgba(148, 163, 184, 0.28)'
        : isCurrent
          ? '#34D399'
          : 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = isCurrent ? 5 : 2.5;
      ctx.setLineDash(isCurrent ? [16, 10] : [8, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, cp.radius * (isCurrent ? pulse : 1), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.rotate(this.camAngle);
      ctx.fillStyle = isCurrent ? '#A7F3D0' : isDone ? '#64748B' : '#BAE6FD';
      ctx.font = `700 ${isCurrent ? 18 : 13}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isDone ? '✓' : `${idx + 1}`, 0, 0);
      ctx.restore();
    });
  }

  private drawOrbitUi(ctx: CanvasRenderingContext2D, world: WorldState, p: PlayerState, time: number) {
    if (p.moveState === 'ORBITING' && p.orbitAsteroidId) {
      const ast = world.asteroids.find((a) => a.id === p.orbitAsteroidId);
      if (!ast) return;
      const warn = ast.breakable !== false && ast.maxHp > 0 && ast.hp / ast.maxHp <= 0.25;
      const color = warn ? '#FB7185' : '#38BDF8';
      const r = p.orbitRadius;
      ctx.save();
      ctx.strokeStyle = warn ? 'rgba(251, 113, 133, 0.85)' : 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = warn ? 3.5 : 2.5;
      ctx.setLineDash([12, 10]);
      ctx.lineDashOffset = -time * 65 * p.orbitDir;
      ctx.beginPath();
      ctx.arc(ast.x, ast.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Direction arrows around the orbit ring
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + time * 0.9 * p.orbitDir;
        const ax = ast.x + Math.cos(ang) * r;
        const ay = ast.y + Math.sin(ang) * r;
        const tang = ang + (Math.PI / 2) * p.orbitDir;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(tang);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-5, -5);
        ctx.lineTo(-5, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Tangent exit-vector preview from player position (bright cyan when GRAVITY SLINGSHOT boost ready!)
      const slingshot = p.slingshotBoost ?? 0;
      const isSlingshot = slingshot > 0.1;
      const tangAngle = Math.atan2(p.y - ast.y, p.x - ast.x) + (Math.PI / 2) * p.orbitDir;
      const arrowLen = Math.min(200, 48 + Math.abs(p.orbitSpeed) * 0.14 + slingshot * 65);
      const ex = p.x + Math.cos(tangAngle) * arrowLen;
      const ey = p.y + Math.sin(tangAngle) * arrowLen;
      ctx.strokeStyle = isSlingshot ? '#38BDF8' : '#FDE047';
      ctx.lineWidth = isSlingshot ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(tangAngle);
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Speed label near player
      ctx.save();
      ctx.translate(p.x, p.y + 38);
      ctx.rotate(this.camAngle);
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = warn ? '#FDA4AF' : '#BAE6FD';
      ctx.fillText(`${Math.round(Math.abs(p.orbitSpeed))} u/s`, 0, 0);
      if (warn) {
        ctx.fillStyle = '#FB7185';
        ctx.fillText('崩壊注意', 0, 14);
      }
      ctx.restore();
      ctx.restore();
      return;
    }

    // Highlight nearest orbitable asteroid when player can enter orbit
    const cand = findOrbitCandidate(world, p);
    if (cand) {
      ctx.save();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.34)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 12]);
      ctx.beginPath();
      ctx.arc(cand.asteroid.x, cand.asteroid.y, cand.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  private drawDebugWorld(
    ctx: CanvasRenderingContext2D,
    world: WorldState,
    local: PlayerState | null | undefined
  ) {
    ctx.save();
    for (const ast of world.asteroids) {
      if (!this.isVisible(ast.x, ast.y, ast.radius + 80)) continue;
      // Asteroid HP & mass label
      ctx.save();
      ctx.translate(ast.x, ast.y);
      ctx.rotate(this.camAngle);
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#F8FAFC';
      ctx.fillText(
        `${Math.round(ast.hp)}/${ast.maxHp} ${ast.kind}`,
        0,
        -6
      );
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(`m=${Math.round(ast.mass ?? 0)} r=${Math.round(ast.radius)}`, 0, 8);
      ctx.restore();

      // Velocity vector
      const spd = Math.hypot(ast.vx, ast.vy);
      if (spd > 5) {
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ast.x, ast.y);
        ctx.lineTo(ast.x + ast.vx * 0.25, ast.y + ast.vy * 0.25);
        ctx.stroke();
      }
    }

    if (local) {
      // Gravity / normal direction vector
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(local.x, local.y);
      ctx.lineTo(local.x - local.normalX * 52, local.y - local.normalY * 52);
      ctx.stroke();

      // Player velocity vector
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(local.x, local.y);
      ctx.lineTo(local.x + local.vx * 0.25, local.y + local.vy * 0.25);
      ctx.stroke();

      // Attached edge info
      ctx.save();
      ctx.translate(local.x, local.y - 60);
      ctx.rotate(this.camAngle);
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#38BDF8';
      ctx.fillText(
        `${local.moveState} e=${local.attachedEdgeIndex}`,
        0,
        0
      );
      ctx.restore();
    }
    ctx.restore();
  }

  private drawDebugHud(
    ctx: CanvasRenderingContext2D,
    world: WorldState,
    local: PlayerState | null | undefined,
    debugInfo?: { fps: number; ping: number }
  ) {
    const fragCount = world.asteroids.filter((a) => a.isFragment).length;
    const lines = [
      `FPS: ${debugInfo ? Math.round(debugInfo.fps) : '--'}  PING: ${debugInfo ? debugInfo.ping : 0}ms`,
      `AST: ${world.asteroids.length} (FRAG: ${fragCount})  PROJ: ${world.projectiles.length}`,
      `STATE: ${local?.moveState ?? 'NONE'}  EDGE: ${local?.attachedEdgeIndex ?? -1}`,
      `VEL: ${local ? Math.round(Math.hypot(local.vx, local.vy)) : 0}  ORBIT: ${local?.orbitAsteroidId ?? '-'} (${Math.round(local?.orbitSpeed ?? 0)})`,
      `G-NORM: ${local ? `${local.normalX.toFixed(2)}, ${local.normalY.toFixed(2)}` : '-'}`,
    ];
    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    ctx.lineWidth = 1;
    ctx.fillRect(14, 72, 286, lines.length * 16 + 14);
    ctx.strokeRect(14, 72, 286, lines.length * 16 + 14);
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#7DD3FC';
    lines.forEach((ln, i) => ctx.fillText(ln, 22, 89 + i * 16));
    ctx.restore();
  }

  private updateObservationCache(world: WorldState, local: PlayerState) {
    if (
      this.obsCacheTime >= 0 &&
      Math.abs(world.timeElapsed - this.obsCacheTime) < TELESCOPE_CONFIG.prediction.recalcIntervalSec
    ) {
      return;
    }
    this.obsCacheTime = world.timeElapsed;

    // Predict meteor & fragment trajectories (capped for low overhead)
    const meteorPaths: Array<{ id: string; pts: Array<{ x: number; y: number }>; speed: number }> = [];
    for (const ast of world.asteroids) {
      if (meteorPaths.length >= TELESCOPE_CONFIG.prediction.maxPredictedMeteors) break;
      const spd = Math.hypot(ast.vx, ast.vy);
      if (spd < 35 && !ast.knockable && ast.kind !== 'meteor' && !ast.isFragment) continue;
      if (spd < 15) continue;
      meteorPaths.push({
        id: ast.id,
        pts: predictMeteorTrajectory(ast, world.boundsRadius),
        speed: Math.round(spd),
      });
    }
    this.obsMeteorPaths = meteorPaths;

    // Predict enemy linear positions & distances
    const preds: typeof this.obsEnemyPreds = [];
    for (const p of world.players) {
      if (p.id === local.id || p.respawnTimer > 0 || p.eliminated) continue;
      const dist = Math.hypot(p.x - local.x, p.y - local.y);
      const pred = predictLinearPosition(
        p.x,
        p.y,
        p.vx,
        p.vy,
        TELESCOPE_CONFIG.prediction.enemyLeadSec
      );
      preds.push({
        id: p.id,
        name: p.name,
        x: p.x,
        y: p.y,
        px: pred.x,
        py: pred.y,
        vx: p.vx,
        vy: p.vy,
        dist: Math.round(dist),
        color: p.color,
      });
    }
    this.obsEnemyPreds = preds;
  }

  private drawObservationWorldOverlay(ctx: CanvasRenderingContext2D, world: WorldState, _local: PlayerState) {
    ctx.save();

    // 1. Meteor trajectory prediction lines & speeds
    for (const m of this.obsMeteorPaths) {
      if (m.pts.length < 2) continue;
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(m.pts[0].x, m.pts[0].y);
      for (let i = 1; i < m.pts.length; i++) ctx.lineTo(m.pts[i].x, m.pts[i].y);
      ctx.stroke();
      ctx.setLineDash([]);

      const endPt = m.pts[m.pts.length - 1];
      ctx.fillStyle = 'rgba(250, 204, 21, 0.9)';
      ctx.beginPath();
      ctx.arc(endPt.x, endPt.y, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(m.pts[0].x, m.pts[0].y - 36);
      ctx.rotate(this.camAngle);
      ctx.font = '700 22px "DM Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FDE047';
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 5;
      ctx.strokeText(`${m.speed} u/s`, 0, 0);
      ctx.fillText(`${m.speed} u/s`, 0, 0);
      ctx.restore();
    }

    // 2. Asteroid durability readouts
    for (const ast of world.asteroids) {
      if (ast.breakable === false || ast.maxHp <= 0) continue;
      if (!this.isVisible(ast.x, ast.y, ast.radius + 60)) continue;
      const ratio = Math.max(0, Math.min(1, ast.hp / ast.maxHp));
      ctx.save();
      ctx.translate(ast.x, ast.y + ast.radius + 26);
      ctx.rotate(this.camAngle);
      const bw = Math.max(54, Math.min(120, ast.radius * 1.1));
      ctx.fillStyle = 'rgba(7, 11, 20, 0.8)';
      ctx.fillRect(-bw * 0.5, 0, bw, 8);
      ctx.fillStyle = ratio > 0.5 ? '#38BDF8' : ratio > 0.25 ? '#FACC15' : '#FB7185';
      ctx.fillRect(-bw * 0.5, 0, bw * ratio, 8);
      ctx.font = '700 18px "DM Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(`${Math.round(ast.hp)}`, 0, 26);
      ctx.restore();
    }

    // 3. Enemy velocity arrows, predicted lead positions, and exact distances
    for (const ep of this.obsEnemyPreds) {
      const spd = Math.hypot(ep.vx, ep.vy);
      if (spd > 25) {
        ctx.strokeStyle = 'rgba(165, 180, 252, 0.85)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(ep.x, ep.y);
        ctx.lineTo(ep.px, ep.py);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = '#C4B5FD';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ep.px, ep.py, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ep.px - 10, ep.py);
        ctx.lineTo(ep.px + 10, ep.py);
        ctx.moveTo(ep.px, ep.py - 10);
        ctx.lineTo(ep.px, ep.py + 10);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(ep.x, ep.y + 54);
      ctx.rotate(this.camAngle);
      ctx.font = '700 22px "DM Mono", monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 5;
      ctx.strokeText(`${ep.dist} m`, 0, 0);
      ctx.fillStyle = '#A5B4FC';
      ctx.fillText(`${ep.dist} m`, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawTelescopeLensHud(ctx: CanvasRenderingContext2D, local: PlayerState) {
    const cx = this.viewW * 0.5;
    const cy = this.viewH * 0.5;
    const lensR = Math.min(this.viewW, this.viewH) * 0.44;
    const emp = Boolean(local.observationEmpowered);

    ctx.save();
    // Subtle dark vignette outside circular telescope aperture
    ctx.beginPath();
    ctx.rect(0, 0, this.viewW, this.viewH);
    ctx.arc(cx, cy, lensR, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(5, 8, 22, 0.48)';
    ctx.fill();

    // Outer gold & blue-violet optical ring
    ctx.strokeStyle = emp ? 'rgba(196, 181, 253, 0.85)' : 'rgba(129, 140, 248, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, lensR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, lensR + 8, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle precision crosshair & degree ticks
    ctx.strokeStyle = 'rgba(165, 180, 252, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - lensR, cy);
    ctx.lineTo(cx - 24, cy);
    ctx.moveTo(cx + 24, cy);
    ctx.lineTo(cx + lensR, cy);
    ctx.moveTo(cx, cy - lensR);
    ctx.lineTo(cx, cy - 24);
    ctx.moveTo(cx, cy + 24);
    ctx.lineTo(cx, cy + lensR);
    ctx.stroke();

    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI * 2) / 24;
      const major = i % 6 === 0;
      const r1 = lensR - (major ? 14 : 7);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * lensR, cy + Math.sin(a) * lensR);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawEnemyMarkers(ctx: CanvasRenderingContext2D, world: WorldState, local: PlayerState) {
    const pad = 42;
    const c = Math.cos(-this.camAngle);
    const s = Math.sin(-this.camAngle);
    for (const p of world.players) {
      if (p.id === local.id || p.respawnTimer > 0 || p.eliminated) continue;
      const wx = p.x - this.camX;
      const wy = p.y - this.camY;
      const rx = wx * c - wy * s;
      const ry = wx * s + wy * c;
      const sx = rx * this.camZoom + this.viewW * 0.5;
      const sy = ry * this.camZoom + this.viewH * 0.5;
      if (sx >= 24 && sx <= this.viewW - 24 && sy >= 24 && sy <= this.viewH - 24) continue;

      const ang = Math.atan2(sy - this.viewH * 0.5, sx - this.viewW * 0.5);
      const mx = Math.max(pad, Math.min(this.viewW - pad, this.viewW * 0.5 + Math.cos(ang) * (this.viewW * 0.44)));
      const my = Math.max(pad + 32, Math.min(this.viewH - pad, this.viewH * 0.5 + Math.sin(ang) * (this.viewH * 0.42)));

      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-8, -7);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-8, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  /** Pulsing red edge vignette + safe-center return arrow when nearing or outside the arena limit. */
  private drawBoundaryWarningOverlay(
    ctx: CanvasRenderingContext2D,
    world: WorldState,
    local: PlayerState
  ) {
    if (local.respawnTimer > 0 || local.eliminated) return;
    const dist = Math.hypot(local.x, local.y);
    const ratio = dist / Math.max(1, world.boundsRadius);
    if (ratio < 0.62) return;

    const urgency = Math.min(1, (ratio - 0.62) / 0.38);
    const pulse = 0.72 + Math.sin(world.timeElapsed * (4 + urgency * 5)) * 0.28;
    const alpha = Math.min(0.45, (0.1 + urgency * 0.32) * pulse);

    ctx.save();
    // Soft edge danger vignette
    const grad = ctx.createRadialGradient(
      this.viewW * 0.5,
      this.viewH * 0.5,
      Math.min(this.viewW, this.viewH) * (0.42 - urgency * 0.08),
      this.viewW * 0.5,
      this.viewH * 0.5,
      Math.hypot(this.viewW, this.viewH) * 0.55
    );
    grad.addColorStop(0, 'rgba(239, 68, 68, 0)');
    grad.addColorStop(1, `rgba(239, 68, 68, ${alpha.toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Directional return arrow pointing back toward arena center (0, 0)
    const dirX = -local.x / Math.max(1, dist);
    const dirY = -local.y / Math.max(1, dist);
    const c = Math.cos(-this.camAngle);
    const s = Math.sin(-this.camAngle);
    const sdx = dirX * c - dirY * s;
    const sdy = dirX * s + dirY * c;
    const ang = Math.atan2(sdy, sdx);

    const arrowR = Math.min(this.viewW, this.viewH) * 0.26;
    const ax = this.viewW * 0.5 + sdx * arrowR;
    const ay = this.viewH * 0.5 + sdy * arrowR;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = ratio >= 1 ? '#FB7185' : '#FDE047';
    ctx.strokeStyle = '#070b14';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const rem = Math.max(0, Math.round(world.boundsRadius - dist));
    ctx.font = '800 12px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#070b14';
    const label = ratio >= 1 ? 'エリア外！中央へ戻れ' : `境界まで ${rem}m`;
    ctx.strokeText(label, ax, ay + 24);
    ctx.fillStyle = ratio >= 1 ? '#FDA4AF' : '#FEF08A';
    ctx.fillText(label, ax, ay + 24);

    ctx.restore();
  }

  /** Compact corner radar showing the exact arena boundary, asteroids, self, and enemies. */
  private drawMinimapRadar(
    ctx: CanvasRenderingContext2D,
    world: WorldState,
    local: PlayerState
  ) {
    const r = Math.min(48, Math.max(38, Math.floor(Math.min(this.viewW, this.viewH) * 0.07)));
    const cx = 18 + r;
    const cy = 74 + r;
    const scale = r / Math.max(1, world.boundsRadius * 1.12);

    ctx.save();
    // Dark radar backing with danger outer ring
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(7, 11, 20, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Actual arena limit ring inside radar
    const arenaR = world.boundsRadius * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, arenaR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
    ctx.fill();
    ctx.strokeStyle = world.zeroGravityOverride
      ? 'rgba(167, 139, 250, 0.9)'
      : 'rgba(248, 113, 113, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Faint asteroid blips
    ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
    for (let i = 0; i < world.asteroids.length; i++) {
      const a = world.asteroids[i];
      if (a.radius < 38) continue;
      const dx = a.x * scale;
      const dy = a.y * scale;
      if (dx * dx + dy * dy > (r + 2) * (r + 2)) continue;
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, Math.max(1.8, a.radius * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    // Player blips
    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i];
      if (p.respawnTimer > 0 || p.eliminated) continue;
      let dx = p.x * scale;
      let dy = p.y * scale;
      const d = Math.hypot(dx, dy);
      if (d > r) {
        dx = (dx / d) * r;
        dy = (dy / d) * r;
      }
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, p.id === local.id ? 3.8 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = p.id === local.id ? '#FFFFFF' : p.color;
      ctx.fill();
      if (p.id === local.id) {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /** Lightweight BEST MOMENT replay renderer using recorded snapshot frames */
  public renderReplayFrame(frame: ReplayFrame, focusPlayerId: string | null) {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, this.viewW, this.viewH);
    this.drawNebula(ctx);
    this.drawStars(ctx, frame.t);

    let cx = frame.camX;
    let cy = frame.camY;
    if (focusPlayerId) {
      const fp = frame.players.find((p) => p.id === focusPlayerId);
      if (fp) {
        cx = fp.x;
        cy = fp.y;
      }
    }

    ctx.save();
    ctx.translate(this.viewW * 0.5, this.viewH * 0.5);
    ctx.scale(frame.camZoom || 0.72, frame.camZoom || 0.72);
    ctx.rotate(-(frame.camAngle || 0));
    ctx.translate(-cx, -cy);

    for (const ast of frame.asteroids) {
      if (ast.verts.length < 3) continue;
      ctx.save();
      ctx.translate(ast.x, ast.y);
      ctx.rotate(ast.angle);
      ctx.beginPath();
      ctx.moveTo(ast.verts[0].x, ast.verts[0].y);
      for (let i = 1; i < ast.verts.length; i++) ctx.lineTo(ast.verts[i].x, ast.verts[i].y);
      ctx.closePath();
      ctx.fillStyle = ast.color;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = ast.rimColor;
      ctx.stroke();
      ctx.restore();
    }

    for (const pr of frame.projectiles) {
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, Math.max(4, pr.r), 0, Math.PI * 2);
      ctx.fill();
    }

    for (const pl of frame.players) {
      if (!pl.alive) continue;
      ctx.save();
      ctx.translate(pl.x, pl.y);
      ctx.rotate(pl.angle);
      ctx.fillStyle = pl.color;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-8, -11, 16, 22, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(0, -17, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(pl.x, pl.y - 36);
      ctx.rotate(frame.camAngle || 0);
      ctx.font = '700 11px "DM Sans", "Noto Sans JP", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = pl.id === focusPlayerId ? '#FDE047' : '#F1F5F9';
      ctx.fillText(pl.name, 0, 0);
      ctx.restore();
    }

    ctx.restore();

    // Subtle replay watermark border
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, this.viewW - 16, this.viewH - 16);
    ctx.restore();
  }

  private drawAsteroidDevices(
    ctx: CanvasRenderingContext2D,
    world: WorldState,
    localPlayer: PlayerState | null,
    time: number
  ) {
    const devices = world.devices;
    if (!devices || devices.length === 0) return;
    const astMap = new Map<string, AsteroidState>();
    for (let i = 0; i < world.asteroids.length; i++) {
      astMap.set(world.asteroids[i].id, world.asteroids[i]);
    }

    // First draw asteroid shield domes & field rings underneath device icons
    const shieldedDrawn = new Set<string>();
    for (let i = 0; i < devices.length; i++) {
      const d = devices[i];
      const ast = astMap.get(d.asteroidId);
      if (!ast || !this.isVisible(ast.x, ast.y, ast.radius + 360)) continue;

      if (d.type === 'shield_generator' && d.active && (d.shield ?? 0) > 0 && !shieldedDrawn.has(ast.id)) {
        shieldedDrawn.add(ast.id);
        const ratio = Math.max(0.2, Math.min(1, (d.shield ?? 0) / (d.maxShield ?? 150)));
        ctx.save();
        ctx.strokeStyle = `rgba(96, 165, 250, ${0.35 + ratio * 0.5})`;
        ctx.fillStyle = `rgba(59, 130, 246, ${0.06 + ratio * 0.08})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ast.x, ast.y, ast.radius + 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (d.type === 'gravity_generator' && d.active && d.gravityMode !== 'off') {
        const wt = getDeviceWorldTransform(ast, d);
        const isAttract = d.gravityMode === 'attract';
        ctx.save();
        ctx.strokeStyle = isAttract ? 'rgba(167, 139, 250, 0.28)' : 'rgba(251, 146, 60, 0.28)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([8, 8]);
        ctx.lineDashOffset = isAttract ? time * 40 : -time * 40;
        ctx.beginPath();
        ctx.arc(wt.x, wt.y, DEVICES_BY_TYPE.gravity_generator.gravityRange ?? 350, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (d.type === 'tractor_beam' && d.active && d.tractorTargetId) {
        const target = astMap.get(d.tractorTargetId);
        if (target) {
          const wt = getDeviceWorldTransform(ast, d);
          ctx.save();
          ctx.strokeStyle = 'rgba(45, 212, 191, 0.8)';
          ctx.lineWidth = 3;
          ctx.setLineDash([10, 6]);
          ctx.lineDashOffset = -time * 90;
          ctx.beginPath();
          ctx.moveTo(wt.x, wt.y);
          ctx.lineTo(target.x, target.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      if (d.type === 'repair_module' && d.active) {
        const rRange = DEVICES_BY_TYPE.repair_module.repairRange ?? 120;
        const wt = getDeviceWorldTransform(ast, d);
        for (let j = 0; j < devices.length; j++) {
          const ally = devices[j];
          if (ally.id === d.id || ally.asteroidId !== ast.id || ally.hp >= ally.maxHp || ally.hp <= 0) continue;
          if (Math.hypot(ally.localX - d.localX, ally.localY - d.localY) > rRange) continue;
          const awt = getDeviceWorldTransform(ast, ally);
          ctx.save();
          ctx.strokeStyle = `rgba(52, 211, 153, ${0.45 + Math.sin(time * 8 + j) * 0.25})`;
          ctx.lineWidth = 2.2;
          ctx.setLineDash([5, 5]);
          ctx.lineDashOffset = -time * 45;
          ctx.beginPath();
          ctx.moveTo(wt.x, wt.y);
          ctx.lineTo(awt.x, awt.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }
    }

    // Draw mounted device bodies
    for (let i = 0; i < devices.length; i++) {
      const d = devices[i];
      const ast = astMap.get(d.asteroidId);
      if (!ast) continue;
      const wt = getDeviceWorldTransform(ast, d);
      if (!this.isVisible(wt.x, wt.y, 80)) continue;
      const spec = DEVICES_BY_TYPE[d.type];

      ctx.save();
      ctx.translate(wt.x, wt.y);
      ctx.rotate(wt.angle);

      // Exhaust flame for active firing thruster
      if (d.type === 'thruster' && d.firing) {
        const flick = 18 + Math.sin(time * 48 + i) * 7;
        ctx.fillStyle = 'rgba(249, 115, 22, 0.85)';
        ctx.beginPath();
        ctx.moveTo(8, -7);
        ctx.lineTo(8 + flick + 10, 0);
        ctx.lineTo(8, 7);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.moveTo(8, -3.5);
        ctx.lineTo(8 + flick * 0.65, 0);
        ctx.lineTo(8, 3.5);
        ctx.closePath();
        ctx.fill();
      }

      // Base metallic mount
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = d.overheated ? '#FB7185' : d.active ? spec.color : '#64748B';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      if (d.type === 'thruster') {
        ctx.roundRect(-8, -9, 18, 18, 4);
      } else if (d.type === 'control_core') {
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
      } else {
        ctx.roundRect(-10, -10, 20, 20, 5);
      }
      ctx.fill();
      ctx.stroke();

      // Inner emblem
      ctx.fillStyle = d.active ? spec.accent : '#475569';
      if (d.type === 'gyroscope') {
        ctx.save();
        ctx.rotate(time * 2.4);
        ctx.strokeStyle = spec.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 1.4);
        ctx.stroke();
        ctx.restore();
      } else if (d.type === 'control_core') {
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.type === 'repair_module') {
        ctx.fillRect(-5, -1.8, 10, 3.6);
        ctx.fillRect(-1.8, -5, 3.6, 10);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Overheated thruster pulse ring
      if (d.overheated) {
        ctx.save();
        ctx.strokeStyle = `rgba(251, 113, 133, ${0.55 + Math.sin(time * 14) * 0.3})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(wt.x, wt.y, 15 + Math.sin(time * 10) * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // HP bar if damaged
      if (d.hp < d.maxHp) {
        const bw = 24;
        const r = Math.max(0, d.hp / d.maxHp);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(wt.x - bw / 2, wt.y - 22, bw, 4);
        ctx.fillStyle = r > 0.45 ? spec.color : '#FB7185';
        ctx.fillRect(wt.x - bw / 2, wt.y - 22, bw * r, 4);
      }

      // Prompt [G] near unpiloted Control Core
      if (
        d.type === 'control_core' &&
        localPlayer &&
        !localPlayer.pilotingAsteroidId &&
        Math.hypot(localPlayer.x - wt.x, localPlayer.y - wt.y) < DEVICE_LIMITS.pilotInteractRadius
      ) {
        ctx.save();
        ctx.font = '700 11px "JetBrains Mono", "Noto Sans JP", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FACC15';
        ctx.fillText('G: 操縦', wt.x, wt.y - 26);
        ctx.restore();
      }
    }
  }

  private drawDeviceCapsules(ctx: CanvasRenderingContext2D, world: WorldState, time: number) {
    const caps = world.deviceCapsules;
    if (!caps || caps.length === 0) return;
    for (let i = 0; i < caps.length; i++) {
      const c = caps[i];
      if (!this.isVisible(c.x, c.y, 40)) continue;
      const spec = DEVICES_BY_TYPE[c.type];
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = spec.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-14, -14, 28, 28, 8);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.font = '700 9px "JetBrains Mono", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = spec.accent;
      ctx.fillText(spec.shortLabel, c.x, c.y + Math.sin(time * 3 + i) * 1.2);
      ctx.restore();
    }
  }

  private drawDevicePlacementPreview(
    ctx: CanvasRenderingContext2D,
    world: WorldState,
    p: PlayerState,
    aimWorld: { x: number; y: number },
    overrideDeviceType?: DeviceType,
    placeAngleOffset = 0,
    ignoreDistanceCap = false
  ) {
    let devType: DeviceType | undefined = overrideDeviceType;
    if (!devType) {
      const inv = p.deviceInventory;
      if (!inv || inv.length === 0) return;
      const slot = Math.max(0, Math.min(inv.length - 1, p.selectedDeviceSlot ?? 0));
      devType = inv[slot];
    }
    let targetAst: AsteroidState | null = null;
    let bestAD = Infinity;
    for (const a of world.asteroids) {
      if (a.attachable === false || a.kind === 'meteor' || a.radius < DEVICE_LIMITS.minAttachFragmentRadius) continue;
      const d = Math.hypot(aimWorld.x - a.x, aimWorld.y - a.y) - a.radius;
      const playerOk =
        ignoreDistanceCap ||
        Math.hypot(p.x - a.x, p.y - a.y) - a.radius < DEVICE_LIMITS.placeMaxDistFromPlayer;
      if (d < 110 && d < bestAD && playerOk) {
        bestAD = d;
        targetAst = a;
      }
    }
    if (!targetAst) return;
    const snap = snapWorldToAsteroidSurface(targetAst, aimWorld.x, aimWorld.y);
    const check = canPlaceDevice(world, targetAst, devType, snap.localX, snap.localY);
    const previewAngle = snap.worldAngle + placeAngleOffset;
    ctx.save();
    ctx.translate(snap.worldX, snap.worldY);
    ctx.rotate(previewAngle);
    ctx.fillStyle = check.ok ? 'rgba(52, 211, 153, 0.35)' : 'rgba(251, 113, 133, 0.35)';
    ctx.strokeStyle = check.ok ? '#34D399' : '#FB7185';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.roundRect(-10, -10, 20, 20, 5);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    // Direction cue: thruster pushes opposite exhaust (+X exhaust, -X push); others face +X
    if (devType === 'thruster' || devType === 'tractor_beam') {
      const dir = devType === 'thruster' ? -1 : 1;
      ctx.strokeStyle = check.ok ? (devType === 'thruster' ? '#FDE047' : '#2DD4BF') : '#FB7185';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(dir * 10, 0);
      ctx.lineTo(dir * 30, 0);
      ctx.lineTo(dir * 23, -5);
      ctx.moveTo(dir * 30, 0);
      ctx.lineTo(dir * 23, 5);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPilotTrajectory(ctx: CanvasRenderingContext2D, world: WorldState, p: PlayerState) {
    if (!p.pilotingAsteroidId) return;
    const ast = world.asteroids.find((a) => a.id === p.pilotingAsteroidId);
    if (!ast) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(ast.x, ast.y);
    ctx.lineTo(ast.x + ast.vx * 0.9, ast.y + ast.vy * 0.9);
    ctx.stroke();
    ctx.setLineDash([]);

    // Forward nose indicator matching asteroid angle
    const nx = ast.x + Math.cos(ast.angle) * (ast.radius + 32);
    const ny = ast.y + Math.sin(ast.angle) * (ast.radius + 32);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ast.x + Math.cos(ast.angle) * (ast.radius + 8), ast.y + Math.sin(ast.angle) * (ast.radius + 8));
    ctx.lineTo(nx, ny);
    ctx.stroke();
    ctx.restore();
  }
}
