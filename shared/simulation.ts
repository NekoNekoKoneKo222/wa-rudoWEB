import {
  ActiveEventState,
  AttackSlashVisual,
  CHALK_REGEN_PER_SEC,
  CpuDifficulty,
  DRAWING_LIFETIME_SEC,
  DRAWING_TYPE_INFO,
  DrawRequestPayload,
  DrawingEntity,
  ElementId,
  ERASER_COOLDOWN_SEC,
  GameMode,
  GameSnapshot,
  HatStyle,
  HazardEntity,
  HitEffectEvent,
  INVINCIBLE_AFTER_RESPAWN_SEC,
  KillLogEntry,
  MAX_DRAWINGS_PER_PLAYER,
  MapId,
  MapPlatform,
  MatchResultSummary,
  PLAYER_HEIGHT,
  PLAYER_MAX_CHALK,
  PLAYER_MAX_HP,
  PLAYER_WIDTH,
  PlayerInputState,
  PlayerState,
  ProjectileEntity,
  RESPAWN_TIME_SEC,
  RandomEventId,
  WeaponId,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './types';
import { WEAPONS } from './weapons';
import { ELEMENTS } from './elements';
import { createMapPlatforms, createMapZones, MAPS } from './maps';
import {
  clamp,
  closestPointOnSegment,
  dist,
  generateId,
  pointToSegmentDistSq,
  validateDrawing,
} from './geometry';

export interface SimPlayerConfig {
  id: string;
  name: string;
  chalkColor: string;
  hat: HatStyle;
  isCpu: boolean;
  cpuDifficulty?: CpuDifficulty;
  team: number;
  weapon: WeaponId;
  elements: [ElementId, ElementId];
}

const GRAVITY = 1520;
const MOVE_MAX_SPEED = 365;
const GROUND_ACCEL = 3200;
const AIR_ACCEL = 2200;
const GROUND_FRICTION = 2600;
const AIR_DRAG = 420;
const JUMP_SPEED = 665;
const DASH_SPEED = 810;
const DASH_DURATION = 0.16;
const DASH_COOLDOWN = 1.05;
const FFA_DURATION_SEC = 300;
const TEAM_KO_TARGET = 30;
const DOMINATION_TARGET = 300;

export class BlackboardSimulation {
  public mode: GameMode;
  public mapId: MapId;
  public casualEvents: boolean;
  public phase: GameSnapshot['phase'] = 'playing';
  public tick = 0;
  public countdownTimer = 0;
  public timeRemaining = FFA_DURATION_SEC;
  public elapsedTime = 0;
  public gravitySign: 1 | -1 = 1;
  public teamScores: [number, number] = [0, 0];
  public activeEvent: ActiveEventState | null = null;
  public nextEventTimer = 28;
  public brokenBoardTimer = 14;
  public safeZone: GameSnapshot['safeZone'] = null;
  public platforms: MapPlatform[] = [];
  public players: PlayerState[] = [];
  public drawings: DrawingEntity[] = [];
  public projectiles: ProjectileEntity[] = [];
  public hazards: HazardEntity[] = [];
  public slashes: AttackSlashVisual[] = [];
  public zones = createMapZones('classic');
  public killLog: KillLogEntry[] = [];
  public pendingEvents: HitEffectEvent[] = [];
  public winnerIds: string[] = [];
  public winnerTeam: number | null = null;
  public winnerLabel = '';
  private playerInputs = new Map<string, PlayerInputState>();
  private spikeCooldowns = new Map<string, number>();

  constructor(options: {
    mode: GameMode;
    mapId: MapId;
    casualEvents?: boolean;
    players: SimPlayerConfig[];
    skipCountdown?: boolean;
  }) {
    this.mode = options.mode;
    this.mapId = options.mapId;
    this.casualEvents = options.casualEvents ?? false;
    this.reset(options.players, options.skipCountdown ?? false);
  }

  public reset(configs: SimPlayerConfig[], skipCountdown = false): void {
    this.tick = 0;
    this.elapsedTime = 0;
    this.timeRemaining = this.mode === 'ffa' ? FFA_DURATION_SEC : this.mode === 'last_drawing' ? 180 : 360;
    this.gravitySign = 1;
    this.teamScores = [0, 0];
    this.activeEvent = null;
    this.nextEventTimer = 26;
    this.brokenBoardTimer = 12;
    this.platforms = createMapPlatforms(this.mapId);
    this.zones = this.mode === 'domination' ? createMapZones(this.mapId) : [];
    this.drawings = [];
    this.projectiles = [];
    this.hazards = [];
    this.slashes = [];
    this.killLog = [];
    this.pendingEvents = [];
    this.winnerIds = [];
    this.winnerTeam = null;
    this.winnerLabel = '';
    this.spikeCooldowns.clear();
    this.playerInputs.clear();

    this.safeZone =
      this.mode === 'last_drawing'
        ? { x: WORLD_WIDTH * 0.5, y: WORLD_HEIGHT * 0.52, radius: 980, targetRadius: 190 }
        : null;

    const mapDef = MAPS[this.mapId];
    this.players = configs.map((cfg, idx) => {
      const sp = mapDef.spawns[idx % mapDef.spawns.length];
      const wDef = WEAPONS[cfg.weapon];
      return {
        id: cfg.id,
        name: cfg.name,
        chalkColor: cfg.chalkColor,
        hat: cfg.hat,
        isCpu: cfg.isCpu,
        cpuDifficulty: cfg.cpuDifficulty ?? 'normal',
        connected: true,
        ready: true,
        team: cfg.team,
        weapon: cfg.weapon,
        elements: cfg.elements,
        x: sp.x,
        y: sp.y,
        vx: 0,
        vy: 0,
        facing: idx % 2 === 0 ? 1 : -1,
        aimAngle: idx % 2 === 0 ? 0 : Math.PI,
        grounded: false,
        coyoteTimer: 0,
        jumpBufferTimer: 0,
        hp: PLAYER_MAX_HP,
        maxHp: PLAYER_MAX_HP,
        chalk: PLAYER_MAX_CHALK,
        maxChalk: PLAYER_MAX_CHALK,
        alive: true,
        eliminated: false,
        respawnTimer: 0,
        invincibleTimer: 1.2,
        hurtTimer: 0,
        attackTimer: 0,
        attackCooldown: 0,
        comboStep: 0,
        comboResetTimer: 0,
        skillCooldown: 0,
        skillMaxCooldown: wDef.skillCooldown,
        elementCooldowns: [0, 0],
        eraserCooldown: 0,
        eraserAnimTimer: 0,
        dashTimer: 0,
        dashCooldown: 0,
        dashDir: 1,
        walkCycle: Math.random() * Math.PI * 2,
        squashX: 1,
        squashY: 1,
        status: {
          burnTimer: 0,
          burnTick: 0,
          burnOwnerId: null,
          freezeTimer: 0,
          inkTimer: 0,
          gravityTimer: 0,
          nextAttackBurn: false,
          statusImmunityTimer: 0,
        },
        stats: {
          kos: 0,
          deaths: 0,
          damageDealt: 0,
          drawingsCreated: 0,
          drawingsDestroyed: 0,
        },
      };
    });

    if (skipCountdown) {
      this.phase = 'playing';
      this.countdownTimer = 0;
    } else {
      this.phase = 'countdown';
      this.countdownTimer = 2.6;
    }
  }

  public setInput(playerId: string, input: PlayerInputState): void {
    const prev = this.playerInputs.get(playerId);
    if (!prev) {
      this.playerInputs.set(playerId, { ...input });
      return;
    }
    // Preserve one-shot edge presses until the next simulation tick consumes them
    this.playerInputs.set(playerId, {
      ...input,
      jumpPressed: prev.jumpPressed || input.jumpPressed,
      dashPressed: prev.dashPressed || input.dashPressed,
      attackPressed: prev.attackPressed || input.attackPressed,
      skillPressed: prev.skillPressed || input.skillPressed,
      eraserPressed: prev.eraserPressed || input.eraserPressed,
      element1Pressed: prev.element1Pressed || input.element1Pressed,
      element2Pressed: prev.element2Pressed || input.element2Pressed,
    });
  }

  public requestDraw(playerId: string, payload: DrawRequestPayload): { ok: boolean; reason?: string; drawing?: DrawingEntity } {
    if (this.phase !== 'playing') return { ok: false, reason: '試合中ではありません' };
    const player = this.players.find((p) => p.id === playerId);
    if (!player || !player.alive || player.eliminated) return { ok: false, reason: '描画できません' };

    const validation = validateDrawing(playerId, player.chalk, payload.type, payload.points, this.mapId, this.players);
    if (!validation.valid) {
      return { ok: false, reason: validation.reason };
    }

    // Enforce max drawings per player by dropping oldest
    const owned = this.drawings.filter((d) => d.ownerId === playerId);
    if (owned.length >= MAX_DRAWINGS_PER_PLAYER) {
      owned.sort((a, b) => a.createdAt - b.createdAt);
      const oldest = owned[0];
      this.drawings = this.drawings.filter((d) => d.id !== oldest.id);
    }

    const typeInfo = DRAWING_TYPE_INFO[payload.type];
    const drawing: DrawingEntity = {
      id: generateId('drw'),
      ownerId: playerId,
      team: player.team,
      type: payload.type,
      color: payload.type === 'line' ? player.chalkColor : typeInfo.color,
      points: validation.points,
      hp: typeInfo.hp,
      maxHp: typeInfo.hp,
      createdAt: this.elapsedTime,
      expiresAt: this.elapsedTime + DRAWING_LIFETIME_SEC,
      length: validation.length,
    };

    player.chalk = Math.max(0, player.chalk - validation.cost);
    player.stats.drawingsCreated += 1;
    this.drawings.push(drawing);
    const mid = validation.points[Math.floor(validation.points.length / 2)];
    this.emitEvent({
      id: generateId('ev'),
      kind: 'draw',
      x: mid.x,
      y: mid.y,
      color: drawing.color,
    });

    return { ok: true, drawing };
  }

  public removePlayer(playerId: string): void {
    const p = this.players.find((pl) => pl.id === playerId);
    if (p) {
      p.connected = false;
      p.alive = false;
      p.eliminated = true;
    }
    this.drawings = this.drawings.filter((d) => d.ownerId !== playerId);
    this.playerInputs.delete(playerId);
  }

  public step(dt: number): void {
    this.tick += 1;

    if (this.phase === 'countdown') {
      this.countdownTimer = Math.max(0, this.countdownTimer - dt);
      if (this.countdownTimer <= 0) {
        this.phase = 'playing';
      }
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    this.elapsedTime += dt;
    if (this.mode === 'ffa' || this.mode === 'last_drawing') {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    } else {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    }

    this.updatePlatforms(dt);
    this.updateDrawings();
    this.updateRandomEvents(dt);
    this.updateSafeZone(dt);
    this.updatePlayers(dt);
    this.updateProjectiles(dt);
    this.updateHazards(dt);
    this.updateSlashes(dt);
    this.updateDominationZones(dt);
    this.checkWinConditions();
  }

  public consumeEvents(): HitEffectEvent[] {
    const copy = this.pendingEvents;
    this.pendingEvents = [];
    return copy;
  }

  public getSnapshot(includeEvents = true): GameSnapshot {
    const events = includeEvents ? this.consumeEvents() : [];
    return {
      tick: this.tick,
      mode: this.mode,
      mapId: this.mapId,
      phase: this.phase,
      countdownTimer: this.countdownTimer,
      timeRemaining: this.timeRemaining,
      elapsedTime: this.elapsedTime,
      casualEvents: this.casualEvents,
      gravitySign: this.gravitySign,
      teamScores: [...this.teamScores] as [number, number],
      activeEvent: this.activeEvent ? { ...this.activeEvent } : null,
      safeZone: this.safeZone ? { ...this.safeZone } : null,
      platforms: this.platforms.map((p) => ({ ...p })),
      players: this.players.map((p) => ({
        ...p,
        elementCooldowns: [...p.elementCooldowns] as [number, number],
        status: { ...p.status },
        stats: { ...p.stats },
      })),
      drawings: this.drawings.map((d) => ({ ...d, points: d.points.map((pt) => ({ ...pt })) })),
      projectiles: this.projectiles.map((pr) => ({ ...pr })),
      hazards: this.hazards.map((hz) => ({ ...hz })),
      slashes: this.slashes.map((sl) => ({ ...sl })),
      zones: this.zones.map((z) => ({ ...z })),
      killLog: this.killLog.slice(-5),
      events,
      winnerIds: [...this.winnerIds],
      winnerTeam: this.winnerTeam,
      winnerLabel: this.winnerLabel,
    };
  }

  public getResultSummary(): MatchResultSummary {
    return {
      mode: this.mode,
      mapId: this.mapId,
      winnerLabel: this.winnerLabel,
      winnerIds: [...this.winnerIds],
      winnerTeam: this.winnerTeam,
      players: this.players
        .map((p) => ({
          id: p.id,
          name: p.name,
          chalkColor: p.chalkColor,
          weapon: p.weapon,
          team: p.team,
          isCpu: p.isCpu,
          kos: p.stats.kos,
          deaths: p.stats.deaths,
          damageDealt: Math.round(p.stats.damageDealt),
          drawingsCreated: p.stats.drawingsCreated,
          drawingsDestroyed: p.stats.drawingsDestroyed,
        }))
        .sort((a, b) => b.kos - a.kos || b.damageDealt - a.damageDealt),
    };
  }

  private emitEvent(ev: HitEffectEvent): void {
    if (this.pendingEvents.length < 48) {
      this.pendingEvents.push(ev);
    }
  }

  private isFriendly(aTeam: number, bTeam: number, aId: string, bId: string): boolean {
    if (aId === bId) return true;
    return (this.mode === 'team' || this.mode === 'domination') && aTeam === bTeam;
  }

  private updatePlatforms(dt: number): void {
    for (const p of this.platforms) {
      if (p.broken) continue;
      if (p.moveAxis && p.moveAmp && p.moveSpeed && p.baseX !== undefined && p.baseY !== undefined) {
        const offset = Math.sin(this.elapsedTime * p.moveSpeed + (p.movePhase ?? 0)) * p.moveAmp;
        if (p.moveAxis === 'x') p.x = p.baseX + offset;
        else p.y = p.baseY + offset;
      }
      if (p.breakWarning && p.breakWarning > 0) {
        p.breakWarning -= dt;
        if (p.breakWarning <= 0) {
          p.broken = true;
          this.emitEvent({
            id: generateId('ev'),
            kind: 'explosion',
            x: p.x,
            y: p.y,
            color: '#F2F0E6',
          });
        }
      }
    }

    if (this.mapId === 'broken') {
      this.brokenBoardTimer -= dt;
      if (this.brokenBoardTimer <= 0) {
        this.brokenBoardTimer = 11;
        const candidates = this.platforms.filter((p) => p.breakable && !p.broken && !p.breakWarning);
        if (candidates.length > 0) {
          const pick = candidates[Math.floor(Math.random() * candidates.length)];
          pick.breakWarning = 3.2;
        }
      }
    }
  }

  private updateDrawings(): void {
    this.drawings = this.drawings.filter((d) => d.hp > 0 && d.expiresAt > this.elapsedTime);
  }

  private updateSafeZone(dt: number): void {
    if (!this.safeZone) return;
    const shrinkRate = 11;
    this.safeZone.radius = Math.max(this.safeZone.targetRadius, this.safeZone.radius - shrinkRate * dt);
    for (const p of this.players) {
      if (!p.alive || p.eliminated) continue;
      if (dist(p, this.safeZone) > this.safeZone.radius) {
        this.applyDamage(p, 8 * dt, null, '安全地帯外', false);
      }
    }
  }

  private updateRandomEvents(dt: number): void {
    if (!this.casualEvents) return;

    if (this.activeEvent) {
      this.activeEvent.timer -= dt;
      if (this.activeEvent.timer <= 0) {
        if (this.activeEvent.id === 'board_flip') {
          this.gravitySign = 1;
        }
        this.activeEvent = null;
      }
      return;
    }

    this.nextEventTimer -= dt;
    if (this.nextEventTimer <= 0) {
      this.nextEventTimer = 28 + Math.random() * 14;
      const pool: RandomEventId[] = [
        'teacher_patrol',
        'chalk_shortage',
        'doodle_rampage',
        'dust_storm',
        'math_time',
        'board_flip',
      ];
      const pick = pool[Math.floor(Math.random() * pool.length)];
      this.triggerRandomEvent(pick);
    }
  }

  private triggerRandomEvent(id: RandomEventId): void {
    const defs: Record<RandomEventId, { label: string; desc: string; dur: number }> = {
      teacher_patrol: { label: '先生の巡回！', desc: '巨大黒板消しが描画物を消去しながら移動中', dur: 11 },
      chalk_shortage: { label: 'チョーク不足', desc: 'チョーク回復速度が半分に低下', dur: 12 },
      doodle_rampage: { label: '落書き暴走', desc: '暴走する落書きNPCが出現！', dur: 12 },
      dust_storm: { label: '粉塵嵐', desc: 'チョークの粉が舞い視界が悪化', dur: 10 },
      math_time: { label: '数学の時間', desc: '数式オブジェクトが黒板を飛び交う！', dur: 11 },
      board_flip: { label: '黒板反転', desc: '一時的に重力が逆さまに！', dur: 6.5 },
    };
    const d = defs[id];
    this.activeEvent = { id, label: d.label, description: d.desc, timer: d.dur, maxTimer: d.dur };
    this.emitEvent({
      id: generateId('ev'),
      kind: 'event',
      x: WORLD_WIDTH * 0.5,
      y: 160,
      color: '#F7D560',
      text: d.label,
    });

    if (id === 'teacher_patrol') {
      this.hazards.push({
        id: generateId('hz'),
        ownerId: '__env__',
        team: -1,
        kind: 'teacher_eraser',
        x: 90,
        y: 660,
        vx: 160,
        vy: 0,
        radius: 68,
        width: 140,
        height: 82,
        life: d.dur,
        maxLife: d.dur,
        color: '#E09F7D',
        damage: 10,
      });
    } else if (id === 'doodle_rampage') {
      for (let i = 0; i < 2; i++) {
        this.hazards.push({
          id: generateId('hz'),
          ownerId: '__env__',
          team: -1,
          kind: 'doodle_npc',
          x: i === 0 ? 280 : WORLD_WIDTH - 280,
          y: 260,
          vx: i === 0 ? 110 : -110,
          vy: 0,
          radius: 30,
          life: d.dur,
          maxLife: d.dur,
          color: '#EF6F6C',
          hp: 40,
        });
      }
    } else if (id === 'math_time') {
      const symbols = ['π', 'Σ', '√', '∫', '∞', 'Δ'];
      for (let i = 0; i < 4; i++) {
        this.hazards.push({
          id: generateId('hz'),
          ownerId: '__env__',
          team: -1,
          kind: 'math_symbol',
          x: 280 + i * 330,
          y: 120 + (i % 2) * 80,
          vx: (Math.random() - 0.5) * 240,
          vy: 120 + Math.random() * 80,
          radius: 26,
          life: d.dur,
          maxLife: d.dur,
          color: '#F7D560',
          damage: 9,
          label: symbols[Math.floor(Math.random() * symbols.length)],
        });
      }
    } else if (id === 'board_flip') {
      this.gravitySign = -1;
    }
  }

  private updatePlayers(dt: number): void {
    const chalkShortage = this.activeEvent?.id === 'chalk_shortage';

    for (const p of this.players) {
      // Decay cooldowns & timers
      p.invincibleTimer = Math.max(0, p.invincibleTimer - dt);
      p.hurtTimer = Math.max(0, p.hurtTimer - dt);
      p.attackTimer = Math.max(0, p.attackTimer - dt);
      p.attackCooldown = Math.max(0, p.attackCooldown - dt);
      p.comboResetTimer = Math.max(0, p.comboResetTimer - dt);
      if (p.comboResetTimer <= 0) p.comboStep = 0;
      p.skillCooldown = Math.max(0, p.skillCooldown - dt);
      p.elementCooldowns[0] = Math.max(0, p.elementCooldowns[0] - dt);
      p.elementCooldowns[1] = Math.max(0, p.elementCooldowns[1] - dt);
      p.eraserCooldown = Math.max(0, p.eraserCooldown - dt);
      p.eraserAnimTimer = Math.max(0, p.eraserAnimTimer - dt);
      p.dashCooldown = Math.max(0, p.dashCooldown - dt);
      p.squashX += (1 - p.squashX) * Math.min(1, dt * 14);
      p.squashY += (1 - p.squashY) * Math.min(1, dt * 14);

      // Status timers
      p.status.statusImmunityTimer = Math.max(0, p.status.statusImmunityTimer - dt);
      if (p.status.freezeTimer > 0) p.status.freezeTimer = Math.max(0, p.status.freezeTimer - dt);
      if (p.status.inkTimer > 0) p.status.inkTimer = Math.max(0, p.status.inkTimer - dt);
      if (p.status.gravityTimer > 0) p.status.gravityTimer = Math.max(0, p.status.gravityTimer - dt);

      if (!p.alive) {
        if (!p.eliminated && this.mode !== 'last_drawing') {
          p.respawnTimer -= dt;
          if (p.respawnTimer <= 0) {
            this.respawnPlayer(p);
          }
        }
        continue;
      }

      // Chalk natural regeneration
      const regenRate = chalkShortage ? CHALK_REGEN_PER_SEC * 0.5 : CHALK_REGEN_PER_SEC;
      p.chalk = Math.min(p.maxChalk, p.chalk + regenRate * dt);

      // Burn DoT
      if (p.status.burnTimer > 0) {
        p.status.burnTimer -= dt;
        p.status.burnTick -= dt;
        if (p.status.burnTick <= 0) {
          p.status.burnTick = 0.5;
          const attacker = this.players.find((a) => a.id === p.status.burnOwnerId) ?? null;
          this.applyDamage(p, 4, attacker, 'バーニング', true);
          if (!p.alive) continue;
        }
      }

      // Pull & clear edge-triggered inputs
      const rawInput = this.playerInputs.get(p.id);
      const input: PlayerInputState = rawInput
        ? { ...rawInput }
        : {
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
            aimAngle: p.aimAngle,
            aimX: p.x + p.facing * 120,
            aimY: p.y,
          };
      if (rawInput) {
        rawInput.jumpPressed = false;
        rawInput.dashPressed = false;
        rawInput.attackPressed = false;
        rawInput.skillPressed = false;
        rawInput.eraserPressed = false;
        rawInput.element1Pressed = false;
        rawInput.element2Pressed = false;
      }

      // Aiming & facing
      if (Number.isFinite(input.aimAngle)) {
        p.aimAngle = input.aimAngle;
        p.facing = Math.cos(input.aimAngle) >= 0 ? 1 : -1;
      }

      // Movement speed modifiers from status effects
      let speedMult = 1;
      if (p.status.freezeTimer > 0) speedMult *= 0.7;
      if (p.status.inkTimer > 0) speedMult *= 0.58;

      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (moveDir !== 0 && p.dashTimer <= 0 && !input.attack) {
        p.facing = moveDir > 0 ? 1 : -1;
      }

      // Dash
      if (input.dashPressed && p.dashCooldown <= 0 && p.status.inkTimer <= 0) {
        p.dashTimer = DASH_DURATION;
        p.dashCooldown = DASH_COOLDOWN;
        p.dashDir = moveDir !== 0 ? (moveDir > 0 ? 1 : -1) : p.facing;
        p.vx = p.dashDir * DASH_SPEED;
        p.vy *= 0.25;
        p.squashX = 1.28;
        p.squashY = 0.78;
      }

      if (p.dashTimer > 0) {
        p.dashTimer = Math.max(0, p.dashTimer - dt);
        p.vx = p.dashDir * DASH_SPEED;
      } else {
        const targetSpeed = moveDir * MOVE_MAX_SPEED * speedMult;
        const accel = p.grounded ? GROUND_ACCEL : AIR_ACCEL;
        if (moveDir !== 0) {
          if (p.vx < targetSpeed) p.vx = Math.min(targetSpeed, p.vx + accel * dt);
          else if (p.vx > targetSpeed) p.vx = Math.max(targetSpeed, p.vx - accel * dt);
        } else {
          const fric = p.grounded ? GROUND_FRICTION : AIR_DRAG;
          if (p.vx > 0) p.vx = Math.max(0, p.vx - fric * dt);
          else if (p.vx < 0) p.vx = Math.min(0, p.vx + fric * dt);
        }
      }

      // Coyote & Jump Buffer
      if (p.grounded) p.coyoteTimer = 0.11;
      else p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);

      if (input.jumpPressed) p.jumpBufferTimer = 0.12;
      else p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

      if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
        p.vy = -JUMP_SPEED * this.gravitySign;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.squashX = 0.8;
        p.squashY = 1.24;
      }

      // Gravity
      const g = GRAVITY * this.gravitySign;
      p.vy += g * dt;
      p.vy = clamp(p.vy, -1100, 1100);

      // Move and resolve collisions
      const prevX = p.x;
      const prevY = p.y;
      const wasGrounded = p.grounded;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.grounded = false;

      // World side & ceiling bounds
      const halfW = PLAYER_WIDTH * 0.5;
      const halfH = PLAYER_HEIGHT * 0.5;
      if (p.x < 48 + halfW) {
        p.x = 48 + halfW;
        p.vx = Math.max(0, p.vx);
      } else if (p.x > WORLD_WIDTH - 48 - halfW) {
        p.x = WORLD_WIDTH - 48 - halfW;
        p.vx = Math.min(0, p.vx);
      }
      if (p.y < 52 + halfH) {
        p.y = 52 + halfH;
        if (this.gravitySign === -1) {
          p.grounded = true;
          p.vy = 0;
        } else {
          p.vy = Math.max(0, p.vy);
        }
      }

      this.resolvePlatformCollisions(p, prevX, prevY, halfW, halfH);
      this.resolveDrawingCollisions(p, prevY, halfW, halfH);

      if (!wasGrounded && p.grounded) {
        p.squashX = 1.22;
        p.squashY = 0.82;
      }

      // Walk cycle animation
      if (p.grounded && Math.abs(p.vx) > 25) {
        p.walkCycle += dt * (Math.abs(p.vx) * 0.042);
      } else if (p.grounded) {
        p.walkCycle += dt * 1.4;
      }

      // Fall KO
      const deathY = MAPS[this.mapId].deathY;
      if (p.y > deathY) {
        this.koPlayer(p, null, '落下');
        continue;
      }

      // Actions
      if (input.eraserPressed && p.eraserCooldown <= 0) {
        this.performEraser(p);
      }
      if (input.element1Pressed && p.elementCooldowns[0] <= 0) {
        this.performElementSkill(p, 0);
      }
      if (input.element2Pressed && p.elementCooldowns[1] <= 0) {
        this.performElementSkill(p, 1);
      }
      if (input.skillPressed && p.skillCooldown <= 0) {
        this.performWeaponSkill(p);
      } else if ((input.attack || input.attackPressed) && p.attackCooldown <= 0) {
        this.performNormalAttack(p);
      }
    }
  }

  private resolvePlatformCollisions(
    p: PlayerState,
    prevX: number,
    prevY: number,
    halfW: number,
    halfH: number
  ): void {
    for (const plat of this.platforms) {
      if (plat.broken) continue;

      if (plat.shape === 'circle' && plat.radius) {
        const dx = p.x - plat.x;
        const dy = p.y - plat.y;
        const d = Math.hypot(dx, dy);
        const minR = plat.radius + halfW;
        if (d < minR && d > 0.001) {
          const nx = dx / d;
          const ny = dy / d;
          const overlap = minR - d;
          p.x += nx * overlap;
          p.y += ny * overlap;
          if (ny * this.gravitySign < -0.45) {
            p.grounded = true;
            p.vy = Math.min(0, p.vy * this.gravitySign) * this.gravitySign;
          } else {
            const vn = p.vx * nx + p.vy * ny;
            if (vn < 0) {
              p.vx -= vn * nx;
              p.vy -= vn * ny;
            }
          }
        }
        continue;
      }

      const pw = plat.shape === 'tri' ? plat.w * 0.72 : plat.w;
      const ph = plat.shape === 'tri' ? plat.h * 0.72 : plat.h;
      const left = plat.x - pw * 0.5;
      const right = plat.x + pw * 0.5;
      const top = plat.y - ph * 0.5;
      const bottom = plat.y + ph * 0.5;

      const overlapsX = p.x + halfW > left && p.x - halfW < right;
      const overlapsY = p.y + halfH > top && p.y - halfH < bottom;
      if (!overlapsX || !overlapsY) continue;

      if (plat.oneWay) {
        if (this.gravitySign === 1 && prevY + halfH <= top + 14 && p.vy >= 0) {
          p.y = top - halfH;
          p.vy = 0;
          p.grounded = true;
        } else if (this.gravitySign === -1 && prevY - halfH >= bottom - 14 && p.vy <= 0) {
          p.y = bottom + halfH;
          p.vy = 0;
          p.grounded = true;
        }
        continue;
      }

      const penLeft = p.x + halfW - left;
      const penRight = right - (p.x - halfW);
      const penTop = p.y + halfH - top;
      const penBottom = bottom - (p.y - halfH);
      const minPen = Math.min(penLeft, penRight, penTop, penBottom);

      if (minPen === penTop && prevY <= plat.y) {
        p.y = top - halfH;
        if (this.gravitySign === 1) {
          p.grounded = true;
          p.vy = 0;
        } else {
          p.vy = Math.min(0, p.vy);
        }
      } else if (minPen === penBottom && prevY >= plat.y) {
        p.y = bottom + halfH;
        if (this.gravitySign === -1) {
          p.grounded = true;
          p.vy = 0;
        } else {
          p.vy = Math.max(0, p.vy);
        }
      } else if (minPen === penLeft && prevX <= plat.x) {
        p.x = left - halfW;
        p.vx = Math.min(0, p.vx);
      } else {
        p.x = right + halfW;
        p.vx = Math.max(0, p.vx);
      }
    }
  }

  private resolveDrawingCollisions(p: PlayerState, prevY: number, halfW: number, halfH: number): void {
    const feet = { x: p.x, y: p.y + halfH - 12 };
    const body = { x: p.x, y: p.y };
    const footR = 16;

    for (const drw of this.drawings) {
      if (drw.hp <= 0) continue;
      const isSpike = drw.type === 'spike';
      const isSpring = drw.type === 'spring';
      const isOneWay = drw.type === 'oneway';
      const isWall = drw.type === 'wall';

      const segThickness = isWall ? 12 : 7;

      for (let i = 1; i < drw.points.length; i++) {
        const a = drw.points[i - 1];
        const b = drw.points[i];

        // Quick bounding box cull
        const minX = Math.min(a.x, b.x) - halfW - 18;
        const maxX = Math.max(a.x, b.x) + halfW + 18;
        const minY = Math.min(a.y, b.y) - halfH - 18;
        const maxY = Math.max(a.y, b.y) + halfH + 18;
        if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;

        if (isSpike) {
          if (!this.isFriendly(drw.team, p.team, drw.ownerId, p.id)) {
            if (pointToSegmentDistSq(body, a, b) < (halfW + 12) ** 2) {
              const key = `${p.id}_${drw.id}`;
              const lastHit = this.spikeCooldowns.get(key) ?? -99;
              if (this.elapsedTime - lastHit > 0.65) {
                this.spikeCooldowns.set(key, this.elapsedTime);
                const owner = this.players.find((o) => o.id === drw.ownerId) ?? null;
                this.applyDamage(p, 12, owner, 'トゲチョーク', false);
                p.vy = -360 * this.gravitySign;
                p.vx += (p.x >= (a.x + b.x) * 0.5 ? 1 : -1) * 240;
              }
            }
          }
          continue;
        }

        // Check foot surface / slope riding first
        const footClosest = closestPointOnSegment(feet, a, b);
        const dxF = feet.x - footClosest.x;
        const dyF = feet.y - footClosest.y;
        const dF = Math.hypot(dxF, dyF);

        if (dF < footR + segThickness && dF > 0.001) {
          const isMoreHorizontal = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) * 0.55;
          if (isSpring && p.vy * this.gravitySign >= -40) {
            p.vy = -900 * this.gravitySign;
            p.grounded = false;
            p.squashX = 0.72;
            p.squashY = 1.35;
            this.emitEvent({
              id: generateId('ev'),
              kind: 'spring',
              x: footClosest.x,
              y: footClosest.y,
              color: '#F7D560',
            });
            continue;
          }

          if (isOneWay) {
            if (this.gravitySign === 1 && p.vy >= 0 && prevY + halfH <= footClosest.y + 18) {
              p.y = footClosest.y - halfH;
              p.vy = 0;
              p.grounded = true;
            } else if (this.gravitySign === -1 && p.vy <= 0 && prevY - halfH >= footClosest.y - 18) {
              p.y = footClosest.y + halfH;
              p.vy = 0;
              p.grounded = true;
            }
            continue;
          }

          if (isMoreHorizontal && this.gravitySign === 1 && dyF <= 4 && p.vy >= -80) {
            p.y = footClosest.y - halfH + 2;
            p.vy = Math.min(0, p.vy);
            p.grounded = true;
            continue;
          }
        }

        // Solid body collision for walls & vertical freehand lines
        if (!isOneWay && !isSpring) {
          const bodyClosest = closestPointOnSegment(body, a, b);
          const dxB = p.x - bodyClosest.x;
          const dyB = p.y - bodyClosest.y;
          const dB = Math.hypot(dxB, dyB);
          const minDist = halfW + segThickness;
          if (dB < minDist && dB > 0.001) {
            const nx = dxB / dB;
            const ny = dyB / dB;
            p.x += nx * (minDist - dB);
            p.y += ny * (minDist - dB);
            const vn = p.vx * nx + p.vy * ny;
            if (vn < 0) {
              p.vx -= vn * nx;
              p.vy -= vn * ny;
            }
            if (ny * this.gravitySign < -0.5) {
              p.grounded = true;
            }
          }
        }
      }
    }
  }

  private performNormalAttack(p: PlayerState): void {
    const w = WEAPONS[p.weapon];
    p.attackCooldown = w.cooldown;
    p.attackTimer = Math.min(0.26, w.cooldown * 0.8);

    const hasBurnBuff = p.status.nextAttackBurn;
    if (hasBurnBuff) p.status.nextAttackBurn = false;

    const dirX = Math.cos(p.aimAngle);
    const dirY = Math.sin(p.aimAngle);

    if (w.role === 'melee') {
      // Combo boost for chalk sword
      const comboMult = w.comboHits ? 1 + p.comboStep * 0.12 : 1;
      const dmg = Math.round(w.damage * comboMult);
      if (w.comboHits) {
        p.comboStep = (p.comboStep + 1) % w.comboHits;
        p.comboResetTimer = 0.85;
      }

      const kindMap: Record<string, AttackSlashVisual['kind']> = {
        chalk_sword: 'sword',
        ruler_blade: 'ruler',
        giant_eraser: 'eraser',
        eraser_hammer: 'hammer',
        compass: 'compass',
      };

      this.slashes.push({
        id: generateId('sl'),
        ownerId: p.id,
        x: p.x,
        y: p.y - 6,
        angle: p.aimAngle,
        range: w.range,
        arc: w.arc ?? 1.8,
        color: hasBurnBuff ? '#EF6F6C' : w.color,
        kind: kindMap[p.weapon] ?? 'sword',
        life: 0.18,
        maxLife: 0.18,
      });

      this.applyMeleeHit(p, w.range, w.arc ?? 1.8, dmg, w.knockback, hasBurnBuff ? 'burn' : undefined);
      this.damageDrawingsInArc(p, w.range, p.aimAngle, p.weapon === 'giant_eraser' || p.weapon === 'eraser_hammer' ? 32 : 16);
      return;
    }

    // Ranged / Hybrid weapons
    const speed = w.projectileSpeed ?? 720;
    if (p.weapon === 'protractor') {
      // 3-way fan spread
      for (const offset of [-0.22, 0, 0.22]) {
        this.spawnProjectile(p, {
          kind: 'protractor_dart',
          angle: p.aimAngle + offset,
          speed,
          damage: w.damage,
          knockback: w.knockback,
          radius: 7,
          color: hasBurnBuff ? '#EF6F6C' : w.color,
          life: 0.72,
          gravity: 160,
          statusOnHit: hasBurnBuff ? 'burn' : undefined,
        });
      }
      return;
    }

    const projKindMap: Record<string, ProjectileEntity['kind']> = {
      chalk_sling: 'chalk_pellet',
      chalk_launcher: 'explosive',
      red_wand: 'fireball',
      blue_bow: 'arrow',
      marker_gun: 'ink',
      notebook: 'paper_plane',
    };

    const status = hasBurnBuff
      ? 'burn'
      : p.weapon === 'red_wand' && Math.random() < 0.35
      ? 'burn'
      : undefined;

    this.spawnProjectile(p, {
      kind: projKindMap[p.weapon] ?? 'chalk_pellet',
      angle: p.aimAngle,
      speed,
      damage: w.damage,
      knockback: w.knockback,
      radius: p.weapon === 'chalk_launcher' ? 12 : p.weapon === 'red_wand' ? 10 : p.weapon === 'marker_gun' ? 6 : 8,
      color: hasBurnBuff ? '#EF6F6C' : w.color,
      life: Math.max(0.55, w.range / speed),
      gravity: p.weapon === 'chalk_launcher' ? 420 : p.weapon === 'chalk_sling' ? 190 : p.weapon === 'notebook' ? 110 : 80,
      explodeRadius: p.weapon === 'chalk_launcher' ? 86 : undefined,
      statusOnHit: status,
    });

    // Slight recoil feel
    p.vx -= dirX * (p.weapon === 'chalk_launcher' ? 95 : 18);
    p.vy -= dirY * (p.weapon === 'chalk_launcher' ? 35 : 0);
  }

  private performWeaponSkill(p: PlayerState): void {
    const w = WEAPONS[p.weapon];
    p.skillCooldown = w.skillCooldown;
    p.skillMaxCooldown = w.skillCooldown;
    p.attackTimer = 0.3;

    switch (p.weapon) {
      case 'chalk_sword': // ホワイトスラッシュ
        this.spawnProjectile(p, {
          kind: 'wave_slash',
          angle: p.aimAngle,
          speed: 780,
          damage: 26,
          knockback: 380,
          radius: 26,
          color: '#F2F0E6',
          life: 0.72,
          gravity: 0,
          pierce: true,
        });
        break;
      case 'ruler_blade': // 直線斬り
        this.slashes.push({
          id: generateId('sl'),
          ownerId: p.id,
          x: p.x,
          y: p.y - 6,
          angle: p.aimAngle,
          range: 290,
          arc: 0.55,
          color: '#F7D560',
          kind: 'ruler',
          life: 0.28,
          maxLife: 0.28,
        });
        this.applyMeleeHit(p, 290, 0.55, 28, 420);
        this.damageDrawingsInArc(p, 290, p.aimAngle, 45);
        break;
      case 'chalk_sling': // 粉砕ショット
        for (const offset of [-0.18, 0, 0.18]) {
          this.spawnProjectile(p, {
            kind: 'shatter_orb',
            angle: p.aimAngle + offset,
            speed: 880,
            damage: 14,
            knockback: 260,
            radius: 10,
            color: '#B8E0D2',
            life: 0.78,
            gravity: 160,
            explodeRadius: 52,
          });
        }
        break;
      case 'giant_eraser': // 全消去
        this.slashes.push({
          id: generateId('sl'),
          ownerId: p.id,
          x: p.x,
          y: p.y,
          angle: 0,
          range: 230,
          arc: Math.PI * 2,
          color: '#F4A28C',
          kind: 'erase_sweep',
          life: 0.36,
          maxLife: 0.36,
        });
        this.applyMeleeHit(p, 220, Math.PI * 2, 18, 480);
        this.eraseDrawingsInRadius(p, p.x, p.y, 260, true);
        break;
      case 'chalk_launcher': // 粉塵爆発
        this.spawnProjectile(p, {
          kind: 'explosive',
          angle: p.aimAngle,
          speed: 620,
          damage: 28,
          knockback: 460,
          radius: 18,
          color: '#F6AA68',
          life: 1.05,
          gravity: 320,
          explodeRadius: 150,
        });
        break;
      case 'compass': // 円形バリア
        this.hazards.push({
          id: generateId('hz'),
          ownerId: p.id,
          team: p.team,
          kind: 'barrier_ring',
          x: p.x,
          y: p.y,
          vx: 0,
          vy: 0,
          radius: 86,
          life: 3.5,
          maxLife: 3.5,
          color: '#A5C9FF',
          damage: 12,
        });
        break;
      case 'protractor': // 180度一斉射撃
        for (let i = -4; i <= 4; i++) {
          this.spawnProjectile(p, {
            kind: 'protractor_dart',
            angle: p.aimAngle + i * 0.36,
            speed: 780,
            damage: 11,
            knockback: 180,
            radius: 7,
            color: '#C796EA',
            life: 0.68,
            gravity: 120,
          });
        }
        break;
      case 'eraser_hammer': // 地面破壊
        this.hazards.push({
          id: generateId('hz'),
          ownerId: p.id,
          team: p.team,
          kind: 'shock_wave',
          x: p.x + p.facing * 50,
          y: p.y + 18,
          vx: p.facing * 520,
          vy: 0,
          radius: 44,
          life: 0.65,
          maxLife: 0.65,
          color: '#E09F7D',
          damage: 26,
        });
        this.damageDrawingsInArc(p, 160, p.facing > 0 ? 0 : Math.PI, 65);
        break;
      case 'red_wand': { // 炎の柱
        const tx = clamp(p.x + Math.cos(p.aimAngle) * 230, 90, WORLD_WIDTH - 90);
        const ty = clamp(p.y + Math.sin(p.aimAngle) * 120, 140, WORLD_HEIGHT - 120);
        this.hazards.push({
          id: generateId('hz'),
          ownerId: p.id,
          team: p.team,
          kind: 'fire_pillar',
          x: tx,
          y: ty,
          vx: 0,
          vy: 0,
          radius: 56,
          width: 72,
          height: 220,
          life: 2.8,
          maxLife: 2.8,
          color: '#EF6F6C',
          damage: 14,
        });
        break;
      }
      case 'blue_bow': // 凍結矢
        this.spawnProjectile(p, {
          kind: 'freeze_arrow',
          angle: p.aimAngle,
          speed: 1180,
          damage: 22,
          knockback: 260,
          radius: 10,
          color: '#6BC5E8',
          life: 0.9,
          gravity: 50,
          statusOnHit: 'freeze',
        });
        break;
      case 'marker_gun': { // インク拘束
        const tx = clamp(p.x + Math.cos(p.aimAngle) * 240, 90, WORLD_WIDTH - 90);
        const ty = clamp(p.y + Math.sin(p.aimAngle) * 120, 160, WORLD_HEIGHT - 110);
        this.hazards.push({
          id: generateId('hz'),
          ownerId: p.id,
          team: p.team,
          kind: 'ink_pool',
          x: tx,
          y: ty,
          vx: 0,
          vy: 0,
          radius: 96,
          life: 4.5,
          maxLife: 4.5,
          color: '#F29CC9',
        });
        break;
      }
      case 'notebook': // 紙兵士召喚
        for (const offset of [-0.24, 0.24]) {
          this.spawnProjectile(p, {
            kind: 'paper_soldier',
            angle: p.aimAngle + offset,
            speed: 440,
            damage: 15,
            knockback: 210,
            radius: 14,
            color: '#F5E6C4',
            life: 3.4,
            gravity: 0,
          });
        }
        break;
    }
  }

  private performElementSkill(p: PlayerState, slot: 0 | 1): void {
    const elId = p.elements[slot];
    const el = ELEMENTS[elId];
    p.elementCooldowns[slot] = el.cooldown;

    switch (elId) {
      case 'white': // リペア
        for (const d of this.drawings) {
          if (this.isFriendly(d.team, p.team, d.ownerId, p.id)) {
            d.hp = Math.min(d.maxHp, d.hp + 40);
            d.expiresAt = Math.min(this.elapsedTime + DRAWING_LIFETIME_SEC, d.expiresAt + 5);
          }
        }
        this.emitEvent({ id: generateId('ev'), kind: 'repair', x: p.x, y: p.y, color: '#F2F0E6', text: 'REPAIR' });
        break;
      case 'red': // バーニング
        p.status.nextAttackBurn = true;
        this.emitEvent({ id: generateId('ev'), kind: 'burn', x: p.x, y: p.y - 34, color: '#EF6F6C', text: 'BURN READY' });
        break;
      case 'blue': // フリーズ
        for (const enemy of this.players) {
          if (!enemy.alive || this.isFriendly(enemy.team, p.team, enemy.id, p.id)) continue;
          if (dist(enemy, p) <= 230 && enemy.status.statusImmunityTimer <= 0) {
            enemy.status.freezeTimer = 2.0;
            enemy.status.statusImmunityTimer = 2.8;
            this.emitEvent({ id: generateId('ev'), kind: 'freeze', x: enemy.x, y: enemy.y, color: '#6BC5E8' });
          }
        }
        this.slashes.push({
          id: generateId('sl'),
          ownerId: p.id,
          x: p.x,
          y: p.y,
          angle: 0,
          range: 220,
          arc: Math.PI * 2,
          color: '#6BC5E8',
          kind: 'erase_sweep',
          life: 0.3,
          maxLife: 0.3,
        });
        break;
      case 'green': // リカバリー
        p.hp = Math.min(p.maxHp, p.hp + 20);
        this.emitEvent({ id: generateId('ev'), kind: 'heal', x: p.x, y: p.y - 34, color: '#7AD190', text: '+20' });
        break;
      case 'yellow': // スパーク
        this.spawnProjectile(p, {
          kind: 'spark_bolt',
          angle: p.aimAngle,
          speed: 1120,
          damage: 18,
          knockback: 280,
          radius: 11,
          color: '#F7D560',
          life: 0.65,
          gravity: 0,
          pierce: true,
        });
        this.emitEvent({ id: generateId('ev'), kind: 'spark', x: p.x, y: p.y, color: '#F7D560' });
        break;
      case 'purple': { // グラビティ
        const gx = clamp(p.x + Math.cos(p.aimAngle) * 190, 90, WORLD_WIDTH - 90);
        const gy = clamp(p.y + Math.sin(p.aimAngle) * 140, 100, WORLD_HEIGHT - 120);
        this.hazards.push({
          id: generateId('hz'),
          ownerId: p.id,
          team: p.team,
          kind: 'gravity_vortex',
          x: gx,
          y: gy,
          vx: 0,
          vy: 0,
          radius: 210,
          life: 0.7,
          maxLife: 0.7,
          color: '#C18CE8',
        });
        break;
      }
    }
  }

  private performEraser(p: PlayerState): void {
    p.eraserCooldown = ERASER_COOLDOWN_SEC;
    p.eraserAnimTimer = 0.32;
    const ex = p.x + Math.cos(p.aimAngle) * 58;
    const ey = p.y + Math.sin(p.aimAngle) * 58;

    this.slashes.push({
      id: generateId('sl'),
      ownerId: p.id,
      x: ex,
      y: ey,
      angle: p.aimAngle,
      range: 84,
      arc: Math.PI * 2,
      color: '#F2F0E6',
      kind: 'erase_sweep',
      life: 0.28,
      maxLife: 0.28,
    });

    this.eraseDrawingsInRadius(p, ex, ey, 112, true);
  }

  private eraseDrawingsInRadius(p: PlayerState, cx: number, cy: number, radius: number, allowOwn: boolean): void {
    const center = { x: cx, y: cy };
    const rSq = radius * radius;
    const remaining: DrawingEntity[] = [];

    for (const d of this.drawings) {
      if (!allowOwn && d.ownerId === p.id) {
        remaining.push(d);
        continue;
      }
      const hit = d.points.some((pt, i) => {
        if (i === 0) return dist(pt, center) <= radius;
        return pointToSegmentDistSq(center, d.points[i - 1], pt) <= rSq;
      });
      if (hit) {
        p.stats.drawingsDestroyed += 1;
        if (d.ownerId !== p.id) {
          p.chalk = Math.min(p.maxChalk, p.chalk + 12);
        }
        const mid = d.points[Math.floor(d.points.length / 2)];
        this.emitEvent({
          id: generateId('ev'),
          kind: 'erase',
          x: mid.x,
          y: mid.y,
          color: '#F2F0E6',
        });
      } else {
        remaining.push(d);
      }
    }
    this.drawings = remaining;
  }

  private damageDrawingsInArc(p: PlayerState, range: number, angle: number, damage: number): void {
    const origin = { x: p.x + Math.cos(angle) * (range * 0.45), y: p.y + Math.sin(angle) * (range * 0.45) };
    const rSq = (range * 0.65) ** 2;
    for (const d of this.drawings) {
      if (this.isFriendly(d.team, p.team, d.ownerId, p.id)) continue;
      const hit = d.points.some((pt, i) => {
        if (i === 0) return dist(pt, origin) <= range * 0.65;
        return pointToSegmentDistSq(origin, d.points[i - 1], pt) <= rSq;
      });
      if (hit) {
        d.hp -= damage;
        if (d.hp <= 0) {
          p.stats.drawingsDestroyed += 1;
          this.emitEvent({ id: generateId('ev'), kind: 'erase', x: origin.x, y: origin.y, color: d.color });
        }
      }
    }
  }

  private applyMeleeHit(
    attacker: PlayerState,
    range: number,
    arc: number,
    damage: number,
    knockback: number,
    status?: 'burn' | 'freeze'
  ): void {
    for (const target of this.players) {
      if (!target.alive || this.isFriendly(attacker.team, target.team, attacker.id, target.id)) continue;
      const dx = target.x - attacker.x;
      const dy = target.y - attacker.y;
      const d = Math.hypot(dx, dy);
      if (d > range + PLAYER_WIDTH * 0.6) continue;

      if (arc < Math.PI * 1.95) {
        const ang = Math.atan2(dy, dx);
        let diff = ang - attacker.aimAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > arc * 0.58) continue;
      }

      const ang = d > 0.01 ? Math.atan2(dy, dx) : attacker.aimAngle;
      target.vx += Math.cos(ang) * knockback;
      target.vy += Math.min(-150, Math.sin(ang) * knockback - 120) * this.gravitySign;

      if (status === 'burn') {
        target.status.burnTimer = 2.6;
        target.status.burnTick = 0.5;
        target.status.burnOwnerId = attacker.id;
      } else if (status === 'freeze' && target.status.statusImmunityTimer <= 0) {
        target.status.freezeTimer = 2.0;
        target.status.statusImmunityTimer = 2.8;
      }

      this.applyDamage(target, damage, attacker, WEAPONS[attacker.weapon].name, false);
    }

    // Also let melee hit hostile doodle NPCs
    for (const h of this.hazards) {
      if (h.kind !== 'doodle_npc' || !h.hp) continue;
      if (dist(h, attacker) <= range + h.radius) {
        h.hp -= damage;
        if (h.hp <= 0) {
          h.life = 0;
          this.emitEvent({ id: generateId('ev'), kind: 'explosion', x: h.x, y: h.y, color: '#EF6F6C' });
        }
      }
    }
  }

  private spawnProjectile(
    owner: PlayerState,
    opts: {
      kind: ProjectileEntity['kind'];
      angle: number;
      speed: number;
      damage: number;
      knockback: number;
      radius: number;
      color: string;
      life: number;
      gravity: number;
      explodeRadius?: number;
      statusOnHit?: 'burn' | 'freeze' | 'ink';
      pierce?: boolean;
    }
  ): void {
    this.projectiles.push({
      id: generateId('pr'),
      ownerId: owner.id,
      team: owner.team,
      kind: opts.kind,
      x: owner.x + Math.cos(opts.angle) * 28,
      y: owner.y - 6 + Math.sin(opts.angle) * 28,
      vx: Math.cos(opts.angle) * opts.speed,
      vy: Math.sin(opts.angle) * opts.speed,
      radius: opts.radius,
      damage: opts.damage,
      knockback: opts.knockback,
      color: opts.color,
      life: opts.life,
      maxLife: opts.life,
      gravity: opts.gravity,
      explodeRadius: opts.explodeRadius,
      statusOnHit: opts.statusOnHit,
      pierce: opts.pierce,
      hitIds: [],
      angle: opts.angle,
    });
  }

  private updateProjectiles(dt: number): void {
    const alive: ProjectileEntity[] = [];

    for (const pr of this.projectiles) {
      pr.life -= dt;
      if (pr.life <= 0) continue;

      // Homing behavior for paper soldiers
      if (pr.kind === 'paper_soldier') {
        let best: PlayerState | null = null;
        let bestD = Infinity;
        for (const t of this.players) {
          if (!t.alive || this.isFriendly(pr.team, t.team, pr.ownerId, t.id)) continue;
          const d = dist(pr, t);
          if (d < bestD) {
            bestD = d;
            best = t;
          }
        }
        if (best) {
          const ang = Math.atan2(best.y - pr.y, best.x - pr.x);
          pr.vx += (Math.cos(ang) * 460 - pr.vx) * Math.min(1, dt * 4.5);
          pr.vy += (Math.sin(ang) * 460 - pr.vy) * Math.min(1, dt * 4.5);
        }
      } else {
        pr.vy += pr.gravity * this.gravitySign * dt;
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.angle = Math.atan2(pr.vy, pr.vx);

      if (pr.x < 30 || pr.x > WORLD_WIDTH - 30 || pr.y < 30 || pr.y > WORLD_HEIGHT + 40) {
        continue;
      }

      // Check compass barrier deflection
      let blocked = false;
      for (const hz of this.hazards) {
        if (hz.kind === 'barrier_ring' && !this.isFriendly(hz.team, pr.team, hz.ownerId, pr.ownerId)) {
          if (dist(pr, hz) <= hz.radius + pr.radius) {
            blocked = true;
            this.emitEvent({ id: generateId('ev'), kind: 'hit', x: pr.x, y: pr.y, color: '#A5C9FF' });
            break;
          }
        }
      }
      if (blocked) continue;

      // Check drawings collision
      let hitSolid = false;
      for (const d of this.drawings) {
        if (d.hp <= 0 || this.isFriendly(d.team, pr.team, d.ownerId, pr.ownerId)) continue;
        if (d.type === 'oneway' || d.type === 'spring') continue;
        for (let i = 1; i < d.points.length; i++) {
          if (pointToSegmentDistSq({ x: pr.x, y: pr.y }, d.points[i - 1], d.points[i]) <= (pr.radius + 7) ** 2) {
            d.hp -= pr.explodeRadius ? pr.damage * 1.4 : pr.damage * 0.9;
            if (d.hp <= 0) {
              const owner = this.players.find((o) => o.id === pr.ownerId);
              if (owner) owner.stats.drawingsDestroyed += 1;
              this.emitEvent({ id: generateId('ev'), kind: 'erase', x: pr.x, y: pr.y, color: d.color });
            }
            if (pr.explodeRadius) this.triggerExplosion(pr);
            else this.emitEvent({ id: generateId('ev'), kind: 'hit', x: pr.x, y: pr.y, color: pr.color });
            hitSolid = true;
            break;
          }
        }
        if (hitSolid) break;
      }
      if (hitSolid && !pr.pierce) continue;

      // Check map platform collision
      for (const plat of this.platforms) {
        if (plat.broken || plat.oneWay) continue;
        if (plat.shape === 'circle' && plat.radius) {
          if (dist(pr, plat) <= plat.radius + pr.radius) {
            hitSolid = true;
            break;
          }
        } else {
          if (
            pr.x + pr.radius > plat.x - plat.w * 0.5 &&
            pr.x - pr.radius < plat.x + plat.w * 0.5 &&
            pr.y + pr.radius > plat.y - plat.h * 0.5 &&
            pr.y - pr.radius < plat.y + plat.h * 0.5
          ) {
            hitSolid = true;
            break;
          }
        }
      }
      if (hitSolid && !pr.pierce) {
        if (pr.explodeRadius) this.triggerExplosion(pr);
        else this.emitEvent({ id: generateId('ev'), kind: 'hit', x: pr.x, y: pr.y, color: pr.color });
        continue;
      }

      // Check player hits
      let consumed = false;
      for (const t of this.players) {
        if (!t.alive || this.isFriendly(pr.team, t.team, pr.ownerId, t.id)) continue;
        if (pr.hitIds?.includes(t.id)) continue;
        if (
          Math.abs(pr.x - t.x) < PLAYER_WIDTH * 0.55 + pr.radius &&
          Math.abs(pr.y - t.y) < PLAYER_HEIGHT * 0.52 + pr.radius
        ) {
          pr.hitIds?.push(t.id);
          const owner = this.players.find((o) => o.id === pr.ownerId) ?? null;
          if (pr.explodeRadius) {
            this.triggerExplosion(pr);
            consumed = true;
            break;
          }
          const ang = Math.atan2(pr.vy, pr.vx);
          t.vx += Math.cos(ang) * pr.knockback;
          t.vy += Math.min(-80, Math.sin(ang) * pr.knockback - 60) * this.gravitySign;

          if (pr.statusOnHit === 'burn') {
            t.status.burnTimer = 2.6;
            t.status.burnTick = 0.5;
            t.status.burnOwnerId = pr.ownerId;
          } else if (pr.statusOnHit === 'freeze' && t.status.statusImmunityTimer <= 0) {
            t.status.freezeTimer = 2.0;
            t.status.statusImmunityTimer = 2.8;
          } else if (pr.statusOnHit === 'ink' && t.status.statusImmunityTimer <= 0) {
            t.status.inkTimer = 1.6;
            t.status.statusImmunityTimer = 2.4;
          }

          this.applyDamage(t, pr.damage, owner, pr.ownerId === '__env__' ? '落書きNPC' : owner ? WEAPONS[owner.weapon].name : 'チョーク弾', false);
          if (!pr.pierce) {
            consumed = true;
            break;
          }
        }
      }

      if (!consumed) alive.push(pr);
    }

    this.projectiles = alive;
  }

  private triggerExplosion(pr: ProjectileEntity): void {
    const rad = pr.explodeRadius ?? 80;
    const owner = this.players.find((o) => o.id === pr.ownerId) ?? null;
    this.emitEvent({
      id: generateId('ev'),
      kind: 'explosion',
      x: pr.x,
      y: pr.y,
      color: pr.color,
    });

    for (const t of this.players) {
      if (!t.alive || this.isFriendly(pr.team, t.team, pr.ownerId, t.id)) continue;
      const d = dist(t, pr);
      if (d <= rad) {
        const falloff = 1 - (d / rad) * 0.45;
        const ang = Math.atan2(t.y - pr.y, t.x - pr.x);
        t.vx += Math.cos(ang) * pr.knockback * falloff;
        t.vy += Math.min(-180, Math.sin(ang) * pr.knockback * falloff) * this.gravitySign;
        this.applyDamage(t, Math.round(pr.damage * falloff), owner, '粉塵爆発', false);
      }
    }
  }

  private updateHazards(dt: number): void {
    const alive: HazardEntity[] = [];

    for (const h of this.hazards) {
      h.life -= dt;
      if (h.life <= 0) continue;

      if (h.kind === 'barrier_ring') {
        const owner = this.players.find((o) => o.id === h.ownerId);
        if (!owner || !owner.alive) continue;
        h.x = owner.x;
        h.y = owner.y;
      } else if (h.kind === 'gravity_vortex') {
        for (const t of this.players) {
          if (!t.alive || this.isFriendly(h.team, t.team, h.ownerId, t.id)) continue;
          const dx = h.x - t.x;
          const dy = h.y - t.y;
          const d = Math.hypot(dx, dy);
          if (d < h.radius && d > 16) {
            const pull = 680 * dt;
            t.vx += (dx / d) * pull;
            t.vy += (dy / d) * pull;
          }
        }
      } else if (h.kind === 'fire_pillar') {
        const hw = (h.width ?? 72) * 0.5;
        const hh = (h.height ?? 220) * 0.5;
        const owner = this.players.find((o) => o.id === h.ownerId) ?? null;
        for (const t of this.players) {
          if (!t.alive || this.isFriendly(h.team, t.team, h.ownerId, t.id)) continue;
          if (Math.abs(t.x - h.x) < hw + PLAYER_WIDTH * 0.4 && Math.abs(t.y - h.y) < hh) {
            this.applyDamage(t, 24 * dt, owner, '炎の柱', true);
            t.status.burnTimer = Math.max(t.status.burnTimer, 1.5);
            t.status.burnOwnerId = h.ownerId;
          }
        }
      } else if (h.kind === 'ink_pool') {
        for (const t of this.players) {
          if (!t.alive || this.isFriendly(h.team, t.team, h.ownerId, t.id)) continue;
          if (dist(t, h) <= h.radius) {
            t.status.inkTimer = Math.max(t.status.inkTimer, 0.35);
          }
        }
      } else if (h.kind === 'shock_wave') {
        h.x += h.vx * dt;
        const owner = this.players.find((o) => o.id === h.ownerId) ?? null;
        for (const t of this.players) {
          if (!t.alive || this.isFriendly(h.team, t.team, h.ownerId, t.id)) continue;
          if (dist(t, h) <= h.radius + 20) {
            this.applyDamage(t, 12, owner, '地面破壊', false);
            t.vy = -420 * this.gravitySign;
            t.vx += Math.sign(h.vx) * 280;
            h.life = 0;
          }
        }
      } else if (h.kind === 'teacher_eraser') {
        h.x += h.vx * dt;
        if (h.x > WORLD_WIDTH - 110 || h.x < 110) h.vx *= -1;
        h.y = 660 + Math.sin(this.elapsedTime * 2.2) * 140;
        // Wipe drawings touched by the teacher's giant eraser
        this.drawings = this.drawings.filter((d) => {
          const hit = d.points.some((pt) => dist(pt, h) < 88);
          if (hit) {
            this.emitEvent({ id: generateId('ev'), kind: 'erase', x: d.points[0].x, y: d.points[0].y, color: '#F2F0E6' });
          }
          return !hit;
        });
        for (const t of this.players) {
          if (!t.alive) continue;
          if (dist(t, h) < 76) {
            t.vx += Math.sign(h.vx) * 320 * dt * 10;
            t.vy = -260;
          }
        }
      } else if (h.kind === 'math_symbol') {
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        if (h.x < 90 || h.x > WORLD_WIDTH - 90) h.vx *= -1;
        if (h.y < 90 || h.y > WORLD_HEIGHT - 120) h.vy *= -1;
        for (const t of this.players) {
          if (!t.alive) continue;
          if (dist(t, h) < h.radius + 20) {
            this.applyDamage(t, 10, null, '数学の試練', false);
            h.vx *= -1;
            h.vy *= -1;
          }
        }
      } else if (h.kind === 'doodle_npc') {
        h.x += h.vx * dt;
        h.y += Math.sin(this.elapsedTime * 3 + h.x * 0.01) * 40 * dt;
        if (h.x < 140 || h.x > WORLD_WIDTH - 140) h.vx *= -1;
        if (Math.random() < dt * 0.85) {
          const target = this.players.find((pl) => pl.alive);
          if (target) {
            const ang = Math.atan2(target.y - h.y, target.x - h.x);
            this.projectiles.push({
              id: generateId('pr'),
              ownerId: '__env__',
              team: -1,
              kind: 'doodle_shot',
              x: h.x,
              y: h.y,
              vx: Math.cos(ang) * 420,
              vy: Math.sin(ang) * 420,
              radius: 9,
              damage: 9,
              knockback: 180,
              color: '#EF6F6C',
              life: 1.6,
              maxLife: 1.6,
              gravity: 0,
              hitIds: [],
              angle: ang,
            });
          }
        }
      }

      if (h.life > 0) alive.push(h);
    }

    this.hazards = alive;
  }

  private updateSlashes(dt: number): void {
    this.slashes = this.slashes.filter((sl) => {
      sl.life -= dt;
      return sl.life > 0;
    });
  }

  private updateDominationZones(dt: number): void {
    if (this.mode !== 'domination') return;
    for (const z of this.zones) {
      let c0 = 0;
      let c1 = 0;
      for (const p of this.players) {
        if (!p.alive) continue;
        if (dist(p, z) <= z.radius + 18) {
          if (p.team === 0) c0++;
          else if (p.team === 1) c1++;
        }
      }
      if (c0 > c1) {
        z.progress = clamp(z.progress - 36 * dt, -100, 100);
        if (z.progress <= -100) z.ownerTeam = 0;
      } else if (c1 > c0) {
        z.progress = clamp(z.progress + 36 * dt, -100, 100);
        if (z.progress >= 100) z.ownerTeam = 1;
      }

      if (z.ownerTeam === 0) this.teamScores[0] = Math.min(DOMINATION_TARGET, this.teamScores[0] + 4.5 * dt);
      else if (z.ownerTeam === 1) this.teamScores[1] = Math.min(DOMINATION_TARGET, this.teamScores[1] + 4.5 * dt);
    }
  }

  private applyDamage(
    target: PlayerState,
    amount: number,
    attacker: PlayerState | null,
    sourceLabel: string,
    isDot: boolean
  ): void {
    if (!target.alive || target.invincibleTimer > 0) return;
    target.hp = Math.max(0, target.hp - amount);
    if (!isDot) {
      target.hurtTimer = 0.22;
      target.squashX = 1.24;
      target.squashY = 0.78;
      this.emitEvent({
        id: generateId('ev'),
        kind: 'damage_num',
        x: target.x + (Math.random() - 0.5) * 18,
        y: target.y - 44,
        color: '#F2F0E6',
        amount: Math.round(amount),
      });
      this.emitEvent({
        id: generateId('ev'),
        kind: 'hit',
        x: target.x,
        y: target.y,
        color: attacker?.chalkColor ?? '#EF6F6C',
      });
    }
    if (attacker && attacker.id !== target.id) {
      attacker.stats.damageDealt += amount;
    }
    if (target.hp <= 0) {
      this.koPlayer(target, attacker, sourceLabel);
    }
  }

  private koPlayer(victim: PlayerState, killer: PlayerState | null, weaponLabel: string): void {
    if (!victim.alive) return;
    victim.alive = false;
    victim.hp = 0;
    victim.stats.deaths += 1;
    victim.status.burnTimer = 0;
    victim.status.freezeTimer = 0;
    victim.status.inkTimer = 0;
    victim.status.gravityTimer = 0;

    if (this.mode === 'last_drawing') {
      victim.eliminated = true;
    } else {
      victim.respawnTimer = RESPAWN_TIME_SEC;
    }

    if (killer && killer.id !== victim.id) {
      killer.stats.kos += 1;
      if (this.mode === 'team') {
        this.teamScores[killer.team] = (this.teamScores[killer.team] ?? 0) + 1;
      }
    }

    this.killLog.push({
      id: generateId('kl'),
      killerName: killer ? killer.name : '黒板',
      killerColor: killer ? killer.chalkColor : '#F7D560',
      victimName: victim.name,
      victimColor: victim.chalkColor,
      weaponLabel,
      time: this.elapsedTime,
    });
    if (this.killLog.length > 8) this.killLog.shift();

    this.emitEvent({
      id: generateId('ev'),
      kind: 'ko',
      x: victim.x,
      y: victim.y,
      color: victim.chalkColor,
    });
  }

  private respawnPlayer(p: PlayerState): void {
    const mapDef = MAPS[this.mapId];
    // Pick safest spawn furthest from enemies
    let bestSpawn = mapDef.spawns[0];
    let bestScore = -1;
    for (const sp of mapDef.spawns) {
      let minEnemyDist = 9999;
      for (const other of this.players) {
        if (!other.alive || other.id === p.id) continue;
        if (this.isFriendly(other.team, p.team, other.id, p.id)) continue;
        minEnemyDist = Math.min(minEnemyDist, dist(sp, other));
      }
      if (minEnemyDist > bestScore) {
        bestScore = minEnemyDist;
        bestSpawn = sp;
      }
    }

    p.x = bestSpawn.x;
    p.y = bestSpawn.y;
    p.vx = 0;
    p.vy = 0;
    p.hp = PLAYER_MAX_HP;
    p.chalk = Math.max(p.chalk, 60);
    p.alive = true;
    p.invincibleTimer = INVINCIBLE_AFTER_RESPAWN_SEC;
    p.hurtTimer = 0;
    p.status.burnTimer = 0;
    p.status.freezeTimer = 0;
    p.status.inkTimer = 0;
  }

  private checkWinConditions(): void {
    if (this.phase !== 'playing') return;

    if (this.mode === 'team' && (this.teamScores[0] >= TEAM_KO_TARGET || this.teamScores[1] >= TEAM_KO_TARGET || this.timeRemaining <= 0)) {
      this.endTeamMatch();
    } else if (
      this.mode === 'domination' &&
      (this.teamScores[0] >= DOMINATION_TARGET || this.teamScores[1] >= DOMINATION_TARGET || this.timeRemaining <= 0)
    ) {
      this.endTeamMatch();
    } else if (this.mode === 'last_drawing') {
      const alive = this.players.filter((p) => !p.eliminated);
      if (alive.length <= 1 || this.timeRemaining <= 0) {
        this.phase = 'ended';
        if (alive.length === 1) {
          this.winnerIds = [alive[0].id];
          this.winnerLabel = `${alive[0].name} 勝利！`;
        } else {
          // Tie-breaker: highest HP + damage
          const sorted = [...alive].sort((a, b) => b.hp - a.hp || b.stats.damageDealt - a.stats.damageDealt);
          if (sorted.length > 0) {
            this.winnerIds = [sorted[0].id];
            this.winnerLabel = `${sorted[0].name} 判定勝利！`;
          } else {
            this.winnerLabel = '引き分け！';
          }
        }
      }
    } else if (this.mode === 'ffa' && this.timeRemaining <= 0) {
      this.phase = 'ended';
      const sorted = [...this.players].sort(
        (a, b) => b.stats.kos - a.stats.kos || b.stats.damageDealt - a.stats.damageDealt || a.stats.deaths - b.stats.deaths
      );
      if (sorted.length === 0) {
        this.winnerLabel = '引き分け！';
      } else {
        const top = sorted[0];
        this.winnerIds = [top.id];
        this.winnerLabel = `${top.name} 優勝！`;
      }
    }
  }

  private endTeamMatch(): void {
    this.phase = 'ended';
    const [s0, s1] = this.teamScores;
    if (Math.round(s0) === Math.round(s1)) {
      const dmg0 = this.players.filter((p) => p.team === 0).reduce((acc, p) => acc + p.stats.damageDealt, 0);
      const dmg1 = this.players.filter((p) => p.team === 1).reduce((acc, p) => acc + p.stats.damageDealt, 0);
      if (dmg0 > dmg1) {
        this.winnerTeam = 0;
        this.winnerLabel = 'TEAM WHITE 判定勝利！';
      } else if (dmg1 > dmg0) {
        this.winnerTeam = 1;
        this.winnerLabel = 'TEAM YELLOW 判定勝利！';
      } else {
        this.winnerLabel = '引き分け！';
      }
    } else if (s0 > s1) {
      this.winnerTeam = 0;
      this.winnerLabel = 'TEAM WHITE 勝利！';
    } else {
      this.winnerTeam = 1;
      this.winnerLabel = 'TEAM YELLOW 勝利！';
    }
    this.winnerIds = this.players.filter((p) => p.team === this.winnerTeam).map((p) => p.id);
  }
}
