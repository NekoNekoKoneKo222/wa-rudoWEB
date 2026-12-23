import Phaser from 'phaser';
import {
  DRAWING_TYPE_INFO,
  DrawingType,
  GameSnapshot,
  Vec2,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../../shared/types';
import {
  createChalkboardBackground,
  drawChalkPolyline,
  drawHazardChalk,
  drawPlatformChalk,
  drawProjectileChalk,
  drawSlashVisual,
  drawStickPlayer,
  ParticlePool,
} from './chalkRenderer';
import { chalkAudio } from './audio';
import { computeChalkCost, polylineLength } from '../../shared/geometry';

export interface SceneCallbacks {
  onDrawCommit: (type: DrawingType, points: Vec2[]) => void;
  onWorldPointerMove: (x: number, y: number) => void;
  onWorldAttackHold: (holding: boolean) => void;
  onDrawError?: (msg: string) => void;
  onCycleDrawType?: (dir: 1 | -1) => void;
}

/**
 * Phaser 3 scene with integrated Matter.js world backing chalkboard bounds
 * and ultra-crisp 60FPS procedural chalk rendering.
 */
export class BlackboardScene extends Phaser.Scene {
  private overlayCanvas!: HTMLCanvasElement;
  private overlayCtx!: CanvasRenderingContext2D;
  private bgCanvas: HTMLCanvasElement | null = null;
  private bgMapId: string = '';
  private particles = new ParticlePool();
  private lastEventIds = new Set<string>();
  private snapshotProvider: (() => GameSnapshot | null) | null = null;
  private selfIdProvider: (() => string) | null = null;
  private drawModeProvider: (() => { active: boolean; type: DrawingType }) | null = null;
  private callbacks: SceneCallbacks | null = null;
  private activeStroke: Vec2[] = [];
  private isDrawingStroke = false;
  private rightClickDrawing = false;
  private pointerPos: Vec2 = { x: WORLD_WIDTH * 0.5, y: WORLD_HEIGHT * 0.5 };
  private pointerInside = false;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private renderTexture: Phaser.GameObjects.Image | null = null;
  private canvasKey = 'chalk_frame';
  private matterPlatforms: MatterJS.BodyType[] = [];

  constructor() {
    super({ key: 'BlackboardScene' });
  }

  public configure(opts: {
    getSnapshot: () => GameSnapshot | null;
    getSelfId: () => string;
    getDrawMode: () => { active: boolean; type: DrawingType; allowRightClickDraw?: boolean };
    callbacks: SceneCallbacks;
  }): void {
    this.snapshotProvider = opts.getSnapshot;
    this.selfIdProvider = opts.getSelfId;
    this.drawModeProvider = opts.getDrawMode;
    this.callbacks = opts.callbacks;
  }

  public create(): void {
    // Initialize Matter.js bounds for chalkboard integration
    this.matter.world.setBounds(36, 36, WORLD_WIDTH - 72, WORLD_HEIGHT - 80, 32, true, true, true, false);
    this.input.mouse?.disableContextMenu();

    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.width = WORLD_WIDTH;
    this.overlayCanvas.height = WORLD_HEIGHT;
    this.overlayCtx = this.overlayCanvas.getContext('2d')!;

    if (this.textures.exists(this.canvasKey)) {
      this.textures.remove(this.canvasKey);
    }
    this.textures.addCanvas(this.canvasKey, this.overlayCanvas);
    this.renderTexture = this.add.image(WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.5, this.canvasKey);

    // Pointer listeners inside Phaser coordinate space (works identically for Mouse & iPad Touch!)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      chalkAudio.unlock();
      const wx = pointer.worldX;
      const wy = pointer.worldY;
      this.pointerPos = { x: wx, y: wy };
      this.pointerInside = true;
      this.callbacks?.onWorldPointerMove(wx, wy);

      const dm = this.drawModeProvider?.();
      const rightBtn = pointer.rightButtonDown();
      if (dm?.active || (rightBtn && (dm as { allowRightClickDraw?: boolean } | undefined)?.allowRightClickDraw)) {
        this.isDrawingStroke = true;
        this.rightClickDrawing = rightBtn && !dm?.active;
        this.activeStroke = [{ x: wx, y: wy }];
        this.callbacks?.onWorldAttackHold(false);
      } else {
        this.callbacks?.onWorldAttackHold(true);
      }
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      const wx = pointer.worldX;
      const wy = pointer.worldY;
      this.pointerPos = { x: wx, y: wy };
      this.pointerInside = true;
      this.callbacks?.onWorldPointerMove(wx, wy);

      if (this.isDrawingStroke) {
        const last = this.activeStroke[this.activeStroke.length - 1];
        if (!last || Math.hypot(wx - last.x, wy - last.y) >= 12) {
          this.activeStroke.push({ x: wx, y: wy });
          if (this.activeStroke.length > 46) {
            this.finishStroke();
          }
        }
      }
    });

    this.input.on('pointerup', () => {
      if (this.isDrawingStroke) {
        this.finishStroke();
      }
      this.callbacks?.onWorldAttackHold(false);
    });

    this.input.on('pointerupoutside', () => {
      this.pointerInside = false;
      if (this.isDrawingStroke) {
        this.finishStroke();
      }
      this.callbacks?.onWorldAttackHold(false);
    });

    this.input.on('wheel', (_pointer: Phaser.Input.Pointer, _gos: unknown, _dx: number, dy: number) => {
      if (Math.abs(dy) > 4) {
        this.callbacks?.onCycleDrawType?.(dy > 0 ? 1 : -1);
      }
    });
  }

  private finishStroke(): void {
    this.isDrawingStroke = false;
    this.rightClickDrawing = false;
    const dm = this.drawModeProvider?.();
    const pts = this.activeStroke.slice();
    this.activeStroke = [];
    if (dm && pts.length >= 2) {
      this.callbacks?.onDrawCommit(dm.type, pts);
    }
  }

  public cancelActiveStroke(): void {
    this.isDrawingStroke = false;
    this.rightClickDrawing = false;
    this.activeStroke = [];
  }

  public triggerShake(intensity: number, duration = 0.16): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private syncMatterPlatforms(snap: GameSnapshot): void {
    if (this.matterPlatforms.length > 0 && this.bgMapId === snap.mapId) return;
    for (const body of this.matterPlatforms) {
      this.matter.world.remove(body);
    }
    this.matterPlatforms = [];
    for (const p of snap.platforms) {
      if (p.shape === 'circle' && p.radius) {
        const b = this.matter.add.circle(p.x, p.y, p.radius, { isStatic: true, isSensor: true });
        this.matterPlatforms.push(b);
      } else {
        const b = this.matter.add.rectangle(p.x, p.y, p.w, p.h, { isStatic: true, isSensor: true });
        this.matterPlatforms.push(b);
      }
    }
  }

  public update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    const snap = this.snapshotProvider?.();
    const ctx = this.overlayCtx;
    if (!ctx) return;

    const mapId = snap?.mapId ?? 'classic';
    if (!this.bgCanvas || this.bgMapId !== mapId) {
      this.bgCanvas = createChalkboardBackground(mapId);
      if (snap) this.syncMatterPlatforms(snap);
      this.bgMapId = mapId;
    }

    // Consume new visual/audio events
    if (snap?.events) {
      for (const ev of snap.events) {
        if (this.lastEventIds.has(ev.id)) continue;
        this.lastEventIds.add(ev.id);
        if (this.lastEventIds.size > 160) {
          const first = this.lastEventIds.values().next().value;
          if (first) this.lastEventIds.delete(first);
        }
        switch (ev.kind) {
          case 'hit':
            this.particles.spawnBurst(ev.x, ev.y, ev.color, 7, 190, 3.5);
            this.triggerShake(3.2, 0.08);
            chalkAudio.hit();
            break;
          case 'ko':
            this.particles.spawnBurst(ev.x, ev.y, ev.color, 26, 360, 5.5);
            this.particles.spawnText(ev.x, ev.y - 24, 'KO!', '#F7D560', 1.5);
            this.triggerShake(9, 0.24);
            chalkAudio.ko();
            break;
          case 'draw':
            this.particles.spawnBurst(ev.x, ev.y, ev.color, 6, 110, 3);
            chalkAudio.drawChalk();
            break;
          case 'erase':
            this.particles.spawnBurst(ev.x, ev.y, '#F2F0E6', 14, 180, 5);
            chalkAudio.erase();
            break;
          case 'spring':
            this.particles.spawnBurst(ev.x, ev.y, '#F7D560', 10, 210, 3.5);
            chalkAudio.spring();
            break;
          case 'explosion':
            this.particles.spawnBurst(ev.x, ev.y, ev.color, 22, 340, 6);
            this.triggerShake(8, 0.2);
            chalkAudio.explosion();
            break;
          case 'heal':
            this.particles.spawnBurst(ev.x, ev.y, '#7AD190', 12, 140, 3.5);
            if (ev.text) this.particles.spawnText(ev.x, ev.y, ev.text, '#7AD190', 1.2);
            chalkAudio.heal();
            break;
          case 'repair':
            this.particles.spawnText(ev.x, ev.y - 20, 'REPAIR!', '#F2F0E6', 1.15);
            chalkAudio.heal();
            break;
          case 'burn':
            if (ev.text) this.particles.spawnText(ev.x, ev.y, ev.text, '#EF6F6C', 1.1);
            break;
          case 'freeze':
            this.particles.spawnBurst(ev.x, ev.y, '#6BC5E8', 10, 140, 4);
            break;
          case 'spark':
            this.particles.spawnBurst(ev.x, ev.y, '#F7D560', 12, 260, 3.5);
            chalkAudio.spark();
            break;
          case 'damage_num':
            if (ev.amount && ev.amount > 0) {
              this.particles.spawnText(ev.x, ev.y, `-${ev.amount}`, ev.color, ev.amount >= 22 ? 1.25 : 0.95);
            }
            break;
          case 'event':
            chalkAudio.eventChime();
            break;
        }
      }
    }

    this.particles.update(dt);

    // Camera shake offset
    let sx = 0;
    let sy = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer / 0.22;
      sx = (Math.random() - 0.5) * this.shakeIntensity * 2 * Math.min(1, decay);
      sy = (Math.random() - 0.5) * this.shakeIntensity * 2 * Math.min(1, decay);
    }

    ctx.save();
    ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.translate(sx, sy);

    // 1. Static chalkboard surface
    if (this.bgCanvas) {
      ctx.drawImage(this.bgCanvas, 0, 0);
    }

    if (snap) {
      const t = snap.elapsedTime;
      const selfId = this.selfIdProvider?.() ?? '';
      const showTeamRing = snap.mode === 'team' || snap.mode === 'domination';

      // 2. Gravity flip tint indicator
      if (snap.gravitySign === -1) {
        ctx.fillStyle = 'rgba(193, 140, 232, 0.08)';
        ctx.fillRect(36, 36, WORLD_WIDTH - 72, WORLD_HEIGHT - 80);
      }

      // 3. Domination Zones
      for (const z of snap.zones) {
        ctx.save();
        ctx.translate(z.x, z.y);
        const zoneCol = z.ownerTeam === 0 ? '#F2F0E6' : z.ownerTeam === 1 ? '#F7D560' : 'rgba(242,240,230,0.45)';
        ctx.strokeStyle = zoneCol;
        ctx.lineWidth = 4;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle =
          z.ownerTeam === 0
            ? 'rgba(242,240,230,0.14)'
            : z.ownerTeam === 1
            ? 'rgba(247,213,96,0.16)'
            : 'rgba(242,240,230,0.05)';
        ctx.fill();
        ctx.fillStyle = zoneCol;
        ctx.font = 'bold 28px "Patrick Hand", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(z.label, 0, 0);
        ctx.restore();
      }

      // 4. Safe Zone (Last Drawing)
      if (snap.safeZone) {
        ctx.save();
        ctx.strokeStyle = '#EF6F6C';
        ctx.lineWidth = 4;
        ctx.setLineDash([16, 10]);
        ctx.beginPath();
        ctx.arc(snap.safeZone.x, snap.safeZone.y, snap.safeZone.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 5. Map Platforms
      for (const plat of snap.platforms) {
        drawPlatformChalk(ctx, plat, t);
      }

      // 6. Player-drawn chalk terrain
      for (const drw of snap.drawings) {
        drawChalkPolyline(ctx, drw, t);
      }

      // 7. Hazards
      for (const hz of snap.hazards) {
        drawHazardChalk(ctx, hz, t);
      }

      // 8. Players
      for (const p of snap.players) {
        drawStickPlayer(ctx, p, p.id === selfId, showTeamRing, t);
      }

      // 9. Slashes
      for (const sl of snap.slashes) {
        drawSlashVisual(ctx, sl);
      }

      // 10. Projectiles
      for (const pr of snap.projectiles) {
        drawProjectileChalk(ctx, pr);
      }

      // 11. Active Drawing Stroke Preview
      if (this.isDrawingStroke && this.activeStroke.length >= 2) {
        const dm = this.drawModeProvider?.();
        const type = dm?.type ?? 'line';
        const info = DRAWING_TYPE_INFO[type];
        const len = polylineLength(this.activeStroke);
        const cost = computeChalkCost(len, type);
        ctx.save();
        ctx.strokeStyle = info.color;
        ctx.lineWidth = type === 'wall' ? 12 : 8;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash([10, 6]);
        ctx.globalAlpha = 0.82;
        ctx.beginPath();
        ctx.moveTo(this.activeStroke[0].x, this.activeStroke[0].y);
        for (let i = 1; i < this.activeStroke.length; i++) {
          ctx.lineTo(this.activeStroke[i].x, this.activeStroke[i].y);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        const tip = this.activeStroke[this.activeStroke.length - 1];
        ctx.font = 'bold 16px "JetBrains Mono", monospace';
        ctx.fillStyle = '#F7D560';
        ctx.fillText(`-${Math.round(cost)}`, tip.x + 14, tip.y - 10);
        ctx.restore();
      }

      // 12. Dust storm random event haze
      if (snap.activeEvent?.id === 'dust_storm') {
        ctx.fillStyle = 'rgba(225, 222, 206, 0.28)';
        ctx.fillRect(36, 36, WORLD_WIDTH - 72, WORLD_HEIGHT - 80);
      }
    }

    // 13. Pooled chalk dust particles (with off-screen culling)
    for (const pt of this.particles.particles) {
      if (!pt.active) continue;
      if (pt.x < -20 || pt.x > WORLD_WIDTH + 20 || pt.y < -20 || pt.y > WORLD_HEIGHT + 20) continue;
      ctx.globalAlpha = pt.alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 14. Instant Drawing/Battle Mode Signifier Frame & Cursor Reticle
    const dmState = this.drawModeProvider?.();
    if (snap && snap.phase === 'playing' && dmState) {
      const drawingNow = dmState.active || this.rightClickDrawing;
      if (drawingNow) {
        ctx.save();
        ctx.strokeStyle = DRAWING_TYPE_INFO[dmState.type].color;
        ctx.lineWidth = 5;
        ctx.setLineDash([18, 12]);
        ctx.globalAlpha = 0.65;
        ctx.strokeRect(42, 42, WORLD_WIDTH - 84, WORLD_HEIGHT - 92);
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (this.pointerInside && (dmState.active || this.rightClickDrawing || (dmState as { allowRightClickDraw?: boolean }).allowRightClickDraw)) {
        const px = this.pointerPos.x;
        const py = this.pointerPos.y;
        const info = DRAWING_TYPE_INFO[dmState.type];
        ctx.save();
        ctx.translate(px, py);
        if (drawingNow) {
          ctx.strokeStyle = info.color;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = info.color;
          ctx.beginPath();
          ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = 'bold 12px "Klee One", sans-serif';
          ctx.fillText(info.short, 18, -10);
        } else {
          ctx.strokeStyle = 'rgba(242, 240, 230, 0.72)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-10, 0);
          ctx.lineTo(-4, 0);
          ctx.moveTo(4, 0);
          ctx.lineTo(10, 0);
          ctx.moveTo(0, -10);
          ctx.lineTo(0, -4);
          ctx.moveTo(0, 4);
          ctx.lineTo(0, 10);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 15. Floating damage & status numbers
    for (const ft of this.particles.texts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = `bold ${Math.round(22 * ft.scale)}px "Patrick Hand", "Klee One", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0D2219';
      ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();

    const tex = this.textures.get(this.canvasKey) as Phaser.Textures.CanvasTexture;
    if (tex && tex.refresh) {
      tex.refresh();
    }
    if (this.renderTexture) {
      this.renderTexture.setOrigin(0.5, 0.5);
    }
  }
}
